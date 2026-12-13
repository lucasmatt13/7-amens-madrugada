import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import webpush from 'web-push';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 80);
const ONLINE_MS = 120_000;
const STATS_FILE = path.join(__dirname, 'data', 'stats.json');
const EMAILS_FILE = path.join(__dirname, 'data', 'emails.json');
const SUPPORT_FILE = path.join(__dirname, 'data', 'support.json');
const PROGRESS_FILE = path.join(__dirname, 'data', 'progress.json');
const PUSH_FILE = path.join(__dirname, 'data', 'push.json');
const ADMIN_KEY = process.env.ADMIN_KEY || 'Senha2020@';
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || 'admin@admin.com').trim().toLowerCase();
const VAPID_PUBLIC = String(process.env.VAPID_PUBLIC_KEY || '').trim();
const VAPID_PRIVATE = String(process.env.VAPID_PRIVATE_KEY || '').trim();
const VAPID_SUBJECT = String(process.env.VAPID_SUBJECT || 'mailto:suporte@poderdaoracao.com').trim();
const PUSH_HORA_PADRAO = String(process.env.PUSH_HORA || '07:30').trim() || '07:30';
const SALMOS_FILE = path.join(__dirname, 'salmos.json');
let SALMOS_DIA = [];
try {
  SALMOS_DIA = JSON.parse(fs.readFileSync(SALMOS_FILE, 'utf8'));
  if (!Array.isArray(SALMOS_DIA)) SALMOS_DIA = [];
} catch {
  SALMOS_DIA = [];
}

if (VAPID_PUBLIC && VAPID_PRIVATE) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
}

const online = new Map();
let stats = loadStats();
let emails = loadEmails();
let support = loadSupport();
let progressByEmail = loadProgress();
let pushByEmail = loadPush();
const installIds = new Set(stats.installIds || []);

