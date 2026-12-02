import i18n from '../i18n';
import { chapterWordCount } from './storyContent';
import { formatDate } from '../i18n/format';

/**
 * Utility functions and data structures for PLUME accomplishments.
 * Designed strictly using the Violet, White, and Black design philosophy.
 * Incorporates 125 Reader achievements and 100 Author achievements.
 */

export interface UserStats {
  chaptersRead: number;
  commentsPosted: number;
  likesGiven: number;
  favoritesAdded: number;
  activeDays: number;
  completedReadCycles: number;
  
  wordsWritten: number;
  storiesCreated: number;
  chaptersPublished: number;
  viewsReceived: number;
  likesReceived: number;
  decorChanges: number;

  genresReadCount?: number;
  authorsFollowedCount?: number;

  // Statistiques auteur REELLES calculees par le serveur
  // (GET /api/me/achievement-stats). Absentes = 0 : rien ne se debloque.
  followersCount?: number;
  commentsReceived?: number;
  reactorsCount?: number;
  storiesWithCover?: number;
  storiesWithSummary?: number;
  concurrentStories?: number;
  writingDays?: number;
  longestWritingStreak?: number;
  morningSessions?: number;
  nightSessions?: number;
}

/** Sous-ensemble des stats renvoye par GET /api/me/achievement-stats. */
export type AuthorActivityStats = Pick<UserStats,
  'followersCount' | 'commentsReceived' | 'reactorsCount' | 'storiesWithCover' | 'storiesWithSummary'
  | 'concurrentStories' | 'writingDays' | 'longestWritingStreak' | 'morningSessions' | 'nightSessions'>;

export interface Achievement {
  id: string;
  category: 'reader' | 'author';
  difficulty: 'facile' | 'difficile'; // Facile = cache, Difficile = visible mais description cachée
  rarity: 'commun' | 'rare' | 'epic' | 'mythic';
  isUnlocked: boolean;
  title: string;
  mysteryTitle: string; // "???" or similar when locked
  realDesc: string; // The text shown after unlocking
  mysteryDesc: string; // Hint shown when locked
  unlockedDate?: string; // Stored in localStorage
  /** Description francaise source, conservee apres traduction (detection des enigmes). */
  sourceDesc?: string;
}

// Statistiques de départ d'un NOUVEAU compte : tout à ZÉRO → aucun
// accomplissement débloqué à la création. Les compteurs augmentent ensuite avec
// l'activité réelle (lecture, écriture, etc.). L'administrateur a tout débloqué
// via le drapeau `allUnlocked`, indépendamment de ces statistiques.
export const INITIAL_STATS: UserStats = {
  chaptersRead: 0,
  commentsPosted: 0,
  likesGiven: 0,
  favoritesAdded: 0,
  activeDays: 0,
  completedReadCycles: 0,

  wordsWritten: 0,
  storiesCreated: 0,
  chaptersPublished: 0,
  viewsReceived: 0,
  likesReceived: 0,
  decorChanges: 0,

  genresReadCount: 0,
  authorsFollowedCount: 0,
};

/**
 * Gets user stats from local storage or returns customized initial stats based on preset users
 */
export function getUserStats(userId: string, _role?: string, _username?: string): UserStats {
  const stored = localStorage.getItem(`plume_stats_v1_${userId}`);
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (parsed.genresReadCount === undefined) parsed.genresReadCount = 0;
      if (parsed.authorsFollowedCount === undefined) parsed.authorsFollowedCount = 0;
      return parsed;
    } catch (e) {
      console.error("Error reading stats:", e);
    }
  }
  // Aucun statut stocké → compte « neuf » : tout à zéro (aucun accomplissement).
  // Plus aucun preset fictif : les statistiques montent avec l'activité réelle.
  return { ...INITIAL_STATS };
}

// Cles numeriques d'UserStats, pour fusionner deux jeux de stats.
const STAT_KEYS: (keyof UserStats)[] = [
  'chaptersRead', 'commentsPosted', 'likesGiven', 'favoritesAdded', 'activeDays', 'completedReadCycles',
  'wordsWritten', 'storiesCreated', 'chaptersPublished', 'viewsReceived', 'likesReceived', 'decorChanges',
  'genresReadCount', 'authorsFollowedCount',
];

/** Fusionne deux jeux de stats en gardant le MAX de chaque compteur (la
 *  progression ne peut donc jamais regresser, ni perdre l'activite locale ou
 *  serveur la plus avancee). */
export function mergeStats(a?: Partial<UserStats> | null, b?: Partial<UserStats> | null): UserStats {
  const out: UserStats = { ...INITIAL_STATS, ...(a as UserStats) };
  for (const k of STAT_KEYS) {
    out[k] = Math.max(Number(a?.[k]) || 0, Number(b?.[k]) || 0);
  }
  return out;
}

/** Hydrate le localStorage d'un utilisateur depuis les stats SERVEUR (fusionnees
 *  avec le local pour ne rien perdre). Sert au demarrage (compte courant) et a la
 *  visite d'un profil (afficher les VRAIS succes des autres). Renvoie le merge. */
export function hydrateUserStats(userId: string, serverStats?: Record<string, number> | null): UserStats {
  const local = getUserStats(userId);
  const merged = serverStats ? mergeStats(local, serverStats) : local;
  saveUserStats(userId, merged);
  return merged;
}

export function saveUserStats(userId: string, stats: UserStats): void {
  localStorage.setItem(`plume_stats_v1_${userId}`, JSON.stringify(stats));
}

/**
 * Handle persistent unlock dates inside localStorage
 */
export function getUnlockDates(userId: string): Record<string, string> {
  const key = `plume_ach_dates_v1_${userId}`;
  const stored = localStorage.getItem(key);
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch (e) {
      console.error("Error reading unlock dates:", e);
    }
  }
  return {};
}

/** Date du jour au format STOCKE fixe JJ/MM/AAAA (indépendant de la langue) ;
 *  l'affichage passe par formatUnlockDate(). */
function todayUnlockStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function persistUnlockDates(userId: string, dates: Record<string, string>): void {
  try {
    localStorage.setItem(`plume_ach_dates_v1_${userId}`, JSON.stringify(dates));
  } catch { /* stockage indisponible : dates non persistées */ }
}

export function saveUnlockDate(userId: string, achievementId: string): string {
  const dates = getUnlockDates(userId);
  if (!dates[achievementId]) {
    const now = todayUnlockStamp();
    persistUnlockDates(userId, { ...dates, [achievementId]: now });
    return now;
  }
  return dates[achievementId];
}

