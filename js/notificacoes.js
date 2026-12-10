(() => {
  'use strict';

  const CFG_KEY = 'amens-notif-cfg-v1';
  const BROADCAST_KEY = 'amens-notif-broadcast-v1';
  const FIRED_KEY = 'amens-notif-fired-v1';
  const PUSH_FLAG = 'amens-push-ok-v1';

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

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true;
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function absUrl(path) {
    try { return new URL(path, location.href).href; } catch { return path; }
  }

  async function garantirSW() {
    if (!('serviceWorker' in navigator)) return null;
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      const swUrl = new URL('sw.js', location.href).pathname;
      reg = await navigator.serviceWorker.register(swUrl);
    }
    try { reg.update(); } catch (_) {}
    return navigator.serviceWorker.ready;
  }

  async function pedirPermissao() {
    if (!('Notification' in window)) return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return Notification.requestPermission();
  }

  function statusPush() {
    const cfg = lerCfg();
    const email = emailAtual();
    const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
    const pushOk = localStorage.getItem(PUSH_FLAG) === '1';
    const supportPush = ('serviceWorker' in navigator) && ('PushManager' in window);
    return {
      email,
      perm,
      hora: cfg.hora || '07:30',
      ativo: !!cfg.ativo,
      pushOk,
      supportPush,
      standalone: isStandalone(),
      ios: isIOS()
    };
  }

  async function registrarPush(hora, opts = {}) {
    const email = emailAtual();
    if (!email) return { ok: false, error: 'no_email', message: 'Entre com seu e-mail de acesso primeiro.' };

    if (!('Notification' in window)) {
      return { ok: false, error: 'unsupported', message: 'Este aparelho não suporta notificações no navegador.' };
    }

    // iPhone: Web Push só funciona no app instalado (tela inicial)
    if (isIOS() && !isStandalone()) {
      return {
        ok: false,
        error: 'ios_install',
        message: 'No iPhone, abra pelo ícone na tela inicial (app instalado) e ative de novo.'
      };
    }

    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return {
        ok: false,
        error: 'unsupported',
        message: isIOS()
          ? 'Atualize o iOS (16.4+) e abra pelo ícone instalado.'
          : 'Este navegador não suporta push. Use Chrome/Edge ou o app instalado.'
      };
    }

    const perm = await pedirPermissao();
    if (perm !== 'granted') {
      return {
        ok: false,
        error: perm,
        message: perm === 'denied'
          ? 'Notificações bloqueadas. Libere em Ajustes do celular para este app.'
          : 'Permissão não concedida.'
      };
    }

    try {
      const vapid = await fetch('/api/push/vapid', { cache: 'no-store' }).then((r) => r.json());
      if (!vapid || !vapid.ok || !vapid.publicKey) {
        return { ok: false, error: 'vapid_missing', message: 'Servidor de push indisponível. Tente em instantes.' };
      }

      const reg = await garantirSW();
      if (!reg) return { ok: false, error: 'no_sw', message: 'Service Worker não iniciou. Feche e abra o app.' };

      // espera o SW controlar a página (importante no 1º open do PWA)
      if (!navigator.serviceWorker.controller) {
        await new Promise((resolve) => {
          const t = setTimeout(resolve, 2500);
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            clearTimeout(t);
            resolve();
          }, { once: true });
        });
      }

      let sub = await reg.pushManager.getSubscription();
      if (sub && opts.force) {
        try { await sub.unsubscribe(); } catch (_) {}
        sub = null;
      }
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapid.publicKey)
        });
      }

      const cfgHora = String(hora || lerCfg().hora || '07:30').slice(0, 5);
      const r = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          hora: cfgHora,
          subscription: sub.toJSON(),
          ua: (navigator.userAgent || '').slice(0, 160),
          standalone: isStandalone()
        })
      });
      const j = await r.json().catch(() => ({}));
      if (!j.ok) {
        return { ok: false, error: j.error || 'subscribe_fail', message: 'Não gravou o push no servidor. Tente de novo.' };
      }

      try { localStorage.setItem(PUSH_FLAG, '1'); } catch {}
      salvarCfg({
        ...lerCfg(),
        ativo: true,
        hora: cfgHora,
        tipo: 'lembrete',
        push: true,
        em: Date.now()
      });

      return {
        ok: true,
        email,
        hora: cfgHora,
        devices: j.devices || 1,
        message: 'Push ativo às ' + cfgHora + ' para ' + email + '.'
      };
    } catch (err) {
      return {
        ok: false,
        error: 'subscribe_fail',
        message: 'Falha ao ativar push. Feche o app, abra pelo ícone e tente de novo.'
      };
    }
  }

  async function pedirTesteServidor() {
    const email = emailAtual();
    if (!email) return { ok: false, error: 'no_email' };
    try {
      const r = await fetch('/api/push/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const j = await r.json().catch(() => ({}));
      return { ok: !!j.ok, ...j };
    } catch {
      return { ok: false, error: 'network' };
    }
  }

  async function ativarCompleto(hora) {
    const cfgHora = String(hora || lerCfg().hora || '07:30').slice(0, 5);
    const reg = await registrarPush(cfgHora, { force: false });
    if (!reg.ok) {
      // tenta 1x forçando nova inscrição
      if (reg.error === 'subscribe_fail') {
        const again = await registrarPush(cfgHora, { force: true });
        if (!again.ok) return again;
        Object.assign(reg, again);
      } else {
        return reg;
      }
    }

    // feedback imediato no aparelho (Salmo)
    const salmo = salmoDeHoje();
    await mostrar({
      titulo: salmo ? ('Salmo do dia · ' + salmo.ref) : 'Salmo do dia',
      corpo: salmo ? salmo.texto : 'Seu Salmo diário chegará todo dia às 07:30.',
      url: 'index.html#mensagem',
      tag: 'amens-salmo-local'
    });

    // tenta push real pelo servidor (funciona com app fechado)
    const ping = await pedirTesteServidor();
    return {
      ok: true,
      ...reg,
      pingOk: !!ping.ok,
      message: ping.ok
        ? ('Pronto! Você receberá o Salmo do dia todo dia às 07:30.')
        : ('Ativado. Push no servidor: ' + (ping.error || 'pendente') + '.')
    };
  }

  async function mostrar({ titulo, corpo, url, tag }) {
    const perm = await pedirPermissao();
    if (perm !== 'granted') return { ok: false, perm };

    const opts = {
      body: corpo,
      icon: absUrl('assets/images/icon-192.png'),
      badge: absUrl('assets/images/icon-96.png'),
      tag: tag || 'amens-' + Date.now(),
      renotify: true,
      data: { url: url || 'index.html' }
    };

    try {
      const reg = await garantirSW();
      if (reg) {
        await reg.showNotification(titulo, opts);
        return { ok: true, via: 'sw' };
      }
    } catch {}

    try {
      new Notification(titulo, opts);
      return { ok: true, via: 'page' };
    } catch {
      return { ok: false, perm: 'failed' };
    }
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
    const tipo = cfg.tipo || 'lembrete';
    const chave = dia + ':' + tipo;
    if (jaDisparou(chave)) return;
    marcarDisparo(chave);

    if (tipo === 'mensagem') notificarMensagem();
    else if (tipo === 'salmo') notificarSalmo();
    else {
      mostrar({
        titulo: 'Hora da oração',
        corpo: 'Chegou o momento da sua madrugada. Que a paz do Senhor esteja com você.',
        url: 'novena.html',
        tag: 'amens-lembrete'
      });
    }
  }

  function iniciarRelogio() {
    checarAgendamentos();
    clearInterval(window.__amensNotifTimer);
    window.__amensNotifTimer = setInterval(checarAgendamentos, 20000);

    // re-sincroniza push se já estava ativo
    setTimeout(() => {
      const st = statusPush();
      if (st.perm === 'granted' && st.email && st.ativo) {
        registrarPush(st.hora).catch(() => {});
      }
    }, 1200);
  }

  window.NOTIF = {
    pedirPermissao,
    mostrar,
    notificarSalmo,
    notificarMensagem,
    notificarTeste,
    notificarCustom,
    registrarPush,
    ativarCompleto,
    pedirTesteServidor,
    statusPush,
    lerCfg,
    salvarCfg,
    lerBroadcast,
    salvarBroadcast,
    salmoDeHoje,
    mensagemDeHoje,
    iniciarRelogio,
    isStandalone,
    isIOS
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciarRelogio);
  } else {
    iniciarRelogio();
  }
})();
