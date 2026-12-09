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
.amens-gate{position:fixed;inset:0;z-index:99999;display:flex;align-items:flex-end;justify-content:center;
  background:rgba(28,20,14,.55);padding:18px;box-sizing:border-box}
.amens-gate-card{width:100%;max-width:420px;background:#f7f1e8;border-radius:24px 24px 18px 18px;
  padding:22px 20px 20px;display:flex;flex-direction:column;gap:12px;
  box-shadow:0 -12px 40px rgba(0,0,0,.28);margin-bottom:env(safe-area-inset-bottom)}
.amens-gate-card img{width:56px;height:56px;border-radius:14px;object-fit:cover;align-self:center}
.amens-gate-card h2{margin:0;text-align:center;font:700 24px Literata,Georgia,serif;color:#2a2118}
.amens-gate-card p{margin:0;text-align:center;font:500 15px Manrope,sans-serif;color:#5a4a3c;line-height:1.45}
.amens-gate-card label{font:800 13px Manrope,sans-serif;color:#3c2b20}
.amens-gate-card input{width:100%;min-height:54px;border-radius:14px;border:1px solid #d8cbb8;
  padding:0 14px;font:600 16px Manrope,sans-serif;color:#2a2118;background:#fff;box-sizing:border-box}
.amens-gate-card button{min-height:54px;border:0;border-radius:14px;background:#3c2b20;color:#f7f1e8;
  font:800 16px Manrope,sans-serif;cursor:pointer}
.amens-gate-card button:disabled{opacity:.6}
.amens-gate-err{min-height:18px;margin:0;font:700 13px Manrope,sans-serif;color:#a33;text-align:center}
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
      // Offline / falha de rede: ainda libera no aparelho
      return true;
    }
  }

  function fechar(gate) {
    document.body.classList.remove('amens-locked');
    gate.remove();
  }

  function mostrarGate() {
    if (document.getElementById('amens-gate')) return;
    injectStyle();
    document.body.classList.add('amens-locked');

    const gate = document.createElement('div');
    gate.id = 'amens-gate';
    gate.className = 'amens-gate';
    gate.setAttribute('role', 'dialog');
    gate.setAttribute('aria-modal', 'true');
    gate.setAttribute('aria-labelledby', 'amens-gate-title');
    gate.innerHTML = `
      <form class="amens-gate-card" id="amens-gate-form">
        <img src="assets/images/icon-96.png" alt="" width="56" height="56">
        <h2 id="amens-gate-title">Bem-vindo(a)</h2>
        <p>Digite seu e-mail para entrar no app. É rápido e gratuito.</p>
        <label for="amens-gate-email">Seu e-mail</label>
        <input id="amens-gate-email" type="email" inputmode="email" autocomplete="email"
          placeholder="nome@email.com" required>
        <p class="amens-gate-err" id="amens-gate-err" role="status"></p>
        <button type="submit" id="amens-gate-btn">Entrar no app</button>
      </form>
    `;
    document.body.appendChild(gate);

    const input = document.getElementById('amens-gate-email');
    const err = document.getElementById('amens-gate-err');
    const btn = document.getElementById('amens-gate-btn');
    setTimeout(() => input.focus(), 200);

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
      fechar(gate);
    });
  }

  function init() {
    if (isExempt()) return;
    if (getEmail()) return;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mostrarGate);
    } else {
      mostrarGate();
    }
  }

  window.ACESSO = { getEmail, setEmail };
  init();
})();
