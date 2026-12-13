(() => {
  'use strict';

  const TOKEN_KEY = 'amens-suporte-token-v1';
  const PROGRESS_KEY = 'amens-progresso-v1';
  const SEEN_KEY = 'suporte-amens-seen-at';

  function novoToken() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = new Uint8Array(8);
    if (crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
  }

  function lerProgresso() {
    try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') || {}; }
    catch { return {}; }
  }

  function memberToken() {
    let token = '';
    try { token = (localStorage.getItem(TOKEN_KEY) || '').trim().toUpperCase(); } catch {}
    if (!/^[A-Z2-9]{8}$/.test(token)) {
      const salvo = String(lerProgresso().suporteToken || '').trim().toUpperCase();
      token = /^[A-Z2-9]{8}$/.test(salvo) ? salvo : novoToken();
    }
    try { localStorage.setItem(TOKEN_KEY, token); } catch {}
    try {
      const data = lerProgresso();
      if (data.suporteToken !== token) {
        data.suporteToken = token;
        localStorage.setItem(PROGRESS_KEY, JSON.stringify(data));
      }
    } catch {}
    return token;
  }

  function memberEmail() {
    try {
      if (window.ACESSO && window.ACESSO.getEmail) return window.ACESSO.getEmail() || '';
      return (localStorage.getItem('amens-email-v1') || '').trim().toLowerCase();
    } catch { return ''; }
  }

  function threadId() {
    const email = memberEmail();
    return email ? ('e:' + email) : ('t:' + memberToken());
  }

  function supportMeta() {
    return {
      id: threadId(),
      token: memberToken(),
      email: memberEmail(),
      page: pageName(),
      ua: (navigator.userAgent || '').slice(0, 160)
    };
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
        <h2 id="support-title">Suporte</h2>
        <p id="support-sub">Assistente virtual · 7 Améns da Madrugada</p>
      </div>
      <button class="support-close" type="button" aria-label="Fechar suporte">×</button>
    </header>
    <div class="support-messages" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversa com o suporte"></div>
    <div class="support-quick" id="support-quick">
      <button type="button" data-message="Como funciona o app?">Como funciona</button>
      <button type="button" data-message="Não consigo acessar o conteúdo">Acesso</button>
      <button type="button" data-message="Áudio ou vídeo não funciona">Áudio / vídeo</button>
      <button type="button" data-message="Qual o horário certo para rezar?">Horário</button>
      <button type="button" data-message="Como instalar o app na tela inicial?">Instalar app</button>
      <button type="button" data-message="Como ativar notificações e lembrete?">Notificações</button>
      <button type="button" data-message="Onde ficam os bônus?">Bônus</button>
      <button type="button" data-message="Quero solicitar meu reembolso">Reembolso</button>
    </div>
    <div class="support-follow" id="support-follow" hidden>
      <p>Isso resolveu sua dúvida?</p>
      <div class="support-follow-actions">
        <button type="button" data-follow="ok">Sim, obrigado</button>
        <button type="button" data-follow="human">Quero ser atendido por um ser humano</button>
      </div>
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
        <textarea aria-label="Sua mensagem" rows="1" maxlength="700" placeholder="Escreva sua dúvida…"></textarea>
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
  const quickOptions = dialog.querySelector('#support-quick');
  const followBox = dialog.querySelector('#support-follow');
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
      ? 'Atendente humano · resposta neste chat'
      : 'Assistente virtual · 7 Améns da Madrugada';
  }

  function hideFollow() {
    followBox.hidden = true;
  }

  function showFollow() {
    if (human) return;
    followBox.hidden = false;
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
        : 'Escreva sua dúvida…';
      refundToggle.textContent = auto.refundForm
        ? 'Prefiro enviar pelo chat'
        : 'Prefiro preencher o formulário';
    }
    if (auto.protocol) refund.reset();
    if (auto.waitingHuman) {
      hideFollow();
      quickOptions.hidden = true;
    } else if (auto.showFollowUp) {
      showFollow();
    }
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
      if (m.role === 'agent') {
        setHuman(true);
        hideFollow();
        quickOptions.hidden = true;
      }
      if (m.data) applyAutoUi(m.data);
    });
  }

  async function api(path, opts) {
    const r = await fetch(path, opts);
    return r.json().catch(() => ({}));
  }

  function localSupportReply(payload) {
    const msg = String(payload.message || '').toLowerCase();
    if (payload.action === 'human' || /quero ser atendid[oa]|atendid[oa] por um (ser )?humano|falar com (um )?humano/.test(msg)) {
      return {
        message: 'Combinado. Chamei um atendente humano.\nEscreva com calma o que precisa — a equipe responde por este mesmo chat.',
        state: 'waiting_human',
        waitingHuman: true,
        showFollowUp: false
      };
    }
    if (payload.action === 'refund') {
      const email = String(payload.email || '').trim();
      const proto = 'R' + Date.now().toString().slice(-8);
      return {
        message: `Pronto. Pedido de reembolso registrado.\nE-mail: ${email}\nProtocolo: ${proto}\nPrazo: até 3 dias úteis.`,
        protocol: proto,
        refundForm: false,
        state: 'refund_done',
        showFollowUp: true
      };
    }
    if (/reembolso|estorno|devolver|cancelar/.test(msg)) {
      return {
        message: 'Entendi. Informe o e-mail usado no pagamento — digite aqui ou abra o formulário.',
        refundForm: true,
        state: 'refund',
        showFollowUp: false
      };
    }
    if (/transferir|passar (pro|para o)|do (pc|computador)|usar no (celular|telefone)|no celular|outro (aparelho|dispositivo|celular)/.test(msg)) {
      return {
        message: 'Não precisa transferir do PC.\nNo celular abra https://acesso.poderdaoracao.com com o MESMO e-mail e instale na tela inicial.',
        links: [{ href: 'tutorial.html', label: 'Ver tutorial' }],
        state: 'transfer_device',
        showFollowUp: true
      };
    }
    if (/instalar|tela inicial|pwa|ícone|icone/.test(msg)) {
      return {
        message: 'iPhone: Safari → Compartilhar → Adicionar à Tela de Início.\nAndroid: Chrome → menu → Instalar app.',
        links: [{ href: 'tutorial.html', label: 'Ver tutorial' }],
        state: 'install',
        showFollowUp: true
      };
    }
    if (/notifica|aviso|lembrete/.test(msg)) {
      return {
        message: 'Na home, toque no sino e ative as notificações para o lembrete da madrugada e o Salmo do dia.',
        state: 'notify',
        showFollowUp: true
      };
    }
    if (/b[oô]nus|di[aá]rio|fam[ií]lia/.test(msg)) {
      return {
        message: 'Os bônus Diário dos 7 Améns e Família em Oração estão em “Incluído no seu acesso” na home, ou na aba Mais.',
        links: [{ href: 'bonus.html', label: 'Ver bônus' }],
        state: 'bonus',
        showFollowUp: true
      };
    }
    if (/pai[- ]?nosso|ora[cç][aã]o do pai/.test(msg)) {
      return {
        message: 'O Pai Nosso Completo é o Dia 1. Também há o “Pai Nosso Avulso” em 7 Orações Sagradas.',
        links: [{ href: 'dia.html?material=pai-nosso#material=pai-nosso', label: 'Abrir Pai Nosso' }],
        state: 'pai_nosso',
        showFollowUp: true
      };
    }
    if (/como funciona|produto|o que (é|e)|o que recebo|jornada|7 am[eé]ns|como usar|como usa/.test(msg)) {
      return {
        message: 'Você tem a jornada dos 7 Améns, Quatro Arcanjos, Cântico Angelical e os bônus. Comece pela jornada, um dia por vez.',
        links: [{ href: 'novena.html', label: 'Começar a jornada' }],
        state: 'product',
        showFollowUp: true
      };
    }
    if (/acesso|liberar|não consigo|nao consigo|login|entrar|trancad/.test(msg)) {
      return {
        message: 'Seu acesso é esta área de membros. Na home abra “7 Orações Sagradas”, “Quatro Arcanjos” ou “Cântico Angelical”.',
        links: [{ href: 'novena.html', label: 'Abrir jornada' }],
        state: 'access',
        showFollowUp: true
      };
    }
    if (/áudio|audio|vídeo|video|ouvir|som/.test(msg)) {
      return {
        message: 'Abra o dia e toque em “Clique para ouvir”. Se ficar mudo, tire o silencioso do celular e atualize a página.',
        state: 'media',
        showFollowUp: true
      };
    }
    if (/horário|horario|madrugada|4h|quando rezar/.test(msg)) {
      return {
        message: 'O ideal é entre 4h e 7h. Se não der, reze ao acordar — a constância importa mais.',
        state: 'schedule',
        showFollowUp: true
      };
    }
    return {
      message: 'Posso ajudar com uso do app, acesso, áudio, horário, instalação, notificações, bônus ou reembolso. Use os atalhos ou descreva sua dúvida.',
      state: 'faq',
      showFollowUp: true
    };
  }

  async function openThread() {
    try {
      const j = await api('/api/support/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...supportMeta(),
          action: 'open'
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
        hideFollow();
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
    hideFollow();
    refundToggle.hidden = true;
    busy = true;
    dialog.querySelectorAll('button').forEach((button) => {
      if (!button.classList.contains('support-close')) button.disabled = true;
    });
    textarea.disabled = true;
    refund.querySelectorAll('input').forEach((input) => { input.disabled = true; });
    status.textContent = (human || payload.action === 'human')
      ? 'Chamando atendente…'
      : 'Um momento…';
    if (displayed) addBubble(displayed, 'user');

    try {
      await new Promise((r) => setTimeout(r, 320));
      const j = await api('/api/support/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...supportMeta(),
          action: payload.action || 'message',
          message: payload.message || displayed || '',
          email: payload.email || memberEmail(),
          name: payload.name || '',
          phone: payload.phone || ''
        }),
        keepalive: true
      });

      if (j && j.ok) {
        setHuman(j.human);
        ingestMessages(j.messages || [], { skipUser: true });
        applyAutoUi(j.auto || {});
        if (j.waitingHuman || payload.action === 'human') {
          status.textContent = 'Aguardando atendente…';
          hideFollow();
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
        addBubble('Oi! Sou o assistente dos 7 Améns.\nEscolha uma dúvida abaixo ou escreva a sua.', 'bot');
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
  quickOptions.querySelectorAll('[data-message]').forEach((button) => {
    button.addEventListener('click', () => {
      request({ action: 'message', message: button.dataset.message }, button.dataset.message);
    });
  });
  followBox.querySelectorAll('[data-follow]').forEach((button) => {
    button.addEventListener('click', () => {
      const kind = button.dataset.follow;
      hideFollow();
      if (kind === 'ok') {
        addBubble('Que bom! Se surgir outra dúvida, é só voltar aqui.', 'bot');
        quickOptions.hidden = false;
        return;
      }
      request({
        action: 'human',
        message: 'Quero ser atendido por um ser humano'
      }, 'Quero ser atendido por um ser humano');
    });
  });

  setInterval(() => {
    if (!dialog.open) poll();
  }, 10000);
})();
