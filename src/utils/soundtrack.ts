/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * OST de chapitre : musiques choisies par l'auteur, qui se lancent quand le
 * lecteur arrive a un passage. Partage client / serveur (validation).
 *
 * Une OST = une liste de reperes. Chaque repere commence a un paragraphe
 * (`from`, 0 = debut du chapitre) et dure jusqu'au repere suivant. Sources :
 *   - youtube  : identifiant de video (11 caracteres) ;
 *   - spotify  : morceau, album ou playlist ;
 *   - ambient  : ambiance generee par PLUME (libre de droits, hors ligne) ;
 *   - silence  : coupe la musique a partir de ce paragraphe.
 */

export type CueSource = 'youtube' | 'spotify' | 'ambient' | 'audio' | 'silence';

export interface SoundtrackCue {
  from: number;
  source: CueSource;
  /** youtube : id video ; spotify : "track:ID" ; ambient : id d'ambiance ; silence : "". */
  ref: string;
  title?: string;
  /** Passage du morceau (secondes) : YouTube et Spotify seulement. */
  start?: number;
  end?: number;
  /** Fichier audio envoye par l'auteur : il certifie en detenir les droits. */
  certified?: true;
  /** Dernier paragraphe (inclus) ou la musique joue ; absent = jusqu'au repere suivant. */
  to?: number;
}

export const AMBIENT_IDS = ['rain', 'storm', 'wind', 'ocean', 'fire', 'night', 'tension', 'dream'] as const;
export type AmbientId = (typeof AMBIENT_IDS)[number];

export const MAX_CUES = 12;
export const CUE_TITLE_MAX = 80;
const MAX_PARAGRAPH = 5000;
export const MAX_CLIP_SECONDS = 10 * 60 * 60;

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
const SPOTIFY_TYPES = new Set(['track', 'album', 'playlist']);

/** Extrait l'id d'une video YouTube depuis un lien (watch, youtu.be, shorts, embed) ou un id brut. */
export function parseYouTube(input: string): string | null {
  const raw = input.trim();
  if (YT_ID.test(raw)) return raw;
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1] || null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else {
      const m = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
      id = m ? m[1] : null;
    }
  }
  return id && YT_ID.test(id) ? id : null;
}

/** Extrait "type:id" depuis un lien Spotify (open.spotify.com/…/track/ID) ou un URI spotify:track:ID. */
export function parseSpotify(input: string): string | null {
  const raw = input.trim();
  const uri = raw.match(/^spotify:(track|album|playlist):([A-Za-z0-9]{22})$/);
  if (uri) return `${uri[1]}:${uri[2]}`;
  let url: URL;
  try { url = new URL(raw); } catch { return isSpotifyRef(raw) ? raw : null; }
  if (url.hostname !== 'open.spotify.com') return null;
  const parts = url.pathname.split('/').filter(Boolean).filter((p) => !p.startsWith('intl-'));
  const [type, id] = parts[0] === 'embed' ? parts.slice(1) : parts;
  return type && id && SPOTIFY_TYPES.has(type) && SPOTIFY_ID.test(id) ? `${type}:${id}` : null;
}

function isSpotifyRef(ref: string): boolean {
  const [type, id, extra] = ref.split(':');
  return extra === undefined && SPOTIFY_TYPES.has(type) && SPOTIFY_ID.test(id || '');
}

/** Fichier audio de l'auteur : uniquement une URL Cloudinary (ressource « video », qui couvre l'audio). */
const AUDIO_URL = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/video\/upload\/[A-Za-z0-9_\-./,:]+$/;
export const AUDIO_URL_MAX = 500;
export function isAudioRef(ref: string): boolean {
  return ref.length <= AUDIO_URL_MAX && AUDIO_URL.test(ref) && !ref.includes('..');
}

function validRef(source: CueSource, ref: string): boolean {
  if (source === 'youtube') return YT_ID.test(ref);
  if (source === 'spotify') return isSpotifyRef(ref);
  if (source === 'ambient') return (AMBIENT_IDS as readonly string[]).includes(ref);
  if (source === 'audio') return isAudioRef(ref);
  return ref === '';
}

/**
 * Nettoie une OST recue (client ou base) : reperes valides seulement, tries,
 * un seul par paragraphe, au plus MAX_CUES. Renvoie null si vide.
 */
