const fs = require('node:fs');
const path = require('node:path');
const { R } = require('./fixtures.js');

function buildHarness() {
  const sources = ['core', 'data', 'kit', 'brand', 'attachments', 'course', 'calendar', 'search', 'courses', 'settings', 'ui'];
  const src = sources.map((name) => fs.readFileSync(path.join(__dirname, '..', 'src', name + '.js'), 'utf8')).join('\n');
  const seed = JSON.stringify(R).replace(/</g, '\\u003c');
  const scripts = [
    `const NOW='2026-11-30T06:00:00.000Z';
    const RealDate = Date;
    let fixtureTime = RealDate.parse(NOW);
    window.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [fixtureTime])); }
      static now() { return fixtureTime; }
    };
    const R = ${seed};
    const held = new Map();
    window.fixture = { responses: R, calls: [], revoked: [], advance: (ms) => { fixtureTime += ms; },
      holdNext(url) {
        let resolve;
        const promise = new Promise((done) => { resolve = done; });
        held.set(url, promise);
        return resolve;
      } };
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (url) => { fixture.revoked.push(url); revoke(url); };
    window.fetch = async (url, options = {}) => {
      url = String(url);
      const method = options.method || 'GET';
      window.fixture.calls.push({ url, method });
      if (method === 'GET' && url.startsWith('/content/enforced/')) return new Response('Synthetic file');
      if (method !== 'GET' || !url.startsWith('/d2l/api/')) throw new Error('Unexpected fixture request: ' + method + ' ' + url);
      const fault = window.fixture.fault?.(url); // 'offline', 'hang' (never answers) or an HTTP status
      if (fault === 'hang') return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason)));
      if (fault === 'offline') throw new TypeError('Failed to fetch');
      let data = fault ? { statusCode: fault } : R[url];
      if (data === undefined) {
        const ids = url.split('orgUnitIdsCSV=')[1]?.split('&')[0]?.split(',');
        const forCourses = (feed) => ({ Objects: R[feed].Objects.filter((row) => ids?.includes(String(row.OrgUnitId))), Next: null });
        if (url.includes('/updates/myUpdates')) data = R.updates;
        else if (url.includes('/content/myItems/due/')) data = forCourses('myItemsDue');
        else if (url.includes('/calendar/events/myEvents/')) data = forCourses('calendar');
        else if (/\\/(dropbox\\/folders|quizzes)\\/$/.test(url)) data = [];
      }
      const status = data === undefined ? 404 : data?.statusCode || 200;
      const snapshot = JSON.stringify(data ?? {});
      const gate = held.get(url);
      held.delete(url);
      if (gate) await gate;
      if (data?.binary) {
        const bytes = Uint8Array.from(atob(data.binary), (ch) => ch.charCodeAt(0));
        return new Response(bytes, { status, headers: {
          'Content-Type': data.mime, 'Content-Disposition': 'attachment', 'Content-Length': String(bytes.length),
        } });
      }
      return { ok: status === 200, status, redirected: false, url,
        headers: { get: () => 'application/json' },
        json: async () => JSON.parse(snapshot) };
    };`,
    src, "fixture.cache = Data.Cache; fixture.stored = (key) => new Promise((resolve) => { const rq = indexedDB.open('satchel', 1); rq.onerror = () => resolve(null); rq.onsuccess = () => { try { const g = rq.result.transaction('kv').objectStore('kv').get(key); g.onsuccess = () => { rq.result.close(); resolve(g.result || null); }; g.onerror = () => { rq.result.close(); resolve(null); }; } catch { rq.result.close(); resolve(null); } }; }); fixture.updates = []; window.addEventListener('lightspace:update', (e) => fixture.updates.push(e.detail.key)); UI.mount(document.getElementById('r'));",
  ].join('\n');
  const file = path.join(__dirname, 'harness.html');
  const draft = `${file}.${process.pid}`; // written aside, then moved, so runs side by side never read half a file
  fs.writeFileSync(draft, '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Lightspace harness</title></head>'
    + '<body><div id="r"></div><script>' + scripts + '</script></body></html>');
  fs.renameSync(draft, file);
  return file;
}

if (require.main === module) buildHarness();
module.exports = { buildHarness };
