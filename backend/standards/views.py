from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticatedOrReadOnly
from rest_framework.response import Response

from .models import Standard


@api_view(["GET"])
@permission_classes([IsAuthenticatedOrReadOnly])
def standards_list_view(request):
    qs = Standard.objects.all()

    domain = request.query_params.get("domain")
    if domain:
        qs = qs.filter(domain_code=domain)

    grade = request.query_params.get("grade")
    if grade:
        qs = qs.filter(grade_level_code=grade)

    data = list(
        qs.values(
            "code",
            "grade_level_code",
            "category_code",
            "domain_code",
            "description",
        )
    )
    return Response(data)


@api_view(["GET"])
@permission_classes([IsAuthenticatedOrReadOnly])
def standard_graph_view(request, code):
    std = get_object_or_404(Standard, code=code)
    prereqs = std.incoming_edges.select_related("source").values(
        "source_id", "relationship"
    )
    unlocks = std.outgoing_edges.select_related("target").values(
        "target_id", "relationship"
    )
    return Response(
        {
            "code": std.code,
            "prerequisites": list(prereqs),
            "unlocks": list(unlocks),
        }
    )
