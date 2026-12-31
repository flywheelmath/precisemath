from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response

from ..models import Assessment, AssessmentItem, Item
from ..services.translation import translate_preserving_math
from ..utils.constants import CALCULATOR_TYPES


def _clean_calculators(raw) -> list[str]:
    if not isinstance(raw, list):
        return []
    allowed = set(CALCULATOR_TYPES)
    return list(dict.fromkeys(c for c in raw if isinstance(c, str) and c in allowed))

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
        is_public=bool(request.data.get("is_public", False)),
        time_limit_seconds=time_limit_seconds,
    )

    for order_idx, entry in enumerate(raw_items):
        item = get_object_or_404(Item, id=entry.get("item_id"))
        calculators = _clean_calculators(entry.get("calculators"))
        AssessmentItem.objects.create(
            assessment=assessment,
            item=item,
            order=order_idx,
            interaction_type=str(entry.get("interaction_type", "multiple_choice")),
            scoring_strategy=str(entry.get("scoring_strategy", "exact")),
            max_points=float(entry.get("max_points", 1.0)),
            calculators=calculators,
        )

    return Response(
        {
            "id": str(assessment.id),
            "title": assessment.title,
            "item_count": len(raw_items),
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "PATCH"])
@permission_classes([IsAdminUser])
def assessment_detail_view(request, assessment_id):
    """Retrieve or update an Assessment and its ordered AssessmentItem rows."""
    assessment = get_object_or_404(Assessment, id=assessment_id)

    if request.method == "GET":
        rows = (
            assessment.assessment_items
            .select_related("item")
            .order_by("order")
        )
        return Response(
            {
                "id": str(assessment.id),
                "title": assessment.title,
                "force_fullscreen": assessment.force_fullscreen,
                "lock_on_exit": assessment.lock_on_exit,
                "is_public": assessment.is_public,
                "time_limit_seconds": assessment.time_limit_seconds,
                "default_calculators": assessment.default_calculators,
                "item_count": rows.count(),
                "items": [
                    {
                        "item_id": str(ai.item_id),
                        "order": ai.order,
                        "interaction_type": ai.interaction_type,
                        "scoring_strategy": ai.scoring_strategy,
                        "max_points": ai.max_points,
                        "calculators": ai.calculators,
                    }
                    for ai in rows
                ],
            },
            status=status.HTTP_200_OK,
        )

    title = request.data.get("title")
    if title is not None:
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
        assessment.title = title_dict

    if "force_fullscreen" in request.data:
        assessment.force_fullscreen = bool(request.data["force_fullscreen"])
    if "lock_on_exit" in request.data:
        assessment.lock_on_exit = bool(request.data["lock_on_exit"])
    if "default_calculators" in request.data:
        assessment.default_calculators = _clean_calculators(request.data["default_calculators"])
    if "is_public" in request.data:
        assessment.is_public = bool(request.data["is_public"])

    if "time_limit_seconds" in request.data:
        raw_time_limit = request.data.get("time_limit_seconds")
        if raw_time_limit in (None, ""):
            assessment.time_limit_seconds = None
        else:
            try:
                assessment.time_limit_seconds = max(0, int(raw_time_limit)) or None
            except (TypeError, ValueError):
                return Response(
                    {"detail": "time_limit_seconds must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

    raw_items = request.data.get("items")
    if raw_items is not None:
        if not raw_items:
            return Response(
                {"detail": "Add at least one item to the assessment."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        assessment.assessment_items.all().delete()
        for order_idx, entry in enumerate(raw_items):
            item = get_object_or_404(Item, id=entry.get("item_id"))
            calculators = _clean_calculators(entry.get("calculators"))
            AssessmentItem.objects.create(
                assessment=assessment,
                item=item,
                order=order_idx,
                interaction_type=str(entry.get("interaction_type", "mc")),
                scoring_strategy=str(entry.get("scoring_strategy", "exact")),
                max_points=float(entry.get("max_points", 1.0)),
                calculators=calculators,
            )

    assessment.save()

    return Response(
        {
            "id": str(assessment.id),
            "title": assessment.title,
            "force_fullscreen": assessment.force_fullscreen,
            "lock_on_exit": assessment.lock_on_exit,
            "is_public": assessment.is_public,
            "time_limit_seconds": assessment.time_limit_seconds,
            "default_calculators": assessment.default_calculators,
            "item_count": assessment.assessment_items.count(),
        },
        status=status.HTTP_200_OK,
    )


@api_view(["POST"])
@permission_classes([IsAdminUser])
def translate_text_view(request):
    text = str(request.data.get("text", "")).strip()
    source = str(request.data.get("source", "en"))
    target = str(request.data.get("target", "es"))

    if not text:
        return Response({"translated": ""}, status=status.HTTP_200_OK)

    try:
        translated = translate_preserving_math(text, source=source, target=target)
    except Exception as exc:
        return Response(
            {"detail": f"Translation failed: {exc}"},
            status=status.HTTP_502_BAD_GATEWAY,
        )

    return Response({"translated": translated}, status=status.HTTP_200_OK)
