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
