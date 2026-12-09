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
          visit: !!visit
        }),
        keepalive: true
      });
    } catch {}
  }

  let first = shouldCountVisit();
  ping(first);
  setInterval(() => ping(false), 45000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') ping(false);
  });
})();
