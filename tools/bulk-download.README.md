# Brightspace (D2L) bulk file downloader

A Tampermonkey userscript that downloads every file in a Brightspace course's Content area. It saves into a folder, keeping the module structure, or into one ZIP.

## Install

1. Install the Tampermonkey extension (Chrome, Edge or Firefox).
2. Open the Tampermonkey dashboard, click **+** (Create a new script), paste in all of `d2l-bulk-download.user.js`, and save with Ctrl+S.
3. On Chrome or Edge, if the script doesn't run: go to `chrome://extensions`, open Tampermonkey's **Details**, and turn on **Allow User Scripts** (newer Chrome versions require it).

## Use

1. Open any page on nyplms.polite.edu.sg while signed in. A **⬇ Files** button appears at the bottom right.
2. Click it, then choose a course. The list shows every course you're enrolled in, and the current course is pre-selected.
3. Pick files in the **file tree**. Everything starts ticked.
   - Tick or untick a folder to select everything inside it. A dash in the box means only some files are ticked.
   - **All** / **None** tick or untick everything. **Expand** / **Collapse** open or close every folder.
   - **Search** box: type a regex to show only matching files. It isn't case-sensitive. Then click **Only shown** to tick just those files.
     - `Week [1-4]` shows the Week 1–4 modules only
     - `\.pdf$` shows PDFs only
     - `Week [1-4].*\.pdf$` shows PDFs in Weeks 1–4
   - The search only changes what you see. Whatever is ticked is what gets downloaded.
4. Click one of the two buttons:
   - **Save to folder** (Chrome/Edge only): pick a folder. The files go into `<folder>/<course name>/<module>/<file>`. With "Skip files already in the folder" ticked, running it again each week only downloads new files.
   - **Download ZIP**: builds one `<course name>.zip` in memory and downloads it.

Quizzes, surveys, SCORM packages and web links can't be downloaded as files. They're listed with their URLs in `_links.txt`.

## Notes

- The script uses your existing login and only talks to the Brightspace site you're on.
- It downloads three files at a time.
- To use it on another Brightspace site, add a line such as `// @match https://yourschool.brightspace.com/d2l/*` to the header.
- The files are your course materials, so keep them for personal study and don't redistribute them.
