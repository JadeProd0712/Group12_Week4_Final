"""
The real checklists, taken from the school's paper forms (Request Slip / Claim Slip,
Application for Graduation) and the registrar interview. These are not demo data.
Items marked is_placeholder still need confirmation from the Registrar's Office.
Edit them later in Django admin → Checklist templates.
"""

from django.db import migrations

S, A, V = "SIGNATURE", "ATTACHMENT", "VALUE"

TEMPLATES = [
    {
        "request_type": "GRADUATION_APPLICATION", "category": "GRADUATING",
        "name": "Application for Graduation – Graduating",
        "description": "Get each subject teacher and the Program Chairperson to sign your form, attach the requirements, then submit it to the Registrar.",
        "items": [
            ("Subject teachers' signatures", S, "Subject teachers", "Every teacher of the subjects you are enrolled in this semester signs the form.", True, False),
            ("Program Chairperson approval", S, "Program Chairperson", "Signed after your records are evaluated.", True, False),
            ("OSAS clearance form", A, "OSAS", "Offices on this form still to be confirmed (OSAS, clinic and others).", True, True),
            ("Form 137-A (original)", A, "Previous school", "", True, False),
            ("PSA birth certificate", A, "PSA", "Only if not yet submitted to the Registrar.", False, False),
            ("Marriage certificate", A, "PSA", "Only if married.", False, False),
            ("Original TOR with remark “Copy for Dalubhasaan ng Lungsod ng Lucena”", A, "Previous school", "For students who transferred in only.", False, False),
            ("NSTP serial number", V, "Previous school / NSTP office", "For students who transferred in only.", False, False),
        ],
    },
    {
        "request_type": "DOCUMENT_REQUEST", "category": "GRADUATING",
        "name": "Document Request – Graduating",
        "description": "Secure these signatures on your Request Slip, then return it to the Registrar.",
        "items": [
            ("Program Head signature", S, "Program Head", "", True, False),
            ("Librarian signature", S, "Librarian", "Return all borrowed books first.", True, False),
            ("Alumni Coordinator signature", S, "Alumni Coordinator", "For graduates only.", True, False),
        ],
    },
    {
        "request_type": "DOCUMENT_REQUEST", "category": "TRANSFERRING",
        "name": "Document Request – Transferring",
        "description": "Secure these signatures on your Request Slip, then return it to the Registrar.",
        "items": [
            ("Program Head signature", S, "Program Head", "", True, False),
            ("Librarian signature", S, "Librarian", "Return all borrowed books first.", True, False),
        ],
    },
]


def forwards(apps, schema_editor):
    Template = apps.get_model("clearances", "ChecklistTemplate")
    Item = apps.get_model("clearances", "ChecklistTemplateItem")
    for data in TEMPLATES:
        template, created = Template.objects.get_or_create(
            request_type=data["request_type"], category=data["category"],
            defaults={"name": data["name"], "description": data["description"]},
        )
        if not created:
            continue
        for order, (label, kind, issued_by, help_text, required, placeholder) in enumerate(data["items"], start=1):
            Item.objects.create(
                template=template, label=label, item_type=kind, issued_by=issued_by, help_text=help_text,
                required=required, is_placeholder=placeholder, order=order,
            )


class Migration(migrations.Migration):
    dependencies = [("clearances", "0001_initial")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
