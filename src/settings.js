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

