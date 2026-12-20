import os
import uuid
import hashlib
from django.contrib.auth.models import AbstractUser, PermissionsMixin, BaseUserManager
from django.db import models

"""
Usernames:
User models need to be FERPA-compliant.
The intention is for the backend to have zero knowledge of Personally Identifiable Information (PII).
In many instances, school-issued email addresses contain PII, so we don't write them to disk: we salt and hash them, and use the hashed string as a username.
Nor does the backend receive first or last names.
Because Django requires email, first_name and last_name fields for AbstractUser objects, the save() method populates those fields with empty strings.

UUID:
To securely map student performance metrics back to an external roster, which is NOT stored on the server, without exposing PII to the server, we use a separate, cryptographically secure UUID field.

For public users, a random UUIDv4 is generated on account creation.
For students whose hashes match hash values in the roster, we overwrite the server's UUID field with a UUID contained in the roster.
The only link between a student's identity and their database record is within the roster, which is stored on a district-controlled, FERPA-compliant platform.
"""

def hash_identifier(raw: str) -> str:
    salt = os.environ.get("SHARED_ANONYMIZATION_SALT", "")
    normalized = raw.strip().lower()
    return hashlib.sha256(f"{normalized}:{salt}".encode("utf-8")).hexdigest()

class UserManager(BaseUserManager):
    def create_user(self, identifier: str, password: str | None = None, **extra_fields):
        if not identifier:
            raise ValueError("An email or username is required.")
        identifier_hash = hash_identifier(identifier)
        extra_fields.setdefault("username", identifier_hash)
        user = self.model(identifier_hash=identifier_hash, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, identifier_hash: str, password: str, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        user = self.model(identifier_hash=identifier_hash, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

class User(AbstractUser, PermissionsMixin):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    identifier_hash = models.CharField(max_length=64, unique=True, db_index=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    
    USERNAME_FIELD = "identifier_hash"
    REQUIRED_FIELDS = []

    objects = UserManager()

    def __str__(self):
        return f"User({str(self.id)[:8]}...)"
