// Regenerates docs/screenshots/*.png from made-up data (run: npm run screenshots).
// Nothing here is real: courses are 2001xx, codes AB1C5x, and the student is "Alex".
const fs = require('node:fs');
const path = require('node:path');
const { R, sampleAttachments } = require('../test/fixtures.js');
const { launch } = require('../test/browser.js');

const LE = '/d2l/api/le/1.100/';
const out = path.resolve(process.argv[2] || path.join(__dirname, '..', 'docs', 'screenshots'));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
let nextId = 10000;

const courses = [
  { id: 200111, code: 'AB1C51', name: 'PROBLEM SOLVING WITH CALCULUS', topics: ['Limits', 'Derivatives', 'Chain Rule', 'Related Rates', 'Curve Sketching', 'Optimisation', 'Integration', 'Substitution', 'Areas', 'Revision'] },
  { id: 200112, code: 'AB1C52', name: 'ELECTRONIC CIRCUIT ANALYSIS', weekly: false, topics: ['Number Systems', 'Logic Gates', 'Boolean Algebra', 'Karnaugh Maps', 'Combinational Logic', 'Flip-Flops', 'Counters'] },
  { id: 200113, code: 'AB1C53', name: 'PRODUCT DESIGN', topics: ['Sketching', 'Constraints', 'Part Modelling', 'Assemblies', 'Drawings', 'Tolerances', '3D Printing', 'Testing', 'Iteration', 'Showcase'] },
  { id: 200114, code: 'AB1C54', name: 'IOT PROTOTYPING', topics: ['Microcontrollers', 'Digital Inputs', 'Analogue Sensors', 'Displays', 'Serial and I2C', 'Wi-Fi', 'Sending Sensor Data', 'Dashboards', 'Power', 'Demo'] },
  { id: 200120, code: 'AB1C55', name: 'DATA ANALYSIS', dated: true, topics: ['Introduction', 'Working with Tables', 'Charts', 'Averages and Spread', 'Probability', 'Bigger Datasets', 'Pivot Tables', 'Scatter Plots and Correlation', 'Regression', 'Mini Project'] },
];
const announcements = {
  200111: [['Quiz 2 covers Weeks 4 to 6', 29, 'Quiz 2 is open now and closes on Tuesday at 10am. You can use one page of handwritten notes.'], ['Tutorial 6 solutions uploaded', 25, 'Check your working against the solutions before the next tutorial.']],
  200112: [['Lab test this Friday, 2pm', 30, 'The lab test covers Topics 4 and 5. Bring your breadboard and your lab log.'], ['Lab venue change', 24, 'This week\'s lab moves to the second-floor electronics lab.']],
  200113: [['3D printing slots are open', 28, 'Book one 30-minute slot per team. Export your part as an STL file first.']],
  200114: [['Prototype demo in Week 10', 27, 'Each team has five minutes to demonstrate a working prototype. The demo is assessed.']],
};
const day = (n) => new Date(Date.UTC(2026, 9, 19 + n));
const label = (d) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const file = (ou, title, ext, week) => ({ Identifier: nextId++, Title: title, TypeIdentifier: 'File', Url: `/content/enforced/${ou}/${title}.${ext}`, LastModifiedDate: day(week * 7 - 10).toISOString() });

