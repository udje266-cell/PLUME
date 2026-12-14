// ═══════════════════════════════════════════════════════════════════════════
// TENDANCES REELLES — ce qui se passe EN CE MOMENT, pas les totaux a vie.
//
// Pour chaque recit, on regarde l'activite des 14 derniers jours :
//   - lecteurs distincts (lecture d'un chapitre, debut de lecture)
//   - j'aime de recit et de chapitre, favoris, commentaires
// Chaque action perd la moitie de son poids toutes les 48 h (hier compte plus
// qu'il y a 6 jours). Un meme lecteur ne peut pas peser plus que MAX_PER_USER
// points sur un recit, et l'auteur ne compte pas pour son propre recit.
// Un recit doit reunir au moins MIN_READERS lecteurs distincts sur 7 jours pour
// entrer en tendance. Bonus si le recit accelere par rapport a la semaine
// precedente, et petit coup de pouce quand un nouveau chapitre vient de sortir.
// Fonctions pures : testees sans base de donnees.
// ═══════════════════════════════════════════════════════════════════════════

export type TrendKind = 'read' | 'chapterLike' | 'storyLike' | 'favorite' | 'comment';

export interface TrendEvent {
  storyId: string;
  userId: string;
  kind: TrendKind;
  at: Date;
  /** Confiance anti-fraude du compte (0..1). 1 par defaut. */
  trust?: number;
}

export interface TrendStoryInfo {
  id: string;
  authorId: string;
  /** Dates de publication des chapitres (null = jamais publie). */
  chapterPublishedAt: (Date | null)[];
}

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export const TREND_WINDOW_DAYS = 7;
export const TREND_HALF_LIFE_HOURS = 48;
export const TREND_MIN_READERS = 3;
export const TREND_MAX_PER_USER = 5;

const WEIGHTS: Record<TrendKind, number> = {
  read: 1,
  chapterLike: 0.5,
  storyLike: 1.5,
  favorite: 3,
  comment: 1,
};

/** Poids d'une action selon son age : 1 maintenant, 0,5 apres 48 h, etc. */
export function decay(ageMs: number, halfLifeHours = TREND_HALF_LIFE_HOURS): number {
  return Math.pow(0.5, Math.max(0, ageMs) / (halfLifeHours * HOUR_MS));
}

/**
 * Score de tendance de chaque recit (0 = pas en tendance).
 * `events` peut couvrir plus de 14 jours : le surplus est ignore.
 */
export function computeTrendScores(
  stories: TrendStoryInfo[],
  events: TrendEvent[],
  now: number = Date.now(),
): Map<string, number> {
  const weekStart = now - TREND_WINDOW_DAYS * DAY_MS;
  const prevStart = now - 2 * TREND_WINDOW_DAYS * DAY_MS;
  const authorOf = new Map(stories.map((s) => [s.id, s.authorId]));

  // storyId -> userId -> points ponderes (cette semaine)
  const recent = new Map<string, Map<string, number>>();
  // storyId -> lecteurs distincts de la semaine precedente
  const previous = new Map<string, Set<string>>();

  for (const e of events) {
    const author = authorOf.get(e.storyId);
    if (author === undefined || e.userId === author) continue;
    const t = e.at.getTime();
    if (t > now || t < prevStart) continue;
    if (t < weekStart) {
      if (!previous.has(e.storyId)) previous.set(e.storyId, new Set());
      previous.get(e.storyId)!.add(e.userId);
      continue;
    }
    const trust = Math.min(1, Math.max(0, e.trust ?? 1));
    const pts = WEIGHTS[e.kind] * decay(now - t) * trust;
    if (!recent.has(e.storyId)) recent.set(e.storyId, new Map());
    const perUser = recent.get(e.storyId)!;
    perUser.set(e.userId, (perUser.get(e.userId) || 0) + pts);
  }

  const scores = new Map<string, number>();
  for (const s of stories) {
    const perUser = recent.get(s.id);
    const readers = perUser?.size || 0;
    if (!perUser || readers < TREND_MIN_READERS) {
      scores.set(s.id, 0);
      continue;
    }
    let base = 0;
    perUser.forEach((pts) => { base += Math.min(TREND_MAX_PER_USER, pts); });

    // Croissance : lecteurs de cette semaine vs semaine precedente.
    const prev = previous.get(s.id)?.size || 0;
    const growth = Math.min(1, Math.max(0, Math.log2((readers + 1) / (prev + 1))));

    // Nouveau chapitre : coup de pouce qui s'efface en quelques jours.
    const latest = Math.max(0, ...s.chapterPublishedAt
      .filter((d): d is Date => d instanceof Date && d.getTime() <= now)
      .map((d) => d.getTime()));
    const freshChapter = latest > weekStart ? decay(now - latest) : 0;

    scores.set(s.id, base * (1 + 0.5 * growth) * (1 + 0.2 * freshChapter));
  }
  return scores;
}
