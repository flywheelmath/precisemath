from dataclasses import dataclass
from fractions import Fraction
from typing import Any, Callable


@dataclass(frozen=True)
class ScoreResult:
    score: float
    max_points: float
    needs_manual_grade: bool = False


ValidatorFn = Callable[[Any, Any, float], ScoreResult]


def score_exact_match(player_resp: Any, correct_resp: Any, max_points: float) -> ScoreResult:
    is_correct = player_resp == correct_resp
    return ScoreResult(score=max_points if is_correct else 0.0, max_points=max_points)


def score_sata_partial_credit(player_resp: Any, correct_resp: Any, max_points: float) -> ScoreResult:
    selected = set(player_resp.get("selected", [])) if isinstance(player_resp, dict) else set()
    correct = set(correct_resp.get("selected", [])) if isinstance(correct_resp, dict) else set()
    if not correct:
        return ScoreResult(score=0.0, max_points=max_points)

    per_correct = max_points / len(correct)
    hits = len(selected & correct)
    misses = len(selected - correct)
    raw_score = max(0.0, (hits - misses) * per_correct)
    return ScoreResult(score=round(raw_score, 4), max_points=max_points)


def _to_float(val: Any) -> float:
    s = str(val).strip()
    if "/" in s:
        return float(Fraction(s))
    return float(s)

def score_numerical_tolerance(player_resp: Any, correct_resp: Any, max_points: float) -> ScoreResult:
    try:
        actual = _to_float(player_resp.get("value"))
        target = _to_float(correct_resp.get("value"))
        tol = float(correct_resp.get("tolerance", 1e-6))
    except (TypeError, ValueError, ZeroDivisionError, AttributeError):
        return ScoreResult(score=0.0, max_points=max_points)

    return ScoreResult(score=max_points if abs(actual - target) <= tol else 0.0, max_points=max_points)


def score_manual(_player_resp: Any, _correct_resp: Any, max_points: float) -> ScoreResult:
    return ScoreResult(score=0.0, max_points=max_points, needs_manual_grade=True)


VALIDATOR_REGISTRY: dict[str, ValidatorFn] = {
    "exact_match": score_exact_match,
    "sata_partial_credit": score_sata_partial_credit,
    "numerical_tolerance": score_numerical_tolerance,
    "manual": score_manual,
}


def grade_response(strategy: str, player_resp: Any, correct_resp: Any, max_points: float) -> ScoreResult:
    fn = VALIDATOR_REGISTRY.get(strategy)
    if fn is None:
        raise ValueError(f"Unknown scoring strategy: {strategy}")
    return fn(player_resp, correct_resp, max_points)
