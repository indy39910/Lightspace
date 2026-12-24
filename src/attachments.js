const AnnouncementAttachments = (() => {
  const { esc } = Core;
  let active;

  const extension = (name) => /\.([a-z0-9]{1,8})$/i.exec(name || '')?.[1].toLowerCase() || '';
  function displaySize(size) {
    if (size == null || !Number.isFinite(Number(size)) || size < 0) return '';
    if (size < 1024) return size + ' B';
    const unit = size < 1024 ** 2 ? 'KB' : size < 1024 ** 3 ? 'MB' : 'GB';
    const value = size / 1024 ** ({ KB: 1, MB: 2, GB: 3 }[unit]);
    return new Intl.NumberFormat('en-SG', { maximumFractionDigits: 1 }).format(value) + ' ' + unit;
  }

  function closePreview(view) {
    view.preview?.controller.abort();
    if (view.preview?.url) URL.revokeObjectURL(view.preview.url);
    view.preview = null;
  }

  function leave() {
    if (!active) return;
    closePreview(active);
    active = null;
  }

  const fetchFile = (view, file, signal) => Data.attachment(view.ou, view.newsId, file.id, signal);

  function paint(view) {
    if (!view || view !== active || !view.root.isConnected) return;
    const focused = document.activeElement?.dataset;
    const { preview } = view;
    view.root.innerHTML = `<div class="ph"><h3 id="attachment-heading">Attachments</h3>
      ${view.files.length > 1 ? `<button type="button" class="btn" data-a="c-attachment-zip" ${view.zipping ? 'aria-disabled="true"' : ''}>Download all (ZIP)</button>` : ''}</div>
      ${view.zipStatus ? `<p class="sub">${esc(view.zipStatus)}</p>` : ''}
      <div>${view.files.map((file) => {
        const id = esc(file.id), name = esc(file.name), size = displaySize(file.size);
        return `<div class="attachment-entry"><div class="attachment-row">
          <button class="file hov" type="button" data-a="c-attachment-preview" data-id="${id}" aria-pressed="${preview?.file.id === file.id}">
            <span aria-hidden="true">${Kit.extBadge(extension(file.name))}</span><span><span class="n">${name}</span>${size ? `<small>${esc(size)}</small>` : ''}</span></button>
          <button type="button" class="btn" data-a="c-attachment-download" data-id="${id}" aria-label="Download ${name}" ${view.downloading.has(file.id) ? 'aria-disabled="true"' : ''}>Download</button></div>
          ${view.errors.has(file.id) ? `<p class="note attachment-error">Couldn't load this file. <a class="link" href="${esc(Kit.safeHref(view.href))}" target="_blank" rel="noopener">Open in Brightspace ${Kit.outGlyph}${Kit.blankNote}</a></p>` : ''}
        </div>`;
      }).join('')}</div>
      ${preview ? `<div class="attachment-preview" role="region" aria-label="Attachment preview">
        <strong>${esc(preview.file.name)}</strong><div data-attachment-body></div></div>` : ''}`;

    if (focused?.a?.startsWith('c-attachment-')) {
      const control = [...view.root.querySelectorAll('[data-a]')].find((button) =>
        button.dataset.a === focused.a && button.dataset.id === focused.id);
      control?.focus();
    }
    if (!preview) return;
    const box = view.root.querySelector('[data-attachment-body]');
    const { kind, url, text, file } = preview;
    if (kind === 'loading') box.innerHTML = '<p class="sub">Loading preview…</p>';
    if (kind === 'none') box.innerHTML = '<p class="sub">Preview unavailable for this file type. Use Download to open it.</p>';
    if (kind === 'pdf') box.innerHTML = `<iframe class="pv-frame" src="${esc(url)}" title="${esc(file.name)}"></iframe>`;
    if (kind === 'image') box.innerHTML = `<img src="${esc(url)}" alt="${esc(file.name)}">`;
    if (kind === 'media') box.innerHTML = `<video src="${esc(url)}" controls aria-label="${esc(file.name)}"></video>`;
    if (kind === 'page') Kit.sanitizeInto(box, text, { images: false });
    if (kind === 'text') Kit.textPreviewInto(box, text, extension(file.name));
  }

  async function select(view, file) {
    const toggle = view.preview?.file.id === file.id;
    closePreview(view);
    if (toggle) { paint(view); return; }
    view.errors.delete(file.id);
    const preview = { file, controller: new AbortController(), kind: 'loading' };
    view.preview = preview;
    paint(view);
    try {
      const blob = await fetchFile(view, file, preview.controller.signal);
      const type = blob.type.split(';')[0], kind = Kit.previewKind(extension(file.name));
      if (kind === 'text' || kind === 'page') {
        preview.text = await blob.slice(0, 200000).text();
        preview.kind = kind;
      } else {
        const allowed = (kind === 'pdf' && type === 'application/pdf') ||
          (kind === 'image' && type.startsWith('image/') && !type.includes('svg')) || // an SVG opened from a blob: address can run scripts
          (kind === 'media' && /^(audio|video)\//.test(type));
        preview.kind = allowed ? kind : 'none';
        if (allowed && view.preview === preview) preview.url = URL.createObjectURL(blob);
      }
    } catch {
      if (view.preview === preview) {
        view.preview = null;
        view.errors.add(file.id);
      }
    }
    if (preview.controller.signal.aborted) return;
    paint(view);
    view.announce(view.errors.has(file.id) ? `Couldn't load ${file.name}.` : `Preview of ${file.name} ${preview.kind === 'none' ? 'is unavailable' : 'opened'}.`);
  }

  async function download(view, file) {
    if (view.downloading.has(file.id)) return;
    view.downloading.add(file.id);
    view.errors.delete(file.id);
    paint(view);
    try { Kit.saveBlob(await fetchFile(view, file), Kit.safeName(file.name)); }
    catch { view.errors.add(file.id); view.announce(`Couldn't load ${file.name}.`); }
    finally { view.downloading.delete(file.id); paint(view); }
  }

  async function downloadZip(view) {
    if (view.zipping) return;
    view.zipping = true;
    view.zipStatus = 'Preparing ZIP…';
    paint(view);
    const results = await Promise.allSettled(view.files.map(async (file) =>
      new Uint8Array(await (await fetchFile(view, file)).arrayBuffer())));
    const entries = [], names = Kit.uniquePaths(view.files.map((file) => Kit.safeName(file.name)));
    results.forEach((result, i) => {
      const file = view.files[i];
      if (result.status === 'rejected') { view.errors.add(file.id); return; }
      view.errors.delete(file.id);
      entries.push({ name: names[i], data: result.value });
    });
    const failed = view.files.length - entries.length;
    try {
      if (entries.length) Kit.saveBlob(Kit.makeZip(entries), Kit.safeName(view.title) + '.zip');
      view.zipStatus = failed ? `${entries.length ? 'ZIP downloaded. ' : ''}${failed} ${failed === 1 ? 'file' : 'files'} could not be loaded.` : 'ZIP downloaded.';
    } catch { view.zipStatus = "Couldn't create the ZIP. Try downloading the files individually."; }
    view.zipping = false;
    paint(view);
    view.announce(view.zipStatus);
  }

  function show(root, ou, news, announce) {
    if (!root || !news?.files?.length) { leave(); return; }
    if (active?.ou !== ou || active?.newsId !== news.id) leave();
    if (!active) active = { ou, newsId: news.id, errors: new Set(), downloading: new Set(), preview: null, zipping: false };
    Object.assign(active, { root, announce, title: news.title, href: news.href,
      files: news.files.map((file) => ({ ...file, id: String(file.id), name: file.name || 'Attachment' })) });
    if (active.preview && !active.files.some((file) => file.id === active.preview.file.id)) closePreview(active);
    paint(active);
  }

  function onClick(button) {
    const action = button.dataset.a;
    if (!action.startsWith('c-attachment-')) return false;
    const view = active;
    if (!view || !view.root.contains(button)) return true;
    if (action === 'c-attachment-zip') downloadZip(view);
    const file = view.files.find((item) => item.id === button.dataset.id);
    if (file && action === 'c-attachment-preview') select(view, file);
    if (file && action === 'c-attachment-download') download(view, file);
    return true;
  }

  return { show, leave, onClick };
})();
