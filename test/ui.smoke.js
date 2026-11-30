// Headless smoke test of the Home screen with API-shaped fixtures (jsdom from /tmp/t).
const { JSDOM } = require('jsdom');
const fs = require('fs');
const src = ['core', 'data', 'kit', 'course', 'calendar', 'search', 'courses', 'settings', 'ui'].map((f) => fs.readFileSync(`${__dirname}/../src/${f}.js`, 'utf8')).join('\n');
const dom = new JSDOM('<!doctype html><html><head></head><body><div id="r"></div></body></html>', { url: 'https://nyplms.polite.edu.sg/d2l/home?satchel', runScripts: 'outside-only' });
const w = dom.window;
const NOW = '2026-11-30T06:00:00.000Z';
const RealDate = w.Date; class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return RealDate.parse(NOW); } }
w.Date = FakeDate;
const { T, tocDA, R } = require('./fixtures.js');
const calls = [];
w.fetch = async (u) => {
  calls.push(u);
  let body = R[u];
  if (body === undefined) {
    if (u.includes('/updates/myUpdates')) body = R.updates;
    else if (u.includes('/content/myItems/due/')) body = R.myItemsDue;
    else if (u.includes('/calendar/events/myEvents/')) body = R.calendar;
    else if (u.includes('/dropbox/folders/')) body = [];
  }
  if (body === undefined) return { ok: false, status: 404, redirected: false, url: u, headers: { get: () => 'application/json' }, json: async () => ({}) };
  return { ok: true, status: 200, redirected: false, url: u, headers: { get: () => 'application/json; charset=utf-8' }, json: async () => JSON.parse(JSON.stringify(body)) };
};
w.eval(src + '\nwindow.__UI = UI; window.__Data = Data;');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await w.__UI.mount(w.document.getElementById('r'));
  await sleep(600);
  const q = (s) => [...w.document.querySelectorAll(s)];
  const txt = (s) => q(s).map((e) => e.textContent.replace(/\s+/g, ' ').trim());
  console.log('H1:', txt('h1')[0], '| sub:', txt('.top .sub')[0]);
  console.log('semester button:', txt('.sem>button')[0]);
  console.log('sidebar courses:', txt('.crs'));
  console.log('week heading:', txt('#tw')[0]);
  console.log('cards:'); txt('.card').forEach((t) => console.log('  -', t));
  console.log('due:'); txt('.due').forEach((t) => console.log('  -', t)); console.log('  groups:', txt('.grp .lbl'), '| empty:', txt('#due ~ .empty, .panel .empty')[0] || '');
  console.log('news:', txt('.ann'));
  console.log('files panel:', txt('section[aria-labelledby=nf] .empty, .file'));
  console.log('footer:', txt('.foot .row')[0]);
  // interactions: open announcement; switch semester
  q('.ann')[0].click(); await sleep(200);
  console.log('after open news -> body:', txt('.ann-body')[0], '| unread dots:', q('.ann .u[aria-label=Unread]').length);
  q('.sem>button')[0].click(); await sleep(50);
  console.log('menu:', txt('.menu button'));
  q('.menu button')[1].click(); await sleep(400);
  console.log('after switch -> sem:', txt('.sem>button')[0], '| heading:', txt('#tw')[0], '| sub:', txt('.top .sub')[0]);
  // new files: add a file to DA and force refresh
  tocDA.Modules[0].Modules[1].Topics.push(T(802, 'Tut 8 dataset', '/content/enforced/da/Tut 8.xlsx', '2026-11-30T01:00:00Z'));
  q('.menu button, .sem>button')[0].click(); await sleep(50); q('.menu button')[0].click(); await sleep(300);
  q('[data-a=refresh]')[0].click(); await sleep(800);
  console.log('after new upload -> files:', txt('.file'), '| DA badge:', txt('.crs .badge'));
  // ---- course view ----
  w.location.hash = '#/course/200120'; await sleep(500);
  console.log('COURSE title:', txt('.ch-title')[0], '| tabs:', txt('.tabs a'), '| active side:', txt('.crs.on'));
  console.log('tree:', txt('#c-tree .tr'));
  console.log('preview:', txt('#c-preview .pv-title')[0], '|', txt('#c-preview .pv-head .sub').join(' / '), '| buttons:', txt('#c-preview .btn'), '| rows:', txt('#c-preview .mod-list .file'));
  q('#c-preview .mod-list .file')[0].click(); await sleep(400);
  console.log('file selected -> hash:', w.location.hash, '| title:', txt('#c-preview .pv-title')[0], '| iframe:', (q('#c-preview iframe')[0] || {}).src, '| download href:', (q('#c-preview a[download]')[0] || {}).href);
  const ifr = q('#c-preview iframe')[0];
  q('#c-tree .tr')[0].click(); await sleep(300); // collapse/select a module; preview should change
  console.log('after module click -> hash:', w.location.hash, '| expanded rows:', q('#c-tree .tr').length);
  const f = w.document.getElementById('c-filter'); f.value = 'scatter'; f.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(50);
  console.log('filter "scatter":', txt('#c-tree .tr'));
  f.value = ''; f.dispatchEvent(new w.Event('input', { bubbles: true }));
  q('.chip-b').find((b) => b.textContent.startsWith('New')).click(); await sleep(50);
  console.log('chip New:', txt('#c-tree .tr'));
  w.location.hash = '#/course/200120/news'; await sleep(400);
  console.log('NEWS list:', txt('.tree-pane .ann').map((x) => x.slice(0, 60)), '| reader:', txt('#c-ann')[0], '| links in reader:', q('#c-ann a').length, '| scripts in reader:', q('#c-ann script').length);
  w.location.hash = '#/course/200111/due'; await sleep(500);
  console.log('DUE (calculus):', txt('.due-row'), '| sections:', txt('.due-wrap h2.lbl'));
  const doneBtn = q('[data-a=c-done]')[0]; if (doneBtn) { doneBtn.click(); await sleep(300); console.log('after mark done:', txt('[data-a=c-done]')); }
  console.log('sidebar sem while in calc:', txt('.sem>button')[0], '| active:', txt('.crs.on'));
  w.location.hash = '#/'; await sleep(300);
  console.log('back home h1:', txt('h1')[0]);
  const bad = calls.filter((c) => !c.startsWith('/d2l/api/'));
  console.log('API calls:', calls.length, '| non-API calls:', bad);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
