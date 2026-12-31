from django.db.models import Max, Q
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from ..models import Assessment


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def list_assessments_view(request):
    qs = Assessment.objects.all()

    if not request.user.is_staff:
        player = getattr(request.user, "player", None)
        if not player:
            return Response([], status=status.HTTP_200_OK)

        now = timezone.now()
        active_assignment_filter = (
            Q(assignments__is_open=True)
            & (
                Q(assignments__opens_at__isnull=True)
                | Q(assignments__opens_at__lte=now)
            )
            & (
                Q(assignments__due_at__isnull=True)
                | Q(assignments__due_at__gte=now)
            )
            & (
                Q(
                    assignments__section__is_active=True,
                    assignments__section__enrollments__player=player,
                    assignments__section__enrollments__is_active=True,
                )
                | Q(assignments__assigned_players=player)
            )
        )

        qs = (
            qs.filter(active_assignment_filter)
            .annotate(
                last_assigned_at=Max(
                    "assignments__created_at",
                    filter=active_assignment_filter,
                )
            )
            .order_by("-last_assigned_at")
        )
    else:
        qs = qs.order_by("-created_at")

    return Response(
        [
            {
                "id": str(a.id),
                "title": a.title,
                "item_count": a.assessment_items.count(),
                "time_limit_seconds": a.time_limit_seconds,
                "force_fullscreen": a.force_fullscreen,
                "lock_on_exit": a.lock_on_exit,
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
            }
            for a in qs[:50]
        ],
        status=status.HTTP_200_OK,
    )
