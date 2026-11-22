# ClearTrack — Student Clearance Portal
Capstone topic: "Paperless Clearance Status Checker: real-time dashboard for graduating/transferring
students to check clearance approvals." School: Dalubhasaan ng Lungsod ng Lucena.
Stack: Django REST + SimpleJWT · React (Vite) + Tailwind v4 + TanStack Query + motion.
Design: "Modern Campus Official" (tokens in frontend/src/index.css). Mobile-first PWA.

## How to work with me (updated 2026-11-16)
- Work autonomously through `docs/PROJECT_PROGRESS.md` until the system is complete; do NOT git commit after each
  module (only when I ask — it wastes usage); stop only for genuine blockers (missing credentials, destructive irreversible actions,
  business rules that cannot be inferred). If a session stops, read docs/PROJECT_PROGRESS.md + `git log` and resume.
- Explain code simply in comments and reports — I want to learn it.
- Preserve existing working code; don't touch unrelated files.
- No permanent mock data in finished features — use real API data. Demo data only via seed commands.
- Enforce permissions in Django, not only in React.
- Ask before adding any new package (CSV import uses the stdlib, no openpyxl).
- The project folder name contains a space ("Paperless Clearance") — always quote paths.
- Every page follows `docs/UX_STANDARDS.md` and the Quality bar below.

## Roles and workflow (final)
- Only 2 roles: `STUDENT` (graduating or transferring) and `REGISTRAR` (the admin). No office accounts.
  `createsuperuser` makes a REGISTRAR with Django-admin access. `is_staff` only means "can open /admin/".
- Signatures (Program Head, Librarian, Alumni Coordinator, subject teachers, Program Chairperson, OSAS)
  are still collected on paper. Documents, their form fields and checklists are DATA: DocumentType +
  DocumentFormField + DocumentRequirement (applies_to: BOTH/GRADUATING/TRANSFERRING), managed by the registrar
  on the Document types page. A request has 1+ RequestDocument; on submit the fields and requirements are
  SNAPSHOT (later edits never change old requests), questions merge by key, requirements by label+type.
  Used types can only be archived. Never hard-code a document, signature or request type in code.
- Flow: student submits online → brings signed form to the registrar → registrar presses
  "Receive documents" (Under Review) → ticks each checklist item → Approve / Return for revision (reason) /
  Reject (reason, final) → "Mark ready for claim" (claim date, OR#, amount) → "Mark as claimed" → History.
- Statuses: SUBMITTED, UNDER_REVIEW, NEEDS_REVISION, APPROVED, READY_FOR_CLAIM, CLAIMED, REJECTED,
  CANCELLED. No "Processing". Transitions are enforced on the server; every change writes StatusHistory,
  an ActivityLog row and a Notification to the student. Transition requests carry `expected_status`
  so double-clicks get 409 instead of a second change.

## Auth decisions
- NO public sign-up. The registrar creates students (manual add or CSV import = the roster).
- One `/login` for everyone: "Student ID or email" + password; role decides the redirect
  (STUDENT → /student, REGISTRAR → /registrar). Every failure: 401 "Incorrect ID/email or password.", 5/min per IP.
- Activation and forgot password are ONE mechanism (one-time hashed tokens, 48 h / 45 min, 3 per hour per
  ID and limited per IP). The UI always shows the same notice whether or not the account exists.
  "Can't activate? Ask the registrar" is the fallback.
- Access token in React memory only; refresh token in httpOnly cookie `cleartrack_refresh`, path /api/auth/.
- Dev users: `python manage.py seed_demo` (DEBUG only, password ClearTrack#Dev2026).

## Quality bar (every page, every role)
- Page anatomy: app bar → page header (title, one-line description, ONE primary action) → optional stat strip
  → toolbar (search, chips, filter button, sort) → content → pagination / "Updated just now" → safe-area padding.
- States: skeleton loading, EmptyState with next action, ErrorState with Retry, data. Spinners only in buttons.
- Toasts: NEVER at the bottom (they cover the floating nav). Phones: top center, 12px side margins, below the
  top bar + safe area. Tablet/desktop: top right, 24px from the edge, below the top bar. Max 3, 8–12px gap.
- Top bar always shows the identity "ClearTrack" (never the page name; the page header has the title).
  Users are just "Student" / "Registrar"; Graduating/Transferring is the category of a REQUEST only.
- Actions: LoadingButton (disabled + spinner + verb "Saving…"), success/error toasts, inline field errors,
  ConfirmDialog for destructive/irreversible actions; backend rejects duplicates.
- Navigation: floating bottom bar on phones (centered raised gold action), icon rail on tablet (768–1023px),
  full navy sidebar on desktop (≥1024px), defined once in `config/nav.js`. Hamburger "More" for secondary pages.
- Layout: no fixed or sticky UI inside transformed ancestors; no horizontal overflow on any route
  (grids always have a base `grid-cols-1` and use `minmax(0,1fr)`, flex children that truncate get `min-w-0`).
  Dev builds log `[overflow]` warnings in the console.
- Data: cards on phones, tables on desktop (no sideways page scroll), status = icon + text + color, counts > 9 → "9+".
- Forms: one column, labels above, helper text, step progress for wizards, native date picker.
- Motion: transform/opacity only, 150–250 ms, `lib/motion.js`, reduced motion respected. No carousels,
  page dots, glow, purple or decorative animation.
- Accessibility: ≥ 44–48px tap targets, 16px body, 4.5:1 contrast, focus rings, aria-live.
- Definition of done: works with real API data, tested at 360 / 768 / 1280px.

## Design rules ("Modern Campus Official")
- Official, calm, trustworthy. NOT commercial, startup or luxury.
- Tokens in `frontend/src/index.css` (@theme). Never hardcode hex in components — use classes:
  `navy` #0B3A4F, `ocean` #1F6FA8, `gold` #F5B942, `surface`, `ink`, `slate`, `line`, `ocean-tint`,
  `danger-tint`, `gold-ink`; status: `approved`, `pending`, `rejected`, `completed`.
- Gold = primary buttons/accents only, gold button text is navy. Status pills use `StatusBadge`.
- Font: Plus Jakarta Sans. Icons: lucide-react only, no emoji.
- Shared kit: `components/common/`; shell: `components/shell/`; button styles `lib/styles.js`;
  brand/contact text `config/site.js`; status labels `config/status.js`. `components/ui/` is for shadcn only.

## Run (two terminals)
- Backend:  cd backend → ..\venv\Scripts\activate → python manage.py migrate → python manage.py seed_demo → python manage.py runserver
- Frontend: cd frontend → npm run dev   (http://localhost:5173)
- Tests:    cd backend → python manage.py test
