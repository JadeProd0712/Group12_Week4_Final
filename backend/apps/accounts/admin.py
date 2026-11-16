from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.forms import AdminUserCreationForm, UserChangeForm

from .models import ImportBatch, User


class ClearTrackUserCreationForm(AdminUserCreationForm):
    class Meta:
        model = User
        fields = ("email", "first_name", "last_name", "role", "student_id", "program", "category")


class ClearTrackUserChangeForm(UserChangeForm):
    class Meta:
        model = User
        fields = "__all__"


@admin.register(User)
class ClearTrackUserAdmin(UserAdmin):
    form = ClearTrackUserChangeForm
    add_form = ClearTrackUserCreationForm

    list_display = ("email", "full_name", "role", "student_id", "is_active", "last_login")
    list_filter = ("role", "category", "is_active", "is_email_verified")
    search_fields = ("email", "first_name", "last_name", "student_id")
    ordering = ("email",)

    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Profile", {"fields": ("first_name", "last_name", "role", "student_id", "program", "category")}),
        ("Status", {"fields": ("is_active", "is_email_verified", "activated_at")}),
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
                    "email", "first_name", "last_name", "role", "student_id", "program", "category",
                    "usable_password", "password1", "password2",
                ),
            },
        ),
    )


@admin.register(ImportBatch)
class ImportBatchAdmin(admin.ModelAdmin):
    list_display = ("file_name", "uploaded_by", "created_at", "saved_count", "rejected_count")
