from django.urls import path
from . import views

app_name = "engine"

urlpatterns = [
    path("player/", views.player_view, name="engine-player"),

    path("assessments/", views.list_assessments_view, name="engine-list-assessments"),
    path("assessments/public/", views.list_public_assessments_view, name="engine-list_public_assessments"),
    path("assessments/create/", views.create_assessment_view, name="assessment-create"),
    path("assessments/<uuid:assessment_id>/", views.assessment_detail_view, name="assessment-detail"),
    path("assessments/<uuid:assessment_id>/attempts/", views.start_attempt_view, name="engine-start-attempt"),
    path("assessments/<uuid:assessment_id>/attempts/list/", views.list_assessment_attempts_view, name="assessment-attempts-list"),
    path("assessments/<uuid:assessment_id>/speed-grader/", views.list_manual_grades_view, name="assessment-speed-grader"),
    path("assessments/<uuid:assessment_id>/analytics/", views.assessment_analytics, name="assessment-analytics"),

    path("attempts/<uuid:attempt_id>/responses/", views.submit_response_view, name="engine-submit-response"),
    path("attempts/<uuid:attempt_id>/lock/", views.lock_attempt_view, name="engine-lock-attempt"),
    path("attempts/<uuid:attempt_id>/unlock/", views.unlock_attempt_view, name="engine-unlock-attempt"),
    path("attempts/<uuid:attempt_id>/submit/", views.submit_attempt_view, name="engine-submit-attempt"),
    path("attempts/<uuid:attempt_id>/grade-detail/", views.attempt_detail_for_grading_view, name="attempt-grade-detail"),
    path("responses/<uuid:response_id>/grade/", views.grade_response_view, name="response-grade"),

    path("items/", views.items_view, name="items-list"),
    path("items/<uuid:item_id>/", views.item_detail_view, name="item-detail"),
    path("topics/", views.topics_view, name="topics-list"),
    path("topics/tree/", views.topic_tree_view, name="topics-tree"),
    path("skills/", views.skills_view, name="skills-list"),

    path("translate/", views.translate_text_view, name="engine-translate"),

    path("sections/sync/", views.sync_sections_view, name="sections-sync"),
    path("sections/", views.sections_list_view, name="sections-list"),
    path("sections/<uuid:section_id>/", views.section_detail_view, name="section-detail"),
    path("assignments/", views.assignments_view, name="assignments-list"),
    path("assignments/<uuid:assignment_id>/", views.assignment_detail_view, name="assignment-detail"),
    path("my-assignments/", views.my_assignments_view, name="my-assignments-list"),

]