/**
 * Prépare l'enregistrement groupé des dates d'obtention pour un générateur :
 * une seule lecture et au plus UNE écriture du localStorage (au lieu d'une
 * relecture + réécriture par succès débloqué).
 */
function unlockDateRecorder(userId: string) {
  const dates = { ...getUnlockDates(userId) };
  let dirty = false;
  return {
    dateFor(id: string): string {
      if (!dates[id]) { dates[id] = todayUnlockStamp(); dirty = true; }
      return dates[id];
    },
    flush(): void { if (dirty) persistUnlockDates(userId, dates); },
  };
}

/**
 * Generates specifically 125 achievements for Readers
 * Incorporates the 25 level-based accomplishments as part of the total
 */
export function generateReaderAchievements(stats: UserStats, userId: string = 'current_user', allUnlocked: boolean = false): Achievement[] {
  const list: Achievement[] = [];
  const TOTAL_READER = 125;
  const SIMPLE_COUNT = 75; // 60% simple, 40% difficult/complex
  const unlockDates = unlockDateRecorder(userId);

  for (let i = 1; i <= TOTAL_READER; i++) {
    // We mark the last 25 as the level-based ones, which are difficult/progress tracking
    const isLevelAch = i > 100;
    const isSimple = i <= SIMPLE_COUNT;
    const difficulty = isSimple ? 'facile' : 'difficile';
    
    let rarity: 'commun' | 'rare' | 'epic' | 'mythic' = 'commun';
    if (i > 75 && i <= 100) rarity = 'rare';
    else if (i > 100 && i <= 118) rarity = 'epic';
    else if (i > 118) rarity = 'mythic';

    let isUnlocked = false;
    let title = "";
    let mysteryTitle = `Chambellan du Savoir #${i}`;
    let realDesc = "";
    let mysteryDesc = "Accomplissement mystérieux. Parcourez l'archipel PLUME pour débloquer ce secret.";

    if (isLevelAch) {
      // 25 levels: 101 to 125
      const lvlIndex = i - 100; // 1 to 25
      if (lvlIndex <= 5) {
        // Dévoreur de Pages I à V (Index 101-105)
        const levels = [10, 30, 50, 100, 200];
        const target = levels[lvlIndex - 1];
        isUnlocked = stats.chaptersRead >= target;
        title = `Dévoreur de Pages ${"I".repeat(lvlIndex)}`;
        realDesc = `A dévoré ${target} chapitres de récits captivants.`;
        mysteryDesc = `Lisez de nombreux chapitres pour débloquer le niveau ${"I".repeat(lvlIndex)}.`;
        rarity = 'rare';
      } else if (lvlIndex <= 10) {
        // Temps de Lecture I à V (Index 106-110)
        const sub = lvlIndex - 5;
        const levels = [2, 5, 10, 15, 30];
        const target = levels[sub - 1];
        isUnlocked = stats.activeDays >= target;
        title = `Temps de Lecture ${"I".repeat(sub)}`;
        realDesc = `S'est connecté et adonné à la lecture durant au moins ${target} jours.`;
        mysteryDesc = `Cultivez votre fidélité littéraire durant ${target} jours pour atteindre ce rang.`;
        rarity = 'rare';
      } else if (lvlIndex <= 15) {
        // Histoires Terminées I à V (Index 111-115)
        const sub = lvlIndex - 10;
        const levels = [1, 2, 3, 5, 8];
        const target = levels[sub - 1];
        isUnlocked = stats.completedReadCycles >= target;
        title = `Histoires Terminées ${"I".repeat(sub)}`;
        realDesc = `A lu et achevé de bout en bout ${target} histoires fantastiques.`;
        mysteryDesc = `Terminez complètement la lecture de ${target} histoires distinctes.`;
        rarity = 'epic';
      } else if (lvlIndex <= 20) {
        // Genres Découverts I à V (Index 116-120)
        const sub = lvlIndex - 15;
        const levels = [1, 2, 3, 4, 5];
        const target = levels[sub - 1];
        const actualGenres = stats.genresReadCount ?? 0;
        isUnlocked = actualGenres >= target;
        title = `Genres Découverts ${"I".repeat(sub)}`;
        realDesc = `A exploré d'autres horizons avec au moins ${target} genres littéraires parcourus.`;
        mysteryDesc = `Ouvrez et lisez des œuvres de ${target} thèmes/genres différents.`;
        rarity = 'epic';
      } else {
        // Auteurs Suivis I à V (Index 121-125)
        const sub = lvlIndex - 20;
        const levels = [1, 2, 4, 6, 10];
        const target = levels[sub - 1];
        const actualAuthors = stats.authorsFollowedCount ?? 0;
        isUnlocked = actualAuthors >= target;
        title = `Auteurs Suivis ${"I".repeat(sub)}`;
        realDesc = `A manifesté de la fidélité en suivant ${target} plumes distinctes de l'archipel.`;
        mysteryDesc = `Abonnez-vous à la page de ${target} auteurs de talent.`;
        rarity = 'mythic';
      }
    } else {
      // 1-100: Other reader accomplishments
      if (i <= 25) {
        // 1-25: simple based on chaptersRead
        const target = i;
        isUnlocked = stats.chaptersRead >= target;
        title = `Lecteur Passionné Niv.${i}`;
        realDesc = `A dévoré au moins ${target} chapitres de récits captivants sur l'archipel.`;
      } else if (i <= 45) {
        // 26-45: comments
        const target = i - 25;
        isUnlocked = stats.commentsPosted >= target;
        title = `Critique de Salon Niv.${target}`;
        realDesc = `A partagé ${target} commentaires éclairés pour encourager les auteurs.`;
      } else if (i <= 65) {
        // 46-65: likes given
        const target = (i - 45) * 2;
        isUnlocked = stats.likesGiven >= target;
        title = `Semeur d'Étoiles Niv.${i - 45}`;
        realDesc = `A attribué ${target} cœurs d'appréciation sur les œuvres de l'archipel.`;
      } else if (i <= 75) {
        // 66-75: favorites
        const target = i - 65;
        isUnlocked = stats.favoritesAdded >= target;
        title = `Archiviste Privé Niv.${target}`;
        realDesc = `A conservé ${target} œuvres soignées parmi ses lectures favorites.`;
      } else if (i <= 90) {
        // 76-90: Difficult ones (rare)
        const sub = i - 75; // 1 to 15
        const target = sub * 10 + 25;
        isUnlocked = stats.chaptersRead >= target;
        title = `Explorateur Abyssal des Tomes (#${sub})`;
        mysteryDesc = "Lisez de longs ouvrages et accumulez des chapitres dévorés.";
        realDesc = `A englouti un volume considérable de ${target} chapitres littéraires.`;
      } else {
        // 91-100: Difficult ones (extreme)
        const sub = i - 90; // 1 to 10
        const target = sub * 3 + 12;
        isUnlocked = stats.commentsPosted >= target;
        title = `Héraut de l'Encouragement (#${sub})`;
        mysteryDesc = "Prenez activement part au destin des récits en écrivant de mûrs commentaires.";
        realDesc = `A laissé une trace impérissable avec ${target} avis détaillés sous les chapitres.`;
      }
    }

    // Le propriétaire/administrateur débloque tout (statut plein de l'archipel).
    if (allUnlocked) isUnlocked = true;

    // Capture acquisition date dynamically
    let actualUnlockedDate = undefined;
    if (isUnlocked) {
      actualUnlockedDate = unlockDates.dateFor(`reader_${i}`);
    }

    list.push({
      id: `reader_${i}`,
      category: 'reader',
      difficulty,
      rarity,
      isUnlocked,
      title,
      mysteryTitle,
      realDesc,
      mysteryDesc,
      unlockedDate: actualUnlockedDate
    });
  }

  unlockDates.flush();
  return list;
}

