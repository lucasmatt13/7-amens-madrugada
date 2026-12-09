(() => {
  'use strict';

  const KEY = 'amens-sid-v1';
  const VISIT_KEY = 'amens-visit-marked-v1';

  function sid() {
    try {
      let id = localStorage.getItem(KEY);
      if (!id) {
        id = (crypto.randomUUID && crypto.randomUUID()) ||
          ('s' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
        localStorage.setItem(KEY, id);
      }
      return id;
    } catch {
      return 'anon-' + Date.now();
    }
  }

  function pageName() {
    return (location.pathname.split('/').pop() || 'index.html').toLowerCase() || 'index.html';
  }

  function standalone() {
    return window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
  }

  function shouldCountVisit() {
    try {
      const day = new Date().toISOString().slice(0, 10);
      const prev = localStorage.getItem(VISIT_KEY);
      if (prev === day) return false;
      localStorage.setItem(VISIT_KEY, day);
      return true;
    } catch {
      return true;
    }
  }

  const INSTALL_MARK = 'amens-install-counted-v1';

  function memberEmail() {
    try {
      if (window.ACESSO && window.ACESSO.getEmail) return window.ACESSO.getEmail() || '';
      return (localStorage.getItem('amens-email-v1') || '').trim().toLowerCase();
    } catch { return ''; }
  }

  async function ping(visit) {
    // Não rastreia o próprio admin
    if (/admin\.html$/i.test(pageName())) return;
    try {
      await fetch('/api/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: sid(),
          page: pageName(),
          ua: navigator.userAgent.slice(0, 160),
          standalone: standalone(),
          email: memberEmail(),
          visit: !!visit
        }),
        keepalive: true
      });
    } catch {}
  }

  async function reportInstall(source) {
    if (/admin\.html$/i.test(pageName())) return;
    try {
      if (localStorage.getItem(INSTALL_MARK) === '1') return;
    } catch {}
    try {
      const r = await fetch('/api/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: sid(), source: source || 'unknown' }),
        keepalive: true
      });
      const j = await r.json().catch(() => ({}));
      if (j && j.ok) {
        try { localStorage.setItem(INSTALL_MARK, '1'); } catch {}
      }
    } catch {}
  }

  function trackInstalls() {
    window.addEventListener('appinstalled', () => reportInstall('appinstalled'));
    // iOS / abertura pelo ícone: conta 1x por aparelho
    if (standalone()) reportInstall('standalone_open');
  }

  let first = shouldCountVisit();
  ping(first);
  trackInstalls();
  setInterval(() => ping(false), 20000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') ping(false);
  });
  window.addEventListener('focus', () => ping(false));
  document.addEventListener('click', () => ping(false), { once: true, capture: true });

  window.AMENS_ANALYTICS = { sid, reportInstall, ping };
})();
