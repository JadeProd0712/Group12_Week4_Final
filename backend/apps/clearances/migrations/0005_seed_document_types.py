"""
Step 2 of the document-types change.

1. Seeds the document types from the school's paper forms (Request Slip / Claim Slip and the
   Application for Graduation). These are a DRAFT: the registrar can edit, add or archive any of
   them in the app (Document types page). Items marked is_placeholder still need confirmation.
2. Converts every existing request (old hard-coded request_type + fields) into the new shape:
   RequestDocument rows + a snapshot + answers. Checklist items already on a request are kept.
"""

from django.db import migrations

S, A, V = "SIGNATURE", "ATTACHMENT", "VALUE"
BOTH, GRAD, TRANS = "BOTH", "GRADUATING", "TRANSFERRING"

PURPOSES = ["Employment", "CAV", "PRC Board Examination", "Further study", "Transfer", "Others"]
COPY = ["Original", "Certified true copy"]

# Questions from the Request Slip. The same `key` on several documents = asked once.
SLIP_FIELDS = [
    dict(key="purpose", label="Purpose", field_type="select", required=True, options=PURPOSES,
         helper_text="PRC Board Examination: bring one passport-size photo."),
    dict(key="purpose_other", label="If Others, please specify", field_type="text", required=False,
         validation={"max_length": 160}),
    dict(key="copy_for", label="Copy for (school name)", field_type="text", required=False,
         helper_text="For transfer or further study. Needs a formal request letter or the signed Honorable Dismissal return slip.",
         validation={"max_length": 200}),
    dict(key="year_entered", label="Year entered", field_type="number", required=True,
         validation={"min": 1950, "max": 2100}, helper_text="The year you first enrolled here, e.g. 2023."),
    dict(key="date_of_graduation", label="Date of graduation", field_type="date", required=False, applies_to=GRAD,
         helper_text="Leave blank if you haven't graduated yet."),
    dict(key="first_time_job_seeker", label="I am a first-time job seeker (RA 11261)", field_type="checkbox", required=False),
]

# Clearance box on the slip. Alumni Coordinator only for graduates.
SLIP_REQUIREMENTS = [
    dict(label="Program Head signature", item_type=S, issued_by="Program Head"),
    dict(label="Librarian signature", item_type=S, issued_by="Librarian", help_text="Return all borrowed books first."),
    dict(label="Alumni Coordinator signature", item_type=S, issued_by="Alumni Coordinator", applies_to=GRAD),
    dict(label="Passport-size photo (PRC Board Examination only)", item_type=A, issued_by="Student", required=False),
    dict(label="Formal request letter or signed Honorable Dismissal return slip (“Copy for” requests only)",
         item_type=A, issued_by="Student / receiving school", required=False),
]


def slip_doc(name, slug, icon="FileText", copy_options=COPY, extra_fields=(), description="", categories=BOTH, placeholder=False):
    reqs = [dict(r, is_placeholder=placeholder or r.get("is_placeholder", False)) for r in SLIP_REQUIREMENTS]
    return dict(name=name, slug=slug, icon=icon, copy_options=copy_options, description=description,
                categories_allowed=categories, fields=[*SLIP_FIELDS, *extra_fields], requirements=reqs, max_copies=5)


