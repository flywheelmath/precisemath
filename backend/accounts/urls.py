from django.urls import path
from . import views

app_name = "accounts"

urlpatterns = [
    path("google/", views.google_signin_view, name="auth-google"),
    path("login/", views.login_view, name="auth-login"),
    path("signup/", views.signup_view, name="auth-signup"),
    path("logout/", views.logout_view, name="auth-logout"),
    path("me/", views.me_view, name="auth-me"),
    path("change-password/", views.change_password_view, name="auth-change-password"),
    path("delete-account/", views.delete_account_view, name="auth-delete-accout"),
    path("anonymization-salt/", views.anonymization_salt_view, name="anonymization-salt"),
]
