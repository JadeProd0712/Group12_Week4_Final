"""
Safe CSV for Excel.

CSV injection: if a cell starts with = + - @ (or tab / carriage return), Excel may run it as a
FORMULA, e.g. a student named "=HYPERLINK(...)". We put an apostrophe in front so Excel shows it
as plain text. Every CSV this app produces goes through `safe_row`.
"""

import csv
import io

DANGEROUS = ("=", "+", "-", "@", "\t", "\r")
BOM = "﻿"  # lets Excel open accents (ñ, é) correctly


def safe_cell(value):
    if value is None:
        return ""
    text = str(value)
    if text.startswith(DANGEROUS):
        # numbers like -5 are fine; everything else gets the apostrophe
        try:
            float(text)
            return text
        except ValueError:
            return "'" + text
    return text


def safe_row(row):
    return [safe_cell(v) for v in row]


class SafeWriter:
    """csv.writer that escapes every row. Use .text() for the final file (with BOM)."""

    def __init__(self):
        self._buffer = io.StringIO()
        self._writer = csv.writer(self._buffer)

    def writerow(self, row):
        self._writer.writerow(safe_row(row))

    def text(self):
        return BOM + self._buffer.getvalue()
