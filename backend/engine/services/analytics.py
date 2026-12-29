import statistics
from django.db.models import Avg, Count, Q, Sum

from ..models import Assessment, AssessmentItem, Attempt
from .attempts import get_attempt_status


def build_histogram(percentages: list[float]) -> list[dict]:
    labels = ["0–59%", "60–69%", "70–79%", "80–89%", "90–100%"]
    counts = [0, 0, 0, 0, 0]
    for pct in percentages:
        if pct < 60:
            counts[0] += 1
        elif pct < 70:
            counts[1] += 1
        elif pct < 80:
            counts[2] += 1
        elif pct < 90:
            counts[3] += 1
        else:
            counts[4] += 1
    return [{"label": label, "count": count} for label, count in zip(labels, counts)]


def build_assessment_analytics(assessment: Assessment) -> dict:
    assessment_items = (
        AssessmentItem.objects.filter(assessment=assessment)
        .select_related("item")
        .annotate(
            response_count=Count("item_responses", distinct=True),
            scored_count=Count(
                "item_responses",
                filter=Q(item_responses__score__isnull=False),
                distinct=True,
            ),
            avg_score=Avg(
                "item_responses__score",
                filter=Q(item_responses__score__isnull=False),
            ),
        )
        .order_by("order")
    )

    total_items = len(assessment_items)
    total_max = sum(ai.max_points for ai in assessment_items)

    items_data = []
    for ai in assessment_items:
        pct_correct = None
        if ai.avg_score is not None and ai.max_points > 0:
            pct_correct = round((ai.avg_score / ai.max_points) * 100, 1)
        items_data.append(
            {
                "assessment_item_id": ai.id,
                "item_id": ai.item_id,
                "order": ai.order,
                "interaction_type": ai.interaction_type,
                "prompt": ai.item.prompt,
                "max_points": ai.max_points,
                "response_count": ai.response_count,
                "avg_score": round(ai.avg_score, 2) if ai.avg_score is not None else None,
                "pct_correct": pct_correct,
            }
        )

    attempts = (
        Attempt.objects.filter(assessment=assessment)
        .select_related("player")
        .annotate(
            answered_count=Count("item_responses", distinct=True),
            scored_count=Count(
                "item_responses",
                filter=Q(item_responses__score__isnull=False),
                distinct=True,
            ),
            total_score=Sum(
                "item_responses__score",
                filter=Q(item_responses__score__isnull=False),
            ),
        )
        .order_by("-created_at")
    )

    attempts_data = []
    percentages: list[float] = []
    for att in attempts:
        has_score = att.scored_count > 0 and att.total_score is not None
        score_val = round(att.total_score, 2) if has_score else None
        if has_score and total_max > 0:
            percentages.append((att.total_score / total_max) * 100)

        attempts_data.append(
            {
                "attempt_id": att.id,
                "player_id": att.player_id,
                "pseudonym": att.player.pseudonym,
                "status": get_attempt_status(att),
                "answered_count": att.answered_count,
                "total_items": total_items,
                "total_score": score_val,
                "total_max": total_max,
            }
        )

    if percentages:
        summary = {
            "count": len(percentages),
            "mean": round(statistics.mean(percentages), 1),
            "median": round(statistics.median(percentages), 1),
            "min": round(min(percentages), 1),
            "max": round(max(percentages), 1),
        }
    else:
        summary = {
            "count": 0,
            "mean": None,
            "median": None,
            "min": None,
            "max": None,
        }

    return {
        "assessment_id": assessment.id,
        "summary": summary,
        "histogram": build_histogram(percentages),
        "items": items_data,
        "attempts": attempts_data,
    }
