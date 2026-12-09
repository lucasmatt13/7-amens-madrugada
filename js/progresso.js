(() => {
  'use strict';

  const KEY = 'amens-progresso-v1';
  const LEMBRETE_KEY = 'amens-lembrete-v1';

  function emailAtual() {
    try {
      if (window.ACESSO && window.ACESSO.getEmail) return window.ACESSO.getEmail() || '';
      return (localStorage.getItem('amens-email-v1') || '').trim().toLowerCase();
    } catch { return ''; }
  }

  function ler() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  function salvar(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
    syncServer(data);
  }

  function syncServer(data) {
    const email = emailAtual();
    if (!email) return;
    try {
      fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, progress: data }),
        keepalive: true
      }).catch(() => {});
    } catch {}
  }

  function marcarDia(n) {
    const data = ler();
    data.dias = data.dias || {};
    data.dias[String(n)] = {
      feitoEm: new Date().toISOString(),
      count: ((data.dias[String(n)] && data.dias[String(n)].count) || 0) + 1
    };
    data.ultimoDia = Number(n);
    data.atualizadoEm = new Date().toISOString();
    salvar(data);
    return data;
  }

  function diasFeitos() {
    const data = ler();
    const dias = data.dias || {};
    return Object.keys(dias)
      .map(Number)
      .filter((n) => n >= 1 && n <= 7)
      .sort((a, b) => a - b);
  }

  function introFeita() {
    const data = ler();
    return !!(data.dias && data.dias['0']);
  }

  function resumo() {
    const feitos = diasFeitos();
    const total = 7;
    const concluidos = feitos.length;
    const proximo = [1, 2, 3, 4, 5, 6, 7].find((n) => !feitos.includes(n)) || null;
    const pct = Math.round((concluidos / total) * 100);
    return {
      feitos,
      concluidos,
      total,
      proximo,
      pct,
      streak: calcularStreak(feitos),
      introFeita: introFeita()
    };
  }

  function calcularStreak(feitos) {
    if (!feitos.length) return 0;
    let streak = 0;
    for (let i = 1; i <= 7; i++) {
      if (feitos.includes(i)) streak++;
      else break;
    }
    return streak;
  }

  function lerLembrete() {
    try {
      return JSON.parse(localStorage.getItem(LEMBRETE_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function salvarLembrete(cfg) {
    try { localStorage.setItem(LEMBRETE_KEY, JSON.stringify(cfg)); } catch {}
  }

  window.PROGRESSO = {
    ler,
    marcarDia,
    diasFeitos,
    introFeita,
    resumo,
    lerLembrete,
    salvarLembrete,
    syncServer: () => syncServer(ler())
  };
})();
