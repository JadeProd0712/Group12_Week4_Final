# ClearTrack — Student Clearance Portal

A web system where graduating and transferring students request clearance online and
track each office's approval in real time. Offices approve or reject with a reason, the
Registrar gives the final verification, and the student downloads a clearance with a QR code.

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
python manage.py createsuperuser   # this account becomes the first Super Admin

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
