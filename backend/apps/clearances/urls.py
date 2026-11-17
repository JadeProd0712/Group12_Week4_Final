from django.urls import path

from apps.accounts import roster_views as roster
from apps.accounts.temp_password_views import TemporaryPasswordView
from apps.activity_logs.views import ActivityListView
from apps.dashboard import views as pings

from . import document_views as dt
from . import views

urlpatterns = [
    path("options/", views.OptionsView.as_view(), name="options"),
    # Student
    path("student/ping/", pings.student_ping, name="student-ping"),
    path("student/summary/", views.StudentSummaryView.as_view(), name="student-summary"),
    path("student/document-types/", views.StudentDocumentTypesView.as_view(), name="student-document-types"),
    path("student/uploads/", dt.StudentUploadView.as_view(), name="student-uploads"),
    path("student/uploads/<int:pk>/", dt.UploadDownloadView.as_view(owner_only=True)),
    path("student/requests/", views.StudentRequestListCreateView.as_view(), name="student-requests"),
    path("student/requests/<int:pk>/", views.StudentRequestDetailView.as_view(), name="student-request"),
    path("student/requests/<int:pk>/cancel/", views.StudentRequestActionView.as_view(action_name="cancel")),
    path("student/requests/<int:pk>/resubmit/", views.StudentRequestActionView.as_view(action_name="resubmit")),
    # Registrar — requests
    path("registrar/ping/", pings.registrar_ping, name="registrar-ping"),
    path("registrar/dashboard/", views.RegistrarDashboardView.as_view(), name="registrar-dashboard"),
    path("registrar/analytics/", views.RegistrarAnalyticsView.as_view(), name="registrar-analytics"),
    path("registrar/search/", views.RegistrarSearchView.as_view(), name="registrar-search"),
    path("registrar/requests/", views.RegistrarRequestListView.as_view(), name="registrar-requests"),
    path("registrar/requests/export.csv", views.RegistrarExportView.as_view(), name="registrar-export"),
    path("registrar/requests/<int:pk>/", views.RegistrarRequestDetailView.as_view(), name="registrar-request"),
    path("registrar/requests/<int:pk>/transition/", views.RegistrarTransitionView.as_view()),
    path("registrar/requests/<int:pk>/items/<int:item_pk>/", views.RegistrarItemView.as_view()),
    # Registrar — document types (forms + checklists as data)
    path("registrar/document-types/", dt.DocumentTypeListCreateView.as_view(), name="registrar-document-types"),
    path("registrar/document-types/reorder/", dt.DocumentTypeReorderView.as_view()),
    path("registrar/document-types/<int:pk>/", dt.DocumentTypeDetailView.as_view()),
    path("registrar/document-types/<int:pk>/duplicate/", dt.DocumentTypeActionView.as_view(action="duplicate")),
    path("registrar/document-types/<int:pk>/archive/", dt.DocumentTypeActionView.as_view(action="archive")),
    path("registrar/document-types/<int:pk>/restore/", dt.DocumentTypeActionView.as_view(action="restore")),
    path("registrar/uploads/<int:pk>/", dt.UploadDownloadView.as_view(owner_only=False)),
    # Registrar — students roster + import
    path("registrar/students/", roster.StudentListCreateView.as_view(), name="registrar-students"),
    path("registrar/students/summary/", roster.StudentSummaryView.as_view()),
    path("registrar/students/template.csv", roster.TemplateCsvView.as_view()),
    path("registrar/students/import/", roster.StudentImportView.as_view()),
    path("registrar/students/<int:pk>/", roster.StudentDetailView.as_view()),
    path("registrar/students/<int:pk>/disable/", roster.StudentToggleView.as_view(enable=False)),
    path("registrar/students/<int:pk>/enable/", roster.StudentToggleView.as_view(enable=True)),
    path("registrar/students/<int:pk>/send-link/", roster.StudentSendLinkView.as_view()),
    path("registrar/students/<int:pk>/temporary-password/", TemporaryPasswordView.as_view()),
    path("registrar/imports/", roster.ImportBatchListView.as_view()),
    path("registrar/imports/<int:pk>/", roster.ImportBatchDetailView.as_view()),
    path("registrar/imports/<int:pk>/rejected.csv", roster.ImportRejectedCsvView.as_view()),
    # Registrar — activity log
    path("registrar/activity/", ActivityListView.as_view(), name="registrar-activity"),
]
