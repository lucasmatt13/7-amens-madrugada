/* Service Worker — 7 Améns da Madrugada */
const VERSION = 'amens-v31';
const SHELL = [
  './',
  './index.html',
  './novena.html',
  './dia.html',
  './guia.html',
  './mais.html',
  './tutorial.html',
  './bonus.html',
  './diario.html',
  './familia.html',
  './arcanjos.html',
  './cantico.html',
  './manifest.webmanifest',
  './css/styles.css',
  './css/support.css',
  './css/app-shell.css',
  './css/premium.css',
  './assets/fonts/manrope.css',
  './assets/fonts/literata.css',
  './assets/fonts/literata-600.woff2',
  './assets/fonts/literata-700.woff2',
  './js/app.js',
  './js/pwa.js',
  './js/nav.js',
  './js/progresso.js',
  './js/mensagens.js',
  './js/notificacoes.js',
  './js/onboarding.js',
  './js/support.js',
  './js/dias.js',
  './js/materiais.js',
  './js/trava.js',
  './js/tocador.js',
  './js/player.js',
  './js/arcanjos.js',
  './js/cantico.js',
  './js/entregaveis.js',
  './js/entregaveis-data.js',
  './js/acesso.js',
  './assets/images/icon-192.png',
  './assets/images/icon-512.png',
  './assets/images/icon-96.png',
  './assets/images/icon-180.png',
  './assets/images/home/7-oracoes.jpg',
  './assets/images/home/arcanjos.jpg',
  './assets/images/home/cantico.jpg',
  './assets/images/home/diario.jpg',
  './assets/images/home/familia.jpg',
  './assets/images/tutorial/iphone-1-safari.jpg',
  './assets/images/tutorial/iphone-2-compartilhar.jpg',
  './assets/images/tutorial/iphone-3-adicionar.jpg',
  './assets/images/tutorial/iphone-4-icone.jpg',
  './assets/images/tutorial/android-1-chrome.jpg',
  './assets/images/tutorial/android-2-instalar.jpg',
  './assets/images/tutorial/android-3-confirmar.jpg',
  './assets/images/tutorial/android-4-icone.jpg',
  './assets/images/tutorial/notif-permitir.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // NÃO interceptar mídia / Range: no iPhone (Safari/PWA) o SW quebra
  // streaming com bytes=0-1 e o vídeo fica no spinner para sempre.
  if (req.headers.has('range') || /\.(mp4|mp3|m4a|wav|pdf)(\?|$)/i.test(url.pathname)) {
    return;
  }

  // Gate de acesso + admin: sempre rede, sem cache stale
  if (/\/js\/acesso\.js$/i.test(url.pathname) || /\/admin\.html$/i.test(url.pathname)) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(() => caches.match(req))
    );
    return;
  }

  // HTML/JS/CSS: network-first para sempre exibir a versão nova
  if (/\.(html?|js|css)(\?|$)/i.test(url.pathname) || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // Demais assets: cache-first com atualização em segundo plano
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => cached);

      return cached || network;
    })
  );
});

self.addEventListener('push', (event) => {
  let data = {
    titulo: 'Hora da oração',
    corpo: 'Chegou o momento da sua madrugada. Que a paz do Senhor esteja com você.',
    url: './novena.html'
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    }
  } catch (_) {
    try {
      const txt = event.data && event.data.text();
      if (txt) data.corpo = String(txt).slice(0, 180);
    } catch (_) {}
  }
  const origin = self.registration.scope;
  event.waitUntil(
    self.registration.showNotification(data.titulo || 'Hora da oração', {
      body: data.corpo || '',
      icon: origin + 'assets/images/icon-192.png',
      badge: origin + 'assets/images/icon-96.png',
      tag: data.tag || 'amens-push',
      renotify: true,
      requireInteraction: false,
      data: { url: data.url || './novena.html' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  let target = (event.notification.data && event.notification.data.url) || './novena.html';
  try { target = new URL(target, self.registration.scope).href; } catch (_) {}
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          if (client.navigate) client.navigate(target);
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    })
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'skip-waiting') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'notify' && data.titulo) {
    event.waitUntil(
      self.registration.showNotification(data.titulo, {
        body: data.corpo || '',
        icon: './assets/images/icon-192.png',
        badge: './assets/images/icon-96.png',
        tag: data.tag || 'amens-msg',
        data: { url: data.url || './index.html' }
      })
    );
  }
});
