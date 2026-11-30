# Handoff — Lightspace v0.4

**Status (v0.2.9, 30 Nov 2026):** v0.3 is done and reviewed. Built, tested and working:
- Home dashboard, semester switcher and sidebar.
- Course view: Content (tree, preview, ZIP or folder download), Announcements, Due, Grades.
- Calendar (month and agenda views, dates found in announcements, .ics export).
- Search (Ctrl K), All courses, Settings.

Continue from `src/` in this folder. It was rebuilt from the 0.2.8 bundle and then fixed (see `docs/PROJECT_MEMORY.md`). If you have unit tests from v0.3 that aren't in `test/`, add them back first.

> **Before you continue (Sol/Astra):** this folder is now **v0.3.0** and public-ready. If your T8–T11 work is in a separate copy based on 0.2.9, apply these to your copy (or move your changes onto this folder):
> - The app is still called **Lightspace** (a rename was tried and reverted). Route stays `?lightspace`.
> - `build.js`: new header (update URLs), output `dist/lightspace.user.js` + `.meta.js`, version in `build.js` **and** `package.json`.
> - Tests and fixtures use made-up data: course ids 2001xx (200120 = Data Analysis, 200111 = Calculus, 200112 = Circuits), codes `AB1C5x`, user "Alex". Never put real ids, codes, names or announcement text in public files.
> - Screenshots go to `private/design/screens/v0.4-built/` (README images in `docs/screenshots/` are regenerated at release time).

**To build (v0.4):** the five tasks below. There are no wireframes for these. Use the existing components and tokens in `src/ui.js` and `docs/DESIGN.md` (panels, `.due` rows, pills, `.lbl` labels, `.note` footnotes) so they look like the screens in `private/design/screens/`.
Behaviour and data rules come from `CLAUDE.md` and `docs/API.md`. Rules that matter most here:
- Read-only, GET only.
- No polling.
- Label anything Lightspace works out for itself.
- Never claim a status the API can't see.

Suggested order: **T7 → T8 → T9 → T10 → T11 → T12** (T12 is the polish pass; do it last, because it touches the same files). Each task ships on its own: tests pass, build, bump the patch version, add a line to `docs/PROJECT_MEMORY.md`.

---

## T7 — Announcement attachments in Lightspace
Today the reader only lists attachment names and says to open Brightspace. Show and download them in Lightspace instead.

- **Step 1: verify the URL first (before writing any UI).**
  - Candidate (documented Valence route): `GET /d2l/api/le/{ver}/{ou}/news/{newsId}/attachments/{fileId}`.
  - Check it once on the real account, using an announcement that has an attachment.
  - Record in `docs/API.md` and `docs/PROJECT_MEMORY.md`: status code, `Content-Type`, `Content-Disposition`.
  - If it isn't 200, stop. Keep the current note and record the finding.
- **Data:** `news` items already carry `files: [{id, name, size}]`. Add `Kit.attachmentUrl(ou, newsId, fileId)`.
- **UI (Announcements reader, below the body):**
  - Add an "Attachments" panel. Each file is a `.file` row with `Kit.extBadge`, name and size (e.g. "1.2 MB"), plus a Download button.
  - Selecting a row previews it in the reader, using the same rules as the Content tab (`Kit.previewKind`).
  - If the server sends `Content-Disposition: attachment`, fetch the file as a blob and preview it through an object URL, so the PDF shows instead of downloading. Revoke the URL when the selection changes.
  - When there are 2 or more files, add "Download all (ZIP)" using `Kit.makeZip`.
- **Search:** index attachment names under Announcements, so searching "lab sheet" finds them. Opening a result goes to the announcement.
- **Accept:**
  - URL check recorded.
  - Smoke test covers preview, single download and ZIP, using made-up fixture bytes.
  - A 403 or 404 on one file shows "Couldn't load this file. Open in Brightspace ↗" for that file only.

## T8 — Single dates in announcements
`Core.findDatesInAnnouncements` handles date ranges and "Week N", but not single dates. Many deadlines are announced like "submit by 23:59 on 16 Dec 2026".

