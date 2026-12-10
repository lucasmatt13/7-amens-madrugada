(() => {
  'use strict';

  const KEY = 'amens-email-v1';
  const STYLE_ID = 'amens-access-style';

  function pageName() {
    return (location.pathname.split('/').pop() || 'index.html').toLowerCase() || 'index.html';
  }

  function isExempt() {
    return /admin\.html$/i.test(pageName());
  }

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

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = `
html.amens-need-email,html.amens-need-email body{background:#2a2118!important}
html.amens-need-email body > *:not(#amens-gate){visibility:hidden!important;pointer-events:none!important}
.amens-gate{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;
  padding:24px 18px;box-sizing:border-box;visibility:visible!important;pointer-events:auto!important;
  background:linear-gradient(165deg,#2a2118 0%,#3c2b20 42%,#1c1612 100%);overflow:auto}
.amens-gate::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.35;
  background:radial-gradient(ellipse 70% 50% at 50% 0%,rgba(226,196,122,.35),transparent 70%)}
.amens-gate-card{position:relative;width:100%;max-width:400px;display:flex;flex-direction:column;gap:14px;
  padding:28px 22px 24px;border-radius:22px;background:rgba(247,241,232,.96);
  box-shadow:0 24px 60px rgba(0,0,0,.35);box-sizing:border-box}
.amens-gate-brand{display:flex;flex-direction:column;align-items:center;gap:10px;margin-bottom:4px}
.amens-gate-brand img{width:72px;height:72px;border-radius:18px;object-fit:cover;
  box-shadow:0 8px 24px rgba(60,43,32,.25)}
.amens-gate-brand strong{font:700 22px Literata,Georgia,serif;color:#2a2118;text-align:center;line-height:1.2}
.amens-gate-card h2{margin:0;text-align:center;font:700 20px Literata,Georgia,serif;color:#2a2118}
.amens-gate-card > p{margin:0;text-align:center;font:500 15px Manrope,sans-serif;color:#5a4a3c;line-height:1.45}
.amens-gate-card label{font:800 13px Manrope,sans-serif;color:#3c2b20}
.amens-gate-card input{width:100%;min-height:54px;border-radius:14px;border:1.5px solid #d8cbb8;
  padding:0 14px;font:600 16px Manrope,sans-serif;color:#2a2118;background:#fff;box-sizing:border-box}
.amens-gate-card input:focus{outline:2px solid #e2c47a;outline-offset:1px;border-color:#c4a86a}
.amens-gate-card button{min-height:54px;border:0;border-radius:14px;background:#3c2b20;color:#f7f1e8;
  font:800 16px Manrope,sans-serif;cursor:pointer;margin-top:2px}
.amens-gate-card button:disabled{opacity:.6;cursor:wait}
.amens-gate-err{min-height:18px;margin:0;font:700 13px Manrope,sans-serif;color:#a33;text-align:center}
.amens-gate-note{margin:0;text-align:center;font:500 12px Manrope,sans-serif;color:#8a7a6a}
body.amens-locked{overflow:hidden}
`;
    document.head.appendChild(s);
  }

  async function registrar(email) {
    try {
      const r = await fetch('/api/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          ua: (navigator.userAgent || '').slice(0, 160),
          page: pageName()
        }),
        keepalive: true
      });
      return r.ok;
    } catch {
      return true;
    }
  }

  async function puxarProgresso(email) {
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
      // Prefere o remoto se for mais novo OU se o admin liberou mais dias (migração)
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

  function liberar(gate) {
    document.documentElement.classList.remove('amens-need-email');
    document.body.classList.remove('amens-locked');
    if (gate) gate.remove();
  }

  function mostrarGate() {
    if (document.getElementById('amens-gate')) return;
    injectStyle();
    document.documentElement.classList.add('amens-need-email');
    if (document.body) document.body.classList.add('amens-locked');

    const mount = () => {
      if (document.getElementById('amens-gate')) return;
      const gate = document.createElement('div');
      gate.id = 'amens-gate';
      gate.className = 'amens-gate';
      gate.setAttribute('role', 'dialog');
      gate.setAttribute('aria-modal', 'true');
      gate.setAttribute('aria-labelledby', 'amens-gate-title');
      gate.innerHTML = `
        <form class="amens-gate-card" id="amens-gate-form">
          <div class="amens-gate-brand">
            <img src="assets/images/icon-96.png" alt="" width="72" height="72">
            <strong>7 Améns da Madrugada</strong>
          </div>
          <h2 id="amens-gate-title">Entrar no app</h2>
          <p>Digite seu e-mail para liberar o acesso e salvar seu progresso.</p>
          <label for="amens-gate-email">E-mail</label>
          <input id="amens-gate-email" type="email" inputmode="email" autocomplete="email"
            placeholder="nome@email.com" required>
          <p class="amens-gate-err" id="amens-gate-err" role="status"></p>
          <button type="submit" id="amens-gate-btn">Continuar</button>
          <p class="amens-gate-note">Qualquer e-mail válido libera. Seu progresso fica ligado a este e-mail.</p>
        </form>
      `;
      document.body.appendChild(gate);

      const input = document.getElementById('amens-gate-email');
      const err = document.getElementById('amens-gate-err');
      const btn = document.getElementById('amens-gate-btn');
      setTimeout(() => input.focus(), 120);

      document.getElementById('amens-gate-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = String(input.value || '').trim().toLowerCase();
        if (!valid(email)) {
          err.textContent = 'Digite um e-mail válido.';
          input.focus();
          return;
        }
        btn.disabled = true;
        err.textContent = 'Abrindo…';
        await registrar(email);
        setEmail(email);
        await puxarProgresso(email);
        try {
          if (window.AMENS_ANALYTICS && window.AMENS_ANALYTICS.ping) {
            window.AMENS_ANALYTICS.ping(false);
          }
        } catch {}
        liberar(gate);
        // recarrega pra aplicar progresso na home
        location.reload();
      });
    };

    if (document.body) mount();
    else document.addEventListener('DOMContentLoaded', mount);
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
    forcarSwNovo();
    if (isExempt()) {
      document.documentElement.classList.remove('amens-need-email');
      return;
    }
    injectStyle();
    if (getEmail()) {
      document.documentElement.classList.remove('amens-need-email');
      puxarProgresso(getEmail());
      return;
    }
    document.documentElement.classList.add('amens-need-email');
    mostrarGate();
  }

  window.ACESSO = {
    getEmail,
    setEmail,
    valid,
    syncProgress: () => {
      const email = getEmail();
      if (email) return puxarProgresso(email);
    }
  };
  init();
})();
