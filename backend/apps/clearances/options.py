"""
Choice lists taken from the school's paper forms (Request Slip / Claim Slip and the
Application for Graduation). TODO: confirm the exact list with the Registrar's Office.
Change them here — the frontend reads them from GET /api/options/.
"""

DOCUMENTS = [
    {"code": "TOR", "label": "Transcript of Records (TOR)"},
    {"code": "DIPLOMA", "label": "Diploma"},
    {"code": "HONORABLE_DISMISSAL", "label": "Honorable Dismissal / Transfer Credentials"},
    {"code": "GOOD_MORAL", "label": "Certificate of Good Moral Character"},
    {"code": "CERT_GRADES", "label": "Certification of Grades"},
    {"code": "CERT_ENROLLMENT", "label": "Certificate of Enrollment"},
    {"code": "CERT_GRADUATION", "label": "Certificate of Graduation"},
    {"code": "CERT_UNITS", "label": "Certification of Units Earned"},
    {"code": "CAV", "label": "CAV (Certification, Authentication & Verification)"},
    {"code": "FORM_137", "label": "Form 137 / Permanent Record"},
]

COPY_TYPES = [
    {"code": "ORIGINAL", "label": "Original"},
    {"code": "AUTHENTICATED", "label": "Authenticated / Certified true copy"},
]

PURPOSES = [
    {"code": "EMPLOYMENT", "label": "Employment"},
    {"code": "TRANSFER", "label": "Transfer to another school", "needs_school": True},
    {"code": "FURTHER_STUDIES", "label": "Further studies", "needs_school": True},
    {"code": "PRC_BOARD", "label": "PRC board exam", "note": "Bring one passport-size photo when you submit."},
    {"code": "CAV", "label": "CAV / DFA"},
    {"code": "SCHOLARSHIP", "label": "Scholarship"},
    {"code": "OTHERS", "label": "Others (please specify)", "needs_other": True},
]

SEMESTERS = [
    {"code": "FIRST", "label": "1st Semester"},
    {"code": "SECOND", "label": "2nd Semester"},
    {"code": "SUMMER", "label": "Summer"},
]

# Shown on the paper slip. Shown again in the app so students bring the right things.
REMINDERS = {
    "COPY_FOR": "“Copy for” requests need a formal request letter from the receiving school or a signed Honorable Dismissal return slip.",
    "PRC": "PRC requests need one passport-size photo.",
}

DOCUMENT_CODES = {d["code"] for d in DOCUMENTS}
COPY_CODES = {c["code"] for c in COPY_TYPES}
PURPOSE_CODES = {p["code"] for p in PURPOSES}
SEMESTER_CODES = {s["code"] for s in SEMESTERS}