/**
 * Generates specifically 100 accomplishments for Authors
 * 60 common / 15 rare / 15 epic / 10 mythic
 */
export function generateAuthorAchievements(stats: UserStats, userId: string = 'current_user', allUnlocked: boolean = false): Achievement[] {
  const list: Achievement[] = [];
  const unlockDates = unlockDateRecorder(userId);

  // Define names exactly as requested
  const commonTitles = [
    "Première Plume", "Naissance d'un Monde", "Le Commencement", "Première Couverture", "Premier Brouillon",
    "Chapitre Deux", "Chapitre Trois", "Plume Active", "Auteur Débutant", "Créateur",
    "Premier Lecteur", "Premier J'aime", "Première Réaction", "Première Bibliothèque", "Premier Abonné",
    "Auteur Observé", "Première Discussion", "Présence", "Retour de l'Auteur", "Une Voix Entendue",
    "Une Semaine d'Écriture", "Auteur Assidu", "Travailleur de l'Ombre", "Toujours Présent", "Habitude d'Écrire",
    "Architecte", "Conteur", "Bâtisseur d'Univers", "Imagination Sans Limite", "Premier Fan",
    "Apprécié", "Remarqué", "Suivi", "Source d'Inspiration", "Écrivain Actif",
    "Persévérant", "Productif", "Créateur de Mondes", "Collection d'Histoires", "Le Conteur",
    "Auteur du Matin", "Auteur de la Nuit", "Marathonien", "Créatif", "Inspiration Continue",
    "Première Série", "Série Active", "Série Durable", "Série Vivante", "Narrateur",
    "Maître du Brouillon", "Travailleur Silencieux", "Auteur Régulier", "Voix Unique", "Créateur Passionné",
    "Raconteur d'Histoires", "Bâtisseur de Récits", "Auteur Investi", "Plume Fidèle", "Le Récit de l'Écrivain"
  ];

  const rareTitles = [
    "Auteur Fidèle", "Plume Respectée", "Créateur d'Univers", "Auteur Populaire", "Collectionneur de Lecteurs",
    "Architecte de Mondes", "Source de Divertissement", "Plume d'Argent", "Gardien du Récit", "Auteur Inspirant",
    "Communauté Grandissante", "Voix Reconnue", "Auteur Accompli", "Écrivain Passionné", "Conteur d'Exception"
  ];

  const epicTitles = [
    "Plume d'Or", "Maître Conteur", "Créateur Légendaire", "Auteur d'Élite", "Bâtisseur de Légendes",
    "Architecte Suprême", "Univers Vivant", "Héritage Littéraire", "Auteur Inarrêtable", "Le Visionnaire",
    "La Flamme Tenace", "Générateur de Mondes", "Maître des Histoires", "Auteur Mythique", "Légende de l'Écriture"
  ];

  const mythicTitles = [
    "Le Maître des Plumes", "L'Architecte Éternel", "Le Créateur Mythique", "La Plume Absolue", "L'Héritier des Légendes",
    "Le Cœur de la Bibliothèque", "Le Fondateur de Mondes", "Le Sans-Limite", "Constellation des Auteurs", "L'Œuvre Éternelle"
  ];

  for (let i = 1; i <= 100; i++) {
    let rarity: 'commun' | 'rare' | 'epic' | 'mythic' = 'commun';
    let title = "";
    let isUnlocked = false;
    let realDesc = "";
    let mysteryTitle = "???";
    let mysteryDesc = "Accomplissement inconnu"; // Common hidden default

    if (i <= 60) {
      rarity = 'commun';
      title = commonTitles[i - 1] || `Auteur Commun #${i}`;
    } else if (i <= 75) {
      rarity = 'rare';
      title = rareTitles[i - 61] || `Auteur Rare #${i}`;
      mysteryDesc = "Objectif encore à découvrir.";
    } else if (i <= 90) {
      rarity = 'epic';
      title = epicTitles[i - 76] || `Auteur Épique #${i}`;
      mysteryDesc = "Objectif encore à découvrir.";
    } else {
      rarity = 'mythic';
      title = mythicTitles[i - 91] || `Auteur Mythique #${i}`;
      mysteryDesc = "Objectif encore à découvrir.";
    }

    // Difficulty maps to visibility rules:
    // "facile" for commons (fully mystery check before unlock)
    // "difficile" for rare, epic, and mythic (real title always visible / condition is hidden as "Objectif encore à découvrir.")
    const difficulty = rarity === 'commun' ? 'facile' : 'difficile';

    // Evaluate exact internal conditions for the 100 author achievements
    if (i === 1) { // Première Plume
      isUnlocked = stats.chaptersPublished >= 1;
      realDesc = "Publier son premier chapitre de récit.";
    } else if (i === 2) { // Naissance d'un Monde
      isUnlocked = stats.storiesCreated >= 1;
      realDesc = "Créer sa toute première histoire créative.";
    } else if (i === 3) { // Le Commencement
      isUnlocked = (stats.storiesWithSummary ?? 0) >= 1;
      realDesc = "Ajouter un résumé d'introduction captivant à votre œuvre.";
    } else if (i === 4) { // Première Couverture
      isUnlocked = (stats.storiesWithCover ?? 0) >= 1;
      realDesc = "Parer votre roman d'une illustration de couverture soignée.";
    } else if (i === 5) { // Premier Brouillon
      isUnlocked = stats.wordsWritten >= 1;
      realDesc = "Formuler les premières trames d'un chapitre de brouillon.";
    } else if (i === 6) { // Chapitre Deux
      isUnlocked = stats.chaptersPublished >= 2;
      realDesc = "Publier un deuxième chapitre de suite.";
    } else if (i === 7) { // Chapitre Trois
      isUnlocked = stats.chaptersPublished >= 3;
      realDesc = "Achever et publier le troisième chapitre de vos récits.";
    } else if (i === 8) { // Plume Active
      isUnlocked = stats.wordsWritten >= 1000;
      realDesc = "Accumuler 1 000 mots écrits à l'encre digitale.";
    } else if (i === 9) { // Auteur Débutant
      isUnlocked = stats.wordsWritten >= 2500;
      realDesc = "Prendre de l'assurance avec plus de 2 500 mots soignés.";
    } else if (i === 10) { // Créateur
      isUnlocked = stats.wordsWritten >= 5000;
      realDesc = "Établir les bases d'un livre riche de 5 000 mots rédigés.";
    } else if (i === 11) { // Premier Lecteur
      isUnlocked = stats.viewsReceived >= 1;
      realDesc = "Enregistrer la toute première ouverture ou vue d'un lecteur.";
    } else if (i === 12) { // Premier J'aime
      isUnlocked = stats.likesReceived >= 1;
      realDesc = "Décrocher le premier j'aime de soutien sur l'un de vos chapitres.";
    } else if (i === 13) { // Première Réaction
      isUnlocked = (stats.reactorsCount ?? 0) >= 5;
      realDesc = "Faire naitre vos premières réactions auprès de 5 amateurs de lecture.";
    } else if (i === 14) { // Première Bibliothèque
      isUnlocked = stats.viewsReceived >= 10;
      realDesc = "Être repéré et susciter plus de 10 visites sur votre catalogue.";
    } else if (i === 15) { // Premier Abonné
      isUnlocked = (stats.followersCount ?? 0) >= 1;
      realDesc = "Fidéliser vos tout premiers abonnés avec vos récits d'envergure.";
    } else if (i === 16) { // Auteur Observé
      isUnlocked = stats.viewsReceived >= 30;
      realDesc = "Un intérêt naissant avec plus de 30 lectures enregistrées.";
    } else if (i === 17) { // Première Discussion
      isUnlocked = (stats.commentsReceived ?? 0) >= 1;
      realDesc = "Inaugurer les premiers débats constructifs autour de votre univers.";
    } else if (i === 18) { // Présence
      isUnlocked = (stats.longestWritingStreak ?? 0) >= 2;
      realDesc = "Venir poser des mots sur deux journées consécutives.";
    } else if (i === 19) { // Retour de l'Auteur
      isUnlocked = stats.activeDays >= 3;
      realDesc = "Persister et retravailler son œuvre sur trois jours distincts.";
    } else if (i === 20) { // Une Voix Entendue
      isUnlocked = stats.viewsReceived >= 50;
      realDesc = "Atteindre un jalon symbolique de 50 lectures d'archipels.";
    } else if (i === 21) { // Une Semaine d'Écriture
      isUnlocked = stats.activeDays >= 7;
      realDesc = "Cumuler 7 jours de retouches, écritures et retours soignés.";
    } else if (i === 22) { // Auteur Assidu
      isUnlocked = stats.activeDays >= 10;
      realDesc = "Marquer dix jours de créations à votre compteur d'activité.";
    } else if (i === 23) { // Travailleur de l'Ombre
      isUnlocked = stats.wordsWritten >= 7500;
      realDesc = "Composer d'arrache-pied avec plus de 7 500 mots d'aventures.";
    } else if (i === 24) { // Toujours Présent
      isUnlocked = stats.activeDays >= 14;
      realDesc = "Travailler régulièrement sur l'application durant deux semaines.";
    } else if (i === 25) { // Habitude d'Écrire
      isUnlocked = stats.activeDays >= 20;
      realDesc = "Créer un véritable rituel avec vingt jours d'écriture active.";
    } else if (i === 26) { // Architecte
      isUnlocked = stats.storiesCreated >= 2;
      realDesc = "Superviser de front deux projets littéraires complémentaires.";
    } else if (i === 27) { // Conteur
      isUnlocked = stats.storiesCreated >= 3;
      realDesc = "Ouvrir les portes de votre imagination dans 3 grands romans.";
    } else if (i === 28) { // Bâtisseur d'Univers
      isUnlocked = stats.storiesCreated >= 4;
      realDesc = "Régner en maître sur 4 récits aux intrigues fantastiques.";
    } else if (i === 29) { // Imagination Sans Limite
      isUnlocked = stats.wordsWritten >= 10000;
      realDesc = "Rédiger un seuil mûr de 10 000 mots détaillés.";
    } else if (i === 30) { // Premier Fan
      isUnlocked = stats.likesReceived >= 3;
      realDesc = "Cumuler 3 marques d'étoiles et de cœurs de vos admirateurs.";
    } else if (i === 31) { // Apprécié
      isUnlocked = stats.likesReceived >= 5;
      realDesc = "Voir vos écrits acclamés par 5 mentions j'aime flatteuses.";
    } else if (i === 32) { // Remarqué
      isUnlocked = stats.likesReceived >= 10;
      realDesc = "Recueillir les félicitations enthousiastes de 10 lecteurs captivés.";
    } else if (i === 33) { // Suivi
      isUnlocked = stats.likesReceived >= 15;
      realDesc = "Dégager une véritable influence avec 15 mentions d'évaluations j'aime.";
    } else if (i === 34) { // Source d'Inspiration
      isUnlocked = stats.likesReceived >= 20;
      realDesc = "Donner envie d'écrire aux autres grâce à 20 j'aime validés.";
    } else if (i === 35) { // Écrivain Actif
      isUnlocked = stats.wordsWritten >= 12000;
      realDesc = "Une productivité sans faille culminant à 12 000 mots.";
    } else if (i === 36) { // Persévérant
      isUnlocked = stats.chaptersPublished >= 5;
      realDesc = "Publier au moins 5 chapitres d'œuvres complexes.";
    } else if (i === 37) { // Productif
      isUnlocked = stats.chaptersPublished >= 8;
      realDesc = "Soutenir un rythme de parution de 8 chapitres complets.";
    } else if (i === 38) { // Créateur de Mondes
      isUnlocked = stats.storiesCreated >= 5;
      realDesc = "Gérer 5 univers d'évasion spirituelle.";
    } else if (i === 39) { // Collection d'Histoires
      isUnlocked = stats.storiesCreated >= 6;
      realDesc = "Peupler l'archipel avec 6 récits aux genres opposés.";
    } else if (i === 40) { // Le Conteur
      isUnlocked = stats.chaptersPublished >= 10;
      realDesc = "Atteindre la barre émérite de 10 chapitres mis en page.";
    } else if (i === 41) { // Auteur du Matin
      isUnlocked = (stats.morningSessions ?? 0) >= 1;
      realDesc = "Avoir posé son inspiration dès l'aurore bercée par la rosée.";
    } else if (i === 42) { // Auteur de la Nuit
      isUnlocked = (stats.nightSessions ?? 0) >= 1;
      realDesc = "Écrire sous la lueur mystérieuse d'une nuit de pleine lune.";
    } else if (i === 43) { // Marathonien
      isUnlocked = stats.wordsWritten >= 15000;
      realDesc = "Franchir l'étape symbolique de 15 000 mots rédigés.";
    } else if (i === 44) { // Créatif
      isUnlocked = stats.wordsWritten >= 18000;
      realDesc = "Exposer votre imagination débordante sur 18 000 mots fluides.";
    } else if (i === 45) { // Inspiration Continue
      isUnlocked = stats.wordsWritten >= 20000;
      realDesc = "Ressentir l'écoulement naturel du verbe sur plus de 20 000 mots.";
    } else if (i === 46) { // Première Série
      isUnlocked = (stats.concurrentStories ?? 0) >= 2;
      realDesc = "Mener deux histoires de front.";
    } else if (i === 47) { // Série Active
      isUnlocked = stats.chaptersPublished >= 12;
      realDesc = "Maintenir le souffle de l'aventure sur 12 chapitres consécutifs.";
    } else if (i === 48) { // Série Durable
      isUnlocked = stats.chaptersPublished >= 15;
      realDesc = "Imprimer votre style sur l'esprit de vos lecteurs avec 15 chapitres.";
    } else if (i === 49) { // Série Vivante
      isUnlocked = stats.chaptersPublished >= 18;
      realDesc = "Une plume en symbiose parfaite avec 18 chapitres de grande facture.";
    } else if (i === 50) { // Narrateur
      isUnlocked = stats.wordsWritten >= 25000;
      realDesc = "Asseoir votre autorité de romancier sur 25 000 mots d'intrigue.";
    } else if (i === 51) { // Maître du Brouillon
      isUnlocked = stats.wordsWritten >= 30000;
      realDesc = "Polir attentivement la matière grise de 30 000 mots ciselés.";
    } else if (i === 52) { // Travailleur Silencieux
      isUnlocked = stats.activeDays >= 15;
      realDesc = "Persister obstinément en solitaire sur plus de 15 séances d'écriture.";
    } else if (i === 53) { // Auteur Régulier
      isUnlocked = stats.activeDays >= 25;
      realDesc = "Un engagement à toute épreuve consolidé sur 25 jours actifs.";
    } else if (i === 54) { // Voix Unique
      isUnlocked = stats.viewsReceived >= 100;
      realDesc = "Séduire une foule de 100 curieux d'un style tranchant.";
    } else if (i === 55) { // Créateur Passionné
      isUnlocked = stats.wordsWritten >= 35000;
      realDesc = "Laisser parler les sentiments profonds au travers de 35 000 mots.";
    } else if (i === 56) { // Raconteur d'Histoires
      isUnlocked = stats.wordsWritten >= 40000;
      realDesc = "Nourrir la bibliothèque impériale d'un grand tome de 40 000 mots.";
    } else if (i === 57) { // Bâtisseur de Récits
      isUnlocked = stats.chaptersPublished >= 20;
      realDesc = "Donner vie au monumental volume de 20 chapitres d'intrigue.";
    } else if (i === 58) { // Auteur Investi
      isUnlocked = (stats.longestWritingStreak ?? 0) >= 30;
      realDesc = "Un mois complet d'efforts couronné par une présence ininterrompue.";
    } else if (i === 59) { // Plume Fidèle
      isUnlocked = stats.activeDays >= 40;
      realDesc = "Quarante jours de dévouement littéraire sous la bannière Plume.";
    } else if (i === 60) { // L'Écrivain
      isUnlocked = stats.wordsWritten >= 50000;
      realDesc = "Éclater la majestueuse ligne d'or des premiers 50 000 mots rédigés.";
    }

    // --- RARES (61 - 75) ---
    else if (i === 61) { // Auteur Fidèle
      isUnlocked = stats.activeDays >= 45;
      realDesc = "Obtenir une assiduité royale avec 45 journées actives consacrées à l'écriture.";
    } else if (i === 62) { // Plume Respectée
      isUnlocked = stats.likesReceived >= 25;
      realDesc = "Susciter une vague de respect chez vos lecteurs avec 25 mentions j'aime.";
    } else if (i === 63) { // Créateur d'Univers
      isUnlocked = stats.storiesCreated >= 7;
      realDesc = "Façonner 7 mondes distincts de l'archipel à partir du chaos primordial.";
    } else if (i === 64) { // Auteur Populaire
      isUnlocked = stats.viewsReceived >= 250;
      realDesc = "Devenir une voix écoutée par un lectorat florissant de 250 curieux.";
    } else if (i === 65) { // Collectionneur de Lecteurs
      isUnlocked = stats.viewsReceived >= 500;
      realDesc = "Regrouper sous votre égide une audience dense de plus de 500 lectures de tome.";
    } else if (i === 66) { // Architecte de Mondes
      isUnlocked = stats.storiesCreated >= 8;
      realDesc = "Superviser les fondations géométriques de 8 histoires distinctes.";
    } else if (i === 67) { // Source de Divertissement
      isUnlocked = stats.viewsReceived >= 750;
      realDesc = "Être le sanctuaire de 750 âmes conquises par votre inventivité.";
    } else if (i === 68) { // Plume d'Argent
      isUnlocked = stats.wordsWritten >= 60000;
      realDesc = "Fondre un lingot royal en argent massif de 60 000 mots d'intrigues haletantes.";
    } else if (i === 69) { // Gardien du Récit
      isUnlocked = stats.chaptersPublished >= 22;
      realDesc = "Faire briller le feu de vos parutions sur le seuil de 22 chapitres d'action.";
    } else if (i === 70) { // Auteur Inspirant
      isUnlocked = stats.likesReceived >= 30;
      realDesc = "Orienter les élans créatifs de la communauté grâce à 30 cœurs de retours flatteurs.";
    } else if (i === 71) { // Communauté Grandissante
      isUnlocked = stats.viewsReceived >= 1000;
      realDesc = "Casser le palier phénoménal de 1 000 ouvertures et lectures cumulées.";
    } else if (i === 72) { // Voix Reconnue
      isUnlocked = stats.likesReceived >= 40;
      realDesc = "Acquérir le statut de référence respectée avec 40 ovations positives.";
    } else if (i === 73) { // Auteur Accompli
      isUnlocked = stats.wordsWritten >= 70000;
      realDesc = "Graver 70 000 mots de caractère et d'intrigue au cœur de l'archipel.";
    } else if (i === 74) { // Écrivain Passionné
      isUnlocked = stats.wordsWritten >= 80000;
      realDesc = "Rédiger le fleuve vertueux de 80 000 mots débordant de passion pure.";
    } else if (i === 75) { // Conteur d'Exception
      isUnlocked = stats.chaptersPublished >= 25;
      realDesc = "Un quart de centaine (25) de chapitres finement contés.";
    }

    // --- ÉPIQUES (76 - 90) ---
    else if (i === 76) { // Plume d'Or
      isUnlocked = stats.wordsWritten >= 100000;
      realDesc = "Inscrire en lettres d'or d'une plume étincelante une œuvre de 100 000 mots.";
    } else if (i === 77) { // Maître Conteur
      isUnlocked = stats.chaptersPublished >= 30;
      realDesc = "Conduire avec superbe 30 chapitres d'intrigues épiques sans faillir.";
    } else if (i === 78) { // Créateur Légendaire
      isUnlocked = stats.storiesCreated >= 10;
      realDesc = "Une créativité colossale illustrée par 10 projets romanesques distincts.";
    } else if (i === 79) { // Auteur d'Élite
      isUnlocked = stats.viewsReceived >= 1500;
      realDesc = "Se hisser au pinacle des célébrités avec plus de 1 500 visites sur vos pages.";
    } else if (i === 80) { // Bâtisseur de Légendes
      isUnlocked = stats.wordsWritten >= 120000;
      realDesc = "Rédiger 120 000 mots de légendes et de gloire.";
    } else if (i === 81) { // Architecte Suprême
      isUnlocked = stats.storiesCreated >= 12;
      realDesc = "Détenir les plans de construction d'une constellation géante de 12 récits.";
    } else if (i === 82) { // Univers Vivant
      isUnlocked = stats.viewsReceived >= 2000;
      realDesc = "Vos créations captivent l'équivalent de 2 000 lectures de pages actives.";
    } else if (i === 83) { // Héritage Littéraire
      isUnlocked = stats.wordsWritten >= 150000;
      realDesc = "Laisser un colossal héritage écrit de plus de 150 000 mots.";
    } else if (i === 84) { // Auteur Inarrêtable
      isUnlocked = stats.chaptersPublished >= 35;
      realDesc = "Une longévité à toute épreuve concrétisée par 35 chapitres d'envergure.";
    } else if (i === 85) { // Le Visionnaire
      isUnlocked = stats.likesReceived >= 60;
      realDesc = "Se projeter dans l'esprit populaire et obtenir 60 marques d'estime.";
    } else if (i === 86) { // La Flamme Tenace
      isUnlocked = stats.activeDays >= 60;
      realDesc = "Garant de l'éternité avec 60 journées d'expressions poétiques de premier choix.";
    } else if (i === 87) { // Générateur de Mondes
      isUnlocked = stats.storiesCreated >= 15;
      realDesc = "Donner vie de manière herculéenne à 15 sagas distinctes sur l'application.";
    } else if (i === 88) { // Maître des Histoires
      isUnlocked = stats.chaptersPublished >= 40;
      realDesc = "La maîtrise des mots illustrée par une quarantaine de chapitres mûrs.";
    } else if (i === 89) { // Auteur Mythique
      isUnlocked = stats.viewsReceived >= 3000;
      realDesc = "S'entourer d'une aura légendaire avec 3 000 visites de tomes littéraires.";
    } else if (i === 90) { // Légende de l'Écriture
      isUnlocked = stats.wordsWritten >= 200000;
      realDesc = "Savoir extraire de son âme plus de 200 000 mots d'intrigues passionnantes.";
    }

    // --- MYTHIQUES (91 - 100) ---
    else if (i === 91) { // Le Maître des Plumes
      isUnlocked = stats.wordsWritten >= 250000;
      realDesc = "Le sommet inviolable de 250 000 mots écrits au service de l'évasion spirituelle.";
    } else if (i === 92) { // L'Architecte Éternel
      isUnlocked = stats.storiesCreated >= 20;
      realDesc = "Avoir façonné 20 univers épiques distincts sur l'archipel PLUME.";
    } else if (i === 93) { // Le Créateur Mythique
      isUnlocked = stats.chaptersPublished >= 50;
      realDesc = "Publier un demi-cent (50) de chapitres d'œuvres complexes.";
    } else if (i === 94) { // La Plume Absolue
      isUnlocked = stats.wordsWritten >= 300000;
      realDesc = "Un chef-d'œuvre titanesque totalisant plus de 300 000 mots d'aventure.";
    } else if (i === 95) { // L'Héritier des Légendes
      isUnlocked = stats.likesReceived >= 100;
      realDesc = "Avoir été gratifié de l'adulation populaire suprême de 100 mentions d'honneur j'aime.";
    } else if (i === 96) { // Le Cœur de la Bibliothèque
      isUnlocked = stats.viewsReceived >= 5000;
      realDesc = "Une lecture de vos pages qui bat au rythme herculéen de 5 000 visites.";
    } else if (i === 97) { // Le Fondateur de Mondes
      isUnlocked = stats.storiesCreated >= 25;
      realDesc = "Créer un panthéon colossal de 25 récits de qualité impériale.";
    } else if (i === 98) { // Le Sans-Limite
      isUnlocked = stats.wordsWritten >= 400000;
      realDesc = "Une ferveur littéraire hors du commun couronnée de 400 000 mots.";
    } else if (i === 99) { // Constellation des Auteurs
      isUnlocked = stats.viewsReceived >= 10000;
      realDesc = "S'élever parmi les cieux avec plus de 10 000 lectures d'archipels.";
    } else if (i === 100) { // L'Œuvre Éternelle
      isUnlocked = stats.wordsWritten >= 500000;
      realDesc = "Achever le légendaire grand œuvre immortel culminant à 500 000 mots.";
    }

    // Le propriétaire/administrateur débloque tout (statut plein de l'archipel).
    if (allUnlocked) isUnlocked = true;

    // Capture acquisition date dynamically
    let actualUnlockedDate = undefined;
    if (isUnlocked) {
      actualUnlockedDate = unlockDates.dateFor(`author_${i}`);
    }

    list.push({
      id: `author_${i}`,
      category: 'author',
      difficulty,
      rarity,
      isUnlocked,
      title,
      mysteryTitle,
      realDesc,
      mysteryDesc,
      unlockedDate: actualUnlockedDate
    });
  }

  unlockDates.flush();
  return list;
}

