"""
Role-based permissions. Use these on views, e.g.:

    permission_classes = [IsAuthenticated, IsRegistrar]

React also hides pages by role, but THIS is the real security check.
"""

from rest_framework.permissions import BasePermission


class HasRole(BasePermission):
    allowed_roles: tuple = ()

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.role in self.allowed_roles)


class IsRegistrar(HasRole):
    allowed_roles = ("REGISTRAR",)


class IsStudent(HasRole):
    allowed_roles = ("STUDENT",)
