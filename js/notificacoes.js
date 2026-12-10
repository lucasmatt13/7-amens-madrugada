(() => {
  'use strict';

  const CFG_KEY = 'amens-notif-cfg-v1';
  const BROADCAST_KEY = 'amens-notif-broadcast-v1';
  const FIRED_KEY = 'amens-notif-fired-v1';

  function lerCfg() {
    try { return JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch { return {}; }
  }

  function salvarCfg(cfg) {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch {}
  }

  function lerBroadcast() {
    try { return JSON.parse(localStorage.getItem(BROADCAST_KEY) || 'null'); } catch { return null; }
  }

  function salvarBroadcast(msg) {
    try { localStorage.setItem(BROADCAST_KEY, JSON.stringify(msg)); } catch {}
  }

  function emailAtual() {
    try {
      if (window.ACESSO && window.ACESSO.getEmail) return window.ACESSO.getEmail() || '';
      return (localStorage.getItem('amens-email-v1') || '').trim().toLowerCase();
    } catch {
      return '';
    }
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  async function pedirPermissao() {
    if (!('Notification' in window)) return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return Notification.requestPermission();
  }

  async function registrarPush(hora) {
    const email = emailAtual();
    if (!email) return { ok: false, error: 'no_email' };
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return { ok: false, error: 'unsupported' };
    }
    const perm = await pedirPermissao();
    if (perm !== 'granted') return { ok: false, error: perm };

    try {
      const vapid = await fetch('/api/push/vapid', { cache: 'no-store' }).then((r) => r.json());
      if (!vapid || !vapid.ok || !vapid.publicKey) return { ok: false, error: 'vapid_missing' };

      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapid.publicKey)
        });
      }

      const cfgHora = String(hora || lerCfg().hora || '07:00').slice(0, 5);
      const r = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          hora: cfgHora,
          subscription: sub.toJSON()
        })
      });
      const j = await r.json().catch(() => ({}));
      return { ok: !!j.ok, ...j };
    } catch (err) {
      return { ok: false, error: 'subscribe_fail' };
    }
  }

  async function mostrar({ titulo, corpo, url, tag }) {
    const perm = await pedirPermissao();
    if (perm !== 'granted') return { ok: false, perm };

    const opts = {
      body: corpo,
      icon: 'assets/images/icon-192.png',
      badge: 'assets/images/icon-96.png',
      tag: tag || 'amens-' + Date.now(),
      renotify: true,
      data: { url: url || 'index.html' }
    };

    try {
      const reg = await navigator.serviceWorker?.ready;
      if (reg) {
        await reg.showNotification(titulo, opts);
        return { ok: true, via: 'sw' };
      }
    } catch {}

    new Notification(titulo, opts);
    return { ok: true, via: 'page' };
  }

  function salmoDeHoje() {
    if (window.DIARIO) return DIARIO.getSalmoDoDia();
    if (window.MENSAGENS) {
      const s = MENSAGENS.filter((m) => /^Salmos\b/i.test(m.ref));
      const lista = s.length ? s : MENSAGENS;
      const i = Math.floor(Date.now() / 86400000) % lista.length;
      return lista[i];
    }
    return null;
  }

  function mensagemDeHoje() {
    if (window.DIARIO) return DIARIO.getMensagemDoDia();
    if (window.MENSAGENS) {
      const i = Math.floor(Date.now() / 86400000) % MENSAGENS.length;
      return MENSAGENS[i];
    }
    return null;
  }

  async function notificarSalmo() {
    const s = salmoDeHoje();
    if (!s) return { ok: false, erro: 'Sem salmo' };
    return mostrar({
      titulo: 'Salmo do dia · ' + s.ref,
      corpo: s.texto,
      url: 'index.html#mensagem',
      tag: 'amens-salmo'
    });
  }

  async function notificarMensagem() {
    const m = mensagemDeHoje();
    if (!m) return { ok: false, erro: 'Sem mensagem' };
    return mostrar({
      titulo: 'Mensagem do dia · ' + m.ref,
      corpo: m.texto,
      url: 'index.html#mensagem',
      tag: 'amens-msg'
    });
  }

  async function notificarTeste(texto) {
    return mostrar({
      titulo: '7 Améns · Teste',
      corpo: texto || 'Notificação de teste funcionando neste aparelho.',
      url: 'mais.html',
      tag: 'amens-teste'
    });
  }

  async function notificarCustom(titulo, corpo) {
    return mostrar({
      titulo: titulo || '7 Améns da Madrugada',
      corpo: corpo || '',
      url: 'index.html',
      tag: 'amens-admin'
    });
  }

  function jaDisparou(chave) {
    try {
      const map = JSON.parse(sessionStorage.getItem(FIRED_KEY) || '{}');
      return !!map[chave];
    } catch { return false; }
  }

  function marcarDisparo(chave) {
    try {
      const map = JSON.parse(sessionStorage.getItem(FIRED_KEY) || '{}');
      map[chave] = Date.now();
      sessionStorage.setItem(FIRED_KEY, JSON.stringify(map));
    } catch {}
  }

  function checarAgendamentos() {
    const cfg = lerCfg();
    if (!cfg.ativo || !cfg.hora) return;
    if (Notification.permission !== 'granted') return;

    const agora = new Date();
    const [h, m] = String(cfg.hora).split(':').map(Number);
    if (agora.getHours() !== h || agora.getMinutes() !== m) return;

    const dia = agora.toDateString();
    const tipo = cfg.tipo || 'salmo';
    const chave = dia + ':' + tipo;
    if (jaDisparou(chave)) return;
    marcarDisparo(chave);

    if (tipo === 'mensagem') notificarMensagem();
    else if (tipo === 'lembrete') {
      mostrar({
        titulo: 'Hora da oração',
        corpo: 'Chegou o momento da sua madrugada. Que a paz do Senhor esteja com você.',
        url: 'novena.html',
        tag: 'amens-lembrete'
      });
    } else {
      notificarSalmo();
    }
  }

  function iniciarRelogio() {
    checarAgendamentos();
    clearInterval(window.__amensNotifTimer);
    window.__amensNotifTimer = setInterval(checarAgendamentos, 20000);
    // registra push no servidor quando já tem e-mail + permissão
    if (Notification.permission === 'granted' && emailAtual()) {
      registrarPush().catch(() => {});
    }
  }

  window.NOTIF = {
    pedirPermissao,
    mostrar,
    notificarSalmo,
    notificarMensagem,
    notificarTeste,
    notificarCustom,
    registrarPush,
    lerCfg,
    salvarCfg,
    lerBroadcast,
    salvarBroadcast,
    salmoDeHoje,
    mensagemDeHoje,
    iniciarRelogio
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciarRelogio);
  } else {
    iniciarRelogio();
  }
})();
