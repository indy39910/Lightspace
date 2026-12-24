/* Lightspace UI toolkit: shared helpers for the views. Needs Core. */
const Kit = (() => {
  const { esc } = Core;
  const ORIGIN = location.origin;
  const VERSION = '__VERSION__'.replace('__' + 'VERSION__', 'development build'); // build.js fills this in

  /** Only same-site links (relative or this origin); anything else becomes '#'. */
  const safeHref = (u) => {
    if (!u) return '#';
    try { const x = new URL(u, ORIGIN); return x.origin === ORIGIN ? x.pathname + x.search + x.hash : '#'; } catch { return '#'; }
  };
  /** Links inside announcement bodies may point anywhere, but only over http(s) or mailto. */
  const safeOutHref = (u) => {
    if (!u) return null;
    try { const x = new URL(u, ORIGIN); return /^(https?:|mailto:)$/.test(x.protocol) ? x.href : null; } catch { return null; }
  };
  /** Encode each path segment of a /content/... URL (names contain spaces, '#', '&') */
  const encPath = (u) => u.split('/').map((s) => { try { return encodeURIComponent(decodeURIComponent(s)); } catch { return encodeURIComponent(s); } }).join('/');
  const fileUrl = (f) => encPath(f.url);
  const attachmentUrl = (ou, newsId, fileId) => /^\d+\.\d+$/.test(Data.V.le) && [ou, newsId, fileId].every((id) => /^\d+$/.test(String(id)))
    ? `/d2l/api/le/${Data.V.le}/${ou}/news/${newsId}/attachments/${fileId}` : null;
  const moduleHref = (ou, id) => `/d2l/le/content/${ou}/Home?itemIdentifier=D2L.LE.Content.ContentObject.ModuleCO-${id}`;
  const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`; };
  const range = (a, b) => { const A = Core.fmtDay(a).split(' '), B = Core.fmtDay(b).split(' '); return A[2] === B[2] ? `${A[1]} – ${B[1]} ${B[2]}` : `${A[1]} ${A[2]} – ${B[1]} ${B[2]}`; };
  const cleanTitle = (t) => (t || '').replace(/\s*\([^)]*\d{4}[^)]*\)\s*$/, '').trim(); // drop "(19 October 2026 to 23 October 2026)"
  /** Start of a long text, cut between words. CSS trims it further to fit. */
  const preview = (text, max = 320) => text.length <= max ? text : text.slice(0, max).replace(/\s+\S*$/, '') + '…';
  const pageHead = (eyebrow, title, actions = '', titleActions = '') => `<header class="page-head"><div><div class="sub">${esc(eyebrow)}</div><div class="row-gap"><h1 class="h">${esc(title)}</h1>${titleActions}</div></div>${actions}</header>`;
  const blankNote = '<span class="sr-only"> (opens in Brightspace)</span>';
  const INCOMPLETE = "Brightspace didn’t return every date just now, so some may be missing or out of date. Use Refresh to try again.";
  // One icon set, drawn the same on every system. Arrow and tick characters look different in each font, and some turn into emoji.
  const ICONS = { down: '<path d="m6 9 6 6 6-6"/>', right: '<path d="m9 6 6 6-6 6"/>', left: '<path d="m15 6-6 6 6 6"/>', out: '<path d="M7.5 16.5l9-9M9 7.5h7.5V15"/>',
    go: '<path d="M5 12h14M13 6l6 6-6 6"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.5"/>', refresh: '<path d="M20 11.5a8 8 0 1 0-2.4 6.2M20 5.5v6h-6"/>' };
  const icon = (name, size = 14) => `<svg class="icon icon-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
  const outGlyph = icon('out');
  /** Placeholder rows, the height of what replaces them, so the page doesn't jump. */
  const skelRows = (n, height) => `<div class="skel-row" style="height:${height}px"><div class="skel" style="height:${height - 20}px"></div></div>`.repeat(n);

  // Colours live in the .ext--* rules (ui.js), so the badges follow light and dark mode.
  const EXT_COLOR = { pdf: 'red', xlsx: 'green', xlsm: 'green', xls: 'green', csv: 'green', docx: 'blue', doc: 'blue', pptx: 'orange', ppt: 'orange', html: 'indigo', htm: 'indigo', c: 'indigo', py: 'indigo' };
  const EXT_LABEL = { html: 'WEB', htm: 'WEB', jpg: 'IMG', jpeg: 'IMG', png: 'IMG', gif: 'IMG', webp: 'IMG', svg: 'IMG', mp4: 'VID', webm: 'VID' };
  const extBadge = (e) => `<span class="ext${Object.hasOwn(EXT_COLOR, e) ? ' ext--' + EXT_COLOR[e] : ''}">${esc(Object.hasOwn(EXT_LABEL, e) ? EXT_LABEL[e] : (e || 'FILE').toUpperCase().slice(0, 4))}</span>`;
  const linkBadge = `<span class="ext">${outGlyph}</span>`;
  /** How a file can be shown in the preview pane */
  const previewKind = (ext) => ext === 'pdf' ? 'pdf' : /^(png|jpe?g|gif|webp|svg)$/.test(ext) ? 'image' : /^(html?)$/.test(ext) ? 'page'
    : /^(mp4|webm|mp3|m4a)$/.test(ext) ? 'media' : /^(csv|txt|c|h|py|js|json|md|log|m)$/.test(ext) ? 'text' : 'none';
  const FAMILY = { pdf: 'pdf', xlsx: 'sheet', xlsm: 'sheet', xls: 'sheet', csv: 'sheet', docx: 'doc', doc: 'doc', pptx: 'slides', ppt: 'slides' };
  const family = (ext) => FAMILY[ext] || 'other';
  function textPreviewInto(box, text, ext) {
    if (ext !== 'csv') {
      const pre = document.createElement('pre');
      pre.textContent = text;
      box.replaceChildren(pre);
      return;
    }
    const parsed = Core.parseCSV(text, 201), rows = parsed.slice(0, 200);
    box.innerHTML = `<table class="csv">${rows.map((row, i) =>
      `<tr>${row.map((c) => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</table>${parsed.length > 200 ? '<p class="note">First 200 rows.</p>' : ''}`;
  }

  // ---------- safe HTML for announcement bodies ----------
  const KEEP = new Set(['P', 'BR', 'UL', 'OL', 'LI', 'B', 'STRONG', 'I', 'EM', 'U', 'A', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH',
    'BLOCKQUOTE', 'HR', 'IMG', 'SUP', 'SUB', 'PRE', 'CODE', 'DIV', 'SPAN']);
  const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'LINK', 'META', 'TITLE', 'SVG', 'MATH', 'VIDEO', 'AUDIO']);
  /** Copy only allowed tags and attributes from untrusted HTML into `out` (a DOM element). */
  function sanitizeInto(out, html, { images = true } = {}) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const copy = (from, to) => {
      for (const ch of from.childNodes) {
        if (ch.nodeType === 3) { to.appendChild(document.createTextNode(ch.textContent)); continue; }
        if (ch.nodeType !== 1 || DROP.has(ch.tagName)) continue;
        if (!KEEP.has(ch.tagName)) { copy(ch, to); continue; }
        const n = document.createElement(ch.tagName);
        if (ch.tagName === 'A') { const h = safeOutHref(ch.getAttribute('href')); if (h) { n.href = h; n.target = '_blank'; n.rel = 'noopener noreferrer'; } }
        if (ch.tagName === 'IMG') { const s = images && safeOutHref(ch.getAttribute('src')); if (!s || !/^https:/.test(s)) continue; n.loading = 'lazy'; n.referrerPolicy = 'no-referrer'; n.alt = ch.getAttribute('alt') || ''; n.src = s; }
        if (ch.tagName === 'TD' || ch.tagName === 'TH') for (const a of ['colspan', 'rowspan']) if (/^\d{1,2}$/.test(ch.getAttribute(a) || '')) n.setAttribute(a, ch.getAttribute(a));
        copy(ch, n); to.appendChild(n);
      }
    };
    out.textContent = '';
    copy(doc.body, out);
  }

  // ---------- ZIP (stored, no compression: PDFs and Office files are already compressed) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u) => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function makeZip(entries) {
    const enc = new TextEncoder(), parts = [], central = [], now = new Date();
    const dosT = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const dosD = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    let off = 0;
    for (const e of entries) {
      const nm = enc.encode(e.name), crc = crc32(e.data), sz = e.data.length;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, dosT, true); h.setUint16(12, dosD, true);
      h.setUint32(14, crc, true); h.setUint32(18, sz, true); h.setUint32(22, sz, true); h.setUint16(26, nm.length, true);
      parts.push(h, nm, e.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(12, dosT, true); c.setUint16(14, dosD, true);
      c.setUint32(16, crc, true); c.setUint32(20, sz, true); c.setUint32(24, sz, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      central.push(c, nm); off += 30 + nm.length + sz;
    }
    const cd = central.reduce((a, p) => a + p.byteLength, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, cd, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }
  const safeName = (s) => ((s || 'untitled').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 120)) || 'untitled';
  /** Path for a file inside a download: module folders (relative to `base`) + file name with its extension */
  const filePath = (f, base = []) => {
    const dirs = f.path.slice(base.length).map((p) => safeName(cleanTitle(p)));
    let name = safeName(f.title); if (f.ext && !name.toLowerCase().endsWith('.' + f.ext)) name += '.' + f.ext;
    return [...dirs, name].join('/');
  };
  /** Give repeated paths a number, so two files with the same name both survive a download: "Slides.pdf", "Slides (2).pdf" */
  const uniquePaths = (paths) => {
    const used = new Set();
    return paths.map((path) => {
      const [, stem, ext] = /^(.*?)(\.[^./]{1,8})?$/.exec(path);
      let name = path;
      for (let n = 2; used.has(name.toLowerCase()); n++) name = `${stem} (${n})${ext || ''}`;
      used.add(name.toLowerCase());
      return name;
    });
  };
  const saveBlob = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  const canPickFolder = () => typeof window.showDirectoryPicker === 'function';
  async function writeIn(root, path, data) {
    const p = path.split('/'); let d = root;
    for (const seg of p.slice(0, -1)) d = await d.getDirectoryHandle(seg, { create: true });
    const w = await (await d.getFileHandle(p[p.length - 1], { create: true })).createWritable(); await w.write(data); await w.close();
  }
  async function existsIn(root, path) {
    try { const p = path.split('/'); let d = root; for (const seg of p.slice(0, -1)) d = await d.getDirectoryHandle(seg); return (await (await d.getFileHandle(p[p.length - 1])).getFile()).size > 0; } catch { return false; }
  }
  const fetchFile = async (f) => new Uint8Array(await (await Data.file(fileUrl(f))).arrayBuffer());

  const progressBar = (label) => `<div class="bar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>`;
  function updateProgress(bar, done, total) {
    const percentage = total ? Math.min(100, Math.round(100 * done / total)) : 0;
    bar.setAttribute('aria-valuenow', percentage);
    bar.firstElementChild.style.width = percentage + '%';
  }

  return { VERSION, INCOMPLETE, icon, skelRows, esc, safeHref, safeOutHref, encPath, fileUrl, attachmentUrl, moduleHref, ago, range, cleanTitle, preview, pageHead, blankNote, outGlyph, extBadge, linkBadge, previewKind, family, sanitizeInto, textPreviewInto, progressBar, updateProgress,
    makeZip, crc32, safeName, filePath, uniquePaths, saveBlob, canPickFolder, writeIn, existsIn, fetchFile };
})();
