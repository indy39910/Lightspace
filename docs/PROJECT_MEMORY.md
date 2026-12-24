# Project memory — Lightspace

A running log of decisions, findings and fixed bugs, so any agent can pick up where the last one stopped. Add dated entries at the bottom of each section. Don't record real grades, submissions or personal details.

## Decisions
- **2026-11-29 Approach:** a Tampermonkey userscript on the Brightspace origin, using the student's session. A separate app would need an OAuth app key that only school admins can register, or copied cookies, which are fragile and risky.
- **2026-11-29 Scope:**
  - Read-only.
  - Quizzes, uploads and discussions link out to Brightspace.
  - Desktop only; phones use the Pulse app.
  - Project name: **Satchel**. The repo is `indy39910/satchel`.
- **2026-11-29 Route:** `/d2l/home?satchel` takes over the page with `window.stop()`, then rebuilds it with DOM calls. Normal pages get an "Open Satchel" launcher, bottom-left.
- **2026-11-30 Semesters:** grouped by the course name prefix `26S2-`, because the course-offering API returns 403. Courses without a prefix go to "Not in a semester". Users can override (`Prefs.semOverrides`).
- **2026-11-30 Week numbers:**
  - Learned from modules whose titles contain both "Week N" and dates (only some courses have these).
  - NYP weeks run back to back, so week N starts at week1 + 7(N−1). Example: if week 1 starts Mon 19 Oct, week 7 starts Mon 30 Nov.
  - The map then labels "Week N" modules in other courses.
  - A course counts as week-based only if it has 3 or more distinct "Week N" modules.
  - Module availability dates count only if the window is 14 days or less.
- **2026-11-30 Deadlines:**
  - Merged from `myItems/due`, calendar `myEvents` and dropbox folders.
  - Deduplicated by entity id, then by course + title + day. Dropbox wins, because it carries submission status.
  - Content-release events are dropped.
  - A quiz's opens/closes events are paired into one window.
  - "Past due date" only lists assignments whose status Brightspace reported as not submitted.
- **2026-11-30 Read state:**
  - Announcement read status (`Prefs.seenNews`) and the new-files baseline (`Prefs.seenFiles`) are kept on the device.
  - On first run, announcements older than 7 days count as seen, and the file index becomes the baseline.
- **2026-11-30 Course view:**
  - PDFs preview in the browser's own viewer via an iframe of the file URL. The preview region only re-renders when the selection changes.
  - ZIP downloads use STORE (no compression).
  - "Save to folder" (File System Access API) appears only where supported.
- **2026-11-30 Design:** see docs/DESIGN.md. Wireframes are kept privately (`private/design/`), not in the public repo. Grades show only released items, as Brightspace displays them, respecting category display flags.

- **2026-11-30 v0.2.8 review (Sol/Astra build of T0–T6):** all screens match the v0.3 wireframes. The source was rebuilt from the uploaded bundle because the agents' src/tests weren't in this folder; agents should continue from this folder's `src/`.
- **2026-11-30 v0.2.9 fixes:** the calendar opens on today's month (it used the month of this week's Thursday, so 30 Nov showed "December"). .ics all-day and multi-day items now use `VALUE=DATE` (they came out as timed 16:00Z events). The final grade shows whenever the final-grade call returns 200 (it required `ReleasedDate`). The Grades tab no longer repeats "Points 8 / 10" under a displayed "8 / 10". The search field's native × is hidden (Esc closes). The preferred-name field shows the Brightspace name as a placeholder.

- **2026-11-30 v0.3.0 public release prep:** briefly renamed to "Better Brightspace", then reverted: Satchel is shorter; the GitHub repo is `indy39910/satchel`. Userscript header gets `@updateURL`/`@downloadURL` pointing at GitHub releases (`satchel.meta.js` / `.user.js`). Real-account data, wireframes and the design canvas moved to git-ignored `private/`; fixtures and tests use made-up IDs, codes (`AB1C5x`) and names. CI runs tests, smoke and build; tagging `vX.Y.Z` publishes a release.

- **2026-11-30 v0.3.0 review (two graders, visuals + accessibility):** visuals 6.5, accessibility 6.5, robustness 4.5. Main causes: whole-region `innerHTML` re-renders lose focus, and pages don't share one frame. Findings are in `docs/HANDOFF.md` T12.

