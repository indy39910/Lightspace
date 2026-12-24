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

