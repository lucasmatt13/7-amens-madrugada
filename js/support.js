(() => {
  'use strict';

  const SID_KEY = 'amens-sid-v1';
  const SEEN_KEY = 'suporte-amens-seen-at';

  function sid() {
    try {
      let id = localStorage.getItem(SID_KEY);
      if (!id) {
        id = (crypto.randomUUID && crypto.randomUUID()) ||
          ('s' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
        localStorage.setItem(SID_KEY, id);
      }
      return id;
    } catch {
      return 'anon-' + Date.now();
    }
  }

  function memberEmail() {
    try {
      if (window.ACESSO && window.ACESSO.getEmail) return window.ACESSO.getEmail() || '';
      return (localStorage.getItem('amens-email-v1') || '').trim().toLowerCase();
    } catch { return ''; }
  }

  function threadId() {
    const email = memberEmail();
    return email ? ('e:' + email) : sid();
  }

  function pageName() {
    return (location.pathname.split('/').pop() || 'index.html').toLowerCase() || 'index.html';
  }

  const icon = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/><path d="M8 11h8M8 15h5"/></svg>';
  const fab = document.createElement('button');
  fab.className = 'support-fab';
  fab.type = 'button';
  fab.setAttribute('aria-label', 'Abrir suporte ao cliente');
  fab.setAttribute('aria-haspopup', 'dialog');
  fab.innerHTML = `${icon}<span>Suporte</span>`;
  document.body.append(fab);

  const dialog = document.createElement('dialog');
  dialog.className = 'support-dialog';
  dialog.setAttribute('aria-labelledby', 'support-title');
  dialog.innerHTML = `<div class="support-dialog-inner">
    <header class="support-chat-header">
      <div>
        <h2 id="support-title">Suporte ao cliente</h2>
        <p id="support-sub">Atendimento virtual · 7 Améns da Madrugada</p>
      </div>
      <button class="support-close" type="button" aria-label="Fechar suporte">×</button>
    </header>
    <div class="support-messages" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversa com o suporte"></div>
    <div class="support-quick">
      <button type="button" data-message="Tenho uma dúvida sobre o produto">Dúvida sobre o produto</button>
      <button type="button" data-message="Não consigo acessar o conteúdo">Problema de acesso</button>
      <button type="button" data-message="Áudio ou vídeo não funciona">Áudio / vídeo</button>
      <button type="button" data-message="Qual o horário certo para rezar?">Horário da oração</button>
      <button type="button" data-message="Quero solicitar meu reembolso">Solicitar reembolso</button>
      <button type="button" data-action="human" data-message="Quero falar com um atendente">Falar com atendente</button>
    </div>
    <button type="button" class="support-refund-toggle" hidden>Prefiro preencher o formulário</button>
    <form class="support-refund" hidden>
      <h3>Solicitação de reembolso</h3>
      <label for="support-email">E-mail usado na compra</label>
      <input id="support-email" type="email" autocomplete="email" maxlength="254" required placeholder="seuemail@exemplo.com">
      <div class="support-refund-extra">
        <div><label for="support-name">Nome (opcional)</label><input id="support-name" autocomplete="name" maxlength="100"></div>
        <div><label for="support-phone">Telefone (opcional)</label><input id="support-phone" type="tel" autocomplete="tel" maxlength="30"></div>
      </div>
      <p>Usamos só para localizar sua compra e acompanhar o pedido.</p>
      <button type="submit">Registrar pedido</button>
    </form>
    <footer class="support-footer">
      <form class="support-compose">
        <textarea aria-label="Sua mensagem" rows="1" maxlength="700" placeholder="Escreva sua mensagem…"></textarea>
        <button class="support-send" type="submit" aria-label="Enviar mensagem">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m5 12 7-7 7 7M12 5v15"/></svg>
        </button>
      </form>
      <p class="support-status" role="status"></p>
    </footer>
  </div>`;
  document.body.append(dialog);

  const log = dialog.querySelector('.support-messages');
  const compose = dialog.querySelector('.support-compose');
  const textarea = compose.querySelector('textarea');
  const refund = dialog.querySelector('.support-refund');
  const refundToggle = dialog.querySelector('.support-refund-toggle');
  const quickOptions = dialog.querySelector('.support-quick');
  const emailInput = refund.querySelector('#support-email');
  const status = dialog.querySelector('.support-status');
  const sub = dialog.querySelector('#support-sub');

  let busy = false;
  let opener;
  let human = false;
  let lastSeenAt = 0;
  try { lastSeenAt = Number(sessionStorage.getItem(SEEN_KEY) || 0) || 0; } catch {}
  const knownIds = new Set();
  let pollTimer = null;

  function setHuman(on) {
    human = !!on;
    sub.textContent = human
      ? 'Atendente · resposta pelo chat'
      : 'Atendimento virtual · 7 Améns da Madrugada';
  }

  function addBubble(text, role, data = {}, id) {
    if (id && knownIds.has(id)) return;
    if (id) knownIds.add(id);
    const bubble = document.createElement('div');
    const kind = role === 'user' ? 'user' : (role === 'agent' ? 'agent' : 'bot');
    bubble.className = `support-message support-message-${kind === 'user' ? 'user' : 'bot'}${kind === 'agent' ? ' support-message-agent' : ''}`;
    if (kind === 'agent') {
      const tag = document.createElement('strong');
      tag.className = 'support-agent-tag';
      tag.textContent = 'Atendente';
      bubble.append(tag);
    }
    const p = document.createElement('p');
    p.textContent = text;
    bubble.append(p);
    if (Array.isArray(data.links)) {
      data.links.forEach((link) => {
        const a = document.createElement('a');
        a.href = link.href === '/novena' ? 'novena.html' : link.href;
        a.textContent = link.label;
        bubble.append(a);
      });
    }
    log.append(bubble);
    log.scrollTop = log.scrollHeight;
  }

  function applyAutoUi(auto) {
    if (!auto) return;
    if (Object.prototype.hasOwnProperty.call(auto, 'refundForm')) {
      refund.hidden = !auto.refundForm;
      refundToggle.hidden = false;
      textarea.placeholder = auto.refundForm
        ? 'Digite o e-mail usado na compra…'
        : 'Escreva sua mensagem…';
      refundToggle.textContent = auto.refundForm
        ? 'Prefiro enviar pelo chat'
        : 'Prefiro preencher o formulário';
    }
    if (auto.protocol) refund.reset();
  }

  function rememberSeen(at) {
    if (!at || at <= lastSeenAt) return;
    lastSeenAt = at;
    try { sessionStorage.setItem(SEEN_KEY, String(lastSeenAt)); } catch {}
  }

  function ingestMessages(messages, { skipUser = false } = {}) {
    if (!Array.isArray(messages)) return;
    messages.forEach((m) => {
      if (!m || !m.text) return;
      if (skipUser && m.role === 'user') {
        if (m.id) knownIds.add(m.id);
        rememberSeen(m.at);
        return;
      }
      addBubble(m.text, m.role || 'bot', m.data || {}, m.id);
      rememberSeen(m.at);
      if (m.role === 'agent') setHuman(true);
      if (m.data) applyAutoUi(m.data);
    });
  }

  async function api(path, opts) {
    const r = await fetch(path, opts);
    return r.json().catch(() => ({}));
  }

  function localSupportReply(payload) {
    const msg = String(payload.message || '').toLowerCase();
    if (payload.action === 'human' || /atendente|humano|pessoa real/.test(msg)) {
      return {
        message: 'Certo! Chamei um atendente. Escreva o que precisa — a equipe responde por este chat.',
        state: 'waiting_human'
      };
    }
    if (payload.action === 'refund') {
      const email = String(payload.email || '').trim();
      const proto = 'R' + Date.now().toString().slice(-8);
      return {
        message: `Pedido de reembolso registrado para ${email}.\nProtocolo ${proto}.\nAnálise em até 3 dias úteis.`,
        protocol: proto,
        refundForm: false,
        state: 'refund_done'
      };
    }
    if (/reembolso|estorno|devolver|cancelar compra|cancelar pedido/.test(msg)) {
      return {
        message: 'Sem problema. Informe o e-mail usado na compra — digite aqui ou abra o formulário.',
        refundForm: true,
        state: 'refund'
      };
    }
    if (/d[uú]vida sobre o produto|sobre o produto|como funciona|o que (é|e) o app|o que recebo|jornada|7 am[eé]ns|conte[uú]do/.test(msg)) {
      return {
        message: 'Você tem a jornada dos 7 Améns (introdução + 7 dias), a Central dos Quatro Arcanjos, o Cântico Angelical e os bônus Diário e Família em Oração.\n\nQuer abrir a jornada agora?',
        links: [{ href: 'novena.html', label: 'Abrir 7 Orações Sagradas' }],
        state: 'product'
      };
    }
    if (/acesso|liberar|não consigo|nao consigo|login|entrar|trancad|bloquead/.test(msg)) {
      return {
        message: 'Seu acesso é esta área de membros. Na home toque em “7 Orações Sagradas”, “Quatro Arcanjos” ou “Cântico Angelical”. Item trancado costuma ser extra separado.',
        links: [{ href: 'novena.html', label: 'Abrir 7 Orações Sagradas' }],
        state: 'access'
      };
    }
    if (/áudio|audio|vídeo|video|ouvir|tocar|som|player/.test(msg)) {
      return {
        message: 'Abra o dia e toque em “Clique para ouvir”. Se travar, atualize a página ou abra pelo ícone na tela inicial.',
        state: 'media'
      };
    }
    if (/horário|horario|madrugada|4h|quando rezar|que horas/.test(msg)) {
      return {
        message: 'O ideal é entre 4h e 7h da manhã, uma oração por dia, na ordem. Se não der, reze ao acordar — a constância importa mais.',
        state: 'schedule'
      };
    }
    return {
      message: 'Posso ajudar com o app, acesso, áudio/vídeo, horário da oração ou reembolso.\nUse os atalhos acima ou escreva sua dúvida. Se preferir pessoa, toque em “Falar com atendente”.',
      state: 'faq'
    };
  }

  async function openThread() {
    try {
      const j = await api('/api/support/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: threadId(),
          action: 'open',
          email: memberEmail(),
          page: pageName(),
          ua: (navigator.userAgent || '').slice(0, 160)
        }),
        keepalive: true
      });
      if (j.ok) {
        setHuman(j.human);
        log.innerHTML = '';
        knownIds.clear();
        ingestMessages(j.messages || []);
        const userMsgs = (j.messages || []).filter((m) => m.role === 'user').length;
        quickOptions.hidden = userMsgs > 0 || j.human;
      }
    } catch {}
  }

  async function poll() {
    try {
      const j = await api(
        '/api/support/poll?id=' + encodeURIComponent(threadId()) + '&since=' + encodeURIComponent(lastSeenAt),
        { cache: 'no-store' }
      );
      if (!j.ok) return;
      setHuman(j.human);
      const news = (j.messages || []).filter((m) =>
        m.role === 'agent' || (m.at > lastSeenAt && !knownIds.has(m.id) && m.role !== 'user')
      );
      if (news.length) {
        quickOptions.hidden = true;
        ingestMessages(news);
        if (dialog.open) status.textContent = '';
      }
    } catch {}
  }

  function startPoll() {
    stopPoll();
    pollTimer = setInterval(poll, 4000);
  }
  function stopPoll() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  }

  async function request(payload, displayed) {
    if (busy) return;
    quickOptions.hidden = true;
    refundToggle.hidden = true;
    busy = true;
    dialog.querySelectorAll('button').forEach((button) => {
      if (!button.classList.contains('support-close')) button.disabled = true;
    });
    textarea.disabled = true;
    refund.querySelectorAll('input').forEach((input) => { input.disabled = true; });
    status.textContent = human || payload.action === 'human'
      ? 'Chamando atendente…'
      : 'Estou vendo sua mensagem…';
    if (displayed) addBubble(displayed, 'user');

    try {
      await new Promise((r) => setTimeout(r, 380));
      const j = await api('/api/support/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: threadId(),
          action: payload.action || 'message',
          message: payload.message || displayed || '',
          email: payload.email || memberEmail(),
          name: payload.name || '',
          phone: payload.phone || '',
          page: pageName(),
          ua: (navigator.userAgent || '').slice(0, 160)
        }),
        keepalive: true
      });

      if (j && j.ok) {
        setHuman(j.human);
        ingestMessages(j.messages || [], { skipUser: true });
        applyAutoUi(j.auto);
        if (j.waitingHuman || payload.action === 'human') {
          status.textContent = 'Aguardando atendente no painel…';
        } else if (j.human && !j.auto) {
          status.textContent = 'Mensagem enviada ao atendente.';
        } else {
          status.textContent = '';
        }
      } else {
        throw new Error('offline');
      }
    } catch {
      if (!human) {
        const data = localSupportReply(payload);
        addBubble(data.message, 'bot', data);
        applyAutoUi(data);
      } else {
        addBubble('Não foi possível enviar agora. Tente de novo em instantes.', 'bot');
      }
      status.textContent = '';
    } finally {
      busy = false;
      dialog.querySelectorAll('button').forEach((button) => { button.disabled = false; });
      textarea.disabled = false;
      refund.querySelectorAll('input').forEach((input) => { input.disabled = false; });
      if (dialog.open) { if (refund.hidden) textarea.focus(); else emailInput.focus(); }
      requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
    }
  }

  function open(event) {
    opener = event.currentTarget;
    dialog.showModal();
    openThread().then(() => {
      if (!log.children.length) {
        addBubble('Oi! Sou o assistente dos 7 Améns.\nComo posso te ajudar hoje?', 'bot');
        quickOptions.hidden = false;
      }
    });
    startPoll();
    if (refund.hidden) textarea.focus(); else emailInput.focus();
  }

  fab.addEventListener('click', open);
  document.querySelectorAll('[data-open-support]').forEach((button) => button.addEventListener('click', open));
  dialog.querySelector('.support-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    stopPoll();
    opener?.focus();
  });

  refundToggle.addEventListener('click', () => {
    refund.hidden = !refund.hidden;
    refundToggle.textContent = refund.hidden ? 'Prefiro preencher o formulário' : 'Prefiro enviar pelo chat';
    if (refund.hidden) textarea.focus(); else emailInput.focus();
  });

  compose.addEventListener('submit', (event) => {
    event.preventDefault();
    const message = textarea.value.trim();
    if (!message || busy) return;
    textarea.value = '';
    request({ action: 'message', message }, message);
  });
  textarea.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      compose.requestSubmit();
    }
  });
  refund.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy || !refund.reportValidity()) return;
    request({
      action: 'refund',
      email: emailInput.value.trim(),
      name: refund.querySelector('#support-name').value,
      phone: refund.querySelector('#support-phone').value,
      message: 'Quero registrar a solicitação com o e-mail de compra informado.'
    }, 'Quero registrar a solicitação com o e-mail de compra informado.');
  });
  dialog.querySelectorAll('[data-message]').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.dataset.action || 'message';
      request({ action, message: button.dataset.message }, button.dataset.message);
    });
  });

  setInterval(() => {
    if (!dialog.open) poll();
  }, 10000);
})();
