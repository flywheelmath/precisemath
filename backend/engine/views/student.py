from django.core.exceptions import ObjectDoesNotExist
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from ..models import Assessment, AssessmentItem, Attempt, ItemResponse
from ..scoring.contracts import ResponseContractError, validate_response_payload
from ..scoring.validators import grade_response
from ..serializers import StudentAssessmentItemSerializer
from ..services import create_guest_player, resolve_player
from ..services.attempts import compute_resume_index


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

    user = request.user if request.user.is_authenticated else player.user
    is_superuser = bool(user and user.is_superuser)
    is_staff = bool(user and (user.is_staff or user.is_superuser))

    return Response(
        {
            "id": str(player.id),
            "pseudonym": player.pseudonym,
            "is_guest": player.is_guest,
            "is_staff": is_staff,
            "is_superuser": is_superuser,
        },
        status=status.HTTP_200_OK,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def start_attempt_view(request, assessment_id):
    try:
        player = resolve_player(request)
    except ObjectDoesNotExist:
        return Response(
            {"detail": "Authentication or guest token required."},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    assessment = get_object_or_404(Assessment, id=assessment_id)

    user = request.user if request.user.is_authenticated else player.user
    is_staff = bool(user and (user.is_staff or user.is_superuser))

    if not assessment.is_public and not is_staff:
        if player.is_guest:
            return Response(
                {"detail": "Guests can only start public assessments."},
                status=status.HTTP_403_FORBIDDEN,
            )

        now = timezone.now()
        has_active_assignment = (
            assessment.assignments.filter(is_open=True)
            .filter(Q(opens_at__isnull=True) | Q(opens_at__lte=now))
            .filter(Q(due_at__isnull=True) | Q(due_at__gte=now))
            .filter(
                Q(
                    section__is_active=True,
                    section__enrollments__player=player,
                    section__enrollments__is_active=True,
                )
                | Q(assigned_players=player)
            )
            .exists()
        )
        if not has_active_assignment:
            return Response(
                {"detail": "This assessment is not assigned to you."},
                status=status.HTTP_403_FORBIDDEN,
            )

    language = request.data.get("language", "en")

    attempt, created = Attempt.objects.get_or_create(
        assessment=assessment,
        player=player,
        submitted_at__isnull=True,
        defaults={"language": language},
    )

    assessment_items = assessment.assessment_items.select_related("item").order_by("order")
    ordered_items = StudentAssessmentItemSerializer(assessment_items, many=True).data
    existing_responses = {
        str(r.assessment_item_id): r.payload for r in attempt.item_responses.all()
    }
    resume_index = compute_resume_index(attempt, assessment_items)

    return Response(
        {
            "attempt_id": str(attempt.id),
            "is_locked": attempt.is_locked,
            "lock_reason": attempt.lock_reason or "",
            "submitted_at": attempt.submitted_at.isoformat() if attempt.submitted_at else None,
            "assessment": {
                "id": str(assessment.id),
                "title": assessment.title,
                "force_fullscreen": assessment.force_fullscreen,
                "lock_on_exit": assessment.lock_on_exit,
                "time_limit_seconds": assessment.time_limit_seconds,
            },
            "items": ordered_items,
            "initial_responses": existing_responses,
            "resume_index": resume_index,
        },
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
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
        return Response({"detail": "Attempt is locked."}, status=status.HTTP_409_CONFLICT)
    if attempt.submitted_at is not None:
        return Response(
            {"detail": "Attempt has already been submitted."},
            status=status.HTTP_409_CONFLICT,
        )

    assessment_item_id = request.data.get("assessment_item_id")
    item_id = request.data.get("item_id")

    if assessment_item_id:
        assessment_item = get_object_or_404(
            AssessmentItem.objects.select_related("item"),
            id=assessment_item_id,
            assessment=attempt.assessment,
        )
    else:
        assessment_item = get_object_or_404(
            AssessmentItem.objects.select_related("item"),
            item_id=item_id,
            assessment=attempt.assessment,
        )

    item = assessment_item.item
    raw_payload = request.data.get("payload", {})
    config = {"choices": item.options} if item.options else {}

    try:
        clean_payload = validate_response_payload(
            assessment_item.interaction_type,
            config,
            raw_payload,
        )
    except ResponseContractError as exc:
        return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

    result = grade_response(
        assessment_item.scoring_strategy,
        clean_payload,
        item.correct_response,
        assessment_item.max_points,
    )

    resp_obj, _ = ItemResponse.objects.update_or_create(
        attempt=attempt,
        assessment_item=assessment_item,
        defaults={
            "item": item,
            "interaction_type": assessment_item.interaction_type,
            "payload": clean_payload,
            "score": result.score,
            "max_points": result.max_points,
            "needs_manual_grade": result.needs_manual_grade,
            "scoring_strategy_used": assessment_item.scoring_strategy,
        },
    )

    return Response(
        {
            "response_id": str(resp_obj.id),
            "assessment_item_id": str(assessment_item.id),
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
    if not attempt.is_locked:
        attempt.is_locked = True
        attempt.lock_reason = str(request.data.get("reason", "navigated_away"))[:100]
        attempt.save(update_fields=["is_locked", "lock_reason"])

    return Response(
        {"is_locked": True, "lock_reason": attempt.lock_reason},
        status=status.HTTP_200_OK,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def submit_attempt_view(request, attempt_id):
    try:
        player = resolve_player(request)
    except ObjectDoesNotExist:
        return Response({"detail": "Unauthorized."}, status=status.HTTP_401_UNAUTHORIZED)

    attempt = get_object_or_404(Attempt, id=attempt_id, player=player)
    if attempt.is_locked:
        return Response({"detail": "Attempt is locked."}, status=status.HTTP_409_CONFLICT)

    if attempt.submitted_at is None:
        attempt.submitted_at = timezone.now()
        attempt.save(update_fields=["submitted_at"])

    return Response(
        {"attempt_id": str(attempt.id), "submitted_at": attempt.submitted_at},
        status=status.HTTP_200_OK,
    )
