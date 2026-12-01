import { useEffect, useState } from 'react';

/**
 * Animation d'ouverture : la plume du logo glisse et « écrit » le mot PLUME,
 * souligne d'un trait corail, puis l'écran s'efface sur l'app.
 * Une fois par lancement ; touche pour passer ; version courte si l'appareil
 * demande moins d'animations.
 */
const SEEN_KEY = 'plume_intro_seen';
const TOTAL_MS = 2600;
const REDUCED_MS = 700;

function isDark(): boolean {
  try { return localStorage.getItem('plume_dark_mode') === 'true'; } catch { return false; }
}

export default function SplashIntro() {
  const [show, setShow] = useState(() => {
    try { return !sessionStorage.getItem(SEEN_KEY); } catch { return true; }
  });
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const dark = isDark();

  useEffect(() => {
    if (!show) return;
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* navigation privée */ }
    // On attend la police du mot (au plus 500 ms) pour que l'écriture ne saute pas.
    const fontsReady = document.fonts?.load ? document.fonts.load('700 96px Fraunces') : Promise.resolve();
    const fallback = new Promise((resolve) => setTimeout(resolve, 500));
    let cancelled = false;
    Promise.race([fontsReady, fallback]).finally(() => { if (!cancelled) setReady(true); });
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

  const ink = dark ? '#F1E8DA' : '#241A14';
  const skip = () => { setLeaving(true); setTimeout(() => setShow(false), 300); };

  return (
    <div
      role="presentation"
      onClick={skip}
      className={`plume-intro ${ready ? 'is-ready' : ''} ${reduced ? 'is-reduced' : ''} ${leaving ? 'is-leaving' : ''}`}
      style={{ background: dark ? '#14100D' : '#F6EFE3' }}
    >
      <style>{`
.plume-intro{position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;transition:opacity .45s ease}
.plume-intro.is-leaving{opacity:0}
.plume-intro .stage{position:relative;width:300px;height:150px}
.plume-intro svg{position:absolute;inset:0;overflow:visible}
.plume-intro .word{font-family:Fraunces,Georgia,serif;font-weight:700;font-size:78px;letter-spacing:.02em}
.plume-intro .fillword{clip-path:inset(0 100% 0 0)}
.plume-intro.is-ready .fillword{animation:pi-write 1.45s cubic-bezier(.55,.1,.45,.95) .25s forwards}
.plume-intro .trace{fill:none;stroke-width:1.4;stroke-dasharray:900;stroke-dashoffset:900}
.plume-intro.is-ready .trace{animation:pi-trace 1.45s cubic-bezier(.55,.1,.45,.95) .25s forwards}
.plume-intro .underline{fill:none;stroke:#FF6B4A;stroke-width:5;stroke-linecap:round;stroke-dasharray:300;stroke-dashoffset:300}
.plume-intro.is-ready .underline{animation:pi-trace-u .5s ease-out 1.75s forwards}
.plume-intro .feather{position:absolute;left:0;top:0;width:58px;height:auto;transform:translate(-10px,-40px) rotate(18deg);opacity:0}
.plume-intro.is-ready .feather{animation:pi-feather 2.3s cubic-bezier(.45,.05,.3,1) forwards}
.plume-intro .nib{display:block;width:100%;height:auto}
.plume-intro.is-ready .nib{animation:pi-scribble .18s ease-in-out .25s 8 alternate}
.plume-intro.is-reduced .fillword,.plume-intro.is-reduced .trace,.plume-intro.is-reduced .underline,.plume-intro.is-reduced .feather,.plume-intro.is-reduced .nib{animation:none!important;transform:none;stroke-dashoffset:0;opacity:1;clip-path:none}
.plume-intro.is-reduced .feather{transform:translate(-44px,28px)}
@keyframes pi-write{to{clip-path:inset(0 0 0 0)}}
@keyframes pi-trace{to{stroke-dashoffset:0}}
@keyframes pi-trace-u{to{stroke-dashoffset:0}}
@keyframes pi-feather{
  0%{opacity:0;transform:translate(0px,-30px) rotate(10deg)}
  10%{opacity:1;transform:translate(12px,22px) rotate(18deg)}
  72%{opacity:1;transform:translate(282px,22px) rotate(18deg)}
  100%{opacity:1;transform:translate(-44px,28px) rotate(0deg)}
}
@keyframes pi-scribble{from{transform:translateY(0) rotate(0)}to{transform:translateY(5px) rotate(-4deg)}}
      `}</style>
      <div className="stage" aria-label="PLUME">
        <svg viewBox="0 0 300 150" aria-hidden="true">
          <text className="word trace" x="150" y="100" textAnchor="middle" stroke={ink}>PLUME</text>
          <text className="word fillword" x="150" y="100" textAnchor="middle" fill={ink}>PLUME</text>
          <path className="underline" d="M30 122 C 100 112, 200 130, 270 116" />
        </svg>
        <div className="feather">
          <img className="nib" src="/feather-color.png" alt="" draggable={false} />
        </div>
      </div>
    </div>
  );
}
