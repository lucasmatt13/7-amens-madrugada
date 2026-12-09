(() => {
  'use strict';

  let deferredPrompt = null;

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true;
  }

  function registrarSW() {
    if (!('serviceWorker' in navigator)) return;
    const swUrl = new URL('sw.js', location.href).pathname;
    navigator.serviceWorker.register(swUrl).then((reg) => {
      try { reg.update(); } catch (_) {}
      if (reg.waiting) reg.waiting.postMessage({ type: 'skip-waiting' });
      reg.addEventListener('updatefound', () => {
        const sw = reg.installing;
        if (!sw) return;
        sw.addEventListener('statechange', () => {
          if (sw.state === 'installed' && navigator.serviceWorker.controller) {
            try { sw.postMessage({ type: 'skip-waiting' }); } catch (_) {}
          }
        });
      });
    }).catch(() => {});
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      location.reload();
    });
  }

  function bannerHtml() {
    return `
      <div class="install-banner" id="install-banner" hidden>
        <div class="install-banner-copy">
          <strong>Instale o app</strong>
          <span>Acesse as orações pela tela inicial, mesmo offline.</span>
        </div>
        <div class="install-banner-actions">
          <button type="button" class="install-banner-btn" id="install-accept">Instalar</button>
          <button type="button" class="install-banner-dismiss" id="install-dismiss" aria-label="Agora não">×</button>
        </div>
      </div>
    `;
  }

  function mostrarBanner() {
    if (isStandalone()) return;
    if (sessionStorage.getItem('amens-install-hide') === '1') return;
    const el = document.getElementById('install-banner');
    if (!el) return;
    el.hidden = false;
  }

  function montarBanner() {
    if (document.getElementById('install-banner')) return;
    document.body.insertAdjacentHTML('beforeend', bannerHtml());
    const accept = document.getElementById('install-accept');
    const dismiss = document.getElementById('install-dismiss');

    accept?.addEventListener('click', async () => {
      if (!deferredPrompt) {
        alert('No iPhone: toque em Compartilhar → Adicionar à Tela de Início.\nNo Android: menu do navegador → Instalar app.');
        return;
      }
      deferredPrompt.prompt();
      try { await deferredPrompt.userChoice; } catch {}
      deferredPrompt = null;
      const el = document.getElementById('install-banner');
      if (el) el.hidden = true;
    });

    dismiss?.addEventListener('click', () => {
      sessionStorage.setItem('amens-install-hide', '1');
      const el = document.getElementById('install-banner');
      if (el) el.hidden = true;
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    montarBanner();
    mostrarBanner();
  });

  window.addEventListener('appinstalled', () => {
    const el = document.getElementById('install-banner');
    if (el) el.hidden = true;
    try {
      if (window.AMENS_ANALYTICS && AMENS_ANALYTICS.reportInstall) {
        AMENS_ANALYTICS.reportInstall('appinstalled');
      }
    } catch (_) {}
  });

  function init() {
    registrarSW();
    montarBanner();
    // iOS / browsers sem beforeinstallprompt: mostra dica depois de um pouco
    if (!isStandalone() && !deferredPrompt) {
      setTimeout(() => {
        if (!deferredPrompt && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
          mostrarBanner();
        }
      }, 3500);
    }
    document.documentElement.classList.toggle('is-standalone', isStandalone());
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.PWA = { isStandalone, mostrarBanner };
})();
