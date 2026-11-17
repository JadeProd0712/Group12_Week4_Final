from django.db import models


class TimeStampedModel(models.Model):
    """Base class that adds created_at / updated_at to any model that inherits it."""

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True  # no table of its own


class SiteSettings(models.Model):
    """
    Office details students see (Help, login, welcome, claim screens), edited by the registrar
    in Settings. There is only ever ONE row (pk=1): use SiteSettings.load().
    Defaults come from the school's Request Slip. TODO: confirm with the Registrar's Office.
    """

    office_name = models.CharField(max_length=120, default="Registrar's Office")
    phone = models.CharField(max_length=60, default="(042) 797-1671")
    email = models.EmailField(default="dll.registraroffice@gmail.com")
    address = models.CharField(max_length=200, default="Brgy. Isabang, Lucena City")
    hours = models.CharField(max_length=120, default="Monday to Friday, 8:00 AM – 5:00 PM")
    default_claim_instructions = models.TextField(
        default="Bring a valid school ID and your reference number to the Registrar's Office."
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "site settings"
        verbose_name_plural = "site settings"

    def save(self, *args, **kwargs):
        self.pk = 1  # always the same single row
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return "Site settings"


class Heartbeat(models.Model):
    """One row. The keep-alive ping updates it, so the database sees a small WRITE regularly."""

    updated_at = models.DateTimeField(auto_now=True)
    beats = models.PositiveBigIntegerField(default=0)

    @classmethod
    def beat(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        obj.beats += 1
        obj.save(update_fields=["beats", "updated_at"])
        return obj
