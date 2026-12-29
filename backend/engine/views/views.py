import json
import os
import re
import statistics
import subprocess
import sys
from decimal import Decimal, InvalidOperation
from django.core.exceptions import ObjectDoesNotExist
from django.db.models import Avg, Count, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from pathlib import Path
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response

from .models import Assessment, AssessmentItem, Attempt, Item, ItemResponse
from .scoring.contracts import ResponseContractError, validate_response_payload
from .scoring.validators import grade_response
from .serializers import StudentAssessmentItemSerializer, AssessmentAnalyticsSerializer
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

    user = request.user if request.user.is_authenticated else player.user
    is_staff = bool(user and (user.is_staff or user.is_superuser))

    return Response(
        {
            "id": str(player.id),
            "pseudonym": player.pseudonym,
            "is_guest": player.is_guest,
            "is_staff": is_staff,
        },
        status=status.HTTP_200_OK,
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def list_assessments_view(request):
    assessments = Assessment.objects.order_by("-created_at")
    data = [
        {
            "id": str(a.id),
            "title": a.title,
            "force_fullscreen": a.force_fullscreen,
            "lock_on_exit": a.lock_on_exit,
            "time_limit_seconds": a.time_limit_seconds,
            "item_count": a.assessment_items.count(),
        }
        for a in assessments
    ]
    return Response(data, status=status.HTTP_200_OK)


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
@permission_classes([AllowAny])
def start_attempt_view(request, assessment_id):
    try:
        player = resolve_player(request)
    except ObjectDoesNotExist:
        return Response({"detail": "Authentication or guest token required."}, status=status.HTTP_401_UNAUTHORIZED)

    assessment = get_object_or_404(Assessment, id=assessment_id)
    language = request.data.get("language", "en")

    attempt, created = Attempt.objects.get_or_create(
        assessment=assessment,
        player=player,
        submitted_at__isnull=True,
        defaults={"language":language},
    )

    assessment_items = assessment.assessment_items.select_related("item").order_by("order")
    ordered_items = StudentAssessmentItemSerializer(assessment_items, many=True).data

    existing_responses = {
        str(r.assessment_item_id): r.payload
        for r in attempt.item_responses.all()
    }

    latest_response = (

        ItemResponse.objects.filter(attempt=attempt)
        .order_by("-updated_at")
        .first()
    )

    if latest_response:
        ordered_ids = [ai.id for ai in assessment_items]
        try:
            resume_index = ordered_ids.index(latest_response.assessment_item_id)
        except ValueError:
            resume_index = 0
    else:
        resume_index = 0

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
            "responses": existing_responses,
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
        return Response(
            {"detail": "Attempt is locked."},
            status=status.HTTP_409_CONFLICT
        )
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
        assessment_item.max_points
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
        status=status.HTTP_200_OK
    )


