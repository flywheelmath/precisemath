from decimal import Decimal, InvalidOperation
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response

from ..models import Assessment, Attempt, ItemResponse


@api_view(["GET"])
@permission_classes([IsAdminUser])
def list_manual_grades_view(request, assessment_id):
    assessment = get_object_or_404(Assessment, id=assessment_id)

    responses = (
        ItemResponse.objects.filter(
            attempt__assessment=assessment,
            needs_manual_grade=True,
        )
        .select_related("attempt", "attempt__player", "item")
        .order_by("attempt__created_at", "id")
    )

    payload = [
        {
            "response_id": str(r.id),
            "attempt_id": str(r.attempt_id),
            "player_id": str(r.attempt.player_id),
            "pseudonym": getattr(r.attempt.player, "pseudonym", ""),
            "item_id": str(r.item_id),
            "prompt": getattr(r.item, "prompt", ""),
            "max_points": float(getattr(r.assessment_item, "max_points", 1.0)),
            "response_text": (
                r.payload.get("text", "") if isinstance(r.payload, dict) else str(r.payload)
            ),
            "current_score": float(r.score) if r.score is not None else None,
            "submitted_at": (
                r.attempt.submitted_at.isoformat() if r.attempt.submitted_at else None
            ),
        }
        for r in responses
    ]
    return Response(payload)


@api_view(["PATCH"])
@permission_classes([IsAdminUser])
def grade_response_view(request, response_id):
    item_response = get_object_or_404(ItemResponse, id=response_id)
    raw_score = request.data.get("score")

    if raw_score is None or str(raw_score).strip() == "":
        return Response(
            {"detail": "score is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        score_val = Decimal(str(raw_score))
    except InvalidOperation:
        return Response(
            {"detail": "score must be a valid number."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    max_points = Decimal(str(getattr(item_response.assessment_item, "max_points", 1)))
    if score_val < 0 or score_val > max_points:
        return Response(
            {"detail": f"score must be between 0 and {max_points}."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    item_response.score = score_val
    item_response.needs_manual_grade = False
    update_fields = ["score", "needs_manual_grade"]

    if hasattr(item_response, "feedback") and "feedback" in request.data:
        item_response.feedback = str(request.data.get("feedback", ""))
        update_fields.append("feedback")

    item_response.save(update_fields=update_fields)

    return Response(
        {
            "response_id": str(item_response.id),
            "score": float(item_response.score),
            "needs_manual_grade": item_response.needs_manual_grade,
        }
    )


@api_view(["GET"])
@permission_classes([IsAdminUser])
def attempt_detail_for_grading_view(request, attempt_id):
    attempt = get_object_or_404(
        Attempt.objects.select_related("assessment", "player"),
        id=attempt_id,
    )
    assessment_items = (
        attempt.assessment.assessment_items.select_related("item").order_by("order", "id")
    )
    responses_by_item = {
        r.item_id: r for r in attempt.item_responses.select_related("item").all()
    }

    items_payload = []
    total_score = Decimal("0")
    total_max = Decimal("0")

    for ai in assessment_items:
        item = ai.item
        resp = responses_by_item.get(item.id)
        max_pts = Decimal(str(ai.max_points))
        total_max += max_pts
        current_score = (
            Decimal(str(resp.score)) if (resp and resp.score is not None) else None
        )
        if current_score is not None:
            total_score += current_score

        items_payload.append(
            {
                "response_id": str(resp.id) if resp else None,
                "item_id": str(item.id),
                "interaction_type": ai.interaction_type,
                "prompt": getattr(item, "prompt", ""),
                "max_points": float(max_pts),
                "payload": resp.payload if resp else None,
                "score": float(current_score) if current_score is not None else None,
                "needs_manual_grade": bool(resp.needs_manual_grade) if resp else False,
                "feedback": getattr(resp, "feedback", "") if resp else "",
            }
        )

    return Response(
        {
            "attempt_id": str(attempt.id),
            "assessment_id": str(attempt.assessment_id),
            "player_id": str(attempt.player_id),
            "pseudonym": getattr(attempt.player, "pseudonym", ""),
            "submitted_at": (
                attempt.submitted_at.isoformat() if attempt.submitted_at else None
            ),
            "total_score": float(total_score),
            "total_max": float(total_max),
            "items": items_payload,
        }
    )
