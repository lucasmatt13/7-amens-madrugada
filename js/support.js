(() => {
  'use strict';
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
    <header class="support-chat-header"><div><h2 id="support-title">Suporte ao cliente</h2><p>Atendimento virtual · 7 Améns da Madrugada</p></div><button class="support-close" type="button" aria-label="Fechar suporte">×</button></header>
    <div class="support-messages" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversa com o suporte"></div>
    <div class="support-quick"><button type="button" data-message="Tenho uma dúvida sobre o produto">Dúvida sobre o produto</button><button type="button" data-message="Quero solicitar meu reembolso">Solicitar reembolso</button></div>
    <button type="button" class="support-refund-toggle" hidden>Prefiro preencher o formulário</button>
    <form class="support-refund" hidden>
      <h3>Solicitação de reembolso</h3>
      <label for="support-email">E-mail usado na compra</label><input id="support-email" type="email" autocomplete="email" maxlength="254" required placeholder="seuemail@exemplo.com">
      <div class="support-refund-extra"><div><label for="support-name">Nome (opcional)</label><input id="support-name" autocomplete="name" maxlength="100"></div><div><label for="support-phone">Telefone (opcional)</label><input id="support-phone" type="tel" autocomplete="tel" maxlength="30"></div></div>
      <p>Estes dados serão usados para localizar sua compra e acompanhar a solicitação.</p>
      <button type="submit">Registrar pedido</button>
    </form>
    <footer class="support-footer"><form class="support-compose"><textarea aria-label="Sua mensagem" rows="1" maxlength="700" placeholder="Escreva sua mensagem…"></textarea><button class="support-send" type="submit" aria-label="Enviar mensagem"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m5 12 7-7 7 7M12 5v15"/></svg></button></form><p class="support-status" role="status"></p></footer>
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
  let state = null;
  let busy = false;
  let opener;
  const history = [];

  const GUARDA = 'suporte-amens-conversa';
  const exibidas = [];
  function guardar() {
    try { sessionStorage.setItem(GUARDA, JSON.stringify({ em: Date.now(), state, history, exibidas: exibidas.slice(-30) })); } catch {   }
  }
  function addMessage(text, user, data = {}, restaurando) {
    if (!restaurando) exibidas.push({ text, user, data: { links: data.links, supportEmail: data.supportEmail } });
    const bubble = document.createElement('div');
    bubble.className = `support-message support-message-${user ? 'user' : 'bot'}`;
    const p = document.createElement('p');
    p.textContent = text;
    bubble.append(p);
    if (Array.isArray(data.links)) {
      data.links.forEach(link => {
        const a = document.createElement('a');
        a.href = link.href === '/novena' ? 'novena.html' : link.href;
        a.textContent = link.label;
        bubble.append(a);
      });
    }
    if (data.supportEmail === 'suporte.pedidos.2026@gmail.com') {
      const a = document.createElement('a');
      a.href = 'mailto:suporte.pedidos.2026@gmail.com';
      a.textContent = 'Enviar e-mail ao suporte';
      bubble.append(a);
    }
    log.append(bubble);
    if (!restaurando) {
      history.push({ role: user ? 'user' : 'assistant', content: text.slice(0, 300) });
      if (history.length > 6) history.shift();
      guardar();
    }
    log.scrollTop = log.scrollHeight;
  }
  let restaurou = false;
  try {
    const salvo = JSON.parse(sessionStorage.getItem(GUARDA) || 'null');
    if (salvo && Date.now() - salvo.em < 30 * 60 * 1000 && Array.isArray(salvo.exibidas) && salvo.exibidas.length) {
      state = typeof salvo.state === 'string' ? salvo.state : null;
      (salvo.history || []).slice(-6).forEach(h => history.push(h));
      salvo.exibidas.forEach(m => { exibidas.push(m); addMessage(String(m.text), !!m.user, m.data || {}, true); });
      restaurou = true;
    }
  } catch {   }
  if (!restaurou) addMessage('Oi! Sou o assistente virtual do suporte dos 7 Améns. Me conta: como posso te ajudar hoje?', false);
  if (restaurou) quickOptions.hidden = true;
  function open(event) {
    opener = event.currentTarget;
    dialog.showModal();
    if (refund.hidden) textarea.focus(); else emailInput.focus();
  }
  fab.addEventListener('click', open);
  document.querySelectorAll('[data-open-support]').forEach(button => button.addEventListener('click', open));
  dialog.querySelector('.support-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => opener?.focus());
  refundToggle.addEventListener('click', () => {
    refund.hidden = !refund.hidden;
    refundToggle.textContent = refund.hidden ? 'Prefiro preencher o formulário' : 'Prefiro enviar pelo chat';
    if (refund.hidden) textarea.focus(); else emailInput.focus();
  });
  function localSupportReply(payload) {
    const msg = String(payload.message || '').toLowerCase();
    if (payload.action === 'refund') {
      const email = String(payload.email || '').trim();
      const proto = 'R' + Date.now().toString().slice(-8);
      return {
        message: `Recebi seu pedido de reembolso para ${email}. Protocolo ${proto}. Nossa equipe analisa em até 3 dias úteis e responde neste mesmo e-mail.`,
        protocol: proto,
        refundForm: false,
        state: 'refund_done',
        supportEmail: 'suporte.pedidos.2026@gmail.com',
      };
    }
    if (/reembolso|estorno|devolver|cancelar/.test(msg)) {
      return {
        message: 'Para solicitar reembolso, informe o e-mail usado na compra. Você pode digitar aqui ou abrir o formulário abaixo.',
        refundForm: true,
        state: 'refund',
      };
    }
    if (/acesso|liberar|conteúdo|conteudo|não consigo|nao consigo|login|entrar/.test(msg)) {
      return {
        message: 'Seu acesso fica nesta área de membros. Toque em “7 Orações Sagradas”, “Central dos Quatro Arcanjos” ou “Cântico Angelical” na tela inicial. Se algum item estiver trancado, ele é um extra adquirido à parte.',
        links: [{ href: 'novena.html', label: 'Abrir 7 Orações Sagradas' }],
        state: 'access',
      };
    }
    if (/áudio|audio|vídeo|video|ouvir|tocar|som/.test(msg)) {
      return {
        message: 'Os vídeos e áudios estão salvos neste entregável. Abra o dia desejado e toque em “Clique para ouvir” para ativar o som. Se algo não carregar, atualize a página.',
        state: 'media',
      };
    }
    if (/horário|horario|madrugada|4h|quando rezar/.test(msg)) {
      return {
        message: 'O recomendado é rezar entre 4h e 7h da manhã, uma oração por dia, na ordem. Se não der nesse horário, reze assim que acordar — a constância importa mais.',
        state: 'schedule',
      };
    }
    return {
      message: 'Posso ajudar com acesso ao conteúdo, áudio/vídeo, horário das orações ou reembolso. Me diga qual é a sua dúvida, ou use os atalhos acima. Se preferir atendimento humano: suporte.pedidos.2026@gmail.com',
      supportEmail: 'suporte.pedidos.2026@gmail.com',
      state: 'faq',
    };
  }

  async function request(payload, displayed) {
    if (busy) return;
    quickOptions.hidden = true;
    refundToggle.hidden = true;
    busy = true;
    dialog.querySelectorAll('button').forEach(button => { if (!button.classList.contains('support-close')) button.disabled = true; });
    textarea.disabled = true;
    refund.querySelectorAll('input').forEach(input => { input.disabled = true; });
    status.textContent = 'Estou vendo sua mensagem…';
    const previousHistory = history.slice(-6);
    if (displayed) addMessage(displayed, true);
    try {
      await new Promise(r => setTimeout(r, 450));
      const data = localSupportReply(payload);
      addMessage(data.message, false, data);
      if (Object.hasOwn(data, 'state')) { state = data.state; guardar(); }
      if (Object.hasOwn(data, 'refundForm')) {
        refund.hidden = !data.refundForm;
        refundToggle.hidden = false;
        textarea.placeholder = data.refundForm ? 'Digite o e-mail usado na compra…' : 'Escreva sua mensagem…';
        refundToggle.textContent = data.refundForm ? 'Prefiro enviar pelo chat' : 'Prefiro preencher o formulário';
      }
      if (data.protocol) refund.reset();
      requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
      status.textContent = '';
    } catch {
      addMessage('Se precisar de ajuda humana, fale conosco pelo e-mail de suporte.', false, { supportEmail: 'suporte.pedidos.2026@gmail.com' });
      status.textContent = '';
    } finally {
      busy = false;
      dialog.querySelectorAll('button').forEach(button => { button.disabled = false; });
      textarea.disabled = false;
      refund.querySelectorAll('input').forEach(input => { input.disabled = false; });
      if (dialog.open) { if (refund.hidden) textarea.focus(); else emailInput.focus(); }
    }
  }
  compose.addEventListener('submit', event => {
    event.preventDefault();
    const message = textarea.value.trim();
    if (!message || busy) return;
    textarea.value = '';
    request({ action: 'message', message }, message);
  });
  textarea.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); compose.requestSubmit(); }
  });
  refund.addEventListener('submit', event => {
    event.preventDefault();
    if (busy || !refund.reportValidity()) return;
    request({ action: 'refund', email: emailInput.value.trim(), name: refund.querySelector('#support-name').value, phone: refund.querySelector('#support-phone').value }, 'Quero registrar a solicitação com o e-mail de compra informado.');
  });
  dialog.querySelectorAll('[data-message]').forEach(button => {
    button.addEventListener('click', () => request({ action: 'message', message: button.dataset.message }, button.dataset.message));
  });
})();
