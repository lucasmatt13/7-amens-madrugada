(() => {
  'use strict';

  const STYLE_ID = 'svp-style';
  const BUFFER_TARGET = 1.0;
  const BUFFER_RESUME = 0.4;

  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
.svp{position:relative;width:100%;max-width:400px;margin:0 auto;aspect-ratio:3/4;border-radius:24px;overflow:hidden;background:#1a120e;contain:content;box-shadow:0 18px 40px -22px rgba(40,24,14,.55)}
.svp-v{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;background:#1a120e}
.svp-cover{position:absolute;inset:0;width:100%;height:100%;border:0;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:14px;padding:28px 20px 28px;background:linear-gradient(180deg,rgba(18,12,8,.15) 0%,rgba(18,12,8,.28) 38%,rgba(18,12,8,.92) 100%);color:#fff;font-family:inherit;z-index:3}
.svp-peace{margin:0;max-width:16ch;font-size:15px;font-weight:600;line-height:1.35;text-align:center;text-shadow:0 2px 14px rgba(0,0,0,.45)}
.svp-hint{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.78;text-shadow:0 1px 8px #000;margin:0}
.svp-cta{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:56px;width:100%;max-width:280px;padding:0 22px;border-radius:16px;border:1px solid #f4e4b8;background:linear-gradient(180deg,#f3dfad,#e2c47a);color:#2a2118;font-weight:800;font-size:16px;letter-spacing:-.2px;box-shadow:0 12px 28px -12px rgba(0,0,0,.5)}
.svp-cta:active{transform:scale(.98)}
.svp-tri{width:0;height:0;border-top:7px solid transparent;border-bottom:7px solid transparent;border-left:12px solid currentColor}
.svp.on .svp-cover{display:none}
.svp-tap{display:none;position:absolute;inset:0;z-index:3;border:0;background:transparent;cursor:pointer}
.svp.on .svp-tap{display:block}
.svp-bar{display:none;position:absolute;left:14px;right:14px;bottom:14px;height:4px;border-radius:999px;background:rgba(255,255,255,.22);pointer-events:none;z-index:4;overflow:hidden}
.svp.on .svp-bar{display:block}
.svp-bar i{display:block;width:0;height:100%;background:#ecd69a;will-change:width;border-radius:inherit}
.svp-car{display:none;position:absolute;left:50%;top:50%;width:2.6em;height:2.6em;margin:-1.3em 0 0 -1.3em;border:.28em solid rgba(255,255,255,.3);border-top-color:#fff;border-radius:50%;pointer-events:none;z-index:5;animation:svp-gira .8s linear infinite}
.svp.esp .svp-car{display:block}
@keyframes svp-gira{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.svp-car{animation:none;border-top-color:#fff}}
`;
    document.head.appendChild(style);
  }

  function markup(src, poster, label) {
    const p = poster ? ` data-poster="${poster}"` : '';
    const txt = label || 'Ouvir do início';
    return `<div class="svp" data-src="${src}"${p}><video class="svp-v" preload="none" playsinline webkit-playsinline muted></video><button class="svp-cover" type="button" aria-label="${txt}"><span class="svp-peace">Que a paz do Senhor esteja com você</span><span class="svp-hint">Toque para ouvir com áudio</span><span class="svp-cta"><span class="svp-tri"></span>${txt}</span></button><button class="svp-tap" type="button" aria-label="Pausar ou continuar"></button><div class="svp-bar"><i></i></div><div class="svp-car" aria-hidden="true"></div></div>`;
  }

  function bufferedAhead(v) {
    try {
      const t = v.currentTime || 0;
      const b = v.buffered;
      for (let i = 0; i < b.length; i++) {
        if (b.start(i) <= t + 0.15 && b.end(i) > t) {
          return b.end(i) - t;
        }
      }
    } catch (_) {}
    return 0;
  }

  function init(box) {
    if (box.__svp) return;
    box.__svp = 1;
    const v = box.querySelector('.svp-v');
    const c = box.querySelector('.svp-cover');
    const tap = box.querySelector('.svp-tap');
    const bar = box.querySelector('.svp-bar i');
    const src = box.getAttribute('data-src');
    const poster = box.getAttribute('data-poster');
    const AL = 2;
    let started = false;
    let unmuted = false;
    let waitingForBuffer = false;
    let playWanted = false;

    if (poster) v.setAttribute('poster', poster);
    v.removeAttribute('controls');
    v.controls = false;
    try { v.volume = 1; } catch (_) {}
    v.muted = true;
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.preload = 'none';

    function tryPlay() {
      if (!playWanted) return;
      const ahead = bufferedAhead(v);
      const need = waitingForBuffer ? BUFFER_RESUME : 0.2;
      // readyState>=2 (HAVE_CURRENT_DATA) já basta no iOS; não exigir buffer longo
      if (v.readyState < 2 && ahead < need) {
        waitingForBuffer = true;
        esp(1);
        return;
      }
      waitingForBuffer = false;
      esp(0);
      const p = v.play();
      if (p && p.catch) p.catch(() => {});
    }

    function upd() {
      const d = v.duration || 0;
      if (!d || !isFinite(d)) return;
      const t = Math.min(1, Math.max(0, (v.currentTime || 0) / d));
      bar.style.width = (100 * Math.pow(1 - Math.pow(1 - t, 2), 1 / AL)).toFixed(2) + '%';
    }

    let espT = null;
    function esp(on) {
      if (espT) { clearTimeout(espT); espT = null; }
      if (!on) { box.classList.remove('esp'); return; }
      espT = setTimeout(() => {
        espT = null;
        if (waitingForBuffer || v.readyState < 3) box.classList.add('esp');
      }, 280);
    }

    function absSrc(raw) {
      try { return new URL(raw, location.href).href; } catch (_) { return raw; }
    }

    function startStream() {
      if (started) return;
      started = true;
      playWanted = true;
      v.preload = 'auto';
      const abs = absSrc(src);
      if (v.getAttribute('src') !== abs && v.src !== abs) {
        v.src = abs;
        try { v.load(); } catch (_) {}
      }
      waitingForBuffer = true;
      esp(1);
      tryPlay();
    }

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio > 0.25) {
            startStream();
            io.disconnect();
            break;
          }
        }
      }, { threshold: [0, 0.25, 0.5] });
      io.observe(box);
      requestAnimationFrame(() => {
        const r = box.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) startStream();
      });
    } else {
      startStream();
    }

    function restartFromStart() {
      playWanted = true;
      waitingForBuffer = true;
      if (bar) bar.style.width = '0%';
      esp(1);

      const playNow = () => {
        waitingForBuffer = false;
        esp(0);
        const p = v.play();
        if (p && p.catch) p.catch(() => tryPlay());
        else tryPlay();
      };

      const seekZero = () => {
        try { v.pause(); } catch (_) {}
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          playNow();
        };
        try {
          if (typeof v.fastSeek === 'function') v.fastSeek(0);
          else v.currentTime = 0;
        } catch (_) {}
        v.addEventListener('seeked', finish, { once: true });
        // iOS às vezes não dispara seeked se já estava perto de 0
        setTimeout(() => {
          try { if (v.currentTime > 0.2) v.currentTime = 0; } catch (_) {}
          finish();
        }, 180);
      };

      const abs = absSrc(src);

      if (!started || !v.src) {
        started = true;
        v.preload = 'auto';
        v.src = abs;
        try { v.load(); } catch (_) {}
        v.addEventListener('loadedmetadata', seekZero, { once: true });
        v.addEventListener('canplay', playNow, { once: true });
        setTimeout(playNow, 800);
        return;
      }
      if (v.getAttribute('src') !== abs && v.src !== abs) {
        v.src = abs;
        try { v.load(); } catch (_) {}
        v.addEventListener('loadedmetadata', seekZero, { once: true });
        setTimeout(playNow, 800);
        return;
      }
      if (v.readyState >= 1) seekZero();
      else {
        v.addEventListener('loadedmetadata', seekZero, { once: true });
        setTimeout(playNow, 800);
      }
    }

    let retried = false;
    v.addEventListener('error', () => {
      if (retried || !src) return;
      retried = true;
      const bust = absSrc(src) + (String(src).includes('?') ? '&' : '?') + 'r=' + Date.now();
      waitingForBuffer = true;
      esp(1);
      v.src = bust;
      try { v.load(); } catch (_) {}
      if (playWanted) tryPlay();
    });

    c.addEventListener('click', (ev) => {
      ev.preventDefault();
      unmuted = true;
      try { v.volume = 1; } catch (_) {}
      v.muted = false;
      v.removeAttribute('muted');
      v.controls = false;
      v.removeAttribute('controls');
      box.classList.add('on');
      // Sempre recomeça do início ao tocar "ouvir"
      restartFromStart();
      try {
        box.dispatchEvent(new CustomEvent('svp:started', { bubbles: true }));
      } catch (_) {}
    });

    if (tap) {
      tap.addEventListener('click', () => {
        if (!unmuted) return;
        if (v.paused) {
          playWanted = true;
          tryPlay();
        } else {
          playWanted = false;
          try { v.pause(); } catch (_) {}
        }
      });
    }

    v.addEventListener('loadeddata', tryPlay);
    v.addEventListener('canplay', tryPlay);
    v.addEventListener('canplaythrough', () => {
      waitingForBuffer = false;
      tryPlay();
    });
    v.addEventListener('progress', () => {
      if (waitingForBuffer && bufferedAhead(v) >= BUFFER_TARGET) tryPlay();
    });
    let nearEndSent = false;
    v.addEventListener('timeupdate', () => {
      if (waitingForBuffer) {
        // se já tem dado suficiente, tenta sair do spinner
        if (v.readyState >= 2 || bufferedAhead(v) >= BUFFER_RESUME) tryPlay();
        return;
      }
      const ahead = bufferedAhead(v);
      // só pausa por buffer se realmente ficou sem dados (readyState < 2)
      if (ahead < 0.15 && !v.paused && v.readyState < 2) {
        waitingForBuffer = true;
        try { v.pause(); } catch (_) {}
        esp(1);
        return;
      }
      esp(0);
      upd();
      // marca na metade pra liberar progresso mesmo se o ended falhar no iOS
      try {
        const d = v.duration || 0;
        if (!nearEndSent && unmuted && d > 5 && (v.currentTime / d) >= 0.5) {
          nearEndSent = true;
          box.dispatchEvent(new CustomEvent('svp:nearend', { bubbles: true }));
        }
      } catch (_) {}
    });
    v.addEventListener('waiting', () => {
      waitingForBuffer = true;
      esp(1);
    });
    v.addEventListener('playing', () => {
      waitingForBuffer = false;
      esp(0);
      upd();
    });
    v.addEventListener('stalled', () => {
      waitingForBuffer = true;
      esp(1);
    });
    v.addEventListener('ended', () => {
      bar.style.width = '100%';
      try {
        box.dispatchEvent(new CustomEvent('svp:ended', { bubbles: true }));
      } catch (_) {}
    });

    if ('IntersectionObserver' in window) {
      const pauseIo = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (!e.isIntersecting && !v.paused && !unmuted) {
            playWanted = false;
            try { v.pause(); } catch (_) {}
          } else if (e.isIntersecting && started && v.muted) {
            playWanted = true;
            tryPlay();
          }
        }
      }, { threshold: 0 });
      pauseIo.observe(box);
    }
  }

  function scan(root) {
    (root || document).querySelectorAll('.svp').forEach(init);
  }

  window.SVP = { markup, scan, init };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => scan());
  } else {
    scan();
  }

  const mo = new MutationObserver((muts) => {
    for (const m of muts) {
      m.addedNodes.forEach((n) => {
        if (n.nodeType !== 1) return;
        if (n.classList && n.classList.contains('svp')) init(n);
        else if (n.querySelectorAll) scan(n);
      });
    }
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
})();
