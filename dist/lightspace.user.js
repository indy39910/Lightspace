// ==UserScript==
// @name         Lightspace — a lighter Brightspace
// @namespace    https://github.com/indy39910
// @version      1.0.0
// @description  A faster, cleaner front-end for NYP Brightspace, built on its own API. Unofficial and read-only. Open it at /d2l/home?lightspace
// @author       indy39910
// @license      MIT
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9Ii0yNy40IC0xMiAxMjQgMTI0IiByb2xlPSJpbWciPgogIDxwYXRoIGZpbGw9IiMwMDAwMDAiIGZpbGwtcnVsZT0iZXZlbm9kZCIgZD0iTTYuOSA4OEM1LjQgNzIuNSAwIDQ4LjQgMCAyOEMwIDguOSA4LjEtNC42IDIyLjYtNEMzNC44LTMuNSA1MSAxLjggNjEuNiA3LjVDNjguMiAxMS4xIDY5LjYgMTcuNCA2NC45IDI1LjRDNTkuMyAzNSA1MS42IDQxLjggNDMuNCA0NC44QzM1LjcgNDcuNyAyOS45IDQ0LjUgMjYuOSAzN0MyNC40IDMwLjggMjMuNCAyNC41IDIwLjggMjAuNEMxOS41IDE4LjIgMTcuMyAxOS4yIDE2LjYgMjIuOUMxMy41IDM4LjkgMTcuOCA2My40IDIyIDc3LjJDMjMuNyA4MyAyNi43IDg0LjIgMzEuNyA4NC4ySDUxQzU2LjkgODQuMiA2MS4yIDgyLjUgNjQuMiA3OS4xQzY2LjMgNzYuOCA2OS4yIDc4LjIgNjkuMiA4MlY5MEM2OS4yIDk2LjIgNjUuNCAxMDAgNTkuMiAxMDBIMTkuN0MxMi4xIDEwMCA3LjcgOTYuMyA2LjkgODhaIE01OC45OTggMTEuNzg5QzYyLjczMyAxNC44MTIgNjAuOTcwIDIzLjE3OSA1NS4wNjEgMzAuNDc1QzQ5LjE1MyAzNy43NzIgNDEuMzM2IDQxLjIzNSAzNy42MDIgMzguMjExQzMzLjg2NyAzNS4xODggMzUuNjMwIDI2LjgyMSA0MS41MzkgMTkuNTI1QzQ3LjQ0NyAxMi4yMjggNTUuMjY0IDguNzY1IDU4Ljk5OCAxMS43ODlaIi8+Cjwvc3ZnPgo=
// @homepageURL  https://github.com/indy39910/lightspace
// @supportURL   https://github.com/indy39910/lightspace/issues
// @updateURL    https://github.com/indy39910/lightspace/releases/latest/download/lightspace.meta.js
// @downloadURL  https://github.com/indy39910/lightspace/releases/latest/download/lightspace.user.js
// @match        https://nyplms.polite.edu.sg/d2l/*
// @grant        none
// @run-at       document-start
// @noframes
// ==/UserScript==
(function () {
'use strict';
// ---- src/core.js ----
/* Lightspace core: pure functions, no DOM or network. Tested in Node with node:test. */
const Core = (() => {
  const TZ = 'Asia/Singapore';
  const DAY = 864e5;

  // ---------- dates (always shown in Singapore time) ----------
  // Singapore has been UTC+8 with no daylight saving since 1982, so a fixed offset is exact (and ~100x faster than Intl).
  const isoSGT = (d) => new Date(new Date(d).getTime() + 8 * 36e5).toISOString();
  /** The date string if it is a real date, otherwise null. Everything from the API goes through this: one bad record must not break a page. */
  const validDate = (d) => (typeof d === 'string' && Number.isFinite(Date.parse(d)) ? d : null);
  /** 'YYYY-MM-DD' of an instant, in SGT */
  const dayKey = (d) => isoSGT(d).slice(0, 10);
  const timeSGT = (d) => isoSGT(d).slice(11, 16);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  /** Days between two day keys (b - a) */
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
  const addDays = (k, n) => new Date(Date.parse(k + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  /** Monday of the week containing day key k */
  const weekStart = (k) => { const dow = new Date(k + 'T00:00:00Z').getUTCDay(); return addDays(k, -((dow + 6) % 7)); };
  const intersectsDays = (item, first, last) => {
    const end = item.end || item.day || (item.at && dayKey(item.at));
    const start = item.start || (item.opensAt ? dayKey(item.opensAt) : end);
    return !!(start && end && start <= last && end >= first);
  };

  /** Keep only released grade data and fields its category explicitly exposes. */
  function releasedGrades(values, categories, setup, final) {
    const category = new Map(categories.map((c) => [String(c.Id), c]));
    const items = new Map(setup.filter((g) => g.Id != null && !/^(category|final)/i.test(g.GradeType || ''))
      .map((g) => [String(g.Id), g]));
    const memberships = new Map(categories.flatMap((c) => (c.Grades || []).map((g) => [String(g.Id), c.Id])));
    const visiblePair = (allowed, numerator, denominator) =>
      allowed === true && Number.isFinite(numerator) && Number.isFinite(denominator) ? [numerator, denominator] : null;
    const rows = new Map();
    for (const grade of values) {
      if (grade.GradeObjectIdentifier == null) continue;
      const id = String(grade.GradeObjectIdentifier);
      const categoryId = grade.CategoryId ?? items.get(id)?.CategoryId ?? memberships.get(id);
      const c = category.get(String(categoryId));
      rows.set(id, { id, title: grade.GradeObjectName || 'Grade item', category: c?.Name || '',
        released: grade.ReleasedDate, displayed: grade.DisplayedGrade,
        points: visiblePair(c?.DisplayPointsToUsers, grade.PointsNumerator, grade.PointsDenominator),
        weight: visiblePair(c?.DisplayWeightToUsers, grade.WeightedNumerator, grade.WeightedDenominator),
        feedback: { html: grade.Comments?.Html || '', text: grade.Comments?.Text || '' } });
    }
    return { available: true, rows: [...rows.values()], more: [...items.keys()].filter((id) => !rows.has(id)).length,
      final: final ? (final.DisplayedGrade ?? null) : null };
  }
  const fmtDay = (k) => { const d = new Date(k + 'T00:00:00Z'); return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
  /** "Mon 30 Nov", with the year when it's far enough away to be ambiguous. '' when there is no date. */
  const fmtDate = (at, today) => {
    if (!validDate(at)) return '';
    const k = dayKey(at);
    return fmtDay(k) + (Math.abs(daysBetween(today, k)) > 300 ? ' ' + k.slice(0, 4) : '');
  };
  const relDays = (today, k) => {
    const n = daysBetween(today, k);
    if (n === 0) return 'today'; if (n === 1) return 'tomorrow'; if (n === -1) return 'yesterday';
    return n > 0 ? `in ${n} days` : `${-n} days ago`;
  };

  /** When something is due. A window that opened on an earlier day must not read as a few hours on its last day. */
  const dueTime = (item) => {
    if (item.allDay) return 'All day';
    if (item.role !== 'window') return timeSGT(item.at);
    return dayKey(item.opensAt) === dayKey(item.at) ? `${timeSGT(item.opensAt)}–${timeSGT(item.at)}` : `until ${timeSGT(item.at)}`;
  };

  /** "Due 23:59", "Quiz window · until 10:00", "Opens 08:00" */
  const dueLabel = (item) => {
    if (item.role === 'window') return `Quiz window · ${dueTime(item)}`;
    const verb = item.role === 'opens' ? 'Opens' : item.role === 'closes' ? 'Closes' : item.kind === 'quiz' ? 'Quiz due' : 'Due';
    return `${verb} ${dueTime(item).replace('All', 'all')}`;
  };

  // ---------- courses & semesters ----------
  const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);
  const ACRO = { IOT: 'IoT', AI: 'AI', ICA: 'ICA', PEM: 'PEM', SEG: 'SEG', PLLL: 'PLLL', NYP: 'NYP', CAD: 'CAD', PCB: 'PCB', IT: 'IT', UI: 'UI', UX: 'UX', API: 'API', CPU: 'CPU' };
  const titleCase = (s) => {
    if (!s) return s;
    if (s !== s.toUpperCase()) return s; // already mixed case: leave as written
    return s.toLowerCase().split(/(\s+|-|\/|\()/).map((w, i) => {
      const up = w.toUpperCase();
      if (ACRO[up]) return ACRO[up];
      if (i > 0 && SMALL.has(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join('');
  };

  /** Semester from a course code or name like "26S2-AB1C55 - DATA ANALYSIS" */
  const parseSemester = (code, name) => {
    const m = /^(\d{2})S(\d)\b/i.exec(code || '') || /^(\d{2})S(\d)\b/i.exec(name || '');
    if (!m) return { key: 'other', order: -1, label: 'Not in a semester', short: 'Other' };
    const year = 2000 + Number(m[1]), sem = Number(m[2]);
    return { key: `${m[1]}S${sem}`, order: year * 10 + sem, year, sem, label: `AY${year} · Semester ${sem}`, short: `Sem ${sem}` };
  };

  /** "26S2-AB1C55 - DATA ANALYSIS" -> { code: 'AB1C55', title: 'Data Analysis' } */
  const parseCourseName = (name, orgCode) => {
    const m = /^\d{2}S\d-([A-Z0-9]+)\s*-\s*(.+)$/i.exec(name || '');
    if (m) return { code: m[1].toUpperCase(), title: titleCase(m[2].trim()) };
    const code = (orgCode || '').replace(/^\d{2}S\d-/, '');
    return { code, title: titleCase((name || '').trim()) };
  };

  const COLORS = ['#0F766E', '#B45309', '#4338CA', '#BE185D', '#0369A1', '#65A30D', '#7C3AED', '#475569'];
  /** An ordered semester reuses the palette only after its first eight courses. */
  const courseColor = (index) => COLORS[index % COLORS.length];

  /** Map enrollment items -> course records */
  function normalizeCourses(items) {
    const courses = (items || []).map((it) => {
      const ou = it.OrgUnit || {};
      const sem = parseSemester(ou.Code, ou.Name);
      const nm = parseCourseName(ou.Name, ou.Code);
      return { id: ou.Id, name: nm.title || nm.code || `Course ${ou.Id}`, code: nm.code, rawName: ou.Name, semester: sem,
        start: validDate(it.Access?.StartDate), active: !it.Access || it.Access.IsActive !== false,
        homeUrl: ou.HomeUrl || `/d2l/home/${ou.Id}`, pinned: !!it.PinDate };
    });
    const grouped = new Map(groupBySemester(courses).flatMap((sem) => sem.courses.map((c) => [c.id, c])));
    return courses.map((c) => grouped.get(c.id));
  }

  /** Semesters present in a course list, newest first; "other" last. Applies user overrides {courseId: semKey}. */
  const groupBySemester = (courses, overrides = {}) => {
    const map = new Map();
    for (const c of courses) {
      const key = overrides[c.id] || c.semester.key;
      const sem = key === c.semester.key ? c.semester : (key === 'other' ? parseSemester('', '') : parseSemester(key, ''));
      if (!map.has(key)) map.set(key, { ...sem, courses: [] });
      map.get(key).courses.push(c);
    }
    for (const s of map.values()) {
      s.courses.sort((a, b) => a.code.localeCompare(b.code, 'en') || a.id - b.id);
      s.courses = s.courses.map((course, index) => ({ ...course, color: courseColor(index) }));
    }
    return [...map.values()].sort((a, b) => b.order - a.order);
  };

  /** The semester to show by default: newest one that has started. */
  const currentSemester = (semesters, nowIso) => {
    const now = Date.parse(nowIso);
    const started = semesters.filter((s) => s.key !== 'other' && s.courses.some((c) => !c.start || Date.parse(c.start) <= now));
    return (started[0] || semesters.find((s) => s.key !== 'other') || semesters[0] || null);
  };

  // ---------- content ----------
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const pad = (n) => String(n).padStart(2, '0');
  const weekDates = /(\d{1,2})\s+([A-Za-z]{3,9})\.?\s*(\d{4})?\s*(?:to|-|–|—)\s*(\d{1,2})\s+([A-Za-z]{3,9})\.?\s*(\d{4})?/i;
  /** Week number and date range from a module title, e.g. "Week 3: ... (2 Nov 2026 to 6 Nov 2026)" */
  const parseWeek = (title) => {
    const out = {};
    const w = /\bWeek[\s-]*(\d{1,2})\b/i.exec(title || '');
    if (w) out.week = Number(w[1]);
    const r = weekDates.exec(title || '');
    if (r) {
      const m1 = MONTHS[r[2].slice(0, 3).toLowerCase()], m2 = MONTHS[r[5].slice(0, 3).toLowerCase()];
      if (m1 !== undefined && m2 !== undefined) {
        const y2 = Number(r[6] || r[3]) + (!r[6] && m1 > m2 ? 1 : 0);
        const y1 = Number(r[3] || (m1 > m2 ? y2 - 1 : y2));
        const start = [y1, pad(m1 + 1), pad(Number(r[1]))].join('-');
        const end = [y2, pad(m2 + 1), pad(Number(r[4]))].join('-');
        const valid = (key) => Number.isFinite(Date.parse(key)) && addDays(key, 0) === key;
        if (y1 && y2 && valid(start) && valid(end) && start <= end) Object.assign(out, { start, end });
      }
    }
    return out;
  };

  const extOf = (url) => { const m = /\.([A-Za-z0-9]{1,8})(?:$|\?)/.exec(decodeURIComponentSafe(url || '').split('#')[0]); return m ? m[1].toLowerCase() : ''; };
  function decodeURIComponentSafe(s) { try { return decodeURIComponent(s); } catch { return s; } }

  /** D2L table of contents -> tree of {kind:'module'|'file'|'link', ...} */
  const normalizeToc = (toc, ou) => {
    const walk = (mods, path) => (mods || []).map((m) => {
      const title = (m.Title || '').trim() || 'Untitled module';
      const wk = parseWeek(title);
      const p = [...path, title];
      const children = [
        ...walk(m.Modules, p),
        ...(m.Topics || []).map((t) => {
          const url = t.Url || '';
          const isFile = t.TypeIdentifier === 'File' && url.startsWith('/content/');
          return { kind: isFile ? 'file' : 'link', id: t.Identifier, title: (t.Title || '').trim() || 'Untitled', url, ext: isFile ? extOf(url) : '',
            modified: validDate(t.LastModifiedDate), path: p, ou,
            href: isFile ? url : `/d2l/le/content/${ou}/viewContent/${t.Identifier}/View` };
        }),
      ];
      const ms = dateOnly(m.StartDateTime), me = dateOnly(m.EndDateTime);
      const shortWindow = ms && me && daysBetween(ms, me) <= 14;
      return { kind: 'module', id: m.ModuleId, title, path, start: wk.start || (shortWindow ? ms : undefined), end: wk.end || (shortWindow ? me : undefined),
        dated: !!wk.start, week: wk.week, modified: validDate(m.LastModifiedDate), children };
    });
    return walk(toc && toc.Modules, []);
  };
  function dateOnly(iso) { return validDate(iso) ? dayKey(iso) : undefined; }

  const flatten = (tree, kind) => {
    const out = [];
    const go = (nodes) => { for (const n of nodes) { if (!kind || n.kind === kind) out.push(n); if (n.children) go(n.children); } };
    go(tree); return out;
  };

  /** Files that are new or changed compared with a previous index {id: modified} */
  const diffFiles = (prevIndex, files) => {
    if (!prevIndex) return [];
    return files.filter((f) => !(f.id in prevIndex) || (f.modified && prevIndex[f.id] && f.modified > prevIndex[f.id]));
  };
  const fileIndex = (files) => Object.fromEntries(files.map((f) => [f.id, f.modified || '']));

  /**
   * The first time a course's announcements load, those before `cutoff` (ms) count as already read. Later ones stay unread.
   * newsByCourse: { ou: [announcement] }. Returns new { seen, seeded } arrays, or null when every course is already set up.
   */
  const seedSeenNews = (newsByCourse, seen, seeded, cutoff) => {
    const known = new Set(seeded), read = new Set(seen);
    const fresh = Object.keys(newsByCourse).filter((ou) => !known.has(ou));
    if (!fresh.length) return null;
    for (const ou of fresh) {
      known.add(ou);
      // Courses read before this per-course record existed keep their unread marks.
      if (newsByCourse[ou].some((n) => read.has(n.id))) continue;
      for (const n of newsByCourse[ou]) if (Date.parse(n.at) < cutoff) read.add(n.id);
    }
    return { seen: [...read], seeded: [...known] };
  };

  /**
   * Semester week 1 start (Monday day key), learned from modules whose titles carry both "Week N" and dates.
   * NYP weeks run back to back, so week N starts at week1 + 7(N-1). Returns null if no course has dated week titles.
   */
  const semesterWeek1 = (trees) => {
    const votes = new Map();
    for (const t of trees) for (const m of flatten(t, 'module')) {
      if (!m.dated || !m.week) continue;
      const w1 = addDays(weekStart(m.start), -7 * (m.week - 1));
      votes.set(w1, (votes.get(w1) || 0) + 1);
    }
    let best = null, n = 0; for (const [k, v] of votes) if (v > n) { best = k; n = v; }
    return best;
  };
  const weekNumber = (week1, today) => (week1 ? Math.floor(daysBetween(week1, today) / 7) + 1 : null);
  const weekRange = (week1, n) => ({ start: addDays(week1, 7 * (n - 1)), end: addDays(week1, 7 * (n - 1) + 4) });

  const assessment = /\b(?:tests?|quiz(?:zes)?|icas?|practicals?|assess(?:ment|ed|ing)?s?|submissions?|due|deadlines?|submit|reports?|assignments?|labs?|presentations?)\b/i;
  const monthName = 'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?';
  const weekdayName = 'Mon(?:day)?|Tue(?:s(?:day)?)?|Wed(?:nesday)?|Thu(?:rs?(?:day)?)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?';
  const fullWeekday = /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/i;
  const dateNumber = '\\d{1,2}(?:st|nd|rd|th)?';
  const writtenYear = '(?:\\s+((?:19|20|21)\\d{2})\\b(?!\\s*(?:am|pm|hrs)\\b))?';
  const dayFirst = new RegExp('\\b(' + dateNumber + ')\\s+(' + monthName + ')\\b\\.?' + writtenYear, 'gi');
  const monthFirst = new RegExp('\\b(' + monthName + ')\\b\\.?\\s+(' + dateNumber + ')\\b' + writtenYear, 'gi');
  const weekdayDates = new RegExp([
    '\\b(?<ofDay>' + weekdayName + ')\\s+of\\s+Week[\\s-]*(?<ofWeek>\\d{1,2})\\b',
    '\\bWeek[\\s-]*(?<inWeek>\\d{1,2})\\s+(?:\\((?<inParen>' + weekdayName + ')\\)|(?<inDay>' + weekdayName + ')\\b)',
    '\\b(?:on\\s+)?(?:(?<when>this|next|coming|last|previous)\\s+)?(?<day>' + weekdayName + ')\\b',
  ].join('|'), 'gi');
  const numericDates = /(?<![\w/.-])(\d{1,2})([/.-])(\d{1,2})(?:\2(\d{4}|\d{2}))?(?![\w/-]|\.\d|\s*(?:am|pm)\b)/gi;
  const localInstant = (day, time = '00:00') => day + 'T' + time + ':00+08:00';
  const stripUrls = (text) => String(text || '').replace(/(?:\b[a-z][\w+.-]*:\/\/|\bwww\.|(?<![\w/])\/(?=[a-z/]))\S+/gi,
    (url) => /[.!?]$/.test(url) ? url.slice(-1) : ' ');
  const asDay = (year, month, day) => {
    const key = [year, pad(month + 1), pad(day)].join('-');
    return Number.isFinite(Date.parse(key)) && addDays(key, 0) === key ? key : null;
  };
  function timesIn(text, dates) {
    const masked = [...dates].reverse().reduce((result, date) => result.slice(0, date.index) +
      ' '.repeat(date[0].length) + result.slice(date.index + date[0].length), text);
    const pattern = /\b(?:(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)|(\d{1,2}):(\d{2})|([01]\d|2[0-3])([0-5]\d)(?:\s*hrs)?|(noon|midnight))\b/gi;
    return [...masked.matchAll(pattern)].flatMap((m) => {
      if (m[8]) return [{ index: m.index, length: m[0].length, time: m[8].toLowerCase() === 'noon' ? '12:00' : '23:59' }];
      const hour = Number(m[1] ?? m[4] ?? m[6]), minute = Number(m[2] ?? m[5] ?? m[7] ?? 0);
      if (hour > 23 || minute > 59 || (m[3] && (hour < 1 || hour > 12))) return [];
      const h = m[3] ? hour % 12 + (m[3].toLowerCase() === 'pm' ? 12 : 0) : hour;
      return [{ index: m.index, length: m[0].length, time: pad(h) + ':' + pad(minute) }];
    });
  }
  function announcementWeek(phrase, week1) {
    if (!week1) return [];
    const candidates = [...phrase.matchAll(/\bweeks?[\s-]*(\d{1,2})(?:\s*(?:to|[-–—])\s*(?:weeks?\s*)?(\d{1,2}))?\b/gi)]
      .map((m) => ({ first: Number(m[1]), last: Number(m[2] || m[1]), phrase: m[0],
        score: (m[2] ? 2 : 0) + (/\bfor\s*$/i.test(phrase.slice(0, m.index)) ? 1 : 0) }));
    const w = candidates.filter((c) => c.first > 0 && c.last >= c.first).sort((a, b) => b.score - a.score)[0];
    return w ? [{ start: weekRange(week1, w.first).start, end: weekRange(week1, w.last).end, phrase: w.phrase }] : [];
  }
  function announcementDay(published, day, month, year) {
    if (year) return asDay(year, month, day);
    if (!published) return null;
    const base = Number(published.slice(0, 4));
    return [base - 1, base, base + 1].map((y) => asDay(y, month, day)).filter(Boolean)
      .sort((a, b) => Math.abs(daysBetween(published, a)) - Math.abs(daysBetween(published, b)))[0];
  }
  function weekdayDate(m, published, week1) {
    const { ofDay, ofWeek, inWeek, inParen, inDay, day, when } = m.groups;
    const name = (ofDay || inParen || inDay || day).slice(0, 3).toLowerCase();
    const dow = DOW.findIndex((short) => short.toLowerCase() === name);
    const week = Number(ofWeek || inWeek);
    if (ofWeek || inWeek) return week1 && week > 0 ? addDays(weekRange(week1, week).start, (dow + 6) % 7) : null;
    if (!published) return null;
    // “Next Friday” is in the following Mon–Sun week. Other weekdays occur on or after publication.
    const qualifier = when?.toLowerCase();
    if (qualifier === 'last' || qualifier === 'previous') return null;
    if (qualifier === 'next') return addDays(weekStart(published), 7 + (dow + 6) % 7);
    return addDays(published, (dow - new Date(published + 'T00:00:00Z').getUTCDay() + 7) % 7);
  }
  function numericAnnouncementDate(m, phrase, published) {
    const [, d, separator, mm, y] = m;
    const day = Number(d), month = Number(mm);
    const before = phrase.slice(0, m.index), after = phrase.slice(m.index + m[0].length);
    if (!day || day > 31 || !month || month > 12 || (!y && separator !== '/')) return null;
    if (/\b(?:version|ver\.?|v)\s*$/i.test(before) || /^\s*(?:%|(?:marks?|points?|correct)\b)/i.test(after)) return null;
    // Small yearless slash pairs can be scores or fractions. Treat them as dates only after a date cue.
    if (!y && day <= 12 && !/\b(?:on|by|dated|scheduled for)\s*$/i.test(before)) return null;
    const year = y && (y.length === 2 ? 2000 + Number(y) : Number(y));
    return announcementDay(published, day, month - 1, year);
  }
  function matchedWords(phrase) {
    const words = phrase.trim().replace(/\s+/g, ' ');
    return words.length <= 60 ? words : words.slice(0, 61).replace(/\s*\S*$/, '').trimEnd();
  }
  function announcementDates(phrase, published, week1) {
    const range = parseWeek(phrase);
    if (range.start) return [{ start: range.start, end: range.end, phrase: weekDates.exec(phrase)[0] }];
    // Outside a numbered week, lowercase abbreviations can be ordinary words (“sat the test”).
    const weekdays = [...phrase.matchAll(weekdayDates)].filter(({ groups: { day } }) =>
      !day || /^[A-Z]/.test(day) || fullWeekday.test(day));
    const written = [...phrase.matchAll(dayFirst), ...phrase.matchAll(monthFirst)]
      .sort((a, b) => a.index - b.index || b[0].length - a[0].length)
      .filter((m, i, all) => !i || m.index >= all[i - 1].index + all[i - 1][0].length);
    const calendarDates = [
      ...written.map((m) => {
        const [day, month] = /^\d/.test(m[0]) ? [m[1], m[2]] : [m[2], m[1]];
        return { m, start: announcementDay(published, parseInt(day, 10), MONTHS[month.slice(0, 3).toLowerCase()], Number(m[3])) };
      }),
      ...[...phrase.matchAll(numericDates)].map((m) => ({ m, start: numericAnnouncementDate(m, phrase, published) })),
    ];
    const matches = [
      ...calendarDates,
      ...weekdays.filter((m) => !m.groups.ofWeek && !m.groups.inWeek
        ? !calendarDates.some(({ m: date, start }) => start && date.index >= m.index + m[0].length &&
          /^[\s,([]*$/.test(phrase.slice(m.index + m[0].length, date.index)))
        : true).map((m) => ({ m, start: weekdayDate(m, published, week1) })),
      ...[...phrase.matchAll(/\b(today|tonight|tomorrow)\b/gi)].map((m) => ({
        m, start: published && addDays(published, Number(m[0].toLowerCase() === 'tomorrow')),
      })),
    ].sort((a, b) => a.m.index - b.m.index);
    const exact = matches.filter(({ start }) => start);
    if (exact.length || written.length || weekdays.length) {
      const times = timesIn(phrase, matches.map(({ m }) => m));
      return exact.map(({ m, start }) => {
        const middle = m.index + m[0].length / 2;
        const closest = times.reduce((best, t) => !best || Math.abs(t.index - middle) < Math.abs(best.index - middle) ? t : best, null);
        const from = closest ? Math.min(m.index, closest.index) : m.index;
        const to = Math.max(m.index + m[0].length, closest ? closest.index + closest.length : 0);
        const crossesDate = exact.some(({ m: other }) => other !== m && other.index >= from && other.index < to);
        const excerpt = phrase.slice(from, to);
        return { start, end: start, ...(closest && { time: closest.time }), phrase: excerpt.length > 60 || crossesDate ? m[0] : excerpt };
      });
    }
    const numbered = announcementWeek(phrase, week1);
    if (numbered.length) return numbered;
    const relative = /\b(this|next)\s+week\b/i.exec(phrase);
    if (!published || !relative) return [];
    const start = addDays(weekStart(published), relative[1].toLowerCase() === 'next' ? 7 : 0);
    return [{ start, end: addDays(start, 4), approx: true, phrase: relative[0] }];
  }
  function findDatesInAnnouncements(news, week1, deadlines = []) {
    return news.flatMap((n) => {
      const published = Number.isFinite(Date.parse(n.at)) ? dayKey(n.at) : null;
      const phrases = [stripUrls(n.title), ...stripUrls(n.text).split(/(?<=[.!?])(?<!\b(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.)\s+/i)];
      const ranges = phrases.filter((phrase) => assessment.test(phrase)).flatMap((phrase) => announcementDates(phrase, published, week1));
      const distinct = new Map();
      for (const range of ranges) {
        if (published && range.end < published) continue;
        const duplicate = deadlines.some((d) => Number(d.ou) === Number(n.ou) && intersectsDays(d, range.start, range.start) &&
          similarTitles(d.title, n.title));
        if (duplicate) continue;
        const previous = distinct.get(range.start);
        if (!previous || range.end > previous.end || (range.end === previous.end && range.time && !previous.time)) {
          distinct.set(range.start, { ou: n.ou, title: n.title, ...range, phrase: matchedWords(range.phrase), sourceNewsId: n.id });
        }
      }
      return [...distinct.values()].slice(0, 3);
    });
  }

  const calendarId = (item) => [item.ou, item.title, item.start || item.opensAt || item.at, item.end || item.at, item.sourceNewsId ?? item.role].join('|');
  const doneKey = (item) => [item.ou, item.title, item.day].join('|');

  function feedbackCounts(deadlines = [], seenFeedback = new Set(), updatesByCourse = {}) {
    const counts = new Map(Object.entries(updatesByCourse).map(([ou, updates]) =>
      [ou, { items: 0, more: Math.max(0, updates?.feedback || 0) }]));
    for (const item of deadlines) {
      if (item.kind !== 'assignment' || !item.hasFeedback) continue;
      const ou = String(item.ou);
      const count = counts.get(ou) || { items: 0, more: 0 };
      if (!seenFeedback.has(doneKey(item))) count.items++;
      // Brightspace's total can still include feedback already read in Lightspace.
      count.more = Math.max(0, count.more - 1);
      counts.set(ou, count);
    }
    return Object.fromEntries(counts);
  }
  function sinceLastVisit(baseline, snapshot) {
    if (!baseline) return null;
    const last = typeof baseline.at === 'number' ? baseline.at : Date.parse(baseline.at);
    if (!Number.isFinite(last)) return null;
    const oldDeadlines = new Set(baseline.deadlineIds || []);
    const gradeCourses = Object.entries(snapshot.grades || {}).flatMap(([ou, rows]) => {
      const old = baseline.gradeIds?.[ou];
      const count = rows.filter((row) => {
        if (old?.includes(String(row.id))) return false;
        const released = Date.parse(row.released);
        return Number.isFinite(released) ? released > last : !!old;
      }).length;
      return count ? [{ ou, count }] : [];
    });
    return {
      announcements: (snapshot.news || []).filter((n) => Date.parse(n.at) > last).length,
      files: snapshot.newFileCount ?? snapshot.newFiles?.length ?? 0,
      deadlines: new Set((snapshot.deadlines || []).map(calendarId).filter((id) => !oldDeadlines.has(id))).size,
      grades: gradeCourses.reduce((total, c) => total + c.count, 0),
      gradeCourses,
      feedback: snapshot.feedbackCount || 0,
    };
  }
  function nextAssessments(items, today, { limit = 3, now = Date.now(), done = new Set(), hidden = new Set() } = {}) {
    return items.flatMap((item) => {
      const announcement = item.sourceNewsId != null;
      if ((!announcement && !['quiz', 'assignment', 'item'].includes(item.kind)) ||
        item.submitted || item.done || done.has(doneKey(item)) || hidden.has(Number(item.ou))) return [];
      const end = item.end || item.day || (item.at && dayKey(item.at));
      const start = item.start || (item.opensAt ? dayKey(item.opensAt) : end);
      if (!end || end < today) return [];
      const timed = item.time ? localInstant(start, item.time) : item.opensAt || item.at;
      const startAt = Date.parse(timed || localInstant(start));
      const ongoing = start < end && start <= today && end >= today && startAt <= now &&
        (announcement || !item.at || Date.parse(item.at) >= now);
      const hours = (startAt - now) / 36e5;
      let when;
      if (ongoing) when = 'Now · ends ' + fmtDay(end);
      else if (start === today) {
        if (item.opensAt) when = 'Today · ' + timeSGT(item.opensAt) + '–' + timeSGT(item.at);
        else if (timed && !item.allDay) {
          const verb = item.role === 'opens' ? 'opens ' : item.role === 'closes' ? 'closes ' : 'due ';
          when = 'Today · ' + verb + timeSGT(timed);
        } else when = 'Today';
      } else if (start < today) when = 'Today · ends ' + timeSGT(item.at);
      else when = (hours > 0 && hours < 24 && timed ? 'in ' + Math.ceil(hours) + ' h' : relDays(today, start)) + ' · ' + fmtDay(start);
      return [{ item, when, sortAt: ongoing ? now : startAt }];
    }).sort((a, b) => a.sortAt - b.sortAt).slice(0, limit).map(({ item, when }) => ({ ...item, when }));
  }
  function calendarICS(items, now = new Date()) {
    const iso = (date) => new Date(date).toISOString().replace(/[-:]|\.\d{3}/g, '');
    const field = (text) => String(text ?? '').replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[,;]/g, '\\$&');
    const encoder = new TextEncoder();
    const fold = (line) => {
      let output = '', bytes = 0;
      for (const ch of line) {
        const size = encoder.encode(ch).length;
        if (bytes + size > 75) { output += '\r\n '; bytes = 1; }
        output += ch; bytes += size;
      }
      return output;
    };
    const events = items.flatMap((item) => {
      const day = item.day || (item.allDay && dayKey(item.at));
      const uid = [...calendarId(item)].map((ch) => ch.codePointAt(0).toString(36)).join('-');
      const firstDay = item.start || (item.allDay ? day : null);
      const times = firstDay && item.time && item.start === item.end
        ? ['DTSTART:' + iso(localInstant(firstDay, item.time))] : firstDay
        ? ['DTSTART;VALUE=DATE:' + firstDay.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + addDays(item.end || firstDay, 1).replace(/-/g, '')]
        : ['DTSTART:' + iso(item.opensAt || item.at), ...(item.opensAt && Date.parse(item.at) > Date.parse(item.opensAt) ? ['DTEND:' + iso(item.at)] : [])];
      return ['BEGIN:VEVENT', 'UID:' + uid + '@lightspace', 'DTSTAMP:' + iso(now), ...times,
        'SUMMARY:' + field(item.title), ...(item.course ? ['DESCRIPTION:' + field(item.course)] : []), 'END:VEVENT'];
    });
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lightspace//Calendar//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR', ''].map(fold).join('\r\n');
  }

  /** Module for this week, the next one and the latest past one. Uses title dates first, then "Week N" + week1. */
  const thisWeek = (tree, today, week1) => {
    const mods = flatten(tree, 'module');
    const cur = weekNumber(week1, today);
    const shallow = (a, b) => a.path.length - b.path.length;
    const span = (m) => (m.start && m.end ? m : (week1 && m.week ? { ...m, ...weekRange(week1, m.week) } : null));
    const timed = mods.map(span).filter(Boolean);
    const cover = timed.filter((m) => m.start <= today && today <= addDays(m.end, 2)).sort((a, b) => (b.dated - a.dated) || shallow(a, b));
    const next = timed.filter((m) => m.start > today).sort((a, b) => a.start.localeCompare(b.start) || shallow(a, b));
    const past = timed.filter((m) => addDays(m.end, 2) < today).sort((a, b) => b.end.localeCompare(a.end) || shallow(a, b));
    return { week: cur, current: cover[0] || null, next: next[0] || null, latest: past[0] || null };
  };

  /** Files sorted by last modified, newest first */
  const recentFiles = (tree, n = 3) => flatten(tree, 'file').filter((f) => f.modified).sort((a, b) => b.modified.localeCompare(a.modified)).slice(0, n);

  // ---------- deadlines ----------
  const entityKind = (t) => /Quizzing/i.test(t || '') ? 'quiz' : /Dropbox/i.test(t || '') ? 'assignment'
    : /Discussion/i.test(t || '') ? 'discussion' : /Content/i.test(t || '') ? 'content' : /Survey/i.test(t || '') ? 'survey' : 'event';
  // Observed on NYP Brightspace: 2 = available from / opens, 3 = ends / available until, 6 = due.
  const EVENT_ROLE = { 2: 'opens', 3: 'closes', 6: 'due' };

  const deepLink = (kind, ou, id, fallback) => {
    if (kind === 'quiz' && id) return `/d2l/lms/quizzing/user/quiz_summary.d2l?qi=${id}&ou=${ou}`;
    if (kind === 'assignment' && id) return `/d2l/lms/dropbox/user/folder_submit_files.d2l?db=${id}&ou=${ou}`;
    return fallback || `/d2l/home/${ou}`;
  };

  /** Calendar event -> deadline-ish item, or null for things that are not deadlines (e.g. content releases) */
  const normalizeEvent = (e) => {
    const ent = e.AssociatedEntity || {};
    const kind = entityKind(ent.AssociatedEntityType);
    const role = EVENT_ROLE[e.EventType] || 'event';
    if (kind === 'content' && role !== 'due') return null; // "Tut 2 Solutions" released, module start/end: not deadlines
    const at = role === 'opens' ? validDate(e.StartDateTime) : validDate(e.EndDateTime) || validDate(e.StartDateTime);
    return { source: 'calendar', ou: e.OrgUnitId, title: e.Title || 'Untitled event', kind, role, at, allDay: !!e.IsAllDayEvent,
      entityId: ent.AssociatedEntityId || null, href: deepLink(kind, e.OrgUnitId, ent.AssociatedEntityId, e.CalendarEventViewUrl) };
  };

  const normalizeMyItem = (it) => ({ source: 'myItems', ou: Number(it.OrgUnitId), title: it.ItemName || 'Untitled item', kind: 'item', role: 'due',
    at: validDate(it.DueDate) || validDate(it.EndDate), done: !!it.DateCompleted, entityId: it.ItemId, href: it.ItemUrl });

  /** Assignment folder + my submissions -> item. mySubs: array (200), null (not allowed / unknown) */
  const normalizeFolder = (f, ou, mySubs) => {
    const sub = Array.isArray(mySubs) ? mySubs[0] : null;
    const submitted = !!(sub && ((sub.Submissions && sub.Submissions.length) || sub.CompletionDate));
    const fb = sub && sub.Feedback ? sub.Feedback : null;
    return { source: 'dropbox', ou, title: f.Name || 'Untitled assignment', kind: 'assignment', role: 'due', at: validDate(f.DueDate), entityId: f.Id,
      submitted, statusKnown: Array.isArray(mySubs), hasFeedback: !!(fb && (fb.Score != null || (fb.Feedback && (fb.Feedback.Text || fb.Feedback.Html)))),
      score: fb?.Score ?? null, feedbackHtml: fb?.Feedback?.Html || '', feedbackText: fb?.Feedback?.Text || '',
      href: deepLink('assignment', ou, f.Id) };
  };

  const normTitle = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function similarTitles(a, b) {
    const left = new Set(normTitle(a).split(' ').filter(Boolean));
    const right = new Set(normTitle(b).split(' ').filter(Boolean));
    return !!(left.size && right.size && [...left].filter((word) => right.has(word)).length >= Math.min(left.size, right.size) / 2);
  }

  /**
   * Merge deadline sources. Keeps items whose date falls in [fromKey, toKey] (SGT day keys), drops undated ones
   * unless keepUndated. Deduplicates by entity id, then by course + title + day. Dropbox wins (it knows submission status).
   */
  const mergeDeadlines = (lists, { fromKey, toKey, keepUndated = false } = {}) => {
    const rank = { dropbox: 3, calendar: 2, myItems: 1 };
    const all = lists.flat().filter(Boolean);
    const byKey = new Map();
    for (const it of all) {
      if (!it.at) { if (keepUndated) byKey.set(`u:${it.ou}:${normTitle(it.title)}`, it); continue; }
      const k = dayKey(it.at);
      if ((fromKey && k < fromKey) || (toKey && k > toKey)) continue;
      const keys = [`t:${it.ou}:${normTitle(it.title)}:${k}:${it.role}`];
      if (it.entityId && it.kind !== 'item') keys.push(`e:${it.ou}:${it.kind}:${it.entityId}:${it.role}`);
      const existing = keys.map((x) => byKey.get(x)).find(Boolean);
      const winner = !existing || rank[it.source] > rank[existing.source] ? { ...existing, ...it, day: k } : existing;
      for (const x of keys) byKey.set(x, winner);
      if (existing && existing !== winner) for (const [kk, vv] of byKey) if (vv === existing) byKey.set(kk, winner);
    }
    return [...new Set(byKey.values())].sort((a, b) => (a.at || '9').localeCompare(b.at || '9'));
  };

  /** Turn a quiz's separate "opens" and "closes" events into one window item. */
  const pairWindows = (items) => {
    const open = new Map(), out = [];
    for (const it of items) if (it.kind === 'quiz' && it.role === 'opens') open.set(`${it.ou}:${normTitle(it.title)}`, it);
    const used = new Set();
    for (const it of items) {
      if (it.kind === 'quiz' && it.role === 'closes') {
        const o = open.get(`${it.ou}:${normTitle(it.title)}`);
        if (o && o.at <= it.at && daysBetween(o.day || dayKey(o.at), it.day || dayKey(it.at)) <= 31) {
          used.add(o); out.push({ ...it, role: 'window', opensAt: o.at }); continue;
        }
      }
      if (!(it.kind === 'quiz' && it.role === 'opens')) out.push(it);
    }
    for (const o of open.values()) if (!used.has(o)) out.push(o);
    return out.sort((a, b) => (a.at || '9').localeCompare(b.at || '9'));
  };

  /** Group for the Due panel. today = SGT day key. */
  const groupDeadlines = (items, today, { horizon = 14 } = {}) => {
    const wkEnd = addDays(weekStart(today), 6), until = addDays(today, horizon);
    const g = { past: [], week: [], soon: [], later: [], undated: [] };
    for (const it of items) {
      if (!it.at) { g.undated.push(it); continue; }
      const k = it.day || dayKey(it.at);
      if (k < today) {
        // Only flag missed work we can actually verify: assignments whose submission status Brightspace reported.
        if (it.kind === 'assignment' && it.statusKnown && !it.submitted && it.role === 'due' && daysBetween(k, today) <= 14) g.past.push(it);
      }
      else if (k <= wkEnd) g.week.push(it);
      else if (k <= until) g.soon.push(it);
      else g.later.push(it);
    }
    return g;
  };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const searchWords = (text) => String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const wordMatches = (word, term) => /^\d+$/.test(term) ? word === term : word.startsWith(term);
  const indexedWords = new WeakMap(); // splitting every announcement again on each keystroke is the slow part
  function wordsOf(entry) {
    let words = indexedWords.get(entry);
    if (!words) indexedWords.set(entry, words = { title: searchWords(entry.title), body: [...new Set(searchWords(entry.body))] });
    return words;
  }
  function rankSearch(entries, query) {
    const terms = [...new Set(searchWords(query))];
    if (!terms.length) return [];
    return entries.flatMap((entry) => {
      const { title, body } = wordsOf(entry);
      const hits = terms.filter((term) => title.some((word) => wordMatches(word, term)));
      const missing = terms.filter((term) => !hits.includes(term));
      if (!missing.every((term) => body.some((word) => wordMatches(word, term)))) return [];
      return [{ entry, score: hits.length }];
    }).sort((a, b) => b.score - a.score).map(({ entry }) => entry);
  }
  function highlightSearch(text, query) {
    const terms = searchWords(query);
    return String(text || '').split(/([\p{L}\p{N}]+)/u).map((part, i) => {
      if (!(i % 2)) return esc(part);
      const length = Math.max(0, ...terms.filter((term) => wordMatches(part.toLowerCase(), term)).map((term) => term.length));
      return length ? '<mark>' + esc(part.slice(0, length)) + '</mark>' + esc(part.slice(length)) : esc(part);
    }).join('');
  }
  function searchExcerpt(text, query) {
    const terms = searchWords(query);
    const words = [...String(text || '').matchAll(/[\p{L}\p{N}]+/gu)];
    const hit = words.find((word) => terms.some((term) => wordMatches(word[0].toLowerCase(), term)));
    if (!hit) return '';
    const start = Math.max(0, hit.index - 40);
    const end = Math.min(text.length, hit.index + 95);
    return (start ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '');
  }
  /** CSV text -> rows of cells. Handles quoted commas, quotes and line breaks. Stops after `limit` rows. */
  function parseCSV(text, limit = Infinity) {
    const rows = [];
    let row = [], cell = '', quoted = false;
    const endRow = () => { row.push(cell); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; };
    const source = String(text || '').replace(/^\uFEFF/, '');
    for (let i = 0; i < source.length && rows.length < limit; i++) {
      const ch = source[i];
      if (quoted) {
        if (ch !== '"') cell += ch;
        else if (source[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else if (ch === '"' && !cell) quoted = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && source[i + 1] === '\n') i++; endRow(); }
      else cell += ch;
    }
    if (rows.length < limit && (cell || row.length)) endRow();
    return rows;
  }
  const NAMED = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·', copy: '©', deg: '°' };
  const decodeEntities = (s) => String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n === 160 ? ' ' : (n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m); }
    return NAMED[e.toLowerCase()] != null ? NAMED[e.toLowerCase()] : m;
  });
  const stripHtml = (h) => decodeEntities(String(h || '').replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' '))
    .replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  /** Drop a leading copy of the title from announcement text */
  const dropLeadingTitle = (text, title) => { const t = (title || '').trim(); return t && text.startsWith(t) ? text.slice(t.length).replace(/^[\s:–-]+/, '') : text; };
  /** A course is week-based if at least 3 of its modules are numbered "Week N". */
  const isWeekBased = (tree) => new Set(flatten(tree, 'module').filter((m) => m.week).map((m) => m.week)).size >= 3;

  return { TZ, validDate, fmtDate, dayKey, timeSGT, dueTime, dueLabel, seedSeenNews, parseCSV, daysBetween, addDays, weekStart, intersectsDays, releasedGrades, fmtDay, relDays, titleCase, parseSemester, parseCourseName, courseColor,
    normalizeCourses, groupBySemester, currentSemester, parseWeek, extOf, normalizeToc, flatten, diffFiles, fileIndex, thisWeek,
    semesterWeek1, weekNumber, weekRange, recentFiles, pairWindows, findDatesInAnnouncements, calendarId, calendarICS, doneKey, feedbackCounts, nextAssessments, sinceLastVisit,
    entityKind, deepLink, normalizeEvent, normalizeMyItem, normalizeFolder, mergeDeadlines, groupDeadlines, esc, stripHtml, decodeEntities, dropLeadingTitle, isWeekBased,
    rankSearch, highlightSearch, searchExcerpt };
})();
if (typeof module === 'object' && module.exports) module.exports = Core;


// ---- src/data.js ----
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

// ---- src/kit.js ----
/* Lightspace UI toolkit: shared helpers for the views. Needs Core. */
const Kit = (() => {
  const { esc } = Core;
  const ORIGIN = location.origin;
  const VERSION = '1.0.0'.replace('__' + 'VERSION__', 'development build'); // build.js fills this in

  /** Only same-site links (relative or this origin); anything else becomes '#'. */
  const safeHref = (u) => {
    if (!u) return '#';
    try { const x = new URL(u, ORIGIN); return x.origin === ORIGIN ? x.pathname + x.search + x.hash : '#'; } catch { return '#'; }
  };
  /** Links inside announcement bodies may point anywhere, but only over http(s) or mailto. */
  const safeOutHref = (u) => {
    if (!u) return null;
    try { const x = new URL(u, ORIGIN); return /^(https?:|mailto:)$/.test(x.protocol) ? x.href : null; } catch { return null; }
  };
  /** Encode each path segment of a /content/... URL (names contain spaces, '#', '&') */
  const encPath = (u) => u.split('/').map((s) => { try { return encodeURIComponent(decodeURIComponent(s)); } catch { return encodeURIComponent(s); } }).join('/');
  const fileUrl = (f) => encPath(f.url);
  const attachmentUrl = (ou, newsId, fileId) => /^\d+\.\d+$/.test(Data.V.le) && [ou, newsId, fileId].every((id) => /^\d+$/.test(String(id)))
    ? `/d2l/api/le/${Data.V.le}/${ou}/news/${newsId}/attachments/${fileId}` : null;
  const moduleHref = (ou, id) => `/d2l/le/content/${ou}/Home?itemIdentifier=D2L.LE.Content.ContentObject.ModuleCO-${id}`;
  const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`; };
  const range = (a, b) => { const A = Core.fmtDay(a).split(' '), B = Core.fmtDay(b).split(' '); return A[2] === B[2] ? `${A[1]} – ${B[1]} ${B[2]}` : `${A[1]} ${A[2]} – ${B[1]} ${B[2]}`; };
  const cleanTitle = (t) => (t || '').replace(/\s*\([^)]*\d{4}[^)]*\)\s*$/, '').trim(); // drop "(19 October 2026 to 23 October 2026)"
  /** Start of a long text, cut between words. CSS trims it further to fit. */
  const preview = (text, max = 320) => text.length <= max ? text : text.slice(0, max).replace(/\s+\S*$/, '') + '…';
  const pageHead = (eyebrow, title, actions = '', titleActions = '') => `<header class="page-head"><div><div class="sub">${esc(eyebrow)}</div><div class="row-gap"><h1 class="h">${esc(title)}</h1>${titleActions}</div></div>${actions}</header>`;
  const blankNote = '<span class="sr-only"> (opens in Brightspace)</span>';
  const INCOMPLETE = "Brightspace didn’t return every date just now, so some may be missing or out of date. Use Refresh to try again.";
  // One icon set, drawn the same on every system. Arrow and tick characters look different in each font, and some turn into emoji.
  const ICONS = { down: '<path d="m6 9 6 6 6-6"/>', right: '<path d="m9 6 6 6-6 6"/>', left: '<path d="m15 6-6 6 6 6"/>', out: '<path d="M7.5 16.5l9-9M9 7.5h7.5V15"/>',
    go: '<path d="M5 12h14M13 6l6 6-6 6"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.5"/>', refresh: '<path d="M20 11.5a8 8 0 1 0-2.4 6.2M20 5.5v6h-6"/>' };
  const icon = (name, size = 14) => `<svg class="icon icon-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
  const outGlyph = icon('out');
  /** Placeholder rows, the height of what replaces them, so the page doesn't jump. */
  const skelRows = (n, height) => `<div class="skel-row" style="height:${height}px"><div class="skel" style="height:${height - 20}px"></div></div>`.repeat(n);

  // Colours live in the .ext--* rules (ui.js), so the badges follow light and dark mode.
  const EXT_COLOR = { pdf: 'red', xlsx: 'green', xlsm: 'green', xls: 'green', csv: 'green', docx: 'blue', doc: 'blue', pptx: 'orange', ppt: 'orange', html: 'indigo', htm: 'indigo', c: 'indigo', py: 'indigo' };
  const EXT_LABEL = { html: 'WEB', htm: 'WEB', jpg: 'IMG', jpeg: 'IMG', png: 'IMG', gif: 'IMG', webp: 'IMG', svg: 'IMG', mp4: 'VID', webm: 'VID' };
  const extBadge = (e) => `<span class="ext${Object.hasOwn(EXT_COLOR, e) ? ' ext--' + EXT_COLOR[e] : ''}">${esc(Object.hasOwn(EXT_LABEL, e) ? EXT_LABEL[e] : (e || 'FILE').toUpperCase().slice(0, 4))}</span>`;
  const linkBadge = `<span class="ext">${outGlyph}</span>`;
  /** How a file can be shown in the preview pane */
  const previewKind = (ext) => ext === 'pdf' ? 'pdf' : /^(png|jpe?g|gif|webp|svg)$/.test(ext) ? 'image' : /^(html?)$/.test(ext) ? 'page'
    : /^(mp4|webm|mp3|m4a)$/.test(ext) ? 'media' : /^(csv|txt|c|h|py|js|json|md|log|m)$/.test(ext) ? 'text' : 'none';
  const FAMILY = { pdf: 'pdf', xlsx: 'sheet', xlsm: 'sheet', xls: 'sheet', csv: 'sheet', docx: 'doc', doc: 'doc', pptx: 'slides', ppt: 'slides' };
  const family = (ext) => FAMILY[ext] || 'other';
  function textPreviewInto(box, text, ext) {
    if (ext !== 'csv') {
      const pre = document.createElement('pre');
      pre.textContent = text;
      box.replaceChildren(pre);
      return;
    }
    const parsed = Core.parseCSV(text, 201), rows = parsed.slice(0, 200);
    box.innerHTML = `<table class="csv">${rows.map((row, i) =>
      `<tr>${row.map((c) => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</table>${parsed.length > 200 ? '<p class="note">First 200 rows.</p>' : ''}`;
  }

  // ---------- safe HTML for announcement bodies ----------
  const KEEP = new Set(['P', 'BR', 'UL', 'OL', 'LI', 'B', 'STRONG', 'I', 'EM', 'U', 'A', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH',
    'BLOCKQUOTE', 'HR', 'IMG', 'SUP', 'SUB', 'PRE', 'CODE', 'DIV', 'SPAN']);
  const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'LINK', 'META', 'TITLE', 'SVG', 'MATH', 'VIDEO', 'AUDIO']);
  /** Copy only allowed tags and attributes from untrusted HTML into `out` (a DOM element). */
  function sanitizeInto(out, html, { images = true } = {}) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const copy = (from, to) => {
      for (const ch of from.childNodes) {
        if (ch.nodeType === 3) { to.appendChild(document.createTextNode(ch.textContent)); continue; }
        if (ch.nodeType !== 1 || DROP.has(ch.tagName)) continue;
        if (!KEEP.has(ch.tagName)) { copy(ch, to); continue; }
        const n = document.createElement(ch.tagName);
        if (ch.tagName === 'A') { const h = safeOutHref(ch.getAttribute('href')); if (h) { n.href = h; n.target = '_blank'; n.rel = 'noopener noreferrer'; } }
        if (ch.tagName === 'IMG') { const s = images && safeOutHref(ch.getAttribute('src')); if (!s || !/^https:/.test(s)) continue; n.loading = 'lazy'; n.referrerPolicy = 'no-referrer'; n.alt = ch.getAttribute('alt') || ''; n.src = s; }
        if (ch.tagName === 'TD' || ch.tagName === 'TH') for (const a of ['colspan', 'rowspan']) if (/^\d{1,2}$/.test(ch.getAttribute(a) || '')) n.setAttribute(a, ch.getAttribute(a));
        copy(ch, n); to.appendChild(n);
      }
    };
    out.textContent = '';
    copy(doc.body, out);
  }

  // ---------- ZIP (stored, no compression: PDFs and Office files are already compressed) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u) => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function makeZip(entries) {
    const enc = new TextEncoder(), parts = [], central = [], now = new Date();
    const dosT = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const dosD = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    let off = 0;
    for (const e of entries) {
      const nm = enc.encode(e.name), crc = crc32(e.data), sz = e.data.length;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, dosT, true); h.setUint16(12, dosD, true);
      h.setUint32(14, crc, true); h.setUint32(18, sz, true); h.setUint32(22, sz, true); h.setUint16(26, nm.length, true);
      parts.push(h, nm, e.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(12, dosT, true); c.setUint16(14, dosD, true);
      c.setUint32(16, crc, true); c.setUint32(20, sz, true); c.setUint32(24, sz, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      central.push(c, nm); off += 30 + nm.length + sz;
    }
    const cd = central.reduce((a, p) => a + p.byteLength, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, cd, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }
  const safeName = (s) => ((s || 'untitled').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 120)) || 'untitled';
  /** Path for a file inside a download: module folders (relative to `base`) + file name with its extension */
  const filePath = (f, base = []) => {
    const dirs = f.path.slice(base.length).map((p) => safeName(cleanTitle(p)));
    let name = safeName(f.title); if (f.ext && !name.toLowerCase().endsWith('.' + f.ext)) name += '.' + f.ext;
    return [...dirs, name].join('/');
  };
  /** Give repeated paths a number, so two files with the same name both survive a download: "Slides.pdf", "Slides (2).pdf" */
  const uniquePaths = (paths) => {
    const used = new Set();
    return paths.map((path) => {
      const [, stem, ext] = /^(.*?)(\.[^./]{1,8})?$/.exec(path);
      let name = path;
      for (let n = 2; used.has(name.toLowerCase()); n++) name = `${stem} (${n})${ext || ''}`;
      used.add(name.toLowerCase());
      return name;
    });
  };
  const saveBlob = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  const canPickFolder = () => typeof window.showDirectoryPicker === 'function';
  async function writeIn(root, path, data) {
    const p = path.split('/'); let d = root;
    for (const seg of p.slice(0, -1)) d = await d.getDirectoryHandle(seg, { create: true });
    const w = await (await d.getFileHandle(p[p.length - 1], { create: true })).createWritable(); await w.write(data); await w.close();
  }
  async function existsIn(root, path) {
    try { const p = path.split('/'); let d = root; for (const seg of p.slice(0, -1)) d = await d.getDirectoryHandle(seg); return (await (await d.getFileHandle(p[p.length - 1])).getFile()).size > 0; } catch { return false; }
  }
  const fetchFile = async (f) => new Uint8Array(await (await Data.file(fileUrl(f))).arrayBuffer());

  const progressBar = (label) => `<div class="bar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>`;
  function updateProgress(bar, done, total) {
    const percentage = total ? Math.min(100, Math.round(100 * done / total)) : 0;
    bar.setAttribute('aria-valuenow', percentage);
    bar.firstElementChild.style.width = percentage + '%';
  }

  return { VERSION, INCOMPLETE, icon, skelRows, esc, safeHref, safeOutHref, encPath, fileUrl, attachmentUrl, moduleHref, ago, range, cleanTitle, preview, pageHead, blankNote, outGlyph, extBadge, linkBadge, previewKind, family, sanitizeInto, textPreviewInto, progressBar, updateProgress,
    makeZip, crc32, safeName, filePath, uniquePaths, saveBlob, canPickFolder, writeIn, existsIn, fetchFile };
})();

// ---- src/brand.js ----
/* Generated by tools/brand.js from docs/brand/*.svg. Don't edit by hand. */
const Brand = (() => {
  const WORD = "<path class=\"brand-lamp\" fill=\"currentColor\" fill-rule=\"evenodd\" transform=\"translate(0 -18.8) scale(1.188)\" d=\"M6.9 88C5.4 72.5 0 48.4 0 28C0 8.9 8.1-4.6 22.6-4C34.8-3.5 51 1.8 61.6 7.5C68.2 11.1 69.6 17.4 64.9 25.4C59.3 35 51.6 41.8 43.4 44.8C35.7 47.7 29.9 44.5 26.9 37C24.4 30.8 23.4 24.5 20.8 20.4C19.5 18.2 17.3 19.2 16.6 22.9C13.5 38.9 17.8 63.4 22 77.2C23.7 83 26.7 84.2 31.7 84.2H51C56.9 84.2 61.2 82.5 64.2 79.1C66.3 76.8 69.2 78.2 69.2 82V90C69.2 96.2 65.4 100 59.2 100H19.7C12.1 100 7.7 96.3 6.9 88Z M58.998 11.789C62.733 14.812 60.970 23.179 55.061 30.475C49.153 37.772 41.336 41.235 37.602 38.211C33.867 35.188 35.630 26.821 41.539 19.525C47.447 12.228 55.264 8.765 58.998 11.789Z\"/>\n  <g fill=\"currentColor\" transform=\"translate(18.116 0)\"><path d=\"M73.772 100V29.128H90.685V100ZM82.228 18.591Q77.866 18.591 74.98 15.805Q72.094 13.02 72.094 8.926Q72.094 4.832 74.98 2.081Q77.866 -0.671 82.228 -0.671Q86.523 -0.671 89.409 2.081Q92.295 4.832 92.295 8.926Q92.295 13.02 89.409 15.805Q86.523 18.591 82.228 18.591Z M137.195 128.993Q123.168 128.993 114.913 122.953Q106.658 116.913 105.248 106.577H121.826Q123.034 111.141 127.128 113.523Q131.221 115.906 137.195 115.906Q145.114 115.906 149.51 111.611Q153.906 107.315 153.906 99.195V88.389H153.839Q150.416 94.631 144.913 97.55Q139.409 100.47 132.43 100.47Q123.168 100.47 116.255 95.839Q109.342 91.208 105.55 83.054Q101.758 74.899 101.758 64.228Q101.758 53.49 105.584 45.235Q109.409 36.98 116.322 32.349Q123.235 27.718 132.295 27.718Q139.208 27.718 144.812 30.638Q150.416 33.557 153.906 39.664H153.973V29.128H170.685V98.188Q170.685 109.128 166.322 115.94Q161.96 122.752 154.376 125.872Q146.792 128.993 137.195 128.993ZM136.389 86.51Q144.711 86.51 149.711 80.369Q154.711 74.228 154.711 64.027Q154.711 53.826 149.711 47.685Q144.711 41.544 136.389 41.544Q128.537 41.544 123.705 47.383Q118.872 53.221 118.872 64.027Q118.872 74.899 123.705 80.705Q128.537 86.51 136.389 86.51Z M201.96 59.933V100H185.047V0H201.96V39.53Q209.342 27.718 223.436 27.718Q234.577 27.718 241.658 34.899Q248.738 42.081 248.738 55.705V100H231.758V58.389Q231.758 50.604 228 46.577Q224.242 42.55 217.463 42.55Q210.819 42.55 206.389 46.711Q201.96 50.872 201.96 59.933Z M300.483 29.128V42.752H286.054V79.664Q286.054 83.49 287.597 84.933Q289.141 86.376 293.235 86.376H300.483V100H290.282Q279.477 100 274.275 95.638Q269.074 91.275 269.074 82.148V42.752H256.725V29.128H269.074V9.799H286.054V29.128Z M337.128 101.678Q324.174 101.678 315.483 95.604Q306.792 89.53 305.987 78.121H322.698Q323.235 83.289 326.859 86.141Q330.483 88.993 336.859 88.993Q342.966 88.993 346.49 86.577Q350.013 84.161 350.013 80.403Q350.013 77.181 347.396 75.235Q344.779 73.289 340.349 72.349L328.268 69.866Q307.597 65.57 307.597 49.396Q307.597 39.597 315.383 33.591Q323.168 27.584 336.121 27.584Q349.007 27.584 357.094 33.926Q365.181 40.268 365.45 51.208H349.544Q349.409 46.443 345.852 43.356Q342.295 40.268 336.523 40.268Q330.953 40.268 327.732 42.752Q324.51 45.235 324.51 48.859Q324.51 52.013 326.993 53.993Q329.477 55.973 333.906 56.98L346.658 59.597Q357.195 61.812 362.195 66.577Q367.195 71.342 367.195 79.128Q367.195 86.04 363.336 91.107Q359.477 96.174 352.698 98.926Q345.919 101.678 337.128 101.678Z M378.067 128.054V29.128H394.711V38.993H394.913Q398.268 33.356 403.906 30.537Q409.544 27.718 416.389 27.718Q425.517 27.718 432.396 32.383Q439.275 37.047 443.134 45.336Q446.993 53.624 446.993 64.497Q446.993 75.57 443.201 83.859Q439.409 92.148 432.497 96.779Q425.584 101.409 416.322 101.409Q409.342 101.409 403.94 98.389Q398.537 95.369 395.181 89.329H394.98V128.054ZM412.362 87.248Q420.215 87.248 425.047 81.376Q429.879 75.503 429.879 64.497Q429.879 53.557 425.047 47.651Q420.215 41.745 412.362 41.745Q404.04 41.745 399.04 47.953Q394.04 54.161 394.04 64.497Q394.04 74.832 399.04 81.04Q404.04 87.248 412.362 87.248Z M480.617 101.141Q470.013 101.141 463.067 95.805Q456.121 90.47 456.121 79.866Q456.121 71.812 460.047 67.416Q463.973 63.02 470.315 61.007Q476.658 58.993 483.973 58.255Q493.839 57.114 497.732 56.242Q501.624 55.369 501.624 51.745V51.208Q501.624 46.644 498.168 43.758Q494.711 40.872 488.671 40.872Q482.497 40.872 478.638 43.758Q474.779 46.644 474.443 51.141H458.134Q458.738 40.604 466.926 34.161Q475.114 27.718 489.007 27.718Q502.832 27.718 510.617 34.161Q518.403 40.604 518.403 51.678V100H501.758V90H501.49Q498.94 94.698 494.107 97.919Q489.275 101.141 480.617 101.141ZM484.779 88.591Q493.101 88.591 497.396 84.262Q501.691 79.933 501.691 73.758V66.107Q500.148 67.114 495.718 67.953Q491.289 68.792 486.054 69.597Q480.617 70.403 476.624 72.651Q472.631 74.899 472.631 79.732Q472.631 83.893 475.919 86.242Q479.208 88.591 484.779 88.591Z M564.04 101.611Q553.705 101.611 545.886 96.913Q538.067 92.215 533.738 83.893Q529.409 75.57 529.409 64.631Q529.409 53.691 533.738 45.336Q538.067 36.98 545.886 32.248Q553.705 27.517 564.04 27.517Q572.966 27.517 579.946 30.973Q586.926 34.43 591.188 40.503Q595.45 46.577 596.188 54.497H579.611Q578.671 48.792 574.745 45.201Q570.819 41.611 564.242 41.611Q555.919 41.611 551.221 47.852Q546.523 54.094 546.523 64.631Q546.523 75.101 551.221 81.309Q555.919 87.517 564.242 87.517Q570.886 87.517 574.577 83.993Q578.268 80.47 579.477 74.564H596.188Q595.584 82.349 591.322 88.456Q587.06 94.564 580.047 98.087Q573.034 101.611 564.04 101.611Z M638.134 101.611Q627.53 101.611 619.745 96.846Q611.96 92.081 607.765 83.725Q603.57 75.369 603.57 64.631Q603.57 53.826 607.899 45.47Q612.228 37.114 619.879 32.315Q627.53 27.517 637.463 27.517Q647.664 27.517 655.315 32.215Q662.966 36.913 667.195 45.201Q671.423 53.49 671.423 64.362V68.993H620.148Q620.483 77.651 625.248 82.953Q630.013 88.255 638.537 88.255Q644.913 88.255 649.074 85.47Q653.235 82.685 654.711 78.121H670.55Q669.208 85.034 664.678 90.336Q660.148 95.638 653.302 98.624Q646.456 101.611 638.134 101.611ZM620.282 57.315H655.181Q654.376 49.732 649.711 45.336Q645.047 40.94 637.732 40.94Q630.349 40.94 625.752 45.336Q621.154 49.732 620.282 57.315Z\"/></g>";
  const MARK = "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M6.9 88C5.4 72.5 0 48.4 0 28C0 8.9 8.1-4.6 22.6-4C34.8-3.5 51 1.8 61.6 7.5C68.2 11.1 69.6 17.4 64.9 25.4C59.3 35 51.6 41.8 43.4 44.8C35.7 47.7 29.9 44.5 26.9 37C24.4 30.8 23.4 24.5 20.8 20.4C19.5 18.2 17.3 19.2 16.6 22.9C13.5 38.9 17.8 63.4 22 77.2C23.7 83 26.7 84.2 31.7 84.2H51C56.9 84.2 61.2 82.5 64.2 79.1C66.3 76.8 69.2 78.2 69.2 82V90C69.2 96.2 65.4 100 59.2 100H19.7C12.1 100 7.7 96.3 6.9 88Z M58.998 11.789C62.733 14.812 60.970 23.179 55.061 30.475C49.153 37.772 41.336 41.235 37.602 38.211C33.867 35.188 35.630 26.821 41.539 19.525C47.447 12.228 55.264 8.765 58.998 11.789Z\"/>";
  const svg = (box, body, label, attrs = '') => label
    ? `<svg viewBox="${box}" role="img" aria-label="${label}" focusable="false" ${attrs}>${body}</svg>`
    : `<svg viewBox="${box}" aria-hidden="true" focusable="false" ${attrs}>${body}</svg>`;
  return {
    wordmark: (label = 'Lightspace', attrs = '') => svg("-5 -29 699.539 163", WORD, label, attrs),
    mark: (label = '', attrs = '') => svg("-27.4 -12 124 124", MARK, label, attrs),
  };
})();

// ---- src/attachments.js ----
const AnnouncementAttachments = (() => {
  const { esc } = Core;
  let active;

  const extension = (name) => /\.([a-z0-9]{1,8})$/i.exec(name || '')?.[1].toLowerCase() || '';
  function displaySize(size) {
    if (size == null || !Number.isFinite(Number(size)) || size < 0) return '';
    if (size < 1024) return size + ' B';
    const unit = size < 1024 ** 2 ? 'KB' : size < 1024 ** 3 ? 'MB' : 'GB';
    const value = size / 1024 ** ({ KB: 1, MB: 2, GB: 3 }[unit]);
    return new Intl.NumberFormat('en-SG', { maximumFractionDigits: 1 }).format(value) + ' ' + unit;
  }

  function closePreview(view) {
    view.preview?.controller.abort();
    if (view.preview?.url) URL.revokeObjectURL(view.preview.url);
    view.preview = null;
  }

  function leave() {
    if (!active) return;
    closePreview(active);
    active = null;
  }

  const fetchFile = (view, file, signal) => Data.attachment(view.ou, view.newsId, file.id, signal);

  function paint(view) {
    if (!view || view !== active || !view.root.isConnected) return;
    const focused = document.activeElement?.dataset;
    const { preview } = view;
    view.root.innerHTML = `<div class="ph"><h3 id="attachment-heading">Attachments</h3>
      ${view.files.length > 1 ? `<button type="button" class="btn" data-a="c-attachment-zip" ${view.zipping ? 'aria-disabled="true"' : ''}>Download all (ZIP)</button>` : ''}</div>
      ${view.zipStatus ? `<p class="sub">${esc(view.zipStatus)}</p>` : ''}
      <div>${view.files.map((file) => {
        const id = esc(file.id), name = esc(file.name), size = displaySize(file.size);
        return `<div class="attachment-entry"><div class="attachment-row">
          <button class="file hov" type="button" data-a="c-attachment-preview" data-id="${id}" aria-pressed="${preview?.file.id === file.id}">
            <span aria-hidden="true">${Kit.extBadge(extension(file.name))}</span><span><span class="n">${name}</span>${size ? `<small>${esc(size)}</small>` : ''}</span></button>
          <button type="button" class="btn" data-a="c-attachment-download" data-id="${id}" aria-label="Download ${name}" ${view.downloading.has(file.id) ? 'aria-disabled="true"' : ''}>Download</button></div>
          ${view.errors.has(file.id) ? `<p class="note attachment-error">Couldn’t load this file. <a class="link" href="${esc(Kit.safeHref(view.href))}" target="_blank" rel="noopener">Open in Brightspace ${Kit.outGlyph}${Kit.blankNote}</a></p>` : ''}
        </div>`;
      }).join('')}</div>
      ${preview ? `<div class="attachment-preview" role="region" aria-label="Attachment preview">
        <strong>${esc(preview.file.name)}</strong><div data-attachment-body></div></div>` : ''}`;

    if (focused?.a?.startsWith('c-attachment-')) {
      const control = [...view.root.querySelectorAll('[data-a]')].find((button) =>
        button.dataset.a === focused.a && button.dataset.id === focused.id);
      control?.focus();
    }
    if (!preview) return;
    const box = view.root.querySelector('[data-attachment-body]');
    const { kind, url, text, file } = preview;
    if (kind === 'loading') box.innerHTML = '<p class="sub">Loading preview…</p>';
    if (kind === 'none') box.innerHTML = '<p class="sub">Preview unavailable for this file type. Use Download to open it.</p>';
    if (kind === 'pdf') box.innerHTML = `<iframe class="pv-frame" src="${esc(url)}" title="${esc(file.name)}"></iframe>`;
    if (kind === 'image') box.innerHTML = `<img src="${esc(url)}" alt="${esc(file.name)}">`;
    if (kind === 'media') box.innerHTML = `<video src="${esc(url)}" controls aria-label="${esc(file.name)}"></video>`;
    if (kind === 'page') Kit.sanitizeInto(box, text, { images: false });
    if (kind === 'text') Kit.textPreviewInto(box, text, extension(file.name));
  }

  async function select(view, file) {
    const toggle = view.preview?.file.id === file.id;
    closePreview(view);
    if (toggle) { paint(view); return; }
    view.errors.delete(file.id);
    const preview = { file, controller: new AbortController(), kind: 'loading' };
    view.preview = preview;
    paint(view);
    try {
      const blob = await fetchFile(view, file, preview.controller.signal);
      const type = blob.type.split(';')[0], kind = Kit.previewKind(extension(file.name));
      if (kind === 'text' || kind === 'page') {
        preview.text = await blob.slice(0, 200000).text();
        preview.kind = kind;
      } else {
        const allowed = (kind === 'pdf' && type === 'application/pdf') ||
          (kind === 'image' && type.startsWith('image/') && !type.includes('svg')) || // an SVG opened from a blob: address can run scripts
          (kind === 'media' && /^(audio|video)\//.test(type));
        preview.kind = allowed ? kind : 'none';
        if (allowed && view.preview === preview) preview.url = URL.createObjectURL(blob);
      }
    } catch {
      if (view.preview === preview) {
        view.preview = null;
        view.errors.add(file.id);
      }
    }
    if (preview.controller.signal.aborted) return;
    paint(view);
    view.announce(view.errors.has(file.id) ? `Couldn’t load ${file.name}.` : `Preview of ${file.name} ${preview.kind === 'none' ? 'is unavailable' : 'opened'}.`);
  }

  async function download(view, file) {
    if (view.downloading.has(file.id)) return;
    view.downloading.add(file.id);
    view.errors.delete(file.id);
    paint(view);
    try { Kit.saveBlob(await fetchFile(view, file), Kit.safeName(file.name)); }
    catch { view.errors.add(file.id); view.announce(`Couldn’t load ${file.name}.`); }
    finally { view.downloading.delete(file.id); paint(view); }
  }

  async function downloadZip(view) {
    if (view.zipping) return;
    view.zipping = true;
    view.zipStatus = 'Preparing ZIP…';
    paint(view);
    const results = await Promise.allSettled(view.files.map(async (file) =>
      new Uint8Array(await (await fetchFile(view, file)).arrayBuffer())));
    const entries = [], names = Kit.uniquePaths(view.files.map((file) => Kit.safeName(file.name)));
    results.forEach((result, i) => {
      const file = view.files[i];
      if (result.status === 'rejected') { view.errors.add(file.id); return; }
      view.errors.delete(file.id);
      entries.push({ name: names[i], data: result.value });
    });
    const failed = view.files.length - entries.length;
    try {
      if (entries.length) Kit.saveBlob(Kit.makeZip(entries), Kit.safeName(view.title) + '.zip');
      view.zipStatus = failed ? `${entries.length ? 'ZIP downloaded. ' : ''}${failed} ${failed === 1 ? 'file' : 'files'} couldn’t be loaded.` : 'ZIP downloaded.';
    } catch { view.zipStatus = "Couldn’t create the ZIP. Try downloading the files individually."; }
    view.zipping = false;
    paint(view);
    view.announce(view.zipStatus);
  }

  function show(root, ou, news, announce) {
    if (!root || !news?.files?.length) { leave(); return; }
    if (active?.ou !== ou || active?.newsId !== news.id) leave();
    if (!active) active = { ou, newsId: news.id, errors: new Set(), downloading: new Set(), preview: null, zipping: false };
    Object.assign(active, { root, announce, title: news.title, href: news.href,
      files: news.files.map((file) => ({ ...file, id: String(file.id), name: file.name || 'Attachment' })) });
    if (active.preview && !active.files.some((file) => file.id === active.preview.file.id)) closePreview(active);
    paint(active);
  }

  function onClick(button) {
    const action = button.dataset.a;
    if (!action.startsWith('c-attachment-')) return false;
    const view = active;
    if (!view || !view.root.contains(button)) return true;
    if (action === 'c-attachment-zip') downloadZip(view);
    const file = view.files.find((item) => item.id === button.dataset.id);
    if (file && action === 'c-attachment-preview') select(view, file);
    if (file && action === 'c-attachment-download') download(view, file);
    return true;
  }

  return { show, leave, onClick };
})();

// ---- src/course.js ----
/* Lightspace course view: Content (tree + preview), Announcements, Due. Needs Core, Data, Kit. */
const CourseView = (() => {
  const { esc } = Core;
  const st = { key: null, expanded: {}, sel: null, filter: '', chip: 'all', newsSel: null, dl: null, previewMarkup: null, markup: null, focusIdx: 0 };
  let el = null, ctx = null, data = null, rendering = 0, gradeVisit = null, choosingFolder = false, slow = {};
  const feedbackOpen = new Set();
  const assignmentFeedbackOpen = new Set();

  // ---------- data for one course ----------
  async function load(course, vm, tab) {
    const ou = course.id;
    // Wait only for what this tab shows. The rest fills in the tab counts when it arrives.
    const read = (resource, id, need) => resource(id, { wait: tab === need }).catch(() => null);
    const sem = vm.sems.find((s) => s.courses.some((c) => c.id === ou));
    const [t, n, due, gradeRead] = await Promise.all([
      read(Data.toc, ou, 'content'), read(Data.news, ou, 'news'), read(Data.deadlines, sem, 'due'), read(Data.grades, ou, 'grades')]);
    const dl = (due?.value || []).filter((d) => Number(d.ou) === ou);
    const seenFiles = (await Data.Prefs.get('seenFiles', {}))[ou] || null;
    const seenNews = new Set(await ctx.seedNews(n?.value ? { [ou]: n.value } : {}));
    const done = new Set(await Data.Prefs.get('doneItems', []));
    const tree = t ? t.value : null;
    const bySelection = new Map(Core.flatten(tree || []).map((node) => [selectionFor(node), node]));
    const newIds = new Set(tree && seenFiles ? Core.diffFiles(seenFiles, Core.flatten(tree, 'file')).map((f) => f.id) : []);
    const grades = gradeRead?.value;
    const seenGrades = (await Data.Prefs.get('seenGrades', {}))[ou];
    return { course, sem, grades, seenGrades, tree, bySelection, at: t ? t.at : null, newsMissing: !n?.value, dueMissing: !due?.value, gradesMissing: !grades, datesIncomplete: due?.partial,
      news: n?.value?.slice().sort((a, b) => (b.at || '').localeCompare(a.at || '')) || [],
      deadlines: dl, newIds, seenNews, done, week1: vm.week1, today: vm.today, seenFeedback: vm.seenFeedback,
      feedbackCounts: vm.feedbackBy[ou] || { items: 0, more: 0 } };
  }

  // ---------- tree helpers ----------
  const selectionFor = (node) => (node.kind === 'module' ? 'm:' : 'f:') + node.id;
  const ancestors = (tree, target) => { // module ids from the root down to (not including) target
    const out = [];
    const walk = (nodes, trail) => { for (const n of nodes) { if (n === target) { out.push(...trail); return true; } if (n.kind === 'module' && walk(n.children, [...trail, String(n.id)])) return true; } return false; };
    walk(tree, []); return out;
  };
  const expandedSet = (ou) => (st.expanded[ou] = st.expanded[ou] || new Set());

  function visibleRows(d) {
    const ex = expandedSet(d.course.id), q = st.filter.trim().toLowerCase(), chip = st.chip;
    const tw = Core.thisWeek(d.tree, d.today, d.week1);
    const fileOk = (f) => (!q || (f.title || '').toLowerCase().includes(q)) &&
      (chip === 'all' || (chip === 'new' ? d.newIds.has(f.id) : f.kind === 'file' && Kit.family(f.ext) === chip));
    const filtering = !!q || chip !== 'all';
    const rows = [];
    const has = (n) => n.kind === 'module' ? n.children.some(has) : fileOk(n);
    const walk = (nodes, depth) => {
      for (const n of nodes) {
        if (filtering && !has(n) && !(n.kind === 'module' && q && (n.title || '').toLowerCase().includes(q))) continue;
        if (n.kind === 'module') {
          const open = filtering || ex.has(String(n.id));
          rows.push({ n, depth, open, current: tw.current && tw.current.id === n.id, next: tw.next && tw.next.id === n.id });
          if (open) walk(n.children, depth + 1);
        } else rows.push({ n, depth, isNew: d.newIds.has(n.id) });
      }
    };
    walk(d.tree, 0);
    return rows;
  }

  // ---------- header + tabs ----------
  function header(d) {
    const c = d.course, tab = ctx.route.tab;
    const tabs = [['content', 'Content', ''], ['news', 'Announcements', d.news.filter((n) => !d.seenNews.has(n.id)).length], ['due', 'Due', d.deadlines.filter((x) => x.day >= d.today && x.day <= Core.addDays(d.today, 14)).length]];
    const feedback = d.feedbackCounts.items + d.feedbackCounts.more;
    if (d.grades?.available || feedback) {
      const count = feedback || newGradeIds(d).size;
      tabs.push(['grades', 'Grades', count ? count + ' new' : '']);
    }
    return `<header class="ch">
      <div class="ch-top"><div><nav class="breadcrumb sub" aria-label="Breadcrumb"><ol><li><a class="link" href="#/">Home</a></li>${d.sem ? `<li>${esc(d.sem.label)}</li>` : ''}<li aria-current="page">${esc(c.code)}</li></ol></nav>
        <h1 class="h ch-title"><span class="dot" style="background:${c.color};width:12px;height:12px" aria-hidden="true"></span>${esc(c.name)}</h1></div>
        <div class="row-gap">${d.at && Date.now() - d.at > 15 * 60 * 1000 ? `<span class="sub">Synced ${Kit.ago(d.at)}</span>` : ''}
          <details class="course-download"><summary class="btn" id="course-download">Download ${Kit.icon('down')}</summary><div class="menu">
          <button data-a="c-zip-root">Download as ZIP</button>${Kit.canPickFolder() ? '<button data-a="c-folder-root">Save to folder…</button>' : ''}</div></details>
          <a class="btn ghost" href="${esc(Kit.safeHref(`/d2l/home/${c.id}`))}" target="_blank" rel="noopener">Open in Brightspace ${Kit.outGlyph}${Kit.blankNote}</a></div></div>
      <nav class="tabs" aria-label="Course sections">${tabs.map(([k, l, n]) => `<a href="#/course/${c.id}/${k}" aria-current="${tab === k ? 'page' : 'false'}" class="${tab === k ? 'on' : ''}"${k === 'grades' && feedback ? ` aria-label="Grades · ${feedback} new"` : ''}>${l}${n ? `<span class="pill ${k === 'due' ? 'warn' : k === 'grades' ? 'ok' : ''}">${n}</span>` : ''}</a>`).join('')}</nav>
    </header>`;
  }

  // ---------- content tab ----------
  function treeHTML(d) {
    const rows = st.rows = d.tree ? visibleRows(d) : [];
    st.focusIdx = Math.max(0, Math.min(st.focusIdx, rows.length - 1));
    const siblings = new Map();
    const totals = new Map();
    const parents = [];
    for (const row of rows) {
      const parent = parents[row.depth - 1] || null;
      parents[row.depth] = row;
      totals.set(parent, (totals.get(parent) || 0) + 1);
      siblings.set(row, { parent, position: totals.get(parent) });
    }
    return rows.map((r, i) => {
      const n = r.n, pad = 8 + r.depth * 18, sel = st.sel === selectionFor(n);
      const { parent, position } = siblings.get(r);
      const positionAttrs = `aria-level="${r.depth + 1}" aria-setsize="${totals.get(parent)}" aria-posinset="${position}"`;
      if (n.kind === 'module') {
        const pill = r.current ? '<span class="pill warn">This week</span>' : r.next ? '<span class="pill">Next</span>' : '';
        return `<button class="tr${sel ? ' sel' : ''}" role="treeitem" ${positionAttrs} aria-expanded="${r.open}" aria-selected="${sel}" data-a="c-mod" data-id="${esc(n.id)}" data-i="${i}" tabindex="${i === st.focusIdx ? 0 : -1}" style="padding-left:${pad}px">
          <span class="chev">${Kit.icon('right')}</span><span class="tt"><b>${esc(Kit.cleanTitle(n.title))}</b>${n.start && n.end ? `<small>${esc(Kit.range(n.start, n.end))}</small>` : ''}</span>${pill}</button>`;
      }
      if (n.kind === 'link') return `<a class="tr" role="treeitem" ${positionAttrs} href="${esc(Kit.safeHref(n.href))}" target="_blank" rel="noopener" data-i="${i}" tabindex="${i === st.focusIdx ? 0 : -1}" style="padding-left:${pad + 22}px">
          ${Kit.linkBadge}<span class="tt"><span>${esc(n.title)}</span></span><span class="pill">Brightspace</span>${Kit.blankNote}</a>`;
      return `<button class="tr${sel ? ' sel' : ''}" role="treeitem" ${positionAttrs} aria-selected="${sel}" data-a="c-file" data-id="${esc(n.id)}" data-i="${i}" tabindex="${i === st.focusIdx ? 0 : -1}" style="padding-left:${pad + 22}px">
        ${Kit.extBadge(n.ext)}<span class="tt"><span>${esc(n.title)}</span></span>${r.isNew ? '<span class="pill ok">New</span>' : ''}</button>`;
    }).join('');
  }

  const treeMessage = (d) => !d.tree ? "Couldn’t read this course’s content." : !d.tree.length ? 'No content in this course yet.' : st.rows.length ? '' : 'Nothing matches.';

  function contentShell(d) {
    const chips = [['all', 'All'], ['pdf', 'PDFs'], ['sheet', 'Sheets'], ['slides', 'Slides'], ['new', `New${d.newIds.size ? ` (${d.newIds.size})` : ''}`]];
    return `<div class="cv">
      <section class="tree-pane" aria-label="Course content">
        <label class="search">${Kit.icon('search', 15)}
          <input id="c-filter" type="text" placeholder="Filter this course (/)" aria-label="Filter this course" value="${esc(st.filter)}"></label>
        <div class="chips" role="group" aria-label="Show" ${d.tree?.length ? '' : 'hidden'}>${chips.map(([k, l]) => `<button class="chip-b${st.chip === k ? ' on' : ''}" aria-pressed="${st.chip === k}" data-a="c-chip" data-k="${k}">${esc(l)}</button>`).join('')}</div>
        <div id="c-tree" class="tree" role="tree" aria-label="Modules">${st.treeMarkup = treeHTML(d)}</div>
        <p class="empty" id="c-tree-status" ${treeMessage(d) ? '' : 'hidden'}>${esc(treeMessage(d))}</p>
        <p class="note">↑ ↓ move · ← → fold · Enter open · / filter</p>
      </section>
      <section id="c-preview" class="preview-pane" aria-label="Preview"></section></div>`;
  }

  function defaultSel(d) {
    if (!d.tree) return null;
    const tw = Core.thisWeek(d.tree, d.today, d.week1);
    const m = tw.current || (Core.isWeekBased(d.tree) ? tw.latest : null) || d.tree[0];
    return m ? 'm:' + m.id : null;
  }

  /** Open the folders leading to the selection */
  function revealSel(d, target) {
    if (!target) return;
    const ex = expandedSet(d.course.id); for (const a of ancestors(d.tree, target)) ex.add(a);
    if (target.kind === 'module') ex.add(String(target.id));
  }

  function previewHTML(d, selected) {
    if (d.tree && !d.tree.length && (!st.sel || st.sel === 'm:root')) return '<p class="empty">Files and links appear here when your lecturer adds them.</p>';
    if (d.tree && !st.sel) return `<p class="empty">Pick a file on the left.</p>`;
    const isModule = !st.sel || st.sel.startsWith('m:'), id = (st.sel || '').slice(2);
    const item = isModule && id === 'root' && d.tree
      ? { title: 'All of ' + d.course.name, children: d.tree, path: [], root: true } : selected;
    if (!item) {
      const topicHref = !isModule && /^\d+$/.test(id) ? Kit.safeHref(`/d2l/le/content/${d.course.id}/viewContent/${id}/View`) : '#';
      const message = !d.tree ? "Brightspace didn’t return this course’s content." : isModule
        ? 'This module isn’t in the saved course content.' : 'This file isn’t in the saved course content.';
      return `<div class="empty pv-missing"><h2>Content unavailable</h2><p>${message}</p><p class="sub" role="status" data-content-refresh-status></p>
        <div class="row-gap"><button class="btn" data-a="c-refresh-content">Refresh course content</button>
        <a class="btn" href="${esc(topicHref === '#' ? `/d2l/home/${d.course.id}` : topicHref)}" target="_blank" rel="noopener">Open in Brightspace ${Kit.outGlyph}${Kit.blankNote}</a></div></div>`;
    }
    if (isModule) {
      const mod = item;
      const files = Core.flatten(mod.children, 'file'), links = Core.flatten(mod.children, 'link');
      return `<div class="pv-head"><div>${mod.path.length ? `<div class="sub">${esc(mod.path.map(Kit.cleanTitle).join(' › '))}</div>` : ''}
          <h2 class="h pv-title">${esc(mod.root ? mod.title : Kit.cleanTitle(mod.title))}</h2>
          <div class="sub">${mod.start && mod.end ? esc(Kit.range(mod.start, mod.end)) + ' · ' : ''}${files.length} file${files.length === 1 ? '' : 's'}${links.length ? ` · ${links.length} link${links.length === 1 ? '' : 's'} to Brightspace` : ''}</div></div>
        <div class="row-gap">${files.length ? `<button class="btn pri" data-a="c-zip">Download as ZIP</button>${Kit.canPickFolder() ? `<button class="btn" data-a="c-folder">Save to folder…</button>` : ''}` : ''}</div></div>
        <div class="dlbar" hidden>${Kit.progressBar('File download')}<span class="sub"></span></div>
        <div class="mod-list">${files.map((f) => `<button class="file hov" data-a="c-file" data-id="${esc(f.id)}">${Kit.extBadge(f.ext)}<span style="min-width:0;flex:1"><span class="n">${esc(f.title)}</span>${f.path.length > mod.path.length + 1 ? `<small>${esc(Kit.cleanTitle(f.path[f.path.length - 1]))}</small>` : ''}</span>${d.newIds.has(f.id) ? '<span class="pill ok">New</span>' : ''}</button>`).join('')}
        ${links.map((l) => `<a class="file hov" href="${esc(Kit.safeHref(l.href))}" target="_blank" rel="noopener">${Kit.linkBadge}<span style="min-width:0;flex:1"><span class="n">${esc(l.title)}</span><small>Opens in Brightspace</small></span></a>`).join('')}
        ${!files.length && !links.length ? '<p class="empty">This module is empty.</p>' : ''}</div>`;
    }
    const f = item;
    if (f.kind === 'link') return `<p class="empty"><a class="link" href="${esc(Kit.safeHref(f.href))}" target="_blank" rel="noopener">Open in Brightspace ${Kit.outGlyph}${Kit.blankNote}</a></p>`;
    const url = Kit.fileUrl(f), kind = Kit.previewKind(f.ext);
    const head = `<div class="pv-head"><div style="min-width:0"><div class="sub">${esc(f.path.map(Kit.cleanTitle).join(' › '))}</div><h2 class="h pv-title">${esc(f.title)}</h2>
        <div class="sub">${f.modified ? `Updated ${esc(Core.fmtDate(f.modified, d.today))}` : ''}</div></div>
      <div class="row-gap"><a class="btn pri" href="${esc(url)}" download>Download</a><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open in new tab${Kit.blankNote}</a></div></div>`;
    if (kind === 'pdf' || kind === 'page') return head + `<iframe class="pv-frame" src="${esc(url)}" title="${esc(f.title)}"></iframe>`;
    if (kind === 'image') return head + `<div class="pv-box"><img src="${esc(url)}" alt="${esc(f.title)}" style="max-width:100%;max-height:100%"></div>`;
    if (kind === 'media') return head + `<div class="pv-box"><video src="${esc(url)}" controls aria-label="${esc(f.title)}" style="max-width:100%;max-height:100%"></video></div>`;
    if (kind === 'text') return head + `<div class="pv-box text" id="c-text"><span class="sub">Loading…</span></div>`;
    return head + `<div class="pv-box none">${Kit.extBadge(f.ext)}<b>No preview for ${esc((f.ext || 'this').toUpperCase())} files</b><span class="sub">Download it and open it in the right app.</span></div>`;
  }

  async function fillText(f) {
    const box = el.querySelector('#c-text'); if (!box) return;
    try {
      const blob = await Data.file(Kit.fileUrl(f));
      Kit.textPreviewInto(box, await blob.slice(0, 200000).text(), f.ext);
      if (blob.size > 200000) box.insertAdjacentHTML('beforeend', '<p class="note">Preview stops here. Download the file to see the rest.</p>');
    } catch (e) { box.textContent = e.status === 401 ? 'Sign in to Brightspace again to see this file.' : "Couldn’t load this file. Try Open in new tab."; }
  }

  function paintPreview(d, force) {
    const box = el.querySelector('#c-preview'); if (!box) return;
    const selected = d.bySelection.get(st.sel);
    const markup = previewHTML(d, selected);
    if (!force && markup === st.previewMarkup) return; // keep an unchanged PDF iframe alive
    st.previewMarkup = markup; ctx.preserveFocus(box, () => { box.innerHTML = markup; });
    paintDownload();
    if (selected?.kind === 'file' && Kit.previewKind(selected.ext) === 'text') fillText(selected);
  }
  function paintTree(d) {
    const t = el.querySelector('#c-tree');
    if (!t) return;
    const markup = treeHTML(d);
    const status = el.querySelector('#c-tree-status');
    status.textContent = treeMessage(d);
    status.hidden = !status.textContent;
    if (markup === st.treeMarkup) return;
    st.treeMarkup = markup;
    ctx.preserveFocus(t, () => { t.innerHTML = markup; }, () => (t.querySelector('[tabindex="0"]') || el.querySelector('#c-filter')).focus());
    const row = document.activeElement;
    if (t.contains(row) && row.matches('[role=treeitem]')) {
      t.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
      row.tabIndex = 0;
      st.focusIdx = Number(row.dataset.i);
    }
  }

  // ---------- announcements tab ----------
  function newsHTML(d) {
    if (!d.news.length) return `<p class="empty" style="padding:24px 28px">${d.newsMissing ? "Couldn’t load this course’s announcements. Use Refresh to try again." : 'No announcements in this course.'}</p>`;
    const sel = d.news.find((n) => String(n.id) === String(st.newsSel)) || d.news[0];
    st.newsSel = sel.id;
    return `<div class="cv"><section class="tree-pane" aria-label="Announcement list">${d.news.map((n) => { const unseen = !d.seenNews.has(n.id);
      return `<button class="ann hov${n.id === sel.id ? ' sel' : ''}" data-a="c-news" data-id="${esc(n.id)}" aria-current="${n.id === sel.id}"><span class="u ${unseen ? 'unread' : 'seen'}" role="img" aria-label="${unseen ? 'Unread' : 'Seen'}"></span>
        <span style="min-width:0;flex:1"><span style="display:flex;justify-content:space-between;gap:8px"><span style="font-weight:${unseen ? 600 : 500}">${esc(n.title)}</span><small class="sub" style="flex:none">${esc(Core.fmtDate(n.at, d.today))}</small></span>
        <span class="pv">${esc(Kit.preview(n.text))}</span></span></button>`; }).join('')}</section>
      <article class="preview-pane reader" aria-label="Announcement"><div class="pv-head"><div><div class="sub">${esc([d.course.name, Core.fmtDate(sel.at, d.today)].filter(Boolean).join(' · '))}</div><h2 class="h pv-title">${esc(sel.title)}</h2></div>
        <div class="row-gap"><a class="btn ghost" href="${esc(Kit.safeHref(sel.href))}" target="_blank" rel="noopener">Open in Brightspace ${Kit.outGlyph}${Kit.blankNote}</a></div></div>
        <div class="ann-html" id="c-ann"></div>
        ${sel.files?.length ? '<section class="panel attachment-panel" aria-labelledby="attachment-heading" id="c-attachments"></section>' : ''}</article></div>`;
  }

  // ---------- due tab ----------
  const { doneKey } = Core;
  function dueHTML(d, earlierOpen) {
    const g = Core.groupDeadlines(d.deadlines, d.today, { horizon: 14 });
    const pastAll = d.deadlines.filter((x) => x.day < d.today).reverse();
    let nextFeedbackId = 0;
    const row = (x) => {
      const key = doneKey(x), done = d.done.has(key);
      const status = x.kind === 'assignment' && x.statusKnown ? (x.submitted ? `<span class="chip ok">Submitted ${Kit.icon('check', 12)}</span>` : '<span class="chip warn">Not submitted</span>')
        : `<button class="btn sm${done ? ' done' : ''}" data-a="c-done" data-k="${esc(doneKey(x))}" aria-pressed="${done}" aria-label="${done ? 'Done' : 'Mark done'}: ${esc(x.title)}">${done ? 'Done ' + Kit.icon('check') : 'Mark done'}</button>`;
      const hasFeedback = x.kind === 'assignment' && x.hasFeedback;
      const open = hasFeedback && assignmentFeedbackOpen.has(key);
      const id = hasFeedback ? `due-feedback-${++nextFeedbackId}` : '';
      const feedback = hasFeedback ? `<button class="btn" data-a="c-feedback" data-k="${esc(key)}" data-id="${id}"
        aria-label="Feedback for ${esc(x.title)}" aria-controls="${id}" aria-expanded="${open}">Feedback</button>` : '';
      const detail = hasFeedback ? `<div class="feedback-detail" id="${id}"${open ? '' : ' hidden'}>
        ${open && (x.feedbackHtml || x.feedbackText) ? `<div data-due-feedback="${esc(key)}"></div>` : '<p class="sub">No written feedback is available here.</p>'}</div>` : '';
      return `<div class="due-row"><div class="date"><span>${esc(Core.fmtDay(x.day).split(' ')[2])}</span><b class="h">${esc(Core.fmtDay(x.day).split(' ')[1])}</b></div>
        <div style="min-width:0"><div class="tt" title="${esc(x.title)}">${esc(x.title)}${hasFeedback && !d.seenFeedback.has(key) ? ' <span class="pill ok">New</span>' : ''}</div><div class="sub">${esc(Core.dueLabel(x))} · ${esc(Core.relDays(d.today, x.day))}</div>${feedback}</div>
        <div class="due-actions">${status}<a class="link" href="${esc(Kit.safeHref(x.href))}" target="_blank" rel="noopener" aria-label="Open ${esc(x.title)} in Brightspace">Open ${Kit.outGlyph}${Kit.blankNote}</a></div>
        ${detail}</div>`;
    };
    const block = (label, items, cls) => !items.length ? '' : `<section class="due-group"><h2 class="lbl ${cls || ''}">${label} <span class="sub">· ${items.length}</span></h2>${items.map(row).join('')}</section>`;
    if (d.dueMissing) return `<div class="course-inner due-wrap"><div class="panel"><p class="empty">Couldn’t load this course’s dates. Use Refresh to try again.</p></div></div>`;
    return `<div class="course-inner due-wrap">${d.datesIncomplete ? `<p class="banner" role="status">${Kit.INCOMPLETE}</p>` : ''}<div class="panel">${block('Past due date · not submitted', g.past, 'bad')}${block('This week', g.week, 'warn')}${block('Next 14 days', g.soon)}${block('Later', g.later)}${g.past.length + g.week.length + g.soon.length + g.later.length ? '' : '<p class="empty">Nothing due. Dates your lecturer adds in Brightspace show up here.</p>'}</div>
      ${pastAll.length ? `<details class="panel" data-earlier${earlierOpen ? ' open' : ''}><summary class="lbl">Earlier this semester · ${pastAll.length}</summary>${pastAll.map(row).join('')}</details>` : ''}
      ${d.feedbackCounts.more ? `<div class="panel"><a class="link" href="${esc(Kit.safeHref(d.course.homeUrl))}" target="_blank" rel="noopener">${d.feedbackCounts.more} more in Brightspace ${Kit.outGlyph}${Kit.blankNote}</a>
        <p class="note">Brightspace still counts feedback as unread until you open it there.</p></div>` : ''}
      <p class="note">Dates come from this course’s assignment folders, quiz windows and calendar events. “Submitted” shows when Brightspace reports it; “Mark done” is a note for yourself, saved on this device.</p></div>`;
  }

  // ---------- render ----------
  function newGradeIds(d) {
    const baseline = gradeVisit?.ou === d.course.id ? gradeVisit.baseline : d.seenGrades;
    return new Set(baseline ? d.grades.rows.filter((g) => !baseline.includes(g.id)).map((g) => g.id) : []);
  }

  function gradesHTML(d) {
    const g = d.grades;
    if (!g?.available) return `<div class="course-inner grades-wrap"><section class="panel"><h2>${d.gradesMissing ? "Couldn’t load grades" : "Grades aren’t available here"}</h2><p class="sub">${d.gradesMissing ? 'Use Refresh to try again, or open' : 'Open'} the course in Brightspace to check its gradebook.</p></section></div>`;
    const newIds = newGradeIds(d);
    const visible = [['points', 'Points'], ['weight', 'Weights']].filter(([key]) => g.rows.some((row) => row[key]));
    const rows = g.rows.map((row) => {
      const key = `${d.course.id}:${row.id}`;
      const open = feedbackOpen.has(key), hasFeedback = row.feedback.html || row.feedback.text;
      const date = Core.fmtDate(row.released, d.today) || '—';
      return `<tr><td><strong>${esc(row.title)}</strong>${newIds.has(row.id) ? ' <span class="pill ok">New</span>' : ''}
        ${row.category ? `<small>${esc(row.category)}</small>` : ''}</td><td class="sub">${esc(date)}</td>
        <td><strong>${esc(row.displayed ?? '—')}</strong>${row.points && String(row.displayed).replace(/\s/g, '') !== row.points.join('/') ? `<small>Points ${esc(row.points.join(' / '))}</small>` : ''}
        ${row.weight ? `<small>Weight ${esc(row.weight.join(' / '))}</small>` : ''}</td>
        <td>${hasFeedback ? `<button class="btn" data-a="c-feedback" data-id="${esc(row.id)}" aria-label="Feedback for ${esc(row.title)}" aria-controls="grade-feedback-${esc(row.id)}" aria-expanded="${open}">Feedback</button>` : ''}</td></tr>
        ${hasFeedback ? `<tr class="grade-feedback" id="grade-feedback-${esc(row.id)}" ${open ? '' : 'hidden'}><td colspan="4"><div><h3 class="lbl">From your lecturer</h3><div data-grade-feedback="${esc(row.id)}"></div></div></td></tr>` : ''}`;
    }).join('');
    return `<div class="course-inner grades-wrap"><div class="grades-summary">
      <section class="panel"><h2 class="lbl">Released</h2><strong class="grades-count">${g.rows.length} <span class="sub">${g.rows.length === 1 ? 'item' : 'items'}</span></strong><div class="sub">More appear as your lecturers release them</div></section>
      <section class="panel"><h2 class="lbl">Final grade</h2><strong class="grades-final">${esc(g.final ?? 'Not released')}</strong><div class="sub">Shows here once Brightspace releases it</div></section>
      </div>${g.rows.length || g.more ? `<section class="grades-table" role="region" tabindex="0" id="released-grades" aria-label="Released grades"><table>
      <thead><tr><th scope="col">Item</th><th scope="col">Released</th><th scope="col">Grade</th><th scope="col">Feedback</th></tr></thead>
      <tbody>${rows}${g.more ? `<tr><td colspan="4" class="sub">${g.more} more grade ${g.more === 1 ? 'item is' : 'items are'} set up in this course. Each one shows up here when it’s released.</td></tr>` : ''}</tbody></table></section>` : ''}
      ${g.rows.length ? '' : '<section class="panel grades-empty"><h2>No grades released yet</h2><p class="sub">Grades appear here as Brightspace releases them. You’ll see a New badge on this tab when that happens.</p></section>'}
      <p class="note">Grades as Brightspace displays them. ${visible.length ? esc(visible.map(([, label]) => label).join(' and ') + ' appear for items that allow them.') : 'Points and weights are hidden by the course.'}</p></div>`;
  }

  /**
   * Draw a whole tab, but only when something changed: background refreshes must not reset scrolling, previews or focus.
   * `content` is untrusted text filled in by `fill`, compared here because it isn't part of the markup.
   */
  function paintAll(d, key, markup, content, fill, item = null) {
    const next = markup + '\0' + content, h = st.key === key && el.querySelector('.ch');
    if (h) paintHead(d);
    if (h && st.markup === next) return;
    const panes = h ? ['.tree-pane', '.course-inner', ...(st.item === item ? ['.preview-pane'] : [])] : [];
    const tops = panes.map((pane) => [pane, el.querySelector(pane)?.scrollTop || 0]);
    ctx.preserveFocus(el, () => {
      const head = h ? el.querySelector('.ch') : null;
      if (head) { while (head.nextSibling) head.nextSibling.remove(); head.insertAdjacentHTML('afterend', markup); }
      else el.innerHTML = (st.headMarkup = header(d)) + markup;
      fill();
    });
    for (const [pane, top] of tops) if (top) { const box = el.querySelector(pane); if (box) box.scrollTop = top; }
    Object.assign(st, { key, item, markup: next });
  }
  function paintHead(d) {
    const h = el.querySelector('.ch'), head = header(d);
    if (!h || head === st.headMarkup) return;
    ctx.preserveFocus(el, () => {
      const open = h.querySelector('.course-download').open;
      h.outerHTML = st.headMarkup = head;
      el.querySelector('.course-download').open = open;
    });
  }

  async function render(main, vm, c) {
    el = main; ctx = c;
    const route = c.route, ticket = ++rendering;
    const course = vm.allById[route.ou];
    if (!course) {
      const [title, text] = vm.noCoursesSaved ? ["Couldn’t load this course", "Your courses aren’t saved yet, and Brightspace didn’t answer."] : ['Course unavailable', "That course isn’t in your enrolments."];
      ctx.preserveFocus(el, () => { el.innerHTML = `<div class="page"><h1 class="h">${title}</h1><section class="panel start"><p class="sub">${text}</p><div class="row-gap">
        <button class="btn pri" data-a="refresh">Refresh</button><a class="btn" href="#/">Back to Home</a></div></section></div>`; });
      st.key = null;
      return;
    }
    // Opening a course that isn't saved yet: don't leave the previous one on screen under the new address.
    const key = `${course.id}|${route.tab}`;
    if (st.key !== key && slow.key !== key) {
      clearTimeout(slow.timer);
      slow = { key, timer: setTimeout(() => {
        const { view, ou, tab } = ctx.route;
        if (view !== 'course' || `${ou}|${tab}` !== key || st.key === key) return;
        st.key = null;
        el.innerHTML = `<div class="page wide" aria-busy="true"><h1 class="h" tabindex="-1">${esc(course.name)}</h1><div class="skel"></div><div class="skel"></div></div>`;
      }, 150) };
    }
    const d = await load(course, vm, route.tab);
    if (ticket !== rendering || c.route !== route) return;
    clearTimeout(slow.timer); slow = {};
    const previous = data;
    data = d;
    const tab = route.tab;
    if (tab !== 'grades') gradeVisit = null;
    if (tab === 'content') {
      const want = c.route.sel || st.sel && st.key === key && st.sel || defaultSel(d);
      const selected = d.bySelection.get(want);
      const newlyOpened = want !== st.sel || st.key !== key || (selected && !previous?.bySelection.has(want));
      st.sel = want;
      if (newlyOpened) revealSel(d, selected);
      if (st.key !== key || !el.querySelector('#c-tree')) {
        const head = header(d);
        ctx.preserveFocus(el, () => { el.innerHTML = head + contentShell(d); });
        Object.assign(st, { key, previewMarkup: null, headMarkup: head, markup: null });
        el.querySelector('#c-tree .sel')?.scrollIntoView({ block: 'nearest' });
      } else {
        paintHead(d);
        paintTree(d);
      }
      paintPreview(d);
      // In a narrow or zoomed window the preview sits below the tree.
      if (newlyOpened && previous?.course.id === course.id && matchMedia('(max-width:900px)').matches) el.querySelector('#c-preview').scrollIntoView({ block: 'start' });
      if (newlyOpened && selected?.kind === 'file') markFileSeen(d, selected);
    } else if (tab === 'news') {
      if (c.route.sel) st.newsSel = c.route.sel;
      const markup = newsHTML(d);
      const selected = d.news.find((n) => String(n.id) === String(st.newsSel));
      paintAll(d, key, markup, selected ? (selected.html || selected.text) + JSON.stringify(selected.files) : '', () => {
        const box = el.querySelector('#c-ann'); if (selected && box) selected.html ? Kit.sanitizeInto(box, selected.html) : (box.textContent = selected.text);
        AnnouncementAttachments.show(el.querySelector('#c-attachments'), course.id, selected, ctx.announce);
      }, selected?.id);
      if (selected) markNewsSeen(selected.id);
    } else if (tab === 'grades') {
      if (d.grades?.available && gradeVisit?.ou !== course.id) {
        gradeVisit = { ou: course.id, baseline: d.seenGrades || d.grades.rows.map((g) => g.id) };
      }
      const byId = new Map((d.grades?.rows || []).map((g) => [g.id, g]));
      paintAll(d, key, gradesHTML(d), JSON.stringify([...byId.values()].map((g) => g.feedback)), () => {
        for (const box of el.querySelectorAll('[data-grade-feedback]')) {
          const { html, text } = byId.get(box.dataset.gradeFeedback).feedback;
          if (html) Kit.sanitizeInto(box, html); else box.textContent = text;
        }
      });
      if (d.grades?.available) {
        const ids = [...new Set([...(d.seenGrades || []), ...byId.keys()])];
        if (!d.seenGrades || ids.length !== d.seenGrades.length) {
          await Data.Prefs.update('seenGrades', {}, (seen) => ({ ...seen, [course.id]: [...new Set([...(seen[course.id] || []), ...ids])] }));
        }
      }
    } else {
      const earlierOpen = st.key === key && el.querySelector('[data-earlier]')?.open;
      const byKey = new Map(d.deadlines.filter((item) => item.hasFeedback).map((item) => [doneKey(item), item]));
      paintAll(d, key, dueHTML(d, earlierOpen), JSON.stringify([...byKey.values()].map((item) => item.feedbackHtml || item.feedbackText)), () => {
        for (const box of el.querySelectorAll('[data-due-feedback]')) {
          const item = byKey.get(box.dataset.dueFeedback);
          if (item.feedbackHtml) Kit.sanitizeInto(box, item.feedbackHtml); else box.textContent = item.feedbackText;
        }
      });
    }
  }

  async function markFileSeen(d, file) {
    if (!d.newIds.has(file.id)) return;
    const ou = d.course.id;
    await Data.Prefs.update('seenFiles', {}, (seen) => seen[ou] ? { ...seen, [ou]: { ...seen[ou], [file.id]: file.modified || '' } } : seen);
    ctx.refresh();
  }
  async function markNewsSeen(id) {
    if ((await Data.Prefs.get('seenNews', [])).includes(id)) return;
    await Data.Prefs.update('seenNews', [], (seen) => [...new Set([...seen, id])]);
    ctx.refresh();
  }

  // ---------- downloads ----------
  function paintDownload() {
    const bar = el.querySelector('.dlbar');
    if (!bar) return;
    const dl = st.dl?.key === st.sel && st.dl?.ou === data?.course.id ? st.dl : null;
    bar.hidden = !dl;
    if (dl) {
      Kit.updateProgress(bar.querySelector('.bar'), dl.done, dl.total);
      bar.querySelector('.sub').textContent = dl.msg;
    }
    el.querySelectorAll('#c-preview [data-a=c-zip], #c-preview [data-a=c-folder]').forEach((button) =>
      button.setAttribute('aria-disabled', String(!!st.dl?.busy)));
  }

  async function download(mode, sel = st.sel) {
    const d = data; if (choosingFolder || st.dl?.busy || !d || !sel || !sel.startsWith('m:')) return;
    const mod = sel === 'm:root' ? { title: d.course.name, children: d.tree, path: [], root: true } : d.bySelection.get(sel);
    if (!mod?.children) return;
    const files = Core.flatten(mod.children, 'file'); if (!files.length) return;
    const base = mod.root ? [] : [...mod.path, mod.title];
    const label = Kit.safeName(`${d.course.code} ${mod.root ? d.course.name : Kit.cleanTitle(mod.title)}`);
    let dir = null;
    if (mode === 'folder') {
      choosingFolder = true;
      try { dir = await (await window.showDirectoryPicker({ mode: 'readwrite' })).getDirectoryHandle(label, { create: true }); }
      catch { return; }
      finally { choosingFolder = false; }
    }
    const dl = st.dl = { key: sel, ou: d.course.id, done: 0, total: files.length, busy: true, msg: `Downloading ${files.length} ${files.length === 1 ? 'file' : 'files'}…` };
    paintDownload(); ctx.announce(dl.msg);
    const paths = Kit.uniquePaths(files.map((f) => Kit.filePath(f, base)));
    const entries = []; let fail = 0, skipped = 0, i = 0;
    const worker = async () => {
      while (i < files.length) {
        const path = paths[i], f = files[i++];
        try {
          if (dir && await Kit.existsIn(dir, path)) skipped++;
          else { const bytes = await Kit.fetchFile(f); if (dir) await Kit.writeIn(dir, path, bytes); else entries.push({ name: `${label}/${path}`, data: bytes }); }
        } catch { fail++; }
        dl.done++; dl.msg = `${dl.done} of ${files.length} files${fail ? ` · ${fail} failed` : ''}`; paintDownload();
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    try {
      if (!dir && entries.length) { entries.sort((a, b) => a.name.localeCompare(b.name)); Kit.saveBlob(Kit.makeZip(entries), `${label}.zip`); }
      dl.msg = `Done: ${files.length - fail - skipped} saved${skipped ? `, ${skipped} already there` : ''}${fail ? `, ${fail} failed` : ''}.`;
    } catch { dl.msg = 'Could not create the ZIP.'; }
    dl.busy = false; paintDownload(); ctx.announce(dl.msg);
    setTimeout(() => { if (st.dl === dl) { st.dl = null; paintDownload(); } }, 6000);
  }

  // ---------- events (forwarded from the shell) ----------
  async function onClick(e) {
    const t = e.target.closest('[data-a]'); if (!t || !data) return false;
    if (AnnouncementAttachments.onClick(t)) return true;
    const a = t.dataset.a, d = data, ou = d.course.id;
    if (a === 'c-mod') {
      const id = t.dataset.id, ex = expandedSet(ou), wasSel = st.sel === 'm:' + id;
      if (wasSel || !ex.has(id)) { ex.has(id) && wasSel ? ex.delete(id) : ex.add(id); }
      st.focusIdx = Number(t.dataset.i) || 0;
      ctx.navigate(`#/course/${ou}/content/m:${id}`); return true;
    }
    if (a === 'c-file') { if (t.dataset.i !== undefined) st.focusIdx = Number(t.dataset.i); ctx.navigate(`#/course/${ou}/content/f:${t.dataset.id}`); return true; }
    if (a === 'c-refresh-content') {
      const selection = st.sel;
      const status = t.closest('#c-preview').querySelector('[data-content-refresh-status]');
      t.disabled = true; status.textContent = 'Refreshing…';
      try {
        const { value } = await Data.toc(ou, { force: true });
        const found = value && (!selection || selection === 'm:root' || Core.flatten(value).some((node) => selectionFor(node) === selection));
        if (found) ctx.refresh();
        else status.textContent = value ? 'The item is still missing from the latest course content.' : 'Couldn’t refresh course content.';
      } catch { status.textContent = 'Couldn’t refresh course content.'; }
      finally { t.disabled = false; }
      return true;
    }
    if (a === 'c-chip') {
      st.chip = t.dataset.k; paintTree(d);
      for (const chip of el.querySelectorAll('.chips button')) {
        const on = chip === t; chip.setAttribute('aria-pressed', on); chip.classList.toggle('on', on);
      }
      announceMatches(); return true;
    }
    if (a === 'c-zip') { download('zip'); return true; }
    if (a === 'c-folder') { download('folder'); return true; }
    if (a === 'c-zip-root' || a === 'c-folder-root') {
      const menu = t.closest('details'); menu.open = false; menu.querySelector('summary').focus();
      download(a === 'c-zip-root' ? 'zip' : 'folder', 'm:root');
      ctx.navigate(`#/course/${ou}/content/m:root`);
      return true;
    }
    if (a === 'c-news') { ctx.navigate(`#/course/${ou}/news/${t.dataset.id}`); return true; }
    if (a === 'c-feedback') {
      if (t.dataset.k) {
        const key = t.dataset.k;
        if (assignmentFeedbackOpen.has(key)) assignmentFeedbackOpen.delete(key);
        else {
          assignmentFeedbackOpen.add(key);
          await ctx.markFeedbackSeen(key);
        }
        await ctx.refreshView();
        return true;
      }
      const key = `${ou}:${t.dataset.id}`;
      const open = !feedbackOpen.has(key);
      if (open) feedbackOpen.add(key); else feedbackOpen.delete(key);
      t.setAttribute('aria-expanded', String(open));
      t.closest('tr').nextElementSibling.hidden = !open;
      return true;
    }
    if (a === 'c-done') {
      const k = t.dataset.k, done = await Data.Prefs.update('doneItems', [], (items) => items.includes(k) ? items.filter((x) => x !== k) : [...items, k]);
      ctx.announce(done.includes(k) ? 'Marked as done.' : 'Marked as to do.'); ctx.refresh(); return true;
    }
    return false;
  }

  function announceMatches() {
    const count = (st.rows || []).filter((row) => row.n.kind !== 'module').length;
    ctx.announce(count ? `${count} ${count === 1 ? 'item' : 'items'}.` : st.rows?.length ? 'Only folders match.' : 'Nothing matches.');
  }

  function onInput(e) {
    if (e.target.id !== 'c-filter' || !data) return false;
    st.filter = e.target.value; st.focusIdx = 0; paintTree(data); announceMatches(); return true;
  }

  /** Tree keyboard navigation and "/" to filter */
  function onKey(e) {
    const menu = e.target.closest('.course-download[open]');
    if (menu && e.key === 'Escape') { e.preventDefault(); menu.open = false; menu.querySelector('summary').focus(); return true; }
    if (!data || ctx.route.tab !== 'content') return false;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
    if (e.key === '/' && !typing) { const f = el.querySelector('#c-filter'); if (f) { e.preventDefault(); f.focus(); f.select(); } return true; }
    if (e.key === 'Escape' && typing && document.activeElement.id === 'c-filter') {
      e.preventDefault();
      const selected = el.querySelector('#c-tree [aria-selected=true]') || el.querySelector('#c-tree [tabindex="0"]');
      if (selected) {
        el.querySelector('#c-tree [tabindex="0"]')?.setAttribute('tabindex', '-1');
        selected.tabIndex = 0; st.focusIdx = Number(selected.dataset.i); selected.focus();
      }
      return true;
    }
    const row = e.target.closest && e.target.closest('.tr'); if (!row) return false;
    const rows = [...el.querySelectorAll('#c-tree .tr')], i = rows.indexOf(row);
    const focus = (j) => {
      const all = [...el.querySelectorAll('#c-tree .tr')], r = all[Math.max(0, Math.min(all.length - 1, j))];
      if (r) { all.forEach((x) => x.setAttribute('tabindex', '-1')); r.setAttribute('tabindex', '0'); r.focus(); st.focusIdx = Number(r.dataset.i); }
    };
    if (e.key === 'ArrowDown') { e.preventDefault(); focus(i + 1); return true; }
    if (e.key === 'ArrowUp') { e.preventDefault(); focus(i - 1); return true; }
    if (e.key === 'Home') { e.preventDefault(); focus(0); return true; }
    if (e.key === 'End') { e.preventDefault(); focus(rows.length - 1); return true; }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && row.dataset.a === 'c-mod') {
      e.preventDefault(); const id = row.dataset.id, ex = expandedSet(data.course.id);
      if (e.key === 'ArrowRight' && !ex.has(id)) { ex.add(id); paintTree(data); focus(i); }
      else if (e.key === 'ArrowLeft' && ex.has(id)) { ex.delete(id); paintTree(data); focus(i); }
      else if (e.key === 'ArrowRight') focus(i + 1);
      return true;
    }
    if (e.key === 'ArrowLeft') { // jump to the parent module
      e.preventDefault(); const lvl = Number(row.getAttribute('aria-level'));
      for (let j = i - 1; j >= 0; j--) if (Number(rows[j].getAttribute('aria-level')) < lvl) { focus(j); break; }
      return true;
    }
    return false;
  }

  return { render, onClick, onInput, onKey, leave: () => { gradeVisit = null; }, state: st };
})();


// ---- src/calendar.js ----
const CalendarView = (() => {
  const { esc, addDays, intersectsDays, fmtDay, timeSGT } = Core;
  const months = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fullDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const date = (key) => new Date(key + 'T00:00:00Z');
  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  // Singapore Ministry of Manpower, gazetted dates covered by the 2026–27 teaching calendar.
  const holidays = {
    '2026-01-01': 'New Year’s Day', '2026-02-17': 'Chinese New Year', '2026-02-18': 'Chinese New Year',
    '2026-03-21': 'Hari Raya Puasa', '2026-04-03': 'Good Friday', '2026-05-01': 'Labour Day',
    '2026-05-27': 'Hari Raya Haji', '2026-05-31': 'Vesak Day', '2026-06-01': 'Vesak Day (observed)',
    '2026-08-09': 'National Day', '2026-08-10': 'National Day (observed)', '2026-11-08': 'Deepavali',
    '2026-11-09': 'Deepavali (observed)', '2026-12-25': 'Christmas Day',
    '2027-01-01': 'New Year’s Day', '2027-02-06': 'Chinese New Year', '2027-02-07': 'Chinese New Year',
    '2027-02-08': 'Chinese New Year (observed)', '2027-03-10': 'Hari Raya Puasa', '2027-03-26': 'Good Friday',
    '2027-05-01': 'Labour Day', '2027-05-17': 'Hari Raya Haji', '2027-05-20': 'Vesak Day',
    '2027-08-09': 'National Day', '2027-10-28': 'Deepavali', '2027-12-25': 'Christmas Day',
  };
  // https://www.mom.gov.sg/newsroom/press-releases/2025/0616-public-holidays-for-2026
  // https://www.mom.gov.sg/newsroom/press-releases/2026/0618-public-holidays-for-2027
  let month, selected, mode = 'month', model;
  const filters = new Set();
  const MAX_CHIPS = 3;

  const monthOf = (day) => day.slice(0, 7) + '-01';
  const endDay = (item) => item.end || item.day || Core.dayKey(item.at);
  const startDay = (item) => item.start || (item.opensAt ? Core.dayKey(item.opensAt) : endDay(item));
  const itemType = (d) => d.sourceNewsId != null ? 'announcement' : d.role === 'due' ? 'deadline' : 'window';
  const itemTime = (d) => {
    if (d.sourceNewsId != null) return d.start === d.end ? fmtDay(d.start) + (d.time ? ' · ' + d.time : '') : Kit.range(d.start, d.end);
    if (d.allDay) return 'All day';
    if (d.opensAt) {
      if (d.first === d.last) return timeSGT(d.opensAt) + '–' + timeSGT(d.at);
      return `${fmtDay(d.first)} ${timeSGT(d.opensAt)} – ${fmtDay(d.last)} ${timeSGT(d.at)}`;
    }
    const labels = { due: 'Due', opens: 'Opens', closes: 'Closes' };
    return (labels[d.role] || '') + ' ' + timeSGT(d.at);
  };
  const dot = (item) => '<span class="dot" style="background:' + item.color + '" aria-hidden="true"></span>';
  const byDay = (items, day) => items.filter((item) => intersectsDays(item, day, day));
  const forToday = (day) => {
    selected = day;
    month = monthOf(day);
  };
  const control = (action, value, content, attributes = '') =>
    `<button type="button" class="btn" data-a="cal-${action}" data-k="${value}" ${attributes}>${content}</button>`;

  function eventDetails(item, showCourse = true) {
    const href = item.sourceNewsId != null ? '#/course/' + item.ou + '/news/' + item.sourceNewsId : Kit.safeHref(item.href);
    const attrs = item.sourceNewsId == null ? ' target="_blank" rel="noopener"' : '';
    const title = href ? `<a href="${esc(href)}"${attrs}>${esc(item.title)}${attrs ? Kit.blankNote : ''}</a>` : esc(item.title);
    return `<div class="cal-event">${dot(item)}<div><strong>${title}</strong>${showCourse ? `<small>${esc(item.course)} · ${itemType(item) === 'announcement' ? 'From announcement' : itemType(item) === 'window' ? 'Quiz window' : 'Deadline'}</small>` : ''}
      <small class="cal-time">${esc(itemTime(item))}</small></div></div>`;
  }

  function weekRanges(items, monday, sunday) {
    const lanes = [];
    const spanning = items.filter((item) => item.first < item.last)
      .sort((a, b) => a.first.localeCompare(b.first) || b.last.localeCompare(a.last));
    const bars = spanning.map((item) => {
      const start = item.first < monday ? monday : item.first, end = item.last > sunday ? sunday : item.last;
      const first = Core.daysBetween(monday, start), last = Core.daysBetween(monday, end);
      let lane = lanes.findIndex((occupiedThrough) => occupiedThrough < first);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = last;
      const continued = (start !== item.first ? ' continues-left' : '') + (end !== item.last ? ' continues-right' : '');
      return `<span class="cal-chip cal-range ${itemType(item)}${continued}" title="${esc(item.title + ' · ' + item.course)}"
        style="grid-column:${first + 1}/${last + 2};grid-row:${lane + 1}"> ${dot(item)}<span>${esc(item.title)}</span></span>`;
    }).join('');
    return { bars, laneCount: lanes.length };
  }

  function monthHTML(first, last, items, vm) {
    let rows = '';
    for (let monday = first; monday <= last; monday = addDays(monday, 7)) {
      const week = vm.week1 ? Core.weekNumber(vm.week1, monday) : null;
      const isoWeek = 1 + Math.floor(Core.daysBetween(date(addDays(monday, 3)).getUTCFullYear() + '-01-01', addDays(monday, 3)) / 7);
      const sunday = addDays(monday, 6), inWeek = items.filter((item) => item.first <= sunday && item.last >= monday);
      const { bars, laneCount } = weekRanges(inWeek, monday, sunday);
      const cells = weekDays.map((_, i) => {
        const key = addDays(monday, i), day = date(key);
        const data = inWeek.filter((item) => item.first <= key && item.last >= key);
        const label = [fullDay.format(day), holidays[key], ...(data.length ? data.map((item) => `${item.title} ${itemTime(item)} (${item.course})`) : ['Nothing scheduled'])].filter(Boolean).join(', ');
        const single = data.filter((item) => item.first === item.last);
        const shown = single.length > MAX_CHIPS ? single.slice(0, MAX_CHIPS - 1) : single; // the day panel lists them all
        const chips = shown.map((item) => {
          const time = item.time ? 'Due ' + item.time : item.sourceNewsId != null ? '' : itemTime(item).trim();
          const label = esc(time).replace(/^Due /, '<span class="cal-verb">Due </span>');
          return `<span class="cal-chip ${itemType(item)}" title="${esc(item.title + ' · ' + item.course)}" style="--course-color:${item.color}"><span class="cal-text"><b>${esc(item.title)}</b>${time ? `<small>${label}</small>` : ''}</span></span>`;
        }).join('') + (shown.length < single.length ? `<span class="cal-more">+${single.length - shown.length} more</span>` : '');
        return `<button class="cal-day ${monthOf(key) === month ? '' : 'outside'}" data-a="cal-day" data-k="${key}" aria-label="${esc(label)}" aria-pressed="${key === selected}" tabindex="${key === selected ? 0 : -1}">
          <span class="cal-day-head"><span class="${key === vm.today ? 'cal-today' : ''}">${day.getUTCDate() === 1 ? esc(day.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })) + ' ' : ''}${day.getUTCDate()}</span>${holidays[key] ? `<small title="${esc(holidays[key])}">${esc(holidays[key])}</small>` : ''}</span>${chips}</button>`;
      });
      rows += `<div class="cal-row cal-week-row" style="--range-lanes:${laneCount}"><div class="cal-week">Wk ${week > 0 ? week : isoWeek}</div>
        ${cells.join('')}${bars ? `<div class="cal-ranges" aria-hidden="true">${bars}</div>` : ''}</div>`;
    }
    return `<section class="cal-grid" aria-label="Month"><div class="cal-row cal-weekdays"><span></span>${weekDays.map((day) => '<span>' + day + '</span>').join('')}</div>${rows}</section>`;
  }

  function agendaHTML(first, items, vm) {
    const days = new Map();
    for (const item of items) {
      const day = item.first < first ? first : item.first;
      if (!days.has(day)) days.set(day, []);
      days.get(day).push(item);
    }
    const groups = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, entries]) =>
      `<div class="cal-agenda-row"><div><strong>${fmtDay(day)}</strong><small class="cap">${Core.relDays(vm.today, day)}</small></div><div>${entries.map((item) => eventDetails(item)).join('')}</div></div>`).join('');
    return `<section class="panel cal-agenda" aria-label="Agenda">${groups || '<p class="empty">Nothing scheduled in this view.</p>'}</section>`;
  }

  function render(vm) {
    if (!month) forToday(vm.today);
    const first = Core.weekStart(month), d = date(month);
    const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
    const last = addDays(Core.weekStart(addDays(next, -1)), 6);
    const suggestions = Core.findDatesInAnnouncements(vm.allNews, vm.week1, vm.deadlines || []).filter((item) => item.end >= vm.today);
    const additions = new Map(Object.entries(vm.calendarAdds));
    const decorate = (item) => ({ ...item, title: item.title || 'Untitled', first: startDay(item), last: endDay(item), course: vm.byId[item.ou].name, color: vm.byId[item.ou].color });
    const items = [...(vm.deadlines || []), ...additions.values()].filter((item) => vm.byId[item.ou]).map(decorate);
    const ahead = mode === 'agenda' && month.slice(0, 7) === vm.today.slice(0, 7);
    // The month view also shows the days around it. Agenda and the course counts cover the month itself.
    const monthEnd = addDays(next, -1), counted = ahead ? [vm.today, addDays(vm.today, 30)] : [month, monthEnd];
    const [from, until] = mode === 'agenda' ? counted : [first, last];
    const visible = items.filter((item) => !filters.has(item.ou) && intersectsDays(item, from, until));
    model = { suggestions, visible, first: from, last: until };
    const selectedItems = byDay(items.filter((item) => !filters.has(item.ou)), selected);
    const paging = control('month', '-1', Kit.icon('left', 16), 'aria-label="Previous month"') + control('today', '', 'Today') + control('month', '1', Kit.icon('right', 16), 'aria-label="Next month"');
    const actions = `<div class="row-gap"><div class="cal-switch" role="group" aria-label="View">${['month', 'agenda'].map((m) => control('mode', m, m === 'month' ? 'Month' : 'Agenda', 'aria-pressed="' + (mode === m) + '"')).join('')}</div>
      <button class="btn" data-a="cal-export" title="${visible.length ? 'One-time export of the visible calendar' : 'Nothing to export in this view'}" ${visible.length ? '' : 'disabled'}>Download .ics</button></div>`;
    return `<div class="page calendar-wrap">
      ${Kit.pageHead(`Calendar · ${vm.sem.label}${vm.week > 0 ? ' · Week ' + vm.week : ''}`, ahead ? 'Next 30 days' : months.format(d), actions, paging)}
      ${vm.datesIncomplete ? `<p class="banner" role="status">${Kit.INCOMPLETE}</p>` : ''}
      <div class="cal-layout">${mode === 'month' ? monthHTML(first, last, visible, vm) : agendaHTML(from, visible, vm)}
      <aside class="cal-aside"><section class="panel" aria-label="Selected day"><h2>${fullDay.format(date(selected))}</h2><div class="sub cap">${esc(Core.relDays(vm.today, selected))}${holidays[selected] ? ' · ' + esc(holidays[selected]) : ''}</div>
      ${selectedItems.length ? selectedItems.map((item) => eventDetails(item)).join('') : '<p class="note">Nothing due or scheduled.</p>'}${suggestions.length ? '' : '<p class="note">No upcoming dates found in announcements.</p>'}</section>
      ${suggestions.length ? `<section class="panel" aria-label="Found in announcements"><h2>Found in announcements</h2><p class="note">Lightspace worked these out from the wording, so check the announcement before you rely on one.</p>
      ${suggestions.map((item, i) => {
        const added = additions.has(Core.calendarId(item)), info = decorate(item);
        const timing = item.approx ? 'Week of ' + fmtDay(item.start) : itemTime(item);
        return `<div class="cal-suggestion">${dot(info)}<div><a href="#/course/${item.ou}/news/${esc(item.sourceNewsId)}"><strong>${esc(item.title)}</strong></a><small><b>${esc(timing)}</b> · ${esc(info.course)}</small>
        <small>Matched “${esc(item.phrase)}”</small></div><button class="btn${added ? ' done' : ''}" data-a="cal-add" data-k="${i}" aria-pressed="${added}" aria-label="${added ? 'Added' : 'Add'} ${esc(item.title)}, ${esc(timing)}"${added ? ' title="Select to remove from Calendar"' : ''}>${added ? 'Added ' + Kit.icon('check') : 'Add'}</button></div>`;
      }).join('')}</section>` : ''}
      <section class="panel" aria-label="Calendar courses"><h2 class="lbl">Courses · ${ahead ? 'next 30 days' : esc(months.format(d))}</h2>${vm.visible.map((c) => `<label class="cal-filter"><input type="checkbox" data-a="cal-filter" data-k="${c.id}" aria-label="${esc(c.name)}" style="accent-color:${c.color}" ${filters.has(c.id) ? '' : 'checked'}><span>${esc(c.name)}</span><small>${((n) => n ? n + (n === 1 ? ' item' : ' items') : 'None')(items.filter((item) => item.ou === c.id && intersectsDays(item, ...counted)).length)}</small></label>`).join('')}
      <div class="cal-key"><span><i class="cal-chip deadline"></i>Deadline from Brightspace</span><span><i class="cal-chip window"></i>Quiz window</span><span><i class="cal-chip announcement"></i>Added from an announcement</span></div></section>
      </aside></div></div>`;
  }

  async function onClick(el, vm, refresh, announce) {
    const action = el.dataset.a, key = el.dataset.k;
    if (!action.startsWith('cal-')) return false;
    if (action === 'cal-export') {
      Kit.saveBlob(new Blob([Core.calendarICS(model.visible)], { type: 'text/calendar;charset=utf-8' }), 'lightspace-' + month.slice(0, 7) + '.ics');
      return true;
    }
    if (action === 'cal-add') {
      const item = model.suggestions[Number(key)];
      if (!item) return true;
      const id = Core.calendarId(item), adding = el.getAttribute('aria-pressed') !== 'true';
      await Data.Prefs.update('calendarAdds', {}, (saved) => {
        const { [id]: _, ...rest } = saved;
        return adding ? { ...rest, [id]: item } : rest;
      });
      await refresh();
      announce(adding ? `Added ${item.title} to Calendar.` : `Removed ${item.title} from Calendar.`);
      return true;
    }
    if (action === 'cal-mode') mode = key;
    if (action === 'cal-day') selected = key;
    if (action === 'cal-today') forToday(vm.today);
    if (action === 'cal-filter') {
      const ou = Number(key);
      if (el.checked) filters.delete(ou); else filters.add(ou);
    }
    if (action === 'cal-month') {
      const d = date(month);
      month = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + Number(key), 1)).toISOString().slice(0, 10);
      selected = month;
    }
    if (action === 'cal-month' || action === 'cal-today') announce(months.format(date(month)));
    refresh(false);
    return true;
  }

  function onKey(event, repaint, announce) {
    const day = event.target.closest('[data-a=cal-day]');
    if (!day || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return false;
    const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      const at = date(day.dataset.k), last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + (event.key === 'PageUp' ? 0 : 2), 0));
      selected = new Date(Math.min(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), at.getUTCDate()), last)).toISOString().slice(0, 10);
      month = monthOf(selected);
      announce(months.format(date(month)));
      repaint(() => document.querySelector(`[data-a=cal-day][data-k="${selected}"]`)?.focus());
      return true;
    }
    if (!Object.hasOwn(offsets, event.key) && event.key !== 'Home' && event.key !== 'End') return false;
    event.preventDefault();
    const current = day.dataset.k;
    selected = event.key === 'Home' ? Core.weekStart(current) : event.key === 'End' ? addDays(Core.weekStart(current), 6) : addDays(current, offsets[event.key]);
    if (selected < model.first || selected > model.last) { month = monthOf(selected); announce(months.format(date(month))); }
    const next = selected;
    repaint(() => document.querySelector(`[data-a=cal-day][data-k="${next}"]`)?.focus());
    return true;
  }

  return { title: 'Calendar', render, onClick, onKey, reset: () => filters.clear() };
})();


// ---- src/search.js ----
const Search = (() => {
  const { esc } = Core;
  const scopeLabels = [['course', 'This course'], ['semester', 'This semester'], ['all', 'All semesters']];
  const groupLabels = { deadline: 'Deadlines', news: 'Announcements', quiz: 'Quizzes & links', link: 'Quizzes & links', module: 'Modules', file: 'Files' };
  const typeLabels = { deadline: 'DUE', news: 'NEWS', quiz: 'QUIZ', link: 'LINK', module: 'MOD' };
  let dialog, input, list, loadBox, hint, scopes, count, invoker, vm, route, navigate;
  let reading = false, scope, index = [], matches = [], missing = [], active = 0, revision = 0;
  const loading = new Set();
  const PER_GROUP = 25;

  function mount(root) {
    dialog = document.createElement('dialog');
    dialog.className = 'search-dialog';
    dialog.setAttribute('aria-label', 'Search');
    dialog.innerHTML = `<div class="search-top">
      ${Kit.icon('search', 18)}
      <input type="search" role="combobox" aria-label="Search saved course data" placeholder="Search course data" aria-autocomplete="list" aria-controls="search-results" aria-expanded="false" autocomplete="off" autofocus>
      <button class="btn ghost" type="button" data-search="close" aria-label="Esc, close search"><kbd>Esc</kbd></button></div>
      <div class="search-scopes"><div role="group" aria-label="Search scope"></div><span role="status"></span></div>
      <div id="search-results" role="listbox" aria-label="Results" tabindex="-1"></div><p class="search-hint"></p><div class="search-load"></div>
      <footer><span>↑ ↓ move</span><span>Enter open</span><span>Ctrl + Enter open in Brightspace</span><span>Searches saved course data</span></footer>`;
    input = dialog.querySelector('input');
    list = dialog.querySelector('#search-results');
    scopes = dialog.querySelector('[role=group]');
    count = dialog.querySelector('[role=status]');
    loadBox = dialog.querySelector('.search-load');
    hint = dialog.querySelector('.search-hint');
    input.addEventListener('input', () => repaint());
    dialog.addEventListener('click', onClick);
    dialog.addEventListener('close', () => {
      if (!dialog.open && invoker) (invoker.isConnected ? invoker : root.querySelector('[data-a=search]'))?.focus();
    });
    root.append(dialog);
  }

  function chosenSemesters() {
    return scope === 'all' ? vm.sems : [vm.sem];
  }

  async function readSaved() {
    const ticket = ++revision;
    reading = true;
    const pick = (sem) => sem.courses.filter((c) => !vm.hidden.has(c.id) && (scope !== 'course' || c.id === route.ou));
    const saved = await Promise.all(chosenSemesters().map(async (sem) => {
      const records = pick(sem);
      const [deadlines, courses] = await Promise.all([
        Data.Cache.getRec(Data.deadlineKey(sem)),
        Promise.all(records.map(async (c) => {
          const [tree, news, quizzes] = await Promise.all(['toc:', 'news:', 'quizzes:'].map((key) => Data.Cache.getRec(key + c.id)));
          return { c, tree, news, quizzes };
        })),
      ]);
      return { sem, deadlines, courses };
    }));
    if (ticket !== revision || !dialog.open) return;
    const out = [], gaps = [];
    for (const { sem, deadlines, courses } of saved) {
      if (courses.length && (!deadlines || courses.some(({ tree, news, quizzes }) => !tree || !news || !quizzes))) gaps.push(sem);
      for (const { c, tree, news, quizzes } of courses) {
        const course = '#/course/' + c.id;
        const entries = (deadlines?.v || []).filter((item) => Number(item.ou) === Number(c.id));
        const quizById = new Map((quizzes?.v || []).map((q) => [String(q.id), q]));
        const quizKeys = new Set();
        const add = (kind, title, body, local, href, extra = {}) => out.push({ kind, title, body, local, href, c, ...extra });
        for (const d of entries) {
          const key = String(d.entityId);
          const q = d.kind === 'quiz' ? quizById.get(key) : null;
          if (d.kind === 'quiz' && d.entityId != null) {
            if (quizKeys.has(key)) continue;
            quizKeys.add(key);
          }
          add('deadline', d.title, [q?.title, q?.text].filter(Boolean).join(' '), course + '/due', d.href,
            { detail: d.day ? Core.fmtDay(d.day) + ' · ' + Core.timeSGT(d.at) : '' });
        }
        for (const n of news?.v || []) {
          const destination = course + '/news/' + encodeURIComponent(n.id);
          add('news', n.title, n.text, destination, n.href);
          for (const file of n.files || []) {
            if (file.name) add('news', file.name, '', destination, n.href, { detail: 'Attachment · ' + n.title });
          }
        }
        for (const q of quizzes?.v || []) {
          if (!quizKeys.has(String(q.id))) add('quiz', q.title, q.text, course, q.href);
        }
        for (const entry of Core.flatten(tree?.v || [])) {
          const module = entry.kind === 'module';
          add(entry.kind, module ? Kit.cleanTitle(entry.title) : entry.title, [entry.title, ...entry.path].join(' '), course + '/content/' + (module ? 'm:' : 'f:') + entry.id,
            module ? Kit.moduleHref(c.id, entry.id) : entry.kind === 'file' ? Kit.fileUrl(entry) : entry.href,
            { ext: entry.ext, detail: Kit.cleanTitle(entry.path.at(-1) || '') });
        }
      }
    }
    index = out;
    missing = gaps;
    reading = false;
    repaint();
  }

  function repaint(reset = true) {
    if (reset) active = 0;
    const query = input.value.trim();
    const kindOrder = ['deadline', 'news', 'quiz', 'link', 'module', 'file'];
    const groupOf = (entry) => kindOrder.indexOf(entry.kind === 'link' ? 'quiz' : entry.kind);
    const ranked = Core.rankSearch(index, query).map((entry, rank) => ({ entry, rank }))
      .sort((a, b) => groupOf(a.entry) - groupOf(b.entry) || a.rank - b.rank).map(({ entry }) => entry);
    count.textContent = reading ? '' : query ? ranked.length + (ranked.length === 1 ? ' result' : ' results') : '';
    // Draw the best few of each kind: a one-letter search can match a thousand files.
    const totals = new Map();
    matches = ranked.filter((entry) => {
      const label = groupLabels[entry.kind], n = (totals.get(label) || 0) + 1;
      totals.set(label, n);
      return n <= PER_GROUP;
    });
    const groups = [];
    matches.forEach((entry, i) => {
      const label = groupLabels[entry.kind];
      if (groups.at(-1)?.label !== label) groups.push({ label, rows: [] });
      const badge = entry.kind === 'file' ? Kit.extBadge(entry.ext) : `<span class="search-badge search-badge--${entry.kind}">${typeLabels[entry.kind]}</span>`;
      const context = [entry.c.name, entry.detail].filter(Boolean).join(' · ');
      const snippet = entry.kind === 'news' ? Core.searchExcerpt(entry.body, query) : '';
      groups.at(-1).rows.push(`<a class="search-result" href="${esc(entry.local)}" role="option" id="search-hit-${i}" aria-selected="false" tabindex="-1"
        data-search="result" data-index="${i}">${badge}<span class="search-info"><strong>${Core.highlightSearch(entry.title, query)}</strong>
        <small><span class="dot" style="background:${entry.c.color}" aria-hidden="true"></span>${Core.highlightSearch(context, query)}${snippet ? ' · ' + Core.highlightSearch(snippet, query) : ''}</small></span><span class="search-enter">Enter to open</span></a>`);
    });
    list.innerHTML = groups.map(({ label, rows }, i) => `<div role="group" aria-labelledby="search-group-${i}"><div class="search-group lbl" id="search-group-${i}">${label}</div>${rows.join('')}${totals.get(label) > PER_GROUP ? `<p class="note search-more">${totals.get(label) - PER_GROUP} more. Add a word to narrow this down.</p>` : ''}</div>`).join('');
    input.setAttribute('aria-expanded', String(matches.length > 0));
    loadBox.innerHTML = `${query && !matches.length && !reading ? `<p class="empty">Nothing saved matches “${esc(query)}”. Try fewer words or another scope.</p>` : ''}${missing.map((sem) => {
      const count = sem.courses.length;
      const name = sem.key === 'other' ? sem.label : 'Semester ' + sem.sem;
      return `<button class="btn" data-search="load" data-key="${esc(sem.key)}" ${loading.has(sem.key) ? 'disabled' : ''}>${loading.has(sem.key) ? 'Loading' : 'Load'} ${esc(name)} (${count} ${count === 1 ? 'course' : 'courses'})</button>`;
    }).join('')}`;
    hint.hidden = !!query;
    hint.innerHTML = reading || !index.length ? 'Search titles, topics and announcement text.'
      : `Search <b>${index.length.toLocaleString('en-SG')}</b> saved titles, topics and announcements. Try a week, a topic or part of a file name.`;
    select(active);
  }

  function select(next, scroll = false) {
    if (!matches.length) { input.removeAttribute('aria-activedescendant'); return; }
    list.querySelector('[aria-selected=true]')?.setAttribute('aria-selected', 'false');
    active = (next + matches.length) % matches.length;
    const row = list.querySelector('#search-hit-' + active);
    row.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', row.id);
    if (scroll) row.scrollIntoView({ block: 'nearest' });
  }

  function useResult(i, external) {
    const result = matches[i];
    if (!result) return;
    if (external) {
      const href = Kit.safeHref(result.href);
      if (href !== '#') window.open(href, '_blank', 'noopener,noreferrer');
    } else navigate(result.local);
  }

  function paintScopes() {
    scopes.innerHTML = scopeLabels.map(([key, label]) => `<button class="btn" data-search="scope" data-key="${key}"
      aria-pressed="${key === scope}" ${key === 'course' && route.view !== 'course' ? 'disabled title="Open a course to search it"' : ''}>${label}</button>`).join('');
  }

  async function onClick(event) {
    const el = event.target.closest('[data-search]');
    if (!el) return;
    const { search, key, index: i } = el.dataset;
    if (search === 'close') close();
    if (search === 'result') { event.preventDefault(); useResult(Number(i), event.ctrlKey || event.metaKey); }
    if (search === 'scope') {
      scope = key;
      index = []; missing = []; reading = true;
      paintScopes(); repaint(); input.focus();
      await readSaved();
    }
    if (search === 'load' && !loading.has(key)) {
      const sem = vm.sems.find((item) => item.key === key);
      if (!sem) return;
      loading.add(key); repaint(); input.focus();
      try { await Data.syncSemester(sem, { force: true }); }
      finally { loading.delete(key); if (dialog.open) await readSaved(); }
    }
  }

  function onKey(event) {
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    if (event.target !== input || event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); select(active + (event.key === 'ArrowDown' ? 1 : -1), true);
    }
    if (event.key === 'Enter') { event.preventDefault(); useResult(active, event.ctrlKey || event.metaKey); }
  }

  function close(restoreFocus = true) { revision++; if (!restoreFocus) invoker = null; dialog.close(); }
  function open(from, current, currentRoute, go) {
    if (dialog.open || !current) return;
    invoker = from;
    vm = current;
    route = currentRoute;
    navigate = go;
    scope = 'semester';
    index = []; missing = [];
    input.value = '';
    paintScopes(); repaint();
    dialog.showModal(); input.focus();
    readSaved();
  }
  return { mount, open, close, onKey, get opened() { return dialog.open; } };
})();

// ---- src/courses.js ----
const CoursesView = (() => {
  const { esc } = Core;
  const disclosures = new Map();
  let query = '', menuId = null;

  function controls(course, sem, vm, compact = false) {
    const open = menuId === course.id;
    const hidden = vm.hidden.has(course.id), pinned = vm.pinned.has(course.id);
    const button = (action, label, attrs = '') =>
      `<button type="button" role="${action === 'move' ? 'menuitemradio' : 'menuitem'}" data-a="manage-${action}" data-id="${course.id}" ${attrs}>${label}</button>`;
    const choices = vm.semesters.map((s) => button('move', `<span>${esc(s.label)}</span>${s.key === sem.key ? Kit.icon('check') : ''}`,
      `data-k="${esc(s.key)}" aria-checked="${s.key === sem.key}"`)).join('');
    return `<div class="manage-options">
      ${hidden && !compact ? `<button type="button" class="btn" data-a="manage-hide" data-id="${course.id}" aria-label="Show ${esc(course.name)}">Show</button>` : ''}
      <button type="button" class="btn ghost ellipsis" data-a="manage-menu" data-id="${course.id}" aria-label="Options for ${esc(course.name)}"
        aria-haspopup="menu" aria-expanded="${open}">${Kit.icon('more', 18)}</button>
      ${open ? `<div role="menu" aria-label="Options for ${esc(course.name)}" class="menu manage-menu">
        ${button('pin', pinned ? 'Unpin from sidebar' : 'Pin to top of sidebar')}
        <div role="group" aria-labelledby="move-${course.id}"><div class="lbl" id="move-${course.id}">Move to semester</div>${choices}</div>
        <hr>${button('hide', hidden ? 'Show in Lightspace' : 'Hide from Lightspace')}</div>` : ''}
    </div>`;
  }

  const code = (c) => `<span class="manage-code"><span class="dot" style="background:${c.color}" aria-hidden="true"></span>${esc(c.code)}</span>`;

  function courseCard(course, sem, vm) {
    const hidden = vm.hidden.has(course.id), pinned = vm.pinned.has(course.id);
    const upcoming = vm.deadlines?.find((d) => d.ou === course.id && d.day >= vm.today);
    const news = vm.unseenBy[course.id] || 0;
    const { items = 0, more = 0 } = vm.feedbackBy[course.id] || {};
    const feedback = items + more;
    const info = [pinned && 'Pinned', hidden && 'Hidden', news && `${news} new announcement${news === 1 ? '' : 's'}`,
      feedback && `${feedback} new feedback`].filter(Boolean);
    let status = '';
    if (upcoming) status = Core.fmtDay(upcoming.day) + ' · ' + (upcoming.title || 'Untitled');
    else if (course.end && Core.dayKey(course.end) < vm.today || sem.key !== 'other' && vm.curKey && sem.key < vm.curKey) status = 'Ended';
    else if (sem.key === vm.sem.key && vm.deadlines && !hidden) status = 'Nothing due';
    return `<article class="card manage-card${hidden ? ' is-hidden' : ''}" data-course="${course.id}">
      ${code(course)}<a class="manage-link" href="#/course/${course.id}">${esc(course.name)}</a>
      ${info.length ? `<small class="sub">${esc(info.join(' · '))}</small>` : ''}
      <div class="manage-bottom"><small class="${upcoming && upcoming.day <= Core.addDays(vm.today, 3) ? 'warn' : ''}">${esc(status)}</small>${controls(course, sem, vm)}</div></article>`;
  }

  function sections(vm) {
    const q = query.trim().toLowerCase();
    const markup = vm.semesters.flatMap((sem) => {
      const courses = sem.courses.filter((c) => (c.name + ' ' + c.code).toLowerCase().includes(q));
      if (!courses.length) return [];
      const open = q || (disclosures.get(sem.key) ?? sem.key !== 'other');
      return [`<details class="manage-group" data-sem="${esc(sem.key)}" ${open ? 'open' : ''}>
        <summary>${Kit.icon('right')}<strong>${esc(sem.label)}</strong>${sem.key === vm.curKey ? '<span class="pill ok">Current</span>' : ''}
        <span class="sub">${courses.length} ${courses.length === 1 ? 'course' : 'courses'}</span></summary>
        <div class="manage-grid">${courses.map((c) => courseCard(c, sem, vm)).join('')}</div></details>`];
    }).join('');
    return markup || `<p class="empty">${q ? 'No matching courses.' : 'No courses saved.'}</p>`;
  }

  function render(vm) {
    const count = Object.keys(vm.allById).length;
    const find = `<input class="manage-search" type="search" data-a="manage-search" aria-label="Find a course" placeholder="Find a course or code" value="${esc(query)}">`;
    return `<div class="page manage-wrap">${Kit.pageHead(`${count} enrolled ${count === 1 ? 'course' : 'courses'}`, 'All courses', find)}
      <div class="manage-sections">${sections(vm)}</div><p class="note">Courses are grouped by their Brightspace semester code. Organisation changes are saved on this device.</p></div>`;
  }

  function renderList(vm) {
    return `<div class="manage-list">${vm.semesters.flatMap((sem) => sem.courses.map((course) => `<div class="settings-course${vm.hidden.has(course.id) ? ' is-hidden' : ''}" data-course="${course.id}">
      <a href="#/course/${course.id}" class="manage-code"><span class="dot" style="background:${course.color}" aria-hidden="true"></span>${esc(course.name)}</a>
      <select aria-label="Semester for ${esc(course.name)}" data-a="manage-move" data-id="${course.id}">${vm.semesters.map((entry) =>
        `<option value="${esc(entry.key)}" ${entry.key === sem.key ? 'selected' : ''}>${esc(entry.label)}</option>`).join('')}</select>
      <label><input type="checkbox" data-a="manage-hide" data-id="${course.id}" aria-label="Hide ${esc(course.name)}" ${vm.hidden.has(course.id) ? 'checked' : ''}>Hide</label>
      ${controls(course, sem, vm, true)}</div>`)).join('')}</div>`;
  }

  function onInput(e, vm, main, announce) {
    if (e.target.dataset.a !== 'manage-search') return;
    query = e.target.value;
    menuId = null;
    const box = main.querySelector('.manage-sections');
    box.innerHTML = sections(vm);
    const count = box.querySelectorAll('.manage-card').length;
    announce(count ? `${count} ${count === 1 ? 'course' : 'courses'}.` : 'No matching courses.');
  }

  function onToggle(el) {
    if (el.matches?.('.manage-group') && !query.trim()) disclosures.set(el.dataset.sem, el.open);
  }

  function closeMenu(main, focus = false) {
    const trigger = main.querySelector('[data-a=manage-menu][aria-expanded=true]');
    menuId = null;
    if (!trigger) return;
    trigger.setAttribute('aria-expanded', 'false');
    trigger.parentElement.querySelector('.manage-menu')?.remove();
    if (focus) trigger.focus();
  }

  function closeOutside(target, main) {
    if (menuId !== null && !target.closest('.manage-options')) closeMenu(main);
  }

  function onKey(e, main) {
    if (menuId === null) return false;
    const menu = main.querySelector('.manage-menu');
    if (!menu) return false;
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(main, true); return true; }
    if (e.key === 'Tab') { closeMenu(main, true); return false; }
    const items = [...menu.querySelectorAll('button')], i = items.indexOf(e.target);
    if (i < 0) return false;
    const offset = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!offset && !['Home', 'End'].includes(e.key)) return false;
    e.preventDefault();
    const target = offset ? (i + offset + items.length) % items.length : e.key === 'Home' ? 0 : items.length - 1;
    items[target].focus();
    return true;
  }

  async function onClick(el, vm, main, refresh, repaint) {
    const id = Number(el.dataset.id);
    const course = vm.allById[id];
    if (!course) return;
    const action = el.dataset.a;
    if (action === 'manage-menu') {
      if (menuId === id) { closeMenu(main, true); return; }
      menuId = id;
      await repaint();
      const menu = main.querySelector('.manage-menu');
      if (menu?.getBoundingClientRect().bottom > window.innerHeight) menu.classList.add('up');
      menu?.querySelector('button').focus();
      return;
    }
    el.disabled = true;
    if (action === 'manage-move') {
      const target = el.dataset.k ?? el.value;
      if (vm.semesters.some((sem) => sem.key === target)) {
        await Data.Prefs.update('semOverrides', {}, (saved) => {
          const { [id]: _, ...rest } = saved;
          return target === course.semester.key ? rest : { ...rest, [id]: target };
        });
        disclosures.set(target, true);
      }
    } else if (action === 'manage-hide' || action === 'manage-pin') {
      const pref = action === 'manage-hide' ? 'hiddenCourses' : 'pinned';
      await Data.Prefs.update(pref, [], (ids) => ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
    }
    menuId = null;
    await refresh();
    const focusAction = el.matches('input,select') ? action : 'manage-menu';
    main.querySelector('[data-a="' + focusAction + '"][data-id="' + id + '"]')?.focus();
  }

  return { title: 'All courses', render, renderList, onClick, onInput, onToggle, onKey, closeOutside, leave: () => { menuId = null; } };
})();

// ---- src/settings.js ----
const SettingsView = (() => {
  const { esc } = Core;
  const REPO = 'https://github.com/indy39910/lightspace';
  const frequencies = [
    ['visit', 'Every visit', 'Checks each time you open a page'],
    ['stale', 'When older than 15 minutes', 'Recommended'],
    ['manual', 'Only on Refresh', 'You decide when to sync'],
  ];
  const keys = [['Ctrl K', 'Open Search'], ['/', 'Filter the content tree or open Search outside a course'],
    ['G then H', 'Go to Home'], ['G then C', 'Go to Calendar'], ['↑ ↓ ← →', 'Move around the content tree, calendar or search results'],
    ['PgUp PgDn', 'Previous or next month, from a day in Calendar'],
    ['Enter', 'Open the selected result in Lightspace'], ['Ctrl + Enter', 'Open the selected result in Brightspace'], ['Esc', 'Close Search or menus']];
  let draft = null, showReset = false, saved = false, notice = '';
  // The setting is stored as false (light), true (dark) or 'system'. Before 1.0 only the first two existed.
  const themes = [[false, 'Light'], [true, 'Dark'], ['system', 'Match my device']];
  const deviceDark = matchMedia('(prefers-color-scheme: dark)');
  const HINT = 'lightspace-theme'; // a copy outside IndexedDB, which can’t be read before the first paint
  let theme = false;
  function setTheme(value) {
    theme = value === 'system' ? value : value === true;
    // Switch in one step: without this, every hover transition on the page would fade at its own pace.
    const root = document.documentElement;
    root.setAttribute('data-lightspace-switching', '');
    requestAnimationFrame(() => requestAnimationFrame(() => root.removeAttribute('data-lightspace-switching')));
    document.documentElement.toggleAttribute('data-lightspace-dark', theme === 'system' ? deviceDark.matches : theme);
    try { if (theme) localStorage.setItem(HINT, theme === 'system' ? theme : 'dark'); else localStorage.removeItem(HINT); } catch { /* storage is blocked: only the hint is lost */ }
  }
  function applyHint() {
    try { const hint = localStorage.getItem(HINT); if (hint) setTheme(hint === 'system' ? hint : true); } catch { /* as above */ }
  }
  deviceDark.addEventListener('change', () => { if (theme === 'system') setTheme(theme); });
  const loadAppearance = async () => setTheme(await Data.Prefs.get('darkMode', false));

  function render(vm, { syncing, synced, error, shortcuts }) {
    const rows = Object.keys(vm.allById).length;
    return `<div class="page settings-wrap">
      ${Kit.pageHead('Saved in this browser only', 'Settings')}
      <section class="panel" aria-labelledby="settings-appearance"><h2 id="settings-appearance">Appearance</h2>
        <div class="theme-options" role="radiogroup" aria-labelledby="settings-appearance">${themes.map(([value, label]) =>
          `<label class="sync-option"><input type="radio" name="theme" value="${value}" data-a="settings-theme" ${theme === value ? 'checked' : ''}> ${label}</label>`).join('')}</div></section>
      <section class="panel" aria-labelledby="settings-you"><h2 id="settings-you">You</h2>
      <form class="settings-name" data-a="settings-name">
        <label for="preferred-name">What should Lightspace call you?</label>
        <div class="row-gap"><input id="preferred-name" type="text" value="${esc(draft ?? vm.displayName)}" maxlength="80" placeholder="${esc(vm.brightspaceName)}" aria-describedby="settings-name-help"><button class="btn" id="save-name" type="submit">Save name</button></div>
        <span id="settings-name-help" class="sub">${vm.brightspaceName ? 'Brightspace name: ' + esc(vm.brightspaceName) + '. ' : ''}Leave blank to use your Brightspace name.</span>
        ${saved ? '<span class="sub">Saved</span>' : ''}
      </form></section>
      <section class="panel" aria-labelledby="settings-courses"><h2 id="settings-courses">Courses &amp; semesters</h2>
        <p class="sub">Move courses between semesters, hide courses from Lightspace, or pin them to the sidebar.</p>
        ${rows ? CoursesView.renderList(vm) : '<p class="sub">No courses saved. Use Refresh to load your courses.</p>'}
        <a class="link" href="#/courses">See all ${rows} courses ${Kit.icon('go')}</a></section>
      <section class="panel" aria-labelledby="settings-sync"><h2 id="settings-sync">Sync</h2>
        <div role="radiogroup" aria-label="Check Brightspace for changes"><div class="settings-shortcut-label">Check Brightspace for changes</div>
        ${frequencies.map(([id, label, description]) => `<label class="sync-option"><input type="radio" name="syncFrequency" value="${id}" data-a="settings-frequency" ${Data.policy === id ? 'checked' : ''}><span>${label}<small class="sub">${description}</small></span></label>`).join('')}</div>
        <div class="row-gap"><button class="btn pri" data-a="settings-sync" aria-disabled="${!!syncing}">Sync everything now</button>
        <span class="sub">${syncing ? 'Syncing…' : error ? esc(error) : synced ? `Last full sync ${Kit.ago(synced.at)} · ${synced.count} ${synced.count === 1 ? 'course' : 'courses'}${synced.seconds ? ` · ${synced.seconds}s` : ''}` : ''}</span></div></section>
      <section class="panel" aria-labelledby="settings-data"><h2 id="settings-data">Data on this device</h2>
        <p class="sub">Lightspace saves course data in this browser so it opens quickly. File contents stay in Brightspace.</p>
        <div class="settings-actions"><span>Saved course data</span><button class="btn" data-a="settings-clear" aria-disabled="${!!syncing}">Clear and re-sync</button>
        <span>Your marks and preferences</span><button class="btn danger" data-a="settings-reset" aria-expanded="${showReset}" aria-disabled="${!!syncing}">Reset preferences</button></div>
        ${showReset ? '<div class="settings-confirm" role="group" aria-label="Confirm reset"><strong>Reset all Lightspace preferences?</strong><p class="sub">Your preferred name, course organisation, saved dates and read status will be cleared.</p><div class="row-gap"><button class="btn" data-a="settings-cancel">Cancel</button><button class="btn danger" data-a="settings-confirm">Reset now</button></div></div>' : ''}
        ${notice ? `<p class="sub">${esc(notice)}</p>` : ''}</section>
      <section class="panel" aria-labelledby="settings-keys"><h2 id="settings-keys">Keyboard shortcuts</h2>
        <label class="sync-option"><input type="checkbox" data-a="settings-shortcuts" ${shortcuts ? 'checked' : ''}> Single-key shortcuts (/, G then H, G then C)</label>
        <dl class="settings-keys">${keys.map(([key, what]) => `<dt><kbd>${esc(key)}</kbd></dt><dd>${esc(what)}</dd>`).join('')}</dl></section>
      <section class="panel" aria-labelledby="settings-about"><h2 id="settings-about">About</h2>
        <p class="sub">Lightspace ${esc(Kit.VERSION)}. Unofficial and read-only: it never submits, posts or changes anything in Brightspace. Not affiliated with Nanyang Polytechnic or D2L.</p>
        <div class="row-gap"><a class="btn" href="${REPO}/releases" target="_blank" rel="noopener noreferrer">What’s new ${Kit.outGlyph}<span class="sr-only"> (opens GitHub)</span></a>
        <a class="btn" href="${REPO}/issues" target="_blank" rel="noopener noreferrer">Report a problem ${Kit.outGlyph}<span class="sr-only"> (opens GitHub)</span></a></div></section>
    </div>`;
  }

  const focus = (main, action) => main.querySelector('[data-a=settings-' + action + ']')?.focus();
  function onInput(el) {
    if (el.id === 'preferred-name') { draft = el.value; saved = false; }
  }

  async function onSubmit(e, refresh, announce) {
    if (e.target.dataset.a !== 'settings-name') return;
    e.preventDefault();
    const field = e.target.querySelector('input');
    await Data.Prefs.set('displayName', field.value.trim());
    draft = null; saved = true;
    await refresh();
    announce('Name saved.');
  }

  async function onChange(el, refresh) {
    if (el.dataset.a === 'settings-theme') {
      setTheme(el.value === 'system' ? el.value : el.value === 'true');
      await Data.Prefs.set('darkMode', theme);
      return;
    }
    if (el.dataset.a !== 'settings-frequency') return;
    await Data.Prefs.set('syncFrequency', el.value);
    Data.setPolicy(el.value);
    await refresh();
  }

  async function onClick(el, main, handlers) {
    const action = el.dataset.a;
    if (el.getAttribute('aria-disabled') === 'true') return;
    if (action === 'settings-sync' || action === 'settings-clear') {
      if (!el.disabled) await handlers.sync(true, true, action === 'settings-clear');
      return;
    }
    if (action === 'settings-reset' || action === 'settings-cancel') {
      showReset = action === 'settings-reset';
      notice = '';
      await handlers.render();
      focus(main, showReset ? 'cancel' : 'reset');
    }
    if (action === 'settings-confirm') {
      el.disabled = true;
      try {
        await Data.resetPreferences();
        setTheme(false);
        Data.setPolicy('stale');
        handlers.reset();
        draft = null; saved = false; showReset = false;
        notice = 'Preferences reset.';
        await handlers.refreshView();
      } catch {
        notice = 'Could not reset preferences.';
        await handlers.render();
      }
      focus(main, 'reset');
      handlers.announce(notice);
    }
  }

  function onKey(e, main, repaint) {
    if (e.key !== 'Escape' || !showReset) return false;
    e.preventDefault();
    showReset = false;
    repaint().then(() => focus(main, 'reset'));
    return true;
  }

  return { title: 'Settings', REPO, applyHint, loadAppearance, render, onClick, onChange, onInput, onSubmit, onKey,
    leave: () => { showReset = false; saved = false; notice = ''; draft = null; } };
})();


// ---- src/ui.js ----
/* Lightspace UI shell: routing, sidebar and Home. The course view lives in course.js. Needs Core, Data, Kit, CourseView. */
const UI = (() => {
  const { esc } = Core;

  const CSS = `
  :root{--bg:#F6F5F1;--side:#FBFAF7;--card:#fff;--line:#E2E0D8;--line2:#EEECE6;--ctl:#8E8A80;--ink:#16181D;--mute:#5B616E;
    --acc:#0F766E;--acc-ink:#0B5F58;--acc-soft:#E7F1EF;--warn:#92400E;--warn-soft:#FDEFD9;--bad:#9F1239;--ok:#166534;--ok-soft:#DDF3E4}
  *{box-sizing:border-box} html,body{margin:0;background:var(--bg);color:var(--ink)}
  body{font:14px/1.45 Inter,"Segoe UI Variable Text","Segoe UI",ui-sans-serif,system-ui,Roboto,sans-serif}
  .due .w,.due-row,.badge,.pill,.date,.cal-grid,.grades-table,.meta,.foot,.search-info small{font-variant-numeric:tabular-nums}
  h1,h2,.card .m{text-wrap:balance} .note,.sub,.empty{text-wrap:pretty}
  .icon{flex:none;vertical-align:-.16em}
  a{color:inherit;text-decoration:none} a:hover{color:var(--acc-ink)} button{font:inherit;color:inherit}
  :focus-visible{outline:2px solid var(--acc);outline-offset:2px}
  :is(h1,h2)[tabindex="-1"]:focus{outline:none}
  .skip-link{position:fixed;top:8px;left:8px;z-index:20;transform:translateY(-150%)}
  .skip-link:focus{transform:none}
  .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
  @media(prefers-reduced-motion:reduce){*,::before,::after,::backdrop{animation-duration:.01ms!important;animation-iteration-count:1!important;transition:none!important}}
  .btn,.hov,.tr,.chip-b,.link,.tabs a,.menu button,.search-result{transition:background-color .12s,border-color .12s,color .12s}
  :root[data-lightspace-switching] *{transition:none!important}
  .btn:not([disabled],[aria-disabled=true]):active,.chip-b:active{transform:translateY(1px)}
  @keyframes appear{from{opacity:0;transform:translateY(-4px)}} @keyframes fade{from{opacity:0}} @keyframes spin{to{transform:rotate(360deg)}}
  .menu{animation:appear .12s ease-out} .search-dialog[open]{animation:appear .14s ease-out} .search-dialog[open]::backdrop{animation:fade .14s ease-out}
  [data-a=refresh][aria-disabled=true] .icon{animation:spin 1s linear infinite}
  .sync-toast{position:fixed;right:24px;bottom:24px;z-index:9;width:min(360px,calc(100vw - 48px));box-shadow:0 10px 30px rgba(22,24,29,.14);animation:fade .2s}
  .h{font-family:"Space Grotesk",Inter,"Segoe UI Variable Display","Segoe UI",ui-sans-serif,system-ui,sans-serif;letter-spacing:-.01em}
  .app{display:flex;min-height:100vh}
  .side{flex:0 0 272px;background:var(--side);border-right:1px solid var(--line);padding:20px 14px 0;display:flex;flex-direction:column;gap:14px;position:sticky;top:0;height:100vh;overflow:auto;scroll-padding-bottom:130px}
  .side>*{flex:none}
  .brand{display:flex;align-items:center;height:28px;padding:0 6px;color:var(--ink)} .brand-word{display:block;height:28px;width:auto}
  .lbl{font-size:12px;color:var(--mute);letter-spacing:.04em;text-transform:uppercase;font-weight:600;margin:0}
  .lbl.warn{color:var(--warn)} .lbl.bad{color:var(--bad)}
  .sem{position:relative}
  .sem>button{width:100%;min-height:52px;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 12px;border:1px solid var(--ctl);border-radius:10px;background:#fff;cursor:pointer;text-align:left}
  .menu{position:absolute;z-index:10;top:58px;left:0;right:0;background:#fff;border:1px solid var(--ctl);border-radius:10px;box-shadow:0 10px 30px rgba(22,24,29,.14);padding:6px}
  .menu button{width:100%;min-height:44px;display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border:0;border-radius:8px;background:none;cursor:pointer;text-align:left}
  .sem .menu button{padding:6px 8px;gap:8px;font-size:13px;white-space:nowrap}
  .sem ul{list-style:none;margin:0}
  .menu .icon-check{color:var(--acc-ink)}
  .menu button[aria-current=true],.menu button[aria-checked=true]{background:var(--acc-soft);font-weight:600}
  .hov:hover,.menu button:hover{background:#ECEBE5}
  .navl{display:flex;flex-direction:column;gap:2px}
  .side-search{width:100%;min-height:40px;padding:0 10px;gap:8px;border-color:var(--line);color:var(--mute)}
  .side-search span{flex:1;text-align:left} .side-search:hover{color:var(--ink)}
  .side-search kbd{border-color:var(--ctl);background:none;padding:0 5px}
  .navl.primary .crs{min-height:40px}
  kbd{font:inherit;font-size:12px;color:var(--mute);background:var(--bg);border:1px solid var(--line);border-radius:5px;padding:2px 6px}
  .search-dialog{width:min(720px,90vw);margin:80px auto 0;border:1px solid var(--line);border-radius:14px;padding:0;
    color:var(--ink);background:var(--card);box-shadow:0 24px 60px #16181d47;max-height:calc(100vh - 100px)}
  .search-dialog::backdrop{background:rgba(22,24,29,.38)}
  .search-top,.search-scopes,.search-dialog footer{display:flex;align-items:center;gap:12px;padding:8px 18px;border-bottom:1px solid var(--line2)}
  .search-dialog input{flex:1;min-width:0;min-height:44px;font:inherit;font-size:17px;font-weight:500;border:0;border-radius:6px;padding:4px 8px;background:none;color:inherit}
  .search-dialog input:focus-visible{outline:none} .search-top:focus-within:not(:has(button:focus-visible)){box-shadow:inset 0 -2px 0 var(--acc)}
  #search-results:empty{display:none} .search-hint{margin:0;padding:22px 24px 24px;color:var(--mute)} .search-hint b{color:var(--ink);font-weight:600}
  ::placeholder{color:var(--mute);opacity:1}
  .search-more{margin:4px 10px 8px}
  .search-dialog input::-webkit-search-cancel-button{display:none}
  .search-top svg{color:var(--mute);flex:none}.search-top button{padding:0 5px}
  .search-scopes{justify-content:space-between;flex-wrap:wrap;color:var(--mute);font-size:12px}
  .search-scopes [role=group]{display:flex;flex-wrap:wrap;gap:6px}
  .search-scopes button{border-radius:999px;font-size:12px}
  .search-scopes button[aria-pressed=true]{background:var(--ink);color:#fff;border-color:var(--ink)}
  #search-results{max-height:min(51vh,560px);overflow:auto;padding:0 8px}
  .search-group{padding:10px 10px 4px}
  .search-result{display:flex;align-items:center;gap:12px;min-height:52px;padding:6px 10px;border-radius:9px}
  .search-result:hover,a.file:hover,a.due:hover{color:inherit} .search-result:hover{background:var(--side)}.search-result[aria-selected=true]{background:var(--acc-soft)}
  .search-info{flex:1;min-width:0}.search-info strong,.search-info small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .search-info small,.search-enter{color:var(--mute);font-size:12px}.search-info .dot{width:8px;height:8px;margin-right:6px}
  .search-enter{display:none}.search-result[aria-selected=true] .search-enter{display:inline}
  .search-badge{width:44px;flex:none;padding:3px 0;border-radius:5px;text-align:center;font-size:12px;font-weight:600;background:var(--line2);color:var(--mute)}
  #search-results{padding-bottom:10px}
  .search-badge--news{background:var(--acc-soft);color:var(--acc-ink)}.search-badge--deadline,mark{background:var(--warn-soft);color:inherit}
  mark{border-radius:2px}
  .search-load:not(:empty){padding:8px 18px;display:flex;flex-wrap:wrap;gap:8px}
  .search-load .empty{width:100%;margin:0;padding:5px 0}
  .search-dialog footer{flex-wrap:wrap;gap:16px;background:var(--side);border:0;border-top:1px solid var(--line2);color:var(--mute);font-size:12px}
  .search-dialog footer span:last-child{margin-left:auto}
  .course-inner{width:100%;max-width:1160px;margin:0 auto;padding:28px 36px;overflow:auto}
  .grades-wrap{display:grid;grid-auto-rows:max-content;gap:16px}
  .grades-summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  .grades-summary .panel{padding:16px 18px}
  .grades-summary .sub,.grades-table small{font-size:12px;color:var(--mute);display:block}
  .grades-count{font-size:28px;display:block;margin-top:4px} .grades-count .sub{display:inline;font-size:15px;font-weight:500}
  .grades-final{font-size:20px;display:block;margin-top:8px}
  .grades-summary p,.grades-empty p{margin:8px 0 0}
  .grades-table{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:auto}
  .grades-table table{border-collapse:collapse;width:100%;text-align:left}
  .grades-table th{background:var(--side);color:var(--mute);font-size:12px}
  .grades-table th,.grades-table td{padding:12px} .grades-table :is(th,td):first-child{padding-left:20px}
  .grades-table :is(th,td):last-child{padding-right:20px} .grades-table :is(th,td):nth-child(4){text-align:right}
  .grades-table tr:not(.grade-feedback){border-bottom:1px solid var(--line2)}
  .grades-table tr.grade-feedback{border-bottom:1px solid var(--line2)} .grades-table tr:has(+.grade-feedback:not([hidden])){border-bottom:0} .grades-table tbody tr:last-child{border-bottom:0}
  .grade-feedback h3{margin-bottom:6px} .grade-feedback td{padding-top:0} .grade-feedback td>div{padding:12px 16px;background:var(--bg);border-radius:10px}
  .grades-empty{border-style:dashed;border-color:var(--ctl)}
  .calendar-wrap{gap:16px}
  .assessment-strip .due:first-of-type{background:var(--warn-soft);border-radius:8px}
  .assessment-strip .due{grid-template-columns:minmax(135px,auto) minmax(0,1fr) auto}
  .assessment-strip .note a,.assessment-strip .empty a{color:var(--acc-ink);text-decoration:underline}
  .feedback-item{border-top:1px solid var(--line2);padding:10px 0}
  .feedback-item .feedback-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
  .feedback-item .sub .dot{margin-right:6px;width:8px;height:8px}
  .feedback-item .link{min-height:40px}
  .feedback-detail{background:var(--bg);border-radius:8px;padding:12px;margin-top:8px;overflow-wrap:anywhere}
  .feedback-detail img{max-width:100%} :is(.feedback-detail,.grade-feedback) :is(p,ul,ol):first-child{margin-top:0} :is(.feedback-detail,.grade-feedback) :is(p,ul,ol):last-child{margin-bottom:0}
  .visit-summary{display:flex;gap:10px 16px;align-items:center;flex-wrap:wrap}
  .visit-summary>div{flex:1;display:flex;align-items:center;gap:6px 10px;flex-wrap:wrap}
  .visit-summary a,.visit-summary summary{color:var(--acc-ink);text-decoration:underline}
  .visit-summary details>div{display:grid;gap:6px;margin-top:6px}
  .visit-summary .visit-link{min-height:40px;display:inline-flex;align-items:center}
  .visit-summary summary{cursor:pointer;min-height:40px;align-content:center}
  .calendar-wrap .page-head h1{margin-right:8px;min-width:210px}
  .calendar-wrap [data-a=cal-month]{min-width:44px;justify-content:center}
  .cal-switch{display:flex;padding:3px;background:var(--line2);border-radius:10px}
  .cal-switch .btn{border:0;background:none}
  .cal-switch button[aria-pressed=true]{background:var(--card);box-shadow:inset 0 0 0 1px var(--ctl)}
  .cal-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(250px,320px);gap:16px;align-items:start}
  .cal-grid{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
  .cal-grid{--week-width:52px;--day-heading:26px;--day-padding:6px;--range-track:28px}
  .cal-row{display:grid;grid-template-columns:var(--week-width) repeat(7,minmax(0,1fr))}
  .cal-week-row{position:relative}
  .cal-row+.cal-row{border-top:1px solid var(--line2)}
  .cal-week,.cal-weekdays{background:var(--side);color:var(--mute);font-size:12px;font-weight:600}
  .cal-weekdays span,.cal-week{padding:9px 8px} .cal-week{text-align:center}
  .cal-day{min-height:112px;min-width:0;background:var(--card);border:0;border-left:1px solid var(--line2);padding:6px;cursor:pointer;
    display:flex;flex-direction:column;gap:4px;text-align:left}
  .cal-day.outside,.cal-day:hover{background:var(--side)}
  .cal-day[aria-pressed=true]{background:var(--acc-soft);box-shadow:inset 0 0 0 2px var(--acc)}
  .cal-day:focus-visible{outline:3px solid var(--ink);outline-offset:-5px}
  .cal-day-head{display:flex;align-items:center;justify-content:space-between;gap:4px;width:100%;font-size:13px;font-weight:600}
  .cal-week-row .cal-day-head{min-height:var(--day-heading);margin-bottom:calc(var(--range-lanes) * var(--range-track))}
  .cal-day-head small,.cal-chip>span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .cal-text{display:grid;min-width:0} .cal-text b,.cal-text small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600} .cal-text small{font-size:11px;font-weight:400;color:var(--mute)}
  .cal-day .cal-chip{position:relative;margin-inline:-3px;max-width:none;padding:3px 3px 3px 8px;line-height:1.2;overflow:hidden} .cal-day .cal-chip::before{content:"";position:absolute;inset:0 auto 0 0;width:3px;background:var(--course-color)}
  .cal-day .cal-text b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal;overflow-wrap:break-word;hyphens:auto} .cal-more{padding:0 6px;font-size:11px;color:var(--mute)}
  .cal-day-head>span{white-space:nowrap;flex:none}
  .cal-chip.window,.cal-chip.announcement{font-size:11px}
  .cal-suggestion .btn.done:disabled{opacity:1}
  .cal-day-head small{font-weight:500;color:var(--mute)}
  .cal-day-head>span{min-height:26px;min-width:26px;display:grid;place-content:center;border-radius:99px}
  .cal-today{color:white;background:var(--acc)}
  .cal-chip{display:flex;align-items:center;gap:5px;max-width:100%;padding:3px 6px;font-size:12px;line-height:1.25;
    border:1px solid var(--ctl);border-radius:6px;background:var(--card)}
  .cal-chip .dot{width:7px;height:7px;border-radius:2px}
  .cal-chip.deadline{background:var(--warn-soft);background:color-mix(in srgb,var(--course-color,var(--warn)) 13%,white);border-color:transparent}
  .cal-chip.announcement{border-style:dashed}
  .cal-ranges{position:absolute;pointer-events:none;inset:calc(var(--day-padding) + var(--day-heading) + 4px) 0 auto var(--week-width);
    display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-auto-rows:var(--range-track)}
  .cal-range{margin:0 6px 4px;min-width:0;color:var(--ink);font-weight:600}
  .cal-range.window{background:var(--side)}
  .cal-range.continues-left{margin-left:1px;border-top-left-radius:0;border-bottom-left-radius:0}
  .cal-range.continues-right{margin-right:1px;border-top-right-radius:0;border-bottom-right-radius:0}
  .cal-aside{display:grid;gap:14px}
  .cal-aside .panel{padding:16px 18px} .cal-aside .note{margin:4px 0 0;padding:0;border:0}
  .cal-event,.cal-suggestion{display:flex;gap:10px;align-items:flex-start;margin-top:10px;padding-top:10px;border-top:1px solid var(--line2)}
  .cal-event .dot{margin-top:5px} .cal-event strong a{margin-block:-10px} .cal-suggestion .dot{margin-top:15px}
  .cal-aside small,.cal-agenda small{display:block;color:var(--mute);font-size:12px}
  .cal-suggestion>div{flex:1;min-width:0} .cal-suggestion a{color:inherit} .cal-suggestion a:hover{color:var(--acc-ink);text-decoration:underline}
  .cal-suggestion small b{font-weight:600;color:var(--ink)}
  .cal-suggestion .btn{font-size:12px;padding:0 12px}
  .cal-filter{display:flex;align-items:center;gap:10px;min-height:40px;cursor:pointer}
  .cal-filter span{flex:1}.cal-filter input{width:17px;height:17px;margin:0}
  .cal-key{display:grid;gap:6px;margin-top:8px;padding-top:10px;border-top:1px solid var(--line2);font-size:12px;color:var(--mute)}
  .cal-key span{display:flex;align-items:center;gap:8px}.cal-key i{width:22px;height:14px;padding:0;flex:none}
  .cal-agenda-row{display:grid;grid-template-columns:115px 1fr;gap:16px;padding:12px 0;border-bottom:1px solid var(--line2)}
  .cal-agenda .cal-event{border:0;padding:0;margin:0 0 8px}
  .manage-wrap{gap:20px}
  .manage-search{min-height:44px;width:min(280px,100%);border:1px solid var(--ctl);border-radius:9px;padding:8px 12px;font:inherit;background:var(--card)}
  .manage-group+.manage-group{margin-top:16px}
  .manage-group summary{display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer;list-style:none}
  .manage-group summary::-webkit-details-marker{display:none}
  .manage-group summary>.icon{color:var(--mute);transition:transform .15s} .manage-group[open]>summary>.icon,.tr[aria-expanded=true] .icon{transform:rotate(90deg)}
  .manage-group summary strong{font-size:18px;font-weight:600}
  .manage-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:10px}
  .manage-card{position:relative;gap:7px;padding:14px 16px}.manage-card:focus-within{border-color:var(--ctl)}
  .manage-card.is-hidden{background:var(--side);color:var(--mute)}
  .manage-link{font-size:15px;font-weight:600;line-height:1.3}
  .manage-link::after{content:"";position:absolute;inset:0;border-radius:12px}
  .manage-link:focus-visible::after{outline:2px solid var(--acc)}
  .manage-code{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--mute)}
  .manage-code .dot{width:8px;height:8px;border-radius:2px}
  .manage-bottom{margin-top:auto;min-height:40px;border-top:1px solid var(--line2);display:flex;align-items:center;justify-content:space-between;gap:8px}
  .manage-bottom>small{font-size:12px;color:var(--mute)}.manage-bottom>small.warn{color:var(--warn)}
  .manage-options{position:relative;z-index:1}
  .manage-options .btn{min-height:40px}
  .manage-options .btn.ellipsis{width:40px;padding:0;justify-content:center;color:var(--mute)}
  .manage-options:has([aria-expanded=true]){z-index:3}
  .manage-menu{left:auto;top:100%;right:0;width:240px}
  .manage-menu hr{margin:4px 6px;border:0;border-top:1px solid var(--line2)}
  .manage-menu.up{top:auto;bottom:100%}
  .manage-menu button{min-height:40px}.manage-menu .lbl{padding:7px 10px 3px;font-size:11px}
  .manage-menu button[aria-current=true]{background:var(--acc-soft);font-weight:600}
  .manage-list .manage-code{font-size:14px} .settings-course:not(.is-hidden) .manage-code{color:var(--ink)}
  .page.settings-wrap{gap:18px;max-width:892px}
  .settings-wrap .panel{display:grid;gap:12px;padding:18px 22px}
  .settings-wrap h2{font-size:16px}
  .settings-wrap p{margin:0}
  .settings-name{display:grid;gap:6px;max-width:450px}
  .settings-name .row-gap{flex-wrap:nowrap}.settings-name input{min-width:0;flex:1}
  .settings-wrap input[type=text],.settings-wrap select{min-height:42px;padding:0 12px;border:1px solid var(--ctl);border-radius:9px;font:inherit;background:var(--card);color:var(--ink)}
  .settings-course{display:grid;grid-template-columns:minmax(145px,1fr) minmax(145px,220px) 74px 40px;gap:10px;align-items:center;
    min-height:52px;border-top:1px solid var(--line2)}
  .settings-course.is-hidden{color:var(--mute)}.settings-course>.manage-options{justify-self:end}
  .settings-course label,.sync-option{display:flex;align-items:center;gap:8px;min-height:40px;cursor:pointer}
  .settings-course input,.sync-option input{width:17px;height:17px;accent-color:var(--acc);margin:0}
  .sync-option{padding:0 8px;margin-inline:-8px;border-radius:8px} .page .settings-course>.manage-code{gap:8px}
  .sync-option:hover{background:var(--side)}.sync-option small{display:block}
  .settings-actions{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center}
  .theme-options{display:flex;flex-wrap:wrap;gap:4px 28px}
  .settings-wrap .danger{border-color:var(--bad);color:var(--bad)}
  .settings-confirm{padding:12px;border:1px solid var(--line);border-radius:9px;background:var(--side);display:grid;gap:8px}
  .settings-keys{display:grid;grid-template-columns:160px 1fr;gap:8px 16px;margin:0;font-size:13px;align-items:center}
  .settings-keys dd{margin:0}
  .settings-shortcut-label{margin-bottom:4px;font-weight:500}
  @media(max-width:940px){.settings-course{grid-template-columns:minmax(130px,1fr) minmax(130px,1fr) 56px 40px}}
  
  .cal-day{container-type:inline-size} @container (max-width:80px){.cal-verb{display:none}}
  @media(max-width:1120px){.manage-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
  @media(max-width:1280px){.cal-layout{grid-template-columns:minmax(0,1fr)}.cal-aside{grid-template-columns:repeat(2,minmax(0,1fr))}.cal-aside>[aria-label='Found in announcements']{grid-column:1/-1;order:1}}
  .crs{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 10px;border-radius:8px}
  .crs.on{background:var(--acc-soft)} .crs.on b{font-weight:600}
  .dot{width:10px;height:10px;border-radius:3px;flex:none;display:inline-block}
  .crs .t{flex:1;min-width:0;display:flex;flex-direction:column} .crs .t b{font-weight:500;line-height:1.3} .crs .t b,.tr .tt b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:normal}
  .navl:not(.primary) .crs{padding-block:4px}
  .crs .t small{font-size:12px;color:var(--mute)}
  .badge{font-size:12px;font-weight:600;color:var(--acc-ink);background:#DCEDEA;border-radius:999px;padding:1px 8px}
  .foot{margin-top:auto;position:sticky;bottom:0;background:var(--side);border-top:1px solid var(--line);padding:12px 0 12px 10px;display:flex;flex-direction:column;gap:8px;font-size:12px;color:var(--mute)}
  @media(max-height:800px){.navl:not(.primary) .crs small{display:none}.navl .crs{min-height:40px}.foot{padding-block:6px;gap:0}}
  .foot .row{display:flex;align-items:center;justify-content:space-between;gap:8px}
  .btn{min-height:40px;padding:0 14px;border:1px solid var(--ctl);border-radius:9px;background:#fff;cursor:pointer;font-weight:500;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
  .btn:hover{color:inherit;background:#FBFAF7} .btn[disabled],.btn[aria-disabled=true]:not(.done){opacity:.5;cursor:default}
  .btn.sm{min-height:40px;padding:0 10px;font-size:12px}
  .btn.pri{background:var(--acc);border-color:var(--acc);color:#fff;font-weight:600} .btn.pri:hover{background:var(--acc-ink)}
  .btn.ghost{border-color:transparent;background:none;color:var(--acc-ink)}
  .btn.done{background:var(--ok-soft);border-color:var(--ok-soft);color:var(--ok)}
  .link{color:var(--acc-ink);font-weight:500;border:0;background:none;cursor:pointer;min-height:40px;padding:0;display:inline-flex;align-items:center;gap:4px}
  .row-gap{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
  main{flex:1;min-width:0}
  .page{max-width:1160px;margin:0 auto;padding:28px 36px;display:flex;flex-direction:column;gap:26px}
  .page.wide{max-width:none;margin:0}
  .page-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px}
  .page-head .outlook-link{min-height:44px;background:var(--card)}
  .page-head h1{margin:4px 0 0;font-size:28px;font-weight:600}
  .sub{font-size:13px;color:var(--mute)} small.sub{font-size:12px}
  h2{margin:0;font-size:15px;font-weight:600}
  .cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:8px;transition:border-color .12s}
  a.card:hover{border-color:var(--ctl);color:inherit}
  .card .c{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--mute)}.card .c .course-label{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.course-code{flex:none;margin-left:-4px}
  .card .m{font-weight:600;font-size:15px;line-height:1.3}
  .card .d{font-size:13px;color:var(--mute)}
  .card .cta{margin-top:auto;font-size:13px;color:var(--acc-ink);font-weight:500}
  .grid{display:grid;grid-template:auto auto 1fr/minmax(0,7fr) minmax(0,5fr);gap:24px;align-items:start}
  .grid>.panel{grid-column:1} .grid>.news-panel{grid-column:2;grid-row:1/span 3}
  @media (max-width:1100px){.grid{grid-template:none/minmax(0,1fr)} .grid>.news-panel{grid-column:1;grid-row:auto}}
  .panel{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 20px} .panel:has(>.ph){padding-top:10px}
  .start{display:grid;gap:10px;justify-items:start}
  .cap::first-letter{text-transform:uppercase}
  .ph{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:40px}
  .grp{margin-top:12px} .grp .lbl{padding-bottom:4px}
  .due{display:grid;grid-template-columns:92px minmax(0,1fr) auto;gap:12px;align-items:center;min-height:56px;padding:6px 8px;margin:0 -8px;border-radius:8px}
  .due .w{font-size:12px;font-weight:600;line-height:1.25}
  .due .tt,.due-row .tt{display:block;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .due .mt{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--mute)}
  .chip{font-size:12px;font-weight:600;border-radius:999px;padding:2px 9px;white-space:nowrap} .chip.ok{color:var(--ok);background:var(--ok-soft)} .chip.warn{color:var(--warn);background:var(--warn-soft)}
  .ann{display:flex;gap:10px;padding:10px 8px;margin:2px -8px 0;border-radius:8px;border:0;background:none;width:calc(100% + 16px);text-align:left;cursor:pointer}
  .tree-pane .ann{margin:2px 0 0;width:100%}
  .ann,.tr{position:relative} .ann.sel::before,.tr.sel::before{content:"";position:absolute;left:0;top:7px;bottom:7px;width:3px;border-radius:3px;background:var(--acc)} .ann.sel{background:var(--acc-soft)}
  .u.seen{border:1.5px solid var(--ctl)} .u.unread{background:var(--acc)}
  .ann .u{flex:none;margin-top:6px;width:8px;height:8px;border-radius:50%}
  .ann .pv{display:block;font-size:13px;color:var(--mute);line-height:1.4;margin-top:2px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .ann .meta{display:block;font-size:12px;color:var(--mute);margin-top:4px}
  .ann-body{margin:4px 0 10px 18px;padding:12px 14px;background:var(--bg);border-radius:10px;font-size:14px;line-height:1.55;overflow-wrap:anywhere}
  .ann-html>:first-child{margin-top:0} .ann-html>:last-child{margin-bottom:0}
  .file{display:flex;align-items:center;gap:10px;min-height:44px;padding:4px 8px;margin:0 -8px;border-radius:8px;border:0;background:none;width:calc(100% + 16px);text-align:left;cursor:pointer}
  .ext{display:inline-block;flex:none;width:44px;font-size:12px;font-weight:600;text-align:center;border-radius:5px;padding:3px 0;color:var(--mute);background:#EEECE6}
  .ext--red{color:#9F1239;background:#FCE7EC} .ext--green{color:#166534;background:#DDF3E4} .ext--blue{color:#1E40AF;background:#E3EAFB}
  .ext--orange{color:#9A3412;background:#FDE8DC} .ext--indigo{color:#3730A3;background:#E6E7FB}
  .file .n{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500} .file small{font-size:12px;color:var(--mute)}
  .empty{font-size:13px;color:var(--mute);margin:10px 0 4px}
  .note{font-size:12px;color:var(--mute);margin:10px 0 0} .note.warn{color:var(--warn)}
  .bar{height:6px;background:var(--line2);border-radius:3px;overflow:hidden;flex:1} .bar i{display:block;height:100%;background:var(--acc);transition:width .2s}
  .banner{display:flex;align-items:center;gap:12px;padding:12px 16px;border-radius:10px;margin:0;background:var(--warn-soft);color:#7C2D12;font-size:13px}
  .foot-alert{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:40px;padding:4px 10px;margin:0 -10px;border-radius:8px;background:var(--warn-soft);color:var(--warn);font-weight:500}
  .foot-alert a{display:inline-flex;align-items:center;min-height:40px;text-decoration:underline;color:inherit}
  .skel{background:linear-gradient(90deg,#EEECE6,#F6F5F1,#EEECE6);background-size:200% 100%;animation:sk 1.6s linear infinite;border-radius:8px;height:120px}
  .skel-row{display:grid;align-content:center}
  @keyframes sk{to{background-position:-200% 0}}
  /* course view */
  main.course{height:100vh;display:flex;flex-direction:column;min-width:0}
  .ch{padding:16px 28px 0;background:var(--side);border-bottom:1px solid var(--line)}
  .ch-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px}
  .ch-top>:first-child{flex:1;min-width:min(320px,100%)}
  .ch-title{margin:2px 0 0;display:flex;align-items:center;gap:10px;font-size:24px;font-weight:600}
  .tabs{display:flex;flex-wrap:wrap;gap:4px;margin-top:10px}
  .tabs a{min-height:44px;display:flex;align-items:center;gap:6px;padding:0 14px;color:var(--mute);font-weight:500;box-shadow:inset 0 -2px 0 transparent}
  .tabs a.on{color:var(--ink);font-weight:600;box-shadow:inset 0 -2px 0 var(--acc)}
  .pill{font-size:12px;font-weight:600;color:var(--mute);background:#EEECE6;border-radius:999px;padding:1px 8px;white-space:nowrap;flex:none}
  .pill.warn{color:var(--warn);background:var(--warn-soft)} .pill.ok{color:var(--acc-ink);background:#DCEDEA}
  .cv{flex:1;min-height:0;display:flex}
  .tree-pane{flex:0 0 380px;max-width:42%;background:#fff;border-right:1px solid var(--line);padding:12px;display:flex;flex-direction:column;gap:10px;overflow:auto}
  .search{display:flex;align-items:center;gap:8px;min-height:42px;padding:0 12px;border:1px solid var(--ctl);border-radius:9px;color:var(--mute)}
  .search:focus-within{box-shadow:0 0 0 2px var(--acc)} .search input{border:0;outline:0;flex:1;font:inherit;background:none;color:var(--ink)}
  .chips{display:flex;flex-wrap:wrap;gap:6px}
  .chip-b{min-height:40px;padding:0 12px;border-radius:999px;border:1px solid var(--ctl);background:#fff;font-size:12px;font-weight:500;cursor:pointer}
  .chip-b.on{background:var(--ink);border-color:var(--ink);color:#fff}
  @media(max-width:1120px){.chips{gap:4px}.chip-b{padding:0 9px}}
  .tree{display:flex;flex-direction:column;gap:1px}
  .tr{display:flex;align-items:center;gap:8px;min-height:40px;padding:4px 8px;border:0;border-radius:7px;background:none;cursor:pointer;text-align:left;width:100%}
  .tr:hover{background:#F1F0EB;color:inherit} .tr.sel{background:var(--acc-soft)}
  .tr .chev{flex:none;display:flex;width:14px;color:var(--mute)}
  .tr .tt{flex:1;min-width:0;display:flex;flex-direction:column;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tr .tt>span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:normal;line-height:1.35} .tr .tt b{font-weight:600;line-height:1.3} .tr .tt small{font-size:12px;color:var(--mute)}
  .preview-pane{flex:1;min-width:0;display:flex;flex-direction:column;gap:12px;padding:18px 24px;overflow:auto}
  .pv-head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;align-items:flex-start}
  .pv-head .btn.ghost{padding:0 6px;margin:0 -6px}
  .pv-title{margin:2px 0;font-size:20px;font-weight:600}
  .pv-frame{flex:1;min-height:480px;width:100%;border:1px solid var(--line);border-radius:10px;background:#fff}
  .pv-box{flex:1;min-height:320px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:20px;text-align:center}
  .pv-box.text{align-items:stretch;justify-content:flex-start;text-align:left;overflow:auto} .pv-box pre{margin:0;font:12.5px/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap}
  .csv{border-collapse:collapse;font-size:13px} .csv td,.csv th{border:1px solid var(--line2);padding:4px 8px;text-align:left;white-space:nowrap} .csv th{background:var(--side)}
  .dlbar{display:flex;align-items:center;gap:12px}
  [hidden]{display:none!important}
  .tree-pane[aria-label="Announcement list"]{padding-inline:12px}
  .breadcrumb ol{display:flex;align-items:center;gap:6px;list-style:none;margin:0;padding:0}.breadcrumb li+li::before{content:'›';margin-right:6px}
  .course-download{position:relative}.course-download summary{cursor:pointer}.course-download .menu{top:44px;left:auto;min-width:175px}
  .pv-missing{margin:auto;max-width:420px;text-align:center}.pv-missing .row-gap{justify-content:center}
  .mod-list{display:flex;flex-direction:column;gap:2px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:8px 16px}
  .reader .ann-html{max-width:720px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:20px 26px;font-size:15px;line-height:1.6;overflow-wrap:anywhere;overflow-x:auto}
  .ann-html a{color:var(--acc-ink);text-decoration:underline} .ann-html img{max-width:100%;height:auto} .ann-html table{border-collapse:collapse} .ann-html :is(td,th){overflow-wrap:normal} .ann-html td,.ann-html th{border:1px solid var(--line2);padding:4px 8px}
  .attachment-panel{max-width:720px;margin-top:16px}
  .attachment-panel h3{margin:0;font-size:15px}
  .attachment-entry{border-top:1px solid var(--line2)}
  .attachment-row{display:flex;align-items:center;gap:8px;padding:4px 0}
  .attachment-row .file{flex:1;min-width:0;width:auto;margin:0;color:inherit;text-align:left}
  .attachment-row .file[aria-pressed=true]{background:var(--acc-soft)}
  .attachment-row .n{overflow-wrap:anywhere;white-space:normal}
  .attachment-error{margin:0 8px 6px} .attachment-error .link{min-height:24px}
  .attachment-error a{color:var(--acc-ink);text-decoration:underline}
  .attachment-preview{margin-top:12px;border-top:1px solid var(--line2);padding-top:12px;overflow-wrap:anywhere}
  .attachment-preview img,.attachment-preview video{display:block;max-width:100%;max-height:65vh;margin-top:8px}
  .attachment-preview iframe.pv-frame{height:65vh;min-height:280px;margin-top:8px}
  .attachment-preview pre{white-space:pre-wrap}
  .attachment-preview a{color:var(--acc-ink);text-decoration:underline}
  .due-wrap{display:flex;flex-direction:column;gap:14px}
  .due-group+.due-group{border-top:1px solid var(--line);padding-top:12px;margin-top:12px}
  .due-actions{display:grid;grid-template-columns:112px auto;align-items:center;justify-items:start;gap:8px}
  .due-row [data-a=c-feedback]{margin-top:6px} .due-row:has([data-a=c-feedback])>:is(.date,.due-actions){align-self:start}
  .due-row>.feedback-detail{grid-column:2/-1}
  .due-row{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:14px;align-items:center;min-height:60px;padding:8px 0;border-top:1px solid var(--line2)}
  .due-row:first-of-type{border-top:0}
  .date{text-align:center;line-height:1.1} .date span{display:block;font-size:12px;font-weight:600;color:var(--mute);text-transform:uppercase} .date b{font-size:22px;font-weight:600}
  details.panel summary{cursor:pointer;min-height:40px;display:flex;align-items:center}
  .page a:not(.card,.due,.file,.search-result),.cal-event a,.cal-suggestion a,.course-inner .panel>a,.settings-course>a,.attachment-preview a{display:inline-flex;align-items:center;gap:4px;min-height:40px}
  .settings-course select{appearance:none;padding-right:28px;background:var(--card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='m2 4 4 4 4-4' fill='none' stroke='%235B616E'/%3E%3C/svg%3E") no-repeat right 8px center}
  /* narrow windows and browser zoom */
  @media(max-width:900px){.side{flex-basis:208px;padding-inline:10px}.page,.course-inner{padding:20px 18px}.ch{padding-inline:18px}.cards{grid-template-columns:repeat(2,minmax(0,1fr))}
    .cv{position:relative;flex-direction:column;overflow:auto}.cv>*{position:relative}.settings-name .row-gap{flex-wrap:wrap}.cv .tree-pane{flex:none;max-width:none;max-height:50vh;border-right:0;border-bottom:1px solid var(--line)}.cv .preview-pane{flex:none;overflow:visible}
    .due .tt,.due-row .tt,.tr .tt>span,.file .n{white-space:normal}.cal-aside{grid-template-columns:minmax(0,1fr)!important}.side-search kbd{display:none}}
  @media(max-width:800px){.cal-day .cal-text,.cal-more{display:none}.cal-day .cal-chip{height:10px}}
  :root[data-lightspace-dark]{
    color-scheme:dark;
    --bg:#111418;--side:#171B20;--card:#1E242B;--line:#38424E;--line2:#2A333D;--ctl:#758394;
    --ink:#F2F4F6;--mute:#B1BCC8;--acc:#75D7C5;--acc-ink:#9BE8DA;--acc-soft:#203D3B;
    --warn:#FFD196;--warn-soft:#49331E;--bad:#FF9EB5;--ok:#9AE6B4;--ok-soft:#233C30;
  }
  :where(:root[data-lightspace-dark]) :is(.sem>button,.menu,.btn,.tree-pane,.chip-b,.pv-frame,.pv-box,.mod-list,.reader .ann-html){
    background-color:var(--card);
  }
  :where(:root[data-lightspace-dark]) .btn.ghost{background-color:transparent}
  :where(:root[data-lightspace-dark]) :is(.hov:hover:not(.on,.sel),.menu button:hover:not([aria-current=true],[aria-checked=true]),
    .btn:hover:not(.pri,.done),.tr:hover:not(.sel)){background-color:var(--line2)}
  :where(:root[data-lightspace-dark]) :is(.btn.pri,.cal-today){color:var(--bg);background:var(--acc)}
  :where(:root[data-lightspace-dark]) .btn.pri:hover{background:var(--acc-ink)}
  :where(:root[data-lightspace-dark]) :is(.chip-b.on,.search-scopes button[aria-pressed=true]){color:var(--bg);background:var(--ink)}
  :where(:root[data-lightspace-dark]) .pill{background:var(--line2)}
  :where(:root[data-lightspace-dark]) :is(.badge,.pill.ok){background:var(--acc-soft)}
  :where(:root[data-lightspace-dark]) .banner{color:var(--warn)}
  :where(:root[data-lightspace-dark]) .skel{background-image:linear-gradient(90deg,var(--line2),var(--card),var(--line2))}
  :where(:root[data-lightspace-dark]) .cal-chip.deadline{background:color-mix(in srgb,var(--course-color,var(--warn)) 20%,var(--card))}
  :where(:root[data-lightspace-dark]) .settings-course select{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='m2 4 4 4 4-4' fill='none' stroke='%23B1BCC8'/%3E%3C/svg%3E")}
  :root[data-lightspace-dark] .dot{filter:brightness(1.35) saturate(.8)}
  :root[data-lightspace-dark] .cal-day .cal-chip::before{filter:brightness(1.35) saturate(.8)}
  :root[data-lightspace-dark] .cal-switch .btn{background:none} :root[data-lightspace-dark] .cal-switch .btn[aria-pressed=true]{background:var(--acc-soft);color:var(--acc-ink)}
  :root[data-lightspace-dark] .btn.done{background:var(--ok-soft)}
  :root[data-lightspace-dark] .ext{background:var(--line2)}
  :root[data-lightspace-dark] .ext--red{color:#FFA9BD;background:#472330} :root[data-lightspace-dark] .ext--green{color:#9AE6B4;background:#233C30}
  :root[data-lightspace-dark] .ext--blue{color:#B0C6FF;background:#253356} :root[data-lightspace-dark] .ext--orange{color:#FFC09E;background:#4A2C1C}
  :root[data-lightspace-dark] .ext--indigo{color:#C7C8FF;background:#302F5C}
  `;

  const S = { semKey: null, semOpen: false, shortcuts: true, open: new Set(), syncing: null, error: null, signedOut: false, vm: null, route: { view: 'home' } };
  let side, main, live, headingRoute, timer = null, viewRevision = 0, renderRevision = 0;
  let lastVisit = null, homeShownAt = null, dismissed = false;
  const pages = { calendar: CalendarView, courses: CoursesView, settings: SettingsView };
  const nav = [['home', 'Home'], ...Object.entries(pages).map(([key, page]) => [key, page.title])];
  let chordUntil = 0;

  const parseRoute = () => {
    const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (p[0] === 'course' && /^\d+$/.test(p[1] || '')) {
      let sel = null;
      try { if (p[3]) sel = decodeURIComponent(p[3]); } catch { /* Fall back to the default selection. */ }
      return { view: 'course', ou: Number(p[1]), tab: ['content', 'news', 'due', 'grades'].includes(p[2]) ? p[2] : 'content', sel };
    }
    if (p.length === 1 && Object.hasOwn(pages, p[0])) return { view: p[0] };
    return { view: 'home' };
  };
  const navigate = (h) => { if (location.hash === h) onRoute(); else location.hash = h; };

  /** Set the read baseline for courses whose announcements loaded for the first time. Must run before anything in them is marked read. */
  async function seedNews(newsByCourse) {
    const [seen, seeded] = await Promise.all([Data.Prefs.get('seenNews', []), Data.Prefs.get('seededNews', [])]);
    const seeds = Core.seedSeenNews(newsByCourse, seen, seeded, Date.now() - 7 * 864e5);
    if (!seeds) return seen;
    // Read marks first: if this stops halfway, the course is simply set up again next time.
    const read = await Data.Prefs.update('seenNews', [], (saved) => [...new Set([...saved, ...seeds.seen])]);
    await Data.Prefs.update('seededNews', [], (saved) => [...new Set([...saved, ...seeds.seeded])]);
    return read;
  }

  // ---------- view model ----------
  async function buildVM(route, selected) {
    const today = Core.dayKey(new Date());
    const [c, me] = await Promise.all([Data.courses().catch((error) => ({ value: null, error })), Data.me().catch(() => null)]);
    const [overrides, pinnedList, hiddenList, displayName] = await Promise.all([
      Data.Prefs.get('semOverrides', {}), Data.Prefs.get('pinned', []), Data.Prefs.get('hiddenCourses', []), Data.Prefs.get('displayName', ''),
    ]);
    const pinned = new Set(pinnedList), hidden = new Set(hiddenList);
    const sems = Core.groupBySemester(c.value || [], overrides);
    const originals = Core.groupBySemester(c.value || []).map((sem) => ({ ...sem, courses: [] }));
    const catalog = [{ ...Core.parseSemester('', ''), courses: [] }, ...originals, ...sems];
    const semesters = [...new Map(catalog.map((sem) => [sem.key, sem])).values()].sort((a, b) => b.order - a.order);
    const allById = Object.fromEntries(sems.flatMap((s) => s.courses.map((x) => [x.id, x])));
    const curKey = (Core.currentSemester(sems, new Date().toISOString()) || {}).key;
    const courseSemester = route.view === 'course' && sems.find((s) => s.courses.some((c) => c.id === route.ou));
    const effective = semesters.find((s) => s.key === (courseSemester?.key || selected || curKey)) || sems[0] || semesters[0];
    const visible = effective.courses.filter((x) => !hidden.has(x.id));
    const ids = visible.map((x) => x.id);
    const byId = Object.fromEntries(visible.map((x) => [x.id, x]));

    // Never wait for the network here: draw what is saved, and fill in the rest as it arrives.
    const read = (fn, key) => fn(key, { wait: false }).catch(() => ({ value: null }));
    const [treeReads, newsReads, dueRead] = await Promise.all([
      Promise.all(ids.map((ou) => read(Data.toc, ou))), Promise.all(ids.map((ou) => read(Data.news, ou))), read(Data.deadlines, effective)]);
    const trees = treeReads.map((r) => r.value), newsL = newsReads.map((r) => r.value), semesterDeadlines = dueRead.value;
    const dl = semesterDeadlines?.filter((item) => byId[item.ou]) ?? null;

    const week1 = Core.semesterWeek1(trees.filter(Boolean));
    const isCurrent = effective.key === curKey;
    const week = isCurrent ? Core.weekNumber(week1, today) : null;

    const seenFiles = await Data.Prefs.get('seenFiles', {});
    const firstIndex = {}, newFiles = [];
    trees.forEach((t, i) => {
      if (!t) return; const ou = ids[i]; const files = Core.flatten(t, 'file');
      if (!seenFiles[ou]) firstIndex[ou] = Core.fileIndex(files);
      else for (const f of Core.diffFiles(seenFiles[ou], files)) newFiles.push({ ...f, course: byId[ou] });
    });
    if (Object.keys(firstIndex).length) await Data.Prefs.update('seenFiles', {}, (saved) => ({ ...firstIndex, ...saved }));

    const allNews = newsL.flat().filter(Boolean).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    const seen = new Set(await seedNews(Object.fromEntries(ids.flatMap((ou, i) => newsL[i] ? [[ou, newsL[i]]] : []))));

    const cards = visible.map((course, i) => {
      const t = trees[i]; if (!t) return { course, kind: treeReads[i].pending ? 'loading' : 'missing' };
      const tw = Core.thisWeek(t, today, week1);
      if (isCurrent && tw.current) return { course, kind: 'week', mod: tw.current, files: Core.flatten(tw.current.children || [], 'file').length };
      if (isCurrent && (tw.next || tw.latest) && week && Core.isWeekBased(t)) return { course, kind: 'gap', next: tw.next, latest: tw.latest };
      return { course, kind: 'recent', files: Core.recentFiles(t, 2) };
    });

    const unseenBy = {}; for (const n of allNews) if (!seen.has(n.id)) unseenBy[n.ou] = (unseenBy[n.ou] || 0) + 1;

    const calendarAdds = await Data.Prefs.get('calendarAdds', {});
    const done = new Set(await Data.Prefs.get('doneItems', []));
    const next = Core.nextAssessments([...(dl || []), ...Object.values(calendarAdds).filter((item) => byId[item.ou])],
      today, { done, hidden });
    const suggested = Core.findDatesInAnnouncements(allNews, week1, dl || []).filter((item) => item.end >= today && !Object.hasOwn(calendarAdds, Core.calendarId(item))).length;
    const seenFeedback = new Set(await Data.Prefs.get('seenFeedback', []));
    const feedback = (dl || []).filter((item) => item.kind === 'assignment' && item.hasFeedback)
      .map((item) => ({ ...item, key: Core.doneKey(item), course: byId[item.ou] })).reverse();
    const feedbackCourses = route.view === 'courses' ? Object.values(allById) : effective.courses;
    const otherDeadlines = route.view === 'courses' ? await Promise.all(sems.filter((sem) => sem.key !== effective.key)
      .map(async (sem) => (await Data.Cache.getRec(Data.deadlineKey(sem)))?.v || [])) : [];
    const updatesByCourse = Object.fromEntries(await Promise.all(feedbackCourses.map(async (course) =>
      [course.id, (await Data.Cache.getRec('updates:' + course.id))?.v])));
    const feedbackBy = Core.feedbackCounts([...(semesterDeadlines || []), ...otherDeadlines.flat()], seenFeedback, updatesByCourse);
    const gradePairs = route.view === 'home' ? await Promise.all(visible.map(async (course) => {
      const saved = await Data.Cache.getRec('grades:' + course.id);
      return saved?.v?.available ? [[course.id, saved.v.rows]] : [];
    })) : [];
    const cachedGrades = Object.fromEntries(gradePairs.flat());
    return { today, week, week1, isCurrent, sems, semesters, curKey, sem: effective, visible, byId, allById, pinned, hidden, overrides,
      first: displayName || me?.value?.first || '', brightspaceName: me?.value?.first || '', displayName, noCoursesSaved: !c.value, coursesError: c.error,
      cards, deadlines: dl, done, groups: dl ? Core.groupDeadlines(dl, today) : null, allNews, calendarAdds, next, suggested,
      feedback, feedbackBy, seenFeedback, cachedGrades, newFileCount: newFiles.length,
      duePending: !!dueRead.pending, datesIncomplete: dueRead.partial, newsPending: newsReads.some((r) => r.pending),
      newsMissing: newsReads.some((r) => !r.value && !r.pending), seen, newFiles: newFiles.sort((a, b) => (b.modified || '').localeCompare(a.modified || '')).slice(0, 8),
      unseenBy, syncedAt: c.at, loading: treeReads.some((r) => r.pending) };
  }

  // ---------- sidebar ----------
  function sidebar(vm) {
    const s = vm.sem, curOu = S.route.view === 'course' ? S.route.ou : null;
    const courses = [...vm.visible].sort((a, b) => Number(vm.pinned.has(b.id)) - Number(vm.pinned.has(a.id)));
    const monday = Core.weekStart(vm.today);
    const count = (vm.deadlines || []).filter((d) => Core.intersectsDays(d, monday, Core.addDays(monday, 6))).length;
    return `<div class="brand">${Brand.wordmark('Lightspace', 'class="brand-word"')}</div>
      ${vm.noCoursesSaved ? '' : `<div class="sem">
        <button type="button" data-a="sem" aria-expanded="${S.semOpen}" ${S.semOpen ? 'aria-controls="semester-options"' : ''}><span><span class="lbl" style="display:block;font-size:11px">Semester</span><b>${esc(s.label)}</b></span>${Kit.icon('down', 16)}</button>
        ${S.semOpen ? `<ul class="menu" id="semester-options">${vm.semesters.filter((x) => x.courses.length || x.key === s.key).map((x) => `<li><button data-a="pick" data-k="${esc(x.key)}" ${x.key === s.key ? 'aria-current="true"' : ''}><span>${esc(x.label)} ${x.key === s.key ? Kit.icon('check') : ''}</span><small style="color:var(--mute)">${((n) => n + (n === 1 ? ' course' : ' courses'))(x.courses.filter((course) => !vm.hidden.has(course.id)).length)}</small></button></li>`).join('')}</ul>` : ''}
      </div>`}
      <button class="btn side-search" data-a="search" aria-haspopup="dialog" aria-keyshortcuts="Control+K">${Kit.icon('search', 15)}<span>Search</span><kbd aria-hidden="true">Ctrl K</kbd></button>
        <div class="navl primary">${nav.map(([view, label]) => {
        const active = S.route.view === view;
        return `<a class="crs hov${active ? ' on' : ''}" href="#/${view === 'home' ? '' : view}" ${active ? 'aria-current="page"' : ''}><span class="t"><b>${label}</b></span>${view === 'calendar' && count ? `<span class="pill warn"><span aria-hidden="true">${count} this week</span><span class="sr-only">${count} due this week</span></span>` : ''}</a>`;
      }).join('')}</div>
      <div class="navl">
        ${vm.noCoursesSaved ? '' : `<div class="lbl" style="padding:0 10px 6px">Courses · ${esc(s.short)}</div>`}
        ${courses.map((c) => {
          const news = vm.unseenBy[c.id] || 0, counts = vm.feedbackBy[c.id];
          const feedback = counts ? counts.items + counts.more : 0;
          const total = news + feedback;
          const breakdown = [news && `${news} announcement${news === 1 ? '' : 's'}`, feedback && `${feedback} feedback`].filter(Boolean).join(', ');
          const status = esc(`${total} new: ${breakdown}`);
          return `<a class="crs hov${curOu === c.id ? ' on' : ''}" href="#/course/${c.id}" ${curOu === c.id ? 'aria-current="page"' : ''}><span class="dot" style="background:${c.color}" aria-hidden="true"></span><span class="t" title="${esc(c.name)}"><b>${esc(c.name)}</b><small>${esc(c.code)}</small></span>${total ? `<span class="badge" role="img" aria-label="${status}" title="${status}">${total}</span>` : ''}</a>`;
        }).join('')}
      </div>
      <div class="foot">
        ${S.signedOut ? '<div class="foot-alert"><span>Signed out of Brightspace</span><a href="/d2l/home">Sign in</a></div>'
          : S.error && S.route.view !== 'home' ? `<div class="foot-alert"><span>${esc(S.error)}</span></div>` : ''}
        <div class="row"><span data-sync-text>${S.syncing ? 'Syncing…' : vm.syncedAt ? `Synced ${Kit.ago(vm.syncedAt)}` : ''}</span><button class="btn sm" data-a="refresh" aria-disabled="${!!S.syncing}">${Kit.icon('refresh')}Refresh</button></div>
        <a class="link" href="/d2l/home">Open in Brightspace ${Kit.outGlyph}</a>
      </div>`;
  }

  // ---------- home ----------
  function weekCards(vm) {
    return `<section aria-labelledby="tw"><div class="ph" style="margin-bottom:6px"><h2 id="tw">${vm.isCurrent && vm.week ? (vm.cards.some((card) => card.kind === 'recent') ? 'This week' : `Week ${vm.week} in your courses`) : 'Your courses'}</h2></div>
      <div class="cards">${vm.cards.map((k) => {
        const c = k.course, head = `<span class="c"><span class="dot" style="background:${c.color};width:8px;height:8px" aria-hidden="true"></span><span class="course-label" title="${esc(c.name)}">${esc(c.name)}</span><span class="course-code">· ${esc(c.code)}</span></span>`;
        if (k.kind === 'loading') return `<div class="card" aria-busy="true">${head}<div class="skel" style="height:19px;width:80%"></div><div class="skel" style="height:19px;width:45%"></div><div style="height:19px"></div></div>`;
        if (k.kind === 'missing') return `<a class="card" href="#/course/${c.id}">${head}<span class="m">Not loaded yet</span><span class="d">This course’s content isn’t saved. Use Refresh to try again.</span><span class="cta">Open course ${Kit.icon('go')}</span></a>`;
        if (k.kind === 'week') return `<a class="card" href="#/course/${c.id}/content/m:${esc(k.mod.id)}">${head}<span class="m">${esc(Kit.cleanTitle(k.mod.title))}</span>
          <span class="d">${esc(Kit.range(k.mod.start, k.mod.end))}${k.files ? ` · ${k.files} file${k.files > 1 ? 's' : ''}` : ''}</span><span class="cta">Open week ${Kit.icon('go')}</span></a>`;
        if (k.kind === 'gap') return `<a class="card" href="#/course/${c.id}">${head}<span class="m">No Week ${vm.week} module</span>
          <span class="d">${k.latest ? `Latest: ${esc(Kit.cleanTitle(k.latest.title))}` : ''}${k.latest && k.next ? '<br>' : ''}${k.next ? `Next: ${esc(Kit.cleanTitle(k.next.title))}, from ${esc(Core.fmtDay(k.next.start))}` : ''}</span><span class="cta">Open course ${Kit.icon('go')}</span></a>`;
        return `<a class="card" href="#/course/${c.id}">${head}<span class="m">Recently updated</span>
          <span class="d">${k.files.length ? k.files.map((f) => esc(f.title)).join('<br>') : 'No dated files'}</span><span class="cta">Open course ${Kit.icon('go')}</span></a>`;
      }).join('')}</div></section>`;
  }

  function dueRow(vm, d) {
    const c = vm.allById[d.ou] || { name: 'Course', color: '#5B616E' };
    const when = Core.dueTime(d);
    const what = d.role === 'window' ? 'Quiz window' : d.role === 'opens' ? `${d.kind === 'quiz' ? 'Quiz' : 'Item'} opens` : d.role === 'closes' ? 'Closes' : d.kind === 'quiz' ? 'Quiz due' : '';
    const status = d.kind !== 'assignment' && vm.done.has(Core.doneKey(d)) ? `<span class="chip ok">Done ${Kit.icon('check', 12)}</span>` : d.kind === 'assignment' && d.statusKnown ? (d.submitted ? `<span class="chip ok">Submitted ${Kit.icon('check', 12)}</span>` : `<span class="chip warn">Not submitted</span>`) : `<span class="sub cap">${esc(Core.relDays(vm.today, d.day))}</span>`;
    return `<a class="due hov" href="${esc(Kit.safeHref(d.href))}" target="_blank" rel="noopener">
      <span class="w" style="color:${d.day < vm.today ? 'var(--bad)' : d.day <= Core.addDays(vm.today, 3) ? 'var(--warn)' : 'var(--ink)'}">${esc(Core.fmtDay(d.day))}<br><span style="font-weight:500;color:var(--mute)">${esc(when)}</span></span>
      <span style="min-width:0"><span class="tt" title="${esc(d.title)}">${esc(d.title)}</span><span class="mt"><span class="dot" style="background:${c.color};width:8px;height:8px" aria-hidden="true"></span>${esc([c.name, what].filter(Boolean).join(' · '))}</span></span>${status}${Kit.blankNote}</a>`;
  }

  function duePanel(vm) {
    if (!vm.groups) return `<section class="panel" aria-labelledby="due" aria-busy="${vm.duePending}"><div class="ph"><h2 id="due">Due in the next 14 days</h2></div>${vm.duePending ? Kit.skelRows(5, 56) : `<p class="empty">Deadlines aren’t loaded. Use Refresh to try again.</p>`}</section>`;
    const g = vm.groups, block = (label, items, color) => items.length ? `<div class="grp"><div class="lbl" style="color:${color || 'var(--mute)'}">${label}</div>${items.map((d) => dueRow(vm, d)).join('')}</div>` : '';
    const body = block('Past due date · not submitted', g.past, 'var(--bad)') + block('This week', g.week, 'var(--warn)') + block('Next 14 days', g.soon);
    const shown = g.past.length + g.week.length + g.soon.length;
    const laterBlock = shown < 4 && g.later.length ? block('Later', g.later.slice(0, 4 - shown)) : '';
    return `<section class="panel" aria-labelledby="due"><div class="ph"><h2 id="due">Due in the next 14 days</h2></div>
      ${body || `<p class="empty">Nothing due in the next 14 days.</p>`}${laterBlock}
      ${vm.datesIncomplete ? `<p class="note warn" role="status">${Kit.INCOMPLETE}</p>` : ''}
      <p class="note">From assignment folders, quiz windows and the Brightspace calendar. Quizzes your lecturer hasn’t given dates in Brightspace can’t appear here.</p></section>`;
  }

  const NEWS_SHOWN = 6;
  function newsPanel(vm) {
    const anyUnseen = vm.allNews.some((n) => !vm.seen.has(n.id));
    const news = S.allNews ? vm.allNews : vm.allNews.slice(0, NEWS_SHOWN);
    return `<section class="panel news-panel" aria-labelledby="ann"><div class="ph"><h2 id="ann">Announcements</h2>${anyUnseen ? `<button class="link" data-a="newsSeen" title="Read status is kept on this device">Mark all seen</button>` : ''}</div>
      ${news.length ? news.map((n) => { const c = vm.allById[n.ou] || {}; const unseen = !vm.seen.has(n.id), open = S.open.has('n' + n.id);
        return `<button class="ann hov" data-a="news" data-id="${esc(n.id)}" aria-expanded="${open}"><span class="u ${unseen ? 'unread' : 'seen'}" role="img" aria-label="${unseen ? 'Unread' : 'Seen'}"></span>
          <span style="min-width:0;flex:1"><span style="display:block;font-weight:${unseen ? 600 : 500}">${esc(n.title)}</span>${open ? '' : `<span class="pv">${esc(Kit.preview(n.text))}</span>`}
          <span class="meta">${esc([c.name, n.at && Core.relDays(vm.today, Core.dayKey(n.at)).replace(/^in /, '')].filter(Boolean).join(' · '))}</span></span></button>
          ${open ? `<div class="ann-body"><div class="ann-html" data-news-body="${esc(n.id)}"></div><div style="margin-top:8px">${n.attachments ? `<span class="sub">${n.attachments} attachment${n.attachments === 1 ? '' : 's'} · </span>` : ''}<a class="link" href="#/course/${n.ou}/news/${n.id}" aria-label="Open in course: ${esc(n.title)}">Open in course ${Kit.icon('go')}</a></div></div>` : ''}`; }).join('')
        : vm.newsPending ? Kit.skelRows(NEWS_SHOWN, 102) : `<p class="empty">${vm.newsMissing ? "Announcements aren’t loaded. Use Refresh to try again." : 'No announcements this semester.'}</p>`}
      ${vm.allNews.length > NEWS_SHOWN ? `<button class="link" data-a="newsAll" aria-expanded="${!!S.allNews}">${S.allNews ? 'Show fewer' : `Show all ${vm.allNews.length}`}</button>` : ''}</section>`;
  }

  function filesPanel(vm) {
    return `<section class="panel" aria-labelledby="nf"><div class="ph"><h2 id="nf">New since you last checked</h2>${vm.newFiles.length ? `<button class="link" data-a="filesSeen">Mark all seen</button>` : ''}</div>
      ${vm.newFiles.length ? vm.newFiles.map((f) => `<a class="file hov" href="#/course/${f.course.id}/content/f:${esc(f.id)}">${Kit.extBadge(f.ext)}<span style="min-width:0;flex:1"><span class="n">${esc(f.title)}</span><small>${esc(f.course.name)} › ${esc(Kit.cleanTitle(f.path[f.path.length - 1] || ''))}</small></span></a>`).join('')
        : `<p class="empty">Nothing new. Files added to your courses from now on will show up here.</p>`}</section>`;
  }

  function feedbackPanel(vm) {
    const moreFeedback = vm.visible.filter((course) => vm.feedbackBy[course.id]?.more > 0);
    if (!vm.feedback.length && !moreFeedback.length) return '';
    const rows = vm.feedback.map((item, i) => {
      const open = S.open.has('feedback:' + item.key);
      const detail = item.feedbackHtml || item.feedbackText;
      return `<div class="feedback-item"><div class="feedback-row"><div><strong>${esc(item.title)}</strong>
        ${!vm.seenFeedback.has(item.key) ? ' <span class="pill ok">New</span>' : ''}
        <div class="sub"><span class="dot" aria-hidden="true" style="background:${item.course.color}"></span>${esc(item.course.name)}${item.score != null ? ' · Score ' + esc(item.score) : ''}</div>
        </div><button type="button" class="btn" data-a="feedback" data-i="${i}" aria-expanded="${open}" aria-controls="feedback-detail-${i}">Read</button></div>
        <a class="link" href="${esc(Kit.safeHref(item.href))}" target="_blank" rel="noopener">Open in Brightspace ${Kit.outGlyph}${Kit.blankNote}</a>
        <div class="feedback-detail" id="feedback-detail-${i}" ${open ? '' : 'hidden'}>
        ${open && detail ? `<div data-feedback-body="${i}"></div>` : '<p class="sub">No written feedback is available here.</p>'}</div></div>`;
    }).join('');
    const more = moreFeedback.map((course) => `<div class="feedback-item"><div class="feedback-row">
      <span class="sub"><span class="dot" aria-hidden="true" style="background:${course.color}"></span>${esc(course.name)}</span>
      <a class="link" href="${esc(Kit.safeHref(course.homeUrl))}" target="_blank" rel="noopener">${vm.feedbackBy[course.id].more} more in Brightspace ${Kit.outGlyph}${Kit.blankNote}</a></div></div>`).join('');
    return `<section class="panel" aria-labelledby="feedback"><div class="ph"><h2 id="feedback">Feedback</h2></div>
      ${rows}${more}<p class="note">Brightspace still counts feedback as unread until you open it there.</p></section>`;
  }

  function home(vm) {
    const hr = Number(new Intl.DateTimeFormat('en-GB', { timeZone: Core.TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
    const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    const dateLine = new Intl.DateTimeFormat('en-GB', { timeZone: Core.TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    return `<div class="page">
      ${S.signedOut ? `<div class="banner" role="alert"><b>You’ve been signed out of Brightspace.</b><span style="flex:1">Sign in on the usual NYP page, then come back.</span><a class="btn" href="/d2l/home">Sign in</a></div>` : ''}
      ${S.error ? `<div class="banner" role="status"><span style="flex:1">${esc(S.error)}</span><button class="btn sm" data-a="refresh">Retry</button></div>` : ''}
      ${Kit.pageHead(dateLine + (vm.week > 0 ? ` · Week ${vm.week} of ${vm.sem.short}` : vm.isCurrent || vm.noCoursesSaved ? '' : ` · ${vm.sem.label}`), greet + (vm.first ? `, ${vm.first}` : ''),
        `<a class="btn outlook-link" href="${esc(Kit.safeOutHref('https://www.outlook.com/mail/?realm=mymail.nyp.edu.sg'))}" target="_blank" rel="noopener noreferrer">Outlook ${Kit.outGlyph}<span class="sr-only"> (opens in a new tab)</span></a>`)}
      ${visitSummary(vm)}
      ${vm.noCoursesSaved ? noCourses(vm) : ''}
      ${S.syncing && vm.loading ? `<div class="panel sync-toast" data-sync-panel><div class="ph"><h2>Getting your courses ready</h2><span class="sub" data-sync-count></span></div>${Kit.progressBar('Course sync')}<p class="note">Only the first visit takes this long. After that, Lightspace opens straight away.</p></div>` : ''}
      ${vm.noCoursesSaved ? '' : `${assessmentStrip(vm)}
      ${weekCards(vm)}
      <div class="grid">${duePanel(vm)}${newsPanel(vm)}${feedbackPanel(vm)}${filesPanel(vm)}</div>`}
    </div>`;
  }

  function noCourses(vm) {
    if (S.signedOut) return '';
    const [title, text] = vm.coursesError
      ? ["Couldn’t reach Brightspace", 'Check your connection, then try again.']
      : ['No courses saved yet', 'Use Refresh to read your courses from Brightspace.'];
    return `<section class="panel start"><h2>${title}</h2><p class="sub">${text}</p><button class="btn pri" data-a="refresh">Refresh</button></section>`;
  }

  function visitSummary(vm) {
    if (!lastVisit || dismissed) return '';
    const feedbackCount = vm.visible.reduce((total, course) => {
      const { items = 0, more = 0 } = vm.feedbackBy[course.id] || {};
      return total + items + more;
    }, 0);
    const changes = Core.sinceLastVisit(lastVisit, {
      news: vm.allNews, newFileCount: vm.newFileCount, deadlines: vm.deadlines, grades: vm.cachedGrades, feedbackCount,
    });
    if (!changes) return '';
    const count = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's');
    const jump = (target, label) => `<a class="visit-link" href="#${target}" data-a="visit-jump" data-k="${target}">${label}</a>`;
    const gradeLink = ({ ou, count: released }, label) => `<a class="visit-link" href="#/course/${encodeURIComponent(ou)}/grades">${esc(label || vm.byId[ou].name + ' · ' + count(released, 'grade'))}</a>`;
    const links = [
      changes.announcements && jump('ann', count(changes.announcements, 'announcement')),
      changes.files && jump('nf', count(changes.files, 'file')),
      changes.deadlines && `<a class="visit-link" href="#/calendar">${count(changes.deadlines, 'new deadline')}</a>`,
      changes.grades === 1 || changes.gradeCourses.length === 1 ? gradeLink(changes.gradeCourses[0], count(changes.grades, 'grade')) :
        changes.grades && `<details><summary>${count(changes.grades, 'grade')}</summary><div>${changes.gradeCourses.map((entry) => gradeLink(entry)).join('')}</div></details>`,
      changes.feedback && jump('feedback', count(changes.feedback, 'feedback item')),
    ].filter(Boolean);
    if (!links.length) return '';
    const day = Core.fmtDay(Core.dayKey(lastVisit.at)), time = Core.timeSGT(lastVisit.at);
    return `<section class="panel visit-summary" aria-label="Since you were last here"><div><strong>Since ${esc(day)}, ${esc(time)}:</strong>
      ${links.join('<span aria-hidden="true">·</span>')}${S.syncing ? '<span class="sub">Checking for more…</span>' : ''}</div>
      <button class="btn" data-a="visit-dismiss">Dismiss</button></section>`;
  }

  async function saveVisit(vm = S.vm) {
    if (!vm || vm.noCoursesSaved || !vm.deadlines) return;
    const at = Date.now();
    const baseline = lastVisit;
    const visible = vm.sems.flatMap((semester) => semester.courses).filter((course) => !vm.hidden.has(course.id));
    const [deadlineRecords, gradeRecords] = await Promise.all([
      Promise.all(vm.sems.filter((semester) => semester.key !== vm.sem.key).map((semester) => Data.Cache.getRec(Data.deadlineKey(semester)))),
      Promise.all(visible.filter((course) => !vm.byId[course.id]).map(async (course) => {
        const saved = await Data.Cache.getRec('grades:' + course.id);
        return saved?.v?.available ? [[course.id, saved.v.rows.map((row) => String(row.id))]] : [];
      })),
    ]);
    if (lastVisit !== baseline) return;
    const oldDeadlines = (baseline?.deadlineIds || []).filter((id) => !vm.visible.some((course) => id.startsWith(course.id + '|')));
    const saved = deadlineRecords.flatMap((record) => record?.v || []).filter((item) => !vm.hidden.has(Number(item.ou)));
    const displayedGrades = Object.fromEntries(Object.entries(vm.cachedGrades).map(([ou, rows]) => [ou, rows.map((row) => String(row.id))]));
    lastVisit = { at, deadlineIds: [...new Set([...oldDeadlines, ...[...vm.deadlines, ...saved].map(Core.calendarId)])], gradeIds: {
      ...baseline?.gradeIds, ...Object.fromEntries(gradeRecords.flat()), ...displayedGrades,
    } };
    await Data.Prefs.set('lastVisit', lastVisit);
  }

  function leaveHome() {
    if (homeShownAt !== null && Date.now() - homeShownAt >= 5000 && !dismissed) saveVisit();
    homeShownAt = null;
    dismissed = false;
  }

  function assessmentStrip(vm) {
    const items = vm.next.map((item) => {
      const course = vm.byId[item.ou], announcement = item.sourceNewsId != null;
      const href = announcement ? `#/course/${course.id}/news/${encodeURIComponent(item.sourceNewsId)}` : Kit.safeHref(item.href);
      return `<a class="due hov" href="${esc(href === '#' ? '#/course/' + course.id + '/due' : href)}" ${!announcement && href !== '#' ? 'target="_blank" rel="noopener"' : ''}>
        <span class="w cap">${esc(item.when)}</span><span><span class="tt" title="${esc(item.title)}">${esc(item.title)}</span><span class="mt">
        <span class="dot" style="background:${course.color}" aria-hidden="true"></span>${esc(course.name)}${announcement ? ' · From an announcement' : ''}</span></span>
        <span class="sub">${announcement ? 'Read ' + Kit.icon('go') : 'Open ' + Kit.outGlyph}</span>${!announcement && href !== '#' ? Kit.blankNote : ''}</a>`;
    }).join('');
    const dates = vm.suggested ? `<p class="note">${vm.suggested} ${vm.suggested === 1 ? 'date' : 'dates'} found in announcements · <a href="#/calendar">Review on Calendar ${Kit.icon('go', 13)}</a></p>` : '';
    return `<section class="panel assessment-strip" aria-labelledby="assessments"><div class="ph"><h2 id="assessments">Next assessment</h2></div>
      ${items || (vm.duePending ? Kit.skelRows(3, 56) : `<p class="empty">${vm.deadlines ? 'Nothing dated yet.' : "Deadlines aren’t loaded."}</p>`)}${dates}</section>`;
  }

  // ---------- render ----------
  function focusHeading() {
    const target = main.querySelector('h1') || main;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }

  function preserveFocus(region, update, fallback = focusHeading) {
    const before = document.activeElement;
    const inside = before !== region && region.contains(before);
    const { a, id, k, i } = before.dataset;
    const href = before.getAttribute('href');
    const selection = before.selectionStart == null ? null : [before.selectionStart, before.selectionEnd, before.selectionDirection];
    const r = update();
    if (!inside || before.isConnected || document.activeElement !== document.body) return r;
    const candidates = region.querySelectorAll('[data-a], [id], a[href], [data-sem], [tabindex]');
    const match = [...candidates].find((node) => {
      if (before.id) return node.id === before.id;
      if (a) return node.dataset.a === a && node.dataset.id === id && node.dataset.k === k &&
        (id || k || node.dataset.i === i) && node.tagName === before.tagName && node.getAttribute('name') === before.getAttribute('name') &&
        (!before.matches('input[type=radio]') || node.value === before.value);
      return href && href === node.getAttribute('href');
    });
    if (match && !match.disabled && match.getClientRects().length) {
      match.focus({ preventScroll: true });
      if (selection && match.selectionStart != null) match.setSelectionRange(...selection);
    } else fallback(before);
    return r;
  }

  const announce = (message) => { live.textContent = message; };
  function paintSync() {
    if (!S.syncing) return;
    const { done, total } = S.syncing;
    const text = total ? `${done} of ${total}` : 'Syncing…';
    const footer = side.querySelector('[data-sync-text]');
    if (footer) footer.textContent = total ? 'Syncing ' + text : text;
    const progressPanel = main.querySelector('[data-sync-panel]');
    if (progressPanel) {
      progressPanel.querySelector('[data-sync-count]').textContent = text;
      Kit.updateProgress(progressPanel.querySelector('.bar'), done, total);
    }
  }

  const markSeen = (pref, ids) => Data.Prefs.update(pref, [], (seen) => [...new Set([...seen, ...ids])]);
  const markFeedbackSeen = (key) => markSeen('seenFeedback', [key]);

  function focusPanel(id) {
    const title = document.getElementById(id);
    if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  }

  /** Swap in new markup only when it differs from what this region already shows. Returns true if it painted. */
  const painted = new Map();
  function paint(region, markup) {
    if (painted.get(region) === markup) return false;
    region.innerHTML = markup;
    painted.set(region, markup);
    return true;
  }
  const ctx = { get route() { return S.route; }, navigate, refresh: () => later(), preserveFocus, announce, markFeedbackSeen, seedNews, refreshView };
  /** The page must never be left blank or stuck on placeholders. The next successful render replaces this. */
  function showFailure(error) {
    console.error('Lightspace could not draw this page:', error?.name, error?.message);
    painted.clear();
    CourseView.state.key = null;
    main.className = 'home';
    main.innerHTML = `<div class="page"><h1 class="h">This page didn’t load</h1><section class="panel start"><p class="sub">Something in the course data tripped Lightspace up. Nothing in Brightspace has changed.</p>
      <div class="row-gap"><a class="btn pri" href="/d2l/home?lightspace">Reload Lightspace</a><a class="btn" href="/d2l/home">Open Brightspace ${Kit.outGlyph}</a>
      <a class="btn ghost" href="${SettingsView.REPO}/issues" target="_blank" rel="noopener noreferrer">Report a problem ${Kit.outGlyph}</a></div></section></div>`;
  }
  async function render() {
    try { await draw(); } catch (error) { showFailure(error); }
  }
  async function draw() {
    const vm = S.vm; if (!vm) return;
    const route = S.route, revision = ++renderRevision;
    preserveFocus(side, () => paint(side, sidebar(vm)), (before) =>
      side.querySelector(before.closest('.sem') ? '[data-a=sem]' : '[aria-current=page]')?.focus());
    if (S.route.view === 'course') {
      if (main.className !== 'course') { main.className = 'course'; main.innerHTML = ''; painted.delete(main); CourseView.state.key = null; }
      await CourseView.render(main, vm, ctx);
      if (route === S.route) document.title = [{ news: 'Announcements', due: 'Due', grades: 'Grades' }[route.tab], (vm.allById[route.ou] || {}).name || 'Course', 'Lightspace'].filter(Boolean).join(' · ');
    } else if (S.route.view === 'home') {
      homeShownAt ??= Date.now();
      main.className = 'home'; document.title = 'Lightspace';
      if (preserveFocus(main, () => paint(main, home(vm)))) {
        const fill = (box, html, text) => { if (html) Kit.sanitizeInto(box, html); else box.textContent = text; };
        for (const box of main.querySelectorAll('[data-feedback-body]')) {
          const { feedbackHtml, feedbackText } = vm.feedback[Number(box.dataset.feedbackBody)];
          fill(box, feedbackHtml, feedbackText);
        }
        for (const box of main.querySelectorAll('[data-news-body]')) {
          const { html, text } = vm.allNews.find((n) => String(n.id) === box.dataset.newsBody);
          fill(box, html, text);
        }
      }
    } else {
      const page = pages[S.route.view];
      main.className = S.route.view === 'calendar' ? 'calendar-page' : 'home';
      preserveFocus(main, () => paint(main, page.render(vm, { syncing: S.syncing, synced: S.fullSync, error: S.error, shortcuts: S.shortcuts })));
      document.title = `${page.title} · Lightspace`;
    }
    if (revision !== renderRevision || route !== S.route) return;
    paintSync();
    if (headingRoute === route) { headingRoute = null; focusHeading(); }
  }

  let latestView = null;
  /** Rebuild and draw. Resolves once the newest rebuild is on screen, even if a later one overtook this call. */
  async function refreshView() {
    let run = latestView = rebuild();
    await run;
    while (run !== latestView) await (run = latestView);
  }
  async function rebuild() {
    const revision = ++viewRevision;
    try {
      const vm = await buildVM(S.route, S.semKey);
      if (revision !== viewRevision) return;
      S.vm = vm;
      if (!vm.noCoursesSaved) S.semKey = vm.sem.key;
      S.error = null;
    } catch (e) {
      if (revision !== viewRevision) return;
      if (!S.vm) { showFailure(e); return; }
      S.error = "Couldn’t update this page. You’re seeing the last copy.";
    }
    await render();
  }
  /**
   * Redraw soon. Updates that arrive together share one redraw, and a busy sync still redraws a few times a second.
   * Lets a rebuild that is under way finish first: on a slow machine, a stream of updates could otherwise restart it for ever.
   */
  function later() { timer ??= setTimeout(async () => { await latestView; timer = null; refreshView(); }, S.syncing ? 250 : 80); }

  async function onRoute() {
    const prev = S.route, next = parseRoute(); S.route = next; S.semOpen = false;
    const searchWasOpen = Search.opened;
    if (searchWasOpen) Search.close(false);
    if (prev.tab === 'news' && (S.route.tab !== 'news' || prev.ou !== S.route.ou || prev.sel !== S.route.sel)) AnnouncementAttachments.leave();
    if (prev.view === 'home' && S.route.view !== 'home') leaveHome();
    const newVisit = prev.view !== S.route.view || prev.ou !== S.route.ou || prev.tab !== S.route.tab;
    if (newVisit || searchWasOpen || headingRoute === prev) headingRoute = next;
    if (newVisit) Data.beginVisit();
    if (prev.view !== S.route.view) { CoursesView.leave(); SettingsView.leave(); }
    if (prev.view === 'course' && S.route.view !== 'course') CourseView.leave();
    const needVM = S.route.view === 'course' && S.vm && !S.vm.byId[S.route.ou];
    if (needVM || !S.vm || newVisit) await refreshView(); else await render();
    if (S.route === next && (next.view !== prev.view || next.ou !== prev.ou)) { main.scrollTop = 0; window.scrollTo(0, 0); }
  }

  async function sync(force, all = false, clear = false) {
    if (S.syncing || (!force && Data.policy === 'manual')) return;
    S.syncing = { done: 0, total: 0 }; await render(); announce('Syncing courses.');
    const start = performance.now();
    let failure = null;
    try {
      if (clear) await Data.clearSyncData();
      if (force) await Promise.all([Data.courses({ force }), Data.me({ force }).catch(() => null)]);
      await refreshView();
      const lists = all ? S.vm.sems : [S.vm.sem];
      const count = lists.reduce((n, sem) => n + sem.courses.length, 0);
      let done = 0;
      const total = count + lists.length;
      S.syncing = { done, total };
      paintSync();
      const onProgress = (progress) => { if (progress.error) failure = "Couldn’t refresh some courses. You’re seeing the saved copy."; S.syncing = { done: ++done, total }; paintSync(); };
      const options = { force, onProgress };
      const grade = S.route.view === 'course' && force ? Data.grades(S.route.ou, { force }).catch(() => null) : null;
      await Promise.all([...lists.map((sem) => Data.syncSemester(sem, options)), grade]);
      if (!failure) S.fullSync = { at: Date.now(), count, seconds: Math.round((performance.now() - start) / 1000) };
    } catch { failure = "Couldn’t refresh. You’re seeing the saved copy."; }
    finally {
      clearTimeout(timer); timer = null;
      S.syncing = null;
      await refreshView();
      if (failure) { S.error = failure; await render(); }
      announce(failure || `Synced ${S.fullSync.count} ${S.fullSync.count === 1 ? 'course' : 'courses'}.`);
    }
  }

  function closeSemester(focus = false) {
    S.semOpen = false;
    painted.delete(side);
    side.querySelector('#semester-options')?.remove();
    const button = side.querySelector('[data-a=sem]');
    button?.setAttribute('aria-expanded', 'false');
    button?.removeAttribute('aria-controls');
    if (focus) button?.focus();
  }

  function semesterKeys(e) {
    if (!S.semOpen || !e.target.closest('.sem')) return false;
    if (e.key === 'Escape') { e.preventDefault(); closeSemester(true); return true; }
    const offset = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!offset) return false;
    const items = [...side.querySelectorAll('[data-a=pick]')];
    const index = items.indexOf(e.target);
    e.preventDefault();
    items[index === -1 ? 0 : (index + offset + items.length) % items.length]?.focus();
    return true;
  }

  async function onClick(e) {
    painted.clear(); // controls change the page directly, so the next render must redraw
    if (await CourseView.onClick(e)) return;
    CoursesView.closeOutside(e.target, main);
    const el = e.target.closest('[data-a]'); if (!el) return;
    const a = el.dataset.a;
    if (a.startsWith('manage-') && ['courses', 'settings'].includes(S.route.view)) {
      if (el.matches('input,select')) return;
      await CoursesView.onClick(el, S.vm, main, refreshView, render);
      return;
    }
    if (a.startsWith('settings-') && S.route.view === 'settings') {
      await SettingsView.onClick(el, main, { render, refreshView, sync, announce, reset: () => {
        S.semKey = null; S.open.clear(); S.shortcuts = true; S.allNews = false; lastVisit = null; dismissed = false; CalendarView.reset(); CourseView.leave();
      } });
      return;
    }
    if (S.route.view === 'calendar' && a.startsWith('cal-')) {
      await CalendarView.onClick(el, S.vm, (reload = true) => reload ? refreshView() : render(), announce);
      return;
    }
    if (a === 'sem') {
      if (S.semOpen) closeSemester(true);
      else {
        S.semOpen = true;
        preserveFocus(side, () => paint(side, sidebar(S.vm)));
        side.querySelector('[data-a=pick][aria-current]')?.focus();
      }
    }
    else if (a === 'search') Search.open(el, S.vm, S.route, navigate);
    else if (a === 'pick') {
      Data.beginVisit();
      S.semKey = el.dataset.k; closeSemester(true); S.open.clear();
      if (S.route.view === 'course') location.hash = '#/'; else await refreshView();
      sync(false);
    }
    else if (a === 'refresh') sync(true);
    else if (a === 'visit-dismiss') {
      dismissed = true;
      await saveVisit();
      await render();
    } else if (a === 'visit-jump') {
      e.preventDefault();
      const title = document.getElementById(el.dataset.k);
      if (title) { title.tabIndex = -1; title.focus(); title.scrollIntoView({ block: 'start' }); }
    }
    else if (a === 'feedback') {
      const item = S.vm.feedback[Number(el.dataset.i)];
      if (!item) return;
      const key = 'feedback:' + item.key;
      if (S.open.has(key)) S.open.delete(key);
      else {
        S.open.add(key);
        await markFeedbackSeen(item.key);
        await refreshView();
        return;
      }
      await render();
    }
    else if (a === 'news') {
      const id = Number(el.dataset.id), k = 'n' + id;
      S.open.has(k) ? S.open.delete(k) : S.open.add(k);
      if (!S.vm.seen.has(id)) await markSeen('seenNews', [id]);
      await refreshView();
    } else if (a === 'newsAll') {
      S.allNews = !S.allNews; await render();
    } else if (a === 'newsSeen') {
      await markSeen('seenNews', S.vm.allNews.map((n) => n.id)); await refreshView();
      focusPanel('ann'); announce('All announcements marked as seen.');
    } else if (a === 'filesSeen') {
      const shown = {};
      for (const c of S.vm.visible) { const t = (await Data.Cache.getRec('toc:' + c.id))?.v; if (t) shown[c.id] = Core.fileIndex(Core.flatten(t, 'file')); }
      await Data.Prefs.update('seenFiles', {}, (saved) => ({ ...saved, ...shown })); await refreshView();
      focusPanel('nf'); announce('All files marked as seen.');
    }
  }

  /** A tab left open keeps up with the date, and catches up when you come back to it. Only the last two cases ask Brightspace for anything. */
  function watchClock() {
    let hiddenAt = Date.now();
    const catchUp = () => {
      if (!S.vm || S.syncing) return;
      if (S.signedOut) { Data.courses({ force: true }).catch(() => {}); return; } // one request shows whether you’ve signed in again
      if (Date.now() - hiddenAt > 5 * 60e3) Data.beginVisit();
      refreshView();
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else catchUp(); });
    window.addEventListener('online', () => { if (S.error && Data.policy !== 'manual') sync(true); });
    setInterval(() => {
      if (document.hidden || !S.vm || S.syncing) return;
      if (S.vm.today !== Core.dayKey(new Date())) { refreshView(); return; }
      const text = side.querySelector('[data-sync-text]');
      if (text && S.vm.syncedAt) text.textContent = `Synced ${Kit.ago(S.vm.syncedAt)}`;
    }, 60e3);
  }

  async function mount(el) {
    SettingsView.applyHint(); // before the first paint, so dark mode never flashes white
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el.innerHTML = `<a class="btn pri skip-link" href="#lightspace-main">Skip to content</a><div class="sr-only" data-live role="status" aria-live="polite"></div><div class="app"><nav class="side" aria-label="Lightspace"></nav><main id="lightspace-main" class="home" tabindex="-1"><div class="page" aria-busy="true"><div class="skel" style="height:60px;width:280px"></div><div class="skel" style="height:232px"></div></div></main></div>`;
    side = el.querySelector('.side'); main = el.querySelector('main');
    await SettingsView.loadAppearance();
    live = el.querySelector('[data-live]');
    el.querySelector('.skip-link').addEventListener('click', (e) => {
      e.preventDefault(); focusHeading(); document.activeElement.scrollIntoView({ block: 'nearest' });
    });
    Search.mount(el);
    el.addEventListener('pointerdown', (e) => {
      if (S.semOpen && !e.target.closest('.sem')) closeSemester(!!document.activeElement.closest('.sem'));
    });
    side.addEventListener('focusout', (e) => {
      if (S.semOpen && e.target.closest('.sem') && e.relatedTarget && !e.relatedTarget.closest('.sem')) closeSemester();
    });
    el.addEventListener('click', onClick);
    el.addEventListener('input', (e) => {
      painted.clear();
      if (S.route.view === 'courses') CoursesView.onInput(e, S.vm, main, announce);
      if (S.route.view === 'course') CourseView.onInput(e);
      if (S.route.view === 'settings') SettingsView.onInput(e.target);
    });
    el.addEventListener('toggle', (e) => CoursesView.onToggle(e.target), true);
    el.addEventListener('change', async (e) => {
      if (S.route.view !== 'settings') return;
      if (e.target.dataset.a?.startsWith('manage-')) {
        await CoursesView.onClick(e.target, S.vm, main, refreshView, render);
      } else if (e.target.dataset.a === 'settings-shortcuts') {
        S.shortcuts = e.target.checked;
        chordUntil = 0;
        await Data.Prefs.set('singleKeyShortcuts', S.shortcuts);
      } else await SettingsView.onChange(e.target, refreshView);
    });
    el.addEventListener('submit', (e) => SettingsView.onSubmit(e, refreshView, announce));
    document.addEventListener('keydown', (e) => {
      if (Search.opened) { Search.onKey(e); return; }
      if (S.route.view === 'settings' && SettingsView.onKey(e, main, render)) return;
      if (CoursesView.onKey(e, main, render)) return;
      if (semesterKeys(e)) return;
      if (S.route.view === 'calendar' && CalendarView.onKey(e, (focus) => render().then(focus), announce)) return;
      const typing = e.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false])');
      const key = e.key.toLowerCase();
      if (!e.isComposing && !e.altKey && !e.shiftKey && ((key === 'k' && (e.ctrlKey || e.metaKey)) ||
        (S.shortcuts && key === '/' && !typing && !e.ctrlKey && !e.metaKey && S.route.view !== 'course'))) {
        e.preventDefault(); chordUntil = 0; Search.open(document.activeElement, S.vm, S.route, navigate); return;
      }
      if (S.shortcuts && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !e.isComposing && !e.repeat) {
        if (chordUntil > Date.now() && (key === 'h' || key === 'c')) {
          chordUntil = 0; e.preventDefault(); navigate(key === 'h' ? '#/' : '#/calendar'); return;
        }
        chordUntil = key === 'g' ? Date.now() + 1000 : 0;
      } else chordUntil = 0;
      if (S.route.view === 'course' && (!typing || key === 'escape') && (key !== '/' || S.shortcuts && !e.ctrlKey && !e.metaKey && !e.altKey)) CourseView.onKey(e);
    });
    window.addEventListener('hashchange', onRoute);
    window.addEventListener('pagehide', () => { if (S.route.view === 'home') leaveHome(); });
    window.addEventListener('lightspace:update', async ({ detail }) => {
      if (detail.otherTab && detail.key === 'pref:darkMode') await SettingsView.loadAppearance();
      if (detail.otherTab || !detail.key.startsWith('pref:')) later();
    });
    window.addEventListener('lightspace:error', later);
    window.addEventListener('lightspace:signedout', () => { S.signedOut = true; render(); });
    window.addEventListener('lightspace:signedin', () => { S.signedOut = false; later(); });
    Data.watchTabs();
    watchClock();
    S.route = parseRoute();
    lastVisit = await Data.Prefs.get('lastVisit', null);
    S.shortcuts = await Data.Prefs.get('singleKeyShortcuts', true);
    Data.setPolicy(await Data.Prefs.get('syncFrequency', 'stale'));
    await refreshView();
    if (S.vm && !S.vm.noCoursesSaved && Data.policy !== 'manual') {
      const cached = await Promise.all(S.vm.sem.courses.map((c) => Data.Cache.getRec('quizzes:' + c.id)));
      if (S.vm.loading || cached.some((record) => !record)) sync(false);
    }
  }

  return { mount };
})();


// ---- src/main.js ----
/* Entry: take over /d2l/home?lightspace (or any /d2l/ page with #lightspace; the old ?satchel / #satchel still work); elsewhere add a small launcher. */
(() => {
  const isRoute = /[?&](lightspace|satchel)\b/.test(location.search) || /^#(lightspace|satchel)$/.test(location.hash);
  if (isRoute) {
    // Stop Brightspace's own page from loading its scripts and styles, then draw Lightspace instead.
    // (document.open/write can't be used here: browsers ignore document.open() once window.stop() has run.)
    try { window.stop(); } catch { /* ignore */ }
    const build = () => {
      const html = document.documentElement || document.appendChild(document.createElement('html'));
      html.setAttribute('lang', 'en');
      while (html.firstChild) html.removeChild(html.firstChild); // drop whatever of Brightspace's page was parsed
      const head = document.createElement('head'), body = document.createElement('body');
      html.append(head, body);
      const meta = document.createElement('meta'); meta.setAttribute('charset', 'utf-8');
      const vp = document.createElement('meta'); vp.name = 'viewport'; vp.content = 'width=device-width,initial-scale=1';
      const title = document.createElement('title'); title.textContent = 'Lightspace';
      const icon = document.createElement('link'); icon.rel = 'icon';
      icon.href = 'data:image/svg+xml,' + encodeURIComponent(Brand.mark('', 'xmlns="http://www.w3.org/2000/svg"').replace(/currentColor/g, matchMedia('(prefers-color-scheme: dark)').matches ? '#F6F5F1' : '#16181D'));
      head.append(meta, vp, title, icon);
      const root = document.createElement('div'); root.id = 'lightspace-root'; body.appendChild(root);
      return root;
    };
    UI.mount(build());
    return;
  }
  const addLauncher = () => {
    if (document.getElementById('lightspace-launch') || !document.body) return;
    const a = document.createElement('a');
    a.id = 'lightspace-launch'; a.href = '/d2l/home?lightspace'; a.innerHTML = Brand.mark('', 'width="16" height="16" style="display:inline-block;vertical-align:-3px;margin-right:6px"') + 'Open Lightspace';
    a.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483646;padding:9px 14px;border-radius:20px;background:#0F766E;color:#fff;' +
      'font:600 13px system-ui,sans-serif;text-decoration:none;box-shadow:0 3px 12px rgba(0,0,0,.25)';
    document.body.appendChild(a);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addLauncher); else addLauncher();
})();


})();