DOCUMENTS = [
    dict(
        name="Application for Graduation", slug="application-for-graduation", icon="GraduationCap",
        categories_allowed=GRAD, copy_options=[], max_copies=1,
        description="Apply to graduate this semester. Each subject teacher and the Program Chairperson sign your form.",
        claim_instructions="Your name will be included in the list of candidates for graduation once approved.",
        fields=[
            dict(key="semester", label="Semester", field_type="select", required=True, options=["First semester", "Second semester", "Summer"]),
            dict(key="school_year", label="School year", field_type="text", required=True,
                 validation={"regex": r"^\d{4}-\d{4}$", "regex_message": "Use the format 2026-2027."}, helper_text="e.g. 2026-2027"),
            dict(key="date_of_admission", label="Date of admission (month and year)", field_type="text", required=True,
                 helper_text="e.g. August 2023", validation={"max_length": 40}),
            dict(key="thesis_title", label="Thesis / capstone title", field_type="text", required=False, validation={"max_length": 255}),
            dict(key="subjects", label="Subjects enrolled this semester", field_type="textarea", required=True,
                 helper_text="One per line: subject code, units, instructor. e.g. IT 401, 3, Prof. Santos", validation={"max_length": 2000}),
            dict(key="with_honors", label="Graduating with possible honors", field_type="checkbox", required=False),
            dict(key="contact_number", label="Contact number", field_type="text", required=True,
                 validation={"regex": r"^[0-9 +()-]{7,20}$", "regex_message": "Enter a valid number, e.g. 0917 123 4567."}),
            dict(key="address", label="Complete address", field_type="textarea", required=True, validation={"max_length": 255}),
        ],
        requirements=[
            dict(label="Subject teachers' signatures", item_type=S, issued_by="Subject teachers",
                 help_text="Every teacher of the subjects you are enrolled in this semester signs the form."),
            dict(label="Program Chairperson approval", item_type=S, issued_by="Program Chairperson", help_text="Signed after your records are evaluated."),
            dict(label="OSAS clearance form", item_type=A, issued_by="OSAS", is_placeholder=True,
                 help_text="Offices on this form still to be confirmed (OSAS, clinic and others)."),
            dict(label="Form 137-A (original)", item_type=A, issued_by="Previous school"),
            dict(label="PSA birth certificate", item_type=A, issued_by="PSA", required=False, help_text="Only if not yet submitted to the Registrar."),
            dict(label="Marriage certificate", item_type=A, issued_by="PSA", required=False, help_text="Only if married."),
            dict(label="Original TOR with remark “Copy for Dalubhasaan ng Lungsod ng Lucena”", item_type=A, issued_by="Previous school",
                 required=False, help_text="For students who transferred in only."),
            dict(label="NSTP serial number", item_type=V, issued_by="Previous school / NSTP office", required=False,
                 help_text="For students who transferred in only."),
        ],
    ),
    # Certifications
    slip_doc("Certification of Graduation", "certification-graduation", "Award"),
    slip_doc("Certification of Enrollment", "certification-enrollment", "ClipboardList"),
    slip_doc("Certification of Units Earned", "certification-units-earned", "BookOpen"),
    slip_doc("Certification of Good Moral Character", "certification-good-moral", "BadgeCheck"),
    slip_doc("Certification of General Weighted Average", "certification-gwa", "BarChart3"),
    slip_doc("Certification of Subject Description", "certification-subject-description", "ListChecks"),
    slip_doc("Certification of Medium of Instruction", "certification-medium-of-instruction", "Languages"),
    # Credentials
    slip_doc("Transcript of Records (TOR)", "transcript-of-records", "ScrollText"),
    slip_doc("Diploma", "diploma", "GraduationCap"),
    slip_doc("Honorable Dismissal", "honorable-dismissal", "DoorOpen", copy_options=["Original"]),
    slip_doc("Form IX", "form-ix", "FileText"),
    # Authenticated copies
    slip_doc("Special Order Number (authenticated)", "special-order-number", "Stamp", copy_options=["Authenticated copy"], placeholder=True),
    slip_doc("School Calendar (authenticated)", "school-calendar", "CalendarDays", copy_options=["Authenticated copy"], placeholder=True),
    slip_doc("Course Curriculum (authenticated)", "course-curriculum", "BookOpen", copy_options=["Authenticated copy"], placeholder=True),
    slip_doc("Others (please specify)", "others", "FilePlus2",
             extra_fields=[dict(key="others_specify", label="Document you need", field_type="text", required=True, validation={"max_length": 160})]),
]

# old document codes → new slugs (for converting existing requests)
OLD_CODE = {
    "TOR": "transcript-of-records", "DIPLOMA": "diploma", "HONORABLE_DISMISSAL": "honorable-dismissal",
    "GOOD_MORAL": "certification-good-moral", "CERT_ENROLLMENT": "certification-enrollment",
    "CERT_GRADUATION": "certification-graduation", "CERT_UNITS": "certification-units-earned",
}
OLD_LABEL = {"CERT_GRADES": "Certification of Grades", "CAV": "CAV", "FORM_137": "Form 137 / Permanent Record"}
OLD_PURPOSE = {"EMPLOYMENT": "Employment", "TRANSFER": "Transfer", "FURTHER_STUDIES": "Further study",
               "PRC_BOARD": "PRC Board Examination", "CAV": "CAV", "OTHERS": "Others"}
OLD_SEMESTER = {"FIRST": "First semester", "SECOND": "Second semester", "SUMMER": "Summer"}