- **Detect** in the title and in each sentence of the body (same sentence split as now):
  - `16 Dec 2026`, `16 December 2026`, `16 Dec`, `16th December` (day first; NYP style).
  - Optional time in the same sentence: `23:59`, `2359`, `11.59pm`, `11:59 pm`. Store it as SGT `HH:MM`.
  - The sentence must contain an assessment keyword. Extend the current list with `due`, `deadline`, `submit`, `submission`, `report`, `assignment`, `lab`, `presentation`.
  - **Year:** if missing, pick the year that puts the date closest to the announcement date, and never more than 30 days before it.
- **Don't detect:**
  - Weekday-only phrases ("this Friday").
  - Dates in the past relative to the announcement.
  - Dates inside URLs.
- **Output:** up to 3 suggestions per announcement, one per distinct date, shaped like `{ou, title, start, end, time?, sourceNewsId}` with `start === end`.
  - Order of preference when several match the same sentence: range, then single date, then week.
  - `calendarId` already includes `start`, so two dates from one announcement stay separate.
- **Duplicates:** don't suggest a date when a Brightspace deadline in the same course falls on the same day with a similar title (reuse `normTitle` word overlap ≥ 50%). Brightspace wins.
- **UI:** the Calendar "Found in announcements" panel shows the time if found ("16 Dec · 23:59"). Chips for added single dates show the time like deadlines do, but keep the dashed outline.
- **.ics:** a single date with a time is a timed event (`DTSTART` at that SGT time, no end). Without a time it's an all-day `VALUE=DATE` event.
- **Accept:** unit tests with these made-up phrasings plus the five anonymised real ones already in `test/core.test.js` (which must not change; originals in `private/REAL_ACCOUNT.md` if you have it):
  - "Lab report submission due 16 Dec 2026, 23:59." → 16 Dec, 23:59
  - "Please submit by 11.59pm on 4th December." (announced 20 Nov 2026) → 4 Dec 2026, 23:59
  - "Presentation on 7 Jan" (announced 15 Dec 2026) → 7 Jan 2027
  - "Slides for 16 Dec are uploaded" → nothing (no keyword)
  - "Quiz this Friday" → nothing
  - A date matching an existing Brightspace deadline → nothing

## T9 — Next assessment on Home
Most tests only exist in announcements, so Home should say plainly what's coming next.

- **Sources:**
  - Brightspace deadlines (`vm.deadlines`) of kind `quiz` or `assignment`, plus `item` rows.
  - Calendar items you added from announcements (`Prefs.calendarAdds`).
  - Suggestions you haven't added are **not** shown. Link to them instead (below).
- **Exclude:**
  - Assignments that are submitted.
  - Items you marked "Done".
  - Hidden courses.
  - Anything that ended before today (SGT).
- **UI:** a strip at the top of Home, above the week cards, showing up to 3 items:
  - Each item: course dot and code, title, and when.
  - **When:**
    - "Today · 08:00–10:00" or "Today · due 23:59" for today.
    - "Now · ends Fri 4 Dec" for a range that covers today.
    - Otherwise "in N days · Thu 3 Dec".
    - No hour countdown unless it's under 24 hours ("in 5 h").
  - A small source label on each item: "Brightspace" or "From announcement". The latter links to the announcement.
  - The first item is emphasised with a warn-tinted panel; the other two are plain.
  - **Empty state:** "Nothing dated yet." Add "N dates found in announcements · Review on Calendar →" when there are suggestions you haven't added.
- **Logic:** put the selection in a pure function `Core.nextAssessments(items, today, {limit:3})` in `core.js`.
- **Accept:**
  - Unit tests for ordering, exclusion, "Now" for ranges and the under-24-hours rule (fixed "now").
  - Smoke test for the empty state and for one added announcement date.

## T10 — Feedback on Home
Brightspace already tells us how much assignment feedback is unread (`updates.feedback`, from `UnreadAssignmentFeedback`) and which submissions have feedback (`hasFeedback` from `mysubmissions`).

- **Data:**
  - Add the fields `score` and `feedbackHtml` / `feedbackText` to `Core.normalizeFolder`, from `mysubmissions[0].Feedback` (`Score`, `Feedback.Html/Text`).
  - Keep `hasFeedback` as it is.
  - These come from requests the deadline sync already makes. Add no new calls.
- **UI (Home, right column, above "New since you last checked"):**
  - Show a "Feedback" panel only if any course has unread feedback or any assignment has feedback.
  - Rows: assignment title, course dot and name, score if Brightspace sent one, and a "Read" toggle.
  - The Read toggle expands the feedback inline through `Kit.sanitizeInto`, the same way as on the Grades tab.
  - Each row also has "Open in Brightspace ↗", using the existing assignment deep link.
  - If `updates.feedback` for a course is higher than the feedback items we can see, add one row: "N more in Brightspace ↗" (course home link).
