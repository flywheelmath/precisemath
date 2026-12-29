from ..models import Attempt, ItemResponse


def get_attempt_status(attempt: Attempt) -> str:
    if attempt.is_locked:
        return "locked"
    if attempt.submitted_at is not None:
        return "submitted"
    return "in_progress"


def compute_resume_index(attempt: Attempt, assessment_items) -> int:
    latest_response = (
        ItemResponse.objects.filter(attempt=attempt)
        .order_by("-updated_at")
        .first()
    )
    if not latest_response:
        return 0

    ordered_ids = [ai.id for ai in assessment_items]
    try:
        return ordered_ids.index(latest_response.assessment_item_id)
    except ValueError:
        return 0
