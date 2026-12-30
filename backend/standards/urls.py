from django.urls import path
from . import views

app_name = "standards"

urlpatterns = [
    path("", views.standards_list_view, name="standards-list"),
    path("<str:code>/graph/", views.standard_graph_view, name="standard-graph"),
]
