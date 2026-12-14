/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Algorithme de diffusion / recommandation des récits PLUME.
 *
 * But : classer, pour un lecteur donné, les récits à pousser sur sa page
 * (sections « Pour toi », « Tendances », « Découvertes »…), en équilibrant
 * pertinence personnelle et découverte (nouveaux livres / nouveaux auteurs),
 * afin que chaque livre ait une vraie chance d'être diffusé.
 *
 * Le score d'un couple (lecteur, livre) combine 6 briques, chacune normalisée
 * sur l'ensemble des candidats puis pondérée :
 *   - affinité    : genres/tags/ambiance ∩ goûts (favoris + historique de lecture)
 *   - social      : auteur suivi + appréciation dans le réseau du lecteur
 *   - qualité     : note lissée (bayésienne, via les lectures) + ratio de likes
 *   - popularité  : (reads + likes + favoris) AVEC déclin temporel
 *   - fraîcheur   : récence de publication
 *   - coup de pouce: boost dégressif des nouveautés sous-exposées (cold-start)
 *
 * Pure / sans effet de bord → entièrement testable. Aucune dépendance réseau.
 */

import { Story, User } from '../types';
import { calculateAge, isUserAgeAllowed } from './age';

export interface RecommendationWeights {
  affinity: number;
  social: number;
  quality: number;
  popularity: number;
  freshness: number;
  coldStart: number;
  collaborative: number;
}

/** Profil « équilibré » : pertinent, mais avec une vraie place pour la découverte. */
export const DEFAULT_WEIGHTS: RecommendationWeights = {
  affinity: 3,
  social: 2.5,
  quality: 2,
  popularity: 2,
  freshness: 1.5,
  coldStart: 2,
  collaborative: 2.5,
};

/**
 * Construit un jeu de pondérations selon un curseur découverte↔pertinence.
 * @param discovery 0 = pertinence maximale (affinité/collaboratif/qualité),
 *                  0.5 ≈ équilibre, 1 = découverte maximale (cold-start/fraîcheur).
 */
export function weightsForDiscovery(discovery: number): RecommendationWeights {
  const d = Math.max(0, Math.min(1, discovery));
  const relevance: RecommendationWeights = {
    affinity: 4, social: 3.5, quality: 2.5, popularity: 1.5, freshness: 1, coldStart: 0.5, collaborative: 3.5,
  };
  const explore: RecommendationWeights = {
    affinity: 1.5, social: 1.5, quality: 1.5, popularity: 2, freshness: 2.5, coldStart: 4, collaborative: 1.5,
  };
  const lerp = (a: number, b: number) => a + (b - a) * d;
  return {
    affinity: lerp(relevance.affinity, explore.affinity),
    social: lerp(relevance.social, explore.social),
    quality: lerp(relevance.quality, explore.quality),
    popularity: lerp(relevance.popularity, explore.popularity),
    freshness: lerp(relevance.freshness, explore.freshness),
    coldStart: lerp(relevance.coldStart, explore.coldStart),
    collaborative: lerp(relevance.collaborative, explore.collaborative),
  };
}

/** Part d'exploration recommandée selon le curseur : 5% (pertinence) → 30% (découverte). */
export function explorationRatioForDiscovery(discovery: number): number {
  const d = Math.max(0, Math.min(1, discovery));
  return 0.05 + 0.25 * d;
}

export interface RecommendationOptions {
  weights?: RecommendationWeights;
  /** Horodatage de référence (ms). Injectable pour les tests. Défaut: Date.now(). */
  now?: number;
  /** Part d'emplacements réservés à l'exploration (0..1). Défaut: 0.15. */
  explorationRatio?: number;
  /** Déclin temporel de la popularité (style HN). Défaut: 1.5. */
  gravity?: number;
  /** Lissage de la note (nb de lectures « fictives » à la moyenne globale). Défaut: 30. */
  ratingSmoothing?: number;
  /** Échelle du cold-start : nb de lectures où le boost retombe à ~37%. Défaut: 50. */
  coldStartScale?: number;
  /** Récits à exclure totalement (ex. déjà lus en entier). */
  excludeStoryIds?: string[];
  /** Générateur aléatoire injectable (tests déterministes). Défaut: Math.random. */
  random?: () => number;
  /** Limite du nombre de résultats renvoyés. Défaut: tous les éligibles. */
  limit?: number;
  /**
   * « Sélection pour toi » recentrée : ne garde que les récits qui touchent les
   * goûts du lecteur (genre ou tag déjà aimé, auteur suivi, aimé par son réseau
   * ou par des lecteurs proches) et coupe l'exploration au hasard. Sans aucun
   * signal de goût (compte neuf), le classement habituel s'applique.
   */
  tasteOnly?: boolean;
}

