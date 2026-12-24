// The built userscript, injected at document-start as Tampermonkey does it, against HTTP responses made from the fixtures.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { R } = require('./fixtures.js');
const { launch } = require('./browser.js');
const { version } = require('../package.json');

async function run() {
  const script = fs.readFileSync(path.join(__dirname, '..', 'dist', 'lightspace.user.js'), 'utf8');
  assert.match(script, new RegExp(`@version +${version.replace(/\./g, '\\.')}\n`), 'dist is out of date: run npm run build');
  const browser = await launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.clock.setFixedTime(new Date('2026-11-30T06:00:00Z'));
    const methods = new Set(), hosts = new Set(), errors = [];
    let active = 0, busiest = 0;
    await context.route(/^https?:/, async (route) => {
      const url = new URL(route.request().url());
      methods.add(route.request().method()); hosts.add(url.host);
      if (!url.pathname.startsWith('/d2l/api/')) {
        return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Brightspace</title><body><p>Brightspace page</p></body>' });
      }
      busiest = Math.max(busiest, ++active);
      await new Promise((done) => setTimeout(done, 15));
      active--;
      let data = R[url.pathname + url.search];
      if (!data && url.pathname.endsWith('/myItems/due/')) data = R.myItemsDue;
      if (!data && url.pathname.endsWith('/myEvents/')) data = R.calendar;
      if (!data || data.statusCode) return route.fulfill({ status: data?.statusCode || 404, json: {} });
      return route.fulfill({ json: data });
    });
    await context.addInitScript({ content: script });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('https://nyplms.polite.edu.sg/d2l/home');
    await page.getByText('Brightspace page').waitFor();
    await page.getByRole('link', { name: 'Open Lightspace' }).click();
    await page.getByRole('heading', { name: 'Good afternoon, Alex' }).waitFor();
    assert.equal(await page.getByText('Brightspace page').count(), 0);
    await page.locator('section[aria-labelledby=due] .due').first().waitFor();
    assert.match(await page.locator('link[rel=icon]').getAttribute('href'), /^data:image\/svg\+xml,/);
    // Headless Chrome can stop drawing frames after window.stop(), which click() waits for. Dispatching the click avoids that.
    await page.locator('.side a[href="#/settings"]').dispatchEvent('click');
    await page.getByText(`Lightspace ${version}.`).waitFor();
    for (const old of ['?satchel', '#lightspace']) {
      await page.goto('https://nyplms.polite.edu.sg/d2l/home' + old, { waitUntil: 'commit' });
      await page.getByRole('heading', { name: 'Good afternoon, Alex' }).waitFor();
    }
    assert.deepEqual([...methods], ['GET'], 'Lightspace must only read');
    assert.deepEqual([...hosts], ['nyplms.polite.edu.sg'], 'Lightspace must only contact Brightspace');
    assert.ok(busiest <= 4, `At most 4 API requests at a time, saw ${busiest}`);
    assert.deepEqual(errors, []);
    console.log(`Built script passed: launcher, takeover, old addresses, read-only, one host, ${busiest} requests at most.`);
  } finally { await browser.close(); }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
