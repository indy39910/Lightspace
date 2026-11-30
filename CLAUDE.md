# CLAUDE.md — Lightspace

Lightspace is a faster, cleaner front-end for NYP's Brightspace (D2L). It's a **Tampermonkey userscript** that takes over `https://nyplms.polite.edu.sg/d2l/home?lightspace` and draws its own UI from the **Brightspace (D2L Valence) REST API**, using the student's existing login. Users are desktop only (Chrome, Edge, Firefox). Phones use the native Pulse app.

Read before changing anything:
- `docs/HANDOFF.md`: the current tasks and what "done" means for each.
- `docs/API.md`: which endpoints work for a student account, and what they return.
- `docs/DESIGN.md`: design tokens, components and copy rules. Wireframes: `private/design/` (screenshots + sources; see `private/design/README.md`).
- `docs/PROJECT_MEMORY.md`: decisions, anonymised findings, bugs already fixed. Add to it when you decide something.
- `private/` (git-ignored, may not exist in a clone): wireframes, real-account findings, design canvas link. Read it if present; never copy its contents into public files.

## Commands
```bash
npm install              # dev only: playwright-core for the UI smoke test (uses an installed Chrome/Chromium)
npm test                 # unit tests for src/core.js (node:test)
npm run smoke            # headless Chromium UI flow test (fixtures in test/fixtures.js)
npm run build            # src/* -> dist/lightspace.user.js (bump `version` in build.js first)
npm run harness          # writes test/harness.html: the real UI against fixture data, no network
npm run brand            # regenerates src/brand.js from docs/brand/*.svg (after changing the logo)
```
Before handing work back, run tests and the smoke test, then build. While iterating, run only what you touched.
For visual checks, open `test/harness.html#/course/200120` in a browser, or screenshot it with headless Chrome.

## Architecture
`build.js` concatenates these files, in this order, into one IIFE. There's no bundler and no runtime dependencies.

| File | Role |
|---|---|
| `src/core.js` | Pure logic: semesters, weeks, Singapore-time dates, content tree, deadline merging, text cleanup. **No DOM, no network.** Unit-tested. |
| `src/data.js` | API client: versioned paths, 4 requests at a time, one retry, sign-out detection. Saves data in the browser (IndexedDB), shows the saved copy instantly and refreshes it in the background. `Data.Prefs` holds per-device settings. Resources: `courses`, `toc`, `news`, `updates`, `deadlines`, `me`. |
| `src/kit.js` | UI helpers: `safeHref`, `safeOutHref`, `fileUrl`, `extBadge`, `sanitizeInto` (allowlist HTML), `makeZip`, folder save. |
| `src/course.js` | Course view: Content (tree and preview), Announcements, Due. Updates screen regions in place so the PDF iframe survives re-renders. |
| `src/ui.js` | Shell: CSS tokens, hash router (`#/`, `#/course/{ou}/{tab}/{sel}`), sidebar, Home. |
| `src/main.js` | Entry: on `?lightspace`, runs `window.stop()` and rebuilds the page with DOM calls. Elsewhere, adds the "Open Lightspace" launcher. |

## Hard rules
1. **Read-only.** Only GET requests to Brightspace. Never submit, post, mark complete or change anything. Quizzes, uploads and discussions link out to Brightspace (`↗`).
2. **Untrusted text.** Escape with `Core.esc`. Announcement or feedback HTML goes only through `Kit.sanitizeInto`. Links go through `Kit.safeHref` (same-site) or `Kit.safeOutHref` (http(s) or mailto). File links go through `Kit.fileUrl`.
3. **Page takeover.** Never use `document.open()` or `document.write()` after `window.stop()`. Browsers ignore it and the page goes blank. Build DOM nodes instead.
4. **Time.** The API returns UTC. Display and group by Singapore time using `Core.dayKey`, `Core.timeSGT` and `Core.fmtDay`. 15:59Z is 23:59 SGT on the same day.
5. **Don't invent data.** Show what the API returns. Label anything derived, such as dates found in announcements, and show where it came from. Don't claim a status the API can't see. Quiz attempts are blocked (403), so a quiz can never show as "done".
6. **Grades.** Respect `DisplayPointsToUsers` and `DisplayWeightToUsers` on categories. Show `DisplayedGrade` as given. A 404 on the final grade means it hasn't been released.
7. **Be gentle with Brightspace.** At most 4 requests at a time, cache-first, and no polling loops. Every request goes to the Brightspace origin. No CDNs and no external fonts.
8. **Accessibility.** Use real `<button>` and `<a>` elements. Targets are at least 40px in dense lists and 44px elsewhere. Focus must be visible. Contrast must be at least 4.5:1, and `#5B616E` on the backgrounds passes.
9. **Fixtures in HTML.** When embedding JSON into a `<script>`, escape `<` as `<`. A literal `</script>` in a fixture once broke the harness.
10. **Privacy.** Never log, store outside IndexedDB, or commit real grades, submissions, names, course IDs or announcement text. Fixtures use made-up values. This repo is public.
11. **Storage names are fixed.** Don't rename the `satchel` IndexedDB database or the `pref:` / cache keys: that would wipe users' saved data.

## Conventions
- Plain modern JS (ES2020+), 2-space indent, single quotes, small functions. Each `src` file exposes one object: `Core`, `Data`, `Kit`, `CourseView`, `UI`.
- Put new pure logic in `core.js` with a test in `test/core.test.js`. Put new UI flows in `test/ui.smoke.js`, and any API shapes they need in `test/fixtures.js`.
- CSS lives in the `CSS` string in `ui.js`. Use the tokens in `:root` rather than new colours.
- Copy is plain, short and specific. Write "Not submitted", not "Oops!". Say what happens ("Opens in Brightspace ↗").
- When you ship, bump `version` in `build.js`, rebuild `dist/`, and add a dated line to `docs/PROJECT_MEMORY.md`.