FIELD_KEYS = ("key", "label", "field_type", "required", "helper_text", "options", "validation", "applies_to", "order")
REQ_KEYS = ("label", "item_type", "issued_by", "help_text", "required", "is_placeholder", "applies_to", "order")


def snapshot_of(doc):
    return {
        "version": doc.version, "name": doc.name, "slug": doc.slug, "icon": doc.icon,
        "fee_amount": str(doc.fee_amount) if doc.fee_amount is not None else None,
        "requires_or_number": doc.requires_or_number, "claim_instructions": doc.claim_instructions,
        "fields": [{k: getattr(f, k) for k in FIELD_KEYS} for f in doc.fields.all()],
        "requirements": [{k: getattr(r, k) for k in REQ_KEYS} for r in doc.requirements.all()],
    }


def forwards(apps, schema_editor):
    DocumentType = apps.get_model("clearances", "DocumentType")
    Field = apps.get_model("clearances", "DocumentFormField")
    Requirement = apps.get_model("clearances", "DocumentRequirement")
    Request = apps.get_model("clearances", "ClearanceRequest")
    RequestDocument = apps.get_model("clearances", "RequestDocument")

    for order, data in enumerate(DOCUMENTS):
        data = dict(data)
        fields, reqs = data.pop("fields"), data.pop("requirements")
        doc, created = DocumentType.objects.get_or_create(slug=data["slug"], defaults={**data, "sort_order": order * 10})
        if not created:
            continue
        for i, f in enumerate(fields):
            Field.objects.create(document_type=doc, order=i, **{"applies_to": BOTH, **f})
        for i, r in enumerate(reqs):
            Requirement.objects.create(document_type=doc, order=i, **{"applies_to": BOTH, **r})

    by_slug = {d.slug: d for d in DocumentType.objects.all()}

    def merged_fields(docs, category):
        seen, out = set(), []
        for d in docs:
            for f in snapshot_of(d)["fields"]:
                if f["key"] in seen or f["applies_to"] not in (BOTH, category):
                    continue
                seen.add(f["key"])
                out.append(f)
        return out

    for req in Request.objects.all():
        if RequestDocument.objects.filter(request=req).exists():
            continue
        answers, docs, others = {}, [], []
        if req.request_type == "GRADUATION_APPLICATION":
            docs = [by_slug["application-for-graduation"]]
            d = req.details or {}
            answers = {
                "semester": OLD_SEMESTER.get(d.get("semester"), d.get("semester", "")),
                "school_year": d.get("school_year", ""), "date_of_admission": d.get("date_of_admission", ""),
                "thesis_title": d.get("thesis_title", ""), "with_honors": bool(d.get("with_honors")),
                "contact_number": d.get("contact_number", ""), "address": d.get("address", ""),
                "subjects": "\n".join(f"{s.get('code', '')}, {s.get('units', '')}, {s.get('instructor', '')}" for s in d.get("subjects", [])),
            }
        else:
            for code in req.documents_legacy or []:
                if code in OLD_CODE:
                    docs.append(by_slug[OLD_CODE[code]])
                else:
                    others.append(OLD_LABEL.get(code, code))
            if others:
                docs.append(by_slug["others"])
                answers["others_specify"] = ", ".join(others)
            if not docs:
                docs = [by_slug["others"]]
                answers["others_specify"] = "Document request"
            answers.update({
                "purpose": OLD_PURPOSE.get(req.purpose, "Others"), "purpose_other": req.purpose_other or "",
                "copy_for": req.receiving_school or "", "first_time_job_seeker": bool(req.first_time_job_seeker),
            })
        copy_label = {"ORIGINAL": "Original", "AUTHENTICATED": "Certified true copy"}.get(req.copy_type, "")
        for d in docs:
            RequestDocument.objects.create(
                request=req, document_type=d, name=d.name, snapshot=snapshot_of(d),
                copy_option=copy_label if copy_label in (d.copy_options or []) else ((d.copy_options or [""])[0]), copies=1,
            )
        req.title = " + ".join(d.name for d in docs)[:255]
        req.form_snapshot = merged_fields(docs, req.category)
        req.answers = answers
        req.save(update_fields=["title", "form_snapshot", "answers"])


class Migration(migrations.Migration):
    dependencies = [("clearances", "0004_document_types")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
