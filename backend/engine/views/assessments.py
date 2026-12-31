from django.db.models import Exists, Max, OuterRef, Q
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from ..models import Assessment, Assignment


@api_view(["GET"])
@permission_classes([AllowAny])
def list_assessments_view(request):
    user = request.user
    is_authenticated = bool(user and user.is_authenticated)
    is_staff = is_authenticated and bool(user.is_staff)

    if is_staff:
        qs = Assessment.objects.all().order_by("-created_at")
        assigned_ids = set()
    elif is_authenticated:
        player = getattr(user, "player", None)
        if player:
            now = timezone.now()
            active_assignment_filter = (
                Q(is_open=True)
                & (Q(opens_at__isnull=True) | Q(opens_at__lte=now))
                & (Q(due_at__isnull=True) | Q(due_at__gte=now))
                & (
                    Q(
                        section__is_active=True,
                        section__enrollments__player=player,
                        section__enrollments__is_active=True,
                    )
                    | Q(assigned_players=player)
                )
            )
            assigned_ids = set(
                Assignment.objects.filter(active_assignment_filter)
                .values_list("assessment_id", flat=True)
            )
            qs = (
                Assessment.objects.filter(Q(id__in=assigned_ids) | Q(is_public=True))
                .annotate(
                    last_assigned_at=Max(
                        "assignments__created_at",
                        filter=Q(assignments__assessment_id__in=assigned_ids),
                    )
                )
                .order_by("-last_assigned_at", "-created_at")
            )
        else:
            assigned_ids = set()
            qs = Assessment.objects.filter(is_public=True).order_by("-created_at")
    else:
        assigned_ids = set()
        qs = Assessment.objects.filter(is_public=True).order_by("-created_at")

    return Response(
        [
            {
                "id": str(a.id),
                "title": a.title,
                "item_count": a.assessment_items.count(),
                "time_limit_seconds": a.time_limit_seconds,
                "force_fullscreen": a.force_fullscreen,
                "lock_on_exit": a.lock_on_exit,
                "is_public": bool(a.is_public),
                "is_assigned": a.id in assigned_ids,
            }
            for a in qs
        ],
        status=status.HTTP_200_OK,
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def list_public_assessments_view(request):
    q = (request.query_params.get("q") or "").strip()
    qs = Assessment.objects.filter(is_public=True).order_by("-created_at")

    if q:
        qs = qs.filter(Q(title__en__icontains=q) | Q(title__es__icontains=q))

    return Response(
        [
            {
                "id": str(a.id),
                "title": a.title,
                "item_count": a.assessment_items.count(),
                "time_limit_seconds": a.time_limit_seconds,
                "force_fullscreen": a.force_fullscreen,
                "lock_on_exit": a.lock_on_exit,
                "is_public": True,
                "is_assigned": False,
            }
            for a in qs[:50]
        ],
        status=status.HTTP_200_OK,
    )
