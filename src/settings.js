const SettingsView = (() => {
  const { esc } = Core;
  const frequencies = [
    ['visit', 'Every visit', 'Checks once per resource each visit'],
    ['stale', 'When older than 15 minutes', 'Default'],
    ['manual', 'Only on Refresh', 'You decide when to sync'],
  ];
  const keys = [['Ctrl K', 'Open Search'], ['/', 'Filter the content tree or open Search outside a course'],
    ['G then H', 'Go to Home'], ['G then C', 'Go to Calendar'], ['↑ ↓ ← →', 'Navigate the content tree or move through search results with ↑ ↓'],
    ['Enter', 'Open the selected result in Satchel'], ['Ctrl + Enter', 'Open the selected result in Brightspace'], ['Esc', 'Close Search or menus']];
  let draft = null, showReset = false, saved = false, notice = '';

  function render(vm, { syncing, synced, error }) {
    const rows = Object.keys(vm.allById).length;
    return `<div class="wrap settings-wrap">
      <header class="top"><div><div class="sub">Saved in this browser only</div><h1 class="h">Settings</h1></div></header>
      <section class="panel" aria-labelledby="settings-you"><h2 id="settings-you">You</h2>
      <form class="settings-name" data-a="settings-name">
        <label for="preferred-name">What should Satchel call you?</label>
        <input id="preferred-name" type="text" value="${esc(draft ?? vm.displayName)}" maxlength="80" placeholder="${esc(vm.brightspaceName)}" aria-describedby="settings-name-help">
        <span id="settings-name-help" class="sub">${vm.brightspaceName ? 'Brightspace name: ' + esc(vm.brightspaceName) + '. ' : ''}Leave blank to use your Brightspace name.</span>
        <div class="row-gap"><button class="btn" type="submit">Save name</button><span class="sub" role="status">${saved ? 'Saved' : ''}</span></div>
      </form></section>
      <section class="panel" aria-labelledby="settings-courses"><h2 id="settings-courses">Courses &amp; semesters</h2>
        <p class="sub">Move courses between semesters, hide courses from Satchel, or pin them to the sidebar.</p>
        ${rows ? CoursesView.renderList(vm) : '<p class="sub">No courses saved. Use Refresh to load your courses.</p>'}
        <a class="link" href="#/courses">See all ${rows} courses →</a></section>
      <section class="panel" aria-labelledby="settings-sync"><h2 id="settings-sync">Sync</h2>
        <div role="radiogroup" aria-label="Check Brightspace for changes"><div class="settings-shortcut-label">Check Brightspace for changes</div>
        ${frequencies.map(([id, label, description]) => `<label class="sync-option"><input type="radio" name="syncFrequency" value="${id}" data-a="settings-frequency" ${Data.policy === id ? 'checked' : ''}><span>${label}</span><small class="sub">${description}</small></label>`).join('')}</div>
        <div class="row-gap"><button class="btn pri" data-a="settings-sync" ${syncing ? 'disabled' : ''}>Sync everything now</button>
        <span class="sub" role="status">${syncing ? 'Syncing…' : error ? esc(error) : synced ? `Last full sync ${Kit.ago(synced.at)} · ${synced.count} courses · ${synced.seconds}s` : ''}</span></div></section>
      <section class="panel" aria-labelledby="settings-data"><h2 id="settings-data">Data on this device</h2>
        <p class="sub">Satchel saves course data in this browser so it opens quickly. File contents stay in Brightspace.</p>
        <div class="settings-actions"><span>Saved course data</span><button class="btn" data-a="settings-clear" ${syncing ? 'disabled' : ''}>Clear and re-sync</button>
        <span>Read status, Mark done, calendar additions and preferences</span><button class="btn danger" data-a="settings-reset" aria-expanded="${showReset}" ${syncing ? 'disabled' : ''}>Reset preferences</button></div>
        ${showReset ? '<div class="settings-confirm" role="group" aria-label="Confirm reset"><strong>Reset all Satchel preferences?</strong><p class="sub">Your preferred name, course organisation, saved dates and read status will be cleared.</p><div class="row-gap"><button class="btn" data-a="settings-cancel">Cancel</button><button class="btn danger" data-a="settings-confirm">Reset now</button></div></div>' : ''}
        ${notice ? `<p class="sub" role="status">${esc(notice)}</p>` : ''}</section>
      <section class="panel" aria-labelledby="settings-keys"><h2 id="settings-keys">Keyboard shortcuts</h2>
        <dl class="settings-keys">${keys.map(([key, what]) => `<dt><kbd>${esc(key)}</kbd></dt><dd>${esc(what)}</dd>`).join('')}</dl></section>
    </div>`;
  }

  const focus = (main, action) => main.querySelector('[data-a=settings-' + action + ']')?.focus();
  function onInput(el) {
    if (el.id === 'preferred-name') { draft = el.value; saved = false; }
  }

  async function onSubmit(e, refresh) {
    if (e.target.dataset.a !== 'settings-name') return;
    e.preventDefault();
    const field = e.target.querySelector('input');
    await Data.Prefs.set('displayName', field.value.trim());
    draft = null; saved = true;
    await refresh();
    document.getElementById('preferred-name')?.focus();
  }

  async function onChange(el, refresh) {
    if (el.dataset.a !== 'settings-frequency') return;
    await Data.Prefs.set('syncFrequency', el.value);
    Data.setPolicy(el.value);
    await refresh();
    document.querySelector('[name=syncFrequency]:checked')?.focus();
  }

  async function onClick(el, main, handlers) {
    const action = el.dataset.a;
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
    }
  }

  function onKey(e, main, repaint) {
    if (e.key !== 'Escape' || !showReset) return false;
    e.preventDefault();
    showReset = false;
    repaint().then(() => focus(main, 'reset'));
    return true;
  }

  return { title: 'Settings', render, onClick, onChange, onInput, onSubmit, onKey,
    leave: () => { showReset = false; saved = false; notice = ''; draft = null; } };
})();