- **Honesty:**
  - Reading feedback in Lightspace does not mark it read in Brightspace, because Lightspace is read-only. Say so once in a `.note`: "Brightspace still counts feedback as unread until you open it there."
  - Track Lightspace's own "seen" in `Prefs.seenFeedback`, so the "New" pill goes away. Don't touch the Brightspace count.
- **Accept:**
  - Smoke test with one folder that has HTML feedback (with a `<script>` that must be removed) and one course with an unread count but no visible item.
  - Feedback text never appears in logs.

## T11 — "Since you were last here" summary
One glance at Home on open: what changed since your last visit. This replaces notifications without any background polling.

- **Baseline:**
  - `Prefs.lastVisit = {at, deadlineIds: [...], gradeIds: {ou: [...]}}`.
  - On mount, read the old baseline. Save a new one with the current time only when you dismiss the summary, or when you leave Home after it has been on screen for at least 5 s. That way, a quick reload doesn't wipe it.
- **Counts (current semester, visible courses only):**
  - **Announcements** with `at > lastVisit.at`.
  - **Files:** reuse `vm.newFiles`, which already uses the per-file seen index.
  - **New deadlines:** Brightspace deadline ids not in `deadlineIds`. This catches lecturers adding dates later.
  - **Grades** released since then: compare cached `grades:{ou}` rows with `gradeIds`. Use cached data only, with no extra grade calls from Home. Courses whose grades aren't cached are skipped and not counted.
  - **Feedback:** the T10 count.
- **UI:**
  - A single strip under the greeting: "Since Fri 27 Nov, 21:14: 3 announcements · 5 files · 1 new deadline · 1 grade".
  - Each part is a link: announcements and files scroll to their Home panels, deadlines go to the Calendar, grades go to that course's Grades tab (or a short list if several courses).
  - Add a "Dismiss" button.
  - Hide the strip on the first ever visit (no baseline) and when every count is zero.
- **Refresh:**
  - The strip shows saved-data counts right away and updates in place when the background refresh finishes.
  - While a sync is running, show "Checking for more…" in the strip instead of a separate loader.
- **Logic:** counting goes in a pure function `Core.sinceLastVisit(baseline, snapshot)`.
- **Accept:**
  - Unit tests for each count.
  - Smoke test: first visit (no strip), then a second visit with changed fixtures (strip with the right counts), then Dismiss (strip gone, baseline saved).

## T12 — Polish pass (after T11)
From the 30 Nov review of v0.3.0. Two graders took part, one for visuals and copy and one for accessibility and interaction; their scores are 6.5/10 for visuals, 6.5/10 for accessibility and 4.5/10 for robustness. Most issues come from two root causes: whole regions being re-rendered with `innerHTML`, and each page having its own header and width. Fix those first, and many of the smaller items below go away.

Work in this order and ship as patch versions. Keep using the existing tokens; no new colours or fonts.

### A. Focus and re-rendering (highest priority)
1. **Keep focus across re-renders.**
   - Today `render()` rewrites the sidebar and `main`, and focus drops to `<body>` after almost every action: the semester button, Refresh, Home news toggle, sidebar links, tree Enter, filter chips (`c-chip` uses `outerHTML`), "Mark done", and search result navigation. After a tree Enter, the arrow keys stop working.
   - Add one helper in `ui.js`: before `render()`, remember the focused element's `data-a` plus `data-id`/`data-k` (or its `id`). Afterwards, focus the matching element, or the nearest sensible fallback. `CalendarView` already does this; generalise it and delete the per-page copies.
2. **Background refresh must not move focus.**
   - The `satchel:update` listener calls `later()`, and during a sync the progress callback re-renders about every 80 ms. That makes the sidebar and Home unusable from the keyboard while syncing.
   - Use the helper from 1, and during a sync update only the progress text (footer and first-sync bar) in place, not the whole page.
