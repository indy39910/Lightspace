/* Satchel course view: Content (tree + preview), Announcements, Due. Needs Core, Data, Kit. */
const CourseView = (() => {
  const { esc } = Core;
  const st = { key: null, expanded: {}, sel: null, filter: '', chip: 'all', newsSel: null, dueFilter: 'all', dl: null, previewMarkup: null, focusIdx: 0 };
  let el = null, ctx = null, data = null, rendering = 0, gradeVisit = null;
  const feedbackOpen = new Set();

  // ---------- data for one course ----------
  async function load(course, vm, tab) {
    const ou = course.id;
    const gradeRead = Data.grades(ou).catch(() => null);
    const [t, n] = await Promise.all([Data.toc(ou).catch(() => null), Data.news(ou).catch(() => null)]);
    const sem = vm.sems.find((s) => s.courses.some((c) => c.id === ou));
    let dl = []; try { dl = ((await Data.deadlines(sem)).value || []).filter((d) => d.ou === ou); } catch { /* shown as empty */ }
    const seenFiles = (await Data.Prefs.get('seenFiles', {}))[ou] || null;
    const seenNews = new Set(await Data.Prefs.get('seenNews', []));
    const done = new Set(await Data.Prefs.get('doneItems', []));
    const tree = t ? t.value : null;
    const bySelection = new Map(Core.flatten(tree || []).map((node) => [selectionFor(node), node]));
    const newIds = new Set(tree && seenFiles ? Core.diffFiles(seenFiles, Core.flatten(tree, 'file')).map((f) => f.id) : []);
    const grades = tab === 'grades' ? (await gradeRead)?.value : (await Data.Cache.getRec(`grades:${ou}`))?.v;
    const seenGrades = (await Data.Prefs.get('seenGrades', {}))[ou];
    return { course, sem, grades, seenGrades, tree, bySelection, at: t ? t.at : null, news: n?.value?.slice().sort((a, b) => (b.at || '').localeCompare(a.at || '')) || [],
      deadlines: dl, newIds, seenNews, done, week1: vm.week1, today: vm.today };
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
    const fileOk = (f) => (!q || f.title.toLowerCase().includes(q)) &&
      (chip === 'all' || (chip === 'new' ? d.newIds.has(f.id) : f.kind === 'file' && Kit.family(f.ext) === chip));
    const filtering = !!q || chip !== 'all';
    const rows = [];
    const has = (n) => n.kind === 'module' ? n.children.some(has) : fileOk(n);
    const walk = (nodes, depth) => {
      for (const n of nodes) {
        if (filtering && !has(n) && !(n.kind === 'module' && q && n.title.toLowerCase().includes(q))) continue;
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
    if (d.grades?.available) {
      const count = newGradeIds(d).size;
      tabs.push(['grades', 'Grades', count ? count + ' new' : '']);
    }
    return `<header class="ch">
      <div class="ch-top"><div><div class="sub"><a href="#/">Home</a> › ${esc(d.sem ? d.sem.label : '')} › ${esc(c.code)}</div>
        <h1 class="h ch-title"><span class="dot" style="background:${c.color};width:12px;height:12px" aria-hidden="true"></span>${esc(c.name)}</h1></div>
        <div class="row-gap"><span class="sub">${d.at ? `Synced ${Kit.ago(d.at)}` : ''}</span>
          <a class="btn" href="#/course/${c.id}/content/m:root">Download files…</a>
          <a class="btn ghost" href="${esc(Kit.safeHref(`/d2l/home/${c.id}`))}" target="_blank" rel="noopener">Open in Brightspace ↗</a></div></div>
      <nav class="tabs" aria-label="Course sections">${tabs.map(([k, l, n]) => `<a href="#/course/${c.id}/${k}" aria-current="${tab === k ? 'page' : 'false'}" class="${tab === k ? 'on' : ''}">${l}${n ? `<span class="pill ${k === 'due' ? 'warn' : k === 'grades' ? 'ok' : ''}">${n}</span>` : ''}</a>`).join('')}</nav>
    </header>`;
  }

  // ---------- content tab ----------
  function treeHTML(d) {
    if (!d.tree) return `<p class="empty">Couldn't read this course's content.</p>`;
    const rows = visibleRows(d);
    if (!rows.length) return `<p class="empty">Nothing matches.</p>`;
    st.rows = rows;
    return rows.map((r, i) => {
      const n = r.n, pad = 8 + r.depth * 18, sel = st.sel === selectionFor(n);
      if (n.kind === 'module') {
        const pill = r.current ? '<span class="pill warn">This week</span>' : r.next ? '<span class="pill">Next</span>' : '';
        return `<button class="tr${sel ? ' sel' : ''}" role="treeitem" aria-level="${r.depth + 1}" aria-expanded="${r.open}" aria-selected="${sel}" data-a="c-mod" data-id="${n.id}" data-i="${i}" tabindex="${i === st.focusIdx ? 0 : -1}" style="padding-left:${pad}px">
          <span class="chev" aria-hidden="true">${r.open ? '▾' : '▸'}</span><span class="tt"><b>${esc(Kit.cleanTitle(n.title))}</b>${n.start && n.end ? `<small>${esc(Kit.range(n.start, n.end))}</small>` : ''}</span>${pill}</button>`;
      }
      if (n.kind === 'link') return `<a class="tr" role="treeitem" aria-level="${r.depth + 1}" href="${esc(Kit.safeHref(n.href))}" target="_blank" rel="noopener" data-i="${i}" tabindex="${i === st.focusIdx ? 0 : -1}" style="padding-left:${pad + 18}px">
          <span class="ext" style="color:#5B616E;background:#EEECE6">↗</span><span class="tt">${esc(n.title)}</span><span class="pill">Brightspace</span></a>`;
      return `<button class="tr${sel ? ' sel' : ''}" role="treeitem" aria-level="${r.depth + 1}" aria-selected="${sel}" data-a="c-file" data-id="${n.id}" data-i="${i}" tabindex="${i === st.focusIdx ? 0 : -1}" style="padding-left:${pad + 18}px">
        ${Kit.extBadge(n.ext)}<span class="tt">${esc(n.title)}</span>${r.isNew ? '<span class="pill ok">New</span>' : ''}</button>`;
    }).join('');
  }

  function contentShell(d) {
    const chips = [['all', 'All'], ['pdf', 'PDFs'], ['sheet', 'Spreadsheets'], ['slides', 'Slides'], ['new', `New${d.newIds.size ? ` (${d.newIds.size})` : ''}`]];
    return `<div class="cv">
      <section class="tree-pane" aria-label="Course content">
        <label class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input id="c-filter" type="text" placeholder="Filter this course  ( / )" aria-label="Filter this course" value="${esc(st.filter)}"></label>
        <div class="chips" role="group" aria-label="Show">${chips.map(([k, l]) => `<button class="chip-b${st.chip === k ? ' on' : ''}" aria-pressed="${st.chip === k}" data-a="c-chip" data-k="${k}">${esc(l)}</button>`).join('')}</div>
        <div id="c-tree" class="tree" role="tree" aria-label="Modules">${treeHTML(d)}</div>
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
    if (!st.sel) return `<p class="empty">Pick a file on the left.</p>`;
    const isModule = st.sel.startsWith('m:'), id = st.sel.slice(2);
    const item = isModule && id === 'root' && d.tree
      ? { title: 'All of ' + d.course.name, children: d.tree, path: [], root: true } : selected;
    if (!item) {
      const topicHref = !isModule && /^\d+$/.test(id) ? Kit.safeHref(`/d2l/le/content/${d.course.id}/viewContent/${id}/View`) : '#';
      const message = !d.tree ? 'Course content is unavailable.' : isModule
        ? 'This module isn’t in the saved course content.' : 'This file isn’t in the saved course content.';
      return `<div class="pv-head"><div><p>${message}</p><p class="sub" role="status" data-content-refresh-status></p></div>
        <div class="row-gap"><button class="btn" data-a="c-refresh-content">Refresh course content</button>
        ${topicHref !== '#' ? `<a class="btn" href="${esc(topicHref)}" target="_blank" rel="noopener">Open in Brightspace</a>` : ''}</div></div>`;
    }
    if (isModule) {
      const mod = item;
      const files = Core.flatten(mod.children, 'file'), links = Core.flatten(mod.children, 'link');
      const dl = st.dl && st.dl.key === st.sel ? st.dl : null;
      return `<div class="pv-head"><div><div class="sub">${esc(mod.root ? d.course.code : mod.path.map(Kit.cleanTitle).join(' › ') || d.course.code)}</div>
          <h2 class="h pv-title">${esc(mod.root ? mod.title : Kit.cleanTitle(mod.title))}</h2>
          <div class="sub">${mod.start && mod.end ? esc(Kit.range(mod.start, mod.end)) + ' · ' : ''}${files.length} file${files.length === 1 ? '' : 's'}${links.length ? ` · ${links.length} link${links.length === 1 ? '' : 's'} to Brightspace` : ''}</div></div>
        <div class="row-gap">${files.length ? `<button class="btn pri" data-a="c-zip" ${dl ? 'disabled' : ''}>Download as ZIP</button>${Kit.canPickFolder() ? `<button class="btn" data-a="c-folder" ${dl ? 'disabled' : ''}>Save to folder…</button>` : ''}` : ''}</div></div>
        ${dl ? `<div class="dlbar"><div class="bar"><i style="width:${Math.round(100 * dl.done / Math.max(1, dl.total))}%"></i></div><span class="sub">${esc(dl.msg)}</span></div>` : ''}
        <div class="mod-list">${files.map((f) => `<button class="file hov" data-a="c-file" data-id="${f.id}">${Kit.extBadge(f.ext)}<span style="min-width:0;flex:1"><span class="n">${esc(f.title)}</span>${f.path.length > mod.path.length + 1 ? `<small>${esc(Kit.cleanTitle(f.path[f.path.length - 1]))}</small>` : ''}</span>${d.newIds.has(f.id) ? '<span class="pill ok">New</span>' : ''}</button>`).join('')}
        ${links.map((l) => `<a class="file hov" href="${esc(Kit.safeHref(l.href))}" target="_blank" rel="noopener"><span class="ext" style="color:#5B616E;background:#EEECE6">↗</span><span style="min-width:0;flex:1"><span class="n">${esc(l.title)}</span><small>Opens in Brightspace</small></span></a>`).join('')}
        ${!files.length && !links.length ? '<p class="empty">This module is empty.</p>' : ''}</div>`;
    }
    const f = item;
    if (f.kind === 'link') return `<p class="empty">This item opens in Brightspace. <a href="${esc(Kit.safeHref(f.href))}" target="_blank" rel="noopener">Open ↗</a></p>`;
    const url = Kit.fileUrl(f), kind = Kit.previewKind(f.ext);
    const head = `<div class="pv-head"><div style="min-width:0"><div class="sub">${esc(f.path.map(Kit.cleanTitle).join(' › '))}</div><h2 class="h pv-title">${esc(f.title)}</h2>
        <div class="sub">${f.modified ? `Updated ${esc(Core.fmtDay(Core.dayKey(f.modified)))}` : ''}</div></div>
      <div class="row-gap"><a class="btn pri" href="${esc(url)}" download>Download</a><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open in new tab</a></div></div>`;
    if (kind === 'pdf' || kind === 'page') return head + `<iframe class="pv-frame" src="${esc(url)}" title="${esc(f.title)}"></iframe>`;
    if (kind === 'image') return head + `<div class="pv-box"><img src="${esc(url)}" alt="${esc(f.title)}" style="max-width:100%;max-height:100%"></div>`;
    if (kind === 'media') return head + `<div class="pv-box"><video src="${esc(url)}" controls style="max-width:100%;max-height:100%"></video></div>`;
    if (kind === 'text') return head + `<div class="pv-box text" id="c-text"><span class="sub">Loading…</span></div>`;
    return head + `<div class="pv-box none">${Kit.extBadge(f.ext)}<b>No preview for ${esc((f.ext || 'this').toUpperCase())} files</b><span class="sub">Download it and open it in the right app.</span></div>`;
  }

  async function fillText(f) {
    const box = el.querySelector('#c-text'); if (!box) return;
    try {
      const r = await fetch(Kit.fileUrl(f), { credentials: 'include' }); const txt = (await r.text()).slice(0, 200000);
      if (f.ext === 'csv') {
        const rows = txt.split(/\r?\n/).filter(Boolean).slice(0, 200).map((l) => l.split(','));
        box.innerHTML = `<table class="csv">${rows.map((r, i) => `<tr>${r.map((c) => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</table>${txt.split(/\r?\n/).length > 201 ? '<p class="note">First 200 rows.</p>' : ''}`;
      } else { const pre = document.createElement('pre'); pre.textContent = txt; box.textContent = ''; box.appendChild(pre); }
    } catch (e) { box.textContent = `Couldn't load the file (${e.message}).`; }
  }

  function paintPreview(d, force) {
    const box = el.querySelector('#c-preview'); if (!box) return;
    const selected = d.bySelection.get(st.sel);
    const markup = previewHTML(d, selected);
    if (!force && markup === st.previewMarkup) return; // keep an unchanged PDF iframe alive
    st.previewMarkup = markup; box.innerHTML = markup;
    if (selected?.kind === 'file' && Kit.previewKind(selected.ext) === 'text') fillText(selected);
  }
  function paintTree(d) { const t = el.querySelector('#c-tree'); if (t) t.innerHTML = treeHTML(d); }

  // ---------- announcements tab ----------
  function newsHTML(d) {
    if (!d.news.length) return `<p class="empty" style="padding:24px">No announcements in this course.</p>`;
    const sel = d.news.find((n) => String(n.id) === String(st.newsSel)) || d.news[0];
    st.newsSel = sel.id;
    return `<div class="cv"><section class="tree-pane" aria-label="Announcement list">${d.news.map((n) => { const unseen = !d.seenNews.has(n.id);
      return `<button class="ann hov${n.id === sel.id ? ' sel' : ''}" data-a="c-news" data-id="${n.id}" aria-current="${n.id === sel.id}"><span class="u" role="img" aria-label="${unseen ? 'Unread' : 'Seen'}" style="background:${unseen ? 'var(--acc)' : 'var(--ctl)'}"></span>
        <span style="min-width:0;flex:1"><span style="display:flex;justify-content:space-between;gap:8px"><span style="font-weight:${unseen ? 600 : 500}">${esc(n.title)}</span><small class="sub" style="flex:none">${esc(Core.fmtDay(Core.dayKey(n.at)))}</small></span>
        <span class="pv">${esc(n.text.slice(0, 180))}</span></span></button>`; }).join('')}</section>
      <article class="preview-pane reader" aria-label="Announcement"><div class="pv-head"><div><div class="sub">${esc(d.course.name)} · ${esc(Core.fmtDay(Core.dayKey(sel.at)))}</div><h2 class="h pv-title">${esc(sel.title)}</h2></div>
        <div class="row-gap"><a class="btn ghost" href="${esc(Kit.safeHref(sel.href))}" target="_blank" rel="noopener">Open in Brightspace ↗</a></div></div>
        <div class="ann-html" id="c-ann"></div>
        ${sel.files && sel.files.length ? `<div class="note">${sel.files.length} attachment${sel.files.length > 1 ? 's' : ''}: ${sel.files.map((x) => esc(x.name)).join(', ')}. Open the announcement in Brightspace to download ${sel.files.length > 1 ? 'them' : 'it'}.</div>` : ''}</article></div>`;
  }

  // ---------- due tab ----------
  const doneKey = (x) => `${x.ou}|${x.title}|${x.day}`;
  function dueHTML(d) {
    const g = Core.groupDeadlines(d.deadlines, d.today, { horizon: 14 });
    const pastAll = d.deadlines.filter((x) => x.day < d.today).reverse();
    const row = (x) => {
      const when = x.role === 'window' ? `${Core.timeSGT(x.opensAt)}–${Core.timeSGT(x.at)}` : Core.timeSGT(x.at);
      const what = x.role === 'window' ? 'Quiz window' : x.role === 'opens' ? 'Opens' : x.role === 'closes' ? 'Closes' : x.kind === 'quiz' ? 'Quiz due' : 'Due';
      const done = d.done.has(doneKey(x));
      const status = x.kind === 'assignment' && x.statusKnown ? (x.submitted ? '<span class="chip ok">Submitted ✓</span>' : '<span class="chip warn">Not submitted</span>')
        : `<button class="btn sm${done ? ' done' : ''}" data-a="c-done" data-k="${esc(doneKey(x))}" aria-pressed="${done}">${done ? 'Done ✓' : 'Mark done'}</button>`;
      return `<div class="due-row"><div class="date"><span>${esc(Core.fmtDay(x.day).split(' ')[2])}</span><b class="h">${esc(Core.fmtDay(x.day).split(' ')[1])}</b></div>
        <div style="min-width:0"><div class="tt">${esc(x.title)}</div><div class="sub">${esc(what)} · ${esc(when)} · ${esc(Core.relDays(d.today, x.day))}</div></div>
        <div class="row-gap">${status}<a class="link" href="${esc(Kit.safeHref(x.href))}" target="_blank" rel="noopener">Open ↗</a></div></div>`;
    };
    const block = (label, items, cls) => `<section class="panel"><h2 class="lbl ${cls || ''}">${label} <span class="sub">· ${items.length}</span></h2>${items.length ? items.map(row).join('') : '<p class="empty">Nothing here.</p>'}</section>`;
    return `<div class="due-wrap">${g.past.length ? block('Past due date · not submitted', g.past, 'bad') : ''}${block('This week', g.week, 'warn')}${g.soon.length || !g.later.length ? block('Next 14 days', g.soon) : ''}${g.later.length ? block('Later', g.later) : ''}
      ${pastAll.length ? `<details class="panel"><summary class="lbl">Earlier this semester · ${pastAll.length}</summary>${pastAll.map(row).join('')}</details>` : ''}
      <p class="note">Dates come from this course's assignment folders, quiz windows and calendar events. "Submitted" shows when Brightspace reports it; "Mark done" is a note for yourself, saved on this device.</p></div>`;
  }

  // ---------- render ----------
  function newGradeIds(d) {
    const baseline = gradeVisit?.ou === d.course.id ? gradeVisit.baseline : d.seenGrades;
    return new Set(baseline ? d.grades.rows.filter((g) => !baseline.includes(g.id)).map((g) => g.id) : []);
  }

  function gradesHTML(d) {
    const g = d.grades;
    if (!g?.available) return '<div class="grades-wrap"><section class="panel"><h2>Grades aren’t available here</h2><p class="sub">Open the course in Brightspace to check its gradebook.</p></section></div>';
    const newIds = newGradeIds(d);
    const visible = [['points', 'Points'], ['weight', 'Weights']].filter(([key]) => g.rows.some((row) => row[key]));
    const rows = g.rows.map((row) => {
      const key = `${d.course.id}:${row.id}`;
      const open = feedbackOpen.has(key), hasFeedback = row.feedback.html || row.feedback.text;
      const date = Number.isFinite(Date.parse(row.released)) ? Core.fmtDay(Core.dayKey(row.released)) : '—';
      return `<tr><td><strong>${esc(row.title)}</strong>${newIds.has(row.id) ? ' <span class="pill ok">New</span>' : ''}
        ${row.category ? `<small>${esc(row.category)}</small>` : ''}</td><td class="sub">${esc(date)}</td>
        <td><strong>${esc(row.displayed ?? '—')}</strong>${row.points && String(row.displayed).replace(/\s/g, '') !== row.points.join('/') ? `<small>Points ${esc(row.points.join(' / '))}</small>` : ''}
        ${row.weight ? `<small>Weight ${esc(row.weight.join(' / '))}</small>` : ''}</td>
        <td>${hasFeedback ? `<button class="btn" data-a="c-feedback" data-id="${esc(row.id)}" aria-expanded="${open}">Feedback</button>` : ''}</td></tr>
        ${hasFeedback ? `<tr class="grade-feedback" ${open ? '' : 'hidden'}><td colspan="4"><div><h3 class="lbl">From your lecturer</h3><div data-grade-feedback="${esc(row.id)}"></div></div></td></tr>` : ''}`;
    }).join('');
    return `<div class="grades-wrap"><div class="grades-summary">
      <section class="panel"><h2 class="lbl">Released</h2><strong class="grades-count">${g.rows.length} <span class="sub">${g.rows.length === 1 ? 'item' : 'items'}</span></strong><div class="sub">More appear as your lecturers release them</div></section>
      <section class="panel"><h2 class="lbl">Final grade</h2><strong class="grades-final">${esc(g.final ?? 'Not released')}</strong><div class="sub">Shows here once Brightspace releases it</div></section>
      <section class="panel"><h2 class="lbl">What this course shows</h2><p>Grades as Brightspace displays them.<br>${visible.length ? esc(visible.map(([, label]) => label).join(' and ') + ' appear for items that allow them.') : 'Points and weights are hidden by the course.'}</p></section>
      </div>${g.rows.length || g.more ? `<section class="grades-table" aria-label="Released grades"><table>
      <thead><tr><th scope="col">Item</th><th scope="col">Released</th><th scope="col">Grade</th><th scope="col">Feedback</th></tr></thead>
      <tbody>${rows}${g.more ? `<tr><td colspan="4" class="sub">${g.more} more grade ${g.more === 1 ? 'item is' : 'items are'} set up in this course. Each one shows up here when it’s released.</td></tr>` : ''}</tbody></table></section>` : ''}
      ${g.rows.length ? '' : '<section class="panel grades-empty"><h2>No grades released yet</h2><p class="sub">Grades appear here as Brightspace releases them. You’ll see a New badge on this tab when that happens.</p></section>'}</div>`;
  }

  async function render(main, vm, c) {
    el = main; ctx = c;
    const route = c.route, ticket = ++rendering;
    const course = vm.allById[route.ou];
    if (!course) { el.innerHTML = `<div class="wrap"><p class="empty">That course isn't in your enrolments.</p><a href="#/">Back to Home</a></div>`; return; }
    const d = await load(course, vm, route.tab);
    if (ticket !== rendering || c.route !== route) return;
    const previous = data;
    data = d;
    const tab = route.tab, key = `${course.id}|${tab}`;
    if (tab !== 'grades') gradeVisit = null;
    if (tab === 'content') {
      const want = c.route.sel || st.sel && st.key === key && st.sel || defaultSel(d);
      const selected = d.bySelection.get(want);
      const newlyOpened = want !== st.sel || st.key !== key || (selected && !previous?.bySelection.has(want));
      st.sel = want;
      if (newlyOpened) revealSel(d, selected);
      if (st.key !== key || !el.querySelector('#c-tree')) {
        el.innerHTML = header(d) + contentShell(d); st.key = key; st.previewMarkup = null;
      } else {
        const h = el.querySelector('.ch'); if (h) h.outerHTML = header(d);
        paintTree(d);
      }
      paintPreview(d);
      if (newlyOpened && selected?.kind === 'file') markFileSeen(d, selected);
    } else if (tab === 'news') {
      if (c.route.sel) st.newsSel = c.route.sel;
      el.innerHTML = header(d) + newsHTML(d); st.key = key;
      const sel = d.news.find((n) => String(n.id) === String(st.newsSel));
      const box = el.querySelector('#c-ann'); if (sel && box) { sel.html ? Kit.sanitizeInto(box, sel.html) : (box.textContent = sel.text); markNewsSeen(sel.id); }
    } else if (tab === 'grades') {
      if (d.grades?.available && gradeVisit?.ou !== course.id) {
        gradeVisit = { ou: course.id, baseline: d.seenGrades || d.grades.rows.map((g) => g.id) };
      }
      el.innerHTML = header(d) + gradesHTML(d); st.key = key;
      if (d.grades?.available) {
        const byId = new Map(d.grades.rows.map((g) => [g.id, g]));
        for (const box of el.querySelectorAll('[data-grade-feedback]')) {
          const { html, text } = byId.get(box.dataset.gradeFeedback).feedback;
          if (html) Kit.sanitizeInto(box, html); else box.textContent = text;
        }
        const ids = [...new Set([...(d.seenGrades || []), ...byId.keys()])];
        if (!d.seenGrades || ids.length !== d.seenGrades.length) {
          const seen = await Data.Prefs.get('seenGrades', {});
          await Data.Prefs.set('seenGrades', { ...seen, [course.id]: ids });
        }
      }
    } else {
      el.innerHTML = header(d) + dueHTML(d); st.key = key;
    }
  }

  async function markFileSeen(d, file) {
    if (!d.newIds.has(file.id)) return;
    const idx = await Data.Prefs.get('seenFiles', {});
    if (idx[d.course.id]) { idx[d.course.id][file.id] = file.modified || ''; await Data.Prefs.set('seenFiles', idx); }
  }
  async function markNewsSeen(id) {
    const seen = await Data.Prefs.get('seenNews', []); if (!seen.includes(id)) { seen.push(id); await Data.Prefs.set('seenNews', seen); ctx.refresh(); }
  }

  // ---------- downloads ----------
  async function download(mode) {
    const d = data, sel = st.sel; if (!d || !sel || !sel.startsWith('m:')) return;
    const mod = sel === 'm:root' ? { title: d.course.name, children: d.tree, path: [], root: true } : d.bySelection.get(sel);
    if (!mod?.children) return;
    const files = Core.flatten(mod.children, 'file'); if (!files.length) return;
    const base = mod.root ? [] : [...mod.path, mod.title];
    const label = Kit.safeName(`${d.course.code} ${mod.root ? d.course.name : Kit.cleanTitle(mod.title)}`);
    let dir = null;
    if (mode === 'folder') { try { dir = await (await window.showDirectoryPicker({ mode: 'readwrite' })).getDirectoryHandle(label, { create: true }); } catch { return; } }
    st.dl = { key: sel, done: 0, total: files.length, msg: `Downloading ${files.length} files…` }; paintPreview(d);
    const entries = []; let fail = 0, skipped = 0, i = 0;
    const worker = async () => {
      while (i < files.length) {
        const f = files[i++], path = Kit.filePath(f, base);
        try {
          if (dir && await Kit.existsIn(dir, path)) skipped++;
          else { const bytes = await Kit.fetchFile(f); if (dir) await Kit.writeIn(dir, path, bytes); else entries.push({ name: `${label}/${path}`, data: bytes }); }
        } catch { fail++; }
        st.dl.done++; st.dl.msg = `${st.dl.done} of ${files.length}${fail ? ` · ${fail} failed` : ''}`; paintPreview(d);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (!dir) { entries.sort((a, b) => a.name.localeCompare(b.name)); Kit.saveBlob(Kit.makeZip(entries), `${label}.zip`); }
    st.dl.msg = `Done: ${files.length - fail - skipped} saved${skipped ? `, ${skipped} already there` : ''}${fail ? `, ${fail} failed` : ''}.`; paintPreview(d, true);
    setTimeout(() => { if (st.dl && st.dl.key === sel) { st.dl = null; paintPreview(d, true); } }, 6000);
  }

  // ---------- events (forwarded from the shell) ----------
  async function onClick(e) {
    const t = e.target.closest('[data-a]'); if (!t || !data) return false;
    const a = t.dataset.a, d = data, ou = d.course.id;
    if (a === 'c-mod') {
      const id = t.dataset.id, ex = expandedSet(ou), wasSel = st.sel === 'm:' + id;
      if (wasSel || !ex.has(id)) { ex.has(id) && wasSel ? ex.delete(id) : ex.add(id); }
      st.focusIdx = Number(t.dataset.i) || 0;
      ctx.navigate(`#/course/${ou}/content/m:${id}`); return true;
    }
    if (a === 'c-file') { st.focusIdx = Number(t.dataset.i) || st.focusIdx; ctx.navigate(`#/course/${ou}/content/f:${t.dataset.id}`); return true; }
    if (a === 'c-refresh-content') {
      const selection = st.sel;
      const status = t.closest('#c-preview').querySelector('[data-content-refresh-status]');
      t.disabled = true; status.textContent = 'Refreshing…';
      try {
        const { value } = await Data.toc(ou, { force: true });
        const found = value && (selection === 'm:root' || Core.flatten(value).some((node) => selectionFor(node) === selection));
        if (found) ctx.refresh();
        else status.textContent = value ? 'The item is still missing from the latest course content.' : 'Couldn’t refresh course content.';
      } catch { status.textContent = 'Couldn’t refresh course content.'; }
      finally { t.disabled = false; }
      return true;
    }
    if (a === 'c-chip') { st.chip = t.dataset.k; paintTree(d); const c = el.querySelector('.chips'); if (c) c.outerHTML = contentShell(d).match(/<div class="chips"[\s\S]*?<\/div>/)[0]; return true; }
    if (a === 'c-zip') { download('zip'); return true; }
    if (a === 'c-folder') { download('folder'); return true; }
    if (a === 'c-news') { ctx.navigate(`#/course/${ou}/news/${t.dataset.id}`); return true; }
    if (a === 'c-feedback') {
      const key = `${ou}:${t.dataset.id}`;
      const open = !feedbackOpen.has(key);
      if (open) feedbackOpen.add(key); else feedbackOpen.delete(key);
      t.setAttribute('aria-expanded', String(open));
      t.closest('tr').nextElementSibling.hidden = !open;
      return true;
    }
    if (a === 'c-done') {
      const k = t.dataset.k, done = await Data.Prefs.get('doneItems', []), i = done.indexOf(k);
      i >= 0 ? done.splice(i, 1) : done.push(k); await Data.Prefs.set('doneItems', done); ctx.refresh(); return true;
    }
    return false;
  }

  function onInput(e) {
    if (e.target.id !== 'c-filter' || !data) return false;
    st.filter = e.target.value; st.focusIdx = 0; paintTree(data); return true;
  }

  /** Tree keyboard navigation and "/" to filter */
  function onKey(e) {
    if (!data || ctx.route.tab !== 'content') return false;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
    if (e.key === '/' && !typing) { const f = el.querySelector('#c-filter'); if (f) { e.preventDefault(); f.focus(); f.select(); } return true; }
    if (e.key === 'Escape' && typing && document.activeElement.id === 'c-filter') { document.activeElement.blur(); return true; }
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