/**
 * Calculates current unlocking details and handles certification triggers
 * @returns Progress calculations and whether the certification conditions are met.
 */
export function countAndEvaluateCertification(
  role: string,
  stats: UserStats,
  userId: string = 'current_user',
  allUnlocked: boolean = false
): {
  readerPercent: number;
  authorPercent: number;
  unlockedReaderCount: number;
  unlockedAuthorCount: number;
  shouldCertify: boolean;
} {
  const readers = generateReaderAchievements(stats, userId, allUnlocked);
  const authors = generateAuthorAchievements(stats, userId, allUnlocked);

  const rUnlocked = readers.filter(a => a.isUnlocked).length;
  const aUnlocked = authors.filter(a => a.isUnlocked).length;

  const readerPercent = readers.length ? Math.round((rUnlocked / readers.length) * 100) : 0;
  const authorPercent = authors.length ? Math.round((aUnlocked / authors.length) * 100) : 0;

  // Seule la spécialité Auteur peut être certifiée, en débloquant au moins 80 %
  // de ses accomplissements. Les lecteurs conservent leurs accomplissements mais
  // ne sont jamais certifiés ; le rôle « Utilisateur Mixte » n'existe plus.
  // Le propriétaire/administrateur est certifié d'office (statut plein).
  let shouldCertify = false;
  if (allUnlocked || (role === 'Auteur' && authorPercent >= 80)) {
    shouldCertify = true;
  }

  return {
    readerPercent,
    authorPercent,
    unlockedReaderCount: rUnlocked,
    unlockedAuthorCount: aUnlocked,
    shouldCertify
  };
}

