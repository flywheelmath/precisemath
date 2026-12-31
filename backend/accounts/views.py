import os
import uuid
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.db import transaction
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser
from rest_framework.response import Response

from .models import User, hash_identifier

@api_view(['POST'])
@permission_classes([AllowAny])
def google_signin_view(request):
    """
    Accepts raw Google ID token,
    hashes the email address in volatile memory,
    purges the email address,
    creates new user if new,
    logs user into zero-knowledge session via Django session cookie.
    """
    token = request.data.get("credential")
    if not token:
        return Response({"detail": "Missing Google credential."}, status=status.HTTP_400_BAD_REQUEST)

    try:
        client_id = os.environ.get("GOOGLE_CLIENT_ID")
        id_info = id_token.verify_oauth2_token(
            token,
            google_requests.Request(),
            client_id,
        )
        raw_email = id_info.get("email")
        if not raw_email:
            return Response({"detail": "No email in Google token."}, status=status.HTTP_400_BAD_REQUEST)
    except ValueError as e:
        print("Google token verification failed:", e)
        return Response({"error": "Invalid Google token.", "detail": str(e)}, status=status.HTTP_401_UNAUTHORIZED)

    identifier_hash = hash_identifier(raw_email)
    del raw_email

    user, _ = User.objects.get_or_create(
        identifier_hash=identifier_hash,
        defaults={
            "username": identifier_hash,
        },
    )
    login(request, user)
    return Response({"uuid": str(user.id)}, status=status.HTTP_200_OK)

@api_view(["POST"])
@permission_classes([AllowAny])
def login_view(request):
    identifier = request.data.get("username") or request.data.get("email")
    password = request.data.get("password")

    if not identifier or not password:
        return Response({"detail": "Credentials required."}, status=status.HTTP_400_BAD_REQUEST)

    user = authenticate(request, username=hash_identifier(identifier), password=password)
    if user is None:
        return Response({"detail": "Invalid credentials."}, status=status.HTTP_401_UNAUTHORIZED)

    login(request, user)
    return Response({"uuid": str(user.id)}, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([AllowAny])
def signup_view(request):
    identifier = request.data.get("username") or request.data.get("email")
    password = request.data.get("password")

    if not identifier or not password:
        return Response({"detail": "Credentials required"}, status=status.HTTP_400_BAD_REQUEST)

    if User.objects.filter(identifier_hash=hash_identifier(identifier)).exists():
        return Response({"detail": "Account already exists."}, status=status.HTTP_400_BAD_REQUEST)

    user = User.objects.create_user(identifier=identifier, password=password)
    login(request, user)
    return Response({"uuid": str(user.id)}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([AllowAny])
def logout_view(request):
    logout(request)
    return Response({"detail": "Logged out."}, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me_view(request):
    return Response({"uuid": str(request.user.id)}, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def change_password_view(request):
    current_password = request.data.get("current_password")
    new_password = request.data.get("new_password")

    if not current_password or not new_password:
        return Response({"detail": "Current and new passwords are required."}, status=status.HTTP_400_BAD_REQUEST)

    user = request.user
    if not user.has_usable_password():
        return Response({"detail": "This account uses Google Sign-In and has no password to change."}, status=status.HTTP_400_BAD_REQUEST)

    if not user.check_password(current_password):
        return Response({"detail": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)

    user.set_password(new_password)
    user.save(update_fields=["password"])
    update_session_auth_hash(request, user)

    return Response({"detail": "Password updated."}, status=status.HTTP_200_OK)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def delete_account_view(request):
    """
    Permanently severs the user's data from their identity before deleting the authentication record.
    """
    user = request.user
    logout(request)

    with transaction.atomic():
        if hasattr(user, "player") and user.player is not None:
            player = user.player
            player.domain_identifier = uuid.uuid4()
            player.pseudonym = f"Deleted_account_{uuid.uuid4().hex[:8]}"
            player.user = None
            player.save(update_fields=["domain_identifier", "pseudonym", "user"])

        user.delete()

    return Response({"detail": "Account deleted and history anonymized."}, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([IsAdminUser])
def anonymization_salt_view(request):
    salt = os.environ.get("SHARED_ANONYMIZATION_SALT", "")
    if not salt:
        return Response(
            {"detail": "SHARED_ANONYMIZATION_SALT is not configured."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
    return Response({"salt": salt}, status=status.HTTP_200_OK)