function loadEmails() {
  try {
    const raw = JSON.parse(fs.readFileSync(EMAILS_FILE, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function loadPush() {
  try {
    const raw = JSON.parse(fs.readFileSync(PUSH_FILE, 'utf8'));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function savePush() {
  try {
    fs.mkdirSync(path.dirname(PUSH_FILE), { recursive: true });
    fs.writeFileSync(PUSH_FILE, JSON.stringify(pushByEmail));
  } catch {}
}

function brasilParts(d = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  const parts = Object.fromEntries(fmt.formatToParts(d).filter((p) => p.type !== 'literal').map((p) => [p.type, p.value]));
  return {
    dayKey: `${parts.year}-${parts.month}-${parts.day}`,
    hora: `${parts.hour}:${parts.minute}`
  };
}

async function sendPushToEmail(email, payload) {
  const row = pushByEmail[email];
  if (!row || !Array.isArray(row.subs) || !row.subs.length) {
    return { ok: false, error: 'no_subscription', sent: 0 };
  }
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) {
    return { ok: false, error: 'vapid_missing', sent: 0 };
  }
  const body = JSON.stringify({
    titulo: payload.titulo || '7 Améns da Madrugada',
    corpo: payload.corpo || '',
    url: payload.url || './index.html',
    tag: payload.tag || 'amens-push'
  });
  const kept = [];
  let sent = 0;
  for (const sub of row.subs) {
    try {
      await webpush.sendNotification(sub, body);
      kept.push(sub);
      sent++;
    } catch (err) {
      const code = err && (err.statusCode || err.status);
      if (code !== 404 && code !== 410) kept.push(sub);
    }
  }
  row.subs = kept;
  row.updatedAt = Date.now();
  pushByEmail[email] = row;
  savePush();
  return { ok: sent > 0, sent, remaining: kept.length };
}

function diaDoAnoUTC(d = new Date()) {
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  const hoje = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.floor((hoje - start) / 86400000);
}

function salmoDoDia() {
  if (!SALMOS_DIA.length) {
    return {
      titulo: 'Salmo do dia',
      corpo: 'Abra o app e leia o Salmo de hoje.',
      ref: ''
    };
  }
  const i = ((diaDoAnoUTC() - 1) % SALMOS_DIA.length + SALMOS_DIA.length) % SALMOS_DIA.length;
  const s = SALMOS_DIA[i];
  return {
    titulo: 'Salmo do dia · ' + (s.ref || ''),
    corpo: String(s.texto || '').slice(0, 160),
    ref: s.ref || ''
  };
}

async function dispararSalmoDiario() {
  const { dayKey, hora } = brasilParts();
  // Disparo fixo às 07:30 (Brasília) para quem ativou push
  if (hora !== PUSH_HORA_PADRAO.slice(0, 5)) return;

  const salmo = salmoDoDia();
  const payload = {
    titulo: salmo.titulo,
    corpo: salmo.corpo,
    url: './index.html#mensagem',
    tag: 'amens-salmo-diario'
  };

  let mudou = false;
  for (const email of Object.keys(pushByEmail)) {
    const row = pushByEmail[email];
    if (!row || !row.subs || !row.subs.length) continue;
    const chave = `${dayKey}:salmo:${PUSH_HORA_PADRAO}`;
    if (row.lastDaily === chave) continue;
    row.lastDaily = chave;
    row.hora = PUSH_HORA_PADRAO;
    mudou = true;
    await sendPushToEmail(email, payload);
  }
  if (mudou) savePush();
}

function saveEmails() {
  try {
    fs.mkdirSync(path.dirname(EMAILS_FILE), { recursive: true });
    fs.writeFileSync(EMAILS_FILE, JSON.stringify(emails, null, 0));
  } catch {}
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(email) && email.length <= 120;
}

function loadSupport() {
  try {
    const raw = JSON.parse(fs.readFileSync(SUPPORT_FILE, 'utf8'));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function loadProgress() {
  try {
    const raw = JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf8'));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function saveProgress() {
  try {
    fs.mkdirSync(path.dirname(PROGRESS_FILE), { recursive: true });
    fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progressByEmail));
  } catch {}
}

function saveSupport() {
  try {
    fs.mkdirSync(path.dirname(SUPPORT_FILE), { recursive: true });
    fs.writeFileSync(SUPPORT_FILE, JSON.stringify(support));
  } catch {}
}

function supportAutoReply(payload) {
  const msg = String(payload.message || '').toLowerCase();

  if (
    payload.action === 'human' ||
    /quero ser atendid[oa]|atendid[oa] por um (ser )?humano|falar com (um )?humano|atendente humano|pessoa real|falar com (alguém|alguem) da equipe/.test(msg)
  ) {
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
      message: `Pronto. Pedido de reembolso registrado.\nE-mail: ${email}\nProtocolo: ${proto}\nPrazo de análise: até 3 dias úteis.`,
      protocol: proto,
      refundForm: false,
      state: 'refund_done',
      showFollowUp: true
    };
  }

  if (/reembolso|estorno|devolver|cancelar compra|cancelar pedido|quero meu dinheiro/.test(msg)) {
    return {
      message: 'Entendi. Para localizar sua compra, informe o e-mail usado no pagamento.\nPode digitar aqui ou abrir o formulário abaixo.',
      refundForm: true,
      state: 'refund',
      showFollowUp: false
    };
  }

  if (/transferir|passar (pro|para o)|do (pc|computador)|usar no (celular|telefone)|no celular|outro (aparelho|dispositivo|celular)/.test(msg)) {
    return {
      message: 'Não precisa transferir arquivo do PC.\nNo celular, abra o mesmo link https://acesso.poderdaoracao.com e entre com o MESMO e-mail.\nDepois: Chrome/Safari → Adicionar à Tela de Início / Instalar app e use pelo ícone.\nO progresso acompanha o e-mail.',
      links: [{ href: 'tutorial.html', label: 'Ver como instalar no celular' }],
      state: 'transfer_device',
      showFollowUp: true
    };
  }

  if (/instalar|tela inicial|pwa|ícone|icone|adicionar ao/.test(msg)) {
    return {
      message: 'Para usar como app:\n• iPhone: Safari → Compartilhar → Adicionar à Tela de Início\n• Android: Chrome → menu ⋮ → Instalar app / Adicionar à tela inicial\n\nDepois abra pelo ícone — fica mais rápido e estável.',
      links: [{ href: 'tutorial.html', label: 'Ver tutorial passo a passo' }],
      state: 'install',
      showFollowUp: true
    };
  }

  if (/notifica|aviso|lembrete|salmo do dia/.test(msg)) {
    return {
      message: 'Na home, toque no sino e ative as notificações. Você pode escolher o horário do lembrete da madrugada e receber o Salmo do dia.\nSe o navegador bloquear, permita avisos nas configurações do celular.',
      state: 'notify',
      showFollowUp: true
    };
  }

  if (/arcanjo|miguel|gabriel|rafael|uriel|prote[cç][aã]o/.test(msg)) {
    return {
      message: 'Na Central dos Quatro Arcanjos você encontra orações de proteção, cura e sabedoria. Abra pelo card “Quatro Arcanjos” na home ou na aba Extras.',
      links: [{ href: 'arcanjos.html', label: 'Abrir Quatro Arcanjos' }],
      state: 'arcanjos',
      showFollowUp: true
    };
  }

  if (/c[aâ]ntico|angelical/.test(msg)) {
    return {
      message: 'O Cântico Angelical tem 7 dias com áudio guiado. Entre pelo card na home ou pela aba Extras e siga um dia por vez.',
      links: [{ href: 'cantico.html', label: 'Abrir Cântico Angelical' }],
      state: 'cantico',
      showFollowUp: true
    };
  }

  if (/b[oô]nus|di[aá]rio|fam[ií]lia em ora[cç][aã]o|21 dias/.test(msg)) {
    return {
      message: 'Seus bônus estão inclusos:\n• Diário dos 7 Améns (21 dias)\n• Família em Oração\n\nNa home, role até “Incluído no seu acesso”, ou abra pela aba Mais.',
      links: [{ href: 'bonus.html', label: 'Ver bônus inclusos' }],
      state: 'bonus',
      showFollowUp: true
    };
  }

  const diaNum = msg.match(/\b(?:dia|madrugada|ora[cç][aã]o)\s*([1-7])\b/) ||
    msg.match(/\b([1-7])(?:[ºªo])?\s*(?:dia|madrugada|ora[cç][aã]o)\b/);
  const diaNome = msg.match(/\b(primeir[oa]|segund[oa]|terceir[oa]|quart[oa]|quint[oa]|sext[oa]|s[eé]tim[oa])\s+(?:dia|madrugada|ora[cç][aã]o|am[eé]m)/) ||
    msg.match(/\b(?:dia|madrugada|ora[cç][aã]o|am[eé]m)\s+(primeir[oa]|segund[oa]|terceir[oa]|quart[oa]|quint[oa]|sext[oa]|s[eé]tim[oa])\b/);
  if (diaNum || diaNome || /n[aã]o (consigo|abre|abrir|entro|entrar).{0,40}(dia|madrugada|ora[cç]|am[eé]m)|sumiu o resto|onde parei|sem recome[cç]ar|abrir .{0,20}(dia|ora[cç]|am[eé]m)|chegar .{0,20}(dia|ora[cç]|am[eé]m)|ora[cç][aã]o\s*[1-7].{0,20}pdf/.test(msg)) {
    let n = diaNum ? Number(diaNum[1]) : null;
    if (!n && diaNome) {
      const palavra = String(diaNome[1] || '').toLowerCase();
      const mapa = {
        primeira: 1, primeiro: 1, segunda: 2, segundo: 2, terceira: 3, terceiro: 3,
        quarta: 4, quarto: 4, quinta: 5, quinto: 5, sexta: 6, sexto: 6,
        sétima: 7, setima: 7, sétimo: 7, setimo: 7
      };
      n = mapa[palavra] || null;
    }
    const link = n ? (`dia.html?dia=${n}#dia=${n}`) : 'novena.html';
    const label = n ? (`Abrir Dia ${n} agora`) : 'Abrir jornada completa';
    return {
      message: n
        ? `Neste app os dias estão liberados. Para ir ao Dia ${n}:\n1) Abra “7 Orações Sagradas”\n2) Toque no Dia ${n}\n\nSe veio do sistema antigo, peça atendimento humano com seu e-mail que a equipe libera seu progresso.`
        : 'Neste app você pode abrir qualquer dia em “7 Orações Sagradas”.\nSe veio do sistema antigo e o progresso não aparece, peça atendimento humano informando em qual dia parou — a equipe libera no seu e-mail.\n\nDica: use sempre o mesmo e-mail do acesso e atualize a página.',
      links: [{ href: link, label }],
      state: 'day_unlock',
      showFollowUp: true
    };
  }

  if (/qual dia|que dia|perdi|progresso|continuei|continuar|marcar|conclu[ií]/.test(msg)) {
    return {
      message: 'Seu progresso fica salvo no e-mail de acesso. Na home, o card principal mostra o próximo dia. Também dá para abrir a Jornada e ver os dias liberados/concluídos.',
      links: [{ href: 'novena.html', label: 'Abrir jornada' }],
      state: 'progress',
      showFollowUp: true
    };
  }

  if (/pai[- ]?nosso|ora[cç][aã]o do pai/.test(msg)) {
    return {
      message: 'O Pai Nosso Completo é o Dia 1 da jornada.\nTambém dá para abrir o “Pai Nosso Avulso” em 7 Orações Sagradas.\n\nDepois dele vêm os outros dias, um por vez.',
      links: [
        { href: 'dia.html?material=pai-nosso#material=pai-nosso', label: 'Abrir Pai Nosso Completo' },
        { href: 'novena.html', label: 'Abrir a jornada' }
      ],
      state: 'pai_nosso',
      showFollowUp: true
    };
  }

  if (/d[uú]vida sobre o produto|sobre o produto|como funciona|o que (é|e) (o app|isso)|o que recebo|o que tem|jornada|7 am[eé]ns|como usar|como usa/.test(msg)) {
    return {
      message: 'Este é o app dos 7 Améns da Madrugada. Você tem:\n1) Jornada principal (introdução + 7 orações)\n2) Quatro Arcanjos\n3) Cântico Angelical\n4) Bônus Diário e Família em Oração\n\nComece pela jornada principal, um dia por vez.',
      links: [{ href: 'novena.html', label: 'Começar a jornada' }],
      state: 'product',
      showFollowUp: true
    };
  }

  if (/acesso|liberar|não consigo|nao consigo|login|entrar|trancad|bloquead|e-?mail de acesso/.test(msg)) {
    return {
      message: 'Seu acesso é esta área de membros (com o e-mail que você informou na entrada).\nNa home: “7 Orações Sagradas”, “Quatro Arcanjos” ou “Cântico Angelical”.\nSe algo aparecer trancado, costuma ser conteúdo extra separado — o restante já está liberado.',
      links: [{ href: 'novena.html', label: 'Abrir 7 Orações Sagradas' }],
      state: 'access',
      showFollowUp: true
    };
  }

  if (/áudio|audio|vídeo|video|ouvir|tocar|som|player|mudo|sem som/.test(msg)) {
    return {
      message: 'Abra o dia e toque em “Clique para ouvir”.\nSe ficar sem som: tire o modo silencioso do celular, atualize a página e, se precisar, abra pelo ícone instalado na tela inicial.',
      state: 'media',
      showFollowUp: true
    };
  }

  if (/horário|horario|madrugada|4h|quando rezar|que horas|que hora/.test(msg)) {
    return {
      message: 'O recomendado é entre 4h e 7h da manhã, uma oração por dia, na ordem.\nSe não der nesse horário, reze assim que acordar — a constância vale mais que o relógio.',
      state: 'schedule',
      showFollowUp: true
    };
  }

  return {
    message: 'Posso te ajudar agora com as dúvidas mais comuns: como usar o app, acesso, áudio, horário, instalação, notificações, arcanjos, cântico, bônus ou reembolso.\n\nToque num atalho acima ou descreva sua dúvida. Se nada disso resolver, você pode pedir atendimento humano.',
    state: 'faq',
    showFollowUp: true
  };
}

function cleanToken(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 8);
}

function getOrCreateThread(id, meta = {}) {
  const now = Date.now();
  const token = cleanToken(meta.token);
  if (!support[id]) {
    support[id] = {
      id,
      email: meta.email || '',
      token,
      page: meta.page || '',
      ua: meta.ua || '',
      createdAt: now,
      updatedAt: now,
      status: 'open',
      human: false,
      waitingHuman: false,
      unreadAdmin: 0,
      messages: [{
        id: 'm' + now,
        role: 'bot',
        source: 'auto',
        text: 'Oi! Sou o assistente dos 7 Améns.\nComo posso te ajudar hoje?',
        at: now
      }]
    };
  } else {
    if (meta.email) support[id].email = meta.email;
    if (token) support[id].token = token;
    if (meta.page) support[id].page = meta.page;
    if (meta.ua) support[id].ua = meta.ua;
  }
  return support[id];
}

function publicThread(thread, since = 0) {
  const messages = (thread.messages || []).filter((m) => m.at > since);
  return {
    id: thread.id,
    email: thread.email || '',
    status: thread.status,
    human: !!thread.human,
    updatedAt: thread.updatedAt,
    messages
  };
}

function adminOk(req, url) {
  const key = url.searchParams.get('key') ||
    String(req.headers['x-admin-key'] || '').trim();
  return key && key === ADMIN_KEY;
}

function loadStats() {
  try {
    return JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
  } catch {
    return {
      visitsTotal: 0,
      visitsByDay: {},
      pages: {},
      devices: { mobile: 0, desktop: 0, standalone: 0 },
      installsTotal: 0,
      installsByDay: {},
      installIds: [],
      firstSeen: Date.now(),
      lastSeen: null
    };
  }
}

function saveStats() {
  try {
    fs.mkdirSync(path.dirname(STATS_FILE), { recursive: true });
    fs.writeFileSync(STATS_FILE, JSON.stringify(stats));
  } catch {}
}

function dayKey(ts = Date.now()) {
  return new Date(ts).toISOString().slice(0, 10);
}

function pruneOnline(now = Date.now()) {
  for (const [id, row] of online) {
    if (now - row.at > ONLINE_MS) online.delete(id);
  }
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 8000) req.destroy();
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); }
      catch { resolve({}); }
    });
  });
}