export interface AchievementEnigma {
  /** L'énigme poétique (toujours montrée, y compris pour les badges cachés). */
  riddle: string;
  /** L'indice d'action concret qui aide à progresser, sans révéler le seuil
   *  exact d'un badge caché. */
  hint: string;
}

/**
 * Construit une « énigme » d'aide pour n'importe quel badge, dérivée du domaine
 * d'accomplissement (lecture, écriture, social…). Conçue pour AIDER le joueur à
 * comprendre comment progresser, tout en préservant le mystère : on ne révèle
 * jamais ici la description réelle ni le seuil chiffré d'un badge verrouillé.
 */
export function getAchievementEnigma(ach: Achievement): AchievementEnigma {
  // Détection sur la description réelle uniquement (le titre est trop bruité :
  // « Bibliothèque », « Archiviste »… induisent en erreur). L'ordre des règles
  // est important : on teste les domaines les plus spécifiques d'abord.
  // Detection sur la description FRANCAISE source (donnee), jamais traduite.
  const text = (ach.sourceDesc ?? ach.realDesc ?? '').toLowerCase();
  const has = (...words: string[]) => words.some((w) => text.includes(w));
  const isAuthor = ach.category === 'author';

  // 1) Favoris (avant « vues » : le libellé contient « lectures favorites »).
  if (has('favori', 'archivist', 'conserv')) {
    return { riddle: enigmaText('favorites.riddle'), hint: enigmaText('favorites.hint') };
  }
  // 2) Assiduité (avant « vues » : « ...lecture durant X jours »).
  if (has('jour', 'journée', 'semaine', 'assidu', 'présent', 'habitude', 'régul', 'rituel', 'consécut')) {
    return { riddle: enigmaText('assiduity.riddle'), hint: enigmaText('assiduity.hint') };
  }
  // 3) Genres / exploration (lecteur : « genres » est aussi un mot de saveur des
  //    récits d'auteur, on réserve donc cette piste à la lecture).
  if (!isAuthor && has('genre', 'horizon', 'thème')) {
    return { riddle: enigmaText('genres.riddle'), hint: enigmaText('genres.hint') };
  }
  // 4) Mots écrits.
  if (has('mot')) {
    return { riddle: enigmaText('words.riddle'), hint: enigmaText('words.hint') };
  }
  // 5) Commentaires.
  if (has('commentaire', 'avis', 'critique', 'encourag', 'débat')) {
    return { riddle: enigmaText('comments.riddle'), hint: enigmaText('comments.hint') };
  }
  // 6) J'aime / appréciation.
  if (has('aime', 'cœur', 'coeur', 'appréci', 'étoile')) {
    return { riddle: enigmaText('likes.riddle'), hint: isAuthor ? enigmaText('likes.hintAuthor') : enigmaText('likes.hint') };
  }
  // 7) Abonnés / suivis.
  if (has('abonné', 'suiv', 'communauté', 'admirateur')) {
    return { riddle: enigmaText('follows.riddle'), hint: isAuthor ? enigmaText('follows.hintAuthor') : enigmaText('follows.hint') };
  }
  // 8) Publication de chapitres (auteur) — avant « création » car « Publier un
  //    chapitre de récit » contient « récit ».
  if (isAuthor && has('publi', 'chapitre')) {
    return { riddle: enigmaText('publish.riddle'), hint: enigmaText('publish.hint') };
  }
  // 9) Création d'histoires (auteur).
  if (isAuthor && has('créer', 'histoire', 'récit', 'roman', 'univers', 'monde', 'série', 'brouillon', 'couverture', 'résumé', 'projet')) {
    return { riddle: enigmaText('create.riddle'), hint: enigmaText('create.hint') };
  }
  // 10) Vues / lectures reçues (surtout côté auteur).
  if (has('vue', 'visite', 'repéré', 'catalogue', 'observé', 'lecteur', 'lecture')) {
    return { riddle: enigmaText('views.riddle'), hint: isAuthor ? enigmaText('views.hintAuthor') : enigmaText('views.hint') };
  }
  // 11) Lecture de chapitres (lecteur).
  if (has('chapitre', 'page', 'lire', 'dévoré', 'tome', 'liseur', 'terminé', 'achevé', 'volume')) {
    return { riddle: enigmaText('read.riddle'), hint: enigmaText('read.hint') };
  }
  return { riddle: enigmaText('default.riddle'), hint: isAuthor ? enigmaText('default.hintAuthor') : enigmaText('default.hint') };
}

