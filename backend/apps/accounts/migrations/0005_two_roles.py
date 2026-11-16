"""
ClearTrack now has only two roles. Existing SUPER_ADMIN / DEPARTMENT_STAFF accounts
(e.g. the admin@gmail.com created with createsuperuser) become REGISTRAR.
is_superuser / is_staff are kept, so Django's /admin/ still works for them.
Existing students without a category default to GRADUATING (editable later).
"""

from django.db import migrations


def forwards(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    User.objects.filter(role__in=["SUPER_ADMIN", "DEPARTMENT_STAFF"]).update(role="REGISTRAR")
    User.objects.filter(role="STUDENT", category="").update(category="GRADUATING")


class Migration(migrations.Migration):
    dependencies = [("accounts", "0004_user_activated_at_user_category_user_program_and_more")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
