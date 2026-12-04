/* The NYP tab uses its own session and hands the final confirmation to the student. */
const PrinterBeta = (() => {
  const nypOrigin = 'https://studapps.nyp.edu.sg';
  const brightspaceOrigin = 'https://nyplms.polite.edu.sg';
  const bookingPath = '/ifrs/bookfacility', reviewPath = '/ifrs/bookingconfirmation';
  const facility = 'P.220-2', type = 'CILS|MSP';
  const channel = 'lightspace-printer';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const datePattern = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
  const timePattern = /^(?:[01]\d|2[0-3])[0-5]\d$/;
  const printerPattern = /^[A-Z0-9][A-Z0-9_-]{0,39}$/;
  const displayTime = (time) => time.slice(0, 2) + ':' + time.slice(2);
  const nypDate = (date) => date.slice(8) + '-' + months[Number(date.slice(5, 7)) - 1] + '-' + date.slice(0, 4);
  const mins = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(2));
  const validRange = (start, end) => timePattern.test(start) && timePattern.test(end) && mins(start) < mins(end);
  const futureStart = (date, time) => {
    const now = new Date();
    const today = Core.dayKey(now);
    return date > today || (date === today && time > Core.timeSGT(now).replace(':', ''));
  };

  function slotsFrom(payload) {
    if (payload?.displayType !== 'VSF' || !payload.tr || typeof payload.tr !== 'object') {
      throw new Error('NYP did not return a printer grid for this date.');
    }
    return Object.values(payload.tr).flatMap((row) => Array.isArray(row) ? row.flatMap((cell) => {
      const [site, printer, range] = String(cell?.td2 || '').split('|');
      const [start, end] = (range || '').split('-');
      if (site !== facility || printer !== cell.subFacCode || !printerPattern.test(printer) || !validRange(start, end)) return [];
      return [{ printer, start, end, available: cell.confirmed === 'N' && cell.toDisp === 'Y' }];
    }) : []).sort((a, b) => a.start.localeCompare(b.start));
  }

  function covered(slots, printer, start, end) {
    if (!validRange(start, end)) return false;
    let next = start;
    for (const slot of slots) {
      if (slot.printer !== printer || slot.start !== next || !slot.available) continue;
      next = slot.end;
      if (next === end) return true;
      if (next > end) return false;
    }
    return false;
  }

  const post = (target, origin, token, kind, data = {}) =>
    target.postMessage({ channel, token, kind, ...data }, origin);
  const postNyp = (path, body) => fetch(path, {
    method: 'POST', body, headers: { 'X-Requested-With': 'XMLHttpRequest' },
    redirect: 'error', signal: AbortSignal.timeout(12000),
  });

  async function availability(date, start = '', end = '') {
    const body = new URLSearchParams({ selType: type, selFac: facility, selResource: '', selDate: nypDate(date),
      selTimeFrom: start, selTimeTo: end, actMode: 'checkavailability' });
    const response = await postNyp(bookingPath, body);
    if (!response.ok) throw new Error('NYP rejected the availability check. Check your NYP sign-in.');
    const raw = await response.text();
    let payload;
    try { payload = JSON.parse(raw); } catch {
      throw new Error('NYP did not return booking data. Check your NYP sign-in.');
    }
    return slotsFrom(payload);
  }

  function prefill(booking) {
    const fields = ['purpose', 'start-time', 'end-time'].map((id) => document.getElementById(id));
    if (!fields.every(Boolean)) throw new Error('The NYP confirmation fields could not be found.');
    const summary = (id) => document.getElementById(id)?.closest('.form-group')?.innerText || '';
    if (!summary('facility-code').includes(facility) ||
        !summary('subfacility-code').split(/\s+/).includes(booking.printer) ||
        !summary('date-time').includes(nypDate(booking.date)) ||
        !summary('date-time').includes(booking.start)) {
      throw new Error('NYP’s review page shows a different printer or time. Check it before confirming.');
    }
    fields[0].value = booking.purpose;
    fields[1].value = booking.start;
    fields[2].value = booking.end;
  }

  function startPortal(parentOrigin = brightspaceOrigin) {
    const token = /^#lightspace-printer=([0-9a-f-]{36})$/.exec(location.hash)?.[1];
    const parent = window.opener;
    if (!token || !parent) return;
    const review = location.pathname === reviewPath;
    let busy = false;
    window.addEventListener('message', async ({ origin, source, data }) => {
      if (origin !== parentOrigin || source !== parent || data?.channel !== channel || data.token !== token ||
          !datePattern.test(data.date) || busy) return;
      const preparing = data.kind === 'prepare' || data.kind === 'prefill';
      if (preparing && (!printerPattern.test(data.printer) || !validRange(data.start, data.end) ||
          typeof data.purpose !== 'string' || !data.purpose.trim() || data.purpose.length > 200)) return;
      if (review ? data.kind !== 'prefill' : !['availability', 'prepare'].includes(data.kind)) return;
      busy = true;
      try {
        if (review) {
          prefill(data);
          post(parent, parentOrigin, token, 'reviewed');
          return;
        }
        const slots = await availability(data.date, data.start, data.end);
        if (!preparing) {
          post(parent, parentOrigin, token, 'slots', { slots });
          return;
        }
        if (!covered(slots, data.printer, data.start, data.end)) {
          throw new Error('This printer is no longer available for the full range. Check availability again.');
        }
        const first = slots.find((slot) => slot.printer === data.printer && slot.start === data.start && slot.available);
        // This is the NYP grid's first Book action. It prepares the review page.
        const body = new URLSearchParams({ selFacility: [facility, data.printer, first.start + '-' + first.end].join('|'),
          bookWithAircon: 'N', bookWithLighting: 'N', actMode: 'bookingconfirm' });
        const response = await postNyp(reviewPath, body);
        if (!response.ok) throw new Error('NYP could not prepare the booking for review.');
        location.assign(reviewPath + location.hash);
      } catch (error) {
        post(parent, parentOrigin, token, 'error', { message: error instanceof TypeError ?
          'Could not contact the NYP booking page. Check your sign-in and try again.' : error.message });
      } finally { busy = false; }
    });
    const ready = () => post(parent, parentOrigin, token, 'ready', { review });
    if (document.readyState !== 'complete') window.addEventListener('load', ready, { once: true });
    else ready();
  }

  let panel, popup, token, pending, connected, timer;
  let slots = [], loadedDate = '';

  function attach(container) {
    if (!panel) createPanel();
    container.replaceWith(panel);
  }

  function createPanel() {
    panel = document.createElement('form');
    panel.className = 'printer-beta';
    panel.innerHTML = `<div class="row-gap">
      <label>Date <input name="date" type="date" required></label>
      <button class="btn" type="submit" value="availability">Check printer availability</button>
    </div>
    <fieldset hidden>
      <legend class="sr-only">3D printer reservation</legend>
      <div class="row-gap">
        <label><span id="printer-beta-machine">Printer</span><select name="printer" aria-labelledby="printer-beta-machine"></select></label>
        <label><span id="printer-beta-start">Start time</span><select name="start" aria-labelledby="printer-beta-start"></select></label>
        <label><span id="printer-beta-end">End time</span><select name="end" aria-labelledby="printer-beta-end"></select></label>
        <label>Purpose <input name="purpose" type="text" maxlength="200" value="-"></label>
        <button class="btn" type="submit" value="prepare">Review on NYP</button>
      </div><p class="sub" data-hours></p>
    </fieldset>
    <p class="sub" role="status">Availability opens NYP in a separate tab. All times are Singapore time.</p>`;
    const date = panel.elements.namedItem('date');
    date.min = date.value = Core.dayKey(new Date());
    panel.addEventListener('change', () => paint());
    panel.addEventListener('submit', submit);
    window.addEventListener('message', receive);
  }

  const field = (name) => panel.elements.namedItem(name);
  const status = (text) => { panel.querySelector('[role=status]').textContent = text; };
  const setOptions = (select, values, label) => {
    const previous = select.value;
    select.replaceChildren(...values.map((value) => new Option(label(value), value)));
    select.value = values.includes(previous) ? previous : values[0] || '';
  };

  function paint() {
    const entry = panel.querySelector('fieldset');
    field('date').disabled = !!pending;
    panel.querySelector('[value=availability]').disabled = !!pending;
    entry.hidden = !slots.length || loadedDate !== field('date').value;
    if (entry.hidden) return;
    const printer = field('printer'), start = field('start'), end = field('end');
    const available = slots.filter((slot) => slot.printer === printer.value && slot.available && futureStart(loadedDate, slot.start));
    setOptions(start, [...new Set(available.map((slot) => slot.start))], displayTime);
    setOptions(end, [...new Set(available.map((slot) => slot.end))].filter((time) =>
      covered(slots, printer.value, start.value, time)), displayTime);
    panel.querySelector('[data-hours]').textContent = available.length ?
      'Available: ' + available.map((s) => displayTime(s.start) + '–' + displayTime(s.end)).join(', ') :
      'No selectable times for this printer.';
    panel.querySelector('[value=prepare]').disabled = !!pending || !end.value;
  }

  function finish(text) {
    clearTimeout(timer);
    pending = null;
    status(text);
    paint();
  }

  function submit(event) {
    event.preventDefault();
    event.stopPropagation();
    if (pending) return;
    const kind = event.submitter?.value || 'availability';
    const date = field('date').value;
    if (!datePattern.test(date)) return;
    const draft = { date };
    if (kind === 'prepare') {
      Object.assign(draft, { printer: field('printer').value, start: field('start').value, end: field('end').value,
        purpose: field('purpose').value.trim() });
      if (date !== loadedDate || !futureStart(date, draft.start) || !covered(slots, draft.printer, draft.start, draft.end) || !draft.purpose) {
        status('Choose an available time range and enter a purpose.');
        return;
      }
    } else {
      slots = [];
    }
    pending = { kind, ...draft };
    if (!popup || popup.closed || !connected || kind === 'availability') {
      token = crypto.randomUUID();
      connected = false;
      popup = window.open(nypOrigin + bookingPath + '#lightspace-printer=' + token, 'lightspace-nyp-printer');
      if (!popup) { finish('Allow pop-ups for Lightspace, then try again.'); return; }
    } else {
      post(popup, nypOrigin, token, kind, draft);
    }
    if (kind === 'prepare') popup.focus();
    status(kind === 'availability' ? 'Checking NYP availability. Sign in in the NYP tab if asked.' : 'Preparing the NYP review page…');
    paint();
    timer = setTimeout(() => {
      connected = false;
      finish('NYP did not respond. Check the NYP tab and sign in if needed, then try again.');
    }, 30000);
  }

  function receive({ origin, source, data }) {
    if (origin !== nypOrigin || source !== popup || data?.channel !== channel || data.token !== token || !pending) return;
    if (data.kind === 'ready') {
      connected = !data.review;
      if (data.review && pending.kind !== 'prepare') return;
      post(popup, nypOrigin, token, data.review ? 'prefill' : pending.kind, {
        date: pending.date, printer: pending.printer, start: pending.start, end: pending.end, purpose: pending.purpose,
      });
    } else if (data.kind === 'slots' && pending.kind === 'availability') {
      slots = data.slots;
      loadedDate = pending.date;
      const printers = [...new Set(slots.map((slot) => slot.printer))].sort();
      setOptions(field('printer'), printers, (printer) => printer);
      finish(slots.length ? 'Choose a printer and an available range.' : 'NYP returned no printer slots for this date.');
    } else if (data.kind === 'reviewed' && pending.kind === 'prepare') {
      finish('Review the details and click Confirm Booking in the NYP tab.');
    } else if (data.kind === 'error') {
      finish(data.message || 'NYP could not complete this step.');
    }
  }

  return { nypOrigin, startPortal, attach };
})();