@api_view(["POST"])
@permission_classes([IsAdminUser])
def unlock_attempt_view(request, attempt_id):
    attempt = get_object_or_404(Attempt, id=attempt_id)
    if attempt.is_locked or attempt.lock_reason:
        attempt.is_locked = False
        attempt.lock_reason = ""
        attempt.save(update_fields=["is_locked", "lock_reason"])

    return Response({"is_locked": False}, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([AllowAny])
def submit_attempt_view(request, attempt_id):
    try:
        player = resolve_player(request)
    except ObjectDoesNotExist:
        return Response({"detail": "Unauthorized."}, status=status.HTTP_401_UNAUTHORIZED)

    attempt = get_object_or_404(Attempt, id=attempt_id, player=player)
    if attempt.is_locked:
        return Response(
            {"detail": "Attempt is locked."},
            status=status.HTTP_409_CONFLICT,
        )

    if attempt.submitted_at is None:
        attempt.submitted_at = timezone.now()
        attempt.save(update_fields=["submitted_at"])

    return Response(
        {"attempt_id": str(attempt.id), "submitted_at": attempt.submitted_at},
        status=status.HTTP_200_OK,
    )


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
        r.item_id: r
        for r in attempt.item_responses.select_related("item").all()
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


def _attempt_status(attempt: Attempt) -> str:
    if attempt.is_locked:
        return "locked"
    if attempt.submitted_at is not None:
        return "submitted"
    return "in_progress"


def _build_histogram(percentages: list[float]) -> list[dict]:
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


@api_view(["GET"])
@permission_classes([IsAdminUser])
def assessment_analytics(request, assessment_id):
    assessment = get_object_or_404(Assessment, id=assessment_id)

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
                "status": _attempt_status(att),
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

    payload = {
        "assessment_id": assessment.id,
        "summary": summary,
        "histogram": _build_histogram(percentages),
        "items": items_data,
        "attempts": attempts_data,
    }
    serializer = AssessmentAnalyticsSerializer(payload)
    return Response(serializer.data)


@api_view(["GET", "POST"])
@permission_classes([IsAdminUser])
def items_builder_view(request):
    """List reusable items for the builder or create a new bilingual item."""
    if request.method == "GET":
        items = Item.objects.all().order_by("-created_at") if hasattr(Item, "created_at") else Item.objects.all()
        payload = [
            {
                "id": str(i.id),
                "stimulus": i.stimulus or {},
                "prompt": i.prompt,
                "supported_modes": i.supported_modes or [],
                "options": i.options or [],
                "correct_response": i.correct_response,
            }
            for i in items
        ]
        return Response(payload, status=status.HTTP_200_OK)

    prompt = request.data.get("prompt")
    if not isinstance(prompt, dict) or not str(prompt.get("en", "")).strip():
        return Response(
            {"detail": "prompt.en is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    raw_stimulus = request.data.get("stimulus")
    if isinstance(raw_stimulus, dict):
        stimulus = {
            k: str(v).strip()
            for k, v in raw_stimulus.items()
            if str(v).strip()
        }
    else:
        stimulus = {}

    supported_modes = request.data.get("supported_modes") or []
    options = request.data.get("options") or []
    correct_response = request.data.get("correct_response")

    item = Item.objects.create(
        stimulus=stimulus,
        prompt={
            "en": str(prompt.get("en", "")).strip(),
            "es": str(prompt.get("es", "")).strip(),
        },
        supported_modes=supported_modes,
        options=options,
        correct_response=correct_response,
    )
    return Response(
        {
            "id": str(item.id),
            "stimulus": item.stimulus or {},
            "prompt": item.prompt,
            "supported_modes": item.supported_modes or [],
            "options": item.options or [],
            "correct_response": item.correct_response,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([IsAdminUser])
def create_assessment_view(request):
    """Create an Assessment and its ordered AssessmentItem rows in one request."""
    title = request.data.get("title")
    if isinstance(title, str):
        title_dict = {"en": title.strip(), "es": ""}
    elif isinstance(title, dict):
        title_dict = {
            "en": str(title.get("en", "")).strip(),
            "es": str(title.get("es", "")).strip(),
        }
    else:
        title_dict = {"en": "", "es": ""}

    if not title_dict["en"]:
        return Response(
            {"detail": "title.en is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    raw_items = request.data.get("items") or []
    if not raw_items:
        return Response(
            {"detail": "Add at least one item to the assessment."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    raw_time_limit = request.data.get("time_limit_seconds")
    time_limit_seconds = None
    if raw_time_limit not in (None, ""):
        try:
            time_limit_seconds = max(0, int(raw_time_limit)) or None
        except (TypeError, ValueError):
            return Response(
                {"detail": "time_limit_seconds must be an integer."},
                status=status.HTTP_400_BAD_REQUEST,
            )

    assessment = Assessment.objects.create(
        title=title_dict,
        force_fullscreen=bool(request.data.get("force_fullscreen", True)),
        lock_on_exit=bool(request.data.get("lock_on_exit", True)),
        time_limit_seconds=time_limit_seconds,
    )

    for order_idx, entry in enumerate(raw_items):
        item = get_object_or_404(Item, id=entry.get("item_id"))
        AssessmentItem.objects.create(
            assessment=assessment,
            item=item,
            order=order_idx,
            interaction_type=str(entry.get("interaction_type", "multiple_choice")),
            scoring_strategy=str(entry.get("scoring_strategy", "exact")),
            max_points=float(entry.get("max_points", 1.0)),
            calculator_enabled=bool(entry.get("calculator_enabled", True)),
        )

    return Response(
        {
            "id": str(assessment.id),
            "title": assessment.title,
            "item_count": len(raw_items),
        },
        status=status.HTTP_201_CREATED,
    )


_MATH_PATTERN = re.compile(r"(\$\$.*?\$\$|\$.*?\$|\\\(.*?\\\)|\\\[.*?\\\])", re.DOTALL)
_TRANSLATE_CLI = Path(__file__).resolve().parent / "translate_cli.py"


def _translate_preserving_math(text: str, source: str = "en", target: str = "es") -> str:
    if not text.strip():
        return ""

    parts = _MATH_PATTERN.split(text)
    out: list[str] = []

    for idx, part in enumerate(parts):
        if idx % 2 == 1:
            out.append(part)
            continue

        if not part:
            continue

        leading = part[: len(part) - len(part.lstrip())]
        trailing = part[len(part.rstrip()) :]
        core = part.strip()

        if not core or not any(ch.isalpha() for ch in core):
            out.append(part)
            continue

        proc = subprocess.run(
            [sys.executable, str(_TRANSLATE_CLI)],
            input=json.dumps({"text": core, "source": source, "target": target}),
            text=True,
            capture_output=True,
            timeout=30,
            env=os.environ.copy(),
        )
        if proc.returncode != 0:
            err = proc.stderr.strip() or proc.stdout.strip() or f"exit code {proc.returncode}"
            raise RuntimeError(err)

        translated = json.loads(proc.stdout)["translated"] or core
        out.append(f"{leading}{translated}{trailing}")

    return "".join(out)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def translate_text_view(request):
    text = str(request.data.get("text", "")).strip()
    source = str(request.data.get("source", "en"))
    target = str(request.data.get("target", "es"))

    if not text:
        return Response({"translated": ""}, status=status.HTTP_200_OK)

    try:
        translated = _translate_preserving_math(text, source=source, target=target)
    except Exception as exc:
        return Response(
            {"detail": f"Translation failed: {exc}"},
            status=status.HTTP_502_BAD_GATEWAY,
        )

    return Response({"translated": translated}, status=status.HTTP_200_OK)
