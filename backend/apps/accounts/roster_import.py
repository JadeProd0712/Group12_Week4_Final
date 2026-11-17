"""
CSV bulk import of students (the roster).

Rules:
- Every row is checked. ONLY valid rows are saved.
- Invalid rows are never saved; they are kept in an ImportBatch with their reasons
  so the registrar can export them, fix the file and upload again.
- `preview=True` checks everything without saving anything.

Accepts .csv and .xlsx. XLSX is read with Python's standard library only (an .xlsx file
is a ZIP of XML files), so no extra package is needed. Only the FIRST sheet is read.
"""

import csv
import io
import re
import zipfile
from xml.etree import ElementTree

from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import transaction

from core.csv_safe import SafeWriter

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


XLSX_NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
REL_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"


def _column_index(ref):
    """'C7' → 2 (zero-based column number)."""
    letters = re.match(r"[A-Z]+", ref).group(0)
    number = 0
    for ch in letters:
        number = number * 26 + (ord(ch) - 64)
    return number - 1


def _xlsx_table(raw):
    """First sheet of an .xlsx file as a list of rows (lists of strings)."""
    try:
        book = zipfile.ZipFile(io.BytesIO(raw))
        shared = []
        if "xl/sharedStrings.xml" in book.namelist():
            root = ElementTree.fromstring(book.read("xl/sharedStrings.xml"))
            for item in root.findall("m:si", XLSX_NS):
                shared.append("".join(t.text or "" for t in item.iter(f"{{{XLSX_NS['m']}}}t")))
        # find the first sheet's file through the workbook relationships
        workbook = ElementTree.fromstring(book.read("xl/workbook.xml"))
        first = workbook.find("m:sheets/m:sheet", XLSX_NS)
        rels = ElementTree.fromstring(book.read("xl/_rels/workbook.xml.rels"))
        target = next(r.get("Target") for r in rels if r.get("Id") == first.get(REL_NS))
        sheet_path = target.lstrip("/") if target.startswith("/") else f"xl/{target}"
        sheet = ElementTree.fromstring(book.read(sheet_path))
    except (zipfile.BadZipFile, KeyError, StopIteration, AttributeError, ElementTree.ParseError) as error:
        raise ImportFileError("We couldn't read this Excel file. Save it again as .xlsx or CSV UTF-8.") from error

    table = []
    for row in sheet.iterfind("m:sheetData/m:row", XLSX_NS):
        values = {}
        for cell in row.findall("m:c", XLSX_NS):
            kind = cell.get("t")
            if kind == "inlineStr":
                text = "".join(t.text or "" for t in cell.iter(f"{{{XLSX_NS['m']}}}t"))
            else:
                v = cell.find("m:v", XLSX_NS)
                text = v.text if v is not None and v.text else ""
                if kind == "s" and text:
                    text = shared[int(text)]
                elif text.endswith(".0") and text[:-2].isdigit():
                    text = text[:-2]  # Excel stores whole numbers as "12.0"
            values[_column_index(cell.get("r", "A1"))] = text
        width = max(values) + 1 if values else 0
        table.append([values.get(i, "") for i in range(width)])
    return table


def read_rows(uploaded_file):
    name = uploaded_file.name or "upload.csv"
    lower = name.lower()
    if not (lower.endswith(".csv") or lower.endswith(".xlsx")):
        raise ImportFileError("Please upload a .csv or .xlsx file. Download the template to see the columns.")
    if uploaded_file.size > MAX_BYTES:
        raise ImportFileError("This file is larger than 2 MB. Split it into smaller files.")
    raw = uploaded_file.read()
    if lower.endswith(".xlsx"):
        table = _xlsx_table(raw)
    else:
        table = list(csv.reader(io.StringIO(_decode(raw))))
    if not table:
        raise ImportFileError("This file is empty.")
    header = [_normalize_header(h) for h in table[0]]
    missing = [c for c in COLUMNS if c not in header]
    if missing:
        raise ImportFileError(
            "Missing column(s): " + ", ".join(missing) + ". Download the template to see the expected columns."
        )
    rows = []
    for line_number, values in enumerate(table[1:], start=2):
        values = [str(v) for v in values]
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
    writer = SafeWriter()  # BOM for Excel + formula (CSV injection) escaping
    writer.writerow(COLUMNS + (["reason"] if with_reason else []))
    for data, reasons in rows:
        line = [data.get(c, "") for c in COLUMNS]
        if with_reason:
            line.append(" ".join(reasons))
        writer.writerow(line)
    return writer.text()
