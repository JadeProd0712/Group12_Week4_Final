from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.exceptions import ValidationError
from django.db import models

from .student_id import STUDENT_ID_EXAMPLE, normalize_student_id, validate_student_id_format


class Role(models.TextChoices):
    SUPER_ADMIN = "SUPER_ADMIN", "Super Admin"
    REGISTRAR = "REGISTRAR", "Registrar"
    DEPARTMENT_STAFF = "DEPARTMENT_STAFF", "Department Staff"
    STUDENT = "STUDENT", "Student"


class UserManager(BaseUserManager):
    """Creates users identified by EMAIL (there is no username)."""

    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        if not email:
            raise ValueError("An email address is required.")
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        """Used by `python manage.py createsuperuser` → always a Super Admin."""
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", Role.SUPER_ADMIN)
        extra_fields.setdefault("is_email_verified", True)
        if extra_fields["role"] != Role.SUPER_ADMIN:
            raise ValueError("A superuser must have the SUPER_ADMIN role.")
        return self._create_user(email, password, **extra_fields)


# Old name used by migration 0001 (Phase 1). Kept so that migration still loads.
CustomUserManager = UserManager


class User(AbstractUser):
    """
    ClearPath user. Logs in with EMAIL or STUDENT ID + password.

    Note: Django's built-in `is_staff` only means "can open the Django admin
    site". It is NOT the same as our DEPARTMENT_STAFF role.
    """

    username = None  # we don't use usernames

    email = models.EmailField(unique=True)
    student_id = models.CharField(
        max_length=20,
        unique=True,
        null=True,
        blank=True,
        help_text=f"Required for students only, from the enrollment list, e.g. {STUDENT_ID_EXAMPLE}.",
    )
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.STUDENT)
    is_email_verified = models.BooleanField(default=False)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["first_name", "last_name"]  # asked by createsuperuser

    objects = UserManager()

    class Meta:
        ordering = ["last_name", "first_name"]

    @property
    def full_name(self):
        return self.get_full_name() or self.email

    def clean(self):
        """Runs when creating/editing users (admin, imports, seed) — not at login."""
        super().clean()
        self.email = (self.email or "").strip().lower()
        self.student_id = normalize_student_id(self.student_id)
        if self.role == Role.STUDENT and not self.student_id:
            raise ValidationError({"student_id": "Students must have a Student ID."})
        if self.role != Role.STUDENT and self.student_id:
            raise ValidationError({"student_id": "Only students have a Student ID."})
        if self.student_id:
            try:
                validate_student_id_format(self.student_id)
            except ValidationError as error:
                raise ValidationError({"student_id": error.messages}) from error

    def save(self, *args, **kwargs):
        # One standard form: trimmed + uppercase, and "" stored as NULL so many
        # non-students can share an empty student_id under the unique rule.
        self.student_id = normalize_student_id(self.student_id)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.full_name} ({self.get_role_display()})"
