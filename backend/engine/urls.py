from django.urls import path
from . import views

app_name = "engine"

urlpatterns = [
    path("player/", views.player_view, name="engine-player"),
    path("assessments/<uuid:assessment_id>/attempts/", views.start_attempt_view, name="engine-start-attempt"),
    path("attempts/<uuid:attempt_id>/responses/", views.submit_response_view, name="engine-submit-response"),
    path("attempts/<uuid:attempt_id>/lock/", views.lock_attempt_view, name="engine-lock-attempt"),
    path("attempts/<uuid:attempt_id>/unlock/", views.unlock_attempt_view, name="engine-unlock-attempt"),
]
