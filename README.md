<h1><picture><source media="(prefers-color-scheme: dark)" srcset="docs/brand/lightspace-wordmark-dark.svg"><img src="docs/brand/lightspace-wordmark.svg" alt="Lightspace" height="56"></picture></h1>

*A lighter Brightspace.*

[![CI](https://github.com/indy39910/lightspace/actions/workflows/ci.yml/badge.svg)](https://github.com/indy39910/lightspace/actions/workflows/ci.yml)

Lightspace is a faster, cleaner front-end for **NYP Brightspace**. It's a Tampermonkey userscript that draws its own interface from Brightspace's API, using your normal login.

> **Unofficial.** Not affiliated with, or endorsed by, Nanyang Polytechnic or D2L. Brightspace is a trademark of D2L Corporation.
> **Read-only.** Lightspace only reads your data (HTTP GET). It never submits, posts or changes anything. Quizzes, uploads and discussions open in Brightspace.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/home-dark.png"><img src="docs/screenshots/home.png" alt="Lightspace Home: next assessments, this week in each course, deadlines and announcements"></picture>

## Features
- **Home:** this week's module in each course, everything due in the next 14 days, announcements across courses, new assignment feedback, files added since you last looked, and a shortcut to your NYP Outlook.
- **Semesters:** courses grouped by semester code, with a switcher. You can move, pin or hide courses.
- **Course view:**
  - A content tree with keyboard navigation and inline preview (PDF, images, video, text, CSV).
  - Download a module or a whole course as a ZIP, or save it to a folder.
  - Announcements, deadlines, and released grades with feedback.
- **Calendar:**
  - Month and agenda views of deadlines and quiz windows, plus Singapore public holidays.
  - Test dates detected in announcements. You choose which to add, you can remove them again, and they're always labelled as found in an announcement.
  - Export to `.ics`.
- **Search (Ctrl K):** deadlines, announcements, quizzes, modules and files, across one course, a semester or everything. It searches saved data only.
- **Light and dark:** choose either, or match your device, in **Settings → Appearance**.
- **Fast:** data is saved in your browser, so it opens instantly and refreshes in the background (at most 4 requests at a time, no polling). If Brightspace is down, you keep the saved copy, and Lightspace tells you when it may be out of date.

| Course content | Announcements and attachments | Calendar |
|---|---|---|
| ![Course content](docs/screenshots/course.png) | ![Announcements and attachments](docs/screenshots/news.png) | ![Calendar](docs/screenshots/calendar.png) |

| Grades and feedback | Search (Ctrl K) |
|---|---|
| ![Grades and feedback](docs/screenshots/grades.png) | ![Search](docs/screenshots/search.png) |

Screenshots use made-up test data.

## Install
1. Install [Tampermonkey](https://www.tampermonkey.net/) in Chrome, Edge or Firefox.
2. **Chrome and Edge only:** open `chrome://extensions` (or `edge://extensions`), open Tampermonkey's **Details**, and turn on **Allow user scripts**. On older versions, turn on **Developer mode** instead. Without this, Lightspace silently does nothing.<img width="1898" height="543" alt="image" src="https://github.com/user-attachments/assets/15df418b-bd9c-4ca7-9ae0-2aca0f0e396a" />
3. Open **[lightspace.user.js from the latest release](https://github.com/indy39910/lightspace/releases/latest/download/lightspace.user.js)**. Tampermonkey offers to install it.<img width="1512" height="80" alt="image" src="https://github.com/user-attachments/assets/540bc7ac-6934-48d5-a7be-28ddd7c6464b" />

4. Sign in to Brightspace as usual, then open `https://nyplms.polite.edu.sg/d2l/home?lightspace`, or click **Open Lightspace** at the bottom left of any Brightspace page.

The first visit reads each course in the current semester once (about 5 seconds). Courses appear as they load. Tampermonkey checks this repo's releases for updates.

**Coming from Satchel?** If Tampermonkey still lists Satchel, install Lightspace using step 3, then delete Satchel in Tampermonkey's dashboard.
Your saved data carries over in the same browser profile on the same Brightspace site.

### Troubleshooting
- **Nothing happens (no "Open Lightspace" button):** turn on **Allow user scripts** (step 2), then reload the page.
- **The install link downloads a file:** in the Tampermonkey dashboard, use **Utilities → Import from URL** and paste the link from step 3.
- **"Signed out of Brightspace":** use **Sign in**, then go back to Lightspace and select **Refresh**.
- **Blank page or endless loading:**
  - Make sure you're signed in to Brightspace in that browser.
  - On Edge, **Tracking prevention: Strict** can block saved data. Add an exception for `nyplms.polite.edu.sg`, or use Balanced.
- **School-managed laptop:** check `edge://management` or `chrome://management`. Your school may block extensions or user scripts.

## Privacy
- Lightspace only sends requests to Brightspace (`nyplms.polite.edu.sg`), with your existing session. No analytics, no external fonts or CDNs. The one exception is outside its control: if a lecturer puts an image from another website in an announcement or feedback, your browser loads it from there, as it does in Brightspace.
- Links such as Outlook only open when you select them.
- Course data is saved in your browser's IndexedDB so the app opens quickly. **Settings → Data on this device** clears it.
- Grades show exactly as Brightspace displays them to you, including its rules on hiding points and weights.

## Limits
- Desktop only. On phones, use the D2L Pulse app.
- Quiz attempts can't be read through the student API, so a quiz never shows as "done".
- Tests your lecturer only mentions in announcements don't appear as deadlines until you add them from the Calendar's **Found in announcements** list.
- Read status, "Mark done" and course organisation are saved in this browser only.
- Built for NYP's Brightspace. Other schools would need a different `@match` and may structure courses differently.

## Develop
```bash
npm install          # dev only: playwright-core for the UI smoke test (needs Chrome or Chromium installed)
npm test             # unit tests for src/core.js
npm run smoke        # headless UI tests against fixtures: everyday use, then outages, sign-out and two tabs
npm run build        # src/* -> dist/lightspace.user.js (+ .meta.js)
npm run smoke:dist   # the built userscript, checked for GET-only requests to one host
npm run ci           # all of the above
BROWSER=firefox npm run smoke   # the same in Firefox (once: npx playwright-core install firefox)
npm run harness      # test/harness.html: the real UI on fixture data, no network
npm run screenshots  # regenerates docs/screenshots from made-up data
```
Source is plain JavaScript with no runtime dependencies. `build.js` joins `src/` into one userscript. Read [`CLAUDE.md`](CLAUDE.md) for the architecture and the hard rules (read-only, escaping, Singapore time, accessibility). Design notes are in [`docs/DESIGN.md`](docs/DESIGN.md) and API findings in [`docs/API.md`](docs/API.md).

**Releasing:** run `npm version X.Y.Z --no-git-tag-version`, build, add `docs/release-notes/vX.Y.Z.md`, and push to `main`. Then either push a tag `vX.Y.Z`, or create a release with that tag on GitHub. The release workflow tests, builds and attaches `lightspace.user.js` and `lightspace.meta.js` either way.

## Also in this repo
[`tools/d2l-bulk-download.user.js`](tools/bulk-download.README.md): a standalone userscript that bulk-downloads a course's files with a file-tree picker.

## Security
See [SECURITY.md](SECURITY.md) to report a problem.

## License
[MIT](LICENSE)
