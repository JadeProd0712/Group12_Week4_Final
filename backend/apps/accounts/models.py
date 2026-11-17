import hashlib
import secrets

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

from .avatars import avatar_upload_path
from .student_id import STUDENT_ID_EXAMPLE, normalize_student_id, validate_student_id_format


class Role(models.TextChoices):
    """ClearTrack has only two roles. The registrar is the admin."""

    REGISTRAR = "REGISTRAR", "Registrar"
    STUDENT = "STUDENT", "Student"


class StudentCategory(models.TextChoices):
    GRADUATING = "GRADUATING", "Graduating"
    TRANSFERRING = "TRANSFERRING", "Transferring"


class AccountStatus(models.TextChoices):
    """Not stored — worked out from is_active + whether a password was set."""

    NOT_ACTIVATED = "NOT_ACTIVATED", "Not activated"
    ACTIVE = "ACTIVE", "Active"
    DISABLED = "DISABLED", "Disabled"


class UserManager(BaseUserManager):
    """Creates users identified by EMAIL (there is no username)."""

    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        if not email:
            raise ValueError("An email address is required.")
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            # No password yet = "Not activated". The student sets one through the emailed link.
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        """`python manage.py createsuperuser` → a REGISTRAR who can also open Django's /admin/."""
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", Role.REGISTRAR)
        extra_fields.setdefault("is_email_verified", True)
        if extra_fields["role"] != Role.REGISTRAR:
            raise ValueError("A superuser must have the REGISTRAR role.")
        return self._create_user(email, password, **extra_fields)


# Old name used by migration 0001 (Phase 1). Kept so that migration still loads.
CustomUserManager = UserManager


class User(AbstractUser):
    """
    ClearTrack user. Logs in with EMAIL or STUDENT ID + password.

    Students are the "roster": the registrar adds them (one by one or by CSV import).
    Note: Django's `is_staff` only means "can open the Django admin site".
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
    program = models.CharField(max_length=120, blank=True, help_text="Degree program, e.g. BS Information Technology.")
    category = models.CharField(
        max_length=20, choices=StudentCategory.choices, blank=True, help_text="Students only."
    )
    is_email_verified = models.BooleanField(default=False)
    activated_at = models.DateTimeField(null=True, blank=True)
    # Set when the registrar issues a temporary password: the user must choose their own
    # password before they can use anything else (enforced on the server, see auth.py).
    must_change_password = models.BooleanField(default=False)
    # Profile picture (optional). Always a cleaned 512x512 WebP, see avatars.py.
    avatar = models.ImageField(upload_to=avatar_upload_path, blank=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["first_name", "last_name"]  # asked by createsuperuser

    objects = UserManager()

    class Meta:
        ordering = ["last_name", "first_name"]

    @property
    def full_name(self):
        """Never the email: with no name yet we show the role ("Registrar" / "Student")."""
        return self.get_full_name().strip() or self.get_role_display()

    @property
    def has_name(self):
        return bool(self.get_full_name().strip())

    @property
    def is_student(self):
        return self.role == Role.STUDENT

    @property
    def is_registrar(self):
        return self.role == Role.REGISTRAR

    @property
    def account_status(self):
        if not self.is_active:
            return AccountStatus.DISABLED
        if not self.has_usable_password():
            return AccountStatus.NOT_ACTIVATED
        return AccountStatus.ACTIVE

    def clean(self):
        """Runs when creating/editing users (admin, imports, seed) — not at login."""
        super().clean()
        self.email = (self.email or "").strip().lower()
        self.student_id = normalize_student_id(self.student_id)
        if self.role == Role.STUDENT and not self.student_id:
            raise ValidationError({"student_id": "Students must have a Student ID."})
        if self.role != Role.STUDENT and self.student_id:
            raise ValidationError({"student_id": "Only students have a Student ID."})
        if self.role == Role.STUDENT and not self.category:
            raise ValidationError({"category": "Choose Graduating or Transferring."})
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


class AccountToken(models.Model):
    """
    One-time link token for "Activate your account" and "Forgot password".

    We only store a SHA-256 HASH of the token. The real token exists only in the
    email, so someone who reads the database still can't use the links.
    """

    class Purpose(models.TextChoices):
        ACTIVATE = "ACTIVATE", "Activate account"
        RESET = "RESET", "Reset password"
        EMAIL = "EMAIL", "Confirm new email"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="account_tokens")
    purpose = models.CharField(max_length=10, choices=Purpose.choices)
    token_hash = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    # only for purpose EMAIL: the address that becomes the account email once the link is opened
    new_email = models.EmailField(blank=True)

    class Meta:
        ordering = ["-created_at"]

    @staticmethod
    def hash(raw_token):
        return hashlib.sha256(raw_token.encode()).hexdigest()

    @classmethod
    def issue(cls, user, purpose, lifetime, new_email=""):
        """Creates a token and returns the RAW value (put it in the email, never store it)."""
        # Older unused links for the same purpose stop working: only the newest email counts.
        cls.objects.filter(user=user, purpose=purpose, used_at__isnull=True).update(used_at=timezone.now())
        raw = secrets.token_urlsafe(32)
        cls.objects.create(
            user=user, purpose=purpose, token_hash=cls.hash(raw), expires_at=timezone.now() + lifetime, new_email=new_email
        )
        return raw

    @classmethod
    def find_valid(cls, raw_token):
        """The matching unused, unexpired token, or None."""
        if not raw_token:
            return None
        token = cls.objects.select_related("user").filter(token_hash=cls.hash(raw_token)).first()
        if token is None or token.used_at is not None or token.expires_at <= timezone.now():
            return None
        return token


class ImportBatch(models.Model):
    """One CSV upload of students. Rejected rows are kept (with reasons) so they can be exported."""

    file_name = models.CharField(max_length=255)
    uploaded_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="import_batches")
    created_at = models.DateTimeField(auto_now_add=True)
    total_rows = models.PositiveIntegerField(default=0)
    saved_count = models.PositiveIntegerField(default=0)
    rejected_count = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "import batches"

    def __str__(self):
        return f"{self.file_name} ({self.created_at:%Y-%m-%d %H:%M})"


class ImportRejectedRow(models.Model):
    """A CSV row that was NOT saved, with the original values and why."""

    batch = models.ForeignKey(ImportBatch, on_delete=models.CASCADE, related_name="rejected_rows")
    row_number = models.PositiveIntegerField(help_text="Line number in the file (header = 1).")
    data = models.JSONField(default=dict)
    reasons = models.JSONField(default=list)

    class Meta:
        ordering = ["row_number"]
