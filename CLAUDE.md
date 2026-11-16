# Paperless Clearance Status Checker
Capstone: Django REST + React (Vite). Roles: Super Admin, Registrar, Department Staff, Student.
Design: "Modern Campus Official" (tokens in frontend/src/index.css).

## How to work with me
- Build ONE phase/feature at a time. Never generate the whole system at once.
- Before editing, list the files you will create/change and why. After, tell me how to test.
- Explain code simply — I want to learn it.
- Don't move to the next phase until I confirm the current one works.
- Preserve existing code; don't touch unrelated files.
- No permanent mock data in finished features — use real API data.
- Enforce permissions in Django, not only in React.
- Ask before adding any new package.
- Gold #F5B942 = primary buttons/accents only. Status colors only for status, always with icon + text.
- Mobile first: no horizontal scroll, tap targets ≥ 48px, bottom dock on mobile, sidebar on desktop.
- The project folder name contains a space ("Paperless Clearance") — always quote paths.
- **Every new page must follow `docs/UX_STANDARDS.md`** (toast manager, loading/empty/error states,
  double-submit protection, drawers, forms, tables) and pass its "Definition of done" checklist.

## Design rules ("Modern Campus Official")
- Official, calm, trustworthy — like a good university/government platform. NOT commercial, startup or luxury.
  Ignore any lime/electric-green palette or dark-glow styling from older chats.
- Tokens live in `frontend/src/index.css` (@theme). Never hardcode hex in components — use classes:
  `navy` #0B3A4F, `ocean` #1F6FA8, `gold` #F5B942, `surface` #F7F8FA, `ink` #0F1B2D, `slate` #5B6B7C, `line`,
  `ocean-tint`, `danger-tint`, `gold-ink`; status: `approved`, `pending`, `rejected`, `completed`.
- Gold button text is navy. Status pills use `StatusBadge` (icon + text, never color alone).
- Font: Plus Jakarta Sans (self-hosted via @fontsource). Body ≥ 16px, labels ≥ 12px, contrast ≥ 4.5:1.
- Headlines: bold, last 1–2 words in ocean. Section rhythm: uppercase ocean label → headline → one gray sentence → cards.
- White cards, 1px `line` borders, soft shadows, 16px radius, line icons in tinted rounded squares.
  Faint dot pattern only. No glow, light rays, particles; only a subtle navy→ocean gradient on banners.
- Icons: lucide-react only, no emoji. Animation: `motion`, 150–250ms (ring fill may be longer),
  app wrapped in `<MotionConfig reducedMotion="user">`.
- Use the exact copy given. No invented statistics. Sample/demo content must be marked with a comment.
- Shared pieces: `components/common/` (Seal, ProgressRing, StatusBadge, SectionHeading, Reveal, CountUp),
  button styles in `lib/styles.js` (`btn.gold`, `btn.outline`, `btn.ghost`, `btn.outlineLight`),
  brand/contact text in `config/site.js`. `components/ui/` is reserved for shadcn-generated components.

## Run (two terminals)
- Backend:  cd backend → ..\venv\Scripts\activate → python manage.py runserver
- Frontend: cd frontend → npm run dev   (http://localhost:5173)

## Status (build order changed 2026-11-13: working auth slice before more screens)
- Phase 1 (Setup): done ✅
- Phase 2A (Landing page): built + polished — awaiting browser check
- Auth slice Step A (Django: User model, login/refresh/logout/me, role pings, seed command): built — awaiting confirmation
- Auth slice Step B (React /login connected, AuthContext, role redirect): next, after Step A confirmed
- Auth slice Step C (ProtectedRoute + DashboardShell + 4 blank role pages): after Step B
- Then: Activate Account + Forgot/Reset Password screens, then Super Admin pages

## Key decisions
- NO public sign-up and NO Register page. The school (Super Admin) creates every account.
- Activation = A + B fallback: (A) school creates accounts from the enrollment list and emails an activation link;
  (B) on /activate a student who lost it enters Student ID + school email. The UI ALWAYS shows
  "If your details match our records, we sent an activation link." (never reveal whether an account exists).
- One login screen for everyone: field "Student ID or email" + password. Students → Student ID, staff/registrar/admin → email.
- Every login failure returns exactly 401 {"detail": "Incorrect ID/email or password."}. Login throttled to 5/min per IP.
- Tokens: access token (15 min) in JSON body, kept in React memory only (never localStorage);
  refresh token (7 days, rotated + blacklisted) in httpOnly cookie `clearpath_refresh`, path /api/auth/.
- Roles: SUPER_ADMIN, REGISTRAR, DEPARTMENT_STAFF, STUDENT. Super Admin only via `createsuperuser`.
  Dev test users via `python manage.py seed_dev_users` (DEBUG only, password ClearPath#Dev2026).
- Django's `is_staff` = "can open Django admin site" — NOT the DEPARTMENT_STAFF role.
