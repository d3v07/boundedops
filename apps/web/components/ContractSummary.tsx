import { RawToggle } from "@/components";

interface ContractBudget {
  max_tool_calls: number;
  max_agent_turns: number;
  max_tokens_estimate: number;
  max_wall_clock_seconds: number;
}

interface ContractSummaryProps {
  contract: {
    allowed_tools: string[];
    blocked_tools: string[];
    human_approval_required_for: string[];
    budget: ContractBudget;
  };
  used?: {
    tool_calls?: number;
    agent_turns?: number;
    tokens?: number;
  };
  yaml?: string;
}

function ToolChipGroup({
  label,
  tools,
  tone,
}: {
  label: string;
  tools: string[];
  tone: "ok" | "bad" | "warn";
}) {
  if (!tools || tools.length === 0) return null;

  const chipCls = {
    ok: "bg-ok-soft text-ok",
    bad: "bg-bad-soft text-bad",
    warn: "bg-warn-soft text-warn",
  }[tone];

  const labelCls = {
    ok: "text-ok",
    bad: "text-bad",
    warn: "text-warn",
  }[tone];

  return (
    <div className="flex flex-col gap-1.5">
      <span className={`label ${labelCls}`}>{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {tools.map((tool) => (
          <span
            key={tool}
            className={`${chipCls} rounded-sm font-mono text-[11px] px-2 py-0.5 leading-5`}
          >
            {tool}
          </span>
        ))}
      </div>
    </div>
  );
}

function BudgetRailRow({
  label,
  used,
  max,
}: {
  label: string;
  used: number;
  max: number;
}) {
  const pct = max > 0 ? Math.min(used / max, 1) * 100 : 0;
  const tone =
    pct >= 90 ? "text-bad" : pct >= 70 ? "text-warn" : "text-accent";

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="label">{label}</span>
        <span className={`font-mono text-[11px] tnum ${tone}`}>
          {used.toLocaleString()} / {max.toLocaleString()}
        </span>
      </div>
      <div className="bg-sunken rounded-full h-[3px] overflow-hidden">
        <div
          className="bg-accent h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%` }}
          aria-valuenow={used}
          aria-valuemin={0}
          aria-valuemax={max}
          role="progressbar"
          aria-label={label}
        />
      </div>
    </div>
  );
}

function BudgetLimitsRow({ budget }: { budget: ContractBudget }) {
  const items = [
    { label: "Tool calls", value: budget.max_tool_calls },
    { label: "Agent turns", value: budget.max_agent_turns },
    { label: "Tokens est.", value: budget.max_tokens_estimate.toLocaleString() },
    { label: "Wall clock", value: `${budget.max_wall_clock_seconds}s` },
  ];

  return (
    <div className="flex flex-wrap gap-x-8 gap-y-2">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col gap-0.5">
          <span className="label">{item.label}</span>
          <span className="font-mono tnum text-[13px] text-ink-2">{item.value}</span>
        </div>
      ))}
    </div>
  );
}

export function ContractSummary({ contract, used, yaml }: ContractSummaryProps) {
  const allowed_tools = contract?.allowed_tools ?? [];
  const blocked_tools = contract?.blocked_tools ?? [];
  const human_approval_required_for = contract?.human_approval_required_for ?? [];
  const budget = contract?.budget;

  return (
    <div className="space-y-6">
      {/* Section 1 — Tool access */}
      <div className="space-y-4">
        <ToolChipGroup label="Allowed" tools={allowed_tools} tone="ok" />
        <ToolChipGroup label="Blocked" tools={blocked_tools} tone="bad" />
        <ToolChipGroup label="Needs approval" tools={human_approval_required_for} tone="warn" />
      </div>

      {/* Section 2 — Budget */}
      {budget && (
      <div className="space-y-4">
        {used ? (
          <>
            {used.tool_calls !== undefined && (
              <BudgetRailRow
                label="Tool calls"
                used={used.tool_calls}
                max={budget.max_tool_calls}
              />
            )}
            {used.agent_turns !== undefined && (
              <BudgetRailRow
                label="Agent turns"
                used={used.agent_turns}
                max={budget.max_agent_turns}
              />
            )}
            {used.tokens !== undefined && (
              <BudgetRailRow
                label="Tokens"
                used={used.tokens}
                max={budget.max_tokens_estimate}
              />
            )}
            <div className="flex flex-wrap gap-x-8 gap-y-2 pt-1">
              <div className="flex flex-col gap-0.5">
                <span className="label">Wall clock limit</span>
                <span className="font-mono tnum text-[13px] text-ink-2">
                  {budget.max_wall_clock_seconds}s
                </span>
              </div>
            </div>
          </>
        ) : (
          <BudgetLimitsRow budget={budget} />
        )}
      </div>
      )}

      {/* Section 3 — Raw YAML */}
      {yaml && <RawToggle label="Show YAML" content={yaml} />}
    </div>
  );
}
