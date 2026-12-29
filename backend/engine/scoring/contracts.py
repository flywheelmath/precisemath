from decimal import Decimal, InvalidOperation
from fractions import Fraction
from typing import Any


class ResponseContractError(ValueError):
    """Raised when an incoming player_response violates the item's contract."""


def _valid_choice_ids(config: dict[str, Any]) -> set[str]:
    choices = config.get("choices") or []
    return {str(c["id"]) for c in choices if isinstance(c, dict) and "id" in c}


def validate_response_payload(
    interaction_type: str,
    config: dict[str, Any],
    payload: Any,
) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ResponseContractError("player_response must be a JSON object.")

    payload_type = payload.get("type")
    if payload_type != interaction_type and not (
        interaction_type.startswith("graph_") and payload_type == "graph"
    ):
        raise ResponseContractError(
            f"Response type '{payload_type}' does not match item interaction type '{interaction_type}'."
        )

    if interaction_type == "mc":
        choice_id = payload.get("choice_id")
        if choice_id is not None:
            choice_id = str(choice_id)
            valid_ids = _valid_choice_ids(config)
            if valid_ids and choice_id not in valid_ids:
                raise ResponseContractError(f"Unknown choice_id '{choice_id}'.")
            return {"type": "mc", "choice_id": choice_id}

    if interaction_type == "sata":
        raw_ids = payload.get("choice_ids")
        if not isinstance(raw_ids, list):
            raise ResponseContractError("choice_ids must be a list.")
        deduped = list(dict.fromkeys(str(cid) for cid in raw_ids))
        valid_ids = _valid_choice_ids(config)
        if valid_ids:
            unknown = [cid for cid in deduped if cid not in valid_ids]
            if unknown:
                raise ResponseContractError(f"Unknown choice_ids: {unknown}.")
        return {"type": "sata", "choice_ids": deduped}

    if interaction_type == "numerical":
        raw_val = payload.get("value")
        if raw_val is None or str(raw_val).strip() == "":
            return {"type": "numerical", "value": ""}
        value_str = str(raw_val).strip()
        try:
            if "/" in value_str:
                Fraction(value_str)
            else:
                Decimal(value_str)
        except (InvalidOperation, ValueError, ZeroDivisionError):
            raise ResponseContractError(
                f"Invalid numerical value '{value_str}'."
            )
        return {"type": "numerical", "value": value_str}

    if interaction_type == "constructed_response":
        text = payload.get("text", "")
        if not isinstance(text, str):
            raise ResponseContractError("Constructed response text must be a string.")
        return {"type": "constructed_response", "text": text}

    if interaction_type.startswith("graph_"):
        data = payload.get("data")
        if not isinstance(data, dict):
            raise ResponseContractError("Graph response requires a 'data' object.")
        return {"type": "graph", "data": data}

    raise ResponseContractError(f"Unsupported interaction_type '{interaction_type}'.")