/** Stats AUTEUR mesurées sur les œuvres réelles (source de vérité). */
export function realAuthorStats(
  stories: { authorId: string; likes: number; views?: number; reads?: number; chapters: { isPublished: boolean; content?: string; wordCount?: number; views?: number }[] }[],
  userId: string,
): Pick<UserStats, 'storiesCreated' | 'chaptersPublished' | 'likesReceived' | 'viewsReceived' | 'wordsWritten'> {
  const mine = stories.filter((s) => s.authorId === userId);
  const chapters = mine.flatMap((s) => s.chapters.filter((c) => c.isPublished));
  const words = chapters.reduce((sum, c) => sum + chapterWordCount(c), 0);
  return {
    storiesCreated: mine.length,
    chaptersPublished: chapters.length,
    likesReceived: mine.reduce((sum, s) => sum + (Number(s.likes) || 0), 0),
    viewsReceived: mine.reduce((sum, s) => sum + (Number(s.views) || 0), 0),
    wordsWritten: words,
  };
}

/** Les trophées auteur ne se débloquent QUE selon les vraies stats : les
 *  compteurs locaux (gonflés, jamais décroissants) sont plafonnés au réel. */
export function statsWithRealAuthorData(
  stats: UserStats,
  real: ReturnType<typeof realAuthorStats>,
  activity?: AuthorActivityStats | null,
): UserStats {
  return { ...stats, ...real, ...(activity ?? {}) };
}

