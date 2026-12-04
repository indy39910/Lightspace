const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { buildHarness } = require('./harness.js');
const { sampleAttachments } = require('./fixtures.js');

function storedZipEntries(zip) {
  const entries = new Map();
  let offset = 0;
  while (zip.readUInt32LE(offset) === 0x04034b50) {
    const size = zip.readUInt32LE(offset + 18);
    const nameSize = zip.readUInt16LE(offset + 26);
    const extra = zip.readUInt16LE(offset + 28);
    const name = zip.toString('utf8', offset + 30, offset + 30 + nameSize);
    const first = offset + 30 + nameSize + extra;
    entries.set(name, zip.subarray(first, first + size));
    offset = first + size;
  }
  return entries;
}

const chrome = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || [
  path.join(process.env.PROGRAMFILES || '', 'Google/Chrome/Application/chrome.exe'),
  path.join(process.env['PROGRAMFILES(X86)'] || '', 'Microsoft/Edge/Application/msedge.exe'),
  '/usr/bin/chromium', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((candidate) => fs.existsSync(candidate));

async function saveColdManualMode(context, harness) {
  const cold = await context.newPage();
  try {
    await cold.goto(harness + '?#/settings');
    await cold.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
    await cold.getByRole('radio', { name: /Only on Refresh/ }).check();
    await cold.waitForFunction(async () => (await fixture.stored('pref:syncFrequency'))?.v === 'manual');
    await cold.evaluate(async () => {
      const request = indexedDB.open('satchel', 1);
      await new Promise((resolve, reject) => {
        request.onerror = reject;
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').delete('courses');
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onabort = reject;
        };
      });
    });
    await cold.goto(harness + '?cold=1#/');
    await cold.getByRole('heading', { name: 'No courses saved yet' }).waitFor();
    assert.equal(await cold.evaluate(() => fixture.calls.length), 0);
    await cold.locator('main').getByRole('button', { name: 'Refresh', exact: true }).click();
    await cold.getByRole('heading', { name: 'Good afternoon, Alex' }).waitFor();
    await cold.locator('.side a[href="#/course/200120"]').waitFor();
  } finally { await cold.close(); }
}

