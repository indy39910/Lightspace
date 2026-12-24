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

