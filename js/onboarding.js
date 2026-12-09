(() => {
  'use strict';

  const KEY = 'amens-onboarding-v1';

  function jaViu() {
    try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
  }

  function marcar() {
    try { localStorage.setItem(KEY, '1'); } catch {}
  }

  function montar() {
    if (jaViu() || document.getElementById('onboard')) return;

    document.body.insertAdjacentHTML('beforeend', `
<div class="onboard" id="onboard" role="dialog" aria-modal="true" aria-labelledby="onboard-title">
  <div class="onboard-card">
    <section class="onboard-slide" data-step="0">
      <p class="onboard-kicker">Bem-vinda</p>
      <h2 id="onboard-title" class="onboard-title">Sua jornada de oração começa aqui</h2>
      <p class="onboard-text">7 Améns, Arcanjos, Cântico e uma palavra diária — no seu ritmo, no seu celular.</p>
    </section>
    <section class="onboard-slide" data-step="1" hidden>
      <p class="onboard-kicker">Instalar</p>
      <h2 class="onboard-title">Deixe o app na tela inicial</h2>
      <p class="onboard-text">iPhone: Safari → Compartilhar → Adicionar à Tela de Início.<br>Android: Chrome → menu → Instalar app.</p>
      <a class="onboard-link" href="tutorial.html">Ver tutorial completo</a>
    </section>
    <section class="onboard-slide" data-step="2" hidden>
      <p class="onboard-kicker">Avisos</p>
      <h2 class="onboard-title">Salmo e lembrete no horário certo</h2>
      <p class="onboard-text">Ative as notificações para receber o Salmo do dia e o aviso da madrugada.</p>
    </section>
    <div class="onboard-dots" aria-hidden="true"><span class="is-on"></span><span></span><span></span></div>
    <div class="onboard-actions">
      <button type="button" class="onboard-skip" id="onboard-skip">Pular</button>
      <button type="button" class="onboard-next" id="onboard-next">Continuar</button>
    </div>
  </div>
</div>`);

    document.documentElement.classList.add('onboard-open');

    let step = 0;
    const root = document.getElementById('onboard');
    const slides = [...root.querySelectorAll('.onboard-slide')];
    const dots = [...root.querySelectorAll('.onboard-dots span')];
    const next = document.getElementById('onboard-next');
    const skip = document.getElementById('onboard-skip');

    function pintar() {
      slides.forEach((s, i) => { s.hidden = i !== step; });
      dots.forEach((d, i) => d.classList.toggle('is-on', i === step));
      next.textContent = step === 2 ? 'Ativar e começar' : 'Continuar';
    }

    async function fechar(pedirNotif) {
      if (pedirNotif && window.NOTIF) {
        try { await NOTIF.pedirPermissao(); } catch {}
      }
      marcar();
      root.remove();
      document.documentElement.classList.remove('onboard-open');
    }

    skip.addEventListener('click', () => fechar(false));
    next.addEventListener('click', async () => {
      if (step >= 2) {
        await fechar(true);
        return;
      }
      step += 1;
      pintar();
    });

    pintar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
