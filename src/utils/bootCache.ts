/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cache de DÉMARRAGE (stale-while-revalidate) : les dernières listes reçues du
 * serveur (récits au format résumé, membres, commentaires) sont gardées en
 * local pour afficher l'accueil IMMÉDIATEMENT à l'ouverture, puis remplacées
 * silencieusement quand le serveur répond. Jamais de texte de chapitre (trop
 * lourd, déjà géré par les livres téléchargés).
 */
import type { Comment, Story, User } from '../types';

export const BOOT_CACHE_VERSION = 1;
const PREFIX = 'plume_boot_';
/** Au-delà, le cache est considéré trop vieux pour être affiché. */
export const BOOT_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_COMMENTS = 300;

export type BootResource = 'stories' | 'users' | 'comments';

interface Envelope<T> { v: number; at: number; data: T }

interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function store(): KeyValueStore | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

/** Récit allégé pour le cache : chapitres sans texte, marqué « contenu non chargé ». */
export function toCachedStory(story: Story): Story {
  return {
    ...story,
    contentLoaded: false,
    chapters: (story.chapters || []).map((c) => ({ ...c, content: '' })),
  };
}

export function writeBootCache<T>(resource: BootResource, data: T, now: number = Date.now(), kv: KeyValueStore | null = store()): void {
  if (!kv) return;
  const payload: Envelope<T> = { v: BOOT_CACHE_VERSION, at: now, data };
  try {
    kv.setItem(PREFIX + resource, JSON.stringify(payload));
  } catch {
    // Quota dépassé : on retire l'ancienne copie plutôt que de garder un cache périmé.
    try { kv.removeItem(PREFIX + resource); } catch { /* stockage indisponible */ }
  }
}

export function readBootCache<T>(resource: BootResource, now: number = Date.now(), kv: KeyValueStore | null = store()): T | null {
  if (!kv) return null;
  try {
    const raw = kv.getItem(PREFIX + resource);
    if (!raw) return null;
    const env = JSON.parse(raw) as Partial<Envelope<T>>;
    if (env.v !== BOOT_CACHE_VERSION || typeof env.at !== 'number' || env.data == null) return null;
    if (now - env.at > BOOT_CACHE_MAX_AGE_MS) return null;
    return env.data as T;
  } catch {
    return null;
  }
}

export function clearBootCache(kv: KeyValueStore | null = store()): void {
  if (!kv) return;
  for (const r of ['stories', 'users', 'comments'] as BootResource[]) {
    try { kv.removeItem(PREFIX + r); } catch { /* ignore */ }
  }
}

export const saveStoriesCache = (stories: Story[]): void => writeBootCache('stories', stories.map(toCachedStory));
export const saveUsersCache = (users: User[]): void => writeBootCache('users', users);
export const saveCommentsCache = (comments: Comment[]): void => writeBootCache('comments', comments.slice(0, MAX_COMMENTS));

/** Délai avant la n-ième relance (1 s, 2 s, 4 s… plafonné à 30 s). */
export function retryDelayMs(attempt: number): number {
  return Math.min(30_000, 1000 * 2 ** Math.max(0, attempt));
}
