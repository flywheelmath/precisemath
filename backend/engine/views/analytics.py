from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response

from ..models import Assessment
from ..serializers import AssessmentAnalyticsSerializer
from ..services.analytics import build_assessment_analytics


@api_view(["GET"])
@permission_classes([IsAdminUser])
def assessment_analytics(request, assessment_id):
    assessment = get_object_or_404(Assessment, id=assessment_id)
    payload = build_assessment_analytics(assessment)
    serializer = AssessmentAnalyticsSerializer(payload)
    return Response(serializer.data)
