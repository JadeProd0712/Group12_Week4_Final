# Student import: template and test files

All names and emails here are **fake** (`@example.com`). Never put real student data in Git.

| File | Use |
|---|---|
| `students-template.csv` / `.xlsx` | Empty template (one example row) for real imports. The app also has **Students → Import → Download template**. |
| `students-test.csv` / `.xlsx` | 20 test rows: good and bad, to check the validation. Same rows in both files. |

## The format

| Column (exact header) | Required | Rule |
|---|---|---|
| `student_id` | yes | 3 digits, 1 letter, dash, 4–6 digits, e.g. `023A-10624` (lowercase letter is OK, it's made uppercase) |
| `last_name` | yes | max 150 characters |
| `first_name` | yes | max 150 characters |
| `email` | yes | valid email, not used by another account |
| `program` | yes | e.g. `BS Information Technology`, max 120 characters |
| `category` | yes | `Graduating` or `Transferring` (any capitalization) |

- `.csv` (UTF-8) or `.xlsx` (first sheet only), max 2 MB, max 5000 rows.
- Header spellings like `Student Number`, `Surname`, `Course`, `Email Address` are also accepted.
- A Student ID or email that appears **twice in the file** rejects **both** rows (we can't know which is right).

## Expected result for `students-test.csv` (tested with the real importer)

On the **dev database** (after `python manage.py seed_demo`): **20 rows → 6 saved, 14 rejected.**

| Row(s) | Problem | Reason shown |
|---|---|---|
| 2 + 18 | same Student ID `024A-10001` twice | Duplicate Student ID in this file |
| 3 + 19 | same email twice | Duplicate email in this file |
| 10 | `24A-10009` (2 digits) | Student ID … is not in the format 023A-10624 |
| 11 | `024A10010` (no dash) | same |
| 12 | `024A-123` (too short) | same |
| 13 | `…-at-example.com` | Email … is not a valid email address |
| 14 | category `Shifting` | Category must be Graduating or Transferring |
| 15 | empty Student ID | Student ID is required |
| 16 | empty last name | Last name is required |
| 17 | empty program | Program is required |
| 20 | `023A-99999` (Juan, already in dev DB) | Student ID already exists in ClearTrack |
| 21 | `registrar@cleartrack.test` | Email is already used by another account |

Saved: rows 4–9 (Jose, Ana, Paolo, Liza, Mark, Kristine, Joaquín). That tests mixed-case categories, a lowercase ID letter,
a 6-digit ID, an email with capitals, a hyphenated surname and accents (ñ, í).
Then **Export rejected rows (CSV)** → the file has a `reason` column → fix → import again.

On a **fresh production database** rows 20–21 are saved instead (Juan and the dev registrar don't exist there): **8 saved, 12 rejected**.

## Prompt for ChatGPT (to make more test data)

> Make an Excel file (.xlsx) with ONE sheet and this exact header row:
> `student_id, last_name, first_name, email, program, category`.
> Create 40 FAKE Filipino students (use @example.com emails only, no real people).
> Rules for VALID rows: student_id = 3 digits + 1 letter + "-" + 4 to 6 digits (e.g. 024A-10624);
> all fields filled; valid unique email; category exactly "Graduating" or "Transferring";
> program like "BS Information Technology", "BS Accountancy", "BS Education".
> Make 30 rows valid and 10 rows invalid, one problem each: student_id with no dash, student_id
> with only 2 leading digits, student_id too short after the dash, invalid email (no @), category
> "Shifting", empty student_id, empty last_name, empty program, a student_id repeated from an
> earlier row, an email repeated from an earlier row. Put the invalid rows in random positions.
> Add a SECOND sheet named "Answer key" listing each invalid row number and its problem
> (only the first sheet is imported).

Expected: 30 rows minus the 2 originals of the repeated ID/email = **28 saved, 12 rejected**
(a repeated value rejects both copies).