function send(res, code, data, type = 'application/json') {
  const body = typeof data === 'string' ? data : JSON.stringify(data);
  res.writeHead(code, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(body);
}

function contentType(file) {
  const ext = path.extname(file).toLowerCase();
  return ({
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.mp3': 'audio/mpeg',
    '.mp4': 'video/mp4',
    '.pdf': 'application/pdf'
  })[ext] || 'application/octet-stream';
}

function safeJoin(root, reqPath) {
  const clean = decodeURIComponent(reqPath.split('?')[0]).replace(/\\/g, '/');
  const rel = clean === '/' ? '/index.html' : clean;
  const full = path.normalize(path.join(root, rel));
  if (!full.startsWith(root)) return null;
  return full;
}

async function handleApi(req, res, url) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  if (url.pathname === '/api/health') {
    return send(res, 200, { ok: true });
  }

  if (url.pathname === '/api/install' && req.method === 'POST') {
    const body = await readBody(req);
    const id = String(body.id || '').slice(0, 64);
    if (!id) return send(res, 400, { ok: false });
    if (installIds.has(id)) {
      return send(res, 200, { ok: true, counted: false, installsTotal: stats.installsTotal || 0 });
    }
    const now = Date.now();
    installIds.add(id);
    stats.installIds = [...installIds].slice(-5000);
    stats.installsTotal = (stats.installsTotal || 0) + 1;
    const d = dayKey(now);
    if (!stats.installsByDay) stats.installsByDay = {};
    stats.installsByDay[d] = (stats.installsByDay[d] || 0) + 1;
    stats.lastSeen = now;
    saveStats();
    return send(res, 200, {
      ok: true,
      counted: true,
      source: String(body.source || 'unknown').slice(0, 40),
      installsTotal: stats.installsTotal
    });
  }

  if (url.pathname === '/api/presence' && req.method === 'POST') {
    const body = await readBody(req);
    const id = String(body.id || '').slice(0, 64);
    if (!id) return send(res, 400, { ok: false });
    const now = Date.now();
    const page = String(body.page || 'index.html').slice(0, 80);
    const isNew = !online.has(id);
    const ua = String(body.ua || '').slice(0, 160);
    const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
    const standalone = !!body.standalone;
    const mobile = /mobile|android|iphone|ipad/i.test(ua);

    online.set(id, { id, page, at: now, ua, standalone, mobile, email });

    if (isNew || body.visit) {
      stats.visitsTotal += 1;
      const d = dayKey(now);
      stats.visitsByDay[d] = (stats.visitsByDay[d] || 0) + 1;
      stats.pages[page] = (stats.pages[page] || 0) + 1;
      if (standalone) stats.devices.standalone += 1;
      if (mobile) stats.devices.mobile += 1;
      else stats.devices.desktop += 1;
      stats.lastSeen = now;
      saveStats();
    }

    pruneOnline(now);
    return send(res, 200, { ok: true, online: online.size });
  }

  if (url.pathname === '/api/access' && req.method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      return send(res, 400, { ok: false, error: 'email_invalido' });
    }
    const now = Date.now();
    const existing = emails.find((e) => e.email === email);
    if (existing) {
      existing.lastAccess = now;
      existing.times = (existing.times || 1) + 1;
      saveEmails();
      return send(res, 200, {
        ok: true,
        email,
        returning: true,
        progress: progressByEmail[email] || null
      });
    }
    emails.push({
      email,
      createdAt: now,
      lastAccess: now,
      times: 1,
      ua: String(body.ua || '').slice(0, 160),
      page: String(body.page || '').slice(0, 80)
    });
    saveEmails();
    return send(res, 200, { ok: true, email, returning: false, progress: null });
  }

  if (url.pathname === '/api/progress' && req.method === 'GET') {
    const email = String(url.searchParams.get('email') || '').trim().toLowerCase();
    if (!isValidEmail(email)) return send(res, 400, { ok: false, error: 'email_invalido' });
    return send(res, 200, {
      ok: true,
      email,
      progress: progressByEmail[email] || null
    });
  }

  if (url.pathname === '/api/progress' && req.method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) return send(res, 400, { ok: false, error: 'email_invalido' });
    const incoming = body.progress && typeof body.progress === 'object' ? body.progress : {};
    const clean = {
      dias: incoming.dias && typeof incoming.dias === 'object' ? incoming.dias : {},
      ultimoDia: Number(incoming.ultimoDia) || 0,
      atualizadoEm: String(incoming.atualizadoEm || new Date().toISOString()).slice(0, 40)
    };
    const prev = progressByEmail[email];
    const prevAt = Date.parse(prev?.atualizadoEm || 0) || 0;
    const nextAt = Date.parse(clean.atualizadoEm) || Date.now();
    if (!prev || nextAt >= prevAt) {
      progressByEmail[email] = clean;
      saveProgress();
    }
    return send(res, 200, { ok: true, email, progress: progressByEmail[email] });
  }

  // Admin: libera progresso até um dia (marca 0..dia-1 como feitos)
  if (url.pathname === '/api/admin/progress' && req.method === 'POST') {
    const body = await readBody(req);
    if (!adminOk(req, url) && body.key !== ADMIN_KEY) {
      return send(res, 401, { ok: false, error: 'unauthorized' });
    }
    const email = String(body.email || '').trim().toLowerCase();
    const unlockUntil = Math.max(1, Math.min(7, Number(body.unlockUntilDay) || 0));
    if (!isValidEmail(email) || !unlockUntil) {
      return send(res, 400, { ok: false, error: 'invalid' });
    }
    const now = new Date().toISOString();
    const dias = {};
    for (let i = 0; i < unlockUntil; i++) {
      dias[String(i)] = { feitoEm: now, count: 1, liberadoPor: 'admin' };
    }
    progressByEmail[email] = {
      dias,
      ultimoDia: unlockUntil - 1,
      atualizadoEm: now,
      nota: 'admin-unlock'
    };
    saveProgress();
    return send(res, 200, {
      ok: true,
      email,
      unlockUntilDay: unlockUntil,
      progress: progressByEmail[email],
      link: `dia.html?dia=${unlockUntil}#dia=${unlockUntil}`
    });
  }

  if (url.pathname === '/api/emails' && req.method === 'GET') {
    if (!adminOk(req, url)) return send(res, 401, { ok: false, error: 'unauthorized' });
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get('limit') || 20) || 20));
    const page = Math.max(1, Number(url.searchParams.get('page') || 1) || 1);
    const sorted = [...emails]
      .sort((a, b) => (b.lastAccess || b.createdAt || 0) - (a.lastAccess || a.createdAt || 0));
    const total = sorted.length;
    const pages = Math.max(1, Math.ceil(total / limit));
    const pageSafe = Math.min(page, pages);
    const start = (pageSafe - 1) * limit;
    const list = sorted.slice(start, start + limit);
    return send(res, 200, {
      ok: true,
      total,
      page: pageSafe,
      limit,
      pages,
      emails: list
    });
  }

  if (url.pathname === '/api/admin/login' && req.method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (email === ADMIN_EMAIL && password && password === ADMIN_KEY) {
      return send(res, 200, { ok: true });
    }
    return send(res, 401, { ok: false, error: 'unauthorized' });
  }

  if (url.pathname === '/api/stats' && req.method === 'GET') {
    if (!adminOk(req, url)) return send(res, 401, { ok: false, error: 'unauthorized' });
    const now = Date.now();
    pruneOnline(now);
    const today = dayKey(now);
    const list = [...online.values()]
      .sort((a, b) => b.at - a.at)
      .slice(0, 50)
      .map((r) => ({
        id: r.id.slice(0, 8),
        page: r.page,
        at: r.at,
        agoSec: Math.round((now - r.at) / 1000),
        mobile: r.mobile,
        standalone: r.standalone,
        email: r.email || ''
      }));

    const topPages = Object.entries(stats.pages)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([page, count]) => ({ page, count }));

    const last7 = [];
    for (let i = 6; i >= 0; i--) {
      const d = dayKey(now - i * 86400000);
      last7.push({ day: d, visits: stats.visitsByDay[d] || 0 });
    }

    const openSupport = Object.values(support).filter((t) => t.status === 'open').length;

    return send(res, 200, {
      ok: true,
      online: online.size,
      visitsTotal: stats.visitsTotal,
      visitsToday: stats.visitsByDay[today] || 0,
      devices: stats.devices,
      topPages,
      last7,
      onlineList: list,
      emailsTotal: emails.length,
      installsTotal: stats.installsTotal || 0,
      installsToday: (stats.installsByDay && stats.installsByDay[today]) || 0,
      supportOpen: openSupport,
      serverTime: now,
      firstSeen: stats.firstSeen,
      lastSeen: stats.lastSeen
    });
  }

  if (url.pathname === '/api/support/message' && req.method === 'POST') {
    const body = await readBody(req);
    const id = String(body.id || '').slice(0, 140);
    if (!id) return send(res, 400, { ok: false, error: 'id' });
    const text = String(body.message || '').trim().slice(0, 700);
    if (!text && body.action !== 'open') return send(res, 400, { ok: false, error: 'message' });

    const now = Date.now();
    const thread = getOrCreateThread(id, {
      email: String(body.email || '').trim().toLowerCase().slice(0, 120),
      token: String(body.token || '').slice(0, 16),
      page: String(body.page || '').slice(0, 80),
      ua: String(body.ua || '').slice(0, 160)
    });
    thread.status = 'open';
    thread.updatedAt = now;

    if (body.action === 'open') {
      saveSupport();
      return send(res, 200, { ok: true, waitingHuman: !!thread.waitingHuman, ...publicThread(thread) });
    }

    thread.messages.push({
      id: 'm' + now + '-u',
      role: 'user',
      source: 'user',
      text,
      at: now,
      meta: body.action === 'refund' ? {
        action: 'refund',
        email: String(body.email || '').slice(0, 120),
        name: String(body.name || '').slice(0, 100),
        phone: String(body.phone || '').slice(0, 30)
      } : undefined
    });
    thread.unreadAdmin = (thread.unreadAdmin || 0) + 1;

    let auto = null;
    if (!thread.human) {
      const action = body.action === 'refund' ? 'refund'
        : (body.action === 'human' ? 'human' : 'message');
      // Já pediu humano: não spammar FAQ — só confirma que a mensagem chegou
      if (thread.waitingHuman && action !== 'human' && action !== 'refund') {
        auto = {
          message: 'Recebi sua mensagem. Um atendente humano vai responder por este mesmo chat em breve.',
          state: 'waiting_human',
          waitingHuman: true,
          showFollowUp: false
        };
      } else {
        auto = supportAutoReply({
          action,
          message: text,
          email: body.email || thread.email
        });
      }
      thread.messages.push({
        id: 'm' + now + '-b',
        role: 'bot',
        source: 'auto',
        text: auto.message,
        at: now + 1,
        data: {
          refundForm: auto.refundForm,
          state: auto.state,
          links: auto.links,
          protocol: auto.protocol,
          showFollowUp: auto.showFollowUp !== false && !auto.waitingHuman
        }
      });
      if (auto.state) thread.state = auto.state;
      if (auto.waitingHuman) thread.waitingHuman = true;
    }

    if (thread.messages.length > 120) {
      thread.messages = thread.messages.slice(-120);
    }
    saveSupport();
    return send(res, 200, {
      ok: true,
      human: !!thread.human,
      waitingHuman: !!thread.waitingHuman,
      auto,
      ...publicThread(thread)
    });
  }

  if (url.pathname === '/api/support/poll' && req.method === 'GET') {
    const id = String(url.searchParams.get('id') || '').slice(0, 140);
    const since = Number(url.searchParams.get('since') || 0) || 0;
    if (!id || !support[id]) {
      return send(res, 200, { ok: true, messages: [], human: false, status: 'none' });
    }
    const thread = support[id];
    return send(res, 200, {
      ok: true,
      human: !!thread.human,
      waitingHuman: !!thread.waitingHuman,
      status: thread.status,
      ...publicThread(thread, since)
    });
  }

  if (url.pathname === '/api/support/threads' && req.method === 'GET') {
    if (!adminOk(req, url)) return send(res, 401, { ok: false, error: 'unauthorized' });
    const list = Object.values(support)
      .sort((a, b) => {
        const aw = (a.waitingHuman ? 2 : 0) + (a.unreadAdmin ? 1 : 0);
        const bw = (b.waitingHuman ? 2 : 0) + (b.unreadAdmin ? 1 : 0);
        if (bw !== aw) return bw - aw;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      })
      .slice(0, 100)
      .map((t) => {
        const lastUser = [...(t.messages || [])].reverse().find((m) => m.role === 'user');
        const last = (t.messages || [])[t.messages.length - 1];
        return {
          id: t.id,
          email: t.email || '',
          token: t.token || '',
          status: t.status,
          human: !!t.human,
          waitingHuman: !!t.waitingHuman,
          unreadAdmin: t.unreadAdmin || 0,
          updatedAt: t.updatedAt,
          page: t.page || '',
          preview: lastUser ? String(lastUser.text || '').slice(0, 100)
            : (last ? String(last.text || '').slice(0, 100) : ''),
          lastRole: last ? last.role : '',
          count: (t.messages || []).length
        };
      });
    return send(res, 200, {
      ok: true,
      total: list.length,
      open: list.filter((t) => t.status === 'open').length,
      waiting: list.filter((t) => t.waitingHuman && t.status === 'open').length,
      threads: list
    });
  }

  if (url.pathname === '/api/support/thread' && req.method === 'GET') {
    if (!adminOk(req, url)) return send(res, 401, { ok: false, error: 'unauthorized' });
    const id = String(url.searchParams.get('id') || '').slice(0, 140);
    const thread = support[id];
    if (!thread) return send(res, 404, { ok: false, error: 'not_found' });
    thread.unreadAdmin = 0;
    saveSupport();
    return send(res, 200, {
      ok: true,
      thread: {
        id: thread.id,
        email: thread.email || '',
        token: thread.token || '',
        status: thread.status,
        human: !!thread.human,
        waitingHuman: !!thread.waitingHuman,
        page: thread.page || '',
        ua: thread.ua || '',
        createdAt: thread.createdAt,
        updatedAt: thread.updatedAt,
        messages: thread.messages || []
      }
    });
  }

  if (url.pathname === '/api/support/reply' && req.method === 'POST') {
    const body = await readBody(req);
    if (!adminOk(req, url) && body.key !== ADMIN_KEY) {
      return send(res, 401, { ok: false, error: 'unauthorized' });
    }
    const id = String(body.id || '').slice(0, 140);
    const text = String(body.message || '').trim().slice(0, 700);
    if (!id || !support[id] || !text) return send(res, 400, { ok: false, error: 'invalid' });
    const now = Date.now();
    const thread = support[id];
    thread.human = true;
    thread.waitingHuman = false;
    thread.status = 'open';
    thread.updatedAt = now;
    thread.messages.push({
      id: 'm' + now + '-a',
      role: 'agent',
      source: 'admin',
      text,
      at: now
    });
    if (thread.messages.length > 120) thread.messages = thread.messages.slice(-120);
    saveSupport();
    return send(res, 200, { ok: true, thread: publicThread(thread) });
  }

  if (url.pathname === '/api/support/close' && req.method === 'POST') {
    const body = await readBody(req);
    if (!adminOk(req, url) && body.key !== ADMIN_KEY) {
      return send(res, 401, { ok: false, error: 'unauthorized' });
    }
    const id = String(body.id || '').slice(0, 140);
    if (!id || !support[id]) return send(res, 404, { ok: false });
    support[id].status = 'closed';
    support[id].updatedAt = Date.now();
    saveSupport();
    return send(res, 200, { ok: true });
  }

  if (url.pathname === '/api/push/vapid' && req.method === 'GET') {
    if (!VAPID_PUBLIC) return send(res, 503, { ok: false, error: 'vapid_missing' });
    return send(res, 200, { ok: true, publicKey: VAPID_PUBLIC });
  }

  if (url.pathname === '/api/push/subscribe' && req.method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const sub = body.subscription;
    if (!isValidEmail(email) || !sub || !sub.endpoint) {
      return send(res, 400, { ok: false, error: 'invalid' });
    }
    const row = pushByEmail[email] || { email, subs: [], hora: PUSH_HORA_PADRAO, updatedAt: 0 };
    // Horário fixo do Salmo diário
    row.hora = PUSH_HORA_PADRAO;
    row.updatedAt = Date.now();
    row.ua = String(body.ua || row.ua || '').slice(0, 160);
    row.standalone = !!body.standalone;
    row.subs = (row.subs || []).filter((s) => s && s.endpoint && s.endpoint !== sub.endpoint);
    row.subs.push(sub);
    if (row.subs.length > 5) row.subs = row.subs.slice(-5);
    pushByEmail[email] = row;
    savePush();
    return send(res, 200, { ok: true, email, hora: row.hora, devices: row.subs.length });
  }

  // Autoteste do próprio membro (após inscrever) — rate limit simples
  if (url.pathname === '/api/push/ping' && req.method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) return send(res, 400, { ok: false, error: 'email_invalido' });
    const row = pushByEmail[email];
    if (!row || !row.subs || !row.subs.length) {
      return send(res, 404, { ok: false, error: 'no_subscription' });
    }
    const now = Date.now();
    if (row.lastPing && now - row.lastPing < 45_000) {
      return send(res, 429, { ok: false, error: 'rate_limit' });
    }
    row.lastPing = now;
    pushByEmail[email] = row;
    savePush();
    const salmo = salmoDoDia();
    const result = await sendPushToEmail(email, {
      titulo: salmo.titulo,
      corpo: salmo.corpo,
      url: './index.html#mensagem',
      tag: 'amens-salmo-teste'
    });
    return send(res, result.ok ? 200 : 404, { ok: result.ok, ...result, email, salmo: salmo.ref });
  }

  if (url.pathname === '/api/push/status' && req.method === 'GET') {
    if (!adminOk(req, url)) return send(res, 401, { ok: false, error: 'unauthorized' });
    const email = String(url.searchParams.get('email') || '').trim().toLowerCase();
    if (email) {
      const row = pushByEmail[email];
      return send(res, 200, {
        ok: true,
        email,
        subscribed: !!(row && row.subs && row.subs.length),
        devices: row?.subs?.length || 0,
        hora: row?.hora || null,
        updatedAt: row?.updatedAt || null
      });
    }
    const list = Object.values(pushByEmail).map((r) => ({
      email: r.email,
      devices: (r.subs || []).length,
      hora: r.hora || PUSH_HORA_PADRAO,
      updatedAt: r.updatedAt || 0
    }));
    return send(res, 200, { ok: true, total: list.length, list: list.slice(0, 200) });
  }

  if (url.pathname === '/api/push/send' && req.method === 'POST') {
    const body = await readBody(req);
    if (!adminOk(req, url) && body.key !== ADMIN_KEY) {
      return send(res, 401, { ok: false, error: 'unauthorized' });
    }
    const email = String(body.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) return send(res, 400, { ok: false, error: 'email_invalido' });
    const salmo = salmoDoDia();
    const result = await sendPushToEmail(email, {
      titulo: String(body.titulo || salmo.titulo).slice(0, 80),
      corpo: String(body.corpo || salmo.corpo).slice(0, 180),
      url: String(body.url || './index.html#mensagem').slice(0, 120),
      tag: 'amens-salmo-admin'
    });
    return send(res, result.ok ? 200 : 404, { ok: result.ok, ...result, email, salmo: salmo.ref });
  }

  return send(res, 404, { ok: false, error: 'not_found' });
}

