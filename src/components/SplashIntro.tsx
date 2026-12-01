import { useEffect, useState } from 'react';

/**
 * Animation d'ouverture : la plume du logo PLUME écrit le mot « PLUME »
 * (sa vraie typographie, révélée sous la pointe), puis revient se poser à
 * gauche du mot : l'écran se termine sur le logo officiel, puis s'efface.
 * Seulement à la toute première ouverture de l'app ; toucher pour passer ; version fixe si l'appareil
 * demande moins d'animations.
 *
 * Géométrie : celle du logo officiel (498 × 193 px) mise à 300 px de large.
 * Plume : 0–94 × 0–116 ; mot : x 110–300, y 46–78.
 */
const SEEN_KEY = 'plume_intro_seen';
const TOTAL_MS = 2500;
const REDUCED_MS = 800;

function isDark(): boolean {
  try { return localStorage.getItem('plume_dark_mode') === 'true'; } catch { return false; }
}

export default function SplashIntro() {
  const [show, setShow] = useState(() => {
    try { return !localStorage.getItem(SEEN_KEY); } catch { return true; }
  });
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const dark = isDark();

  useEffect(() => {
    if (!show) return;
    try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* navigation privée */ }
    // On attend les deux images du logo (au plus 600 ms) pour démarrer net.
    const load = (src: string) => new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = src;
    });
    let cancelled = false;
    Promise.race([
      Promise.all([load('/logo-feather.png'), load('/logo-word.png')]),
      new Promise((resolve) => setTimeout(resolve, 600)),
    ]).finally(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, [show]);

  useEffect(() => {
    if (!ready) return;
    const leaveAt = reduced ? REDUCED_MS : TOTAL_MS;
    const t1 = setTimeout(() => setLeaving(true), leaveAt);
    const t2 = setTimeout(() => setShow(false), leaveAt + 450);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [ready, reduced]);

  if (!show) return null;

  const skip = () => { setLeaving(true); setTimeout(() => setShow(false), 300); };

  return (
    <div
      role="presentation"
      onClick={skip}
      className={`plume-intro ${ready ? 'is-ready' : ''} ${reduced ? 'is-reduced' : ''} ${leaving ? 'is-leaving' : ''} ${dark ? 'is-dark' : ''}`}
      style={{ background: dark ? '#14100D' : '#F6EFE3' }}
    >
      <style>{`
.plume-intro{position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;transition:opacity .45s ease}
.plume-intro.is-leaving{opacity:0}
.plume-intro .stage{position:relative;width:300px;height:116px}
.plume-intro .word{position:absolute;left:110px;top:46px;width:190px;height:auto;clip-path:inset(0 100% 0 0)}
.plume-intro.is-dark .word{filter:brightness(0) invert(.93) sepia(.15)}
.plume-intro.is-ready .word{animation:pi-write 1.3s cubic-bezier(.5,.1,.45,.95) .35s forwards}
.plume-intro .feather{position:absolute;left:0;top:0;width:94px;height:auto;transform-origin:0 100%;opacity:0;transform:translate(106px,-60px) rotate(8deg)}
.plume-intro.is-ready .feather{animation:pi-feather 2.2s cubic-bezier(.45,.05,.3,1) forwards}
.plume-intro .nib{display:block;width:100%;height:auto}
.plume-intro.is-ready .nib{animation:pi-scribble .16s ease-in-out .35s 8 alternate}
.plume-intro.is-reduced .word,.plume-intro.is-reduced .feather,.plume-intro.is-reduced .nib{animation:none!important;clip-path:none;opacity:1;transform:none}
@keyframes pi-write{to{clip-path:inset(0 0 0 0)}}
@keyframes pi-feather{
  0%{opacity:0;transform:translate(106px,-70px) rotate(8deg)}
  14%{opacity:1;transform:translate(106px,-38px) rotate(0deg)}
  74%{opacity:1;transform:translate(292px,-38px) rotate(0deg)}
  100%{opacity:1;transform:translate(0px,0px) rotate(0deg)}
}
@keyframes pi-scribble{from{transform:translateY(0) rotate(0)}to{transform:translateY(-4px) rotate(3deg)}}
      `}</style>
      <div className="stage" aria-label="PLUME">
        <img className="word" src="/logo-word.png" alt="" draggable={false} />
        <div className="feather">
          <img className="nib" src="/logo-feather.png" alt="" draggable={false} />
        </div>
      </div>
    </div>
  );
}