3. **Download progress** (`course.js` `download()`): update only the `.dlbar` in place, not the whole preview. Keep focus on the button.
4. **On route change**, move focus to the new page's `h1` (`tabindex="-1"`, no visible ring). Add a "Skip to content" link as the first element.
5. **Close Search on route change** (`hashchange`), e.g. when the mouse Back button is pressed while it's open.
- **Accept:**
  - Extend `test/ui.smoke.js`: after each of the actions in 1, `document.activeElement` is the same control, or its equivalent after re-render, and not `body`.
  - Dispatching `satchel:update` while a sidebar link has focus keeps focus there.

### B. Announcements to screen readers
1. Add one persistent `<div role="status" aria-live="polite" class="sr-only">` outside the re-rendered regions, with an `.sr-only` utility class. Write short messages to it for:
   - sync start and finish ("Synced 6 courses"), sync errors, and download progress ("12 of 30 files", "Done: 30 saved");
   - "Mark done" and calendar "Add";
   - tree filter results ("3 matches", "Nothing matches");
   - calendar month changes.
2. Give `.bar` `role="progressbar"` with `aria-valuenow`, `aria-valuemin` and `aria-valuemax`. Give loading skeleton regions `aria-busy="true"`.
3. Add `@media (prefers-reduced-motion: reduce) { .skel { animation: none } * { transition: none !important } }`.

### C. Controls and widgets
1. **Target sizes** (CLAUDE.md rule 8):
   - `.btn.sm`, `.chip-b` and `.link` get `min-height: 40px`.
   - Calendar ‹ › get `min-width: 44px`.
   - The sidebar "Open Brightspace ↗" link and the breadcrumb links get padding to at least 40px tall.
2. **Semester picker:**
   - Drop `role=listbox`/`option`. Make it a disclosure: a button with `aria-expanded` and a plain list of buttons.
   - Move focus to the selected item on open. Support ↑/↓.
   - Close on Esc, outside click and focus leaving the menu, and return focus to the button.
3. **Course ⋯ menu:**
   - Tab closes the menu.
   - Semester choices become `menuitemradio` with `aria-checked`.
   - Remove `aria-hidden` from the "Move to semester" label; make it a `role="group"` label.
4. **Tree:**
   - Render "Nothing matches." and "Couldn't read…" outside `role="tree"`.
   - Add `aria-setsize` and `aria-posinset`.
   - Esc in the filter focuses the selected tree item instead of blurring.
   - If `focusIdx` is out of range after a refresh, clamp it, so one row always has `tabindex="0"`.
5. **Calendar grid:**
   - Use a roving tabindex: only the selected day is tabbable, and ←/→/↑/↓ move by day or week, with Home/End for the week.
   - After "Add", focus the suggestion's new "Added" state, or the next "Add" button.
6. **Search:**
   - Group headings become `role="group"` with `aria-labelledby`, not `role="presentation"`.
   - `aria-expanded` is false when there are no results.
   - **Bug:** the LINK badge gets class `link`, which collides with the global `.link` style, so it has no background. Rename the badge classes to `search-badge--{kind}`.
7. **Single-key shortcuts** (WCAG 2.1.4): add a Settings toggle, "Single-key shortcuts (/, G then H, G then C)", on by default. Ctrl K stays on.
8. **Names for repeated controls:**
   - "Open ↗", "Mark done", "Add", "Feedback" and "Read in full →" get an `aria-label` that includes the item ("Open Assignment 1 in Brightspace").
   - Links with `target="_blank"` get visually-hidden "(opens in Brightspace)", and the ↗ glyph gets `aria-hidden`.
   - The breadcrumb becomes `<nav aria-label="Breadcrumb">` with a list.
   - Grades feedback buttons get `aria-controls`.
   - The scrollable grades table gets `tabindex="0"` and `role="region"` with a label.

### D. Layout consistency
1. **One page frame.**
   - Content currently starts at different x positions (Home and Courses 308px, Grades 356px, Due 384px, Settings 446px, Calendar 300px). The h1 and eyebrow also sit at different heights on each screen.
   - Add a shared `.page` wrapper (`max-width: 1160px; margin: 0 auto; padding: 28px 36px`) and one `.page-head` block (eyebrow, h1, actions) used by Home, Calendar, All courses and Settings.
   - Course tabs share one inner width for Due and Grades. Settings may stay narrow inside the frame, but left-aligned to the same edge.
2. **Home week cards:**
   - Lay them out as a 3-column `1fr` grid, so there's no dead space on the right.
   - Put the course label on one line with an ellipsis, so titles align.
   - If any card is "Recently updated", call the section "This week" instead of "Week 7 in your courses". Keep "Week N" in the eyebrow line.
