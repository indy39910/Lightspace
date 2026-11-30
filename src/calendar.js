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
  const latestAdditions = new Map();

  const monthOf = (day) => day.slice(0, 7) + '-01';
  const startDay = (item) => item.start || (item.opensAt ? Core.dayKey(item.opensAt) : item.day || Core.dayKey(item.at));
  const itemType = (d) => d.sourceNewsId != null ? 'announcement' : d.role === 'due' ? 'deadline' : 'window';
  const itemTime = (d) => {
    if (d.sourceNewsId != null) return d.start === d.end ? fmtDay(d.start) : Kit.range(d.start, d.end);
    if (d.allDay) return 'All day';
    if (d.opensAt) return timeSGT(d.opensAt) + '–' + timeSGT(d.at);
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
    const title = href ? `<a href="${esc(href)}"${attrs}>${esc(item.title)}</a>` : esc(item.title);
    return `<div class="cal-event">${dot(item)}<div><strong>${title}</strong>${showCourse ? `<small>${esc(item.course)} · ${itemType(item) === 'announcement' ? 'From announcement' : itemType(item) === 'window' ? 'Quiz window' : 'Deadline'}</small>` : ''}
      <small class="cal-time">${esc(itemTime(item))}</small></div></div>`;
  }

  function monthHTML(first, last, items, vm) {
    let rows = '';
    for (let monday = first; monday <= last; monday = addDays(monday, 7)) {
      const week = vm.week1 ? Core.weekNumber(vm.week1, monday) : null;
      const isoWeek = 1 + Math.floor(Core.daysBetween(date(addDays(monday, 3)).getUTCFullYear() + '-01-01', addDays(monday, 3)) / 7);
      const cells = weekDays.map((_, i) => {
        const key = addDays(monday, i), day = date(key), data = byDay(items, key);
        const label = [fullDay.format(day), holidays[key], ...(data.length ? data.map((item) => item.title + ' ' + itemTime(item)) : ['Nothing scheduled'])].filter(Boolean).join(', ');
        const chips = data.map((item) => `<span class="cal-chip ${itemType(item)}" style="--course-color:${item.color}">${dot(item)}<span><b>${esc(itemTime(item))}</b> ${esc(item.title)}</span></span>`).join('');
        return `<button class="cal-day ${monthOf(key) === month ? '' : 'outside'}" data-a="cal-day" data-k="${key}" aria-label="${esc(label)}" aria-pressed="${key === selected}">
          <span class="cal-day-head"><span class="${key === vm.today ? 'cal-today' : ''}">${day.getUTCDate() === 1 ? esc(day.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })) + ' ' : ''}${day.getUTCDate()}</span>${holidays[key] ? `<small>${esc(holidays[key])}</small>` : ''}</span>${chips}</button>`;
      });
      rows += `<div class="cal-row"><div class="cal-week">Wk ${week > 0 ? week : isoWeek}</div>${cells.join('')}</div>`;
    }
    return `<section class="cal-grid" aria-label="Month"><div class="cal-row cal-weekdays"><span></span>${weekDays.map((day) => '<span>' + day + '</span>').join('')}</div>${rows}</section>`;
  }

  function agendaHTML(first, items, vm) {
    const days = new Map();
    for (const item of items) {
      const day = startDay(item) < first ? first : startDay(item);
      if (!days.has(day)) days.set(day, []);
      days.get(day).push(item);
    }
    const groups = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, entries]) =>
      `<div class="cal-agenda-row"><div><strong>${fmtDay(day)}</strong><small>${Core.relDays(vm.today, day)}</small></div><div>${entries.map((item) => eventDetails(item)).join('')}</div></div>`).join('');
    return `<section class="panel cal-agenda" aria-label="Agenda">${groups || '<p class="empty">Nothing scheduled in this month.</p>'}</section>`;
  }

  function render(vm) {
    if (!month) forToday(vm.today);
    const first = Core.weekStart(month), d = date(month);
    const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
    const last = addDays(Core.weekStart(addDays(next, -1)), 6);
    const suggestions = Core.findDatesInAnnouncements(vm.allNews, vm.week1);
    const additions = new Map([...Object.entries(vm.calendarAdds), ...latestAdditions]);
    const decorate = (item) => ({ ...item, course: vm.byId[item.ou].name, color: vm.byId[item.ou].color });
    const items = [...(vm.deadlines || []), ...additions.values()].filter((item) => vm.byId[item.ou]).map(decorate);
    const from = mode === 'month' ? first : month, until = mode === 'month' ? last : addDays(next, -1);
    const visible = items.filter((item) => !filters.has(item.ou) && intersectsDays(item, from, until));
    model = { suggestions, visible };
    const selectedItems = byDay(items.filter((item) => !filters.has(item.ou)), selected);
    return `<div class="wrap calendar-wrap">
      <header class="top"><div><div class="sub">Calendar · ${esc(vm.sem.label)}${vm.week > 0 ? ' · Week ' + vm.week : ''}</div>
      <div class="row-gap"><h1 class="h">${months.format(d)}</h1>${control('month', '-1', '‹', 'aria-label="Previous month"')}${control('today', '', 'Today')}${control('month', '1', '›', 'aria-label="Next month"')}</div></div>
      <div class="row-gap"><div class="cal-switch" role="group" aria-label="View">${['month', 'agenda'].map((m) => control('mode', m, m === 'month' ? 'Month' : 'Agenda', 'aria-pressed="' + (mode === m) + '"')).join('')}</div>
      <button class="btn pri" data-a="cal-export" title="One-time export of the visible calendar" ${visible.length ? '' : 'disabled'}>Download .ics</button></div></header>
      <div class="cal-layout">${mode === 'month' ? monthHTML(first, last, visible, vm) : agendaHTML(from, visible, vm)}
      <aside class="cal-aside"><section class="panel" aria-label="Selected day"><h2>${fullDay.format(date(selected))}</h2><div class="sub">${esc(Core.relDays(vm.today, selected))}${holidays[selected] ? ' · ' + esc(holidays[selected]) : ''}</div>
      ${selectedItems.length ? selectedItems.map((item) => eventDetails(item)).join('') : '<p class="note">Nothing due or scheduled.</p>'}</section>
      <section class="panel" aria-label="Found in announcements"><h2>Found in announcements</h2><p class="note">Dates inferred from announcements and the semester’s teaching weeks.</p>
      ${suggestions.length ? suggestions.map((item, i) => {
        const added = additions.has(Core.calendarId(item)), info = decorate(item);
        return `<div class="cal-suggestion">${dot(info)}<div><strong>${esc(item.title)}</strong><small>${esc(info.course)} · ${esc(itemTime(item))}</small>
        <a href="#/course/${item.ou}/news/${esc(item.sourceNewsId)}">From: “${esc(item.title)}”</a></div><button class="btn${added ? ' done' : ''}" data-a="cal-add" data-k="${i}" ${added ? 'disabled' : ''}>${added ? 'Added' : 'Add'}</button></div>`;
      }).join('') : '<p class="note">No dated assessments found.</p>'}</section>
      <section class="panel" aria-label="Calendar courses">${vm.visible.map((c) => `<label class="cal-filter"><input type="checkbox" data-a="cal-filter" data-k="${c.id}" style="accent-color:${c.color}" ${filters.has(c.id) ? '' : 'checked'}><span>${esc(c.name)}</span><small>${items.filter((item) => item.ou === c.id && intersectsDays(item, from, until)).length}</small></label>`).join('')}
      <div class="cal-key"><span><i class="cal-chip deadline"></i>Deadline from Brightspace</span><span><i class="cal-chip window"></i>Quiz window</span><span><i class="cal-chip announcement"></i>Added from an announcement</span></div></section>
      </aside></div></div>`;
  }

  async function onClick(el, vm, refresh) {
    const action = el.dataset.a, key = el.dataset.k;
    if (!action.startsWith('cal-')) return false;
    if (action === 'cal-export') {
      Kit.saveBlob(new Blob([Core.calendarICS(model.visible)], { type: 'text/calendar;charset=utf-8' }), 'satchel-' + month.slice(0, 7) + '.ics');
      return true;
    }
    if (action === 'cal-add') {
      const item = model.suggestions[Number(key)];
      if (!item || el.disabled) return true;
      const id = Core.calendarId(item);
      el.disabled = true;
      latestAdditions.set(id, item);
      const prefs = await Data.Prefs.get('calendarAdds', {});
      await Data.Prefs.set('calendarAdds', { ...prefs, ...Object.fromEntries(latestAdditions) });
      await refresh();
      latestAdditions.delete(id);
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
    refresh(false);
    return true;
  }

  return { title: 'Calendar', render, onClick, reset: () => { latestAdditions.clear(); filters.clear(); } };
})();

