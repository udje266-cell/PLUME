/**
 * Lecture d'un audio premium pre-genere : UN seul <audio> par chapitre,
 * paragraphe courant deduit de currentTime + paragraphOffsets.
 */
import { authHeaders } from '../../utils/auth';
import { paragraphAtTime, timeForParagraph, type PremiumAudioInfo, type PremiumVoiceChoice } from '../../utils/premiumVoice';

const infoCache = new Map<string, Promise<PremiumAudioInfo | null>>();

/** Info premium d'un chapitre (memorisee ; un echec reseau n'est pas memorise). */
export function fetchPremiumAudio(chapterId: string, voice: PremiumVoiceChoice): Promise<PremiumAudioInfo | null> {
  const key = `${chapterId}:${voice}`;
  const hit = infoCache.get(key);
  if (hit) return hit;
  const p = fetch(`/api/chapters/${encodeURIComponent(chapterId)}/premium-audio?voice=${encodeURIComponent(voice)}`, { headers: authHeaders() })
    .then(async (r) => (r.ok ? ((await r.json()) as PremiumAudioInfo) : null))
    .catch(() => null);
  infoCache.set(key, p);
  p.then((v) => { if (!v) infoCache.delete(key); });
  return p;
}

let current: HTMLAudioElement | null = null;

export function stopPremium(): void {
  if (!current) return;
  const a = current;
  current = null;
  a.onended = null; a.onerror = null; a.ontimeupdate = null;
  a.pause();
  a.removeAttribute('src');
  a.load();
}

export function setPremiumRate(rate: number): void {
  if (current) current.playbackRate = rate;
}

interface PlayOptions {
  url: string;
  offsets: number[];
  startIdx: number;
  rate: number;
  onParagraph: (idx: number) => void;
  onEnd: () => void;
  onError: () => void;
}

export function playPremium(o: PlayOptions): void {
  stopPremium();
  const a = new Audio();
  current = a;
  a.preload = 'auto';
  a.src = o.url;
  let lastIdx = -1;
  const emit = () => {
    const idx = paragraphAtTime(o.offsets, a.currentTime);
    if (idx !== lastIdx) { lastIdx = idx; o.onParagraph(idx); }
  };
  a.ontimeupdate = emit;
  a.onended = () => { if (current === a) { current = null; o.onEnd(); } };
  a.onerror = () => { if (current === a) { stopPremium(); o.onError(); } };
  const start = () => {
    a.currentTime = timeForParagraph(o.offsets, o.startIdx);
    a.playbackRate = o.rate;
    emit();
    a.play().catch(() => { if (current === a) { stopPremium(); o.onError(); } });
  };
  if (a.readyState >= 1) start(); else a.addEventListener('loadedmetadata', start, { once: true });
}

const requested = new Set<string>();

/** Signale au serveur qu'un lecteur attend ce narrateur pour ce chapitre (une fois par session). */
export function requestPremiumAudio(chapterId: string, voice: string): void {
  const key = `${chapterId}:${voice}`;
  if (requested.has(key)) return;
  requested.add(key);
  fetch(`/api/chapters/${encodeURIComponent(chapterId)}/premium-audio/request`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ voice }),
  }).then((r) => { if (!r.ok) requested.delete(key); }).catch(() => requested.delete(key));
}
