/* Lightspace data layer: D2L API client, IndexedDB cache (stale-while-revalidate) and sync. Needs Core. */
const Data = (() => {
  const V = { le: '1.67', lp: '1.43' };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const emit = (type, detail) => { try { window.dispatchEvent(new CustomEvent('lightspace:' + type, { detail })); } catch { /* not in a browser */ } };

  class ApiError extends Error {
    constructor(status, path, why) { super(`${status} ${why || ''} ${path}`.trim()); this.status = status; this.path = path; this.why = why; }
  }

  // At most N requests in flight, so a full sync never floods Brightspace.
  const limiter = (n) => {
    let active = 0; const q = [];
    const next = () => {
      if (active >= n || !q.length) return;
      active++; const { fn, res, rej } = q.shift();
      fn().then(res, rej).finally(() => { active--; next(); });
    };
    return (fn) => new Promise((res, rej) => { q.push({ fn, res, rej }); next(); });
  };
  const run = limiter(4);
  let signedOut = false;

  const atSignIn = (r) => r.status === 401 || (r.redirected && /login|saml|microsoftonline/i.test(r.url));
  function signedOutError(path) {
    if (!signedOut) { signedOut = true; emit('signedout'); }
    return new ApiError(401, path, 'signed-out');
  }
  /** A temporary failure: the saved copy is still the best answer. (403 and 404 are real answers from Brightspace.) */
  const isOutage = (e) => !(e.status >= 400 && e.status < 500) || [401, 408, 429].includes(e.status);
  const TIMEOUT = 30e3; // a request that never answers must not hold one of the four places for good

  /** GET JSON from Brightspace with the user's session. Retries network errors, 429 and 5xx once. */
  function get(path, { retries = 1 } = {}) {
    return run(async () => {
      for (let i = 0; ; i++) {
        let r;
        try { r = await fetch(path, { credentials: 'include', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT) }); }
        catch (e) { if (i < retries && e.name !== 'TimeoutError') { await sleep(500 * (i + 1)); continue; } throw e.name === 'TimeoutError' ? new ApiError(408, path, 'timeout') : new ApiError(0, path, 'network'); }
        if (atSignIn(r)) throw signedOutError(path);
        if ((r.status === 429 || r.status >= 500) && i < retries) { await sleep(800 * (i + 1)); continue; }
        if (!r.ok) throw new ApiError(r.status, path);
        if (!(r.headers.get('content-type') || '').includes('json')) throw new ApiError(r.status, path, 'not-json');
        if (signedOut) { signedOut = false; emit('signedin'); }
        return r.json();
      }
    });
  }

  const le = (p) => `/d2l/api/le/${V.le}${p}`;
  const lp = (p) => `/d2l/api/lp/${V.lp}${p}`;
  const toPath = (u) => { try { const x = new URL(u, location.origin); return x.pathname + x.search; } catch { return u; } };

  /** Follow D2L "ObjectListPage" paging ({Objects, Next}) */
  async function paged(path, max = 20) {
    const out = []; let url = path;
    for (let i = 0; url && i < max; i++) {
      const j = await get(url);
      if (Array.isArray(j)) return out.concat(j);
      out.push(...(j.Objects || []));
      url = j.Next ? toPath(j.Next) : null;
    }
    return out;
  }

  let inited = null;
  function init() {
    if (!inited) inited = (async () => {
      try {
        for (const x of await get('/d2l/api/versions/')) {
          if (x.ProductCode === 'le') V.le = x.LatestVersion;
          if (x.ProductCode === 'lp') V.lp = x.LatestVersion;
        }
      } catch (e) { inited = null; if (e.status === 401) throw e; /* use the defaults now, ask again next time */ }
    })();
    return inited;
  }

  // ---------- cache ----------
  const Cache = (() => {
    const mem = new Map();
    let memoryOnly = false, dbp = null, clearing = Promise.resolve(), generation = 0;
    const db = () => {
      if (memoryOnly || typeof indexedDB === 'undefined') return Promise.resolve(null);
      if (!dbp) dbp = new Promise((res) => {
        try {
          const rq = indexedDB.open('satchel', 1);
          rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
          rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null);
        } catch { res(null); }
      });
      return dbp;
    };
    async function getRec(k) {
      const started = generation;
      await clearing;
      if (started !== generation) return getRec(k);
      if (mem.has(k)) return mem.get(k);
      const d = await db(); if (!d) return null;
      const record = await new Promise((res) => {
        try {
          const rq = d.transaction('kv').objectStore('kv').get(k);
          rq.onsuccess = () => res(rq.result || null);
          rq.onerror = () => res(null);
        } catch { res(null); }
      });
      if (started !== generation) return getRec(k);
      if (mem.has(k)) return mem.get(k);
      if (record) mem.set(k, record);
      return record;
    }
    async function setRec(k, v, current = () => true, notes = {}) {
      const d = await db();
      await clearing;
      if (!current()) return null;
      const rec = { v, at: Date.now(), ...notes }; mem.set(k, rec);
      if (!d) return rec;
      await new Promise((res) => {
        try { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put(rec, k); tx.oncomplete = tx.onerror = tx.onabort = res; } catch { res(); }
      });
      return rec;
    }
    /** Read, change and write one record in a single transaction, so two open tabs can't undo each other's changes. */
    async function update(k, change) {
      const d = await db();
      await clearing;
      let rec = null;
      const next = (old) => { rec = { v: change(old ? old.v : undefined), at: Date.now() }; return rec; };
      if (d) await new Promise((res) => {
        try {
          const tx = d.transaction('kv', 'readwrite'), store = tx.objectStore('kv'), rq = store.get(k);
          rq.onsuccess = () => store.put(next(rq.result), k);
          tx.oncomplete = tx.onerror = tx.onabort = res;
        } catch { res(); }
      });
      if (!rec) next(mem.get(k));
      mem.set(k, rec);
      return rec;
    }
    const forget = (k) => mem.delete(k);
    function remove(matches) {
      generation++;
      const task = clearing.then(async () => {
        for (const key of mem.keys()) if (matches(key)) mem.delete(key);
        const d = await db();
        if (!d) return;
        await new Promise((resolve, reject) => {
          const tx = d.transaction('kv', 'readwrite'), store = tx.objectStore('kv');
          tx.oncomplete = resolve;
          tx.onabort = () => reject(tx.error || new Error('Could not clear saved data'));
          const req = store.openKeyCursor();
          req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) return;
            if (matches(cursor.primaryKey)) store.delete(cursor.primaryKey);
            cursor.continue();
          };
        });
      });
      clearing = task.catch(() => {});
      return task;
    }
    return { getRec, setRec, update, forget, remove, setMemoryOnly: (b) => { memoryOnly = !!b; } };
  })();

  const MIN = 60e3;
  const policies = ['visit', 'stale', 'manual'];
  let policy = 'stale';
  const checked = new Set();
  const inFlight = new Map();
  const failures = new Map(); // the last error for each resource that couldn't be read
  const beginVisit = () => checked.clear();
  function setPolicy(value) {
    const next = policies.includes(value) ? value : 'stale';
    if (next !== policy) { policy = next; beginVisit(); }
  }
  async function clearMatching(matches) {
    for (const key of inFlight.keys()) if (matches(key)) inFlight.delete(key);
    for (const key of checked) if (matches(key)) checked.delete(key);
    await Cache.remove(matches);
  }
  const clearSyncData = () => clearMatching((key) => key === 'courses' || key === 'me' || /^(toc|news|deadlines|updates|quizzes|grades):/.test(key));
  const resetPreferences = () => clearMatching((key) => key.startsWith('pref:'));

  /**
   * Manual requests await completion. Automatic requests return the saved data first.
   * With wait: false, a resource that isn't saved yet returns { value: null, pending: true } at once; an update event follows.
   */
  async function swr(key, maxAgeMs, fetcher, { force = false, grade = false, wait = true } = {}) {
    const c = await Cache.getRec(key);
    const cached = (stale = false) => c ? { value: c.v, at: c.at, stale, partial: !!c.partial } : { value: null, at: null, stale, error: failures.get(key) };
    const fresh = c && (grade || policy === 'stale') && Date.now() - c.at < (c.partial ? Math.min(maxAgeMs, 2 * MIN) : maxAgeMs);
    if (fresh && (grade || !force)) return cached();
    if (!force && (policy === 'manual' || (checked.has(key) && !inFlight.has(key)))) return cached();
    let job = inFlight.get(key);
    if (!job) {
      job = {};
      const current = () => inFlight.get(key) === job;
      const refresh = async () => {
        await init();
        if (!current()) return null;
        const notes = {}; // a fetcher sets notes.partial when some of its sources failed, so the result is shown as such and checked again
        const v = await fetcher(notes);
        const rec = await Cache.setRec(key, v, current, notes);
        failures.delete(key);
        if (rec && current()) emit('update', { key });
        return rec;
      };
      checked.add(key);
      inFlight.set(key, job);
      job.pending = refresh().catch((e) => { failures.set(key, e); throw e; }).finally(() => { if (current()) inFlight.delete(key); });
    }
    if (!force && (c || !wait)) {
      job.pending.catch((e) => emit('error', { key, error: e }));
      return { ...cached(true), pending: !c };
    }
    const rec = await job.pending;
    return rec ? { value: rec.v, at: rec.at, stale: false, partial: !!rec.partial } : { value: null, at: null, stale: false };
  }

  // ---------- user's own settings (saved on this device) ----------
  const Prefs = {
    async get(name, dflt) { const r = await Cache.getRec('pref:' + name); return r ? r.v : dflt; },
    async set(name, v) { await Cache.setRec('pref:' + name, v); changed(name); },
    /** Change a setting from its latest saved value. `change` gets the current value (or `dflt`) and returns the new one. */
    async update(name, dflt, change) {
      const rec = await Cache.update('pref:' + name, (v) => change(v === undefined ? dflt : v));
      changed(name);
      return rec.v;
    },
  };
  // Other Lightspace tabs keep their own copy in memory. Tell them when a setting changes.
  let tabs = null;
  function watchTabs() {
    if (tabs || typeof BroadcastChannel !== 'function') return;
    tabs = new BroadcastChannel('lightspace');
    tabs.onmessage = ({ data: name }) => { Cache.forget('pref:' + name); emit('update', { key: 'pref:' + name, otherTab: true }); };
  }
  function changed(name) {
    emit('update', { key: 'pref:' + name });
    tabs?.postMessage(name);
  }

  const grades = (ou, o) => swr(`grades:${ou}`, 30 * MIN, async () => {
    const path = le(`/${ou}/grades`);
    try {
      const [values, categories, setup, final] = await Promise.all([
        paged(path + '/values/myGradeValues/'), paged(path + '/categories/'), paged(path + '/'),
        get(path + '/final/values/myGradeValue').catch((e) => { if (e.status === 404) return null; throw e; }),
      ]);
      return Core.releasedGrades(values, categories, setup, final);
    } catch (e) {
      if (isOutage(e)) throw e; // keep the saved grades
      return { available: false };
    }
  }, { ...o, grade: true });

  // ---------- resources ----------
  async function enrollments() {
    const items = []; let bm = '';
    for (let i = 0; i < 30; i++) {
      const j = await get(lp(`/enrollments/myenrollments/?orgUnitTypeId=3${bm ? `&bookmark=${encodeURIComponent(bm)}` : ''}`));
      items.push(...(j.Items || []));
      if (!j.PagingInfo || !j.PagingInfo.HasMoreItems) break;
      bm = j.PagingInfo.Bookmark;
    }
    return items;
  }
  const me = (o) => swr('me', 15 * MIN, async () => { const w = await get(lp('/users/whoami')); return { first: Core.titleCase((w.FirstName || '').trim()) }; }, o);
  const courses = (o) => swr('courses', 15 * MIN, async () => Core.normalizeCourses(await enrollments()), o);

  const toc = (ou, o) => swr(`toc:${ou}`, 15 * MIN, async () => Core.normalizeToc(await get(le(`/${ou}/content/toc`)), ou), o);

  const news = (ou, o) => swr(`news:${ou}`, 15 * MIN, async () => (await get(le(`/${ou}/news/`)) || [])
    .filter((n) => !n.IsHidden && n.IsPublished !== false)
    .map((n) => ({ id: n.Id, ou, title: (n.Title || '').trim() || 'Untitled announcement', at: Core.validDate(n.StartDate) || Core.validDate(n.CreatedDate) || '', pinned: !!n.IsPinned,
      text: Core.dropLeadingTitle(Core.stripHtml(n.Body && (n.Body.Html || n.Body.Text)), n.Title || ''), html: (n.Body && n.Body.Html) || '',
      files: (n.Attachments || []).map((x) => ({ id: x.FileId, name: x.FileName, size: x.Size ?? x.FileSize })), attachments: (n.Attachments || []).length,
      href: `/d2l/le/news/${ou}/${n.Id}/view` })), o);

  /** Course file contents as a Blob. Shares the request limit until the last byte, and never mistakes the sign-in page for the file. */
  const file = (path) => run(async () => {
    // The time limit is for the first answer only: a large file may take as long as it needs.
    const start = new AbortController(), timer = setTimeout(() => start.abort(), TIMEOUT);
    const r = await fetch(path, { credentials: 'include', signal: start.signal }).finally(() => clearTimeout(timer));
    if (atSignIn(r)) throw signedOutError(path);
    if (!r.ok) throw new ApiError(r.status, path);
    return r.blob();
  });

  async function attachment(ou, newsId, fileId, signal) {
    await init();
    const path = Kit.attachmentUrl(ou, newsId, fileId);
    if (!path) throw new ApiError(0, '', 'Invalid attachment address');
    return run(async () => {
      const response = await fetch(path, { credentials: 'include', signal, redirect: 'error' });
      if (!response.ok) throw new ApiError(response.status, path);
      return response.blob();
    });
  }

  const updates = (ou, o) => swr(`updates:${ou}`, 15 * MIN, async () => {
    const u = await get(le(`/${ou}/updates/myUpdates`));
    return { discussions: u.UnreadDiscussions || 0, feedback: u.UnreadAssignmentFeedback || 0 };
  }, o);
  const quizzes = (ou, o) => swr(`quizzes:${ou}`, 15 * MIN, async () =>
    (await paged(le(`/${ou}/quizzes/`))).filter((quiz) => !quiz.IsHidden && (quiz.QuizId ?? quiz.Id) != null)
      .map((quiz) => {
        const id = quiz.QuizId ?? quiz.Id;
        return { id, title: quiz.Name || quiz.Title || 'Untitled quiz', text: Core.stripHtml(quiz.Description?.Text || quiz.Description?.Html || ''),
          href: Core.deepLink('quiz', ou, id) };
      }), o);

  /** Window for a semester's deadlines: from its earliest course start to ~8 months later. */
  const semWindow = (sem) => {
    const starts = sem.courses.map((c) => c.start).filter(Boolean).sort();
    const from = starts[0] ? new Date(starts[0]) : new Date(Date.now() - 120 * 864e5);
    const to = new Date((starts.length ? Date.parse(starts.at(-1)) : from.getTime()) + 240 * 864e5);
    return { from, to, fromKey: Core.dayKey(from), toKey: Core.dayKey(to) };
  };

  async function folderItems(ou, fromKey, savedItem, notes) {
    const folders = await get(le(`/${ou}/dropbox/folders/`));
    return Promise.all((folders || []).filter((f) => !f.IsHidden).map(async (f) => {
      let subs = null;
      if (Core.validDate(f.DueDate) && Core.dayKey(f.DueDate) >= fromKey) {
        try { subs = await get(le(`/${ou}/dropbox/folders/${f.Id}/submissions/mysubmissions/`)); }
        catch (e) {
          if (e.status === 401 || e.status === 0) throw e;
          if (isOutage(e)) {
            notes.partial = true;
            const { submitted, statusKnown, hasFeedback, score, feedbackHtml, feedbackText } = savedItem(f) || {};
            if (statusKnown) return { ...Core.normalizeFolder(f, ou, null), submitted, statusKnown, hasFeedback, score, feedbackHtml, feedbackText };
          }
        }
      }
      return Core.normalizeFolder(f, ou, subs);
    }));
  }

  const deadlineKey = (sem) => `deadlines:${sem.key}:${sem.courses.map((course) => course.id).sort((a, b) => a - b).join(',')}`;
  const deadlines = (sem, o) => swr(deadlineKey(sem), 15 * MIN, async (notes) => {
    const ids = sem.courses.map((c) => c.id);
    if (!ids.length) return [];
    const csv = ids.join(','), w = semWindow(sem);
    const saved = (await Cache.getRec(deadlineKey(sem)))?.v || [], outages = [];
    /** One failing source must not erase its saved dates, or stop the others from updating. */
    const orSaved = (request, mine) => request.catch((e) => {
      if (!isOutage(e)) return [];
      if (e.status === 401 || e.status === 0) throw e;
      outages.push(e);
      return saved.filter(mine);
    });
    const ours = (d) => ids.includes(Number(d.OrgUnitId));
    const [due, cal, folders] = await Promise.all([
      orSaved(paged(le(`/content/myItems/due/?orgUnitIdsCSV=${csv}`)).then((rows) => rows.filter(ours).map(Core.normalizeMyItem)),
        (d) => d.source === 'myItems'),
      orSaved(paged(le(`/calendar/events/myEvents/?orgUnitIdsCSV=${csv}&startDateTime=${w.from.toISOString()}&endDateTime=${w.to.toISOString()}`))
        .then((rows) => rows.filter(ours).map(Core.normalizeEvent)), (d) => d.source === 'calendar'),
      Promise.all(ids.map((ou) => {
        const mine = (d) => d.source === 'dropbox' && Number(d.ou) === ou;
        return orSaved(folderItems(ou, w.fromKey, (f) => saved.find((d) => mine(d) && d.entityId === f.Id), notes), mine);
      })),
    ]);
    if (outages.length === ids.length + 2) throw outages[0];
    if (outages.length) notes.partial = true;
    return Core.pairWindows(Core.mergeDeadlines([due, cal, folders.flat()], { fromKey: w.fromKey, toKey: w.toKey }));
  }, o);

  /** Refresh everything for one semester. onProgress({done, total, ou, error}) */
  async function syncSemester(sem, { force = false, onProgress } = {}) {
    const total = sem.courses.length + 1; let done = 0;
    const tick = (ou, error) => { done++; if (onProgress) onProgress({ done, total, ou, error }); };
    // Requests queue in this order: content and announcements, then deadlines, then the extras Search and badges use.
    const main = sem.courses.map((c) => Promise.all([toc(c.id, { force }), news(c.id, { force })]));
    const dates = deadlines(sem, { force }).then(() => tick('deadlines'), (e) => tick('deadlines', e));
    await Promise.all([dates, ...sem.courses.map(async (c, i) => {
      try {
        await main[i];
        tick(c.id);
        await dates;
        await Promise.all([quizzes(c.id, { force }).catch(() => null), updates(c.id, { force }).catch(() => null)]);
      } catch (e) { tick(c.id, e); }
    })]);
  }

  return { V, ApiError, get, paged, Cache, Prefs, swr, me, courses, toc, news, file, attachment, updates, grades, quizzes, deadlineKey, deadlines, semWindow, syncSemester,
    watchTabs, beginVisit, setPolicy, clearSyncData, resetPreferences, get policy() { return policy; },
    isSignedOut: () => signedOut };
})();