export function normalizeSoundtrack(input: unknown): SoundtrackCue[] | null {
  if (!Array.isArray(input)) return null;
  const byFrom = new Map<number, SoundtrackCue>();
  for (const item of input.slice(0, MAX_CUES * 2)) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const source = c.source as CueSource;
    const ref = typeof c.ref === 'string' ? c.ref.trim() : '';
    const from = Number(c.from);
    if (!['youtube', 'spotify', 'ambient', 'audio', 'silence'].includes(source)) continue;
    // Fichier audio : la certification des droits est obligatoire.
    if (source === 'audio' && c.certified !== true) continue;
    if (!Number.isInteger(from) || from < 0 || from > MAX_PARAGRAPH) continue;
    if (!validRef(source, ref)) continue;
    const title = typeof c.title === 'string' ? c.title.trim().slice(0, CUE_TITLE_MAX) : '';
    const to = Number(c.to);
    const end = source !== 'silence' && c.to !== undefined && c.to !== null && Number.isInteger(to) && to >= from && to <= MAX_PARAGRAPH ? { to } : {};
    byFrom.set(from, { from, source, ref, ...(title ? { title } : {}), ...clipOf(source, c.start, c.end), ...(source === 'audio' ? { certified: true as const } : {}), ...end });
  }
  const cues = [...byFrom.values()].sort((a, b) => a.from - b.from).slice(0, MAX_CUES);
  // Un silence en premier repere ne sert a rien.
  while (cues.length && cues[0].source === 'silence' && cues[0].from === 0) cues.shift();
  return cues.length ? cues : null;
}

const toSeconds = (v: unknown): number | null => {
  const n = Number(v);
  return v !== undefined && v !== null && v !== '' && Number.isFinite(n) && n >= 0 && n <= MAX_CLIP_SECONDS ? Math.floor(n) : null;
};

/** Debut/fin valides d'un passage de morceau (fin apres le debut), sinon rien. */
function clipOf(source: CueSource, start: unknown, end: unknown): { start?: number; end?: number } {
  if (source !== 'youtube' && source !== 'spotify' && source !== 'audio') return {};
  const s = toSeconds(start);
  const e = toSeconds(end);
  const out: { start?: number; end?: number } = {};
  if (s && s > 0) out.start = s;
  if (e !== null && e > (out.start || 0)) out.end = e;
  return out;
}

/** « 1:12 », « 01:12 », « 1:02:03 » ou « 72 » -> secondes ; null si illisible ; '' -> undefined. */
export function parseClock(input: string): number | null | undefined {
  const raw = input.trim();
  if (!raw) return undefined;
  if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(raw)) return null;
  const parts = raw.split(':').map(Number);
  if (parts.slice(1).some((p) => p > 59)) return null;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

export function formatClock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const sec = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Repere actif pour un paragraphe donne (le dernier dont `from` <= paragraphe). */
export function cueAt(cues: SoundtrackCue[] | null | undefined, paragraph: number): SoundtrackCue | null {
  if (!cues?.length) return null;
  let active: SoundtrackCue | null = null;
  for (const c of cues) {
    if (c.from <= paragraph) active = c;
    else break;
  }
  if (!active || active.source === 'silence') return null;
  // Fin de passage choisie par l'auteur : au-dela, silence jusqu'au repere suivant.
  return active.to !== undefined && paragraph > active.to ? null : active;
}

/** Paragraphes ou la musique peut changer (debuts et lendemains de fins). */
export function cueBoundaries(cues: SoundtrackCue[] | null | undefined): number[] {
  const set = new Set<number>();
  for (const c of cues || []) {
    set.add(c.from);
    if (c.to !== undefined) set.add(c.to + 1);
  }
  return [...set].sort((a, b) => a - b);
}

/** Cle stable d'un repere : deux reperes identiques consecutifs ne relancent pas la musique. */
export function cueKey(cue: SoundtrackCue | null): string {
  return cue ? `${cue.source}:${cue.ref}:${cue.start || 0}:${cue.end || ''}` : '';
}

/** Ramene un paragraphe d'une version (traduction) a l'autre quand les nombres different. */
export function mapParagraph(index: number, fromCount: number, toCount: number): number {
  if (fromCount <= 0 || toCount <= 0 || fromCount === toCount) return index;
  return Math.min(toCount - 1, Math.floor((index * toCount) / fromCount));
}
