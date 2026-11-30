# Handoff — Satchel v0.4

**Status (v0.2.9, 30 Nov 2026):** v0.3 is done and reviewed. Built, tested and working:
- Home dashboard, semester switcher and sidebar.
- Course view: Content (tree, preview, ZIP or folder download), Announcements, Due, Grades.
- Calendar (month and agenda views, dates found in announcements, .ics export).
- Search (Ctrl K), All courses, Settings.

Continue from `src/` in this folder. It was rebuilt from the 0.2.8 bundle and then fixed (see `docs/PROJECT_MEMORY.md`). If you have unit tests from v0.3 that aren't in `test/`, add them back first.

> **Before you continue (Sol/Astra):** this folder is now **v0.3.0** and public-ready. If your T8–T11 work is in a separate copy based on 0.2.9, apply these to your copy (or move your changes onto this folder):
> - The app is still called **Satchel** (a rename was tried and reverted). Route stays `?satchel`.
> - `build.js`: new header (update URLs), output `dist/satchel.user.js` + `.meta.js`, version in `build.js` **and** `package.json`.
> - Tests and fixtures use made-up data: course ids 2001xx (200120 = Data Analysis, 200111 = Calculus, 200112 = Circuits), codes `AB1C5x`, user "Alex". Never put real ids, codes, names or announcement text in public files.
> - Screenshots go to `private/design/screens/v0.4-built/` (README images in `docs/screenshots/` are regenerated at release time).

**To build (v0.4):** the five tasks below. There are no wireframes for these. Use the existing components and tokens in `src/ui.js` and `docs/DESIGN.md` (panels, `.due` rows, pills, `.lbl` labels, `.note` footnotes) so they look like the screens in `private/design/screens/`.
Behaviour and data rules come from `CLAUDE.md` and `docs/API.md`. Rules that matter most here:
- Read-only, GET only.
- No polling.
- Label anything Satchel works out for itself.
- Never claim a status the API can't see.

Suggested order: **T7 → T8 → T9 → T10 → T11**. Each task ships on its own: tests pass, build, bump the patch version, add a line to `docs/PROJECT_MEMORY.md`.

---

## T7 — Announcement attachments in Satchel
Today the reader only lists attachment names and says to open Brightspace. Show and download them in Satchel instead.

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
  - Reading feedback in Satchel does not mark it read in Brightspace, because Satchel is read-only. Say so once in a `.note`: "Brightspace still counts feedback as unread until you open it there."
  - Track Satchel's own "seen" in `Prefs.seenFeedback`, so the "New" pill goes away. Don't touch the Brightspace count.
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
