/* Entry: take over /d2l/home?lightspace (or any /d2l/ page with #lightspace; the old ?satchel / #satchel still work); elsewhere add a small launcher. */
(() => {
  if (location.origin === PrinterBeta.nypOrigin) {
    PrinterBeta.startPortal();
    return;
  }
  const isRoute = /[?&](lightspace|satchel)\b/.test(location.search) || /^#(lightspace|satchel)$/.test(location.hash);
  if (isRoute) {
    // Stop Brightspace's own page from loading its scripts and styles, then draw Lightspace instead.
    // (document.open/write can't be used here: browsers ignore document.open() once window.stop() has run.)
    try { window.stop(); } catch { /* ignore */ }
    const build = () => {
      const html = document.documentElement || document.appendChild(document.createElement('html'));
      html.setAttribute('lang', 'en');
      while (html.firstChild) html.removeChild(html.firstChild); // drop whatever of Brightspace's page was parsed
      const head = document.createElement('head'), body = document.createElement('body');
      html.append(head, body);
      const meta = document.createElement('meta'); meta.setAttribute('charset', 'utf-8');
      const vp = document.createElement('meta'); vp.name = 'viewport'; vp.content = 'width=device-width,initial-scale=1';
      const title = document.createElement('title'); title.textContent = 'Lightspace';
      head.append(meta, vp, title);
      const root = document.createElement('div'); root.id = 'lightspace-root'; body.appendChild(root);
      return root;
    };
    UI.mount(build());
    return;
  }
  const addLauncher = () => {
    if (document.getElementById('lightspace-launch') || !document.body) return;
    const a = document.createElement('a');
    a.id = 'lightspace-launch'; a.href = '/d2l/home?lightspace'; a.innerHTML = Brand.mark('', 'width="16" height="16" style="display:inline-block;vertical-align:-3px;margin-right:6px"') + 'Open Lightspace';
    a.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483646;padding:9px 14px;border-radius:20px;background:#0F766E;color:#fff;' +
      'font:600 13px system-ui,sans-serif;text-decoration:none;box-shadow:0 3px 12px rgba(0,0,0,.25)';
    document.body.appendChild(a);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addLauncher); else addLauncher();
})();

