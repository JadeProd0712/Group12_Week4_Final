from django.urls import path

from . import views

urlpatterns = [
    path("admin/ping/", views.admin_ping, name="admin-ping"),
    path("staff/ping/", views.staff_ping, name="staff-ping"),
    path("registrar/ping/", views.registrar_ping, name="registrar-ping"),
    path("student/ping/", views.student_ping, name="student-ping"),
]
