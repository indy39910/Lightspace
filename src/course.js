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
    const feedback = d.feedbackCounts.items + d.feedbackCounts.more;
    if (d.grades?.available || feedback) {
      const count = feedback || newGradeIds(d).size;
      tabs.push(['grades', 'Grades', count ? count + ' new' : '']);
    }
    return `<header class="ch">
      <div class="ch-top"><div><nav class="breadcrumb sub" aria-label="Breadcrumb"><ol><li><a class="link" href="#/">Home</a></li>${d.sem ? `<li>${esc(d.sem.label)}</li>` : ''}<li aria-current="page">${esc(c.code)}</li></ol></nav>
        <h1 class="h ch-title"><span class="dot" style="background:${c.color};width:12px;height:12px" aria-hidden="true"></span>${esc(c.name)}</h1></div>
        <div class="row-gap">${d.at && Date.now() - d.at > 15 * 60 * 1000 ? `<span class="sub">Synced ${Kit.ago(d.at)}</span>` : ''}
          <details class="course-download"><summary class="btn" id="course-download">Download… <span aria-hidden="true">▾</span></summary><div class="menu">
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
          <span class="chev" aria-hidden="true">${r.open ? '▾' : '▸'}</span><span class="tt"><b>${esc(Kit.cleanTitle(n.title))}</b>${n.start && n.end ? `<small>${esc(Kit.range(n.start, n.end))}</small>` : ''}</span>${pill}</button>`;
      }
      if (n.kind === 'link') return `<a class="tr" role="treeitem" ${positionAttrs} href="${esc(Kit.safeHref(n.href))}" target="_blank" rel="noopener" data-i="${i}" tabindex="${i === st.focusIdx ? 0 : -1}" style="padding-left:${pad + 18}px">
          ${Kit.linkBadge}<span class="tt"><span>${esc(n.title)}</span></span><span class="pill">Brightspace</span>${Kit.blankNote}</a>`;
      return `<button class="tr${sel ? ' sel' : ''}" role="treeitem" ${positionAttrs} aria-selected="${sel}" data-a="c-file" data-id="${esc(n.id)}" data-i="${i}" tabindex="${i === st.focusIdx ? 0 : -1}" style="padding-left:${pad + 18}px">
        ${Kit.extBadge(n.ext)}<span class="tt"><span>${esc(n.title)}</span></span>${r.isNew ? '<span class="pill ok">New</span>' : ''}</button>`;
    }).join('');
  }

  const treeMessage = (d) => !d.tree ? "Couldn't read this course's content." : !d.tree.length ? 'No content in this course yet.' : st.rows.length ? '' : 'Nothing matches.';

  function contentShell(d) {
    const chips = [['all', 'All'], ['pdf', 'PDFs'], ['sheet', 'Sheets'], ['slides', 'Slides'], ['new', `New${d.newIds.size ? ` (${d.newIds.size})` : ''}`]];
    return `<div class="cv">
      <section class="tree-pane" aria-label="Course content">
        <label class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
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
      const message = !d.tree ? "Brightspace didn't return this course's content." : isModule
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
        <div class="sub">${f.modified ? `Updated ${esc(Core.fmtDay(Core.dayKey(f.modified)))}` : ''}</div></div>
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
    } catch (e) { box.textContent = e.status === 401 ? 'Sign in to Brightspace again to see this file.' : "Couldn't load this file. Try Open in new tab."; }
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
    if (!d.news.length) return `<p class="empty" style="padding:24px 28px">${d.newsMissing ? "Couldn't load this course's announcements. Use Refresh to try again." : 'No announcements in this course.'}</p>`;
    const sel = d.news.find((n) => String(n.id) === String(st.newsSel)) || d.news[0];
    st.newsSel = sel.id;
    return `<div class="cv"><section class="tree-pane" aria-label="Announcement list">${d.news.map((n) => { const unseen = !d.seenNews.has(n.id);
      return `<button class="ann hov${n.id === sel.id ? ' sel' : ''}" data-a="c-news" data-id="${esc(n.id)}" aria-current="${n.id === sel.id}"><span class="u ${unseen ? 'unread' : 'seen'}" role="img" aria-label="${unseen ? 'Unread' : 'Seen'}"></span>
        <span style="min-width:0;flex:1"><span style="display:flex;justify-content:space-between;gap:8px"><span style="font-weight:${unseen ? 600 : 500}">${esc(n.title)}</span><small class="sub" style="flex:none">${esc(Core.fmtDay(Core.dayKey(n.at)))}</small></span>
        <span class="pv">${esc(Kit.preview(n.text))}</span></span></button>`; }).join('')}</section>
      <article class="preview-pane reader" aria-label="Announcement"><div class="pv-head"><div><div class="sub">${esc(d.course.name)} · ${esc(Core.fmtDay(Core.dayKey(sel.at)))}</div><h2 class="h pv-title">${esc(sel.title)}</h2></div>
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
      const when = Core.dueTime(x);
      const what = x.role === 'window' ? 'Quiz window' : x.role === 'opens' ? 'Opens' : x.role === 'closes' ? 'Closes' : x.kind === 'quiz' ? 'Quiz due' : 'Due';
      const key = doneKey(x), done = d.done.has(key);
      const status = x.kind === 'assignment' && x.statusKnown ? (x.submitted ? '<span class="chip ok">Submitted ✓</span>' : '<span class="chip warn">Not submitted</span>')
        : `<button class="btn sm${done ? ' done' : ''}" data-a="c-done" data-k="${esc(doneKey(x))}" aria-pressed="${done}" aria-label="${done ? 'Done' : 'Mark done'}: ${esc(x.title)}">${done ? 'Done ✓' : 'Mark done'}</button>`;
      const hasFeedback = x.kind === 'assignment' && x.hasFeedback;
      const open = hasFeedback && assignmentFeedbackOpen.has(key);
      const id = hasFeedback ? `due-feedback-${++nextFeedbackId}` : '';
      const feedback = hasFeedback ? `<button class="btn" data-a="c-feedback" data-k="${esc(key)}" data-id="${id}"
        aria-label="Feedback for ${esc(x.title)}" aria-controls="${id}" aria-expanded="${open}">Feedback</button>` : '';
      const detail = hasFeedback ? `<div class="feedback-detail" id="${id}"${open ? '' : ' hidden'}>
        ${open && (x.feedbackHtml || x.feedbackText) ? `<div data-due-feedback="${esc(key)}"></div>` : '<p class="sub">No written feedback is available here.</p>'}</div>` : '';
      return `<div class="due-row"><div class="date"><span>${esc(Core.fmtDay(x.day).split(' ')[2])}</span><b class="h">${esc(Core.fmtDay(x.day).split(' ')[1])}</b></div>
        <div style="min-width:0"><div class="tt">${esc(x.title)}${hasFeedback && !d.seenFeedback.has(key) ? ' <span class="pill ok">New</span>' : ''}</div><div class="sub">${esc(what)} · ${esc(when)} · ${esc(Core.relDays(d.today, x.day))}</div>${feedback}</div>
        <div class="due-actions">${status}<a class="link" href="${esc(Kit.safeHref(x.href))}" target="_blank" rel="noopener" aria-label="Open ${esc(x.title)} in Brightspace">Open ${Kit.outGlyph}${Kit.blankNote}</a></div>
        ${detail}</div>`;
    };
    const block = (label, items, cls) => !items.length ? '' : `<section class="due-group"><h2 class="lbl ${cls || ''}">${label} <span class="sub">· ${items.length}</span></h2>${items.map(row).join('')}</section>`;
    if (d.dueMissing) return `<div class="course-inner due-wrap"><div class="panel"><p class="empty">Couldn't load this course's dates. Use Refresh to try again.</p></div></div>`;
    return `<div class="course-inner due-wrap">${d.datesIncomplete ? `<p class="banner" role="status">${Kit.INCOMPLETE}</p>` : ''}<div class="panel">${block('Past due date · not submitted', g.past, 'bad')}${block('This week', g.week, 'warn')}${block('Next 14 days', g.soon)}${block('Later', g.later)}${g.past.length + g.week.length + g.soon.length + g.later.length ? '' : '<p class="empty">Nothing due. Dates your lecturer adds in Brightspace show up here.</p>'}</div>
      ${pastAll.length ? `<details class="panel" data-earlier${earlierOpen ? ' open' : ''}><summary class="lbl">Earlier this semester · ${pastAll.length}</summary>${pastAll.map(row).join('')}</details>` : ''}
      ${d.feedbackCounts.more ? `<div class="panel"><a class="link" href="${esc(Kit.safeHref(d.course.homeUrl))}" target="_blank" rel="noopener">${d.feedbackCounts.more} more in Brightspace ${Kit.outGlyph}${Kit.blankNote}</a>
        <p class="note">Brightspace still counts feedback as unread until you open it there.</p></div>` : ''}
      <p class="note">Dates come from this course's assignment folders, quiz windows and calendar events. "Submitted" shows when Brightspace reports it; "Mark done" is a note for yourself, saved on this device.</p></div>`;
  }

  // ---------- render ----------
  function newGradeIds(d) {
    const baseline = gradeVisit?.ou === d.course.id ? gradeVisit.baseline : d.seenGrades;
    return new Set(baseline ? d.grades.rows.filter((g) => !baseline.includes(g.id)).map((g) => g.id) : []);
  }

  function gradesHTML(d) {
    const g = d.grades;
    if (!g?.available) return `<div class="course-inner grades-wrap"><section class="panel"><h2>${d.gradesMissing ? "Couldn't load grades" : "Grades aren't available here"}</h2><p class="sub">${d.gradesMissing ? 'Use Refresh to try again, or open' : 'Open'} the course in Brightspace to check its gradebook.</p></section></div>`;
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
      const [title, text] = vm.noCoursesSaved ? ["Couldn't load this course", "Your courses aren't saved yet, and Brightspace didn't answer."] : ['Course unavailable', "That course isn't in your enrolments."];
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