// ---------------------------------------------------------------------------
// AFFICHAGE TRADUIT. Les generateurs ci-dessus produisent les textes francais
// (donnees source : detection des enigmes, snapshots de vitrine stockes cote
// serveur). L'interface affiche la traduction, resolue par l'id du succes.
// ---------------------------------------------------------------------------

const t = (key: string, options?: Record<string, unknown>): string =>
  String(i18n.t(`achievements:${key}`, options as never));

function enigmaText(key: string): string {
  return t(`enigma.${key}`);
}

interface AchievementI18n {
  titleKey: string;
  descKey: string;
  mysteryTitleKey: string;
  mysteryDescKey: string;
  params: Record<string, string | number>;
}

const roman = (n: number): string => 'I'.repeat(n);

const READER_LEVEL_GROUPS: Array<{ key: string; levels: number[] }> = [
  { key: 'devourer', levels: [10, 30, 50, 100, 200] },
  { key: 'readingTime', levels: [2, 5, 10, 15, 30] },
  { key: 'finished', levels: [1, 2, 3, 5, 8] },
  { key: 'genres', levels: [1, 2, 3, 4, 5] },
  { key: 'followed', levels: [1, 2, 4, 6, 10] },
];

function readerI18n(i: number): AchievementI18n | null {
  if (i < 1 || i > 125) return null;
  const base = { mysteryTitleKey: 'reader.mysteryTitle', mysteryDescKey: 'reader.mysteryDesc' };
  if (i > 100) {
    const group = READER_LEVEL_GROUPS[Math.floor((i - 101) / 5)];
    const sub = ((i - 101) % 5) + 1;
    const k = `reader.${group.key}`;
    return { ...base, titleKey: `${k}.title`, descKey: `${k}.desc`, mysteryDescKey: `${k}.hint`, params: { n: i, level: roman(sub), target: group.levels[sub - 1] } };
  }
  const ranges: Array<[number, string, (i: number) => { level: number; target: number }, boolean]> = [
    [25, 'passionate', (n) => ({ level: n, target: n }), false],
    [45, 'critic', (n) => ({ level: n - 25, target: n - 25 }), false],
    [65, 'stars', (n) => ({ level: n - 45, target: (n - 45) * 2 }), false],
    [75, 'archivist', (n) => ({ level: n - 65, target: n - 65 }), false],
    [90, 'explorer', (n) => ({ level: n - 75, target: (n - 75) * 10 + 25 }), true],
    [100, 'herald', (n) => ({ level: n - 90, target: (n - 90) * 3 + 12 }), true],
  ];
  const [, key, calc, ownHint] = ranges.find(([max]) => i <= max)!;
  const k = `reader.${key}`;
  return { ...base, titleKey: `${k}.title`, descKey: `${k}.desc`, mysteryDescKey: ownHint ? `${k}.hint` : base.mysteryDescKey, params: { n: i, ...calc(i) } };
}