async function run() {
  const html = fs.readFileSync(buildHarness(), 'utf8');
  const harness = 'https://lightspace.test/d2l/home';
  const browser = await chromium.launch(chrome ? { executablePath: chrome } : {});
  const context = await browser.newContext({ viewport: { width: 1440, height: 1024 }, acceptDownloads: true });
  const external = [];
  await context.route(/^https?:/, (request) => {
    const url = new URL(request.request().url());
    if (url.origin + url.pathname === harness) return request.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    if (url.origin === 'https://lightspace.test' && url.pathname.startsWith('/content/enforced/')) {
      return request.fulfill({ contentType: 'text/plain', body: 'Synthetic file' });
    }
    external.push(url.href);
    return request.fulfill({ status: 200, body: 'Synthetic Brightspace page' });
  });
  const printerRequests = [];
  const portalScript = fs.readFileSync(path.join(__dirname, '..', 'src', 'printer-beta.js'), 'utf8');
  const printerGrid = { displayType: 'VSF', tr: {} };
  for (const [start, end] of [['0900', '1000'], ['1000', '1100'], ['1100', '1200']]) {
    printerGrid.tr[start + ' - ' + end] = [{
      td2: `P.220-2|TEST_PRINTER|${start}-${end}`, subFacCode: 'TEST_PRINTER',
      confirmed: start === '1100' ? 'Y' : 'N', toDisp: start === '1100' ? 'null' : 'Y',
    }];
  }
  await context.route('https://studapps.nyp.edu.sg/ifrs/**', async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (request.method() === 'POST') {
      const form = Object.fromEntries(new URLSearchParams(request.postData()));
      printerRequests.push({ pathname, form });
      if (form.actMode === 'checkavailability' && pathname.endsWith('/bookfacility')) {
        return route.fulfill({ contentType: 'text/plain', body: JSON.stringify(printerGrid) });
      }
      return route.fulfill({ status: form.actMode === 'bookingconfirm' && pathname.endsWith('/bookingconfirmation') ? 200 : 400 });
    }
    const review = pathname.endsWith('/bookingconfirmation') ? `
      <div class="form-group"><input id="facility-code" type="hidden">P.220-2 - 3D Printer</div>
      <div class="form-group"><input id="subfacility-code" type="hidden">TEST_PRINTER - example printer</div>
      <div class="form-group"><input id="date-time" type="hidden">04-Dec-2026 09:00 - 10:00</div>
      <div class="form-group"><input id="purpose"></div><input id="start-time" readonly><input id="end-time" readonly>
      <button id="submit-booking" onclick="window.confirmClicked = true">Confirm Booking</button>` : '';
    const form = `
      <select id="facility-type"><option value=""></option><option value="CILS|MSP">MakerSpaceNYP</option></select>
      <select id="facility-code"><option value=""></option></select>
      <input id="date-select"><input id="time-from"><input id="time-to">
      <button id="check">Check Availability</button>
      <div id="tbl-facility-tbody"></div>
      <input type="hidden" id="bookingselected"><button id="book-facility">Book</button>
      <script>
        const byId = (id) => document.getElementById(id);
        const value = (id) => byId(id).value;
        const send = (url, fields) => fetch(url, { method: 'POST', body: new URLSearchParams(fields) });
        byId('facility-type').onchange = () => {
          if (value('facility-type') === 'CILS|MSP') setTimeout(() => {
            byId('facility-code').append(new Option('3D Printer', 'P.220-2'));
          }, 30);
        };
        byId('check').onclick = async () => {
          const response = await send('/ifrs/bookfacility', { actMode: 'checkavailability',
            selType: value('facility-type'), selFac: value('facility-code'), selDate: value('date-select'),
            selTimeFrom: value('time-from'), selTimeTo: value('time-to') });
          const grid = await response.json();
          byId('tbl-facility-tbody').replaceChildren(...Object.values(grid.tr).flat().map((slot) => {
            const radio = document.createElement('input');
            radio.type = 'radio'; radio.name = 'slots'; radio.className = 'court-item'; radio.value = slot.td2;
            radio.disabled = slot.confirmed === 'Y';
            radio.onchange = () => { byId('bookingselected').value = radio.value; };
            return radio;
          }));
        };
        byId('book-facility').onclick = async () => {
          const response = await send('/ifrs/bookingconfirmation', { actMode: 'bookingconfirm', selFacility: value('bookingselected') });
          if (response.ok) location.assign('/ifrs/bookingconfirmation');
        };
      </script>`;
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><body>${review || form}<script>${portalScript}
      if (document.getElementById('purpose')) {
        history.replaceState(null, '', location.pathname);
        window.opener = null;
      }
      PrinterBeta.startPortal('https://lightspace.test');</script></body>` });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  const consoleMessages = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (message) => consoleMessages.push(message.text()));
  const heading = (name) => page.getByRole('heading', { name, exact: true, level: 1 }).waitFor();
  const hash = () => new URL(page.url()).hash;
  const nav = (href) => page.locator('.side a[href="' + href + '"]');
  const focused = (selector) => page.waitForFunction((target) => document.activeElement.matches(target), selector);
  async function route(next) {
    if (page.url().startsWith(harness)) await page.evaluate((to) => { location.hash = to; }, next);
    else await page.goto(harness + next);
  }
  async function checkTargets(name) {
    const small = await page.evaluate(() => {
      const root = document.querySelector('dialog[open]') || document.querySelector('.app');
      return [...root.querySelectorAll('button, a, input, select')].flatMap((control) => {
        if (!control.getClientRects().length || control.closest('.ann-html')) return [];
        const height = (control.closest('label') || control).getBoundingClientRect().height;
        return height < 40 ? [`${control.tagName} ${control.textContent.trim() || control.getAttribute('aria-label') || control.id} (${height}px)`] : [];
      });
    });
    assert.deepEqual(small, [], 'Targets under 40 px on ' + name);
  }
  async function checkView(name) {
    await checkTargets(name);
    await page.setViewportSize({ width: 1100, height: 1024 });
    await checkTargets(name + ' at 1100px');
    await page.setViewportSize({ width: 1440, height: 1024 });
  }

  try {
    await route('#/settings'); await heading('Settings');
    const darkMode = page.getByRole('checkbox', { name: 'Dark mode', exact: true });
    const colorScheme = () => page.locator('html').evaluate((root) => getComputedStyle(root).colorScheme);
    assert.equal(await darkMode.isChecked(), false);
    await darkMode.check();
    assert.equal(await colorScheme(), 'dark');
    await page.waitForFunction(async () => (await fixture.stored('pref:darkMode'))?.v === true);
    await page.reload(); await heading('Settings');
    assert.equal(await darkMode.isChecked(), true);
    assert.equal(await colorScheme(), 'dark');
    await darkMode.uncheck();
    assert.equal(await darkMode.isChecked(), false);
    assert.equal(await colorScheme(), 'normal');
    await page.waitForFunction(async () => (await fixture.stored('pref:darkMode'))?.v === false);
    await page.getByRole('link', { name: 'Skip to content' }).press('Enter');
    await focused('main h1');
    assert.equal(await nav('#/settings').getAttribute('aria-current'), 'page');
    await page.locator('.side a[href="#/courses"]').click(); await heading('All courses');
    assert.equal(await nav('#/courses').getAttribute('aria-current'), 'page');
    await nav('#/calendar').click(); await heading('November 2026');
    await focused('main h1');
    assert.equal(await nav('#/calendar').getAttribute('aria-current'), 'page');
    assert.match(await nav('#/calendar').textContent(), /1 this week/);
    await page.goBack(); await heading('All courses');
    await page.goForward(); await heading('November 2026');
    await page.goto(harness + '?direct=courses#/courses'); await heading('All courses');
    await page.goto(harness + '?direct=calendar#/calendar'); await heading('November 2026');
    await page.keyboard.press('g'); await page.keyboard.press('h');
    await heading('Good afternoon, Alex');
    assert.equal(await nav('#/').getAttribute('aria-current'), 'page');
    await checkView('home');
    const outlook = page.getByRole('link', { name: 'Outlook (opens in a new tab)', exact: true });
    const outlookUrl = 'https://www.outlook.com/mail/?realm=mymail.nyp.edu.sg';
    const outlookTabReady = page.waitForEvent('popup');
    await outlook.click();
    const outlookTab = await outlookTabReady;
    await outlookTab.waitForURL(outlookUrl);
    assert.equal(await outlookTab.evaluate(() => window.opener), null);
    assert.equal(hash(), '#/');
    await outlookTab.close();
    assert.deepEqual(external.splice(0), [outlookUrl]);
    const betaPanel = page.getByRole('region', { name: 'NYP services (beta)', exact: true });
    assert.equal(await betaPanel.count(), 0);
    await nav('#/settings').click(); await heading('Settings');
    const betaMaster = page.getByRole('checkbox', { name: 'Enable beta features' });
    const betaAttendance = page.getByRole('checkbox', { name: 'Attendance', exact: true });
    const betaPrinter = page.getByRole('checkbox', { name: '3D printer booking' });
    assert.equal(await betaMaster.isChecked(), false);
    assert.equal(await betaAttendance.isEnabled(), false);
    assert.equal(await betaPrinter.isEnabled(), false);
    await betaMaster.check();
    await page.waitForFunction(async () => (await fixture.stored('pref:betaFeatures'))?.v === true);
    await betaAttendance.check();
    await page.waitForFunction(async () => (await fixture.stored('pref:betaAttendance'))?.v === true);
    await nav('#/').click(); await betaPanel.waitFor();
    assert.equal(await betaPanel.getByRole('link', { name: /Open NYP attendance/ }).getAttribute('href'), 'https://attendance.nyp.edu.sg/');
    assert.equal(await betaPanel.getByRole('button', { name: 'Check printer availability' }).count(), 0);
    await nav('#/settings').click(); await heading('Settings');
    await betaPrinter.check();
    await page.waitForFunction(async () => (await fixture.stored('pref:betaPrinterBooking'))?.v === true);
    await betaMaster.uncheck();
    await page.waitForFunction(async () => (await fixture.stored('pref:betaFeatures'))?.v === false);
    await nav('#/').click(); await heading('Good afternoon, Alex');
    assert.equal(await betaPanel.count(), 0);
    await page.reload(); await heading('Good afternoon, Alex');
    await nav('#/settings').click(); await heading('Settings');
    assert.equal(await betaMaster.isChecked(), false);
    assert.equal(await betaAttendance.isChecked(), true);
    assert.equal(await betaPrinter.isChecked(), true);
    await betaMaster.check();
    await page.waitForFunction(async () => (await fixture.stored('pref:betaFeatures'))?.v === true);
    await nav('#/').click(); await betaPanel.waitFor();
    const printerPurpose = betaPanel.getByLabel('Purpose', { exact: true });
    assert.equal(await printerPurpose.isVisible(), true);
    assert.equal(await printerPurpose.inputValue(), '-');
    for (const name of ['Printer', 'Start time', 'End time']) {
      const field = betaPanel.getByRole('combobox', { name, exact: true });
      assert.equal(await field.isVisible(), true);
      assert.equal(await field.isEnabled(), false);
    }
    assert.equal(await betaPanel.getByRole('button', { name: 'Review on NYP' }).isEnabled(), false);
    await betaPanel.getByLabel('Date', { exact: true }).fill('2026-12-04');
    const printerTabReady = page.waitForEvent('popup');
    await betaPanel.getByRole('button', { name: 'Check printer availability' }).click();
    const printerTab = await printerTabReady;
    await betaPanel.getByText('Choose a printer and an available range.').waitFor();
    assert.equal(await printerPurpose.inputValue(), '-');
    const printerEnd = betaPanel.getByRole('combobox', { name: 'End time', exact: true });
    assert.deepEqual(await printerEnd.locator('option').allTextContents(), ['10:00', '11:00']);
    await printerEnd.selectOption('1100');
    await betaPanel.getByRole('button', { name: 'Review on NYP' }).click();
    await betaPanel.getByText('The NYP review page is opening. Check the purpose and preferred time before you confirm.').waitFor();
    await printerTab.getByText('Lightspace filled in the purpose and the full preferred time range for one booking.', { exact: false }).waitFor();
    assert.equal(await printerTab.locator('#purpose').inputValue(), '-');
    assert.equal(await printerTab.locator('#start-time').inputValue(), '0900');
    assert.equal(await printerTab.locator('#end-time').inputValue(), '1100');
    assert.deepEqual(await printerTab.evaluate(() => [window.opener, location.hash, localStorage.getItem('lightspace:printer-review')]), [null, '', null]);
    assert.equal(await printerTab.evaluate(() => window.confirmClicked), undefined);
    assert.deepEqual(printerRequests.map(({ pathname, form }) => [pathname, form.actMode, form.selTimeFrom, form.selTimeTo, form.selFacility]), [
      ['/ifrs/bookfacility', 'checkavailability', '', '', undefined],
      ['/ifrs/bookfacility', 'checkavailability', '0900', '1100', undefined],
      ['/ifrs/bookingconfirmation', 'bookingconfirm', undefined, undefined, 'P.220-2|TEST_PRINTER|0900-1000'],
    ]);
    assert.deepEqual(printerRequests.slice(0, 2).map(({ form }) => [form.selType, form.selFac, form.selDate]), [
      ['CILS|MSP', 'P.220-2', '04-Dec-2026'], ['CILS|MSP', 'P.220-2', '04-Dec-2026'],
    ]);
    await printerTab.close();
    await page.keyboard.press('g'); await page.keyboard.press('c'); await heading('November 2026');
    for (const tag of ['input', 'div']) {
      await page.evaluate((name) => {
        const field = document.createElement(name);
        field.id = 'shortcut-field';
        if (name === 'div') field.contentEditable = 'true';
        document.body.append(field);
        field.focus();
      }, tag);
      await page.keyboard.press('g'); await page.keyboard.press('h');
      assert.equal(hash(), '#/calendar');
      await page.locator('#shortcut-field').evaluate((el) => el.remove());
    }
    await page.getByRole('button', { name: 'Search' }).click();
    await page.getByRole('dialog', { name: 'Search' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: 'Search' }).waitFor({ state: 'hidden' });

    await route('#/'); await heading('Good afternoon, Alex');
    await page.getByRole('button', { name: /Sample practice test guide/ }).click();
    await page.getByRole('link', { name: /Read .* in full/ }).waitFor();
    await focused('[data-a=news][aria-expanded=true]');
    await page.locator('.sem > button').click();
    await focused('#semester-options [aria-current=true]');
    await page.keyboard.press('ArrowUp');
    await focused('#semester-options [data-a=pick]:not([aria-current=true])');
    await page.keyboard.press('Escape');
    await focused('.sem > button');
    await page.locator('.sem > button').click();
    await page.locator('#semester-options').getByRole('button', { name: /Semester 1/ }).click();
    await page.locator('.sem > button').filter({ hasText: 'Semester 1' }).waitFor();
    await focused('.sem > button');
    await page.getByRole('region', { name: 'Next assessment' }).getByText('Nothing dated yet.').waitFor();
    await page.locator('.sem > button').click();
    await page.locator('#semester-options').getByRole('button', { name: /Semester 2/ }).click();
    await page.locator('.sem > button').filter({ hasText: 'Semester 2' }).waitFor();
    const feedback = page.getByRole('region', { name: 'Feedback', exact: true });
    await feedback.getByRole('link', { name: /2 more in Brightspace/ }).waitFor();
    const feedbackItem = feedback.locator('.feedback-item').filter({ hasText: 'Assignment 1' });
    await feedbackItem.getByText('New', { exact: true }).waitFor();
    assert.match(await feedbackItem.textContent(), /Score 0/);
    const calcRow = nav('#/course/200111');
    const badge = calcRow.locator('.badge[aria-label="2 new: 1 announcement, 1 feedback"]');
    await badge.waitFor();
    assert.equal(await badge.getAttribute('title'), '2 new: 1 announcement, 1 feedback');
    assert.equal(await badge.textContent(), '2');
    const calcCard = page.locator('.manage-card[data-course="200111"]');
    await nav('#/courses').click(); await heading('All courses');
    await calcCard.getByText('1 new announcement · 1 new feedback', { exact: true }).waitFor();
    await route('#/course/200111/due');
    await page.getByRole('link', { name: 'Grades · 1 new', exact: true }).waitFor();
    const assignment = page.locator('.due-row').filter({ hasText: 'Assignment 1' });
    await assignment.getByText('New', { exact: true }).waitFor();
    await assignment.getByRole('button', { name: 'Feedback for Assignment 1' }).click();
    await assignment.getByText('Show the formula in your working.').waitFor();
    assert.equal(await assignment.locator('script').count(), 0);
    await assignment.getByText('New', { exact: true }).waitFor({ state: 'detached' });
    await calcRow.locator('.badge[aria-label="1 new: 1 announcement"]').waitFor();
    await page.getByRole('link', { name: 'Grades', exact: true }).waitFor();
    await checkView('due-feedback');
    await nav('#/courses').click(); await heading('All courses');
    await calcCard.getByText('1 new announcement', { exact: true }).waitFor();
    await nav('#/').click(); await heading('Good afternoon, Alex');
    await feedbackItem.getByRole('button', { name: 'Read', exact: true }).waitFor();
    assert.equal(await feedbackItem.getByText('New', { exact: true }).count(), 0);
    await feedback.getByRole('link', { name: /2 more in Brightspace/ }).waitFor();
    await feedbackItem.getByRole('button', { name: 'Read', exact: true }).click();
    const feedbackBody = feedbackItem.getByText('Show the formula in your working.');
    await feedbackBody.waitFor();
    assert.equal(await feedbackItem.locator('script').count(), 0);
    assert.equal(await feedbackItem.getByText('New', { exact: true }).count(), 0);
    assert.equal(await feedbackItem.getByRole('link').getAttribute('href'), '/d2l/lms/dropbox/user/folder_submit_files.d2l?db=501&ou=200111');
    await checkView('home-feedback');
    await route('#/course/200120/content/f:801');
    const iframe = page.locator('#c-preview iframe');
    await iframe.waitFor();
    const frameHandle = await iframe.elementHandle();
    const sideHandle = await nav('#/').elementHandle();
    await nav('#/').focus();
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('lightspace:update', { detail: { key: 'test' } })));
    await page.waitForFunction((oldLink) => !oldLink.isConnected, sideHandle);
    await focused('.side a[href="#/"]');
    await page.waitForFunction((frame) => frame === document.querySelector('#c-preview iframe'), frameHandle);
    const moduleRow = page.getByRole('treeitem', { name: /Week 8: Scatter Plot/ });
    await moduleRow.press('Enter');
    await page.waitForURL('**/content/m:*');
    await focused('#c-tree [aria-selected=true]');
    await page.keyboard.press('ArrowDown');
    await focused('#c-tree [data-a=c-file]');
    await page.getByRole('button', { name: 'PDFs', exact: true }).click();
    await focused('[data-a=c-chip][data-k=pdf]');
    await page.getByRole('button', { name: 'All', exact: true }).click();
    await checkView('course');
    const downloadButton = page.locator('#c-preview [data-a=c-zip]');
    const moduleZip = page.waitForEvent('download');
    await downloadButton.click();
    const moduleDownload = await moduleZip;
    assert.ok(storedZipEntries(fs.readFileSync(await moduleDownload.path())).size > 0);
    await focused('#c-preview [data-a=c-zip]');
    await page.locator('#c-preview [role=progressbar][aria-valuenow="100"]').waitFor();
    await page.locator('#course-download').click();
    const courseZip = page.waitForEvent('download');
    await page.locator('[data-a=c-zip-root]').click();
    const courseDownload = await courseZip;
    assert.ok(storedZipEntries(fs.readFileSync(await courseDownload.path())).size > 1);
    await page.waitForURL('**/content/m:root');
    await focused('#course-download');
    await page.evaluate(() => {
      const directory = (path) => ({
        async getDirectoryHandle(name) { return directory(`${path}${name}/`); },
        async getFileHandle(name) {
          return { async getFile() { return { size: 0 }; }, async createWritable() {
            return { async write(bytes) { fixture.savedFiles.push({ path: path + name, length: bytes.length }); }, async close() {} };
          } };
        },
      });
      fixture.savedFiles = [];
      window.showDirectoryPicker = async () => directory('');
    });
    await page.locator('#course-download').click();
    await page.locator('[data-a=c-folder-root]').click();
    await page.waitForFunction(() => fixture.savedFiles.length > 1);
    const writtenFiles = await page.evaluate(() => fixture.savedFiles);
    assert.ok(writtenFiles.every((file) => file.path.startsWith('AB1C55 Data Analysis/') && file.length > 0));
    await focused('#course-download');
    await moduleRow.press('Enter');
    await page.waitForURL('**/content/m:18');
    await page.locator('#c-preview h2').getByText('Week 8: Scatter Plot & Correlation Analysis').waitFor();
    await page.locator('#c-preview .mod-list').getByRole('button', { name: /Scatter Plot/ }).click();
    await iframe.waitFor();
    assert.equal(hash(), '#/course/200120/content/f:801');
    await route('#/course/200120/content/f:805');
    const preview = page.locator('#c-preview');
    await preview.getByText('This file isn’t in the saved course content.').waitFor();
    assert.equal(await preview.getByRole('link', { name: 'Open in Brightspace' }).getAttribute('href'), '/d2l/le/content/200120/viewContent/805/View');
    const refreshContent = preview.getByRole('button', { name: 'Refresh course content' });
    await refreshContent.click();
    await preview.getByRole('status').getByText('The item is still missing from the latest course content.').waitFor();
    await page.evaluate(() => {
      fixture.responses['/d2l/api/le/1.100/200120/content/toc'].Modules[0].Modules[1].Topics.push({
        Identifier: '805', Title: 'New sample handout', TypeIdentifier: 'File', Url: '/content/enforced/da/Handout.pdf',
      });
    });
    await refreshContent.click();
    await preview.getByRole('heading', { name: 'New sample handout' }).waitFor();
    await preview.locator('iframe').waitFor();
    await page.getByRole('treeitem', { name: /New sample handout/ }).waitFor();
    assert.equal(hash(), '#/course/200120/content/f:805');
    await page.locator('#c-filter').fill('scatter');
    assert.match(await page.locator('#c-tree').textContent(), /Scatter Plot/);
    await route('#/course/200120/news/11');
    await page.getByText('Fixture reader notice', { exact: true }).waitFor();
    assert.equal(await page.locator('#c-ann script, #c-ann img[onerror]').count(), 0);
    const attachmentPanel = page.getByRole('region', { name: 'Attachments', exact: true });
    const attachmentPreview = page.getByRole('region', { name: 'Attachment preview' });
    const pdfName = sampleAttachments[0].name;
    const jpgName = sampleAttachments[1].name;
    const attachmentCalls = () => page.evaluate(() => fixture.calls.filter(({ url }) => url.includes('/attachments/')).length);
    await attachmentPanel.waitFor();
    assert.equal(await attachmentCalls(), 0);
    const pdfButton = attachmentPanel.getByRole('button', { name: new RegExp('^' + pdfName) });
    const jpgButton = attachmentPanel.getByRole('button', { name: new RegExp('^' + jpgName) });
    const size = (file) => Buffer.from(file.binary, 'base64').length + ' B';
    assert.match(await pdfButton.textContent(), new RegExp(size(sampleAttachments[0])));
    assert.match(await jpgButton.textContent(), new RegExp(size(sampleAttachments[1])));
    await pdfButton.click();
    const attachmentFrame = attachmentPreview.locator('iframe');
    await attachmentFrame.waitFor();
    const pdfPreview = await attachmentFrame.getAttribute('src');
    assert.match(pdfPreview, /^blob:/);
    await jpgButton.click();
    await attachmentPreview.getByRole('img', { name: jpgName }).waitFor();
    await page.waitForFunction(() => document.querySelector('.attachment-preview img')?.naturalWidth === 32);
    await checkView('announcement-attachments');
    assert.ok(await page.evaluate((url) => fixture.revoked.includes(url), pdfPreview));
    const imagePreview = await attachmentPreview.getByRole('img', { name: jpgName }).getAttribute('src');
    const single = page.waitForEvent('download');
    await attachmentPanel.getByRole('button', { name: 'Download ' + pdfName }).click();
    const pdfDownload = await single;
    await focused('[data-a=c-attachment-download][data-id="501"]');
    assert.equal(pdfDownload.suggestedFilename(), pdfName);
    assert.deepEqual(fs.readFileSync(await pdfDownload.path()), Buffer.from(sampleAttachments[0].binary, 'base64'));
    await attachmentPanel.getByRole('button', { name: /^Restricted sample/ }).click();
    const errorsInAttachments = attachmentPanel.getByRole('alert');
    await errorsInAttachments.getByText(/Couldn't load this file/).waitFor();
    assert.ok(await page.evaluate((url) => fixture.revoked.includes(url), imagePreview));
    const zipReady = page.waitForEvent('download');
    await attachmentPanel.getByRole('button', { name: 'Download all (ZIP)' }).click();
    const zip = await zipReady;
    await focused('[data-a=c-attachment-zip]');
    assert.match(zip.suggestedFilename(), /\.zip$/);
    const entries = storedZipEntries(fs.readFileSync(await zip.path()));
    assert.deepEqual([...entries.keys()], [pdfName, jpgName]);
    for (const file of sampleAttachments.slice(0, 2)) assert.deepEqual(entries.get(file.name), Buffer.from(file.binary, 'base64'));
    await attachmentPanel.getByText(/2 files could not be loaded/).waitFor();
    assert.equal(await errorsInAttachments.count(), 2);
    assert.equal(await attachmentPanel.locator('.attachment-entry').filter({ hasText: 'Removed sample' }).getByRole('alert').count(), 1);
    await pdfButton.click();
    await attachmentFrame.waitFor();
    const lastPreview = await attachmentFrame.getAttribute('src');
    await route('#/course/200111/due');
    await page.getByRole('button', { name: /^Mark done:/ }).click();
    assert.ok(await page.evaluate((url) => fixture.revoked.includes(url), lastPreview));
    await page.getByRole('button', { name: /^Done:/ }).waitFor();
    await focused('[data-a=c-done][aria-pressed=true]');
    await checkView('due');
    await page.getByRole('link', { name: 'Grades', exact: true }).click();
    await page.getByRole('heading', { name: 'No grades released yet' }).waitFor();
    await route('#/course/200112/grades');
    await page.getByRole('heading', { name: 'Grades aren’t available here' }).waitFor();
    assert.equal(await page.locator('.tabs a[href$="/grades"]').count(), 0);
    await route('#/course/200120/content');
    await page.getByRole('link', { name: 'Grades · 2 new', exact: true }).click();
    await page.getByText('Worksheet A', { exact: true }).waitFor();
    assert.match(await page.locator('.grades-final').textContent(), /Not released/);
    assert.match(await page.locator('tr').filter({ hasText: 'Worksheet A' }).textContent(), /Points 4 \/ 5/);
    assert.doesNotMatch(await page.locator('tr').filter({ hasText: 'Worksheet B' }).textContent(), /Points|Weight/);
    assert.equal(await page.getByText('Unreleased title').count(), 0);
    assert.equal(await page.locator('.grades-table .pill').count(), 0);
    await page.getByRole('button', { name: /^Feedback for/ }).click();
    await page.getByText('Good explanation.').waitFor();
    assert.equal(await page.locator('.grade-feedback script').count(), 0);
    await page.evaluate(() => {
      fixture.advance(31 * 60 * 1000);
      fixture.responses['/d2l/api/le/1.100/200120/grades/values/myGradeValues/'].push({
        GradeObjectIdentifier: '203', GradeObjectName: 'Worksheet C', DisplayedGrade: 'Complete', ReleasedDate: '2026-11-30T06:15:00Z',
      });
    });
    await route('#/course/200120/content');
    await page.getByRole('link', { name: 'Grades · 2 new', exact: true }).click();
    await page.locator('tr').filter({ hasText: 'Worksheet C' }).getByText('New', { exact: true }).waitFor();
    await checkView('grades');
    await route('#/course/200120/content');
    await page.getByRole('link', { name: 'Grades · 2 new', exact: true }).waitFor();
    await nav('#/calendar').click();
    await page.getByRole('region', { name: 'Month', exact: true }).waitFor();
    assert.equal(await page.locator('.cal-day[tabindex="0"]').count(), 1);
    await page.locator('.cal-day[tabindex="0"]').press('ArrowRight');
    await focused('.cal-day[tabindex="0"][aria-pressed=true]');
    const ranges = (title) => page.locator('.cal-range').filter({ hasText: title });
    const longQuiz = ranges('Wellbeing review quiz');
    assert.equal(await longQuiz.count(), 3);
    assert.deepEqual(await longQuiz.evaluateAll((bars) => bars.map((bar) => bar.style.gridColumn)), ['3 / 8', '1 / 8', '1 / 4']);
    assert.equal(await page.locator('.cal-day .cal-chip').filter({ hasText: 'Wellbeing review quiz' }).count(), 0);
    await page.getByRole('button', { name: /10 November.*Wellbeing review quiz/ }).click();
    await page.getByRole('region', { name: 'Selected day' }).getByText('Wed 4 Nov 17:00 – Wed 18 Nov 23:59').waitFor();
    const novemberDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download .ics' }).click();
    const novemberICS = fs.readFileSync(await (await novemberDownload).path(), 'utf8');
    assert.equal(novemberICS.match(/SUMMARY:Wellbeing review quiz/g).length, 1);
    await page.getByRole('button', { name: /1 December.*Practice quiz/ }).click();
    await page.getByRole('region', { name: 'Selected day' }).getByText('Practice quiz').waitFor();
    const calendarSuggestions = page.getByRole('region', { name: 'Found in announcements' });
    await calendarSuggestions.getByText('Matched "this Friday, 2pm"', { exact: true }).waitFor();
    await calendarSuggestions.getByText(/Week of Mon 23 Nov/).waitFor();
    const rangeSuggestion = calendarSuggestions.locator('.cal-suggestion').filter({ hasText: 'Sample Assessment' });
    await rangeSuggestion.getByRole('button', { name: /^Add / }).click();
    await page.getByRole('button', { name: /^Added / }).waitFor();
    await focused('[data-a=cal-add][aria-disabled=true]');
    await page.reload();
    await page.getByRole('button', { name: /^Added / }).waitFor();
    const added = page.getByRole('button', { name: /30 November.*Sample Assessment/ });
    await added.waitFor();
    assert.equal(await ranges('Sample Assessment').count(), 1);
    const overlapping = page.locator('.cal-week-row').filter({ has: added }).locator('.cal-range');
    assert.deepEqual(await overlapping.evaluateAll((bars) => bars.map((bar) => bar.style.gridRow)), ['1', '2']);
    await checkView('calendar-range-bars');
    await calendarSuggestions.locator('.cal-suggestion').filter({ hasText: 'Sample lab report' }).getByText(/Mon 30 Nov · 23:59/).waitFor();
    await checkView('calendar-single-dates');
    await checkView('calendar-month');
    await page.getByRole('button', { name: 'Next month' }).click();
    await heading('December 2026');
    const monthExport = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download .ics' }).click();
    const decemberMonthICS = fs.readFileSync(await (await monthExport).path(), 'utf8');
    await page.getByRole('button', { name: 'Agenda', exact: true }).click();
    await page.getByRole('region', { name: 'Agenda', exact: true }).getByText('Practice quiz').waitFor();
    await checkView('calendar-agenda');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download .ics' }).click();
    const ics = fs.readFileSync(await (await download).path(), 'utf8');
    const eventsOnly = (calendar) => calendar.replace(/^DTSTAMP:.*\r\n/gm, '');
    assert.equal(eventsOnly(ics), eventsOnly(decemberMonthICS), 'Month and Agenda export the same December events');
    assert.match(ics, /DTSTART;VALUE=DATE:20261130\r\nDTEND;VALUE=DATE:20261205/);
    assert.match(ics, /SUMMARY:Assignment 1/);
    await page.getByRole('button', { name: 'Next month' }).click();
    await heading('January 2027');
    assert.equal(await page.getByRole('button', { name: 'Download .ics' }).isDisabled(), true);
    await nav('#/').click();
    await heading('Good afternoon, Alex');
    const assessments = page.getByRole('region', { name: 'Next assessment' });
    await assessments.getByRole('link', { name: /Sample Assessment.*From an announcement/ }).waitFor();
    assert.equal(await assessments.getByRole('link', { name: /Sample Assessment/ }).getAttribute('href'), '#/course/200112/news/13');
    await checkView('home-assessments');
    const fetchCount = () => page.evaluate(() => fixture.calls.length);
    const beforeSearch = await fetchCount();
    await page.keyboard.press('Control+k');
    const search = page.getByRole('combobox', { name: 'Search saved course data' });
    await search.fill('lab sheet');
    const attachmentHit = page.getByRole('option', { name: /Synthetic lab sheet/ });
    await attachmentHit.waitFor();
    assert.equal(await attachmentHit.getAttribute('href'), '#/course/200120/news/11');
    assert.equal(await fetchCount(), beforeSearch);
    await search.fill('no matching fixture text');
    assert.equal(await search.getAttribute('aria-expanded'), 'false');
    assert.equal(await search.getAttribute('aria-activedescendant'), null);
    await search.fill('undated');
    const undated = page.getByRole('option', { name: /Undated quiz/ });
    await undated.waitFor();
    await search.fill('practice quiz');
    await page.getByRole('option', { name: /Practice quiz/ }).waitFor();
    assert.equal(await page.getByRole('option', { name: /Practice quiz/ }).count(), 1);
    const popupReady = page.waitForEvent('popup');
    await search.press('Control+Enter');
    const popup = await popupReady;
    await popup.waitForLoadState();
    assert.match(popup.url(), /quiz_summary\.d2l\?qi=77&ou=200111$/);
    await popup.close();
    assert.deepEqual(external.splice(0), ['https://lightspace.test/d2l/lms/quizzing/user/quiz_summary.d2l?qi=77&ou=200111']);
    await page.getByRole('button', { name: 'All semesters' }).click();
    const load = page.getByRole('button', { name: /Load Not in a semester/ });
    await load.waitFor();
    await search.fill('test');
    await page.getByRole('option', { name: /Sample practice test guide/ }).waitFor();
    assert.equal(await fetchCount(), beforeSearch);
    await checkView('search');
    await load.click();
    await load.waitFor({ state: 'hidden' });
    await page.waitForFunction((count) => fixture.calls.length > count, beforeSearch);
    await search.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    const searchButton = page.getByRole('button', { name: 'Search', exact: true });
    await searchButton.click();
    await search.fill('laptop');
    await page.getByRole('option', { name: /Sample practice test guide/ }).locator('mark').filter({ hasText: 'laptop' }).waitFor();
    await search.press('Escape');
    await page.waitForFunction(() => document.activeElement.matches('[data-a=search]'));
    await page.keyboard.press('/');
    await search.fill('week');
    await page.getByRole('option', { name: /Week 6/ }).first().waitFor();
    const first = await search.getAttribute('aria-activedescendant');
    await search.press('ArrowDown');
    assert.notEqual(await search.getAttribute('aria-activedescendant'), first);
    const selected = page.locator('#search-results [aria-selected=true]');
    const destination = await selected.getAttribute('href');
    await search.press('Enter');
    await page.waitForURL('**' + destination);
    await focused('main h1');
    await page.keyboard.press('Control+k');
    await search.fill('lab sheet');
    await attachmentHit.click();
    await page.waitForURL('**#/course/200120/news/11');
    await attachmentPanel.waitFor();
    await focused('main h1');
    await page.keyboard.press('Control+k');
    await search.waitFor();
    await page.goBack();
    await search.waitFor({ state: 'hidden' });
    await focused('main h1');
    await route('#/course/200120/content');
    await page.locator('#c-filter').waitFor();
    await page.keyboard.press('/');
    await page.waitForFunction(() => document.activeElement.id === 'c-filter');
    await page.keyboard.press('Control+k');
    await page.getByRole('button', { name: 'This course' }).click();
    await search.fill('undated');
    await undated.waitFor();
    await search.press('Enter');
    await page.waitForURL('**#/course/200120');
    await nav('#/courses').click(); await heading('All courses');
    const options = (name) => page.getByRole('button', { name: 'Options for ' + name });
    const courses = () => page.locator('.side a[href^="#/course/"]');
    assert.equal(await courses().first().getAttribute('href'), '#/course/200111');
    const findCourse = page.getByRole('searchbox', { name: 'Find a course' });
    await findCourse.fill('AB1C51');
    assert.equal(await page.locator('.manage-card').count(), 1);
    await findCourse.fill('');
    assert.equal(await page.locator('.manage-group[data-sem=other]').getAttribute('open'), null);
    await options('Data Analysis').click();
    await checkView('all-courses');
    await page.getByRole('menuitem', { name: 'Pin to top of sidebar' }).click();
    await page.waitForFunction(() => document.querySelector('.side a[href^="#/course/"]').hash === '#/course/200120');
    await options('Data Analysis').click();
    await page.getByRole('menuitem', { name: 'Unpin from sidebar' }).click();
    await options('Problem Solving with Calculus').click();
    await page.getByRole('menuitem', { name: 'Pin to top of sidebar' }).click();
    await page.waitForFunction(() => document.querySelector('.side a[href^="#/course/"]').hash === '#/course/200111');
    await options('Problem Solving with Calculus').click();
    await page.getByRole('menuitemradio', { name: /Semester 1/ }).click();
    await page.locator('.manage-group[data-sem="26S1"] .manage-card[data-course="200111"]').waitFor();
    assert.equal(await courses().filter({ hasText: 'Problem Solving with Calculus' }).count(), 0);
    await nav('#/').click();
    await page.locator('.card').filter({ hasText: 'Data Analysis' }).waitFor();
    await page.locator('.card[href^="#/course/200111"]').waitFor({ state: 'detached' });
    await page.locator('section[aria-labelledby=due] .due').filter({ hasText: 'Assignment 1' }).waitFor({ state: 'detached' });
    await page.locator('.sem > button').click();
    await page.locator('#semester-options').getByRole('button', { name: /Semester 1/ }).click();
    await page.locator('.card').filter({ hasText: 'Problem Solving with Calculus' }).waitFor();
    await page.locator('section[aria-labelledby=due] .due').filter({ hasText: 'Assignment 1' }).waitFor();
    await nav('#/courses').click();
    await options('Problem Solving with Calculus').click();
    await page.getByRole('menuitem', { name: 'Hide from Lightspace' }).click();
    await page.getByRole('button', { name: 'Show Problem Solving with Calculus' }).waitFor();
    assert.equal(await courses().filter({ hasText: 'Problem Solving with Calculus' }).count(), 0);
    assert.equal(hash(), '#/courses');
    await page.reload(); await heading('All courses');
    const movedCard = page.locator('.manage-group[data-sem="26S1"] .manage-card[data-course="200111"]');
    await movedCard.getByRole('button', { name: 'Show Problem Solving with Calculus' }).click();
    await page.waitForFunction(() => !document.querySelector('.manage-card[data-course="200111"]').classList.contains('is-hidden'));
    await page.locator('.sem > button').click();
    await page.locator('#semester-options').getByRole('button', { name: /Semester 1/ }).click();
    await page.waitForFunction(() => document.querySelector('.side a[href^="#/course/"]').hash === '#/course/200111');
    await nav('#/').click();
    await page.locator('.card').filter({ hasText: 'Problem Solving with Calculus' }).waitFor();
    await nav('#/settings').click(); await heading('Settings');
    const nameField = page.getByRole('textbox', { name: 'What should Lightspace call you?' });
    const manual = page.getByRole('radio', { name: /Only on Refresh/ });
    const visit = page.getByRole('radio', { name: /Every visit/ });
    const defaultMode = page.getByRole('radio', { name: /When older than 15 minutes/ });
    const settingsSync = page.getByRole('region', { name: 'Sync', exact: true });
    const clear = page.getByRole('button', { name: 'Clear and re-sync' });
    const reset = page.getByRole('button', { name: 'Reset preferences' });
    const cancel = page.getByRole('button', { name: 'Cancel', exact: true });
    const btnRefresh = page.locator('.side').getByRole('button', { name: 'Refresh' });
    const singleKeys = page.getByRole('checkbox', { name: /Single-key shortcuts/ });
    await singleKeys.uncheck();
    await page.waitForFunction(async () => (await fixture.stored('pref:singleKeyShortcuts'))?.v === false);
    await page.keyboard.press('/');
    assert.equal(await search.isVisible(), false);
    await page.keyboard.press('Control+k');
    await search.waitFor();
    await search.press('Escape');
    await singleKeys.check();
    const saveName = async (name) => {
      await nameField.fill(name);
      await page.getByRole('button', { name: 'Save name' }).click();
      await page.getByText('Saved', { exact: true }).waitFor();
    };
    await saveName('Alex Example');
    await checkView('settings-top');
    await page.getByRole('region', { name: 'Data on this device' }).scrollIntoViewIfNeeded();
    await checkView('settings-bottom');
    await page.getByRole('combobox', { name: 'Semester for Electronic Circuit Analysis' }).selectOption('26S1');
    await page.waitForFunction(async () => (await fixture.stored('pref:semOverrides'))?.v[200112] === '26S1');
    await page.getByRole('checkbox', { name: 'Hide Electronic Circuit Analysis' }).check();
    await page.waitForFunction(async () => (await fixture.stored('pref:hiddenCourses'))?.v.includes(200112));
    await visit.check();
    await page.waitForFunction(async () => (await fixture.stored('pref:syncFrequency'))?.v === 'visit');
    await page.reload(); await heading('Settings');
    assert.equal(await visit.isChecked(), true);
    assert.equal(await nameField.inputValue(), 'Alex Example');
    assert.equal(await page.getByRole('combobox', { name: 'Semester for Electronic Circuit Analysis' }).inputValue(), '26S1');
    assert.equal(await page.getByRole('checkbox', { name: 'Hide Electronic Circuit Analysis' }).isChecked(), true);
    await page.waitForFunction(() => fixture.updates.includes('courses'));
    await nav('#/').click(); await heading('Good afternoon, Alex Example');
    const courseCalls = () => page.evaluate(() => fixture.calls.filter(({ url }) => url.includes('/enrollments/')).length);
    await page.waitForFunction(() => fixture.updates.filter((key) => key === 'courses').length >= 2);
    const visitCalls = await courseCalls();
    assert.equal(visitCalls, 2);
    await page.getByRole('button', { name: /Sample practice test guide/ }).click();
    await page.getByRole('link', { name: /Read .* in full/ }).waitFor();
    await nav('#/settings').click(); await heading('Settings');
    await page.waitForFunction((n) => fixture.calls.filter(({ url }) => url.includes('/enrollments/')).length > n, visitCalls);
    assert.equal(await courseCalls(), visitCalls + 1);
    await defaultMode.check();
    await page.waitForFunction(async () => (await fixture.stored('pref:syncFrequency'))?.v === 'stale');
    await page.reload(); await heading('Settings');
    assert.equal(await defaultMode.isChecked(), true);
    const newsPath = '/d2l/api/le/1.100/200120/news/';
    const marker = 'Fresh notes after clearing';
    await page.evaluate(({ newsPath }) => {
      fixture.advance(16 * 60000);
      fixture.releaseOld = fixture.holdNext(newsPath);
      fixture.responses[newsPath] = [{ Id: 15, Title: 'Obsolete pending notes', Body: { Text: '' }, StartDate: '2026-11-30T06:00:00Z' }];
    }, { newsPath });
    await nav('#/').click(); await heading('Good afternoon, Alex Example');
    await page.waitForFunction((url) => fixture.calls.some((call) => call.url === url), newsPath);
    await nav('#/settings').click(); await heading('Settings');
    await page.evaluate(({ newsPath, marker }) => {
      fixture.responses[newsPath] = [{ Id: 16, Title: marker, Body: { Text: '' }, StartDate: '2026-11-30T06:00:00Z' }];
      return fixture.cache.setRec('keep:this', true);
    }, { newsPath, marker });
    await clear.click();
    await settingsSync.getByText(/Last full sync/).waitFor();
    await page.evaluate(() => fixture.releaseOld());
    await nav('#/').click(); await heading('Good afternoon, Alex Example');
    await page.getByRole('button', { name: new RegExp(marker) }).waitFor();
    assert.equal(await page.getByText('Obsolete pending notes').count(), 0);
    assert.equal(await page.evaluate(async () => (await fixture.cache.getRec('keep:this')).v), true);
    assert.equal(await page.evaluate(() => fixture.cache.getRec('grades:200120')), null);
    await nav('#/settings').click(); await heading('Settings');
    await manual.check();
    await page.waitForFunction(async () => (await fixture.stored('pref:syncFrequency'))?.v === 'manual');
    await page.reload(); await heading('Settings');
    assert.equal(await manual.isChecked(), true);
    assert.equal(await fetchCount(), 0);
    await route('#/course/200120/content');
    await page.locator('#c-filter').waitFor();
    assert.equal(await fetchCount(), 0);
    await btnRefresh.click(); await page.getByRole('link', { name: 'Grades · 2 new', exact: true }).waitFor();
    await page.waitForFunction(() => document.querySelector('.side [data-a=refresh]').getAttribute('aria-disabled') === 'false');
    await focused('.side [data-a=refresh]');
    const gradeCalls = () => page.evaluate(() => fixture.calls.filter(({ url }) => url.includes('/grades/')).length);
    const firstGradeCalls = await gradeCalls();
    assert.equal(firstGradeCalls, 4);
    const beforeRefresh = await fetchCount();
    await page.evaluate(() => fixture.advance(5 * 60000));
    await btnRefresh.click();
    await page.waitForFunction((n) => fixture.calls.length > n && document.querySelector('.side [data-a=refresh]').getAttribute('aria-disabled') === 'false', beforeRefresh);
    assert.equal(await gradeCalls(), firstGradeCalls);
    await nav('#/settings').click(); await heading('Settings');
    await page.getByRole('button', { name: 'Sync everything now' }).click();
    await settingsSync.getByText(/Last full sync.*5 courses/).waitFor();
    assert.equal(await gradeCalls(), firstGradeCalls);
    await reset.click(); await cancel.click();
    assert.equal(await nameField.inputValue(), 'Alex Example');
    assert.equal(await manual.isChecked(), true);
    await reset.click(); await page.getByRole('button', { name: 'Reset now' }).click();
    await page.getByText('Preferences reset.').waitFor();
    assert.equal(await nameField.inputValue(), '');
    assert.equal(await defaultMode.isChecked(), true);
    assert.ok(await page.evaluate(() => fixture.cache.getRec('courses')));
    assert.equal(await page.evaluate(() => fixture.cache.getRec('pref:semOverrides')), null);
    await nav('#/').click(); await heading('Good afternoon, Alex');
    const dotColor = async (selector) => {
      const color = await page.waitForFunction((selector) => {
        const dot = document.querySelector(selector);
        return dot && getComputedStyle(dot).backgroundColor;
      }, selector);
      return color.jsonValue();
    };
    const sidebarDot = '.side a[href="#/course/200111"] .dot';
    const homeDot = '.card[href^="#/course/200111"] .dot';
    const courseDot = '.manage-card[data-course="200111"] .dot';
    const calendarDot = '.cal-day[data-k="2026-12-16"] .cal-chip.deadline .dot';
    const originalColor = await dotColor(sidebarDot);
    assert.equal(await dotColor(homeDot), originalColor);
    await nav('#/calendar').click();
    await page.getByRole('button', { name: 'Today', exact: true }).click();
    await page.getByRole('button', { name: 'Next month' }).click();
    const assignmentChip = page.locator('.cal-chip.deadline[title="Assignment 1"]');
    await assignmentChip.waitFor();
    assert.equal(await dotColor(calendarDot), originalColor);
    await nav('#/courses').click();
    assert.equal(await dotColor(courseDot), originalColor);
    await options('Problem Solving with Calculus').click();
    await page.getByRole('menuitemradio', { name: /Semester 1/ }).click();
    await page.locator('.manage-group[data-sem="26S1"] .manage-card[data-course="200111"]').waitFor();
    const movedColor = await dotColor(courseDot);
    assert.notEqual(movedColor, originalColor);
    await page.reload(); await heading('All courses');
    assert.equal(await dotColor(courseDot), movedColor);
    await page.locator('.sem > button').click();
    await page.locator('#semester-options').getByRole('button', { name: /Semester 1/ }).click();
    assert.equal(await dotColor(sidebarDot), movedColor);
    await nav('#/calendar').click();
    await page.getByRole('button', { name: 'Next month' }).click();
    await assignmentChip.waitFor();
    assert.equal(await dotColor(calendarDot), movedColor);
    await checkView('course-colours');
    await nav('#/').click();
    assert.equal(await dotColor(homeDot), movedColor);
    await route('#/course/200111/content');
    assert.equal(await dotColor('.ch-title .dot'), movedColor);
    await page.evaluate(() => fixture.cache.remove((key) => key === 'pref:lastVisit'));
    await page.goto(harness + '?summary=1#/');
    await heading('Good afternoon, Alex');
    const visitStrip = page.getByRole('region', { name: 'Since you were last here' });
    assert.equal(await visitStrip.count(), 0);
    await nav('#/settings').click(); await heading('Settings');
    assert.equal(await page.evaluate(() => fixture.cache.getRec('pref:lastVisit')), null);
    await nav('#/').click(); await heading('Good afternoon, Alex');
    await page.evaluate(() => fixture.advance(6000));
    await nav('#/settings').click(); await heading('Settings');
    await page.waitForFunction(async () => !!(await fixture.stored('pref:lastVisit')));
    const baseline = await page.evaluate(async () => (await fixture.stored('pref:lastVisit')).v);
    await page.evaluate(async () => {
      fixture.advance(60000);
      const news = (await fixture.cache.getRec('news:200120')).v;
      await fixture.cache.setRec('news:200120', [...news, { id: 91, ou: 200120, title: 'New sample notice', at: new Date().toISOString(), text: 'Check the course.' }]);
      const tree = (await fixture.cache.getRec('toc:200120')).v;
      tree[0].children.push({ kind: 'file', id: 919, title: 'Summary handout', modified: new Date().toISOString(),
        url: '/content/enforced/da/Summary.pdf', href: '/content/enforced/da/Summary.pdf', ext: 'pdf', path: [tree[0].title], ou: 200120 });
      await fixture.cache.setRec('toc:200120', tree);
      const key = 'deadlines:26S2:200112,200120';
      const deadlines = (await fixture.cache.getRec(key)).v;
      await fixture.cache.setRec(key, [...deadlines, { kind: 'assignment', role: 'due', ou: 200120, title: 'New sample deadline',
        day: '2026-12-25', at: '2026-12-25T06:00:00Z', href: '/d2l/home/200120' }]);
      await fixture.cache.setRec('grades:200120', { available: true, rows: [{ id: '92', title: 'New grade', released: new Date().toISOString() }] });
    });
    const beforeSummaryGrades = await gradeCalls();
    await nav('#/').click();
    await visitStrip.getByRole('link', { name: '1 announcement' }).waitFor();
    for (const label of ['1 file', '1 new deadline', '1 grade', '2 feedback items']) {
      await visitStrip.getByRole('link', { name: label, exact: true }).waitFor();
    }
    assert.equal(await visitStrip.getByRole('link', { name: '1 grade' }).getAttribute('href'), '#/course/200120/grades');
    assert.equal(await gradeCalls(), beforeSummaryGrades);
    await checkView('home-visit-summary');
    await visitStrip.getByRole('button', { name: 'Dismiss' }).click();
    await visitStrip.waitFor({ state: 'hidden' });
    const savedVisit = await page.evaluate(async () => (await fixture.stored('pref:lastVisit')).v);
    assert.ok(savedVisit.at > baseline.at);
    assert.ok(savedVisit.gradeIds[200120].includes('92'));
    await saveColdManualMode(context, harness);
    assert.deepEqual(errors, []);
    assert.ok(consoleMessages.every((message) => !message.includes('Show the formula in your working.')));
    assert.deepEqual(external, []);
    console.log('Smoke passed: routing, focus and keyboard controls, target sizes, course views and downloads, attachment previews, Calendar, offline Search, Settings with IndexedDB and cross-screen course colours.');
  } finally { await browser.close(); }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
