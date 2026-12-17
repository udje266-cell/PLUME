/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Lecteur des OST de chapitre. Suit le passage lu (paragraphes visibles) et
 * lance tout seul la musique programmee par l'auteur : video YouTube, titre
 * Spotify ou ambiance PLUME. Fondu entre ambiances ; volume baisse pendant la
 * lecture a voix haute. Si l'appareil bloque le son, un bouton « Activer la
 * musique » apparait (un seul appui).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Flag, Music2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { openReport } from '../moderation/MemberModeration';
import { AmbientPlayer } from '../../utils/ambientAudio';
import { cueAt, cueBoundaries, cueKey, mapParagraph, type AmbientId, type SoundtrackCue } from '../../utils/soundtrack';

const PREFS_KEY = 'plume_ost_prefs';
const SCROLL_THROTTLE_MS = 350;
/** Un passage commence quand son paragraphe passe au-dessus de cette hauteur d'ecran. */
const TRIGGER_RATIO = 0.55;
const DUCK_FACTOR = 0.3;

interface Prefs { enabled: boolean; volume: number; collapsed: boolean }

function readPrefs(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (raw && typeof raw.enabled === 'boolean') return { enabled: raw.enabled, volume: Math.min(1, Math.max(0, Number(raw.volume) || 0.7)), collapsed: raw.collapsed === true };
  } catch { /* stockage indisponible */ }
  return { enabled: true, volume: 0.7, collapsed: false };
}
function writePrefs(p: Prefs) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

interface Props {
  chapterId: string;
  cues: SoundtrackCue[] | null | undefined;
  /** Nombre de paragraphes affiches et du texte d'origine (traduction possible). */
  shownCount: number;
  originalCount: number;
  /** Lecture a voix haute en cours : la musique baisse. */
  ducked: boolean;
  colors: { bg: string; fg: string; accent: string; line: string };
  /** Chapitre de l'utilisateur lui-meme : pas de bouton « Signaler ». */
  isOwn?: boolean;
}

/** Paragraphe du repere le plus avance deja atteint par le lecteur. */
function reachedParagraph(chapterId: string, starts: number[]): number {
  const article = document.getElementById(`chapter-content-${chapterId}`);
  if (!article) return 0;
  const limit = window.innerHeight * TRIGGER_RATIO;
  let reached = 0;
  for (const idx of starts) {
    if (idx === 0) continue;
    const el = article.querySelector(`[data-paragraph-index="${idx}"]`);
    if (el && el.getBoundingClientRect().top < limit) reached = idx;
  }
  return reached;
}

// --- Spotify : API officielle d'integration, chargee une seule fois ---------
interface SpotifyController { loadUri: (uri: string) => void; play: () => void; pause: () => void; seek: (seconds: number) => void; destroy: () => void; addListener: (e: string, cb: (ev: { data?: { position?: number; isPaused?: boolean } }) => void) => void }
interface SpotifyApi { createController: (el: HTMLElement, opts: Record<string, unknown>, cb: (c: SpotifyController) => void) => void }
let spotifyApi: Promise<SpotifyApi> | null = null;
function loadSpotifyApi(): Promise<SpotifyApi> {
  if (spotifyApi) return spotifyApi;
  spotifyApi = new Promise((resolve, reject) => {
    const w = window as unknown as { onSpotifyIframeApiReady?: (api: SpotifyApi) => void };
    w.onSpotifyIframeApiReady = (api) => resolve(api);
    const s = document.createElement('script');
    s.src = 'https://open.spotify.com/embed/iframe-api/v1';
    s.async = true;
    s.onerror = () => { spotifyApi = null; reject(new Error('spotify')); };
    document.head.appendChild(s);
  });
  return spotifyApi;
}

function ytCommand(frame: HTMLIFrameElement | null, func: string, args: unknown[] = []) {
  frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
}

