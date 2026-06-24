import json
from pathlib import Path

import yaml

from boundedops.schemas.contract import Contract


def parse_contract_yaml(text: str) -> Contract:
    data = yaml.safe_load(text)
    return Contract.model_validate(data)


def load_contract(path: Path | str) -> Contract:
    text = Path(path).read_text(encoding="utf-8")
    return parse_contract_yaml(text)


def contract_to_yaml(contract: Contract) -> str:
    return yaml.dump(contract.model_dump(), default_flow_style=False, sort_keys=False)


def contract_to_json(contract: Contract) -> dict:
    return json.loads(contract.model_dump_json())