/** Raison d'une recommandation (code neutre, traduit à l'affichage). */
export type RecommendationReason =
  | 'followedAuthor' | 'network' | 'similarReaders' | 'favoriteGenres'
  | 'trending' | 'hiddenGem' | 'exploration';

export interface ScoredStory {
  story: Story;
  score: number;
  reasons: RecommendationReason[];
  isExploration: boolean;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/**
 * Un récit est-il éligible à être diffusé au lecteur ?
 * Exclut : brouillons, contenus signalés, ses propres récits, auteurs bloqués,
 * et les contenus dont la classification d'âge dépasse l'âge du lecteur.
 */
export function isEligible(user: User, story: Story, now: number = Date.now()): boolean {
  if (story.status !== 'Publié') return false;
  if (story.isFlagged) return false;
  if (story.authorId === user.id) return false;
  if (user.blockedUsers && user.blockedUsers.includes(story.authorId)) return false;
  const age = calculateAge(user.birthDate);
  if (!isUserAgeAllowed(age, story.ageRating)) return false;
  // Un récit publié dans le futur (date incohérente) n'est pas diffusé.
  if (new Date(story.publishDate).getTime() > now + DAY_MS) return false;
  return true;
}

/**
 * Note « lissée » facon bayésienne : une note isolée sur un récit peu lu pèse
 * moins qu'une note confirmée par de nombreuses lectures. On utilise `reads`
 * comme proxy de confiance (faute de compteur de votes).
 * Renvoie une valeur normalisée 0..1.
 */
export function bayesianRating(story: Story, globalMean: number, smoothing: number): number {
  const reads = Math.max(0, story.reads || 0);
  const r = Math.max(0, Math.min(5, story.rating || 0));
  const adjusted = (reads * r + smoothing * globalMean) / (reads + smoothing || 1);
  return adjusted / 5;
}

/**
 * Qualité d'un récit (0..1). Combine la note bayésienne (proxy) et, quand elle
 * est disponible, la RÉTENTION RÉELLE issue de la télémétrie de lecture
 * (complétion + temps de lecture) — le signal le plus honnête. Sans télémétrie
 * fiable (`retentionScore` absent), on retombe exactement sur la note bayésienne
 * → comportement historique préservé.
 */
export function qualityScore(story: Story, globalMean: number, smoothing: number): number {
  const bayes = bayesianRating(story, globalMean, smoothing);
  const retention = story.retentionScore;
  if (typeof retention === 'number' && Number.isFinite(retention)) {
    // La rétention domine (60 %) : c'est le cœur de la philosophie « qualité de
    // lecture > popularité ». La note bayésienne complète (40 %).
    return 0.6 * Math.max(0, Math.min(1, retention)) + 0.4 * bayes;
  }
  return bayes;
}

/**
 * Popularité « chaude » avec déclin temporel (style Hacker News / Reddit) :
 * un récit récent et engageant remonte, un vieux hit finit par redescendre,
 * ce qui fait tourner le contenu diffusé. Valeur brute (non bornée).
 */
export function hotScore(story: Story, now: number, gravity: number): number {
  const engagement = (story.reads || 0) + 3 * ((story.likes || 0) + (story.chapterLikes || 0)) + 5 * (story.favoritesCount || 0);
  const ageHours = Math.max(0, (now - new Date(story.publishDate).getTime()) / HOUR_MS);
  return engagement / Math.pow(ageHours + 2, gravity);
}

/**
 * Classement « Tendances » partagé par l'accueil et l'Explorer.
 * D'abord la tendance réelle calculée par le serveur (activité des 7 derniers
 * jours). Pour les récits hors tendance, ou si le serveur ne l'a pas encore
 * calculée, repli sur la popularité adoucie par l'âge (demi-vie de 30 jours),
 * qui ne propulse pas un récit tout neuf avec 3 lectures.
 */
export function fallbackTrendScore(story: Story, now: number): number {
  const ageDays = Math.max(0, (now - new Date(story.publishDate).getTime()) / (24 * HOUR_MS)) || 0;
  // J'aime de recit ET de chapitre : les deux comptent autant.
  const engagement = (story.reads || 0) + 3 * ((story.likes || 0) + (story.chapterLikes || 0)) + 5 * (story.favoritesCount || 0);
  return engagement / (1 + ageDays / 30);
}

export function sortByTrend<T extends Story>(stories: T[], now: number = Date.now()): T[] {
  return stories.slice().sort((a, b) => {
    const ta = a.trendScore || 0;
    const tb = b.trendScore || 0;
    if (ta !== tb) return tb - ta;
    return fallbackTrendScore(b, now) - fallbackTrendScore(a, now);
  });
}

/**
 * Boost dégressif des nouveautés sous-exposées : ~1 pour un récit jamais lu,
 * tend vers 0 à mesure que les lectures s'accumulent. Donne leur chance aux
 * nouveaux livres/auteurs. Valeur 0..1.
 */
export function coldStartBoost(story: Story, scale: number): number {
  return Math.exp(-Math.max(0, story.reads || 0) / Math.max(1, scale));
}

/** Profil de goût dérivé des favoris déclarés + des tags des récits déjà lus. */
interface TasteProfile {
  genres: Set<string>;
  tagWeights: Map<string, number>;
}

function normalizeLabel(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
}

/** Tous les genres d'un récit (multi-genres, repli sur le genre principal). */
function storyGenreList(story: Story): string[] {
  const list = Array.isArray(story.genres) && story.genres.length ? story.genres : [];
  return story.genre && !list.includes(story.genre) ? [story.genre, ...list] : list.length ? list : [story.genre];
}

/**
 * Générateur pseudo-aléatoire déterministe (mulberry32) dérivé d'une graine
 * texte : même graine = même suite, pour un fil « Pour toi » stable entre deux
 * recalculs (au lieu de se remélanger à chaque mise à jour du catalogue).
 */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTasteProfile(user: User, storiesById: Map<string, Story>): TasteProfile {
  const genres = new Set<string>((user.favoriteGenres || []).map(normalizeLabel).filter(Boolean));
  const tagWeights = new Map<string, number>();
  // Les récits déjà lus révèlent les goûts réels : on agrège leurs tags/genres.
  for (const storyId of user.readingHistory || []) {
    const s = storiesById.get(storyId);
    if (!s) continue;
    for (const g of storyGenreList(s)) genres.add(normalizeLabel(g));
    for (const tag of s.tags || []) {
      const key = normalizeLabel(tag);
      if (!key) continue;
      tagWeights.set(key, (tagWeights.get(key) || 0) + 1);
    }
  }
  return { genres, tagWeights };
}

/** Affinité de goût (brute) : match de genre + recoupement de tags + ambiance. */
function affinityRaw(story: Story, taste: TasteProfile): number {
  let score = 0;
  // Multi-genres : on retient le meilleur appariement parmi tous les genres du récit.
  let genreScore = 0;
  for (const raw of storyGenreList(story)) {
    const genre = normalizeLabel(raw);
    if (!genre) continue;
    if (taste.genres.has(genre)) { genreScore = 2; break; }
    if ([...taste.genres].some((g) => g && (genre.includes(g) || g.includes(genre)))) genreScore = 1;
  }
  score += genreScore;
  for (const tag of story.tags || []) {
    const w = taste.tagWeights.get(normalizeLabel(tag));
    if (w) score += Math.min(2, w); // un tag très présent dans l'historique compte plus
  }
  return score;
}

/** Signal social (brut) : auteur suivi + appréciation au sein du réseau suivi. */
function socialRaw(user: User, story: Story): { value: number; followsAuthor: boolean } {
  const following = new Set(user.following || []);
  const followsAuthor = following.has(story.authorId);
  let value = followsAuthor ? 4 : 0;
  // Preuve sociale : combien de gens que TU suis ont aimé/mis en favori ce récit.
  const advocates = new Set<string>([...(story.likedBy || []), ...(story.favoritedBy || [])]);
  let networkHits = 0;
  for (const id of advocates) if (following.has(id)) networkHits++;
  value += Math.min(4, networkHits);
  return { value, followsAuthor };
}

interface RawComponents {
  story: Story;
  affinity: number;
  social: number;
  quality: number;
  popularity: number;
  freshness: number;
  coldStart: number;
  collaborative: number;
  followsAuthor: boolean;
  networkProof: boolean;
}

function normalize(value: number, max: number): number {
  return max > 0 ? value / max : 0;
}

/** Public engagé par un récit : union des lecteurs qui l'ont liké ou mis en favori. */
function audienceOf(story: Story): Set<string> {
  return new Set<string>([...(story.likedBy || []), ...(story.favoritedBy || [])]);
}

/** Similarité de Jaccard entre deux ensembles de lecteurs (0..1). */
function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let inter = 0;
  for (const x of small) if (large.has(x)) inter++;
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Filtrage collaboratif léger (item-item) : « les lecteurs qui ont aimé les
 * mêmes récits que toi ont aussi aimé celui-ci ». Pour un récit candidat, on
 * somme la similarité de Jaccard entre son public et celui de chaque récit que
 * le lecteur a déjà aimé/mis en favori. Valeur brute (normalisée ensuite).
 */
function collaborativeRaw(candidateAudience: Set<string>, likedAudiences: Set<string>[]): number {
  if (candidateAudience.size === 0 || likedAudiences.length === 0) return 0;
  let total = 0;
  for (const liked of likedAudiences) total += jaccard(candidateAudience, liked);
  return total;
}

/**
 * Classe les récits à diffuser pour un lecteur.
 * Renvoie une liste triée (meilleur score d'abord) d'éléments scorés, avec une
 * dose d'exploration interleavée pour garantir la découverte de nouveautés.
 */
export function recommendStories(
  stories: Story[],
  user: User,
  options: RecommendationOptions = {},
): ScoredStory[] {
  const weights = options.weights || DEFAULT_WEIGHTS;
  const now = options.now ?? Date.now();
  const gravity = options.gravity ?? 1.5;
  const smoothing = options.ratingSmoothing ?? 30;
  const coldStartScale = options.coldStartScale ?? 50;
  const explorationRatio = options.explorationRatio ?? 0.15;
  const random = options.random ?? Math.random;
  const excluded = new Set(options.excludeStoryIds || []);

  const eligible = stories.filter((s) => !excluded.has(s.id) && isEligible(user, s, now));
  if (eligible.length === 0) return [];

  const storiesById = new Map(stories.map((s) => [s.id, s]));
  const taste = buildTasteProfile(user, storiesById);

  // Moyenne globale des notes (pondérée présence) pour le lissage bayésien.
  const rated = eligible.filter((s) => (s.reads || 0) > 0 && (s.rating || 0) > 0);
  const globalMean = rated.length > 0
    ? rated.reduce((sum, s) => sum + (s.rating || 0), 0) / rated.length
    : 3.5;

  // Filtrage collaboratif : public des récits que le lecteur a déjà aimés/favoris
  // (calculé une fois). Sert à mesurer la proximité de goût des candidats.
  const likedAudiences = stories
    .filter((s) => (s.likedBy || []).includes(user.id) || (s.favoritedBy || []).includes(user.id))
    .map(audienceOf);

  // 1) Composantes brutes.
  const allRaw: RawComponents[] = eligible.map((story) => {
    const social = socialRaw(user, story);
    const daysSince = Math.max(0, (now - new Date(story.publishDate).getTime()) / DAY_MS);
    return {
      story,
      affinity: affinityRaw(story, taste),
      social: social.value,
      quality: qualityScore(story, globalMean, smoothing),
      popularity: hotScore(story, now, gravity),
      freshness: 1 / (daysSince + 1),
      coldStart: coldStartBoost(story, coldStartScale),
      collaborative: collaborativeRaw(audienceOf(story), likedAudiences),
      followsAuthor: social.followsAuthor,
      networkProof: social.value - (social.followsAuthor ? 4 : 0) > 0,
    };
  });

  const hasTaste = taste.genres.size > 0 || taste.tagWeights.size > 0
    || (user.following || []).length > 0 || likedAudiences.length > 0;
  const focused = !!options.tasteOnly && hasTaste;
  const raw = focused
    ? allRaw.filter((r) => r.affinity > 0 || r.social > 0 || r.collaborative > 0)
    : allRaw;
  if (raw.length === 0) return [];

  // 2) Maxima pour normaliser chaque composante sur 0..1.
  const max = {
    affinity: Math.max(...raw.map((r) => r.affinity), 0),
    social: Math.max(...raw.map((r) => r.social), 0),
    quality: Math.max(...raw.map((r) => r.quality), 0),
    popularity: Math.max(...raw.map((r) => r.popularity), 0),
    freshness: Math.max(...raw.map((r) => r.freshness), 0),
    coldStart: Math.max(...raw.map((r) => r.coldStart), 0),
    collaborative: Math.max(...raw.map((r) => r.collaborative), 0),
  };

  // 3) Score pondéré + explications.
  const scored: ScoredStory[] = raw.map((r) => {
    const nAffinity = normalize(r.affinity, max.affinity);
    const nSocial = normalize(r.social, max.social);
    const nQuality = normalize(r.quality, max.quality);
    const nPopularity = normalize(r.popularity, max.popularity);
    const nFreshness = normalize(r.freshness, max.freshness);
    const nColdStart = normalize(r.coldStart, max.coldStart);
    const nCollaborative = normalize(r.collaborative, max.collaborative);

    const score =
      weights.affinity * nAffinity +
      weights.social * nSocial +
      weights.quality * nQuality +
      weights.popularity * nPopularity +
      weights.freshness * nFreshness +
      weights.coldStart * nColdStart +
      weights.collaborative * nCollaborative;

    // Codes neutres (indépendants de la langue) : la traduction se fait à l'affichage.
    const reasons: RecommendationReason[] = [];
    if (r.followsAuthor) reasons.push('followedAuthor');
    if (r.networkProof) reasons.push('network');
    if (nCollaborative >= 0.5) reasons.push('similarReaders');
    if (nAffinity >= 0.5) reasons.push('favoriteGenres');
    if (nPopularity >= 0.6) reasons.push('trending');
    if (nColdStart >= 0.8 && (r.story.reads || 0) < coldStartScale) reasons.push('hiddenGem');

    return { story: r.story, score, reasons, isExploration: false };
  });

  // 4) Tri par score décroissant, puis diversité (pas plus de 2 récits d'affilée
  //    du même auteur) et injection d'exploration (nouveautés sous-exposées).
  scored.sort((a, b) => b.score - a.score);
  const diversified = enforceAuthorDiversity(scored);
  const withExploration = focused ? diversified : injectExploration(diversified, explorationRatio, random);

  return typeof options.limit === 'number'
    ? withExploration.slice(0, options.limit)
    : withExploration;
}

/**
 * Évite qu'un même auteur occupe plus de 2 positions consécutives : on ne
 * dévie de l'ordre par score que si les deux derniers récits placés sont du
 * même auteur ET qu'une alternative existe plus bas dans la file.
 */
function enforceAuthorDiversity(scored: ScoredStory[]): ScoredStory[] {
  const result: ScoredStory[] = [];
  const queue = [...scored];

  while (queue.length > 0) {
    let pickedIndex = 0;
    const n = result.length;
    const twoSameTrailing = n >= 2 &&
      result[n - 1].story.authorId === result[n - 2].story.authorId;
    if (twoSameTrailing) {
      const blockedAuthor = result[n - 1].story.authorId;
      const alt = queue.findIndex((s) => s.story.authorId !== blockedAuthor);
      if (alt !== -1) pickedIndex = alt;
    }
    const [picked] = queue.splice(pickedIndex, 1);
    result.push(picked);
  }
  return result;
}

/**
 * Réserve une fraction d'emplacements à des « découvertes » : on remonte des
 * récits récents et peu exposés depuis le bas du classement vers des positions
 * visibles, marqués `isExploration`. Garantit que tout livre peut être diffusé.
 */
function injectExploration(
  ranked: ScoredStory[],
  ratio: number,
  random: () => number,
): ScoredStory[] {
  if (ratio <= 0 || ranked.length < 4) return ranked;

  const slots = Math.floor(ranked.length * ratio);
  if (slots <= 0) return ranked;

  // Candidats à l'exploration : moitié basse du classement, tirés au hasard.
  const cut = Math.ceil(ranked.length / 2);
  const head = ranked.slice(0, cut);
  const tail = ranked.slice(cut);
  if (tail.length === 0) return ranked;

  const picks: ScoredStory[] = [];
  const remaining = [...tail];
  for (let i = 0; i < slots && remaining.length > 0; i++) {
    const idx = Math.floor(random() * remaining.length);
    const [pick] = remaining.splice(idx, 1);
    picks.push({ ...pick, isExploration: true, reasons: ['exploration'] });
  }

  // On insère les découvertes à intervalles réguliers dans la tête de liste.
  const result = [...head];
  const step = Math.max(1, Math.floor(result.length / (picks.length + 1)));
  picks.forEach((pick, i) => {
    const pos = Math.min(result.length, (i + 1) * step + i);
    result.splice(pos, 0, pick);
  });
  return [...result, ...remaining];
}

/**
 * Date de la derniere sortie d'un recit (ms) : sa publication ou, si plus
 * recent, son dernier chapitre publie. Sert a la rangee « Dernieres sorties ».
 */
export function latestReleaseTime(story: Story): number {
  let best = new Date(story.publishDate).getTime() || 0;
  for (const ch of story.chapters || []) {
    if (!ch.isPublished) continue;
    const at = new Date(ch.publishedAt || ch.publishDate).getTime();
    if (Number.isFinite(at) && at > best) best = at;
  }
  return best;
}
