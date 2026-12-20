from django.core.exceptions import ObjectDoesNotExist
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response

from .models import Assessment, Attempt, Item, ItemResponse
from .scoring.validators import grade_response
from .services import create_guest_player, resolve_player


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def player_view(request):
    if request.method == "POST":
        player = create_guest_player()
        return Response(
            {"id": str(player.id), "pseudonym": player.pseudonym, "is_guest": True},
            status=status.HTTP_201_CREATED,
        )

    try:
        player = resolve_player(request)
    except ObjectDoesNotExist:
        return Response({"detail": "Player not found."}, status=status.HTTP_404_NOT_FOUND)

    return Response(
        {"id": str(player.id), "pseudonym": player.pseudonym, "is_guest": player.is_guest},
        status=status.HTTP_200_OK,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def start_attempt_view(request, assessment_id):
    try:
        player = resolve_player(request)
    except ObjectDoesNotExist:
        return Response({"detail": "Authentication or guest token required."}, status=status.HTTP_401_UNAUTHORIZED)

    assessment = get_object_or_404(Assessment, id=assessment_id)
    language = request.data.get("language", "en")

    attempt = Attempt.objects.create(
        assessment=assessment,
        player=player,
        language=language,
    )

    items = Item.objects.filter(id__in=assessment.item_ids)
    items_by_id = {str(i.id): i for i in items}
    ordered_items = [
        {
            "id": str(items_by_id[iid].id),
            "interaction_type": items_by_id[iid].interaction_type,
            "content": items_by_id[iid].content,
            "config": items_by_id[iid].config,
            "max_points": items_by_id[iid].max_points,
        }
        for iid in assessment.item_ids
        if iid in items_by_id
    ]

    return Response(
        {
            "attempt_id": str(attempt.id),
            "assessment": {
                "id": str(assessment.id),
                "title": assessment.title,
                "force_fullscreen": assessment.force_fullscreen,
                "lock_on_exit": assessment.lock_on_exit,
                "time_limit_seconds": assessment.time_limit_seconds,
            },
            "items": ordered_items,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def submit_response_view(request, attempt_id):
    try:
        player = resolve_player(request)
    except ObjectDoesNotExist:
        return Response({"detail": "Unauthorized."}, status=status.HTTP_401_UNAUTHORIZED)

    attempt = get_object_or_404(Attempt, id=attempt_id, player=player)
    if attempt.is_locked:
        return Response({"detail": "Attempt is locked."}, status=status.HTTP_403_FORBIDDEN)

    item = get_object_or_404(Item, id=request.data.get("item_id"))
    payload = request.data.get("payload", {})

    result = grade_response(item.scoring_strategy, payload, item.correct_response, item.max_points)

    resp_obj, _ = ItemResponse.objects.update_or_create(
        attempt=attempt,
        item=item,
        defaults={
            "payload": payload,
            "score": result.score,
            "max_points": result.max_points,
            "needs_manual_grade": result.needs_manual_grade,
            "scoring_strategy_used": item.scoring_strategy,
        },
    )

    return Response(
        {
            "response_id": str(resp_obj.id),
            "score": resp_obj.score,
            "max_points": resp_obj.max_points,
            "needs_manual_grade": resp_obj.needs_manual_grade,
        },
        status=status.HTTP_200_OK,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def lock_attempt_view(request, attempt_id):
    try:
        player = resolve_player(request)
    except ObjectDoesNotExist:
        return Response({"detail": "Unauthorized."}, status=status.HTTP_401_UNAUTHORIZED)

    attempt = get_object_or_404(Attempt, id=attempt_id, player=player)
    attempt.is_locked = True
    attempt.lock_reason = str(request.data.get("reason", "navigated_away"))[:100]
    attempt.save(update_fields=["is_locked", "lock_reason"])
    return Response({"is_locked": True, "lock_reason": attempt.lock_reason}, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def unlock_attempt_view(request, attempt_id):
    attempt = get_object_or_404(Attempt, id=attempt_id)
    attempt.is_locked = False
    attempt.lock_reason = ""
    attempt.save(update_fields=["is_locked", "lock_reason"])
    return Response({"is_locked": False}, status=status.HTTP_200_OK)
