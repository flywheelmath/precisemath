import uuid
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response

from ..models import Assessment, Assignment, Attempt, Enrollment, Player, Section

User = get_user_model()


def _accessible_sections_qs(request):
    """Superusers see all sections; staff teachers see sections they teach."""
    qs = Section.objects.filter(is_active=True)
    if request.user.is_superuser:
        return qs
    player = getattr(request.user, "player", None)
    if not player:
        return qs.none()
    return qs.filter(teachers=player)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def sync_sections_view(request):
    """Idempotent roster sync from stripped CSV payload (no PII)."""
    raw_sections = request.data.get("sections")
    if not isinstance(raw_sections, list):
        return Response(
            {"detail": "sections must be a list."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    synced = []
    missing_players = set()

    with transaction.atomic():
        for entry in raw_sections:
            external_id = str(entry.get("section_id", "")).strip()
            if not external_id:
                continue

            name = str(entry.get("name", "")).strip()
            teacher_ids = list(dict.fromkeys(entry.get("teacher_ids") or []))
            player_ids = list(dict.fromkeys(entry.get("player_ids") or []))

            section, _ = Section.objects.update_or_create(
                external_id=external_id,
                defaults={"name": name or external_id, "is_active": True},
            )

            valid_teachers = Player.objects.filter(id__in=teacher_ids)
            section.teachers.set(valid_teachers)

            valid_students = {
                str(p.id): p for p in Player.objects.filter(id__in=player_ids)
            }
            for pid in player_ids:
                if str(pid) not in valid_students:
                    missing_players.add(str(pid))

            active_ids = set(valid_students.keys())
            for pid, student in valid_students.items():
                Enrollment.objects.update_or_create(
                    section=section,
                    player=student,
                    defaults={"is_active": True},
                )
            section.enrollments.exclude(player_id__in=active_ids).update(
                is_active=False
            )

            synced.append(
                {
                    "id": str(section.id),
                    "section_id": section.external_id,
                    "name": section.name,
                    "teacher_count": valid_teachers.count(),
                    "enrollment_count": len(active_ids),
                }
            )

    return Response(
        {
            "synced": synced,
            "missing_player_ids": sorted(missing_players),
        },
        status=status.HTTP_200_OK,
    )


def _sync_section_hashes(section: Section, identifier_hashes: list[str]) -> list[dict]:
    """Create/fetch zero-knowledge User+Player rows by hash and sync enrollments."""
    clean_hashes = list(dict.fromkeys(h.strip() for h in identifier_hashes if h and str(h).strip()))
    active_player_ids = set()
    students_out = []

    for h in clean_hashes:
        user, _ = User.objects.get_or_create(
            identifier_hash=h,
            defaults={"username": h},
        )
        player, _ = Player.objects.get_or_create(user=user)
        Enrollment.objects.update_or_create(
            section=section,
            player=player,
            defaults={"is_active": True},
        )
        active_player_ids.add(player.id)
        students_out.append(
            {
                "player_id": str(player.id),
                "pseudonym": getattr(player, "pseudonym", ""),
                "identifier_hash": h,
            }
        )

    section.enrollments.exclude(player_id__in=active_player_ids).update(is_active=False)
    return students_out


@api_view(["GET", "POST"])
@permission_classes([IsAdminUser])
def sections_list_view(request):
    if request.method == "GET":
        sections = (
            _accessible_sections_qs(request)
            .annotate(
                enrollment_count=Count(
                    "enrollments", filter=Q(enrollments__is_active=True), distinct=True
                ),
                assignment_count=Count(
                    "assignments", filter=Q(assignments__is_open=True), distinct=True
                ),
            )
            .order_by("external_id")
        )
        return Response(
            [
                {
                    "id": str(s.id),
                    "section_id": s.external_id,
                    "name": s.name,
                    "teacher_ids": [str(t.id) for t in s.teachers.all()],
                    "enrollment_count": s.enrollment_count,
                    "assignment_count": s.assignment_count,
                }
                for s in sections
            ]
        )

    name = str(request.data.get("name") or "").strip()
    if not name:
        return Response(
            {"detail": "Section name is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    external_id = str(request.data.get("section_id") or "").strip() or f"sec-{uuid.uuid4().hex[:8]}"
    identifier_hashes = request.data.get("identifier_hashes") or []

    with transaction.atomic():
        section = Section.objects.create(
            external_id=external_id,
            name=name,
            is_active=True,
        )
        teacher_player = getattr(request.user, "player", None)
        if teacher_player:
            section.teachers.add(teacher_player)

        students = _sync_section_hashes(section, identifier_hashes)

    return Response(
        {
            "id": str(section.id),
            "section_id": section.external_id,
            "name": section.name,
            "teacher_ids": [str(t.id) for t in section.teachers.all()],
            "students": students,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAdminUser])
def section_detail_view(request, section_id):
    section = get_object_or_404(_accessible_sections_qs(request), id=section_id)

    if request.method == "DELETE":
        section.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    if request.method == "PATCH":
        with transaction.atomic():
            if "name" in request.data:
                section.name = str(request.data["name"]).strip()
            if "teacher_ids" in request.data:
                section.teachers.set(
                    Player.objects.filter(id__in=request.data["teacher_ids"])
                )
            if "is_active" in request.data:
                section.is_active = bool(request.data["is_active"])
            section.save()

            if "identifier_hashes" in request.data:
                _sync_section_hashes(section, request.data["identifier_hashes"] or [])

    enrollments = (
        section.enrollments.filter(is_active=True)
        .select_related("player")
        .order_by("player__pseudonym")
    )
    return Response(
        {
            "id": str(section.id),
            "section_id": section.external_id,
            "name": section.name,
            "teacher_ids": [str(t.id) for t in section.teachers.all()],
            "students": [
                {
                    "player_id": str(e.player_id),
                    "pseudonym": e.player.pseudonym,
                    "identifier_hash": getattr(e.player.user, "identifier_hash", ""),
                }
                for e in enrollments
            ],
        }
    )


@api_view(["GET", "POST"])
@permission_classes([IsAdminUser])
def assignments_view(request):
    if request.method == "GET":
        qs = Assignment.objects.select_related("assessment", "section").prefetch_related(
            "assigned_players"
        )
        assessment_id = request.query_params.get("assessment_id")
        if assessment_id:
            qs = qs.filter(assessment_id=assessment_id)
        section_id = request.query_params.get("section_id")
        if section_id:
            qs = qs.filter(section_id=section_id)
        return Response(
            [
                {
                    "id": str(a.id),
                    "assessment_id": str(a.assessment_id),
                    "section_id": str(a.section_id) if a.section_id else None,
                    "section_external_id": a.section.external_id if a.section else None,
                    "assigned_player_ids": [str(p.id) for p in a.assigned_players.all()],
                    "opens_at": a.opens_at,
                    "due_at": a.due_at,
                    "is_open": a.is_open,
                }
                for a in qs
            ]
        )

    assessment = get_object_or_404(Assessment, id=request.data.get("assessment_id"))
    section = None
    if request.data.get("section_id"):
        section = get_object_or_404(
            _accessible_sections_qs(request), id=request.data["section_id"]
        )

    assignment = Assignment.objects.create(
        assessment=assessment,
        section=section,
        opens_at=request.data.get("opens_at") or None,
        due_at=request.data.get("due_at") or None,
        is_open=bool(request.data.get("is_open", True)),
        created_by=getattr(request.user, "player", None),
    )

    player_ids = request.data.get("player_ids") or []
    if player_ids:
        assignment.assigned_players.set(Player.objects.filter(id__in=player_ids))

    return Response({"id": str(assignment.id)}, status=status.HTTP_201_CREATED)


@api_view(["DELETE"])
@permission_classes([IsAdminUser])
def assignment_detail_view(request, assignment_id):
    assignment = get_object_or_404(Assignment, id=assignment_id)
    assignment.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def my_assignments_view(request):
    player = getattr(request.user, "player", None)
    if not player:
        return Response([])

    active_section_ids = Enrollment.objects.filter(
        player=player, is_active=True
    ).values_list("section_id", flat=True)

    qs = (
        Assignment.objects.filter(is_open=True)
        .filter(
            Q(assigned_players=player)
            | Q(section_id__in=active_section_ids, assigned_players__isnull=True)
        )
        .select_related("assessment", "section")
        .distinct()
        .order_by("due_at", "opens_at")
    )

    submitted_assessment_ids = set(
        Attempt.objects.filter(
            player=player,
            assessment_id__in=[a.assessment_id for a in qs],
        )
        .exclude(submitted_at__isnull=True)
        .values_list("assessment_id", flat=True)
    )

    return Response(
        [
            {
                "id": str(a.id),
                "assessment_id": str(a.assessment_id),
                "assessment_title": a.assessment.title,
                "section_name": a.section.name if a.section else None,
                "opens_at": a.opens_at,
                "due_at": a.due_at,
                "is_open": a.is_open,
                "is_submitted": a.assessment_id in submitted_assessment_ids,
            }
            for a in qs
        ]
    )
