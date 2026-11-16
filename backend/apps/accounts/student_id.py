"""
Student ID rules — the ONE place to change the format.

The school's IDs look like "023A-10624". We don't know yet what each part
means, so the pattern is loose (3 digits, 1 letter, dash, 4–6 digits) and we
NEVER read program / year / campus out of the ID. ClearPath never generates
Student IDs; they come from the school's enrollment data.

The pattern is checked when CREATING or IMPORTING students only — never at
login (a wrong ID at login just gets the generic "Incorrect ID/email or password.").
"""

import re

from django.core.exceptions import ValidationError

STUDENT_ID_REGEX = r"^\d{3}[A-Za-z]-\d{4,6}$"
STUDENT_ID_EXAMPLE = "023A-10624"

_pattern = re.compile(STUDENT_ID_REGEX)


def normalize_student_id(value):
    """'  023a-10624 ' -> '023A-10624'. Empty -> None."""
    value = (value or "").strip().upper()
    return value or None


def validate_student_id_format(value):
    if not _pattern.match(value or ""):
        raise ValidationError(
            f"Student ID must look like {STUDENT_ID_EXAMPLE} (3 digits, a letter, a dash, then 4–6 digits)."
        )
