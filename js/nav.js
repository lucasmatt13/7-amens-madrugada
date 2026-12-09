(() => {
  'use strict';

  const PAGE = (location.pathname.split('/').pop() || 'index.html').toLowerCase() || 'index.html';

  const ITEMS = [
    {
      id: 'inicio',
      href: 'index.html',
      label: 'Início',
      match: ['index.html', '', 'poder'],
      icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z"/></svg>'
    },
    {
      id: 'jornada',
      href: 'novena.html',
      label: 'Jornada',
      match: ['novena.html', 'dia.html', 'guia.html'],
      icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
    },
    {
      id: 'extras',
      href: 'arcanjos.html',
      label: 'Extras',
      match: ['arcanjos.html', 'arcanjo.html', 'oracao-arcanjo.html', 'cantico.html', 'cantico-dia.html'],
      icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 14.5 9H21l-5 3.8L18 19l-6-4-6 4 2-6.2L3 9h6.5L12 3Z"/></svg>'
    },
    {
      id: 'mais',
      href: 'mais.html',
      label: 'Mais',
      match: ['mais.html', 'bonus.html', 'diario.html', 'familia.html', 'tutorial.html'],
      icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>'
    }
  ];

  function ativo(item) {
    return item.match.includes(PAGE);
  }

  function garantirAnalytics() {
    if (document.querySelector('script[data-amens-analytics]')) return;
    if (/admin\.html$/i.test(PAGE)) return;
    const s = document.createElement('script');
    s.src = 'js/analytics.js';
    s.defer = true;
    s.setAttribute('data-amens-analytics', '1');
    document.head.appendChild(s);
  }

  function garantirAcesso() {
    if (document.querySelector('script[data-amens-acesso]')) return;
    if (/admin\.html$/i.test(PAGE)) return;
    const s = document.createElement('script');
    s.src = 'js/acesso.js';
    s.setAttribute('data-amens-acesso', '1');
    document.head.appendChild(s);
  }

  function montar() {
    garantirAcesso();
    garantirAnalytics();
    if (document.querySelector('.app-tabbar')) return;
    // Painel admin não usa tabbar do membro
    if (/admin\.html$/i.test(PAGE)) return;
    const nav = document.createElement('nav');
    nav.className = 'app-tabbar';
    nav.setAttribute('aria-label', 'Navegação principal');
    nav.innerHTML = ITEMS.map((item) => `
      <a class="app-tab ${ativo(item) ? 'is-active' : ''}" href="${item.href}" data-tab="${item.id}">
        <span class="app-tab-icon" aria-hidden="true">${item.icon}</span>
        <span class="app-tab-label">${item.label}</span>
      </a>
    `).join('');
    document.body.appendChild(nav);
    document.documentElement.classList.add('has-tabbar');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montar);
  } else {
    montar();
  }
})();
