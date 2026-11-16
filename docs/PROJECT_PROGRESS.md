# ClearTrack: Project Progress and Plan

_Last updated: 2026-11-16 (paused at the user's request, partway through Phase 5)._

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
| 2 | Launch screen, Welcome screen, Login restyle (+ placeholder images) | ⏳ Not started |
| 6 | Registrar pages | ⏳ Not started |
| 7c | Roster / import / activation **pages** | ⏳ Not started |
| 8 | PWA basics (manifest, icons, offline page) | ⏳ Not started |
| 9 | End-to-end test of both demo journeys, bug fixes, final report | ⏳ Not started |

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

**Not yet done:** the router still points to the old pages, so **`npm run build` will not include the new shell yet.** The old landing page is still in place.

## Next step

1. Student pages: `pages/student/` Home, MyRequests, RequestDetail (tracker, checklist, history, cancel/resubmit, print slip), NewRequest (step wizard), Claims; shared Profile, Help, Settings.
2. Router: `routes/AppRouter.jsx` with lazy routes, ProtectedRoute (role check), PublicOnlyRoute.
3. Run `npm run build` + `npm run lint` and fix errors.
4. Phase 2 (Launch / Welcome / Login), then Phase 6, 7c, 8, 9 as listed above.
5. Delete the old landing components (`components/landing/`, `pages/public/Landing.jsx`, `hooks/useActiveSection.js`, `SignedInPlaceholder.jsx`).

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