export default function SoundtrackPlayer({ chapterId, cues, shownCount, originalCount, ducked, colors, isOwn = false }: Props) {
  const { t } = useTranslation('soundtrack');
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  const [paragraph, setParagraph] = useState(0);
  const [blocked, setBlocked] = useState(false);
  // Etat du fichier audio de l'auteur (affiche dans le lecteur).
  const [audioStatus, setAudioStatus] = useState<'idle' | 'loading' | 'playing' | 'paused' | 'error'>('idle');
  const ambientRef = useRef<AmbientPlayer | null>(null);
  const ytRef = useRef<HTMLIFrameElement | null>(null);
  const spotifyHost = useRef<HTMLDivElement | null>(null);
  const spotifyCtl = useRef<SpotifyController | null>(null);
  const audioEl = useRef<HTMLAudioElement | null>(null);

  const mapped = (cues || []).map((c) => ({
    ...c,
    from: mapParagraph(c.from, originalCount, shownCount),
    ...(c.to !== undefined ? { to: mapParagraph(c.to, originalCount, shownCount) } : {}),
  }));
  const starts = cueBoundaries(mapped);
  const startsKey = starts.join(',');
  const active = prefs.enabled ? cueAt(mapped, paragraph) : null;
  const activeKey = cueKey(active);
  const volume = prefs.volume * (ducked ? DUCK_FACTOR : 1);

  // Suivi du passage lu.
  useEffect(() => {
    setParagraph(0);
    if (!starts.length) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const measure = () => { timer = null; setParagraph(reachedParagraph(chapterId, starts)); };
    const onScroll = () => { if (!timer) timer = setTimeout(measure, SCROLL_THROTTLE_MS); };
    measure();
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- startsKey resume starts
  }, [chapterId, startsKey]);

  // Ambiances : lancees/arretees selon le repere actif.
  useEffect(() => {
    if (active?.source !== 'ambient') { ambientRef.current?.stop(); return; }
    const player = ambientRef.current || (ambientRef.current = new AmbientPlayer());
    player.setVolume(volume);
    void player.play(active.ref as AmbientId).then((ok) => setBlocked(!ok));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relance seulement au changement de repere
  }, [activeKey]);

  const clipRef = useRef<{ start: number; end?: number }>({ start: 0 });
  clipRef.current = { start: active?.start || 0, end: active?.end };
  // Fichier audio de l'auteur : lecture en boucle sur le passage choisi.
  useEffect(() => {
    if (active?.source !== 'audio') { audioEl.current?.pause(); return; }
    let el = audioEl.current;
    if (!el) {
      el = new Audio();
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      // Element dans la page (cache) : certaines WebView Android lisent mieux un media attache au document.
      el.style.display = 'none';
      document.body.appendChild(el);
      el.addEventListener('waiting', () => setAudioStatus('loading'));
      el.addEventListener('loadstart', () => setAudioStatus('loading'));
      el.addEventListener('playing', () => { setAudioStatus('playing'); setBlocked(false); });
      el.addEventListener('pause', () => setAudioStatus('paused'));
      el.addEventListener('error', () => setAudioStatus('error'));
      const restart = () => { if (!el) return; el.currentTime = clipRef.current.start; void el.play().catch(() => {}); };
      el.addEventListener('ended', restart);
      el.addEventListener('timeupdate', () => {
        const { end } = clipRef.current;
        if (el && end !== undefined && el.currentTime >= end) restart();
      });
      audioEl.current = el;
    }
    const start = active.start || 0;
    el.volume = volume;
    if (el.src !== active.ref) {
      el.src = active.ref;
      el.addEventListener('loadedmetadata', () => { if (el) el.currentTime = start; }, { once: true });
    } else {
      el.currentTime = start;
    }
    el.play().then(() => setBlocked(false)).catch((e) => { if ((e as Error)?.name === 'NotAllowedError') setBlocked(true); else setAudioStatus('paused'); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relance seulement au changement de repere
  }, [activeKey]);

  useEffect(() => {
    if (audioEl.current) audioEl.current.volume = volume;
    ambientRef.current?.setVolume(volume);
    ytCommand(ytRef.current, 'setVolume', [Math.round(volume * 100)]);
  }, [volume]);

  // YouTube : boucle sur le passage choisi (debut/fin) quand la video se termine.
  useEffect(() => {
    if (active?.source !== 'youtube') return;
    const onMessage = (e: MessageEvent) => {
      if (e.source !== ytRef.current?.contentWindow || typeof e.data !== 'string') return;
      let msg: { event?: string; info?: { playerState?: number; currentTime?: number } | number };
      try { msg = JSON.parse(e.data); } catch { return; }
      const state = msg.event === 'onStateChange' ? msg.info : (typeof msg.info === 'object' ? msg.info?.playerState : undefined);
      const time = typeof msg.info === 'object' ? msg.info?.currentTime : undefined;
      const { start, end } = clipRef.current;
      const ended = state === 0 || (end !== undefined && typeof time === 'number' && time >= end);
      if (ended) {
        ytCommand(ytRef.current, 'seekTo', [start, true]);
        ytCommand(ytRef.current, 'playVideo');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [activeKey, active?.source]);

  // Spotify : un controleur, recharge a chaque nouveau titre.
  useEffect(() => {
    if (active?.source !== 'spotify') { spotifyCtl.current?.pause(); return; }
    const uri = `spotify:${active.ref}`;
    let cancelled = false;
    const startAt = active.start || 0;
    if (spotifyCtl.current) {
      spotifyCtl.current.loadUri(uri);
      spotifyCtl.current.play();
      if (startAt) setTimeout(() => spotifyCtl.current?.seek(startAt), 800);
      return;
    }
    loadSpotifyApi().then((api) => {
      if (cancelled || !spotifyHost.current) return;
      const mount = document.createElement('div');
      spotifyHost.current.appendChild(mount);
      api.createController(mount, { uri, width: '100%', height: 80 }, (ctl) => {
        spotifyCtl.current = ctl;
        ctl.addListener('ready', () => {
          ctl.play();
          if (clipRef.current.start) setTimeout(() => ctl.seek(clipRef.current.start), 800);
        });
        // Passage choisi : retour au debut une fois la fin atteinte.
        ctl.addListener('playback_update', (ev) => {
          const pos = (ev.data?.position || 0) / 1000;
          const { start, end } = clipRef.current;
          if (end !== undefined && pos >= end) ctl.seek(start);
        });
      });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [activeKey, active?.source, active?.ref]);

  // Nettoyage a la sortie du chapitre.
  useEffect(() => () => {
    ambientRef.current?.dispose();
    ambientRef.current = null;
    spotifyCtl.current?.destroy();
    spotifyCtl.current = null;
    if (audioEl.current) { audioEl.current.pause(); audioEl.current.removeAttribute('src'); audioEl.current.load(); audioEl.current.remove(); }
    audioEl.current = null;
  }, [chapterId]);

  const update = useCallback((next: Partial<Prefs>) => {
    setPrefs((p) => { const v = { ...p, ...next }; writePrefs(v); return v; });
  }, []);

  const unlock = () => {
    if (active?.source === 'ambient') void ambientRef.current?.play(active.ref as AmbientId).then((ok) => setBlocked(!ok));
    ytCommand(ytRef.current, 'playVideo');
    spotifyCtl.current?.play();
    if (active?.source === 'audio') void audioEl.current?.play().catch(() => {});
    setBlocked(false);
  };

  if (!cues?.length) return null;

  const title = active?.title
    || (active?.source === 'ambient' ? t(`ambient.${active.ref}`) : '')
    || t('player.label');
  const ytSrc = active?.source === 'youtube'
    ? `https://www.youtube-nocookie.com/embed/${active.ref}?autoplay=1&enablejsapi=1&playsinline=1&rel=0&modestbranding=1&start=${active.start || 0}${active.end ? `&end=${active.end}` : ''}`
    : null;

  const card = (
    <div
      className="fixed z-[60] start-3 w-[220px] max-w-[calc(100vw-110px)] rounded-2xl shadow-[0_8px_28px_rgba(0,0,0,0.28)] overflow-hidden font-sans"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 92px)', background: colors.bg, color: colors.fg, border: `1px solid ${colors.line}` }}
      role="region"
      aria-label={t('player.label')}
      data-testid="soundtrack-player"
    >
      {ytSrc && (
        <iframe
          ref={ytRef}
          key={active?.ref}
          src={ytSrc}
          title={title}
          className="block w-full aspect-video"
          allow="autoplay; encrypted-media"
          onLoad={() => {
            ytRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening' }), '*');
            ytCommand(ytRef.current, 'setVolume', [Math.round(volume * 100)]);
            ytCommand(ytRef.current, 'playVideo');
          }}
        />
      )}
      <div ref={spotifyHost} className={active?.source === 'spotify' ? 'block' : 'hidden'} />
      <div className="flex items-center gap-2 px-3 py-2">
        <Music2 className="w-4 h-4 shrink-0" style={{ color: colors.accent }} aria-hidden />
        <span className="flex-1 min-w-0 truncate text-[12px] font-bold" title={title}>
          {active ? title : t('player.label')}
        </span>
        {active?.source === 'audio' && prefs.enabled && (
          <button
            type="button"
            onClick={() => {
              const el = audioEl.current; if (!el) return;
              if (el.paused) { void el.play().then(() => setBlocked(false)).catch(() => setAudioStatus('error')); } else el.pause();
            }}
            aria-label={audioStatus === 'playing' ? t('player.pause') : t('player.play')}
            title={audioStatus === 'playing' ? t('player.pause') : t('player.play')}
            data-testid="soundtrack-playpause"
            className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-white"
            style={{ background: colors.accent }}
          >
            {audioStatus === 'playing' ? <Pause className="w-4 h-4" aria-hidden /> : <Play className="w-4 h-4" aria-hidden />}
          </button>
        )}
        <button
          type="button"
          onClick={() => update({ enabled: !prefs.enabled })}
          aria-label={prefs.enabled ? t('player.off') : t('player.on')}
          title={prefs.enabled ? t('player.off') : t('player.on')}
          className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center"
          style={{ border: `1px solid ${colors.line}` }}
        >
          {prefs.enabled ? <Volume2 className="w-4 h-4" aria-hidden /> : <VolumeX className="w-4 h-4" aria-hidden />}
        </button>
        <button
          type="button"
          onClick={() => update({ collapsed: true })}
          aria-label={t('player.hide')}
          title={t('player.hide')}
          data-testid="soundtrack-hide"
          className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center"
          style={{ border: `1px solid ${colors.line}` }}
        >
          <ChevronDown className="w-4 h-4" aria-hidden />
        </button>
      </div>
      {prefs.enabled && (
        <div className="px-3 pb-2">
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={prefs.volume}
            onChange={(e) => update({ volume: Number(e.target.value) })}
            aria-label={t('player.volume')}
            className="w-full"
            style={{ accentColor: colors.accent }}
          />
          {active?.source === 'spotify' && <p className="text-[10px] opacity-70">{t('player.spotifyHint')}</p>}
          {active?.source === 'audio' && audioStatus === 'loading' && <p className="text-[11px] opacity-80" role="status">{t('player.loading')}</p>}
          {active?.source === 'audio' && audioStatus === 'error' && <p className="text-[11px] font-bold text-[#B42318]" role="alert">{t('player.error')}</p>}
          {active?.source === 'audio' && !isOwn && (
            <button type="button" onClick={() => openReport('CHAPTER', chapterId)} className="mt-1 min-h-[32px] inline-flex items-center gap-1 text-[11px] font-bold opacity-75">
              <Flag className="w-3 h-3" aria-hidden /> {t('player.report')}
            </button>
          )}
        </div>
      )}
      {blocked && prefs.enabled && (
        <button
          type="button"
          onClick={unlock}
          className="w-full min-h-[44px] text-[13px] font-bold text-white"
          style={{ background: colors.accent }}
        >
          {t('player.enable')}
        </button>
      )}
    </div>
  );

  // Cache (mais garde monte, pour le lecteur Spotify) tant qu'aucun passage
  // musical n'est atteint ; reste visible si les OST sont coupees (pour les remettre).
  const hidden = !active && prefs.enabled;
  // Barre cachee par le lecteur : la musique continue (lecteur garde monte,
  // juste invisible), une petite pastille ♪ permet de la reafficher.
  const collapsed = prefs.collapsed && !blocked;
  return createPortal(
    <div hidden={hidden}>
      <div aria-hidden={collapsed || undefined} style={collapsed ? { position: 'fixed', opacity: 0, pointerEvents: 'none', transform: 'translateX(-120vw)' } : undefined}>
        {card}
      </div>
      {collapsed && (
        <button
          type="button"
          onClick={() => update({ collapsed: false })}
          aria-label={t('player.show')}
          title={t('player.show')}
          data-testid="soundtrack-show"
          className="fixed z-[60] start-3 w-11 h-11 rounded-full flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.25)]"
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 92px)', background: colors.bg, color: colors.accent, border: `1px solid ${colors.line}` }}
        >
          {prefs.enabled ? <Music2 className="w-5 h-5" aria-hidden /> : <VolumeX className="w-5 h-5" aria-hidden />}
        </button>
      )}
    </div>,
    document.body,
  );
}
