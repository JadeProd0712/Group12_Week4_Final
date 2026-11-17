# ClearTrack — Student Clearance Portal

A web app where graduating and transferring students submit their clearance / document
requests online and track the status in real time. Signatures are still collected on the
paper form; the Registrar receives it, ticks each checklist item, and approves, returns or
rejects the request, then marks it ready for claim and claimed.

**Stack:** React + Vite + Tailwind CSS v4 + shadcn/ui · Django + Django REST Framework + JWT · SQLite (dev)

## First-time setup

```powershell
# Backend
python -m venv venv
.\venv\Scripts\activate
cd backend
pip install -r requirements.txt
copy .env.example .env          # then put a real SECRET_KEY in .env
python manage.py migrate
python manage.py createsuperuser   # this account becomes a Registrar (and can open /admin/)

# Frontend (new terminal)
cd frontend
npm install
copy .env.example .env
```

## Run

| Terminal | Commands | URL |
|---|---|---|
| Backend | `cd backend` → `..\venv\Scripts\activate` → `python manage.py runserver` | http://localhost:8000 |
| Frontend | `cd frontend` → `npm run dev` | http://localhost:5173 |

Health check: http://localhost:8000/api/health/ → `{"status": "ok"}`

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
