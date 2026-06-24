import json
from collections.abc import Callable
from dataclasses import dataclass, field

from boundedops.agents.prompts import OUTPUT_PROTOCOL, TOOL_SCHEMAS
from boundedops.config import get_logger
from boundedops.orchestrator.budget_ledger import BudgetLedger
from boundedops.qwen.client import QwenClient
from boundedops.qwen.json_repair import JSONRepairError, extract_json
from boundedops.qwen.model_router import ModelRouter
from boundedops.schemas.agent import AgentClaim
from boundedops.schemas.contract import Contract
from boundedops.schemas.evidence import EvidenceItem
from boundedops.tools.broker import ToolBroker

logger = get_logger("agent")

EmitFn = Callable[[str, str, dict], None]
VALID_EVIDENCE_TYPES = {"log", "metric", "change", "query", "runbook"}


@dataclass(frozen=True)
class AgentContext:
    incident: dict
    contract: Contract
    prior_claims: tuple[AgentClaim, ...] = ()


@dataclass
class AgentDeps:
    client: QwenClient
    broker: ToolBroker
    router: ModelRouter
    ledger: BudgetLedger
    emit: EmitFn
    repair: Callable[[str], str] | None = None


@dataclass
class AgentResult:
    agent_name: str
    role_name: str
    claim: AgentClaim
    evidence: list[EvidenceItem]
    raw_final: dict
    turns_used: int
    tool_calls: list[str] = field(default_factory=list)


class Agent:
    """An untrusted worker. It reasons with Qwen and proposes tool calls; the Tool Broker is the only
    thing that executes them. The loop is bounded by the role's contract max_turns and the budget ledger."""

    role_name: str = "agent"
    model_role: str = "reasoning"
    system_prompt: str = ""

    def __init__(
        self,
        role_name: str | None = None,
        model_role: str | None = None,
        system_prompt: str | None = None,
    ) -> None:
        if role_name is not None:
            self.role_name = role_name
        if model_role is not None:
            self.model_role = model_role
        if system_prompt is not None:
            self.system_prompt = system_prompt

    def run(self, ctx: AgentContext, deps: AgentDeps) -> AgentResult:
        role = ctx.contract.agent_roles.get(self.role_name)
        allowed = list(role.allowed_tools) if role else []
        max_turns = role.max_turns if role else 3
        model = deps.router.model_for(self.model_role)

        tool_block = (
            "\n".join(f"  - {t}  input {TOOL_SCHEMAS.get(t, '{}')}" for t in allowed) or "  (none)"
        )
        system = (
            self.system_prompt
            + "\n\n"
            + OUTPUT_PROTOCOL.format(tools=tool_block, max_turns=max_turns)
        )
        messages: list[dict] = [
            {"role": "system", "content": system},
            {"role": "user", "content": self._context_block(ctx)},
        ]

        used_tools: list[str] = []
        turns = 0
        final: dict | None = None

        for _ in range(max_turns):
            if not deps.ledger.can_take_turn().allowed:
                break
            deps.ledger.record_turn()
            turns += 1

            completion = deps.client.complete(messages, model=model, json_mode=True)
            deps.ledger.record_tokens(completion.tokens)

            try:
                data = extract_json(completion.text, repair=deps.repair)
            except JSONRepairError:
                messages.append(
                    {
                        "role": "user",
                        "content": "That was not valid JSON. Reply with exactly one JSON object per the schema.",
                    }
                )
                continue

            deps.emit(
                "agent_message", self.role_name, {"thought": data.get("thought", ""), "turn": turns}
            )
            messages.append({"role": "assistant", "content": completion.text})

            for req in data.get("tool_requests") or []:
                tool = req.get("tool", "")
                tool_input = req.get("input") or {}
                result = deps.broker.request_tool_call(self.role_name, tool, tool_input)
                used_tools.append(tool)
                payload = (
                    result.output if result.allowed else {"blocked_reason": result.blocked_reason}
                )
                messages.append(
                    {
                        "role": "user",
                        "content": json.dumps(
                            {"tool": tool, "allowed": result.allowed, "result": payload}
                        ),
                    }
                )

            final = data.get("final_claim")
            if final:
                break

        if not isinstance(final, dict):
            final = self._fallback_final()

        evidence = self._build_evidence(final)
        claim = self._build_claim(final, used_tools, evidence)
        deps.emit(
            "agent_claim",
            self.role_name,
            {"claim": claim.claim, "confidence": claim.confidence, "hypothesis": claim.hypothesis},
        )
        logger.info(
            "agent_done",
            role=self.role_name,
            hypothesis=claim.hypothesis,
            confidence=claim.confidence,
        )
        return AgentResult(
            agent_name=self.role_name,
            role_name=self.role_name,
            claim=claim,
            evidence=evidence,
            raw_final=final,
            turns_used=turns,
            tool_calls=used_tools,
        )

    def _context_block(self, ctx: AgentContext) -> str:
        inc = ctx.incident
        lines = [
            "INCIDENT",
            f"Title: {inc.get('title', '')}",
            f"Service: {inc.get('service', '')}",
            f"Severity: {inc.get('severity', '')}",
            "Symptoms:",
        ]
        lines += [f"- {s}" for s in inc.get("symptoms", [])]
        if ctx.prior_claims:
            lines.append("")
            lines.append("PRIOR AGENT CLAIMS:")
            for c in ctx.prior_claims:
                lines.append(
                    f"- {c.agent_name} [{c.hypothesis or 'n/a'}] (conf {c.confidence}): {c.claim}"
                )
        return "\n".join(lines)

    def _build_evidence(self, final: dict) -> list[EvidenceItem]:
        items: list[EvidenceItem] = []
        raw_evidence = final.get("evidence")
        if not isinstance(raw_evidence, list):
            return items
        for raw in raw_evidence:
            if not isinstance(raw, dict):
                continue
            etype = raw.get("evidence_type")
            if etype not in VALID_EVIDENCE_TYPES:
                etype = "log"
            try:
                items.append(
                    EvidenceItem(
                        agent_name=self.role_name,
                        evidence_type=etype,
                        source_tool=str(raw.get("source_tool", "")),
                        claim=str(raw.get("claim", "")),
                        supports=[str(s) for s in raw.get("supports", [])],
                        confidence=float(raw.get("confidence", 0.0)),
                        payload=raw if isinstance(raw, dict) else {},
                    )
                )
            except (TypeError, ValueError):
                continue
        return items

    def _build_claim(
        self, final: dict, used_tools: list[str], evidence: list[EvidenceItem]
    ) -> AgentClaim:
        try:
            confidence = float(final.get("confidence", 0.0))
        except (TypeError, ValueError):
            confidence = 0.0
        declared = final.get("tool_calls_used", [])
        declared = [str(t) for t in declared] if isinstance(declared, list) else []
        hypothesis = final.get("hypothesis")
        return AgentClaim(
            agent_name=self.role_name,
            role=self.role_name,
            claim=str(final.get("claim", "")),
            confidence=confidence,
            evidence_refs=[e.claim for e in evidence],
            tool_calls=used_tools or declared,
            hypothesis=str(hypothesis) if hypothesis is not None else None,
        )

    def _fallback_final(self) -> dict:
        return {
            "hypothesis": "inconclusive",
            "claim": "insufficient evidence to reach a conclusion",
            "confidence": 0.1,
            "proposed_action": "none",
            "evidence": [],
            "tool_calls_used": [],
        }
