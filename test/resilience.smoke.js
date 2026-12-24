// What happens when Brightspace is slow, failing or signed out, and when two tabs are open.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { buildHarness } = require('./harness.js');
const { launch, storedZipEntries } = require('./browser.js');

const URL_HOME = 'https://lightspace.test/d2l/home';

async function run() {
  const html = fs.readFileSync(buildHarness(), 'utf8');
  const browser = await launch();
  const open = async (setup = '') => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    await context.route(/^https?:/, (route) => route.fulfill(new URL(route.request().url()).pathname === '/d2l/home'
      ? { contentType: 'text/html; charset=utf-8', body: html.replace('const revoke =', () => setup + '\nconst revoke =') }
      : { contentType: 'text/plain', body: 'Synthetic file' }));
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => errors.push(e.message));
    return { context, page };
  };
  const errors = [];
  /** Select Refresh and wait for that sync to end. Watches from inside the page, because a sync that fails at once is over within a frame. */
  const refresh = async (page) => {
    const busy = () => document.querySelector('.side [data-a=refresh]')?.getAttribute('aria-disabled') === 'true';
    await page.waitForFunction(`!(${busy})()`);
    await page.evaluate(() => new Promise((done) => {
      const side = document.querySelector('.side'), button = () => side.querySelector('[data-a=refresh]');
      let started = false;
      const watch = new MutationObserver(() => {
        const running = button()?.getAttribute('aria-disabled') === 'true';
        if (running) started = true; else if (started) { watch.disconnect(); done(); }
      });
      watch.observe(side, { childList: true, subtree: true, attributes: true });
      button().click();
    }));
  };
  const fault = (page, pattern, status) => page.evaluate(([source, value]) => {
    fixture.fault = value ? (url) => new RegExp(source).test(url) && value : null;
  }, [pattern, status]);

  try {
    { // First visit: the page is usable while a slow course is still loading.
      const { context, page } = await open(`const release = fixture.holdNext('/d2l/api/le/1.100/200112/content/toc'); fixture.release = release;`);
      await page.goto(URL_HOME + '#/');
      await page.getByRole('heading', { name: 'Good afternoon, Alex' }).waitFor();
      await page.locator('a.card[href^="#/course/200120"]').waitFor();
      await page.locator('.card[aria-busy=true]').waitFor();
      await page.getByRole('heading', { name: 'Getting your courses ready' }).waitFor();
      await page.evaluate(() => fixture.release());
      await page.locator('a.card[href^="#/course/200112"]').waitFor();
      await page.locator('[data-sync-panel]').waitFor({ state: 'detached' });

      // Failing date sources keep the saved dates, and the page says so.
      const due = page.locator('section[aria-labelledby=due] .due');
      await due.first().waitFor();
      const before = await due.allTextContents();
      await fault(page, 'calendar/events|dropbox', 500);
      await refresh(page);
      await page.getByText(/didn’t return every date/).waitFor();
      assert.deepEqual(await due.allTextContents(), before);
      await page.evaluate(() => { location.hash = '#/calendar'; });
      await page.getByText(/didn’t return every date/).waitFor();
      await page.evaluate(() => { location.hash = '#/'; });
      await due.first().waitFor();
      // Losing only the submission status must not turn "Not submitted" into "unknown".
      await fault(page, 'mysubmissions', 503);
      await refresh(page);
      await page.getByText(/didn’t return every date/).waitFor();
      assert.deepEqual(await due.allTextContents(), before);
      assert.ok(before.some((row) => row.includes('Not submitted')));
      await fault(page, '.', 'offline');
      await refresh(page);
      await page.locator('.banner').getByText(/Couldn’t refresh/).waitFor();
      assert.deepEqual(await due.allTextContents(), before);

      // Grades survive an outage too.
      await fault(page, '', null);
      await page.goto(URL_HOME + '#/course/200120/grades');
      await page.getByText('Worksheet A', { exact: true }).waitFor();
      await page.evaluate(() => { fixture.advance(31 * 60e3); fixture.fault = (url) => url.includes('/grades/') && 500; });
      await page.evaluate(() => { location.hash = '#/course/200120/content'; });
      await page.locator('#c-tree').waitFor();
      await page.waitForTimeout(3000); // the background check and its retry
      await page.evaluate(() => { location.hash = '#/course/200120/grades'; });
      await page.getByText('Worksheet A', { exact: true }).waitFor();

      // Signing out shows on every page, and clears once Brightspace answers again.
      await fault(page, '.', 401);
      await page.evaluate(() => { location.hash = '#/calendar'; });
      await page.getByRole('heading', { name: 'November 2026', exact: true }).waitFor();
      await refresh(page);
      await page.getByText('Signed out of Brightspace').waitFor();
      await fault(page, '', null);
      await refresh(page);
      await page.getByText('Signed out of Brightspace').waitFor({ state: 'detached' });
      await context.close();
    }
    { // A warning about missing dates survives a reload, because the gap does.
      const { context, page } = await open(`fixture.fault = (url) => url.includes('calendar/events') && 500;`);
      await page.goto(URL_HOME + '#/');
      const warning = page.getByText(/didn’t return every date/);
      await warning.waitFor();
      await page.reload();
      await page.locator('section[aria-labelledby=due] .due').first().waitFor();
      await warning.waitFor();
      await context.close();
    }
    { // Data that lands while the app is still starting must not stop the background sync. (It once left feedback badges and quizzes missing.)
      const { context, page } = await open(`fixture.release = fixture.holdNext('/d2l/api/lp/1.64/enrollments/myenrollments/?orgUnitTypeId=3');
        setTimeout(() => window.dispatchEvent(new CustomEvent('lightspace:update', { detail: { key: 'early' } })), 100);
        setTimeout(() => fixture.release(), 500);`);
      await page.goto(URL_HOME + '#/');
      await page.locator('.side .badge[title="3 new: 1 announcement, 2 feedback"], .side a[href="#/course/200120"] .badge[title*="2 feedback"]').first().waitFor();
      await context.close();
    }
    { // One bad record from Brightspace costs that record, not the page.
      const { context, page } = await open(`R['/d2l/api/le/1.100/200111/news/'].push({ Id: 901, Title: null, StartDate: 'not a date', Body: null }, { Id: 902 });
        R['/d2l/api/le/1.100/200111/content/toc'].Modules.push({ ModuleId: 77, Title: null, Modules: null, Topics: null });
        R['/d2l/api/le/1.100/200111/dropbox/folders/'].push({ Id: 950, Name: null, DueDate: 'soon' });
        R.calendar.Objects.push({ OrgUnitId: 200111, Title: null, EventType: 6, StartDateTime: 'x', EndDateTime: null, AssociatedEntity: null });`);
      for (const hash of ['#/', '#/course/200111', '#/course/200111/news', '#/course/200111/due', '#/calendar', '#/courses']) {
        await page.goto(URL_HOME + hash);
        await page.locator('main h1').waitFor();
        await page.waitForFunction(() => !document.querySelector('main .skel'));
        assert.doesNotMatch(await page.locator('main').innerText(), /null|undefined|NaN|Invalid|1970|didn’t load/);
      }
      await context.close();
    }
    { // Coming back to a tab: it moves to the new day, and notices that you have signed in again without needing Refresh.
      const { context, page } = await open();
      await page.goto(URL_HOME + '#/');
      await page.getByText('Monday 30 November').waitFor();
      const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await page.waitForFunction(() => document.querySelector('.side [data-a=refresh]')?.getAttribute('aria-disabled') === 'false');
      await page.evaluate(() => fixture.advance(24 * 36e5));
      await comeBack();
      await page.getByText('Tuesday 1 December').waitFor();
      await fault(page, '.', 401);
      await refresh(page);
      await page.getByText('Signed out of Brightspace').first().waitFor();
      await fault(page, '', null);
      await comeBack();
      await page.getByText('Signed out of Brightspace').first().waitFor({ state: 'detached' });
      await context.close();
    }
    { // Dark mode is there from the first paint.
      const { context, page } = await open();
      await page.goto(URL_HOME + '#/settings');
      await page.getByRole('radio', { name: 'Dark', exact: true }).check();
      await page.waitForFunction(async () => (await fixture.stored('pref:darkMode'))?.v === true);
      await context.addInitScript(() => {
        window.themes = [];
        const watch = () => { if (document.querySelector('.app')) window.themes.push(getComputedStyle(document.body).backgroundColor); if (window.themes.length < 20) requestAnimationFrame(watch); };
        watch();
      });
      await page.reload();
      await page.waitForFunction(() => window.themes.length >= 20);
      assert.deepEqual(await page.evaluate(() => [...new Set(window.themes)]), ['rgb(17, 20, 24)']);
      await context.close();
    }
    { // One source that never answers is given up on, and the others still show.
      const { context, page } = await open(`AbortSignal.timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(new DOMException('Too slow', 'TimeoutError')), 400); return c.signal; };
        fixture.fault = (url) => url.includes('calendar/events') && 'hang';`);
      await page.goto(URL_HOME + '#/');
      await page.locator('section[aria-labelledby=due] .due').filter({ hasText: 'Assignment 1' }).waitFor();
      await page.getByText(/didn’t return every date/).waitFor();
      await context.close();
    }
    { // A link straight to a course: old announcements count as read, and a replaced attachment shows after Refresh.
      const { context, page } = await open(`
        R['/d2l/api/le/1.100/200120/news/'].push(...Array.from({ length: 5 }, (_, i) =>
          ({ Id: 800 + i, Title: 'Old notice ' + i, StartDate: '2026-10-0' + (i + 1) + 'T01:00:00Z', Body: { Html: '<p>Old</p>' } })));`);
      await page.goto(URL_HOME + '#/course/200120/news');
      await page.locator('.tree-pane .ann').nth(5).waitFor();
      await page.waitForFunction(() => !document.querySelector('.tree-pane .u.unread')); // the newest is read by opening it, the rest by age
      await page.getByRole('button', { name: /^Synthetic lab sheet/ }).waitFor();
      await page.evaluate(() => { fixture.responses['/d2l/api/le/1.100/200120/news/'][0].Attachments[0].FileName = 'Lab sheet v2.pdf'; });
      await refresh(page);
      await page.getByRole('button', { name: /^Lab sheet v2/ }).waitFor();
      await context.close();
    }
    { // Offline with nothing saved: say what is wrong, and recover.
      const { context, page } = await open(`fixture.fault = () => 'offline';`);
      await page.goto(URL_HOME + '#/');
      await page.getByRole('heading', { name: "Couldn’t reach Brightspace" }).waitFor();
      await page.evaluate(() => { location.hash = '#/course/200120'; });
      await page.getByRole('heading', { name: "Couldn’t load this course" }).waitFor();
      await page.evaluate(() => { location.hash = '#/'; });
      await page.getByRole('heading', { name: "Couldn’t reach Brightspace" }).waitFor();
      await fault(page, '', null);
      await page.locator('main').getByRole('button', { name: 'Refresh' }).click();
      await page.locator('a.card[href^="#/course/200120"]').waitFor();
      await context.close();
    }
    { // Two tabs don’t undo each other’s read marks.
      const { context, page } = await open();
      await page.goto(URL_HOME + '#/');
      await page.locator('[data-a=news][data-id="12"]').waitFor();
      const other = await context.newPage();
      await other.goto(URL_HOME + '#/');
      await other.locator('[data-a=news][data-id="14"]').click();
      await other.locator('.ann-body').waitFor();
      await page.locator('[data-a=news][data-id="14"]').getByRole('img', { name: 'Seen' }).waitFor();
      await page.locator('[data-a=news][data-id="12"]').click();
      await page.waitForFunction(async () => [12, 14].every((id) => fixture.seen?.includes(id)) ||
        void (fixture.seen = (await fixture.stored('pref:seenNews'))?.v));
      await context.close();
    }
    { // Two files with the same name both reach the ZIP, and opening a late announcement keeps the list where it was.
      const { context, page } = await open(`
        R['/d2l/api/le/1.100/200120/content/toc'].Modules.push({ ModuleId: 40, Title: 'Twins', Modules: [], Topics: [1, 2].map((n) =>
          ({ Identifier: 400 + n, Title: 'Slides', TypeIdentifier: 'File', Url: '/content/enforced/da/slides' + n + '.pdf' })) });
        R['/d2l/api/le/1.100/200111/news/'] = Array.from({ length: 30 }, (_, i) =>
          ({ Id: 700 + i, Title: 'Notice ' + i, StartDate: '2026-11-' + String(29 - i % 28).padStart(2, '0') + 'T01:00:00Z', Body: { Html: '<p>Text</p>' } }));`);
      await page.goto(URL_HOME + '#/course/200120/content/m:40');
      const ready = page.waitForEvent('download');
      await page.locator('#c-preview [data-a=c-zip]').click();
      const zip = storedZipEntries(fs.readFileSync(await (await ready).path()));
      assert.deepEqual([...zip.keys()].map((name) => name.split('/').pop()).sort(), ['Slides (2).pdf', 'Slides.pdf']);
      await page.evaluate(() => { location.hash = '#/course/200111/news'; });
      const list = page.locator('.tree-pane');
      await list.locator('.ann').nth(29).waitFor();
      await list.locator('.ann').nth(25).click();
      await page.waitForURL('**/news/7*');
      await page.waitForTimeout(400);
      assert.ok(await list.evaluate((pane) => pane.scrollTop) > 200, 'The announcement list jumped to the top');
      await context.close();
    }
    assert.deepEqual(errors, []);
    console.log('Resilience passed: progressive first load, outages, hanging requests, sign-out and recovery, offline start, two tabs, duplicate file names, list position, early updates, malformed records.');
  } finally { await browser.close(); }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
