(() => {
  'use strict';

  const STYLE_ID = 'svp-style';
  const BUFFER_TARGET = 2.5;
  const BUFFER_RESUME = 1.2;

  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
.svp{position:relative;width:100%;max-width:400px;margin:0 auto;aspect-ratio:3/4;border-radius:22px;overflow:hidden;background:#1a120e;contain:content;box-shadow:0 18px 40px -22px rgba(40,24,14,.55)}
.svp-v{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;background:#1a120e}
.svp-cover{position:absolute;inset:0;width:100%;height:100%;border:0;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:12px;padding:28px 22px 34px;background:linear-gradient(0deg,rgba(24,16,10,.88) 0%,rgba(24,16,10,.35) 42%,rgba(24,16,10,.08) 70%);color:#fff;font-family:inherit;z-index:3}
.svp-hint{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;opacity:.82;text-shadow:0 1px 8px #000;margin:0}
.svp-cta{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:54px;width:100%;max-width:280px;padding:0 20px;border-radius:16px;border:1px solid #f4e4b8;background:linear-gradient(180deg,#f0d9a0,#e2c47a);color:#2a2118;font-weight:800;font-size:16px;letter-spacing:-.2px;box-shadow:0 10px 24px -12px rgba(0,0,0,.45)}
.svp-tri{width:0;height:0;border-top:7px solid transparent;border-bottom:7px solid transparent;border-left:12px solid currentColor}
.svp.on .svp-cover{display:none}
.svp-bar{display:none;position:absolute;left:12px;right:12px;bottom:12px;height:4px;border-radius:999px;background:rgba(255,255,255,.22);pointer-events:none;z-index:4;overflow:hidden}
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
    const txt = label || 'Clique para ouvir';
    return `<div class="svp" data-src="${src}"${p}><video class="svp-v" preload="none" playsinline webkit-playsinline muted></video><button class="svp-cover" type="button"><span class="svp-hint">Seu vídeo já começou</span><span class="svp-cta"><span class="svp-tri"></span>${txt}</span></button><div class="svp-bar"><i></i></div><div class="svp-car" aria-hidden="true"></div></div>`;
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
      if (v.readyState < 2 || ahead < (waitingForBuffer ? BUFFER_RESUME : 0.35)) {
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

    function startStream() {
      if (started) return;
      started = true;
      playWanted = true;
      v.preload = 'auto';
      if (v.getAttribute('src') !== src) {
        v.src = src;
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

    c.addEventListener('click', () => {
      startStream();
      unmuted = true;
      try { v.volume = 1; } catch (_) {}
      v.muted = false;
      v.controls = false;
      v.removeAttribute('controls');
      playWanted = true;
      box.classList.add('on');
      tryPlay();
    });

    v.addEventListener('loadeddata', tryPlay);
    v.addEventListener('canplay', tryPlay);
    v.addEventListener('canplaythrough', () => {
      waitingForBuffer = false;
      tryPlay();
    });
    v.addEventListener('progress', () => {
      if (waitingForBuffer && bufferedAhead(v) >= BUFFER_TARGET) tryPlay();
    });
    v.addEventListener('timeupdate', () => {
      if (waitingForBuffer) return;
      const ahead = bufferedAhead(v);
      if (ahead < 0.35 && !v.paused && v.readyState < 4) {
        waitingForBuffer = true;
        try { v.pause(); } catch (_) {}
        esp(1);
        return;
      }
      esp(0);
      upd();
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
    v.addEventListener('ended', () => { bar.style.width = '100%'; });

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
