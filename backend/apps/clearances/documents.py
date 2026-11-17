"""
Document types → requests. The rules that make "documents as data" safe:

1. SNAPSHOT on submit: each chosen document's fields + requirements are copied onto the request
   (RequestDocument.snapshot, ClearanceRequest.form_snapshot, RequestItem rows). Editing a
   DocumentType later never changes requests that already exist.
2. MERGE when several documents are chosen:
     form fields  → same `key`              = asked once
     requirements → same label + item type  = ONE checklist item (e.g. one Program Head signature)
3. applies_to: a field/requirement for GRADUATING only is skipped on a TRANSFERRING request, etc.
4. The SERVER checks every answer against the snapshot (required, type, options, min/max,
   length, regex, file type/size). The browser checks too, but only for convenience.
"""

import re
from datetime import date

from .models import AppliesTo, FieldType, StudentUpload

FIELD_KEYS = ("key", "label", "field_type", "required", "helper_text", "options", "validation", "applies_to", "order")
REQ_KEYS = ("label", "item_type", "issued_by", "help_text", "required", "is_placeholder", "applies_to", "order")

DEFAULT_FILE_TYPES = ["pdf", "jpg", "jpeg", "png"]
DEFAULT_MAX_MB = 5


def applies(item, category):
    return item.get("applies_to", AppliesTo.BOTH) in (AppliesTo.BOTH, category)


def snapshot_of(doc):
    """Everything about a document type that a request needs to remember."""
    return {
        "version": doc.version,
        "name": doc.name,
        "slug": doc.slug,
        "icon": doc.icon,
        "fee_amount": str(doc.fee_amount) if doc.fee_amount is not None else None,
        "requires_or_number": doc.requires_or_number,
        "claim_instructions": doc.claim_instructions,
        "fields": [{k: getattr(f, k) for k in FIELD_KEYS} for f in doc.fields.all()],
        "requirements": [{k: getattr(r, k) for k in REQ_KEYS} for r in doc.requirements.all()],
    }


def merge_fields(snapshots, category):
    """One list of questions for several documents (same key = one question)."""
    seen, merged = {}, []
    for snap in snapshots:
        for field in snap["fields"]:
            if not applies(field, category):
                continue
            if field["key"] in seen:
                # if any document says it's required, the merged question is required
                seen[field["key"]]["required"] = seen[field["key"]]["required"] or field["required"]
                continue
            copy = dict(field)
            seen[field["key"]] = copy
            merged.append(copy)
    return merged


def merge_requirements(snapshots, category):
    """One checklist for several documents (same label + type = one item)."""
    seen, merged = {}, []
    for snap in snapshots:
        for req in snap["requirements"]:
            if not applies(req, category):
                continue
            key = (req["label"].strip().lower(), req["item_type"])
            if key in seen:
                seen[key]["required"] = seen[key]["required"] or req["required"]
                continue
            copy = dict(req)
            seen[key] = copy
            merged.append(copy)
    return merged


def validate_answers(fields, answers, student):
    """
    Returns (clean_answers, errors). errors = {field key: "message"}.
    Unknown keys are dropped, so a student can't sneak extra data in.
    """
    answers = answers if isinstance(answers, dict) else {}
    clean, errors = {}, {}
    for f in fields:
        key, kind, rules = f["key"], f["field_type"], f.get("validation") or {}
        raw = answers.get(key)
        empty = raw is None or raw == "" or (kind == FieldType.CHECKBOX and raw is False)

        if empty:
            if f["required"]:
                errors[key] = "Please tick this box." if kind == FieldType.CHECKBOX else "This field is required."
            clean[key] = False if kind == FieldType.CHECKBOX else ""
            continue

        try:
            clean[key] = _check_value(kind, raw, rules, f, student)
        except ValueError as error:
            errors[key] = str(error)
    return clean, errors


def _check_value(kind, raw, rules, field, student):
    if kind in (FieldType.TEXT, FieldType.TEXTAREA):
        value = str(raw).strip()
        limit = rules.get("max_length", 255 if kind == FieldType.TEXT else 2000)
        if len(value) > int(limit):
            raise ValueError(f"Keep it under {limit} characters.")
        if rules.get("min_length") and len(value) < int(rules["min_length"]):
            raise ValueError(f"Use at least {rules['min_length']} characters.")
        if rules.get("regex"):
            try:
                if not re.fullmatch(rules["regex"], value):
                    raise ValueError(rules.get("regex_message") or "This doesn't look right. Check the format.")
            except re.error:
                pass  # a broken pattern from the editor never blocks students
        return value

    if kind == FieldType.NUMBER:
        try:
            value = float(raw)
        except (TypeError, ValueError):
            raise ValueError("Enter a number.") from None
        if "min" in rules and rules["min"] not in (None, "") and value < float(rules["min"]):
            raise ValueError(f"Must be at least {rules['min']}.")
        if "max" in rules and rules["max"] not in (None, "") and value > float(rules["max"]):
            raise ValueError(f"Must be at most {rules['max']}.")
        return int(value) if value.is_integer() else value

    if kind == FieldType.DATE:
        try:
            value = date.fromisoformat(str(raw))
        except ValueError:
            raise ValueError("Choose a valid date.") from None
        for bound, cmp, msg in (("min", lambda a, b: a < b, "on or after"), ("max", lambda a, b: a > b, "on or before")):
            limit = rules.get(bound)
            if limit:
                limit_date = date.today() if limit == "today" else date.fromisoformat(limit)
                if cmp(value, limit_date):
                    raise ValueError(f"Choose a date {msg} {limit_date:%b %d, %Y}.")
        return value.isoformat()

    if kind in (FieldType.SELECT, FieldType.RADIO):
        value = str(raw)
        if value not in (field.get("options") or []):
            raise ValueError("Choose one of the options.")
        return value

    if kind == FieldType.CHECKBOX:
        if raw not in (True, "true", "on", 1, "1"):
            raise ValueError("Tick the box or leave it empty.")
        return True

    if kind == FieldType.FILE:
        try:
            upload = StudentUpload.objects.get(pk=int(raw), owner=student)
        except (TypeError, ValueError, StudentUpload.DoesNotExist):
            raise ValueError("Upload the file again.") from None
        allowed = [t.lower().lstrip(".") for t in (rules.get("file_types") or DEFAULT_FILE_TYPES)]
        ext = upload.original_name.rsplit(".", 1)[-1].lower() if "." in upload.original_name else ""
        if ext not in allowed:
            raise ValueError(f"Allowed file types: {', '.join(allowed)}.")
        max_mb = float(rules.get("max_mb") or DEFAULT_MAX_MB)
        if upload.size > max_mb * 1024 * 1024:
            raise ValueError(f"The file must be under {max_mb:g} MB.")
        return {"upload_id": upload.pk, "name": upload.original_name, "size": upload.size}

    raise ValueError("Unknown field type.")
