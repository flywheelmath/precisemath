from django.db.models import Count
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response

from ..models import Assessment, Attempt


@api_view(["GET"])
@permission_classes([IsAdminUser])
def list_assessment_attempts_view(request, assessment_id):
    assessment = get_object_or_404(Assessment, id=assessment_id)
    total_items = assessment.assessment_items.count()

    attempts = (
        Attempt.objects.filter(assessment=assessment)
        .select_related("player")
        .annotate(answered_count=Count("item_responses", distinct=True))
        .order_by("-created_at")
    )

    payload = [
        {
            "attempt_id": str(a.id),
            "player_id": str(a.player_id),
            "pseudonym": getattr(a.player, "pseudonym", ""),
            "status": (
                "locked"
                if a.is_locked
                else "submitted"
                if a.submitted_at
                else "active"
            ),
            "is_locked": a.is_locked,
            "lock_reason": a.lock_reason or "",
            "started_at": a.created_at.isoformat() if a.created_at else None,
            "submitted_at": a.submitted_at.isoformat() if a.submitted_at else None,
            "answered_count": a.answered_count,
            "total_items": total_items,
        }
        for a in attempts
    ]
    return Response(payload)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def unlock_attempt_view(request, attempt_id):
    attempt = get_object_or_404(Attempt, id=attempt_id)
    if attempt.is_locked or attempt.lock_reason:
        attempt.is_locked = False
        attempt.lock_reason = ""
        attempt.save(update_fields=["is_locked", "lock_reason"])

    return Response({"is_locked": False}, status=status.HTTP_200_OK)
