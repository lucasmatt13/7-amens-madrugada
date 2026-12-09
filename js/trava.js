

(() => {
  'use strict';

  const TOTAL_DE_DIAS = 7;

  const ENTROU_NO_AR = '2026-09-20';

  const PISO_DAS_ANTIGAS = 3;

  const DIA_EM_MS = 86400000;

  function emMilissegundos(data) {
    const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(data || ''));
    if (!partes) return NaN;
    return Date.UTC(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]));
  }

  function diasEntre(de, ate) {
    const inicio = emMilissegundos(de);
    const fim = emMilissegundos(ate);
    if (Number.isNaN(inicio) || Number.isNaN(fim)) return NaN;
    return Math.round((fim - inicio) / DIA_EM_MS);
  }

  function somarDias(data, quantidade) {
    const base = emMilissegundos(data);
    if (Number.isNaN(base)) return '';
    return new Date(base + quantidade * DIA_EM_MS).toISOString().slice(0, 10);
  }

  function maiorDiaConcluido(progresso, jornada = 'principal') {
    let maior = 0;
    // Formato atual: { dias: { '1': { feitoEm } } }
    if (progresso && progresso.dias && typeof progresso.dias === 'object') {
      for (const key of Object.keys(progresso.dias)) {
        const n = Number(key);
        if (n >= 1 && n <= 7) maior = Math.max(maior, n);
      }
      return maior;
    }
    // Formato legado: [{ prayer_key: 'principal:1', completed: true }]
    const chave = new RegExp(`^${jornada}:([0-7])$`);
    for (const item of Array.isArray(progresso) ? progresso : []) {
      if (!item || !item.completed) continue;
      const numero = chave.exec(String(item.prayer_key || ''));
      if (numero) maior = Math.max(maior, Number(numero[1]));
    }
    return maior;
  }

  function calcular(state) {

    if (!state || !state.hoje) return { liberados: TOTAL_DE_DIAS, abreAmanha: false };

    const primeiroAcesso = state.primeiroAcesso || null;
    const concluidas = maiorDiaConcluido(state.progress);

    const antiga = primeiroAcesso ? primeiroAcesso < ENTROU_NO_AR : concluidas > 0;

    const comeco = antiga
      ? somarDias(ENTROU_NO_AR, -(PISO_DAS_ANTIGAS - 1))
      : (primeiroAcesso || state.hoje);

    const decorridos = diasEntre(comeco, state.hoje);

    if (Number.isNaN(decorridos)) return { liberados: TOTAL_DE_DIAS, abreAmanha: false };

    const porCalendario = 1 + Math.max(0, decorridos);
    let liberados = porCalendario;
    if (antiga) liberados = Math.max(liberados, PISO_DAS_ANTIGAS);

    liberados = Math.max(liberados, concluidas);
    liberados = Math.min(TOTAL_DE_DIAS, liberados);

    const abreAmanha = liberados < TOTAL_DE_DIAS && liberados === porCalendario;

    return { liberados, abreAmanha };
  }

  function calcularCantico(state) {
    if (!state || !state.hoje) return { liberados: TOTAL_DE_DIAS, abreAmanha: false };

    const decorridos = diasEntre(state.primeiroAcesso || state.hoje, state.hoje);
    if (Number.isNaN(decorridos)) return { liberados: TOTAL_DE_DIAS, abreAmanha: false };

    const porCalendario = 1 + Math.max(0, decorridos);

    const liberados = Math.min(TOTAL_DE_DIAS, Math.max(porCalendario, maiorDiaConcluido(state.progress, 'cantico')));
    const abreAmanha = liberados < TOTAL_DE_DIAS && liberados === porCalendario;

    return { liberados, abreAmanha };
  }

  function selo(numeroDoDia, trava) {
    return numeroDoDia === trava.liberados + 1 && trava.abreAmanha ? 'Abre amanhã' : 'Em breve';
  }

  window.TRAVA = { calcular, calcularCantico, selo, TOTAL_DE_DIAS };
})();