function authorI18n(i: number): AchievementI18n | null {
  if (i < 1 || i > 100) return null;
  return {
    titleKey: `author.titles.a${i}`,
    descKey: `author.descs.a${i}`,
    mysteryTitleKey: 'author.mysteryTitle',
    mysteryDescKey: i <= 60 ? 'author.mysteryDescCommon' : 'author.mysteryDescHidden',
    params: { n: i },
  };
}

function achievementI18n(id: string): AchievementI18n | null {
  const match = /^(reader|author)_(\d+)$/.exec(id);
  if (!match) return null;
  const n = Number(match[2]);
  return match[1] === 'reader' ? readerI18n(n) : authorI18n(n);
}

/** Copie du succes avec titre / descriptions dans la langue active. */
export function localizeAchievement(a: Achievement): Achievement {
  const spec = achievementI18n(a.id);
  if (!spec) return a;
  return {
    ...a,
    sourceDesc: a.sourceDesc ?? a.realDesc,
    title: a.title ? t(spec.titleKey, { ...spec.params, defaultValue: a.title }) : a.title,
    realDesc: a.realDesc ? t(spec.descKey, { ...spec.params, defaultValue: a.realDesc }) : a.realDesc,
    mysteryTitle: t(spec.mysteryTitleKey, { ...spec.params, defaultValue: a.mysteryTitle }),
    mysteryDesc: t(spec.mysteryDescKey, { ...spec.params, defaultValue: a.mysteryDesc }),
  };
}

/** Titre traduit d'apres l'id (vitrine d'un autre membre : snapshot {id,title}). */
export function achievementTitleById(id: string, fallback: string): string {
  const spec = achievementI18n(id);
  return spec ? t(spec.titleKey, { ...spec.params, defaultValue: fallback }) : fallback;
}

/** Date de deblocage lisible dans la langue active (stockee en JJ/MM/AAAA ou ISO). */
export function formatUnlockDate(value?: string | null): string {
  if (!value) return '';
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const date = fr ? new Date(Number(fr[3]), Number(fr[2]) - 1, Number(fr[1])) : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' });
}
