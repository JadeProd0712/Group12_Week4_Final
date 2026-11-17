# ClearTrack — Unified UX Behavior Standards

These rules are **mandatory for every page in every role** (Student and Registrar). A page is not "done" until it passes the checklist at the bottom.

The goal: ClearPath must not look modern only — every interaction must feel intentional,
consistent, responsive and predictable. **Behavior lives in shared components, never
re-built per page.** If we change how toasts work, we change one file.

---

## 1. Notifications (toasts)

One global **Toast Manager** (`useToast()` / `toast.success|error|pending|info(...)`).
Pages never render their own toast markup.

| Rule | Behavior |
|---|---|
| Position | **Never at the bottom.** Tablet/desktop: **top-right**, 24px from the right edge, just below the top bar. Phones: **top-center**, 12px side margins, below the top bar and the safe-area inset. 8–12px gap between toasts. |
| Enter / exit | Slides in from the right (phones: down from the top) and fades, 200–250ms. Exit slides out, 150–200ms. |
| Types | `success` (green), `error` (red), `pending` (amber), `info` (ocean blue). Always **icon + title + short message** — never color alone. |
| Animated border | A subtle perimeter that traces around the toast in the type color and doubles as the **auto-dismiss timer**. Calm, not flashy. Off with reduced motion (static colored left border instead). |
| Max visible | **3.** When a 4th arrives, the **oldest dismissible** toast leaves first, then the new one enters. |
| Duplicates | The same message fired again (same `id`/key) does **not** stack: it **updates** the existing toast, restarts its timer and shows a small `×2`, `×3` counter. |
| Pending → result | A `pending` toast ("Submitting…") **turns into** the success/error toast in place — no extra toast. Pending toasts don't auto-dismiss. |
| Timing | success/info 4s · error 7s (or until closed if it has an action) · pause timer on hover/focus. |
| Actions | Optional one action button (e.g. **Undo**, **Retry**, **View**). |
| Close | Every toast has a close (×) button, and swipe-to-dismiss on mobile. |
| Accessibility | `role="status"` (success/info/pending) or `role="alert"` (error). Never steals focus. |
| Errors | Say **what happened and what to do**: "Couldn't save. Check your connection and try again." Never show raw server errors or stack traces. |

## 2. Buttons & double-submit protection

- Primary actions show a **loading state** (spinner + text like "Saving…") and are **disabled while the request runs**. Clicking repeatedly must not send repeated requests or create repeated toasts.
- One gold primary button per screen area. Destructive actions use red styling **and** a confirm step.
- Press feedback: scale 0.98 on press. Min height 48px. Visible focus ring.

## 3. Loading, empty and error states

Every data view has all four states designed:

| State | Rule |
|---|---|
| Loading | **Skeletons** shaped like the real cards/table rows — no full-page spinners. Show skeleton only if loading takes > 200ms (avoid flicker). |
| Empty | Friendly `EmptyState`: icon, one-line explanation, and the next action ("No pending requests. You're all caught up."). |
| Error | Inline error card with a **Retry** button. Keep the rest of the page usable. |
| Success | Real data, with live updates (polling) that don't jump the layout or reset scroll. |

## 4. Forms

- React Hook Form + Zod. Validate on blur, then live after the first error.
- Errors appear **under the field**, in plain language, with an icon; the field gets a red border and `aria-invalid`.
- On submit failure, focus moves to the first invalid field.
- Labels are always visible (no placeholder-only fields). Mark optional fields, not required ones.
- Passwords: show/hide toggle; strength checklist when creating a password.
- Never lose typed data on an error. Warn before leaving a page with unsaved changes.
- Security messages stay generic: "Incorrect ID/email or password." — never reveal whether an account exists.

## 5. Overlays: drawers, modals, confirmations

- **Slide-over drawer** (right side, mobile: bottom sheet) for details and create/edit forms, so users keep their place in the table and filters.
- **Modal** only for short confirmations. Confirm dialogs name the action: "Reject clearance for Juan Dela Cruz?" with the reason field when needed.
- All overlays: Escape closes, click-outside closes (except unsaved forms), focus is trapped inside and returns to the trigger on close, page behind doesn't scroll.
- Only one overlay at a time.

## 6. Undo over "Are you sure?"

When an action is safely reversible (dismiss, archive, mark as read), do it immediately and offer **Undo** in the toast. Reserve confirm dialogs for irreversible or high-impact actions (reject, delete, final verification, admin override).

## 7. Navigation

- Desktop: collapsible navy sidebar (icon-only mode), grouped menu, gold active item, profile + logout at the bottom.
- Mobile: bottom dock (max 5 items, "More" opens a sheet). Tap targets ≥ 48px.
- Topbar: page title + breadcrumb, Ctrl+K command palette (admin/registrar/staff, results limited by role), notification bell, avatar menu.
- The current page is always obvious. Browser back button always works. Filters, tabs and search live in the URL so refresh/back keeps them.

## 8. Tables (admin, registrar, staff)

- Search, filters as chips/dropdowns, sortable columns, sticky header, pagination.
- On mobile, rows become **cards** — never horizontal page scroll.
- Row click opens the detail drawer. Row actions in a "⋯" menu. Bulk actions appear only when rows are selected.
- Status always uses `StatusBadge` (icon + text).

## 9. Motion

- `motion` library, 150–250ms for UI feedback (ring fill / count-up may be longer).
- Animate only `transform` and `opacity`. No layout jumps.
- App is wrapped in `<MotionConfig reducedMotion="user">`; with reduced motion, content is fully visible immediately.

## 10. Accessibility & responsiveness

- Semantic landmarks, one `h1` per page, logical heading order.
- Contrast ≥ 4.5:1. Body ≥ 16px on mobile. Full keyboard support.
- Works from 360px wide up with no horizontal scroll. Test at 360, 768 and 1280px.

## 11. Copy & tone

- Plain, calm, official English. Short sentences. Name things the way students do ("Library", "Registrar").
- Tell users what happens next ("We'll notify you when the Registrar reviews it.").
- Dates relative when recent ("2 min ago"), absolute when older ("Nov 13, 2026").

---

## Shared components (build once, reuse everywhere)

| Component | Purpose |
|---|---|
| Toast Manager | All feedback (rules in §1) |
| Button system (`lib/styles.js` + loading state) | Consistent actions, double-submit protection |
| Form fields | Label, input, error, helper text |
| Drawer / Modal / ConfirmDialog | All overlays (§5) |
| Skeletons + EmptyState + ErrorState | All data states (§3) |
| DataTable | Admin/registrar/staff lists (§8) |
| StatusBadge, ProgressRing | Status everywhere |
| DashboardLayout (Sidebar, Topbar, BottomDock) | Navigation (§7) |
| CommandPalette | Ctrl+K, filtered by role |

## Definition of done — checklist for every new page

- [ ] Uses the shared layout, components and design tokens (no one-off styles or hex colors)
- [ ] Loading (skeleton), empty, error and success states all designed
- [ ] Every action gives feedback through the Toast Manager; repeated clicks can't duplicate requests or toasts
- [ ] Forms validate with clear messages under fields; typed data is never lost
- [ ] Overlays close with Escape, trap focus and return focus
- [ ] Works at 360 / 768 / 1280px with no horizontal scroll; tap targets ≥ 48px
- [ ] Keyboard-only usable, contrast ≥ 4.5:1, status never color-only
- [ ] Respects reduced motion
- [ ] Permissions enforced by Django, not only hidden in React
