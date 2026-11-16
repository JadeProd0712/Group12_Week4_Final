from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.forms import AdminUserCreationForm, UserChangeForm

from .models import User


class ClearPathUserCreationForm(AdminUserCreationForm):
    class Meta:
        model = User
        fields = ("email", "first_name", "last_name", "role", "student_id")


class ClearPathUserChangeForm(UserChangeForm):
    class Meta:
        model = User
        fields = "__all__"


@admin.register(User)
class ClearPathUserAdmin(UserAdmin):
    form = ClearPathUserChangeForm
    add_form = ClearPathUserCreationForm

    list_display = ("email", "full_name", "role", "student_id", "is_active", "last_login")
    list_filter = ("role", "is_active", "is_email_verified")
    search_fields = ("email", "first_name", "last_name", "student_id")
    ordering = ("email",)

    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Profile", {"fields": ("first_name", "last_name", "role", "student_id")}),
        ("Status", {"fields": ("is_active", "is_email_verified")}),
        (
            "Django admin access",
            {"fields": ("is_staff", "is_superuser", "groups", "user_permissions")},
        ),
        ("Dates", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": (
                    "email", "first_name", "last_name", "role", "student_id",
                    "usable_password", "password1", "password2",
                ),
            },
        ),
    )
