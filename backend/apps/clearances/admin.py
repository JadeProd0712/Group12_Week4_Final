from django.contrib import admin

from .models import (
    ClearanceRequest,
    DocumentFormField,
    DocumentRequirement,
    DocumentType,
    RequestDocument,
    RequestItem,
    StatusHistory,
    StudentUpload,
)

# Developer view only. The registrar manages document types in the app (Document types page).


class FieldInline(admin.TabularInline):
    model = DocumentFormField
    extra = 0


class RequirementInline(admin.TabularInline):
    model = DocumentRequirement
    extra = 0


@admin.register(DocumentType)
class DocumentTypeAdmin(admin.ModelAdmin):
    list_display = ("name", "categories_allowed", "is_active", "version", "sort_order")
    list_filter = ("is_active", "categories_allowed")
    search_fields = ("name",)
    inlines = [FieldInline, RequirementInline]


class DocumentInline(admin.TabularInline):
    model = RequestDocument
    extra = 0
    readonly_fields = ("document_type", "name", "copy_option", "copies", "copy_choices")
    exclude = ("snapshot",)


class ItemInline(admin.TabularInline):
    model = RequestItem
    extra = 0


class HistoryInline(admin.TabularInline):
    model = StatusHistory
    extra = 0
    readonly_fields = ("from_status", "to_status", "actor", "note", "created_at")


@admin.register(ClearanceRequest)
class ClearanceRequestAdmin(admin.ModelAdmin):
    list_display = ("id", "student", "title", "category", "status", "is_demo", "created_at")
    list_filter = ("status", "category", "is_demo")
    inlines = [DocumentInline, ItemInline, HistoryInline]


admin.site.register(StudentUpload)
