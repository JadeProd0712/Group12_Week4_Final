from django.contrib import admin

from .models import ChecklistTemplate, ChecklistTemplateItem, ClearanceRequest, RequestItem, StatusHistory


class TemplateItemInline(admin.TabularInline):
    model = ChecklistTemplateItem
    extra = 0


@admin.register(ChecklistTemplate)
class ChecklistTemplateAdmin(admin.ModelAdmin):
    """Edit checklists here when the registrar's process changes — no code change needed."""

    list_display = ("name", "request_type", "category", "is_active")
    inlines = [TemplateItemInline]


class RequestItemInline(admin.TabularInline):
    model = RequestItem
    extra = 0


class HistoryInline(admin.TabularInline):
    model = StatusHistory
    extra = 0
    readonly_fields = ("from_status", "to_status", "actor", "note", "created_at")


@admin.register(ClearanceRequest)
class ClearanceRequestAdmin(admin.ModelAdmin):
    list_display = ("id", "student", "request_type", "category", "status", "created_at")
    list_filter = ("status", "request_type", "category")
    search_fields = ("student__student_id", "student__first_name", "student__last_name")
    inlines = [RequestItemInline, HistoryInline]
