# ClearTrack — Student Clearance Portal

A web app where graduating and transferring students submit their clearance / document
requests online and track the status in real time. Signatures are still collected on the
paper form; the Registrar receives it, ticks each checklist item, and approves, returns or
rejects the request, then marks it ready for claim and claimed.

**Stack:** React + Vite + Tailwind CSS v4 + shadcn/ui · Django + Django REST Framework + JWT · SQLite (dev)

## Run ClearTrack locally

You need Python, Node.js (with npm), and PowerShell. Open two terminals in the project
folder (`Paperless Clearance`). The first setup installs dependencies and creates a local
SQLite database; later runs can skip the install and migration commands.

1. **Set up the backend** (first terminal):
   ```powershell
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   cd backend
   pip install -r requirements.txt
   python manage.py migrate
   python manage.py seed_demo
   ```
   `seed_demo` creates sample student and registrar accounts and requests in the local
   database. It only works with `DEBUG=True` and the local SQLite database.

2. **Start the backend** in that same terminal:
   ```powershell
   python manage.py runserver
   ```
   The API runs at http://localhost:8000. You can check it at
   http://localhost:8000/api/health/.

3. **Set up and start the frontend** (second terminal, opened in the project folder):
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   Open the address printed by Vite, normally http://localhost:5173.

4. **Sign in to try the demo** at http://localhost:5173/login:
   Admin Account
   - Registrar: `redota.jadecarlo.dll@gmail.com`
   - Password for demo accounts: `Admin@12345`
   - Student: `023A-99997` (Ana Reyes) Account not Activated that need to be activate in the landing page and it will send an email to this user to create their own password but to send an email login to admin first and edit its email to have a real email account to send 
   - Student: `023A-99997` (Juan Dela Cruz) that is already Activated and has a demo documents request
   - Password for demo accounts: `Stud12345`

5. **Stop the app** when finished by pressing `Ctrl+C` in each terminal. Your local
   database is `backend\db.sqlite3`. To start again, run `python manage.py runserver`
   in the backend terminal and `npm run dev` in the frontend terminal; don't repeat
   the first-time setup.

> Demo accounts and their password are for local development only. Never use them in
> production. For real accounts, the Registrar adds students in the system because the student has already STUDENT-ID they just need to have a real email to send the email to activate or change password.

## Optional: create a Registrar account yourself the user can delete the database and input the command python manage.py migrate in the terminal to create a new or clean database and type python createsuperuser to create a new admin account

Instead of using the demo Registrar, create a superuser after backend migrations:
```powershell
cd backend
python manage.py createsuperuser
```

This account has the Registrar role and can also access Django admin at
http://localhost:8000/admin/.

## Email (activation, password reset, "password changed")

Without settings, emails are **printed in the backend terminal** (copy the link from there).

To send real emails with **Brevo**:

1. Create a free account at brevo.com.
2. **Senders, domains & dedicated IPs → Senders**: add and verify the address the emails come from.
3. **SMTP & API → API keys**: create a key.
4. In `backend/.env` (never commit this file). Either naming style works:
   ```
   BREVO_HTTP_API_KEY=xkeysib-...          (or BREVO_API_KEY=...)
   BREVO_SENDER_EMAIL=you@example.com      (or EMAIL_FROM=ClearTrack <you@example.com>)
   BREVO_SENDER_NAME=ClearTrack
   ```
   Use the **v3 API key** (starts with `xkeysib-`), not the SMTP key (`xsmtpsib-`).
5. **Restart the Django server** (it reads .env only when it starts), then test:
   `python manage.py send_test_email you@example.com`
6. If an email can't be sent, students still see the same "check your email" notice (so nobody can
   learn which Student IDs exist); the failure is written to the server log. The registrar's
   "Send link" button shows a clear error instead. Sending times out after ~10 seconds.

Notes:
- The free Brevo plan has a daily sending limit (about 300 emails/day at the time of writing). That is
  plenty for a demo.
- A free `@gmail.com` sender often lands in spam. For real use, send from the school's own domain
  and add Brevo's **SPF and DKIM** records to that domain's DNS (Brevo shows the exact records).

## Profile pictures

Uploads are saved in `backend/media/avatars/` and served by Django only while `DEBUG=True`.
For production, serve `/media/` from the web server or cloud storage.

## Deploying

See **docs/DEPLOYMENT.md** (Render + Supabase, `render.yaml`). Health check: `GET /api/health/`
(runs a real database query). Keep-alive: `.github/workflows/keep-alive.yml` pings it every 10 minutes
(GitHub may pause scheduled workflows after ~60 days without activity; a free UptimeRobot or
cron-job.org monitor on the same URL is a good backup).
