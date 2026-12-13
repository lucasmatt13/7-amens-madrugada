(() => {
  'use strict';

  const KEY = 'amens-email-v1';

  function getEmail() {
    try { return (localStorage.getItem(KEY) || '').trim().toLowerCase(); }
    catch { return ''; }
  }

  function setEmail(email) {
    try { localStorage.setItem(KEY, email); } catch {}
  }

  function valid(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(email) && email.length <= 120;
  }

  async function puxarProgresso(email) {
    if (!email) return;
    try {
      const r = await fetch('/api/progress?email=' + encodeURIComponent(email), { cache: 'no-store' });
      const j = await r.json();
      if (!j || !j.ok || !j.progress) return;
      const remote = j.progress;
      let local = {};
      try { local = JSON.parse(localStorage.getItem('amens-progresso-v1') || '{}') || {}; } catch {}
      const remoteAt = Date.parse(remote.atualizadoEm || 0) || 0;
      const localAt = Date.parse(local.atualizadoEm || 0) || 0;
      const countDias = (p) => Object.keys((p && p.dias) || {}).length;
      const remoteN = countDias(remote);
      const localN = countDias(local);
      if (remoteAt >= localAt || remoteN > localN || remote.nota === 'admin-unlock' || remote.nota === 'migracao-suporte') {
        localStorage.setItem('amens-progresso-v1', JSON.stringify(remote));
      } else if (local.dias) {
        await fetch('/api/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, progress: local }),
          keepalive: true
        });
      }
    } catch {}
  }

  function forcarSwNovo() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => {
        try { reg.update(); } catch {}
        if (reg.waiting) {
          try { reg.waiting.postMessage({ type: 'skip-waiting' }); } catch {}
        }
      });
    }).catch(() => {});
  }

  function init() {
    document.documentElement.classList.remove('amens-need-email');
    if (document.body) document.body.classList.remove('amens-locked');
    const leftover = document.getElementById('amens-gate');
    if (leftover) leftover.remove();
    forcarSwNovo();
    const email = getEmail();
    if (email) puxarProgresso(email);
  }

  window.ACESSO = {
    getEmail,
    setEmail,
    valid,
    syncProgress: () => puxarProgresso(getEmail())
  };
  init();
})();
