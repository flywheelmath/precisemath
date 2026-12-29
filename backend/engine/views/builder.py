from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response

from ..models import Assessment, AssessmentItem, Item
from ..services.translation import translate_preserving_math
from ..utils.constants import CALCULATOR_TYPES


@api_view(["GET", "POST"])
@permission_classes([IsAdminUser])
def items_builder_view(request):
    """List reusable items for the builder or create a new bilingual item."""
    if request.method == "GET":
        items = Item.objects.all().order_by("-created_at")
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
    stimulus = (
        {k: str(v).strip() for k, v in raw_stimulus.items() if str(v).strip()}
        if isinstance(raw_stimulus, dict)
        else {}
    )

    item = Item.objects.create(
        stimulus=stimulus,
        prompt={
            "en": str(prompt.get("en", "")).strip(),
            "es": str(prompt.get("es", "")).strip(),
        },
        supported_modes=request.data.get("supported_modes") or [],
        options=request.data.get("options") or [],
        correct_response=request.data.get("correct_response") or {},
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
