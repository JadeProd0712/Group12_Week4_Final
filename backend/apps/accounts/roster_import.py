"""
CSV bulk import of students (the roster).

Rules:
- Every row is checked. ONLY valid rows are saved.
- Invalid rows are never saved; they are kept in an ImportBatch with their reasons
  so the registrar can export them, fix the file and upload again.
- `preview=True` checks everything without saving anything.

Excel users: File → Save As → "CSV UTF-8". (XLSX would need an extra package.)
"""

import csv
import io

from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import transaction

from .models import ImportBatch, ImportRejectedRow, Role, StudentCategory, User
from .student_id import STUDENT_ID_EXAMPLE, normalize_student_id, validate_student_id_format

COLUMNS = ["student_id", "last_name", "first_name", "email", "program", "category"]
TEMPLATE_EXAMPLE = ["023A-10624", "Dela Cruz", "Juan", "juan.delacruz@example.com", "BS Information Technology", "Graduating"]

# Friendly header spellings we also accept (lowercased, spaces → underscores)
ALIASES = {
    "student_number": "student_id", "student_no": "student_id", "id_number": "student_id", "studentid": "student_id",
    "surname": "last_name", "lastname": "last_name", "family_name": "last_name",
    "firstname": "first_name", "given_name": "first_name",
    "email_address": "email", "school_email": "email",
    "course": "program", "degree": "program", "degree_program": "program",
    "type": "category", "student_type": "category", "status": "category",
}

MAX_BYTES = 2 * 1024 * 1024
MAX_ROWS = 5000


class ImportFileError(Exception):
    """The whole file can't be read (wrong type, no header, too big)."""


def _decode(raw):
    for encoding in ("utf-8-sig", "cp1252"):
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise ImportFileError("We couldn't read this file. Save it as “CSV UTF-8” and try again.")


def _normalize_header(name):
    key = (name or "").strip().lower().replace(" ", "_").replace("-", "_")
    return ALIASES.get(key, key)


def read_rows(uploaded_file):
    name = uploaded_file.name or "upload.csv"
    if not name.lower().endswith(".csv"):
        raise ImportFileError("Please upload a .csv file. In Excel: File → Save As → CSV UTF-8.")
    if uploaded_file.size > MAX_BYTES:
        raise ImportFileError("This file is larger than 2 MB. Split it into smaller files.")
    text = _decode(uploaded_file.read())
    reader = csv.reader(io.StringIO(text))
    try:
        header = [_normalize_header(h) for h in next(reader)]
    except StopIteration as error:
        raise ImportFileError("This file is empty.") from error
    missing = [c for c in COLUMNS if c not in header]
    if missing:
        raise ImportFileError(
            "Missing column(s): " + ", ".join(missing) + ". Download the template to see the expected columns."
        )
    rows = []
    for line_number, values in enumerate(reader, start=2):
        if not any(v.strip() for v in values):
            continue  # skip blank lines
        data = {col: (values[header.index(col)].strip() if header.index(col) < len(values) else "") for col in COLUMNS}
        rows.append((line_number, data))
        if len(rows) > MAX_ROWS:
            raise ImportFileError(f"Too many rows. Import at most {MAX_ROWS} students per file.")
    if not rows:
        raise ImportFileError("No student rows found under the header.")
    return name, rows


def _category(value):
    value = value.strip().upper()
    return value if value in StudentCategory.values else None


def validate_rows(rows):
    """Returns a list of dicts: {row_number, data, clean, reasons}."""
    ids_in_file, emails_in_file = {}, {}
    for line, data in rows:
        sid = normalize_student_id(data["student_id"])
        if sid:
            ids_in_file.setdefault(sid, []).append(line)
        email = data["email"].lower()
        if email:
            emails_in_file.setdefault(email, []).append(line)

    candidate_ids = [sid for sid in ids_in_file]
    candidate_emails = [e for e in emails_in_file]
    existing_ids = set(User.objects.filter(student_id__in=candidate_ids).values_list("student_id", flat=True))
    existing_emails = {e.lower() for e in User.objects.filter(email__in=candidate_emails).values_list("email", flat=True)}

    results = []
    for line, data in rows:
        reasons = []
        for col, label in (("student_id", "Student ID"), ("last_name", "Last name"), ("first_name", "First name"),
                           ("email", "Email"), ("program", "Program"), ("category", "Category")):
            if not data[col]:
                reasons.append(f"{label} is required.")

        sid = normalize_student_id(data["student_id"])
        if sid:
            try:
                validate_student_id_format(sid)
            except ValidationError:
                reasons.append(f"Student ID “{data['student_id']}” is not in the format {STUDENT_ID_EXAMPLE}.")
            if len(ids_in_file.get(sid, [])) > 1:
                others = [str(n) for n in ids_in_file[sid] if n != line]
                reasons.append(f"Duplicate Student ID in this file (also on row {', '.join(others)}).")
            if sid in existing_ids:
                reasons.append("Student ID already exists in ClearTrack.")

        email = data["email"].lower()
        if email:
            try:
                validate_email(email)
            except ValidationError:
                reasons.append(f"Email “{data['email']}” is not a valid email address.")
            if len(emails_in_file.get(email, [])) > 1:
                others = [str(n) for n in emails_in_file[email] if n != line]
                reasons.append(f"Duplicate email in this file (also on row {', '.join(others)}).")
            if email in existing_emails:
                reasons.append("Email is already used by another account.")

        category = _category(data["category"]) if data["category"] else None
        if data["category"] and not category:
            reasons.append("Category must be Graduating or Transferring.")

        for col, limit in (("first_name", 150), ("last_name", 150), ("program", 120)):
            if len(data[col]) > limit:
                reasons.append(f"{col.replace('_', ' ').capitalize()} is too long (max {limit} characters).")

        clean = None
        if not reasons:
            clean = {
                "student_id": sid, "first_name": data["first_name"], "last_name": data["last_name"],
                "email": email, "program": data["program"], "category": category,
            }
        results.append({"row_number": line, "data": data, "clean": clean, "reasons": reasons})
    return results


@transaction.atomic
def save_import(file_name, results, uploaded_by):
    valid = [r for r in results if not r["reasons"]]
    rejected = [r for r in results if r["reasons"]]
    for row in valid:
        User.objects.create_user(role=Role.STUDENT, password=None, **row["clean"])
    batch = ImportBatch.objects.create(
        file_name=file_name[:255], uploaded_by=uploaded_by, total_rows=len(results),
        saved_count=len(valid), rejected_count=len(rejected),
    )
    ImportRejectedRow.objects.bulk_create(
        ImportRejectedRow(batch=batch, row_number=r["row_number"], data=r["data"], reasons=r["reasons"])
        for r in rejected
    )
    return batch


def rows_to_csv(rows, with_reason=False):
    """rows: iterable of (data dict, reasons list)."""
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(COLUMNS + (["reason"] if with_reason else []))
    for data, reasons in rows:
        line = [data.get(c, "") for c in COLUMNS]
        if with_reason:
            line.append(" ".join(reasons))
        writer.writerow(line)
    return "﻿" + out.getvalue()  # BOM so Excel opens accents correctly