function demoData() {
  const enrolments = R['/d2l/api/lp/1.64/enrollments/myenrollments/?orgUnitTypeId=3'];
  enrolments.Items = [...courses.map(({ id, code, name }) => ({ OrgUnit: { Id: id, Name: `26S2-${code} - ${name}`, Code: `26S2-${code}` }, Access: { StartDate: '2026-09-18T00:00:00Z', IsActive: true } })),
    ...enrolments.Items.filter((item) => [200138, 200199].includes(item.OrgUnit.Id))];
  for (const { id, topics, weekly = true, dated } of courses) {
    R[LE + id + '/content/toc'] = { Modules: [{ ModuleId: nextId++, Title: 'Learning Content', Topics: [file(id, 'Module Synopsis', 'pdf', 1)],
      Modules: topics.map((topic, i) => ({ ModuleId: nextId++, Modules: [],
        Title: weekly ? `Week ${i + 1}: ${topic}${dated ? ` (${label(day(i * 7))} to ${label(day(i * 7 + 4))})` : ''}` : `Topic ${i + 1}: ${topic}`,
        Topics: [file(id, `${topic} slides`, 'pptx', i + 1), file(id, `${topic} worksheet`, 'pdf', i + 1), file(id, `${topic} data`, 'xlsx', i + 1),
          { Identifier: nextId++, Title: `${topic} recording`, TypeIdentifier: 'Link', Url: '/d2l/x' }] })) }] };
    R[LE + id + '/news/'] = (announcements[id] || []).map(([Title, date, text]) => ({ Id: nextId++, Title, StartDate: `2026-11-${date}T03:00:00Z`, IsPublished: true, Body: { Html: `<p>${text}</p>` } }));
  }
  R[LE + '200120/news/'] = [{ Id: 11, Title: 'Practice test guide', StartDate: '2026-11-29T01:00:00Z', IsPublished: true,
    Body: { Html: '<p>The practice test uses the same layout as the real one.</p><ul><li>Bring your own <b>laptop</b> and charger.</li><li>Finish the Week 7 worksheet first.</li><li>Read the attached lab sheet before you come.</li></ul><p>You will get your results by the end of the week.</p>' },
    Attachments: sampleAttachments.slice(0, 2).map(({ id, binary }, i) => ({ FileId: id, FileName: ['Lab sheet.pdf', 'Seating plan.jpg'][i], Size: Buffer.from(binary, 'base64').length })) },
  { Id: nextId++, Title: 'Week 8 test: what to expect', StartDate: '2026-11-26T01:00:00Z', IsPublished: true, Body: { Html: '<p>The Week 8 test covers scatter plots and correlation.</p>' } },
  { Id: nextId++, Title: 'Mini project groups', StartDate: '2026-11-20T01:00:00Z', IsPublished: true, Body: { Html: '<p>Send your group list by the end of the week.</p>' } }];
  R[LE + '200120/grades/values/myGradeValues/'] = [['201', 'Worksheet 1', 'Satisfactory', 12, 4, 5, '<p>Clear steps. Label your axes next time.</p>'], ['202', 'Quiz 1', '86 %', 12, 43, 50], ['203', 'Chart critique', 'A', 13, 18, 20, '<p>Good choice of chart.</p>']]
    .map(([GradeObjectIdentifier, GradeObjectName, DisplayedGrade, CategoryId, PointsNumerator, PointsDenominator, Html], i) =>
      ({ GradeObjectIdentifier, GradeObjectName, DisplayedGrade, CategoryId, PointsNumerator, PointsDenominator, ReleasedDate: `2026-11-${12 + i * 6}T04:00:00Z`, Comments: { Html } }));
  R[LE + '200120/grades/categories/'] = [{ Id: 12, Name: 'Coursework', DisplayPointsToUsers: true }, { Id: 13, Name: 'Projects', DisplayPointsToUsers: true }];
  R[LE + '200120/grades/'] = [201, 202, 203, 204, 205].map((Id) => ({ Id, CategoryId: Id === 203 ? 13 : 12 }));
  const folder = (ou, Id, Name, DueDate, submitted) => {
    (R[LE + ou + '/dropbox/folders/'] ??= []).push({ Id, Name, DueDate });
    R[`${LE}${ou}/dropbox/folders/${Id}/submissions/mysubmissions/`] = submitted ? [{ Submissions: [{ Id: 1 }] }] : [];
  };
  folder(200112, 601, 'Lab report 3', '2026-12-04T15:59:59Z');
  folder(200114, 611, 'Prototype proposal', '2026-12-02T09:00:00Z', true);
  folder(200113, 621, 'Bracket model and drawing', '2026-12-11T15:59:59Z');
  R.calendar.Objects = R.calendar.Objects.filter((event) => event.OrgUnitId === 200111);
}

const views = [
  ['home', '#/'], ['home-dark', '#/', { dark: true }], ['course', '#/course/200120'], ['news', '#/course/200120/news/11'],
  ['calendar', '#/calendar'], ['grades', '#/course/200120/grades'], ['search', '#/', { query: 'scatter' }],
];

(async () => {
  demoData();
  // Built after demoData() so the page carries the demo data.
  const html = fs.readFileSync(require('../test/harness.js').buildHarness(), 'utf8');
  fs.mkdirSync(out, { recursive: true });
  const browser = await launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  await context.route(/^https?:/, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  const page = await context.newPage();
  await page.goto('https://lightspace.test/d2l/home#/');
  await page.locator('section[aria-labelledby=due] .due').first().waitFor();
  await page.waitForFunction(() => document.querySelector('.side [data-a=refresh]').getAttribute('aria-disabled') === 'false');
  for (const [name, hash, { dark = false, query } = {}] of views) {
    await page.evaluate(([to, on]) => { document.documentElement.toggleAttribute('data-lightspace-dark', on); location.hash = to; }, [hash, dark]);
    await page.waitForTimeout(700);
    if (name === 'grades') await page.locator('[data-a=c-feedback]').first().click();
    if (query) { await page.keyboard.press('Control+k'); await page.keyboard.type(query); await page.waitForTimeout(300); }
    await page.mouse.move(1438, 2);
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(out, name + '.png') });
  }
  await browser.close();
  console.log('wrote', views.length, 'screenshots to', out);
})().catch((error) => { console.error(error); process.exitCode = 1; });
