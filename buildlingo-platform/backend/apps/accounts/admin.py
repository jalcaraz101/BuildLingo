from django.contrib import admin

from .models import User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    """Break-glass access for superusers. Day-to-day management uses the BuildLingo portal."""

    list_display = ["email", "first_name", "last_name", "role", "is_active"]
    list_filter = ["role", "is_active"]
    search_fields = ["email", "first_name", "last_name"]
    exclude = ["password"]
    readonly_fields = ["last_login", "date_joined"]
