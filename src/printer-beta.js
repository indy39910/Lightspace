/* The NYP tab uses its own session and hands the final confirmation to the student. */
const PrinterBeta = (() => {
  const nypOrigin = 'https://studapps.nyp.edu.sg';
  const brightspaceOrigin = 'https://nyplms.polite.edu.sg';
  const bookingPath = '/ifrs/bookfacility', reviewPath = '/ifrs/bookingconfirmation';
  const facility = 'P.220-2', type = 'CILS|MSP';
  const channel = 'lightspace-printer';
  const reviewKey = 'lightspace:printer-review', reviewLifetime = 90000;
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

  function slotsFrom(radios) {
    return radios.flatMap((radio) => {
      const [site, printer, range] = radio.value.split('|');
      const [start, end] = (range || '').split('-');
      if (site !== facility || !printerPattern.test(printer) || !validRange(start, end)) return [];
      return [{ printer, start, end, available: !radio.matches(':disabled') }];
    }).sort((a, b) => a.start.localeCompare(b.start));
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
  const afterPageLoad = (callback) => {
    const run = () => setTimeout(callback, 0);
    if (document.readyState === 'complete') run();
    else window.addEventListener('load', run, { once: true });
  };

  const portalField = (id) => document.getElementById(id);
  const slotControls = () => [...document.querySelectorAll('#tbl-facility-tbody input.court-item[type=radio][value]')];
  const hasOption = (field, value) => Array.from(field?.options || []).some((option) => option.value === value);

  function setField(field, value) {
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function waitFor(read, message, timeout = 12000) {
    const deadline = Date.now() + timeout;
    do {
      const result = read();
      if (result) return result;
      await new Promise((resolve) => setTimeout(resolve, 100));
    } while (Date.now() < deadline);
    throw new Error(message);
  }

  async function availability(date, start = '', end = '') {
    const kind = await waitFor(() => hasOption(portalField('facility-type'), type) && portalField('facility-type'),
      'MakerSpaceNYP is missing from the NYP form. Check that you are signed in.');
    if (kind.value !== type) setField(kind, type);
    const selection = await waitFor(() => hasOption(portalField('facility-code'), facility) && portalField('facility-code'),
      'NYP did not load its 3D printer option.');
    if (selection.value !== facility) setField(selection, facility);
    for (const [id, value] of [['date-select', nypDate(date)], ['time-from', start], ['time-to', end]]) {
      const field = portalField(id);
      if (!field) throw new Error('NYP’s date or preferred time field is missing.');
      setField(field, value);
      if (field.value !== value) throw new Error('NYP did not accept the selected date or preferred time.');
    }
    const check = [...document.querySelectorAll('button')].find((button) =>
      button.textContent.trim() === 'Check Availability' && !button.matches(':disabled'));
    if (!check) throw new Error('NYP’s Check Availability button is missing.');
    const previous = new Set(slotControls());
    check.click();
    return waitFor(() => {
      const radios = slotControls();
      return radios.length && radios.every((radio) => !previous.has(radio)) && radios;
    }, 'NYP did not load a new printer grid. Check the booking tab for a message.');
  }

  function prefill(booking) {
    const fields = ['purpose', 'start-time', 'end-time'].map((id) => document.getElementById(id));
    if (!fields.every(Boolean)) throw new Error('The NYP confirmation fields could not be found.');
    if (!matchesReview(booking)) {
      throw new Error('NYP’s review page shows a different printer or time. Check it before confirming.');
    }
    [booking.purpose, booking.start, booking.end].forEach((value, index) => setField(fields[index], value));
    if (fields[0].value !== booking.purpose ||
        fields[1].value.replace(':', '') !== booking.start || fields[2].value.replace(':', '') !== booking.end) {
      throw new Error('NYP changed one of the prefilled values. Check the purpose and both preferred times before confirming.');
    }
  }

  function matchesReview(booking) {
    const summary = (id) => document.getElementById(id)?.closest('.form-group')?.innerText?.replace(/\s+/g, ' ') || '';
    const time = summary('date-time').toLowerCase().split(nypDate(booking.date).toLowerCase())[1]?.trim();
    return summary('facility-code').includes(facility) &&
      summary('subfacility-code').split(/\s+/).includes(booking.printer) &&
      time?.match(/^\d{2}:?\d{2}(?!\d)/)?.[0].replace(':', '') === booking.start;
  }

  function reviewNotice(message) {
    const note = document.createElement('p');
    note.className = 'alert alert-info';
    note.setAttribute('role', 'status');
    note.textContent = message;
    const fields = document.getElementById('purpose')?.closest('.form-group');
    if (fields) fields.before(note);
    else document.querySelector('main, h1')?.after(note);
  }

  function restoreReview(token) {
    let draft;
    try { draft = JSON.parse(localStorage.getItem(reviewKey)); } catch { /* Storage may be unavailable. */ }
    if (!draft || !Number.isFinite(draft.expires) || draft.expires <= Date.now() ||
        typeof draft.date !== 'string' || !datePattern.test(draft.date) ||
        typeof draft.printer !== 'string' || !printerPattern.test(draft.printer) ||
        typeof draft.start !== 'string' || typeof draft.end !== 'string' || !validRange(draft.start, draft.end) ||
        typeof draft.purpose !== 'string' || !draft.purpose.trim() || draft.purpose.length > 200) {
      if (draft) localStorage.removeItem(reviewKey);
      if (token) reviewNotice('Lightspace’s booking draft expired. Enter the purpose and preferred time here, or start again from Lightspace.');
      return;
    }
    if (token && token !== draft.token) return;
    if (!token && !matchesReview(draft)) return;
    try {
      prefill(draft);
      localStorage.removeItem(reviewKey);
      reviewNotice('Lightspace filled in the purpose and the full preferred time range for one booking. Review the fields before you confirm.');
    } catch (error) {
      reviewNotice(error.message);
    }
  }

  function startPortal(parentOrigin = brightspaceOrigin) {
    const token = /^#lightspace-printer=([0-9a-f-]{36})$/.exec(location.hash)?.[1];
    if (location.pathname.replace(/\/$/, '') === reviewPath) {
      afterPageLoad(() => restoreReview(token));
      return;
    }
    const parent = window.opener;
    if (!token || !parent) return;
    let busy = false;
    window.addEventListener('message', async ({ origin, source, data }) => {
      if (origin !== parentOrigin || source !== parent || data?.channel !== channel || data.token !== token ||
          !datePattern.test(data.date) || busy) return;
      if (!['availability', 'prepare'].includes(data.kind)) return;
      const preparing = data.kind === 'prepare';
      if (preparing && (!printerPattern.test(data.printer) || !validRange(data.start, data.end) ||
          typeof data.purpose !== 'string' || !data.purpose.trim() || data.purpose.length > 200)) return;
      busy = true;
      try {
        const radios = await availability(data.date, data.start, data.end);
        const slots = slotsFrom(radios);
        if (!preparing) {
          post(parent, parentOrigin, token, 'slots', { slots });
          return;
        }
        if (!covered(slots, data.printer, data.start, data.end)) {
          throw new Error('This printer is no longer available for the full range. Check availability again.');
        }
        const first = slots.find((slot) => slot.printer === data.printer && slot.start === data.start && slot.available);
        // One starting slot advances to one confirmation form for the entire preferred range.
        const slotKey = [facility, data.printer, first.start + '-' + first.end].join('|');
        const radio = radios.find((input) => input.value === slotKey && !input.matches(':disabled'));
        if (!radio) throw new Error('NYP did not offer the selected starting slot.');
        radio.click();
        await waitFor(() => portalField('bookingselected')?.value === slotKey,
          'NYP did not select the requested printer and start time.', 5000);
        const book = portalField('book-facility');
        if (!book || book.matches(':disabled')) throw new Error('NYP’s Book button is unavailable.');
        const { date, printer, start, end, purpose } = data;
        localStorage.setItem(reviewKey, JSON.stringify({ token, date, printer, start, end, purpose, expires: Date.now() + reviewLifetime }));
        book.click();
        post(parent, parentOrigin, token, 'review-opening');
      } catch (error) {
        post(parent, parentOrigin, token, 'error', { message: error instanceof TypeError ?
          'Could not contact the NYP booking page. Check your sign-in and try again.' : error.message });
      } finally { busy = false; }
    });
    afterPageLoad(() => post(parent, parentOrigin, token, 'ready'));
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
    <fieldset>
      <legend class="sr-only">3D printer reservation</legend>
      <div class="row-gap">
        <label><span id="printer-beta-machine">Printer</span><select name="printer" aria-labelledby="printer-beta-machine"></select></label>
        <label><span id="printer-beta-start">Start time</span><select name="start" aria-labelledby="printer-beta-start"></select></label>
        <label><span id="printer-beta-end">End time</span><select name="end" aria-labelledby="printer-beta-end"></select></label>
        <label>Purpose <input name="purpose" type="text" maxlength="200" value="-"></label>
        <button class="btn" type="submit" value="prepare">Review on NYP</button>
      </div><p class="sub" data-hours></p>
    </fieldset>
    <p class="sub" role="status">Check availability to choose a printer and time range. NYP opens in a separate tab. Times are in Singapore time.</p>`;
    const date = panel.elements.namedItem('date');
    date.min = date.value = Core.dayKey(new Date());
    panel.addEventListener('change', () => paint());
    panel.addEventListener('submit', submit);
    window.addEventListener('message', receive);
    paint();
  }

  const field = (name) => panel.elements.namedItem(name);
  const status = (text) => { panel.querySelector('[role=status]').textContent = text; };
  const setOptions = (select, values, label, placeholder) => {
    const previous = select.value;
    select.replaceChildren(...(values.length ? values.map((value) => new Option(label(value), value)) :
      [new Option(placeholder, '')]));
    select.value = values.includes(previous) ? previous : values[0] || '';
    select.disabled = !!pending || !values.length;
  };

  function paint() {
    field('date').disabled = !!pending;
    field('purpose').disabled = pending?.kind === 'prepare';
    panel.querySelector('[value=availability]').disabled = !!pending;
    const dateSlots = loadedDate === field('date').value ? slots : [];
    const printer = field('printer'), start = field('start'), end = field('end');
    const printers = [...new Set(dateSlots.map((slot) => slot.printer))].sort();
    setOptions(printer, printers, (name) => name, 'Check availability first');
    const available = dateSlots.filter((slot) => slot.printer === printer.value && slot.available && futureStart(loadedDate, slot.start));
    setOptions(start, [...new Set(available.map((slot) => slot.start))], displayTime, 'No start times');
    setOptions(end, [...new Set(available.map((slot) => slot.end))].filter((time) =>
      covered(dateSlots, printer.value, start.value, time)), displayTime, 'No end times');
    panel.querySelector('[data-hours]').textContent = available.length ?
      'Available: ' + available.map((s) => displayTime(s.start) + '–' + displayTime(s.end)).join(', ') :
      printer.value ? 'No selectable times for this printer.' : '';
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
      connected = true;
      post(popup, nypOrigin, token, pending.kind, {
        date: pending.date, printer: pending.printer, start: pending.start, end: pending.end, purpose: pending.purpose,
      });
    } else if (data.kind === 'slots' && pending.kind === 'availability') {
      slots = data.slots;
      loadedDate = pending.date;
      finish(slots.length ? 'Choose a printer and an available range.' : 'NYP returned no printer slots for this date.');
    } else if (data.kind === 'review-opening' && pending.kind === 'prepare') {
      connected = false;
      finish('The NYP review page is opening. Check the purpose and preferred time before you confirm.');
    } else if (data.kind === 'error') {
      finish(data.message || 'NYP could not complete this step.');
    }
  }

  return { nypOrigin, startPortal, attach };
})();
