// ==UserScript==
// @name         Brightspace (D2L) bulk file downloader
// @namespace    https://github.com/indy39910
// @version      1.1.0
// @description  Download every file in a Brightspace course's Content area into a folder or one ZIP, keeping the module structure.
// @match        https://nyplms.polite.edu.sg/d2l/*
// @grant        none
// @noframes
// @run-at       document-idle
// ==/UserScript==

/*
 * Uses your own signed-in session to call the Brightspace API. Nothing is sent
 * anywhere except the Brightspace site you are on.
 * Other Brightspace sites: add another @match line, e.g. https://yourschool.brightspace.com/d2l/*
 */
(function () {
  'use strict';

  function openPanel() {
    if (window.__d2lDl) { window.__d2lDl.show(); return; }

    // ---------- helpers ----------
    const V = { le: '1.67', lp: '1.43' };
    const safe = s => ((s || 'untitled')
      .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
      .replace(/\s+/g, ' ').trim()
      .replace(/[. ]+$/, '')
      .slice(0, 120)) || 'untitled';
    const encPath = u => u.split('/').map(s => {
      try { return encodeURIComponent(decodeURIComponent(s)); } catch { return encodeURIComponent(s); }
    }).join('/');
    const getJSON = async p => {
      const r = await fetch(p, { credentials: 'include' });
      if (!r.ok) throw new Error(`${r.status} ${r.statusText} - ${p}`);
      return r.json();
    };
    const fmt = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(0) + ' KB';

    async function loadVersions() {
      try {
        for (const x of await getJSON('/d2l/api/versions/')) {
          if (x.ProductCode === 'le') V.le = x.LatestVersion;
          if (x.ProductCode === 'lp') V.lp = x.LatestVersion;
        }
      } catch { /* keep defaults */ }
    }

    async function myCourses() {
      const out = [];
      let bm = '';
      for (let i = 0; i < 30; i++) {
        const j = await getJSON(`/d2l/api/lp/${V.lp}/enrollments/myenrollments/?orgUnitTypeId=3` +
          (bm ? `&bookmark=${encodeURIComponent(bm)}` : ''));
        for (const it of j.Items || []) out.push({ id: it.OrgUnit.Id, name: it.OrgUnit.Name });
        if (!j.PagingInfo || !j.PagingInfo.HasMoreItems) break;
        bm = j.PagingInfo.Bookmark;
      }
      return out;
    }

    async function courseName(ou) {
      try { return (await getJSON(`/d2l/api/lp/${V.lp}/courses/${ou}`)).Name; } catch { return `course-${ou}`; }
    }

    // Walk the Content table of contents -> {files, links}
    async function collect(ou) {
      const toc = await getJSON(`/d2l/api/le/${V.le}/${ou}/content/toc`);
      const files = [], links = [], seen = new Map();
      const walk = (mods, dir) => {
        for (const m of mods || []) {
          const d = [...dir, safe(m.Title)];
          for (const t of m.Topics || []) {
            const url = t.Url || '';
            if (t.TypeIdentifier === 'File' && url.startsWith('/content/')) {
              const ext = (url.split('?')[0].match(/\.[A-Za-z0-9]{1,8}$/) || [''])[0];
              let base = safe(t.Title);
              if (ext && base.toLowerCase().endsWith(ext.toLowerCase())) base = base.slice(0, -ext.length);
              let path = [...d, base + ext].join('/');
              const key = path.toLowerCase();
              const n = (seen.get(key) || 0) + 1;
              seen.set(key, n);
              if (n > 1) path = [...d, `${base} (${n})${ext}`].join('/');
              files.push({ path, url, id: t.Identifier, title: t.Title });
            } else {
              links.push(`${d.join(' / ')} / ${t.Title}\t${url}`);
            }
          }
          walk(m.Modules, d);
        }
      };
      walk(toc.Modules, []);
      return { files, links };
    }

    async function getFile(ou, f) {
      let r = await fetch(encPath(f.url), { credentials: 'include' });
      const html = (r.headers.get('content-type') || '').includes('text/html') && !/\.html?$/i.test(f.path);
      if (!r.ok || html) r = await fetch(`/d2l/api/le/${V.le}/${ou}/content/topics/${f.id}/file`, { credentials: 'include' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    }

    async function pool(items, n, fn) {
      let i = 0;
      await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
        while (i < items.length) { const k = i++; await fn(items[k], k); }
      }));
    }

    // ---------- ZIP (store, no compression; PDFs/Office files are already compressed) ----------
    const CRC = (() => {
      const t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
      return t;
    })();
    const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

    function makeZip(entries) {
      const enc = new TextEncoder(), parts = [], central = [];
      const now = new Date();
      const dosT = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
      const dosD = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
      let off = 0;
      for (const e of entries) {
        const nm = enc.encode(e.name), crc = crc32(e.data), sz = e.data.length;
        const h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
        h.setUint16(8, 0, true); h.setUint16(10, dosT, true); h.setUint16(12, dosD, true);
        h.setUint32(14, crc, true); h.setUint32(18, sz, true); h.setUint32(22, sz, true);
        h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
        parts.push(h, nm, e.data);
        const c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
        c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dosT, true);
        c.setUint16(14, dosD, true); c.setUint32(16, crc, true); c.setUint32(20, sz, true);
        c.setUint32(24, sz, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
        central.push(c, nm);
        off += 30 + nm.length + sz;
      }
      const cdSize = central.reduce((a, p) => a + p.byteLength, 0);
      const end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true);
      end.setUint16(10, entries.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
      return new Blob([...parts, ...central, end], { type: 'application/zip' });
    }

    // ---------- folder output (File System Access API: Chrome / Edge) ----------
    async function dirFor(root, parts, create) {
      let d = root;
      for (const p of parts) d = await d.getDirectoryHandle(p, { create });
      return d;
    }
    async function existsIn(root, path) {
      try {
        const p = path.split('/');
        const f = await (await (await dirFor(root, p.slice(0, -1), false)).getFileHandle(p.at(-1))).getFile();
        return f.size > 0;
      } catch { return false; }
    }
    async function writeIn(root, path, data) {
      const p = path.split('/');
      const fh = await (await dirFor(root, p.slice(0, -1), true)).getFileHandle(p.at(-1), { create: true });
      const w = await fh.createWritable();
      await w.write(data);
      await w.close();
    }

    // ---------- UI ----------
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647';
    const sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>
      .p{font:13px/1.4 system-ui,sans-serif;background:#fff;color:#111;border:1px solid #ccc;border-radius:10px;
         box-shadow:0 6px 24px rgba(0,0,0,.18);padding:12px;width:440px;max-height:calc(100vh - 32px);
         display:flex;flex-direction:column;box-sizing:border-box}
      .h{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
      label{display:block;margin:6px 0}
      #tree{flex:1 1 auto;min-height:120px;max-height:50vh;overflow:auto;border:1px solid #ddd;border-radius:6px;
            padding:4px 6px;margin:6px 0;font-size:12.5px;background:#fafafa}
      #tree details{margin-left:14px}
      #tree > details{margin-left:0}
      #tree summary{cursor:pointer;padding:1px 0;list-style-position:outside;white-space:nowrap}
      #tree summary input,#tree .file input{margin:0 5px 0 0;vertical-align:-2px}
      #tree .file{display:block;margin:0 0 0 30px;padding:1px 0;white-space:nowrap;cursor:pointer}
      #tree .kids > .file{margin-left:16px}
      #tree > .file{margin-left:0}
      #tree .cnt{color:#888;font-size:11px;margin-left:4px}
      #tree .ext{color:#888;font-size:11px}
      #tree .hide{display:none}
      .sel{display:flex;gap:4px;font-size:12px}
      .sel button{padding:3px 8px;border:1px solid #bbb;border-radius:5px;background:#fff;cursor:pointer}
      .row{display:flex;gap:6px;align-items:center}
      .row input{flex:1}
      select,input[type=text]{width:100%;box-sizing:border-box;padding:5px;margin-top:2px;border:1px solid #bbb;border-radius:6px}
      .b{display:flex;gap:6px;margin:8px 0}
      .b button{flex:1;padding:7px;border-radius:6px;border:1px solid #555;background:#222;color:#fff;cursor:pointer}
      .b button:disabled{opacity:.4;cursor:default}
      #x{border:none;background:none;font-size:18px;cursor:pointer}
      progress{width:100%}
      #log{max-height:140px;overflow:auto;font:11px/1.35 ui-monospace,monospace;white-space:pre-wrap;color:#444}
      .ck{font-size:12px}
    </style>
    <div class="p">
      <div class="h"><b>D2L bulk download</b><button id="x" title="Close">×</button></div>
      <label>Course<select id="c"><option>Loading…</option></select></label>
      <div class="row"><input type="text" id="f" placeholder="Search tree (regex, e.g. Week [1-4]|\\.pdf$)"></div>
      <div class="sel" style="margin-top:6px">
        <button id="all">All</button><button id="none">None</button>
        <button id="vis" title="Tick only what the search shows">Only shown</button>
        <button id="exp">Expand</button><button id="col">Collapse</button>
      </div>
      <div id="tree">Loading…</div>
      <div id="n">Loading…</div>
      <div class="b"><button id="dir">Save to folder</button><button id="zip">Download ZIP</button></div>
      <label class="ck"><input type="checkbox" id="skip" checked> Skip files already in the folder</label>
      <progress id="pg" value="0" max="1"></progress>
      <div id="log"></div>
    </div>`;
    document.body.appendChild(host);
    const $ = id => sh.getElementById(id);
    const log = m => { const el = $('log'); el.textContent += m + '\n'; el.scrollTop = el.scrollHeight; console.log('[d2l-dl]', m); };
    if (!window.showDirectoryPicker) { $('dir').disabled = true; $('dir').title = 'Needs Chrome or Edge'; $('skip').parentElement.style.display = 'none'; }

    const st = { ou: null, name: '', data: { files: [], links: [] }, sel: new Set(), busy: false };
    const matched = () => st.data.files.filter((f, i) => st.sel.has(i));
    const refreshCount = () => {
      const m = matched();
      $('n').textContent = `${m.length} of ${st.data.files.length} files ticked · ${st.data.links.length} links/quizzes listed in _links.txt`;
      $('zip').disabled = st.busy || !m.length;
      $('dir').disabled = st.busy || !m.length || !window.showDirectoryPicker;
    };
    const setBusy = b => {
      st.busy = b;
      $('c').disabled = $('f').disabled = b;
      for (const el of sh.querySelectorAll('#tree input, .sel button')) el.disabled = b;
      refreshCount();
    };

    // ---- file tree ----
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function buildTree(files) {
      const root = { dirs: new Map(), files: [] };
      files.forEach((f, i) => {
        const parts = f.path.split('/');
        let node = root;
        for (const p of parts.slice(0, -1)) {
          if (!node.dirs.has(p)) node.dirs.set(p, { dirs: new Map(), files: [] });
          node = node.dirs.get(p);
        }
        node.files.push({ i, name: parts.at(-1) });
      });
      return root;
    }
    const countFiles = n => n.files.length + [...n.dirs.values()].reduce((a, d) => a + countFiles(d), 0);
    function treeHTML(node, depth) {
      let h = '';
      for (const [name, d] of node.dirs) {
        h += `<details${depth === 0 ? ' open' : ''}><summary><input type="checkbox" data-dir>` +
             `${esc(name)}<span class="cnt">${countFiles(d)}</span></summary><div class="kids">${treeHTML(d, depth + 1)}</div></details>`;
      }
      for (const f of node.files) {
        const m = f.name.match(/^(.*?)(\.[A-Za-z0-9]{1,8})?$/);
        h += `<label class="file" title="${esc(st.data.files[f.i].path)}"><input type="checkbox" data-i="${f.i}">` +
             `${esc(m[1])}<span class="ext">${esc(m[2] || '')}</span></label>`;
      }
      return h;
    }
    function renderTree() {
      const t = $('tree');
      if (!st.data.files.length) { t.textContent = 'No downloadable files in this course.'; return; }
      t.innerHTML = treeHTML(buildTree(st.data.files), 0);
      for (const cb of t.querySelectorAll('input[data-i]')) cb.checked = st.sel.has(+cb.dataset.i);
      syncDirs();
    }
    // Recompute folder checkboxes (checked / indeterminate) from the files inside them.
    function syncDirs() {
      const dirs = [...sh.querySelectorAll('#tree details')].reverse();
      for (const d of dirs) {
        const fs = d.querySelectorAll('input[data-i]');
        let on = 0; for (const f of fs) if (f.checked) on++;
        const cb = d.querySelector(':scope > summary > input');
        cb.checked = on > 0 && on === fs.length;
        cb.indeterminate = on > 0 && on < fs.length;
      }
    }
    function setFiles(boxes, val) {
      for (const cb of boxes) { cb.checked = val; val ? st.sel.add(+cb.dataset.i) : st.sel.delete(+cb.dataset.i); }
      syncDirs(); refreshCount();
    }
    $('tree').addEventListener('click', e => {
      // ticking a folder checkbox should not also open/close the folder
      if (!e.target.matches('summary > input')) return;
      const d = e.target.closest('details'), wasOpen = d.open;
      setTimeout(() => { d.open = wasOpen; }, 0);
    }, true);
    $('tree').addEventListener('change', e => {
      const cb = e.target;
      if (cb.dataset.dir !== undefined) setFiles(cb.closest('details').querySelectorAll('input[data-i]'), cb.checked);
      else if (cb.dataset.i !== undefined) setFiles([cb], cb.checked);
    });
    function applySearch() {
      const q = $('f').value.trim();
      let re = null;
      try { if (q) re = new RegExp(q, 'i'); $('f').style.borderColor = ''; } catch { $('f').style.borderColor = '#d33'; return; }
      for (const l of sh.querySelectorAll('#tree .file')) {
        const path = st.data.files[+l.querySelector('input').dataset.i].path;
        l.classList.toggle('hide', !!re && !re.test(path));
      }
      for (const d of [...sh.querySelectorAll('#tree details')].reverse()) {
        const any = d.querySelector('.file:not(.hide)');
        d.classList.toggle('hide', !any);
        if (re && any) d.open = true;
      }
    }
    const visibleBoxes = () => [...sh.querySelectorAll('#tree .file:not(.hide) input')]
      .filter(cb => !cb.closest('details.hide'));
    $('all').onclick = () => setFiles(sh.querySelectorAll('#tree input[data-i]'), true);
    $('none').onclick = () => setFiles(sh.querySelectorAll('#tree input[data-i]'), false);
    $('vis').onclick = () => { setFiles(sh.querySelectorAll('#tree input[data-i]'), false); setFiles(visibleBoxes(), true); };
    $('exp').onclick = () => { for (const d of sh.querySelectorAll('#tree details')) d.open = true; };
    $('col').onclick = () => { for (const d of sh.querySelectorAll('#tree details')) d.open = false; };

    async function load(ou) {
      st.ou = ou;
      $('n').textContent = 'Reading course contents…';
      try {
        st.name = [...$('c').options].find(o => o.value == ou)?.textContent || await courseName(ou);
        $('tree').textContent = 'Reading course contents…';
        st.data = await collect(ou);
        log(`${st.name}: ${st.data.files.length} files found`);
      } catch (e) {
        st.data = { files: [], links: [] };
        log(`Could not read course ${ou}: ${e.message}`);
      }
      st.sel = new Set(st.data.files.map((f, i) => i)); // everything ticked by default
      $('f').value = '';
      renderTree();
      refreshCount();
    }

    async function fetchAll(list, onFile) {
      const pg = $('pg');
      pg.max = list.length; pg.value = 0;
      let ok = 0, fail = 0, bytes = 0;
      await pool(list, 3, async f => {
        try {
          const r = await onFile(f);
          if (r !== 'skipped') { ok++; bytes += r || 0; }
        } catch (e) { fail++; log(`FAILED ${f.path} (${e.message})`); }
        pg.value++;
      });
      return { ok, fail, bytes };
    }

    $('dir').onclick = async () => {
      let root;
      try { root = await window.showDirectoryPicker({ mode: 'readwrite' }); } catch { return; }
      setBusy(true);
      try {
        const top = await root.getDirectoryHandle(safe(st.name), { create: true });
        const list = matched(), skip = $('skip').checked;
        let skipped = 0;
        log(`Saving ${list.length} files into "${root.name}/${safe(st.name)}"…`);
        const r = await fetchAll(list, async f => {
          if (skip && await existsIn(top, f.path)) { skipped++; return 'skipped'; }
          const data = await getFile(st.ou, f);
          await writeIn(top, f.path, data);
          return data.length;
        });
        await writeIn(top, '_links.txt', new TextEncoder().encode(st.data.links.join('\n') + '\n'));
        log(`Done: ${r.ok} saved (${fmt(r.bytes)}), ${skipped} skipped, ${r.fail} failed.`);
      } catch (e) { log('Error: ' + e.message); }
      setBusy(false);
    };

    $('zip').onclick = async () => {
      setBusy(true);
      try {
        const list = matched(), entries = [];
        log(`Downloading ${list.length} files for ZIP…`);
        const r = await fetchAll(list, async f => {
          const data = await getFile(st.ou, f);
          entries.push({ name: `${safe(st.name)}/${f.path}`, data });
          return data.length;
        });
        entries.sort((a, b) => a.name.localeCompare(b.name));
        entries.push({ name: `${safe(st.name)}/_links.txt`, data: new TextEncoder().encode(st.data.links.join('\n') + '\n') });
        const blob = makeZip(entries);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = safe(st.name) + '.zip';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        log(`Done: ${r.ok} files (${fmt(blob.size)} ZIP), ${r.fail} failed.`);
      } catch (e) { log('Error: ' + e.message); }
      setBusy(false);
    };

    $('f').oninput = applySearch;
    $('c').onchange = () => load($('c').value);
    $('x').onclick = () => { host.style.display = 'none'; };

    (async () => {
      await loadVersions();
      const here = (location.pathname.match(/\/d2l\/(?:home|le\/content|le\/lessons|lms\/[^/]+)\/(\d+)/) || [])[1]
        || new URLSearchParams(location.search).get('ou');
      let courses = [];
      try { courses = await myCourses(); } catch (e) { log('Course list unavailable: ' + e.message); }
      if (here && !courses.some(c => c.id == here)) courses.unshift({ id: +here, name: await courseName(here) });
      courses.sort((a, b) => a.name.localeCompare(b.name));
      $('c').innerHTML = courses.map(c => `<option value="${c.id}">${c.name.replace(/</g, '&lt;')}</option>`).join('');
      if (!courses.length) { $('n').textContent = 'No courses found. Open a course page and run again.'; return; }
      const start = here || courses[0].id;
      $('c').value = start;
      await load(start);
    })();

    window.__d2lDl = { show: () => { host.style.display = ''; }, collect, getFile, makeZip, versions: V, state: st };
  }

  // Launcher button (bottom-right). Click it to open the panel.
  const btn = document.createElement('button');
  btn.textContent = '\u2B07 Files';
  btn.title = 'Bulk-download course files';
  btn.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483646;padding:8px 12px;' +
    'border-radius:20px;border:1px solid #555;background:#222;color:#fff;font:13px system-ui,sans-serif;' +
    'cursor:pointer;box-shadow:0 3px 12px rgba(0,0,0,.25)';
  btn.onclick = openPanel;
  document.body.appendChild(btn);
})();
