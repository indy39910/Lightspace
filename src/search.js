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