- **2026-11-30 T7** Announcement attachments use blob previews with per-file errors and ZIP downloads; the existing live GET finding remains the source for the response headers.
- **2026-11-30 T8** Extracted single announcement dates keep Singapore time, suppress matching Brightspace deadlines, and export timed or all-day calendar events.
- **2026-11-30 T9** The Home assessment strip uses Brightspace deadlines and manually added Calendar dates, with timing calculated in Singapore time.
- **2026-11-30 T10** Home uses feedback from existing submission and update requests, sanitises the body, and tracks reads locally.
- **2026-11-30 T11** The Home visit summary uses cached grades and a baseline saved on dismissal or after leaving Home following a five-second visit.
- **2026-11-30 T12** The smoke suite uses Playwright and Chromium at 1440 and 1100 px to check focus, controls and target sizes with fictional fixtures.

- **2026-11-30 v0.3.2 polish (from the 0.3.1 re-grade: layout 7.5, consistency 7.5, copy 8, density 7.5, 1100px 7, polish 7.5):** search results are grouped once per kind, keeping rank order inside each group, and file paths drop date suffixes. Agenda on the current month shows today to +30 days ("Next 30 days"), so past items and the month edge no longer hide upcoming work. Home: Next assessment rows show the course name and source, with Open ↗ / Read → on the right; "New since you last checked" moved under Due to balance the columns; week-card labels put the name first. Calendar side panels form two columns below 1280px. Semester menu counts say "N courses" and tick the current one. Announcement rows share the tree's inset. "N new" on course cards names announcements. "Download .ics" is a plain button. Multi-day calendar bars keep their titles on purpose; single-day chips were already dot + time.