3. **Course header:**
   - Show "Synced …" only when it's older than 15 minutes; the sidebar already says it.
   - Replace "Download files…" with one Download menu button (ZIP or folder) that selects the course root.
   - Use "…" (the ellipsis character), not "...".
   - Drop the course code from the preview eyebrow, since the breadcrumb already shows it.
4. **List panes:** announcement rows get the same 12px inset as the content tree. Align right-hand actions to the card edge.
5. **Missing-item state in the preview:** a centred `.empty` block (title, one line, two buttons), keeping the tree row selected. The button reads "Open in Brightspace ↗".
6. **Due tab:**
   - One card with group dividers instead of a card per group.
   - A fixed-width status column, so "Mark done" and "Not submitted" align.

### E. Calendar
1. **Month chips:** show the course dot and the time only ("08:00", or "Due 23:59"). Put the full title in the cell's `aria-label`, which already exists, and in `title`. Truncate holiday labels with an ellipsis.
2. **Agenda:**
   - Cover the weeks shown in Month view (or the next 30 days), not just the calendar month. Today, on 30 Nov, it says "Nothing scheduled in this month" while this week has a quiz, and the sidebar says "1 this week".
   - When nothing is visible, change the disabled "Download .ics" hint to "Nothing to export in this view".
3. **Side panel:**
   - Add a "Courses" `.lbl` heading. Counts read "1 due".
   - Legend swatches get a `--line` border so they're visible.
   - Merge the two empty cards ("Nothing due or scheduled" and "No dated assessments found") into the day panel.
4. **Below 1280px**, stack the side panel under the grid. Currently it squeezes the grid to about 480px at 1100px.

### F. Settings, Courses and copy
1. **Settings:**
   - Put the name field and Save button on one row, with the hint below.
   - Sync-option hints go under each label, not 500px to the right.
   - Drop "· 0s" from the last-sync line.
   - Rename "Read status, Mark done, calendar additions and preferences" to "Your marks and preferences".
   - Style the `<select>`s like `.btn` (`appearance: none` plus the existing ▾).
2. **All courses:**
   - Past-semester cards show "Ended" in the footer instead of a lone ⋯.
   - ⋯ becomes a 40px `.btn.ghost`; it's labelled already.
   - Align the course search box with the h1.
3. **Sidebar:**
   - Badges get labels: "1 new announcement" on the course badge, "1 due this week" on the Calendar pill.
   - Footer padding matches the nav (10px).
4. **Grades:** move "What this course shows" into a footnote under the table, and keep two summary cards.
5. **Search results:** use `Kit.cleanTitle` on module titles to drop "(23 Nov 2026 to 27 Nov 2026)". Add bottom padding so the last row isn't hidden under the footer. Explain why "This course" is disabled with `title="Open a course to search it"`.
6. **Copy sweep:**
   - "Open in Brightspace ↗" everywhere, including the sidebar footer.
   - Use "Semester 2" or "Sem 2" consistently per surface.
   - Settings shortcut row: drop "with ↑ ↓".
   - Filter placeholder becomes "Filter this course (/)".

### Optional (only if time allows)
- A live line under the Home greeting: "2 due this week · 1 new announcement", using data already loaded.
- Tint weekend columns in Month view with `--side`.
- When Search is empty, show the last 5 items you opened from it (saved in `Prefs`).

### Accept (T12 overall)
- All of A is covered by smoke tests.
- No `document.activeElement === body` after any action exercised in `ui.smoke.js`.
- No targets under 40px. Check with a small script in the harness that lists `button, a, input, select` elements smaller than 40px tall, excluding inline links inside announcement text.
- Re-shoot `docs/screenshots/*` from the harness at 1440 and 1100 wide (close Search between shots). Update the README images.
- Bump the patch version for each part you ship, and add a `PROJECT_MEMORY.md` line per part.

---

## Known gaps after v0.4 (don't start these without asking)
- Discussions (read-only list).
- "Update my folder" across a whole semester (dropped for now).
- Weekday-only dates in announcements ("this Friday").

## Reporting back
Include in your report:
- The files changed.
- Test and smoke results.
- A screenshot of `test/harness.html` for each changed screen, saved to `private/design/screens/v0.4-built/`.
- The T7 URL finding.
- Any differences from this spec and why.
- New entries for `docs/PROJECT_MEMORY.md`.
