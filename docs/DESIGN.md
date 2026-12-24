# Design — Lightspace

**Wireframes:** kept locally in **`private/design/`** (git-ignored, because they show real course data). See `private/design/README.md` there. Public screenshots, made from test fixtures, are in `docs/screenshots/`.
- `private/design/screens/v0.3/` and `private/design/wireframes/v3/` are the v0.3 designs (now built).
- `private/design/wireframes/v1-*` is the original exploration. Where it conflicts with the built app, the built app (v0.2, `private/design/screens/v0.2-built/`) wins.

## Principles
1. **Fast first.** Show the saved copy instantly and refresh in the background. Never block the screen on a network call that has already succeeded once.
2. **Honest.** Show only what Brightspace says. Label anything Lightspace works out for itself, such as "Found in announcements" or "Week 7" detected from titles, and link to where it came from.
3. **One place for "what's next".** Home answers: what's this week, what's due, what's new.
4. **Out to Brightspace for actions.** Anything that submits or changes data opens Brightspace, marked `↗`.

## Tokens (`:root` in `src/ui.js`)
| Token | Value | Use |
|---|---|---|
| `--bg` | #F6F5F1 | page background |
| `--side` | #FBFAF7 | sidebar, course header |
| `--card` | #FFFFFF | cards and panels |
| `--line` / `--line2` | #E2E0D8 / #EEECE6 | card borders / row dividers |
| `--ctl` | #8E8A80 | control borders (3:1 on white) |
| `--ink` / `--mute` | #16181D / #5B616E | text / secondary text (≥ 5.2:1 on every background) |
| `--acc` / `--acc-ink` / `--acc-soft` | #0F766E / #0B5F58 / #E7F1EF | primary, links, selected rows |
| `--warn` / `--warn-soft` | #92400E / #FDEFD9 | due soon, "This week" |
| `--bad` | #9F1239 | past due, destructive |
| `--ok` / `--ok-soft` | #166534 / #DDF3E4 | submitted, done |

- **Dark mode** (`:root[data-lightspace-dark]`, at the end of the CSS) redefines the same tokens. Use tokens and new components work in both. Hard-coded light colours need a dark rule.
- **Course colours:** an 8-colour palette (`Core.courseColor`), assigned in order within a semester. Dark mode brightens the dots with a filter.
- **Type:** Inter if installed, then Segoe UI Variable (Windows 11) or Segoe UI, then the system font, at 14/1.45. Most students see Segoe UI, which has no medium weight, so don't rely on 500 alone to separate two things. Times, dates and counts use tabular figures. Headings use Space Grotesk if installed, otherwise Inter. Never load web fonts.
- **Radii:** 12 for cards and panels, 9–10 for buttons and inputs, 7–8 for rows, 999 for pills.

## Components (all in `src/ui.js` CSS)
- **Buttons:** `.btn` (outline), `.btn.pri` (teal), `.btn.ghost` (link-like), `.btn.sm`, `.btn.done` (green, toggled).
- **Pills:** `.pill` (grey), `.pill.warn` (amber), `.pill.ok` (teal), for counts and states. `.chip.ok` / `.chip.warn` for Submitted / Not submitted.
- **Lists:**
  - `.crs`: sidebar course row with colour dot, name, code and badge.
  - `.tr`: tree row with chevron, extension badge, title and pill.
  - `.file`: file row.
  - `.ann`: announcement row with unread dot.
  - `.due` (Home) and `.due-row` (course Due).
- **Extension badges:** `Kit.extBadge(ext)` gives file-type labels, coloured by the `.ext--*` classes (PDF red, spreadsheets green, docs blue, slides orange, web and code indigo).
- **Icons:** `Kit.icon(name, size)`: 24-unit grid, 2-unit round strokes, `currentColor`. `Kit.outGlyph` marks anything that leaves Lightspace.
- **Motion:** 120–150 ms, for menus, dialogs, disclosure arrows and hover. Reduced motion turns it off, and changing theme skips it.
- **Panels:** `.panel` with `.ph` (header row), `.lbl` (small caps label), `.empty` and `.note` for empty and footnote copy.
- **Calendar chips:** one-day items show a course-coloured edge, the title (two lines) and the time. A day shows three at most, then “+2 more”; the day panel lists everything. Items over several days are bars.
- **Filter chips:** `.chip-b` / `.chip-b.on` (black when on).

## Layout
- **Shell:** a sticky 272px sidebar plus `main`. Home is a single 1160px column. The course view is full height, with the header and tabs on top, a 380px tree on the left and the preview filling the rest.
- **Course URLs:** `#/course/{ou}/{content|news|due|grades}/{m:id|f:id|newsId}`. Every view has a link, so Back works and items can be bookmarked.

## States
- **Loading:** `Kit.skelRows(count, rowHeight)` with the real row height, so nothing moves when the content arrives. Only while a request is running. First-visit progress is a toast (`.sync-toast`), so it doesn't push the page down.
- **Render error:** "This page didn't load", with a way to reload, go to Brightspace or report it (`showFailure` in `ui.js`).
- **Failed:** say what is missing and what to do: "Deadlines aren't loaded. Use Refresh to try again." Never show an empty state ("Nothing due") for data that didn't load.
- **Partly failed:** show the saved items with `Kit.INCOMPLETE`.
- **Signed out:** a banner on Home, and an alert above Refresh in the sidebar on every view.

## Copy
- Short and specific, in sentence case: "Not submitted", "Opens in Brightspace ↗", "Nothing due in the next 14 days."
- Explain limits once, in a footnote: "Quizzes your lecturer hasn't given dates in Brightspace can't appear here."
- Times are Singapore time, 24-hour ("23:59"). Dates read "Wed 16 Dec", or "30 Nov – 4 Dec" for ranges.

## Accessibility
- Real buttons and links. Tree rows use `role="treeitem"` and `aria-level`, with arrow keys handled in `CourseView.onKey`.
- Visible focus (`:focus-visible` teal ring). Targets are at least 40px in dense lists and 44px elsewhere.
- Unread dots have `role="img"` and an `aria-label`. Status never relies on colour alone: pills carry words.