- **2026-11-30 v0.4.0 renamed Satchel → Lightspace** (a Brightspace parody). User-facing text, sun logo, `?lightspace` route (`?satchel` still works), launcher "Open Lightspace", `lightspace:*` events (so an old Satchel install on the same page can't cross-talk), DOM ids, .ics names, build output `lightspace.user.js`/`.meta.js`, GitHub repo `indy39910/lightspace`. The IndexedDB database stays `satchel`, so saved data carries over. Releases also attach `satchel.user.js`/`satchel.meta.js` copies so pre-rename installs still find updates.

- **2026-12-01 v0.4.1 logo:** the lamp-L ("Swept stem", designed by Codex from Indy's sketches; files and notes in `docs/brand/`). The sidebar shows the wordmark inline (`src/brand.js`, generated by `npm run brand` from `docs/brand/*-mono.svg`) with the lamp in `--acc` and letters in `--ink`; the launcher shows the mark; `@icon` is the mark in teal as an SVG data URI built in `build.js`; the README header uses the wordmark (light/dark).

- **2026-12-01 v0.4.2:** the logo stays black and white, as Indy chose: the sidebar wordmark is one colour (`--ink`) and `@icon` is the black mark. Don't recolour the lamp teal.
- **2026-12-01 T14:** Releases publish only the Lightspace assets. File-based release notes prepend the generated notes for new releases. Satchel v0.3.2 and Lightspace share the same Brightspace origin and `satchel` IndexedDB store.
- **2026-12-01 T15:** Announcement dates use the Singapore publication day. “Next Friday” means the Friday of the following Monday-start week. Approximate teaching-week ranges retain their Monday–Friday span until that span has passed. Ambiguous short slash pairs need a date cue. Calendar shows the matched wording.
- **2026-12-01 T16:** All feedback badges count unseen local assignment feedback and any additional unread items reported by Brightspace. Home and Due share the existing local seen state. Grade comments have no new marker.
- **2026-12-02 Dark mode:** Settings → Appearance saves the theme per browser. Light is the default, and resetting preferences restores it.
- **2026-12-04 Outlook shortcut:** Home opens Outlook's mail URL with `realm=mymail.nyp.edu.sg` in a new tab, matching the destination of the NYP Student Portal shortcut's Outlook redirect. The generic Microsoft 365 mailbox URL led to NYP's signed-out screen in student testing.
- **2026-12-25 v1.0.0 (polish release, graded separately for UI, accessibility and code):**
  - **Saved data survives outages.** 403 and 404 mean "nothing there"; offline, 429 and 5xx keep the saved copy. Deadline sources fall back one by one, and a record with gaps is stored with `partial: true`, so it's shown as incomplete (also after a reload) and checked again on the next page.
  - **Drawing never waits for the network** (`{ wait: false }` → `pending`). Background updates redraw only markup that changed.
  - **Read baselines are per course** (`pref:seededNews`), set the first time a course's announcements load. Courses read before 1.0 keep their unread marks.
  - **Settings change in one IndexedDB transaction** (`Prefs.update`), and tabs tell each other over a `BroadcastChannel` (setting names only, no data).
  - **Suggested dates** that have passed are hidden. Added dates can be removed.
  - **HTML files preview in an unsandboxed iframe on purpose.** A sandbox without `allow-same-origin` would block the page's own images and styles, which need the session cookie. Brightspace shows the same files on the same origin.
  - **SVG attachments don't preview**, because an SVG opened from a `blob:` address can run scripts.
  - **Controls are 40–52px.** Raising every 40px button to 44px was considered and left out: WCAG AA doesn't need it, and the views are dense on purpose.
  - **NYP printer booking will be its own project** (Indy's decision). It submits bookings, and Lightspace only reads.
  - **Appearance** is Light, Dark or Match my device. The setting keeps its old name, `pref:darkMode` (false, true or 'system'), so earlier choices carry over.
  - **Tested in Firefox and with Segoe-width type** as well as Chrome with Inter. CI runs both browsers.

## Findings (from a real student account, anonymised)
- **API versions:** LE 1.100, LP 1.64.
- **Course codes** look like `26S2-AB1C55 - COURSE NAME`; the prefix gives the semester. Some courses (student life, resource pages) have no prefix.
- **Module titles vary by course:** "Week N: … (dd Mon yyyy to dd Mon yyyy)", plain "Week N", "Week N - Topic", "Topic N …", or mixed. That's why week numbers are learned only from titles with dates, and a course counts as week-based only with 3+ distinct "Week N" modules.
- **Dates are sparse in Brightspace:** most tests and practicals are announced in announcements, not as quiz or assignment dates. Real announcement phrasings are kept privately and covered (anonymised) by the unit tests.
- **Timings:** a full semester sync takes about 5 s. The content tree is the slowest call (0.1–1 s).

- **2026-11-30 T7 attachment URL verified:** `GET /d2l/api/le/1.100/{ou}/news/{newsId}/attachments/{fileId}` returns 200 with the real MIME type and `Content-Disposition: attachment` (PDF and JPEG checked). Preview must use fetch → blob → object URL.

## Bugs fixed (don't reintroduce)
- **2026-11-30 Blank page:** `document.open()` after `window.stop()` is ignored, so the page had no body. Fixed by building DOM nodes (main.js).
- **2026-11-30 Wrong greeting time:** the greeting used the computer's local clock. It now uses Singapore time.
- **2026-11-30 Stray character codes:** `&#160;` and other codes appeared in announcement text. Now decoded (`Core.decodeEntities`).
- **2026-11-30 Repeated titles:** announcement previews repeated the title. Fixed with `Core.dropLeadingTitle`.
- **2026-11-30 Wrong "No Week 7 module" cards:** shown for courses that aren't week-based. Fixed with `Core.isWeekBased`.
- **2026-11-30 Blocked test page:** a fixture containing `</script>` escaped the harness script and its `alert()` blocked headless Chrome. Fixtures are now escaped with `<`.
- **2026-12-25 Deadlines wiped by a failed refresh:** each source's `.catch(() => [])` saved an empty list over good data, and Home said "Nothing due". Grades had the same fault.
- **2026-12-25 "Signed out" never cleared:** the flag was set once and never reset. Any successful request now clears it.
- **2026-12-25 Announcement list jumped to the top:** opening an item rebuilt the whole tab. `paintAll` keeps scroll positions.
- **2026-12-25 One bad date froze Home:** an announcement without a valid date threw while drawing, which left the loading placeholders up for good.
- **2026-12-25 Sync sometimes never started:** if data landed while the app was starting, the first rebuild was overtaken and returned early, so quizzes and feedback counts weren't fetched. `refreshView` now waits for the newest rebuild.
- **2026-12-25 A tab left open overnight** kept showing yesterday as today. `watchClock` moves it on.
- **2026-12-25 Quiz windows read as one day:** a window opening on an earlier day showed "08:00–10:00" on its last day. `Core.dueTime` now says "until 10:00".

## Open questions
- Whether `EventType` codes are the same across all event kinds (seen so far: 2 / 3 / 6).
- `mysubmissions` returns 403 on some folders, probably ones not yet open. Treat that as status unknown.
