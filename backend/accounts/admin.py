from django.contrib import admin

from .models import User

@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("id", "is_active", "is_staff", "created_at")
    search_fields = ("id", "is_active", "is_staff", "created_at")
    list_filter = ("is_staff", "is_active")
