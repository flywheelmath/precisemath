from django.urls import path
from . import views

app_name = "engine"

urlpatterns = [
    path("assessments/", views.list_assessments_view, name="engine-list-assessments"),
    path("assessments/<uuid:assessment_id>/attempts/list/", views.list_assessment_attempts_view, name="assessment-attempts-list"),
    path("assessments/<uuid:assessment_id>/speed-grader/", views.list_manual_grades_view, name="assessment-speed-grader"),
    path("assessments/<uuid:assessment_id>/attempts/", views.start_attempt_view, name="engine-start-attempt"),
    path("assessments/<uuid:assessment_id>/analytics/", views.assessment_analytics, name="assessment-analytics"),
    path("attempts/<uuid:attempt_id>/responses/", views.submit_response_view, name="engine-submit-response"),
    path("attempts/<uuid:attempt_id>/lock/", views.lock_attempt_view, name="engine-lock-attempt"),
    path("attempts/<uuid:attempt_id>/unlock/", views.unlock_attempt_view, name="engine-unlock-attempt"),
    path("attempts/<uuid:attempt_id>/submit/", views.submit_attempt_view, name="engine-submit-attempt"),
    path("attempts/<uuid:attempt_id>/grade-detail/", views.attempt_detail_for_grading_view, name="attempt-grade-detail"),
    path("player/", views.player_view, name="engine-player"),
    path("responses/<uuid:response_id>/grade/", views.grade_response_view, name="response-grade"),
    path("items/", views.items_builder_view, name="items-builder"),
    path("assessments/create/", views.create_assessment_view, name="assessment-create"),
    path("translate/", views.translate_text_view, name="engine-translate"),
]