function serveStatic(req, res, url) {
  let file = safeJoin(ROOT, url.pathname);
  if (!file) return send(res, 403, 'Forbidden', 'text/plain');

  if (!path.extname(file) && fs.existsSync(file + '.html')) file += '.html';
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    file = path.join(file, 'index.html');
  }
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return send(res, 404, 'Not found', 'text/plain');
  }

  const stat = fs.statSync(file);
  const type = contentType(file);
  const base = path.basename(file).toLowerCase();
  // sw.js NÃO pode cair na regra geral de .js (senão fica 7 dias em cache e trava o app)
  const cache = (base === 'sw.js' || base.endsWith('.webmanifest'))
    ? 'no-cache, no-store, must-revalidate'
    : (/\.(mp3|mp4)$/i.test(file)
      ? 'public, max-age=3600'
      : (/\.(css|js|woff2|png|jpg|jpeg|svg|webp|pdf)$/i.test(file)
        ? 'public, max-age=604800'
        : 'no-cache'));

  const total = stat.size;
  const isMedia = /\.(mp4|mp3|pdf|woff2)$/i.test(file);
  const etag = '"' + total.toString(16) + '-' + Number(stat.mtimeMs).toString(16) + '"';
  const headers = {
    'Content-Type': type,
    'Cache-Control': cache,
    'Accept-Ranges': 'bytes',
    'Content-Length': String(total),
    ETag: etag
  };

  // HEAD: só metadados (iOS precisa de Content-Length + Accept-Ranges)
  if (req.method === 'HEAD') {
    res.writeHead(200, headers);
    return res.end();
  }

  const range = String(req.headers.range || '');
  if (isMedia && /^bytes=\d*-\d*$/i.test(range)) {
    const m = /^bytes=(\d*)-(\d*)$/i.exec(range);
    let start = m[1] ? parseInt(m[1], 10) : 0;
    let end = m[2] ? parseInt(m[2], 10) : (total - 1);
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
      res.writeHead(416, {
        'Content-Range': `bytes */${total}`,
        'Accept-Ranges': 'bytes',
        ETag: etag
      });
      return res.end();
    }
    end = Math.min(end, total - 1);
    const chunk = end - start + 1;
    res.writeHead(206, {
      'Content-Type': type,
      'Cache-Control': cache,
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(chunk),
      ETag: etag
    });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }

  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
    return serveStatic(req, res, url);
  } catch {
    send(res, 500, { ok: false });
  }
});

server.listen(PORT, () => {
  console.log('7 Améns listening on', PORT);
});

setInterval(() => {
  pruneOnline();
  saveStats();
  dispararSalmoDiario().catch(() => {});
}, 30_000);

// Alinha inscritos existentes para 07:30
(() => {
  let mudou = false;
  for (const email of Object.keys(pushByEmail)) {
    if (pushByEmail[email].hora !== PUSH_HORA_PADRAO) {
      pushByEmail[email].hora = PUSH_HORA_PADRAO;
      mudou = true;
    }
  }
  if (mudou) savePush();
})();
