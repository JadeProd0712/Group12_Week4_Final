# ClearTrack: Project Progress and Plan

_Last updated: 2026-11-17 (all planned features built; next: browser check + real photos + registrar demo)._

To resume: read this file, run `git log --oneline`, then continue from **"Next step"** below.

---

## Final scope (decided)

- **Name:** ClearTrack · Student Clearance Portal (school: Dalubhasaan ng Lungsod ng Lucena). The color theme is unchanged.
- **Roles:** only `STUDENT` (graduating or transferring) and `REGISTRAR` (the admin). There are no office accounts.
- **Login:** one `/login` for everyone (Student ID or email + password). The role decides where the user lands. There is no public sign-up.
- **Accounts:** the registrar adds students (one by one, or by CSV import). Students activate with their Student ID only, through a link sent to the email on file.
- **Workflow:** Submitted → (student brings the signed paper form) → Under Review (registrar ticks each checklist item) → Approved / Needs Revision (with reason) / Rejected (with reason) → Ready for Claim (claim date, OR#, amount) → Claimed → History. A student can cancel while the request is Submitted or Needs Revision. There is no "Processing" status.
- **App flow:** Launch screen (≈1.5 s, once per session) → Welcome screen (`/`) → Login → role area.

---

## Phases

| # | Phase | Status |
|---|---|---|
| 1 | Rename to ClearTrack, write the new rules into CLAUDE.md, set up git | ✅ Done |
| 3 | Auth and roles: 2 roles, migration (admin@gmail.com → REGISTRAR, keeps /admin/), one login, pings | ✅ Done (backend) |
| 4 | Workflow backend: models, checklist templates (from the school forms), transitions, history, notifications, activity log, seed data, tests | ✅ Done (30 tests pass) |
| 7a | Roster + CSV import backend (preview, per-row validation, rejected rows stored and exportable with a reason) | ✅ Done (backend) |
| 7b | Activation + forgot password backend (one hashed one-time token, 48 h / 45 min, 3 per hour per ID, branded emails) | ✅ Done (backend) |
| 5 | Frontend kit + shell + student pages | 🟡 **In progress** (see below) |
| 5b | Fix list 2026-11-17: fixed top bar, "Student" identity, profile photo upload, toasts at top, desktop table bug, sidebar padding, new login, Brevo email | ✅ Done |
| 6 | Registrar pages: Dashboard, Request queue, Review, History (+CSV), Activity log, Checklists | ✅ Built (not browser-checked yet) |
| 7c | Roster (list, add/edit, record), CSV + XLSX import with preview, import history + rejected CSV, Activate / Forgot / Set password pages, Notifications page | ✅ Built (not browser-checked) |
| 6b | Layout bugs (sideways overflow, bottom nav off-screen) + registrar analytics (`/api/registrar/analytics/`, charts, `seed_demo_history` / `clear_demo_history`) | ✅ Built |
| 8 | PWA basics: manifest, ClearTrack icons/favicon, offline page, service worker (production only, never caches /api) | ✅ Done |
| 11 | **Document types as data**: models + snapshot + merge + server validation + registrar list/editor with Student view + data-driven wizard; 16 seeded types from the Request Slip / graduation form (DRAFT, confirm with registrar); old requests migrated | ✅ Built (API tested, 52 backend tests) |
| 9 | End-to-end test of both demo journeys, bug fixes, final report | ⏳ Not started |
| 10 | Launch screen + Welcome page at `/` (art = `frontend/public/images/cleartrack-welcome-bg.png`, currently a PLACEHOLDER) | ✅ Built (not browser-checked) |
| 5c | PasswordField fix: Edge's own eye hidden (index.css), our eye centered inside the field | ✅ Done |

---

## Where we stopped (Phase 5, frontend)

**Written (not yet built or tested in the browser):**
- Config: `config/site.js` (ClearTrack + registrar contacts, TODO: confirm), `config/roles.js`, `config/status.js`, `config/nav.js`
- Lib: `lib/format.js`, `lib/errors.js`, `lib/motion.js`, `lib/styles.js`
- API: `api/auth.js` (activation/reset/change password added), `api/clearance.js` (all endpoints + CSV download)
- Hooks: `hooks/useData.js` (live polling 12 s, notifications, debounce), `hooks/useUrlState.js`
- Shared kit (`components/common/`): LoadingButton, Skeleton (+ Card/List/Table/Stats skeletons), States (EmptyState, ErrorState, QueryState), StatusBadge, Overlay (Sheet, Dialog, ConfirmDialog), Page (Page, PageHeader, StatGrid, SummaryStat, SectionCard, LiveIndicator, ProgressBar), Controls (SearchBar, FilterButton, SortSelect, FilterChips, ActiveFilters, SegmentedControl, Tile, Pagination, Switch), FormField (TextField, TextArea, SelectField, CheckboxField, PasswordField), StatusTracker, Brand (Logo, LogoMark, Avatar)
- CSS: skeleton shimmer, `pb-dock`, `pt-safe`, print rules in `index.css`
- Shell (`components/shell/`): AppShell (top bar, floating bottom nav with a raised gold center button, tablet icon rail, desktop navy sidebar, logout confirm), AccountMenu, MoreSheet (hamburger), NotificationsSheet (bell, 9+ badge), SearchSheet (registrar "Find student"), PageFallback

**Blank-page fix (2026-11-16):** the old landing page imported `landingNav`, which had been removed, and that crashed the app. The old landing page is now deleted and the router uses the new shell (`routes/ProtectedRoute.jsx`). Pages not built yet show `pages/shared/ComingNext.jsx` inside the shell, and `/` redirects to `/login` until the Welcome screen exists. `npm run build` passes.

**Rule:** before finishing any session, run `npx vite build` so the app never ends on a white page.

## Update (end of session 2026-11-16)
Student pages are built and routed: Home, My Requests, Request detail (with print slip, cancel, resubmit), New Request wizard, Claims, Help, Profile, Settings. Profile and Settings also work for the registrar. The build passes but the pages have NOT been checked in a browser yet; check them first next session.
The registrar pages still show "This page is being built".

## Fix list (2026-11-17), done
- Top bar always shows ClearTrack (logo + wordmark on phone/tablet; nothing on the left on desktop). Tab title = "<Page> | ClearTrack".
- Users show as "Student" / "Registrar". Graduating/Transferring is chosen per request in the New Request wizard (roster value = default). Backend `create_request` accepts `category`.
- Profile photo: `User.avatar`, `POST/DELETE /api/auth/me/avatar/` (JPG/PNG/WebP, ≤ 2 MB, verified with Pillow, re-encoded 512×512 WebP, EXIF stripped, old file deleted, 409 on double submit), tests. Frontend `components/profile/AvatarEditor.jsx` (choose / take / remove, circle crop with zoom + drag, compressed in the browser). Avatar initials bug fixed.
- Toasts at the top (center on phones, right on tablet/desktop).
- Desktop table showed no rows: sticky header inside overflow-hidden covered the row. Fixed in RequestTable.
- Login redesigned (photo panel `public/images/login-bg.jpg` is a PLACEHOLDER, replace with the real campus photo).
- Email: django-anymail[brevo]. Set `BREVO_API_KEY` + `EMAIL_FROM` in backend/.env; test with `python manage.py send_test_email you@example.com`. See README.
- Not yet checked in a browser by Claude (the Chrome extension wasn't connected); API checked with curl, 39 backend tests pass, build passes.

## How to add a document type (demo for the registrar)

1. Log in as the registrar → More / sidebar → **Document types** → **New document type**.
2. Basics: name, short description, icon, who can request it, copy options, max copies.
3. Form fields: **Add question** (type: short text, dropdown, date, file …). Same key on two documents = asked once.
4. Requirements: **Add requirement** (signature / document / value, who signs it, graduating-only if needed).
5. Fee & claim: fee, OR number needed, claim instructions. Watch the **Student view** while you type.
6. **Create document type** → log in as a student → New request: it's there with its own form and checklist.
Editing later creates a new version; submitted requests keep their own copy (snapshot). Used types can only be archived.
Dev database backup from before this change: `backend/db.sqlite3.backup-before-document-types`.

## Menu audit (2026-11-17)

| Route | Menu | Status |
|---|---|---|
| /student, /student/requests, /student/requests/:id, /student/new, /student/claims | Home, Requests, New request, Claims | real |
| /student/notifications, /student/profile, /student/help, /student/settings | More | real |
| /registrar (dashboard + analytics), /registrar/requests, /registrar/requests/:id, /registrar/history | Dashboard, Requests, History | real |
| /registrar/students, /students/:id, /students/import, /registrar/imports, /imports/:id | Students, Import, Import history | real (was placeholder) |
| /registrar/activity, /registrar/document-types (+ /new, /:id), /registrar/notifications, /profile, /settings | More | real (Checklists page replaced by Document types) |
| /, /login, /activate, /forgot-password, /set-password | public | real (activate/forgot/set were placeholders) |

`npm run check:placeholders` fails if "being built" / "coming soon" text comes back.

**Layout bug causes (confirmed in code):** page grids had no base column template, so a single `auto` track grew to the
width of long one-line (truncated) text in "Needs attention" → page wider than the phone → mobile browser zoomed out
and the fixed bottom nav fell below the visible area. Fix: `grid-cols-1` + `minmax(0,1fr)` everywhere, `overflow-x: clip`
safety net on html/body/#root, dev-only `[overflow]` console warnings (`lib/devOverflowCheck.js`).

## Done 2026-11-17 (later session)
- CSV exports: server was fine; error messages now tell offline / server down / app error apart; Content-Disposition exposed; CSV formula-injection escaping (`core/csv_safe.py`); export tests.
- Analytics: bars when data is sparse, readable document bars, unclipped weekday chart, donut %, turnaround needs ≥ 3 samples.
- Login: phone hero (campus photo, overlay, white welcome text, progress badge, SVG curve, overlapping card, leading field icons). `login-bg.jpg` is STILL the drawn placeholder.
- Profile editing (both roles): names; registrar email change with password; student email change via confirmation link (`/confirm-email`); roster fields locked on the server; full_name never shows the email.
- Brevo connected (`BREVO_HTTP_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` in backend/.env, v3 key). Test + activation/reset/password-changed emails accepted by Brevo. Email failures never reveal whether an ID exists.
- Office details (phone, email, address, hours, default claim instructions) stored in the DB (`core.SiteSettings`), edited in registrar Settings, read by students via `useSite()`.

## Done 2026-11-17 (deploy round)
- `DATABASE_TYPE=sqlite|postgres` switch in backend/.env (production always postgres; demo commands refuse on the live DB).
- Registrar "New password": temporary password shown once; student forced to `/change-password` (server-enforced gate).
- Welcome: tablet card layout (640–1023), gold underline rebuilt as a centered block (no absolute positioning).
- NOTE: `cleartrack.onrender.com` belongs to SOMEONE ELSE (a different Django app). Our static site got another address; use the one shown on the Render service page.

## Fixed 2026-11-17 (real-phone bugs)
- Keyboard closing while typing in sheets/dialogs: Overlay focus effect re-ran on every render (onClose was a new
  function each time) and moved focus → now runs only on open/close. SearchBar no longer overwrites typed letters
  with its own debounced echo.
- Welcome on phones: art block sized by the image's aspect ratio (941/735), content in normal flow below it
  (no screen-height spacer, so browser bars can't push the text onto the diploma).

## Next step

1. Browser check of everything at 360 / 768 / 1280 (Claude's browser extension was not connected).
2. Replace `frontend/public/images/login-bg.jpg` and `cleartrack-welcome-bg.png` with real photos.
3. End-to-end demo run of both journeys with the registrar; confirm seeded document types and contacts.

## How to add a document type (demo for the registrar)

1. Log in as the registrar → More / sidebar → **Document types** → **New document type**.
2. Basics: name, short description, icon, who can request it, copy options, max copies.
3. Form fields: **Add question** (type: short text, dropdown, date, file …). Same key on two documents = asked once.
4. Requirements: **Add requirement** (signature / document / value, who signs it, graduating-only if needed).
5. Fee & claim: fee, OR number needed, claim instructions. Watch the **Student view** while you type.
6. **Create document type** → log in as a student → New request: it's there with its own form and checklist.
Editing later creates a new version; submitted requests keep their own copy (snapshot). Used types can only be archived.
Dev database backup from before this change: `backend/db.sqlite3.backup-before-document-types`.

## Menu audit (2026-11-17)

| Route | Menu | Status |
|---|---|---|
| /student, /student/requests, /student/requests/:id, /student/new, /student/claims | Home, Requests, New request, Claims | real |
| /student/notifications, /student/profile, /student/help, /student/settings | More | real |
| /registrar (dashboard + analytics), /registrar/requests, /registrar/requests/:id, /registrar/history | Dashboard, Requests, History | real |
| /registrar/students, /students/:id, /students/import, /registrar/imports, /imports/:id | Students, Import, Import history | real (was placeholder) |
| /registrar/activity, /registrar/document-types (+ /new, /:id), /registrar/notifications, /profile, /settings | More | real (Checklists page replaced by Document types) |
| /, /login, /activate, /forgot-password, /set-password | public | real (activate/forgot/set were placeholders) |

`npm run check:placeholders` fails if "being built" / "coming soon" text comes back.

**Layout bug causes (confirmed in code):** page grids had no base column template, so a single `auto` track grew to the
width of long one-line (truncated) text in "Needs attention" → page wider than the phone → mobile browser zoomed out
and the fixed bottom nav fell below the visible area. Fix: `grid-cols-1` + `minmax(0,1fr)` everywhere, `overflow-x: clip`
safety net on html/body/#root, dev-only `[overflow]` console warnings (`lib/devOverflowCheck.js`).

## Next step

1. Check Document types + the new wizard in the browser (see "How to add a document type" below).
2. Registrar Settings extras: office contact info + default claim instructions stored in the DB (now in config/site.js).
3. PWA basics, end-to-end test of both journeys.
4. Brevo: only the key is missing (see README "Email").

---

## Pages to build (plan)

**Student** (bottom bar: Home · Requests · [＋ New request] · Claims · More)
- Home: greeting, current request tracker card, "What do I do next?" card, stats, recent activity
- My Requests: search, status chips, cards on phones / table on desktop, pagination
- Request detail: tracker, checklist with item states, registrar reason, details, history timeline, actions
- New Request wizard: type → details → checklist preview → review & submit
- Claims: ready-to-claim (claim date, what to bring) + claimed history
- More: Profile, Help & FAQ (registrar contacts), Settings (change password)

**Registrar** (bottom bar: Dashboard · Requests · [🔍 Find student] · History · More)
- Dashboard: counts, "Needs attention" (to receive / to decide / to release), recent activity
- Request queue: search, chips, filter sheet, sort, pagination, CSV export
- Review page: Receive documents, tick checklist items, Approve / Return for revision / Reject (reason), Mark ready for claim (date, OR#, amount), Mark as claimed
- History: Claimed / Rejected / Cancelled with filters, date range, CSV export
- Students: roster, add/edit, disable/enable, send activation link; Import (template, upload, preview, confirm); Import history + rejected-rows CSV
- Activity log, Checklists (view-only), Profile, Settings

**Public:** Launch screen, Welcome (`/`), Login, Activate (Student ID only + same notice every time), Forgot password, Set password (two modes).

---

## Demo accounts (development only)

Run `python manage.py seed_demo --reset` in `backend/`. The password for all of them is `ClearTrack#Dev2026`.

| Login | Role | Demo state |
|---|---|---|
| registrar@cleartrack.test | Registrar | |
| 023A-99999 (Juan Dela Cruz) | Graduating | Application for Graduation, Under Review; an old request already Claimed |
| 023A-99998 (Maria Santos) | Transferring | Document Request, Submitted |
| 023A-99997 (Ana Reyes) | Graduating | **Not activated**: use it to test Activate |

Your own `admin@gmail.com` is now a REGISTRAR and still opens Django `/admin/`.

## Open questions for the registrar

- Exact contents of the OSAS clearance form (currently a placeholder item)
- Confirm the contact details in `config/site.js`
- Confirm the document list and purposes in `backend/apps/clearances/options.py`
- Are subject-teacher signatures tracked per subject or as one item? (currently one item)

## Known decisions / notes

- CSV only for bulk import (XLSX would need a new package). In Excel use Save As → CSV UTF-8.
- The refresh cookie was renamed to `cleartrack_refresh`, so anyone already logged in must log in again.
- Registrars also get bell notifications when a student submits, resubmits or cancels.
Your usage limit was reached, so I stopped here. The student pages are built and connected, and the app builds with no errors. I haven't opened these new pages in a browser yet, so that's the first thing to check. Nothing was committed, as you asked.

Done this session (student side):
- Home: greeting banner, your current request with a live progress tracker, a "What do I do next?" card, and counts for open, ready to claim and finished.
- My Requests: Open/History switch, search, status filter chips; cards on a phone, a table on desktop, and pages of results.
- Request detail:
  - checklist showing what the Registrar has verified, progress steps and history timeline;
  - the Registrar's reason when a request is returned or rejected;
  - claim info when it's ready;
  - Print slip, Cancel (asks you to confirm first) and Resubmit.
- New Request: a 4-step form (type, details, checklist preview, review and submit).
  - It covers both Document Request and Application for Graduation (subjects list included).
  - The Submit button shows "Submitting…" and can't be pressed twice.
- Claims, Help & FAQ (with the registrar's office contacts), Profile, and Settings (change password with a strength meter).
- Profile and Settings also work for the registrar.

To test (both servers should still be running): open http://localhost:5173 and log in as 023A-99999 with ClearTrack#Dev2026. Try the bottom bar, the gold "+" button, and open a request. If you see a white page, press F12, open the Console tab and send me the red error.

Left for next time (also written in docs/PROJECT_PROGRESS.md):
1. Check the student pages in the browser and fix anything wrong.
2. Launch screen, Welcome screen and the new Login design.
3. Registrar pages: dashboard, request queue and review, history, students, import, activity log, checklists.
4. Activate account, Forgot password and Set password pages.
5. Make it installable as a phone app (PWA), then test everything from start to finish.

To continue, say: "Read docs/PROJECT_PROGRESS.md and continue."
