/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import compression from 'compression';
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { prisma } from './src/server/prisma';
import { normalizeSoundtrack } from './src/utils/soundtrack';
import { createUsageGuard } from './src/server/usageGuard';
import { createModeration } from './src/server/moderation';
import { createGoogleTts, normalizeFamily, normalizeGender, normalizeTtsLang, parseMonthlyLimit } from './src/server/googleTts';
import { createPrismaTtsStore, parseCacheMaxBytes } from './src/server/ttsStore';
import { Prisma } from '@prisma/client';
import { normalizeStoryLanguage, isTranslationLanguage, type TranslationLanguage } from './src/utils/storyLanguage';
import { parseStoryLicense, normalizeStoryLicense, licenseAllowsTranslation } from './src/utils/storyLicense';
import { chapterContentHash, splitIntoChunks, preserveEdgeWhitespace, translationSystemPrompt, cleanModelOutput } from './src/server/translation';
import { createDeepLClient, looksLikeHtml, DeepLError } from './src/server/deepl';
import { registerLibraryRoutes } from './src/server/library';
import { isAcceptableBannerUrl } from './src/utils/profileBanner';
import { registerPremiumAudioRoutes, chapterAudioRecipients, LOCAL_AUDIO_ROUTE } from './src/server/premiumAudio';
import { announcementPatch, chaptersBeforeAnnouncementWhere, isLiveAnnouncement, publicAnnouncement } from './src/server/chapterAnnouncements';
import { wrapAsyncRoutes } from './src/server/asyncHandler';
import { registerDawnPackRoutes, PLUME_SYSTEM_ID } from './src/server/dawnPack';
import { registerChatRoutes, hydrateDirectMessages, validateChatShare, olderMessagesCursor, MESSAGE_PAGE_ORDER } from './src/server/chat';
import { messagePreview } from './src/utils/inbox';
import { isEditableChatText, parseChatShare, CHAT_REACTIONS } from './src/utils/chatContent';
import { redis } from './src/server/redis';
import { createAdapter } from '@socket.io/redis-adapter';
import { recommendStories, weightsForDiscovery, explorationRatioForDiscovery } from './src/utils/recommendation';
import {
  otpCodesEqual,
  isValidElevenVoiceId,
  resolveSelfRoleChange,
  applyPrivacyToPublicProfile,
  canListSocial,
  filterPresence,
  canRelayGroupSignal,
  ageInYears,
  resolveInitialRole,
  isSignupCompletionPath,
} from './src/server/securityRules';
import { parseSuggestionPage, rankByTaste } from './src/server/suggestionRules';
import { computeTrendScores, type TrendEvent, type TrendKind } from './src/server/trending';
import { ensureAdminAccount } from './src/server/adminAccount';
import { partitionAddableMembers, otherPartyIds, type AddableContext } from './src/utils/clubMembers';
import { parseDiscovery, normalizeEmailInput, boundedStringList, isApiPath, invalidPreferenceField } from './src/server/inputRules';

// La logique de certification (src/utils/achievements) référence localStorage
// pour les dates de déblocage. Côté serveur, seul le COMPTAGE des accomplissements
// nous intéresse : on fournit donc un stub mémoire avant de l'utiliser. Les dates
// de déblocage absentes n'affectent pas le calcul de `shouldCertify`.
if (typeof (globalThis as any).localStorage === 'undefined') {
  const __store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => (__store.has(k) ? __store.get(k)! : null),
    setItem: (k: string, v: string) => { __store.set(k, String(v)); },
    removeItem: (k: string) => { __store.delete(k); },
    clear: () => { __store.clear(); },
  };
}
import { countAndEvaluateCertification, type UserStats } from './src/utils/achievements';
import { computeAuthorActivityStats, normalizeTimeZone } from './src/server/achievementStats';
import { recordWritingActivity, countWords as countActivityWords, timeZoneFromRequest } from './src/server/writingActivity';
import { levelFromXp } from './src/utils/leveling';
// Assainissement du HTML STOCKE (corps des chapitres) a l'ecriture — defense en
// profondeur cote serveur, pour ne pas dependre du seul rendu client.
import { sanitizeStoredHtml } from './src/utils/htmlSanitize';
import { ChapterStatsCache, chapterStamp, chapterTextStats } from './src/server/chapterStats';

const chapterStatsCache = new ChapterStatsCache();
import { sendPushToUser } from './src/server/push';
import { CHAPTER_READ_PERCENT, mergeFullyRead } from './src/utils/chapterRead';
import { matchNotificationLocale, notificationContent, pushTextFor, renderNotification } from './src/server/notificationTemplates';
// Trophees LEGENDAIRES & SECRETS : logique 100 % serveur (conditions jamais
// exposees au client). Voir src/server/legendary.ts.
import {
  evaluateAndMerge,
  ownerProjection,
  publicProjection,
  migrateUnlocks,
  countHolders,
  adminProjection,
  type UnlockMap,
} from './src/server/legendary';
import { COMMENT_BANNER_IDS } from './src/utils/commentBanners';
import { maskAnonymousAuthor, type AnonymityViewer } from './src/utils/anonymousAuthor';
import { MERCHANT_PACK, DAWN_PACK, SHOP_ITEMS, SHOP_ITEM_BY_ID, EQUIP_SLOTS, isOnSale, packPriceFor, featuredRotation, weekEndsAt, type EquipSlot, type Equipped } from './src/utils/shopCatalog';
import { activeChallenges, challengeProgress, dayKey, weekKey, weekNumber, monthlyChallengeTotal, monthlyUnlocked, STREAK_WEEKS, STREAK_BONUS, LOGIN_CHALLENGE_IDS, type ChallengeDef } from './src/server/challenges';
import { createNextRunScheduler } from './src/server/nextRunScheduler';

// Garde-fou : une promesse rejetée non gérée (ex. erreur Prisma dans un handler
// sans try/catch) ne doit jamais faire planter le process en production.
process.on('unhandledRejection', (reason) => {
  console.error('[PLUME] Unhandled promise rejection:', reason);
});
process.on('uncaughtException', (error) => {
  console.error('[PLUME] Uncaught exception:', error);
});

function parseJsonArray(value: string | null | undefined) {
  try {
    return JSON.parse(value || '[]');
  } catch {
    return [];
  }
}

function roleToPrisma(role: string | undefined | null) {
  if (!role) return 'Lecteur';
  const r = role.toUpperCase();
  if (r === 'AUTEUR' || role === 'Auteur') return 'Auteur';
  // Le rôle « Utilisateur Mixte » a été supprimé : tout résidu est rattaché à Auteur.
  if (r === 'UTILISATEUR_MIXTE' || role === 'Utilisateur Mixte') return 'Auteur';
  if (r === 'ADMINISTRATEUR' || role === 'Administrateur') return 'Administrateur';
  return 'Lecteur';
}

/** Source de vérité unique pour le test « administrateur ». */
function isAdminUser(user: { role?: string | null } | null | undefined): boolean {
  return roleFromPrisma(user?.role) === 'Administrateur';
}

function roleFromPrisma(role: string | undefined | null) {
  if (!role) return 'Lecteur';
  const r = role.toUpperCase();
  if (r === 'AUTEUR' || role === 'Auteur') return 'Auteur';
  // Compatibilité ascendante : un ancien compte « Mixte » est présenté comme Auteur.
  if (r === 'UTILISATEUR_MIXTE' || role === 'Utilisateur Mixte') return 'Auteur';
  if (r === 'ADMINISTRATEUR' || role === 'Administrateur') return 'Administrateur';
  return 'Lecteur';
}

function genderToPrisma(gender: string | undefined | null) {
  if (!gender) return null;
  const g = gender.toUpperCase();
  if (g === 'HOMME' || gender === 'Homme') return 'Homme';
  if (g === 'FEMME' || gender === 'Femme') return 'Femme';
  return null;
}

function genderFromPrisma(gender: string | null | undefined) {
  if (!gender) return undefined;
  const g = gender.toUpperCase();
  if (g === 'HOMME' || gender === 'Homme') return 'Homme';
  if (g === 'FEMME' || gender === 'Femme') return 'Femme';
  return undefined;
}

function storyStatusToPrisma(status: string | undefined) {
  return status === 'Publié' ? 'PUBLIE' as any : 'BROUILLON' as any;
}

function storyStatusFromPrisma(status: string | undefined) {
  return status === 'PUBLIE' ? 'Publié' : 'Brouillon';
}

function ageRatingToPrisma(ageRating: string | undefined) {
  if (ageRating === '12') return 'TWELVE' as any;
  if (ageRating === '16') return 'SIXTEEN' as any;
  if (ageRating === '18') return 'EIGHTEEN' as any;
  return 'ALL' as any;
}

function ageRatingFromPrisma(ageRating: string | undefined) {
  if (ageRating === 'TWELVE') return '12';
  if (ageRating === 'SIXTEEN') return '16';
  if (ageRating === 'EIGHTEEN') return '18';
  return 'all';
}

function validatePassword(password: string): boolean {
  if (typeof password !== 'string') return false;
  return password.length >= 8 && /[a-zA-Z]/.test(password) && /\d/.test(password);
}

// Validation d'une date de naissance : format valide, non future, et 13 ans
// minimum (classification de contenu). Renvoie un message d'erreur si invalide,
// sinon null. Centralisé pour appliquer la MEME règle à l'inscription ET aux
// mises à jour de profil (PUT), qui l'omettait auparavant.
const FAVORITE_GENRES_MAX = 30;
const GENRE_NAME_MAX = 60;
const CUSTOM_STICKERS_MAX = 30;
// Poids TOTAL des stickers perso d'un compte (anti-abus de stockage).
const CUSTOM_STICKERS_TOTAL_MAX = 1_500_000;
// Couverture / banniere de recit : poids maximal (data URL ou lien).
const STORY_IMAGE_MAX = 900_000;

function validateBirthDate(birthDate: unknown): string | null {
  if (typeof birthDate !== 'string' || !birthDate) {
    return 'La date de naissance est requise.';
  }
  const birth = new Date(birthDate);
  if (isNaN(birth.getTime()) || birth >= new Date()) {
    return 'Date de naissance invalide.';
  }
  const ageYears = (Date.now() - birth.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
  if (ageYears < 13) {
    return 'Vous devez avoir au moins 13 ans pour utiliser PLUME.';
  }
  return null;
}

// SECURITE : projection sûre d'un utilisateur embarqué (expéditeur de message,
// participant de conversation…). N'expose JAMAIS passwordHash / email / birthDate
// / flagReason / xpMeta. À utiliser dans les `include` Prisma renvoyés/émis au
// client à la place des inclusions brutes d'utilisateurs (qui fuitent tout).
function readLegendUnlocks(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === 'string') out[k] = v;
  }
  return out;
}

const SAFE_USER_SELECT = {
  id: true,
  username: true,
  avatar: true,
  isVerified: true,
  bio: true,
  commentBanner: true,
} as const;

// includePrivate : n'inclure email/birthDate (données personnelles) que pour
// l'utilisateur lui-même ou un administrateur. Par défaut elles sont masquées
// afin de ne pas fuiter sur les routes publiques (listes, profils d'autrui…).
function serializeUser(user: any, includePrivate = false, viewerId?: string | null) {
  if (!user) return user;
  const followers = Array.isArray(user.followers) ? user.followers.map((f: any) => f.followerId || f.id || f) : [];
  const following = Array.isArray(user.following) ? user.following.map((f: any) => f.followingId || f.id || f) : [];
  const blockedUsers = Array.isArray(user.blockedUsers) ? user.blockedUsers.map((b: any) => b.blockedId || b.id || b) : [];
  // flagReason est un motif de modération : on ne l'expose qu'en mode privé
  // (soi-même / administrateur), jamais sur les profils publics. tokenVersion
  // (révocation de sessions) ne sort JAMAIS du serveur.
  // googleId (sujet OpenID Google) ne doit JAMAIS sortir — identifiant opaque
  // par-utilisateur sans usage client. Retiré comme passwordHash/tokenVersion.
  // legendaryUnlocks n'est jamais expose via l'objet user generique : l'affichage
  // des legendes passe par les endpoints /api/*/legendary (projections filtrees).
  const { passwordHash, email, birthDate, flagReason, xpMeta, tokenVersion, googleId, legendaryUnlocks, ...safeUser } = user;
  const result: any = {
    ...safeUser,
    role: roleFromPrisma(user.role),
    gender: genderFromPrisma(user.gender),
    avatar: user.avatar || '',
    bio: user.bio || '',
    favoriteGenres: parseJsonArray(user.favoriteGenres),
    customStickers: parseJsonArray(user.customStickers),
    followers,
    following,
    blockedUsers,
    signUpDate: user.createdAt ? new Date(user.createdAt).toISOString().split('T')[0] : undefined,
  };
  if (includePrivate) {
    result.email = email;
    result.birthDate = birthDate ? new Date(birthDate).toISOString().split('T')[0] : undefined;
    result.flagReason = flagReason ?? null;
    // Indique si le compte possède déjà un mot de passe (les comptes créés via
    // Google n'en ont pas) → le client propose alors « Créer un mot de passe ».
    result.hasPassword = !!passwordHash;
  } else {
    // Profil vu par un TIERS : on ne révèle ni qui il a bloqué, ni son état de
    // modération/vérification d'e-mail, ni l'historique de ses changements
    // d'identité — données personnelles sans usage légitime côté client.
    result.blockedUsers = [];
    // Stickers perso : utiles au seul proprietaire (jamais renvoyes aux tiers,
    // sinon chaque liste d'utilisateurs transportait des Mo d'images).
    delete result.customStickers;
    delete result.emailVerified;
    delete result.isFlagged;
    delete result.isBanned;
    delete result.usernameChangedAt;
    delete result.emailChangedAt;
    delete result.hasChangedRole;
    delete result.signupCompleted;
    // Sexe masqué aux tiers si l'utilisateur l'a demandé (showGender=false). La
    // préférence doit être une VRAIE frontière serveur : sans ça, le champ
    // `gender` reste lisible via GET /api/users/:id malgré le masquage UI. Pour
    // soi-même / un admin (includePrivate), le sexe reste visible.
    if (user.showGender === false) result.gender = undefined;
  }
  if (!includePrivate && result.role === 'Administrateur') {
    // Statut administrateur masqué aux tiers : exposé comme « Auteur ». Le rôle
    // réel n'est renvoyé qu'en mode privé (l'admin lui-même / endpoints admin),
    // ce qui préserve l'accès au panneau d'administration.
    result.role = 'Auteur';
  }
  // Préférences de confidentialité (abonnés/suivis/amis/palmarès/profil privé)
  // appliquées CÔTÉ SERVEUR pour un tiers, et pas seulement dans l'UI.
  if (!includePrivate && (viewerId == null || viewerId !== user.id)) {
    return applyPrivacyToPublicProfile(result, user, viewerId);
  }
  return result;
}

function serializeChapter(chapter: any) {
  if (!chapter) return chapter;
  return {
    ...chapter,
    // tomeId passe automatiquement via le spread (NULL si hors tome).
    publishDate: chapter.publishedAt ? new Date(chapter.publishedAt).toISOString().split('T')[0] : undefined,
  };
}

function serializeTome(tome: any) {
  if (!tome) return tome;
  return {
    id: tome.id,
    storyId: tome.storyId,
    title: tome.title,
    description: tome.description || '',
    order: tome.order,
  };
}

/** Visiteur NON connecte : ni la liste de qui a aime ni celle des favoris
 *  (seuls les compteurs restent publics). */
function anonymizeStoryLikers<T extends { likedBy?: unknown; favoritedBy?: unknown }>(s: T, requester: unknown): T {
  return requester ? s : { ...s, likedBy: [], favoritedBy: [] };
}

// Lecteur qui recoit l'histoire : sert a cacher l'auteur d'une publication
// anonyme a tout le monde sauf a l'auteur lui-meme et a l'administration.
function anonymityViewer(user: { id?: string | null; role?: string | null } | null | undefined): AnonymityViewer | null {
  return user ? { id: user.id, isAdmin: isAdminUser(user) } : null;
}

function serializeStory(story: any, viewer?: AnonymityViewer | null) {
  if (!story) return story;
  return maskAnonymousAuthor(serializeStoryRaw(story), viewer);
}

function serializeStoryRaw(story: any) {
  if (!story) return story;
  const author = story.author ? serializeUser(story.author) : null;
  // Genres multiples : on renvoie TOUJOURS un tableau non vide (repli sur le
  // genre principal historique si `genres` est vide, pour les œuvres anciennes).
  const genresArr = parseJsonArray(story.genres);
  return {
    ...story,
    tags: parseJsonArray(story.tags),
    genres: genresArr.length ? genresArr : (story.genre ? [story.genre] : []),
    status: storyStatusFromPrisma(story.status),
    ageRating: ageRatingFromPrisma(story.ageRating),
    structure: story.structure === 'tomes' ? 'tomes' : 'chapters',
    // Langue normalisee (code ISO) + accord de l'auteur pour la traduction auto.
    language: normalizeStoryLanguage(story.language),
    allowTranslation: story.allowTranslation !== false,
    isAnonymous: story.isAnonymous === true,
    license: normalizeStoryLicense(story.license),
    publishDate: story.publishedAt ? new Date(story.publishedAt).toISOString().split('T')[0] : undefined,
    chapters: Array.isArray(story.chapters) ? story.chapters.map(serializeChapter) : [],
    // Tomes (optionnels) triés par ordre. Absents => [] => lecture plate.
    tomes: Array.isArray(story.tomes) ? story.tomes.map(serializeTome) : [],
    author,
    authorName: author?.username || story.authorName || '',
    authorAvatar: author?.avatar || story.authorAvatar || '',
    authorVerified: Boolean(author?.isVerified),
    likes: Array.isArray(story.likes) ? story.likes.length : (story.likes ?? 0),
    favoritesCount: Array.isArray(story.favorites) ? story.favorites.length : (story.favoritesCount ?? 0),
    // Identite REELLE des likers/favoriteurs : permet a chaque client (app comme
    // PWA) d'afficher EXACTEMENT le meme total, en fusionnant ces ids partages
    // avec son action optimiste locale — au lieu d'un compteur propre a l'appareil.
    likedBy: Array.isArray(story.likes) ? story.likes.map((l: any) => l.userId).filter(Boolean) : (Array.isArray(story.likedBy) ? story.likedBy : []),
    favoritedBy: Array.isArray(story.favorites) ? story.favorites.map((f: any) => f.userId).filter(Boolean) : (Array.isArray(story.favoritedBy) ? story.favoritedBy : []),
    // Tendance reelle (activite recente, recalculee chaque heure). Absente tant
    // que l'agregation n'a pas tourne : le client garde alors son calcul local.
    trendScore: typeof story.stats?.trendScore === 'number' ? story.stats.trendScore : story.trendScore,
    stats: undefined,
  };
}

function serializeComment(comment: any) {
  if (!comment) return comment;
  const user = comment.user ? serializeUser(comment.user) : null;
  return {
    ...comment,
    username: user?.username || comment.username || '',
    avatar: user?.avatar || comment.avatar || '',
    commentBanner: user?.commentBanner ?? null,
    date: comment.createdAt ? new Date(comment.createdAt).toISOString() : undefined,
    // Liste REELLE des likers (comme pour les récits) : chaque client affiche le
    // même compte et sait si SON cœur est allumé, sur tous les appareils.
    likedBy: Array.isArray(comment.commentLikes) ? comment.commentLikes.map((l: any) => l.userId).filter(Boolean) : (Array.isArray(comment.likedBy) ? comment.likedBy : undefined),
    commentLikes: undefined,
    replies: Array.isArray(comment.replies)
      ? comment.replies.map((reply: any) => {
          const replyUser = reply.user ? serializeUser(reply.user) : null;
          return {
            ...reply,
            username: replyUser?.username || '',
            avatar: replyUser?.avatar || '',
            commentBanner: replyUser?.commentBanner ?? null,
            date: reply.createdAt ? new Date(reply.createdAt).toISOString() : undefined,
          };
        })
      : [],
  };
}

function serializeReactions(reactions: any[], meId?: string) {
  if (!Array.isArray(reactions) || !reactions.length) return [];
  const byEmoji = new Map<string, { emoji: string; count: number; mine: boolean; userIds: string[] }>();
  for (const r of reactions) {
    const e = byEmoji.get(r.emoji) || { emoji: r.emoji, count: 0, mine: false, userIds: [] };
    e.count += 1;
    e.userIds.push(r.userId);
    if (meId && r.userId === meId) e.mine = true;
    byEmoji.set(r.emoji, e);
  }
  return Array.from(byEmoji.values());
}

function serializeGroupMessage(m: any, meId?: string) {
  if (!m) return m;
  return {
    id: m.id,
    groupId: m.groupId,
    senderId: m.senderId,
    senderName: m.sender?.username || '',
    senderAvatar: m.sender?.avatar || '',
    content: m.content,
    replyToId: m.replyToId || null,
    editedAt: m.editedAt ? new Date(m.editedAt).toISOString() : null,
    deletedForEveryone: !!m.deletedForEveryone,
    deletedByAdmin: !!m.deletedByAdmin,
    pinned: !!m.pinned,
    pinnedAt: m.pinnedAt ? new Date(m.pinnedAt).toISOString() : null,
    isAnnouncement: !!m.isAnnouncement,
    reactions: serializeReactions(m.reactions, meId),
    date: m.createdAt ? new Date(m.createdAt).toISOString() : new Date().toISOString(),
  };
}

// Hierarchie des roles de groupe.
// Contenu « média » d'un message de club (contrôle identique envoi / édition).
function isGroupMediaContent(content: string): boolean {
  return /^\[(img|🎙️|sticker|video|file)/i.test(content) || content.startsWith('[Image]') || !!parseChatShare(content);
}
const GROUP_ROLE_RANK: Record<string, number> = { owner: 3, admin: 2, moderator: 1, member: 0 };
function groupRoleRank(role?: string): number { return GROUP_ROLE_RANK[role || 'member'] ?? 0; }

function serializeMembership(gm: any) {
  if (!gm) return gm;
  return {
    userId: gm.userId,
    role: gm.role || 'member',
    status: gm.status || 'active',
    joinedAt: gm.joinedAt ? new Date(gm.joinedAt).toISOString() : undefined,
    username: gm.user?.username || '',
    avatar: gm.user?.avatar || '',
    isVerified: !!gm.user?.isVerified,
  };
}

function serializeGroup(group: any) {
  if (!group) return group;
  const last = Array.isArray(group.messages) && group.messages.length ? group.messages[0] : null;
  const roster = Array.isArray(group.memberships) ? group.memberships.map(serializeMembership) : undefined;
  return {
    id: group.id,
    name: group.name,
    description: group.description || '',
    avatar: group.avatar || undefined,
    storyId: group.storyId || undefined,
    creatorId: group.creatorId,
    members: Array.isArray(group.members) ? group.members.map((m: any) => m.id || m) : [],
    // Parametres.
    visibility: group.visibility || 'private',
    whoCanEditInfo: group.whoCanEditInfo || 'admins',
    messagePermission: group.messagePermission || 'all',
    allowReactions: group.allowReactions !== false,
    allowMedia: group.allowMedia !== false,
    requireApproval: !!group.requireApproval,
    inviteCode: group.inviteCode || undefined,
    inviteEnabled: group.inviteEnabled !== false,
    // Roster (roles/statuts) si charge.
    roster,
    lastMessage: last ? last.content : undefined,
    lastMessageDate: last?.createdAt ? new Date(last.createdAt).toISOString() : undefined,
    createdAt: group.createdAt ? new Date(group.createdAt).toISOString() : undefined,
    updatedAt: group.updatedAt ? new Date(group.updatedAt).toISOString() : undefined,
  };
}

// Message d'erreur OTP volontairement générique : ne révèle ni l'existence du
// code, ni s'il est expiré/incorrect (réduit les oracles de brute-force).
const OTP_GENERIC_ERROR = 'Code OTP invalide ou expiré.';
const OTP_MAX_ATTEMPTS = 5;

// Génère un code OTP à 6 chiffres avec une source cryptographiquement sûre
// (crypto.randomInt), contrairement à Math.random() qui est prévisible.
function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

// Vérifie un code OTP pour un e-mail. Incrémente un compteur de tentatives et
// invalide le code au-delà de OTP_MAX_ATTEMPTS (anti brute-force par e-mail).
// `consume` supprime le code en cas de succès (usage unique) ; on le met à false
// pour une simple pré-vérification.
async function checkOtp(
  email: string,
  code: string,
  consume: boolean
): Promise<{ ok: boolean; status: number; error: string }> {
  const rec = await prisma.otp.findUnique({ where: { email } });
  if (!rec) return { ok: false, status: 400, error: OTP_GENERIC_ERROR };
  if (rec.expiresAt.getTime() < Date.now()) {
    await prisma.otp.delete({ where: { email } }).catch(() => {});
    return { ok: false, status: 400, error: OTP_GENERIC_ERROR };
  }
  // Incrément ATOMIQUE avant comparaison : des requêtes parallèles ne peuvent
  // plus toutes lire `attempts = 0` et dépasser OTP_MAX_ATTEMPTS.
  const bumped = await prisma.otp
    .update({ where: { email }, data: { attempts: { increment: 1 } }, select: { attempts: true } })
    .catch(() => null);
  if (!bumped) return { ok: false, status: 400, error: OTP_GENERIC_ERROR };
  const tooMany = { ok: false, status: 429, error: 'Trop de tentatives. Veuillez demander un nouveau code.' };
  if (bumped.attempts > OTP_MAX_ATTEMPTS) {
    await prisma.otp.delete({ where: { email } }).catch(() => {});
    return tooMany;
  }
  // Espaces eventuels d'un copier-coller (le mail affiche le code espace).
  const cleanCode = typeof code === 'string' ? code.replace(/\s/g, '') : code;
  if (!otpCodesEqual(rec.code, cleanCode)) {
    if (bumped.attempts >= OTP_MAX_ATTEMPTS) {
      await prisma.otp.delete({ where: { email } }).catch(() => {});
      return tooMany;
    }
    return { ok: false, status: 400, error: OTP_GENERIC_ERROR };
  }
  if (consume) await prisma.otp.delete({ where: { email } }).catch(() => {});
  // Pré-vérification réussie : cette tentative valide n'est pas décomptée.
  else await prisma.otp.update({ where: { email }, data: { attempts: { decrement: 1 } } }).catch(() => {});
  return { ok: true, status: 200, error: '' };
}

// Valide qu'un tomeId (optionnel) appartient bien à CE récit avant de l'affecter
// à un chapitre. Renvoie l'id validé, ou null (chapitre hors tome). Empêche
// d'assigner un chapitre au tome d'une autre œuvre.
async function resolveTomeId(tomeId: unknown, storyId: string): Promise<string | null> {
  if (typeof tomeId !== 'string' || !tomeId) return null;
  const tome = await prisma.tome.findFirst({ where: { id: tomeId, storyId }, select: { id: true } }).catch(() => null);
  return tome ? tome.id : null;
}

// Seuil de signalements distincts à partir duquel un compte est automatiquement
// marqué pour modération (évite qu'un seul utilisateur puisse flaguer autrui).
const REPORT_FLAG_THRESHOLD = 3;

// Nom d'utilisateur : 3 à 30 caractères, sans retour à la ligne ni caractère de
// contrôle (affiché partout dans l'app et dans les notifications push).
function validateUsername(username: unknown): boolean {
  if (typeof username !== 'string') return false;
  const u = username.trim();
  if (u.length < 3 || u.length > 30) return false;
  if (/[\u0000-\u001F\u007F]/.test(u)) return false;
  return true;
}

// ── Connexion « Continuer avec Google » (OAuth 2.0 / OpenID Connect) ──
// On accepte les ID tokens dont l'audience est l'un des client IDs autorisés :
// Web (principal), Android et iOS. Les plateformes natives présentent un token
// dont l'`aud` peut être leur propre client id OU le Web Client ID (serverClientId).
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_IDS = (process.env.GOOGLE_CLIENT_IDS || GOOGLE_CLIENT_ID)
  .split(',').map((s) => s.trim()).filter(Boolean);
const googleClient = new OAuth2Client();

// Vérifie l'ID token Google (signature + audience + expiration) et renvoie le
// payload OpenID (sub, email, name, picture…). Lève une erreur si invalide.
async function verifyGoogleIdToken(idToken: string) {
  const ticket = await googleClient.verifyIdToken({ idToken, audience: GOOGLE_CLIENT_IDS });
  return ticket.getPayload();
}

// Génère un nom d'utilisateur UNIQUE à partir du nom/e-mail Google (les comptes
// Google n'ont pas de pseudo). 3–30 caractères, suffixe numérique si collision.
async function uniqueUsernameFrom(base: string): Promise<string> {
  let root = (base || 'Plume').normalize('NFKD').replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  if (root.length < 3) root = 'Plume';
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = attempt === 0 ? root : `${root.slice(0, 20)} ${Math.floor(1000 + Math.random() * 9000)}`;
    const exists = await prisma.user.findFirst({ where: { username: { equals: candidate, mode: 'insensitive' } }, select: { id: true } });
    if (!exists) return candidate;
  }
  return `${root.slice(0, 18)} ${Date.now().toString().slice(-6)}`;
}

// Suppression EXHAUSTIVE d'un compte, indépendante de l'état des cascades en
// base : on efface explicitement toutes les données rattachées à l'utilisateur
// dans une transaction, puis l'utilisateur. Utilisé en repli si le delete
// direct échoue sur une contrainte de clé étrangère (cascade manquante côté DB).
async function deleteUserEverything(uid: string): Promise<void> {
  await prisma.$transaction([
    prisma.commentLike.deleteMany({ where: { userId: uid } }),
    prisma.commentReply.deleteMany({ where: { userId: uid } }),
    prisma.comment.deleteMany({ where: { userId: uid } }),
    prisma.storyLike.deleteMany({ where: { userId: uid } }),
    prisma.chapterLike.deleteMany({ where: { userId: uid } }),
    prisma.storyRating.deleteMany({ where: { userId: uid } }),
    prisma.favorite.deleteMany({ where: { userId: uid } }),
    prisma.readingProgress.deleteMany({ where: { userId: uid } }),
    prisma.readingListEntry.deleteMany({ where: { userId: uid } }),
    prisma.chapterRead.deleteMany({ where: { userId: uid } }),
    prisma.savedQuote.deleteMany({ where: { userId: uid } }),
    prisma.passageNote.deleteMany({ where: { userId: uid } }),
    prisma.passageLike.deleteMany({ where: { userId: uid } }),
    prisma.readingHistory.deleteMany({ where: { userId: uid } }),
    prisma.notification.deleteMany({ where: { userId: uid } }),
    // Jetons push (donnée personnelle liée à l'appareil) : colonne userId sans
    // relation FK, donc jamais supprimée par la cascade — à nettoyer ici (RGPD).
    prisma.deviceToken.deleteMany({ where: { userId: uid } }),
    prisma.groupMessageReaction.deleteMany({ where: { userId: uid } }),
    prisma.groupRead.deleteMany({ where: { userId: uid } }),
    prisma.groupMember.deleteMany({ where: { userId: uid } }),
    prisma.groupMessage.deleteMany({ where: { senderId: uid } }),
    prisma.message.deleteMany({ where: { senderId: uid } }),
    prisma.report.deleteMany({ where: { OR: [{ reporterId: uid }, { reportedId: uid }] } }),
    prisma.blockedUser.deleteMany({ where: { OR: [{ blockerId: uid }, { blockedId: uid }] } }),
    prisma.friendship.deleteMany({ where: { OR: [{ requesterId: uid }, { receiverId: uid }] } }),
    prisma.follow.deleteMany({ where: { OR: [{ followerId: uid }, { followingId: uid }] } }),
    // Groupes ENCORE possédés (vides, non transférés) et leurs œuvres.
    prisma.readingGroup.deleteMany({ where: { creatorId: uid } }),
    prisma.story.deleteMany({ where: { authorId: uid } }),
    prisma.user.delete({ where: { id: uid } }),
  ]);
}

// Plafond des champs image transmis en texte (URL ou data URI base64) : évite
// de stocker des dizaines de Mo en base et de les resservir à tous les clients.
const IMAGE_FIELD_MAX = 2_000_000; // ~2 Mo
/** Garde les elements dans l'ordre tant que le poids cumule reste sous `max`. */
function capTotalSize(list: string[], max: number): string[] {
  const out: string[] = [];
  let total = 0;
  for (const item of list) {
    total += item.length;
    if (total > max) break;
    out.push(item);
  }
  return out;
}

// Vrai s'il existe un blocage dans un sens ou l'autre entre deux utilisateurs.
async function blockExistsBetween(aId: string | undefined, bId: string | undefined): Promise<boolean> {
  if (!aId || !bId || aId === bId) return false;
  const found = await prisma.blockedUser.findFirst({
    where: {
      OR: [
        { blockerId: aId, blockedId: bId },
        { blockerId: bId, blockedId: aId },
      ],
    },
    select: { id: true },
  });
  return Boolean(found);
}

// Amis ? (relation Friendship ACCEPTED dans un sens ou l'autre). Sert au
// systeme de demandes de message : entre amis, aucune limite d'envoi.
async function areFriends(aId: string | undefined, bId: string | undefined): Promise<boolean> {
  if (!aId || !bId || aId === bId) return false;
  const found = await prisma.friendship.findFirst({
    where: {
      status: 'ACCEPTED',
      OR: [
        { requesterId: aId, receiverId: bId },
        { requesterId: bId, receiverId: aId },
      ],
    },
    select: { id: true },
  });
  return Boolean(found);
}

// Deux personnes devenues amies : leurs demandes de message encore en attente
// (ou declinees) n'ont plus lieu d'etre, la conversation passe en ACCEPTED.
async function clearMessageRequestsBetween(aId: string, bId: string): Promise<string[]> {
  if (!aId || !bId || aId === bId) return [];
  const convs = await prisma.conversation.findMany({
    where: {
      requestStatus: { in: ['PENDING', 'REJECTED'] },
      AND: [{ participants: { some: { id: aId } } }, { participants: { some: { id: bId } } }],
    },
    select: { id: true, _count: { select: { participants: true } } },
  });
  const ids = convs.filter((c) => c._count.participants === 2).map((c) => c.id);
  if (ids.length) await prisma.conversation.updateMany({ where: { id: { in: ids } }, data: { requestStatus: 'ACCEPTED' } });
  return ids;
}

// Contexte d'ajout de membres à un club : amis ACCEPTED, blocages (2 sens) et
// comptes bannis parmi les ids demandés. Un admin plateforme voit tous les ids
// demandés comme « amis » (seuls bannis/blocages restent exclus).
async function addableMemberContext(userId: string, requested: unknown[], bypassFriendship = false): Promise<AddableContext> {
  const ids = requested.filter((v): v is string => typeof v === 'string');
  const [friendships, blocks, banned] = await Promise.all([
    bypassFriendship
      ? Promise.resolve([] as { requesterId: string; receiverId: string }[])
      : prisma.friendship.findMany({
          where: { status: 'ACCEPTED', OR: [{ requesterId: userId }, { receiverId: userId }] },
          select: { requesterId: true, receiverId: true },
        }),
    prisma.blockedUser.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    }),
    prisma.user.findMany({ where: { id: { in: ids }, isBanned: true }, select: { id: true } }),
  ]);
  return {
    selfId: userId,
    friendIds: bypassFriendship ? new Set(ids) : otherPartyIds(friendships, userId, 'requesterId', 'receiverId'),
    blockedIds: otherPartyIds(blocks, userId, 'blockerId', 'blockedId'),
    bannedIds: new Set(banned.map((u) => u.id)),
  };
}

// Ensemble des AMIS d'un utilisateur = MEME definition que le client :
// abonnement MUTUEL ∪ amitiés ACCEPTED. Sert a n'autoriser l'invitation dans un
// groupe de lecture qu'a ses amis (et pas a n'importe qui sur la plateforme).
async function friendIdSetOf(userId: string): Promise<Set<string>> {
  const [outFollows, inFollows, friendships] = await Promise.all([
    prisma.follow.findMany({ where: { followerId: userId }, select: { followingId: true } }),
    prisma.follow.findMany({ where: { followingId: userId }, select: { followerId: true } }),
    prisma.friendship.findMany({
      where: { status: 'ACCEPTED', OR: [{ requesterId: userId }, { receiverId: userId }] },
      select: { requesterId: true, receiverId: true },
    }),
  ]);
  const following = new Set(outFollows.map((f) => f.followingId));
  const mutual = inFollows.map((f) => f.followerId).filter((id) => following.has(id));
  const set = new Set<string>(mutual);
  for (const f of friendships) set.add(f.requesterId === userId ? f.receiverId : f.requesterId);
  set.delete(userId);
  return set;
}

// Nombre de messages qu'un initiateur peut envoyer a une personne non amie
// tant que celle-ci n'a pas accepte la conversation (facon TikTok).
const MESSAGE_REQUEST_LIMIT = 3;

// ------- Assistant d'ecriture IA (DeepSeek, repli Gemini) -------
// Fournisseur PRIORITAIRE : DeepSeek (API compatible OpenAI) si DEEPSEEK_API_KEY
// est definie. A defaut, repli sur Gemini si GEMINI_API_KEY est definie. Si
// aucune cle : l'endpoint renvoie 503 {unavailable:true} et le client bascule
// sur le moteur d'ecriture local (hors-ligne).
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || '';
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
// « gemini-flash-latest » suit toujours le modèle Flash courant (les versions
// figées comme gemini-2.0-flash sont retirées par Google et renvoient 404).
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';
const GEMINI_FALLBACK_MODEL = 'gemini-flash-latest';
const AI_PROVIDER: 'deepseek' | 'gemini' | 'none' = DEEPSEEK_API_KEY ? 'deepseek' : (GEMINI_API_KEY ? 'gemini' : 'none');
const AI_CONFIGURED = AI_PROVIDER !== 'none';
// Fonctions IA payantes : DESACTIVEES par defaut. Activees seulement si la
// variable vaut exactement 'true' ET qu'un fournisseur IA est configure.
const aiFlag = (name: string): boolean => AI_CONFIGURED && process.env[name] === 'true';
const AI_ASSIST_ENABLED = aiFlag('AI_ASSIST_ENABLED');
const AI_TRANSLATION_ENABLED = aiFlag('AI_TRANSLATION_ENABLED');
const AI_RECO_ENABLED = aiFlag('AI_RECO_ENABLED');
// Voix serveur (ElevenLabs, Google, narrateurs premium) : VERROUILLEES par
// defaut. Seule la valeur exacte 'true' les reactive (cf. docs/VOIX.md).
const SERVER_VOICES_ENABLED = process.env.SERVER_VOICES_ENABLED === 'true';
// Appels audio (1-1 et clubs) : DESACTIVES par defaut (CALLS_ENABLED=true pour les rouvrir).
const CALLS_ENABLED = process.env.CALLS_ENABLED === 'true';
const SERVER_VOICES_DISABLED_BODY = Object.freeze({ error: 'Voix serveur désactivées pour le moment.', unavailable: true, disabled: true });
// Traduction par DeepL (prioritaire) : active des que la cle est definie,
// meme si la traduction par IA est desactivee.
const deepl = createDeepLClient(process.env.DEEPL_API_KEY);
const AI_TRANSLATION_READY = AI_TRANSLATION_ENABLED && AI_CONFIGURED;
const TRANSLATION_ENABLED = deepl.configured || AI_TRANSLATION_ENABLED;
const AI_DISABLED_BODY = (error: string) => ({ error, unavailable: true, disabled: true });
const AI_MODEL = AI_PROVIDER === 'deepseek' ? DEEPSEEK_MODEL : GEMINI_MODEL;

// Appel IA unifie. Renvoie le texte genere (chaine). Leve en cas d'erreur.
async function callAI(systemPrompt: string, userText: string, maxTokens = 1024, timeoutMs = 22000): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    // ── DeepSeek ──
    // 1) Responses API (format OpenAI « responses » : instructions + input,
    //    texte lu dans output_text). 2) Repli sur /chat/completions si le
    //    modele/endpoint ne l'accepte pas (404/400) — les deux restent servis.
    if (AI_PROVIDER === 'deepseek') {
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${DEEPSEEK_API_KEY}` };
      const rr = await fetch('https://api.deepseek.com/responses', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: DEEPSEEK_MODEL,
          instructions: systemPrompt,
          input: userText,
          temperature: 0.7,
          max_output_tokens: maxTokens,
        }),
        signal: ctrl.signal,
      });
      if (rr.ok) {
        const d: any = await rr.json();
        // output_text quand il est fourni ; sinon on reconstruit depuis output[].
        const direct = typeof d?.output_text === 'string' ? d.output_text : '';
        if (direct.trim()) return direct.trim();
        const parts: string[] = [];
        for (const item of (Array.isArray(d?.output) ? d.output : [])) {
          for (const c of (Array.isArray(item?.content) ? item.content : [])) {
            if (typeof c?.text === 'string') parts.push(c.text);
          }
        }
        const joined = parts.join('').trim();
        if (joined) return joined;
      }
      // Repli : API de chat classique (compatible OpenAI).
      const rc = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: DEEPSEEK_MODEL,
          temperature: 0.7,
          max_tokens: maxTokens,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userText },
          ],
        }),
        signal: ctrl.signal,
      });
      if (!rc.ok) {
        const body = await rc.text().catch(() => '');
        throw new Error(`DeepSeek ${rc.status}: ${body.slice(0, 300)}`);
      }
      const data: any = await rc.json();
      return String(data?.choices?.[0]?.message?.content || '').trim();
    }
    // ── Repli Gemini ──
    const geminiCall = (model: string) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userText }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: maxTokens },
      }),
      signal: ctrl.signal,
    });
    let r = await geminiCall(GEMINI_MODEL);
    // Modèle retiré/inconnu (404) : repli automatique sur le Flash courant.
    if (r.status === 404 && GEMINI_MODEL !== GEMINI_FALLBACK_MODEL) r = await geminiCall(GEMINI_FALLBACK_MODEL);
    if (!r.ok) {
      const body = await r.text().catch(() => '');
      throw new Error(`Gemini ${r.status}: ${body.slice(0, 300)}`);
    }
    const data: any = await r.json();
    const text: string = (data?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
    return text.trim();
  } finally {
    clearTimeout(timer);
  }
}
// Alias de compatibilite (anciens appels).
const callGemini = callAI;

// Consignes systeme par mode : le francais litteraire, sans meta-bavardage.
const AI_PROMPTS: Record<string, { sys: string; max: number }> = {
  title: {
    sys: "Tu es un editeur litteraire francophone. A partir de l'extrait de chapitre fourni, propose EXACTEMENT 5 titres de chapitre en francais, evocateurs et fideles au contenu. Un titre par ligne, sans numerotation, sans guillemets, sans commentaire.",
    max: 256,
  },
  rewrite: {
    sys: "Tu es un correcteur-relecteur litteraire francophone. Reecris le texte fourni en ameliorant le style, la fluidite et la grammaire, SANS changer le sens, les evenements ni le point de vue, et en conservant la langue francaise. Ne rajoute aucun commentaire : renvoie UNIQUEMENT le texte reecrit.",
    max: 2048,
  },
  summary: {
    sys: "Tu es un assistant d'ecriture francophone. Redige un resume clair et concis (3 a 5 phrases) de l'extrait fourni, en francais, a la 3e personne. Renvoie uniquement le resume, sans titre ni commentaire.",
    max: 512,
  },
  analyze: {
    sys: "Tu es un professeur d'ecriture creative francophone. Analyse l'extrait fourni et donne un retour constructif en francais sous forme de 4 a 6 puces courtes (points forts, points faibles, repetitions, rythme, conseils concrets). Renvoie uniquement les puces (chaque ligne commence par '- ').",
    max: 768,
  },
  paragraphs: {
    sys: "Tu reçois un texte en francais. Renvoie EXACTEMENT le meme texte, sans changer, ajouter ni supprimer le moindre mot ou signe de ponctuation, mais decoupe en paragraphes coherents : une LIGNE VIDE entre chaque paragraphe. Ne fais RIEN d'autre que d'inserer des sauts de paragraphe.",
    max: 4096,
  },
  typo: {
    sys: "Corrige UNIQUEMENT la typographie francaise du texte : espaces multiples, espaces insecables avant ; : ! ? et avant/apres les guillemets francais, apostrophes typographiques, points de suspension (…), majuscule en debut de phrase. Ne change AUCUN mot, ni le sens, ni l'ordre des phrases. Renvoie uniquement le texte corrige, sans commentaire.",
    max: 4096,
  },
};

// Détermine si `requesterId` a le droit de commenter une histoire selon le
// réglage « Qui peut commenter » de l'auteur et l'état de blocage. L'auteur peut
// toujours commenter ses propres histoires.
async function ensureCanComment(
  requesterId: string,
  authorId: string | undefined,
  whoCanComment: string | null | undefined
): Promise<{ ok: boolean; error?: string }> {
  if (!authorId || requesterId === authorId) return { ok: true };
  if (await blockExistsBetween(requesterId, authorId)) {
    return { ok: false, error: 'Action impossible : un blocage est actif.' };
  }
  if (whoCanComment === 'none') {
    return { ok: false, error: 'L’auteur a désactivé les commentaires sur cette histoire.' };
  }
  if (whoCanComment === 'followers') {
    const follow = await prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: requesterId, followingId: authorId } },
    }).catch(() => null);
    if (!follow) return { ok: false, error: 'Seuls les abonnés de l’auteur peuvent commenter.' };
  }
  return { ok: true };
}

// Masque les chapitres non publiés d'une histoire pour quiconque n'en est ni
// l'auteur ni administrateur (les brouillons ne doivent pas fuiter).
// Chapitres non publies : visibles par leur seul auteur dans l'appli (un
// administrateur lit comme un lecteur ; la moderation a ses propres routes).
function filterDraftChapters(story: any, requesterId: string | undefined, _isAdmin?: boolean) {
  if (!story) return story;
  if (requesterId && story.authorId === requesterId) return story;
  return { ...story, chapters: Array.isArray(story.chapters) ? story.chapters.filter((c: any) => c.isPublished) : story.chapters };
}

// Pagination opt-in : sans paramètre `limit`, le comportement reste inchangé
// (liste complète). Avec `?limit=N&page=P`, on renvoie la tranche correspondante.
function parsePagination(req: any): { take?: number; skip?: number } {
  if (req.query.limit === undefined) return {};
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit), 10) || 0));
  if (!limit) return {};
  const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
  return { take: limit, skip: (page - 1) * limit };
}

// Listes sociales (abonnés, suivis, likes) : paginées si ?limit, sinon bornées.
const SOCIAL_LIST_MAX = 500;
function socialListPage(req: any): { take: number; skip?: number } {
  const p = parsePagination(req);
  return { take: p.take ?? SOCIAL_LIST_MAX, skip: p.skip };
}

function countWords(text: string | null | undefined): number {
  if (!text) return 0;
  const t = String(text).trim();
  if (!t) return 0;
  return t.split(/\s+/).length;
}

// Calcule les statistiques d'auteur d'un utilisateur À PARTIR DE LA BASE
// (sources de vérité), pour évaluer la certification sans faire confiance au
// client. Les champs lecteur ne sont pas pertinents pour la certification auteur.
async function computeAuthorStats(userId: string, timeZone: string = 'UTC'): Promise<UserStats> {
  const stories = await prisma.story.findMany({
    where: { authorId: userId },
    select: { views: true, createdAt: true, _count: { select: { likes: true } } },
  });
  const storiesCreated = stories.length;
  const viewsReceived = stories.reduce((s, st) => s + (st.views || 0), 0);
  const likesReceived = stories.reduce((s, st) => s + (st._count?.likes || 0), 0);

  const chapters = await prisma.chapter.findMany({
    where: { story: { authorId: userId }, isPublished: true },
    select: { content: true, createdAt: true, updatedAt: true },
  });
  const chaptersPublished = chapters.length;
  const wordsWritten = chapters.reduce((s, c) => s + countWords(c.content), 0);

  // activeDays : approximation autoritative = nombre de jours distincts d'activité
  // d'écriture (création d'histoires + publication/mise à jour de chapitres).
  const days = new Set<string>();
  for (const st of stories) days.add(new Date(st.createdAt).toISOString().slice(0, 10));
  for (const c of chapters) {
    days.add(new Date(c.createdAt).toISOString().slice(0, 10));
    days.add(new Date(c.updatedAt).toISOString().slice(0, 10));
  }

  return {
    chaptersRead: 0,
    commentsPosted: 0,
    likesGiven: 0,
    favoritesAdded: 0,
    activeDays: days.size,
    completedReadCycles: 0,
    wordsWritten,
    storiesCreated,
    chaptersPublished,
    viewsReceived,
    likesReceived,
    decorChanges: 0,
    genresReadCount: 0,
    authorsFollowedCount: 0,
    ...(await computeAuthorActivityStats(prisma, userId, timeZone)),
  };
}

// Recalcule et persiste isVerified depuis des données autoritatives. Seuls les
// auteurs atteignant le seuil sont certifiés ; tout autre rôle est décertifié.
// `isVerified` n'est donc jamais piloté par le client.
async function recomputeCertification(userId: string): Promise<void> {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, isVerified: true } });
    if (!user) return;
    const role = roleFromPrisma(user.role);
    let shouldBeVerified = false;
    if (role === 'Administrateur') {
      // Le propriétaire/administrateur est certifié d'office (statut plein).
      shouldBeVerified = true;
    } else if (role === 'Auteur') {
      const stats = await computeAuthorStats(userId);
      shouldBeVerified = countAndEvaluateCertification('Auteur', stats, userId).shouldCertify;
    }
    if (user.isVerified !== shouldBeVerified) {
      await prisma.user.update({ where: { id: userId }, data: { isVerified: shouldBeVerified } });
    }
  } catch (error) {
    console.error('[CERT] Échec du recalcul de certification:', error);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// MOTEUR DE RECOMMANDATION — Phase 1 : agrégation StoryStats.
// Recalcule, pour chaque récit publié, un score de QUALITÉ DE LECTURE (0..1)
// dominé par la rétention réelle (complétion + temps de lecture), à partir du
// journal ReadingEvent. Best-effort, jamais bloquant. Lu ensuite par /api/feed.
// ═══════════════════════════════════════════════════════════════════════════

// Borne basse de l'intervalle de Wilson (95 %) : une complétion de 9/10 est
// prometteuse mais incertaine ; Wilson la note prudemment tant que n est petit,
// ce qui neutralise le « coup de chance » ET les faux lecteurs en petit volume.
function wilsonLowerBound(pos: number, n: number): number {
  if (n <= 0) return 0;
  const z = 1.96;
  const phat = pos / n;
  const denom = 1 + (z * z) / n;
  const centre = phat + (z * z) / (2 * n);
  const margin = z * Math.sqrt((phat * (1 - phat) + (z * z) / (4 * n)) / n);
  return Math.max(0, (centre - margin) / denom);
}

// Nombre minimal de lecteurs distincts pour FAIRE CONFIANCE à la rétention.
// En dessous, /api/feed ignore storyScore et garde le classement historique.
const RECO_MIN_STARTERS = 5;

async function aggregateStoryStats(): Promise<number> {
  const WINDOW_MS = 60 * 86_400_000;   // fenêtre d'analyse : 60 jours
  const since = new Date(Date.now() - WINDOW_MS);
  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000);

  // Récits publiés + compteurs d'engagement existants (une requête).
  const stories = await prisma.story.findMany({
    where: { status: 'PUBLIE' },
    select: {
      id: true, reads: true, rating: true, authorId: true, chapterLikes: true,
      chapters: { select: { publishedAt: true } },
      _count: { select: { likes: true, favorites: true, comments: true } },
    },
    take: 5000,
  });
  if (!stories.length) return 0;
  const storyIds = new Set(stories.map((s) => s.id));

  // Événements de lecture sur la fenêtre (bornés). On dédoublonne les lecteurs
  // par récit en mémoire (pas de count-distinct simple en Prisma).
  const events = await prisma.readingEvent.findMany({
    where: { createdAt: { gte: since }, type: { in: ['read_start', 'complete', 'read_end'] } },
    select: { storyId: true, userId: true, type: true, payload: true, createdAt: true, trustAtTime: true },
    take: 200_000,
  });

  // TENDANCES REELLES : activite des 14 derniers jours (lectures de chapitre,
  // j'aime, favoris, commentaires), ponderee par la confiance anti-fraude.
  const trendSince = new Date(Date.now() - 14 * 86_400_000);
  const recentWhere = { createdAt: { gte: trendSince } };
  const recentSelect = { storyId: true, userId: true, createdAt: true } as const;
  const [chapterReads, chapterLikes, storyLikes, favorites, comments] = await Promise.all([
    prisma.chapterRead.findMany({ where: recentWhere, select: recentSelect, take: 200_000 }),
    prisma.chapterLike.findMany({ where: recentWhere, select: recentSelect, take: 100_000 }),
    prisma.storyLike.findMany({ where: recentWhere, select: recentSelect, take: 100_000 }),
    prisma.favorite.findMany({ where: recentWhere, select: recentSelect, take: 100_000 }),
    prisma.comment.findMany({ where: recentWhere, select: recentSelect, take: 100_000 }),
  ]);
  const trendUsers = new Set<string>();
  [chapterReads, chapterLikes, storyLikes, favorites, comments].forEach((rows) => rows.forEach((r) => trendUsers.add(r.userId)));
  const trustRows = trendUsers.size
    ? await prisma.trustScore.findMany({ where: { userId: { in: Array.from(trendUsers) } }, select: { userId: true, score: true } })
    : [];
  const trustOf = new Map(trustRows.map((r) => [r.userId, r.score]));
  const trendEvents: TrendEvent[] = [];
  const pushRows = (rows: { storyId: string; userId: string; createdAt: Date }[], kind: TrendKind) => {
    for (const r of rows) trendEvents.push({ storyId: r.storyId, userId: r.userId, kind, at: r.createdAt, trust: trustOf.get(r.userId) ?? 1 });
  };
  pushRows(chapterReads, 'read');
  pushRows(chapterLikes, 'chapterLike');
  pushRows(storyLikes, 'storyLike');
  pushRows(favorites, 'favorite');
  pushRows(comments, 'comment');
  for (const e of events) {
    if (e.type === 'read_start' && e.createdAt >= trendSince) {
      trendEvents.push({ storyId: e.storyId, userId: e.userId, kind: 'read', at: e.createdAt, trust: e.trustAtTime ?? 1 });
    }
  }
  const trendScores = computeTrendScores(
    stories.map((s) => ({ id: s.id, authorId: s.authorId, chapterPublishedAt: s.chapters.map((c) => c.publishedAt) })),
    trendEvents,
  );

  const starters = new Map<string, Set<string>>();
  const finishers = new Map<string, Set<string>>();
  const dwellSum = new Map<string, number>();
  const dwellCount = new Map<string, number>();
  const velocity = new Map<string, number>();
  const add = (m: Map<string, Set<string>>, sid: string, uid: string) => {
    if (!m.has(sid)) m.set(sid, new Set());
    m.get(sid)!.add(uid);
  };
  for (const e of events) {
    if (!storyIds.has(e.storyId)) continue;
    if (e.type === 'read_start') {
      add(starters, e.storyId, e.userId);
      if (e.createdAt >= sevenDaysAgo) velocity.set(e.storyId, (velocity.get(e.storyId) || 0) + 1);
    } else if (e.type === 'complete') {
      add(finishers, e.storyId, e.userId);
    } else if (e.type === 'read_end') {
      const p: any = e.payload;
      const d = p && typeof p.dwellMs === 'number' ? p.dwellMs : 0;
      const wpm = p && typeof p.wpm === 'number' ? p.wpm : 0;
      // ANTI-FRAUDE (§9) : on IGNORE les lectures a vitesse impossible (> 1500
      // mots/min = ~3x la vitesse humaine max) ou au dwell derisoire avec forte
      // progression (lecture artificielle / bot). L'event n'entre pas dans les
      // stats : le score se protege sans bannir personne.
      const botLike = wpm > 1500 || (d < 800 && (p?.percent || 0) > 40);
      if (d > 0 && !botLike) {
        dwellSum.set(e.storyId, (dwellSum.get(e.storyId) || 0) + d / 1000);
        dwellCount.set(e.storyId, (dwellCount.get(e.storyId) || 0) + 1);
      }
    }
  }

  const maxVelocity = Math.max(1, ...Array.from(velocity.values()));
  const now = new Date();
  let written = 0;

  for (const s of stories) {
    const nStart = starters.get(s.id)?.size || 0;
    const nFinish = finishers.get(s.id)?.size || 0;
    const completionRate = wilsonLowerBound(nFinish, Math.max(nStart, nFinish));
    const dc = dwellCount.get(s.id) || 0;
    const avgDwellSec = dc > 0 ? (dwellSum.get(s.id) || 0) / dc : 0;
    const vel = velocity.get(s.id) || 0;

    // Sous-scores normalisés 0..1.
    // Temps de lecture : 90 s / chapitre ≈ lecture attentive → sature à 1.
    const dwellNorm = Math.min(1, avgDwellSec / 90);
    const velNorm = vel / maxVelocity;
    // Engagement : log-normalisé (les favoris > commentaires > likes).
    const eng = (s._count.likes + Math.max(0, s.chapterLikes || 0)) + 2 * (s._count.favorites) + 1.5 * (s._count.comments);
    const engagementScore = Math.min(1, Math.log1p(eng) / Math.log1p(50));

    // StoryScore : dominé par la RÉTENTION (complétion + temps réel), §5 du doc.
    const trendScore = trendScores.get(s.id) || 0;
    const storyScore =
      0.45 * completionRate +
      0.20 * dwellNorm +
      0.20 * engagementScore +
      0.15 * velNorm;

    try {
      await prisma.storyStats.upsert({
        where: { storyId: s.id },
        update: { starters: nStart, finishers: nFinish, completionRate, avgDwellSec, velocity: vel, engagementScore, storyScore, trendScore, updatedAt: now },
        create: { storyId: s.id, starters: nStart, finishers: nFinish, completionRate, avgDwellSec, velocity: vel, engagementScore, storyScore, trendScore },
      });
      written++;
    } catch { /* un récit ne doit pas casser tout le batch */ }
  }
  return written;
}

// ═══════════════════════════════════════════════════════════════════════════
// ANTI-FRAUDE (Phase 3) — TrustScore par utilisateur.
// On mesure la part de lectures « impossibles » (vitesse surhumaine, dwell nul
// avec forte progression) dans l'activite recente d'un utilisateur. Beaucoup de
// lectures artificielles -> score de confiance abaisse. Aucun bannissement :
// le score sert a ponderer les signaux (ici, a reperer les comptes a surveiller).
// ═══════════════════════════════════════════════════════════════════════════
async function computeTrustScores(): Promise<number> {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const events = await prisma.readingEvent.findMany({
    where: { type: 'read_end', createdAt: { gte: since } },
    select: { userId: true, payload: true },
    take: 200_000,
  });
  const total = new Map<string, number>();
  const bot = new Map<string, number>();
  for (const e of events) {
    const p: any = e.payload || {};
    const wpm = typeof p.wpm === 'number' ? p.wpm : 0;
    const d = typeof p.dwellMs === 'number' ? p.dwellMs : 0;
    const botLike = wpm > 1500 || (d < 800 && (p.percent || 0) > 40);
    total.set(e.userId, (total.get(e.userId) || 0) + 1);
    if (botLike) bot.set(e.userId, (bot.get(e.userId) || 0) + 1);
  }
  let written = 0;
  for (const [userId, n] of total) {
    if (n < 4) continue; // pas assez d'activite pour juger
    const b = bot.get(userId) || 0;
    const ratio = b / n;
    // Penalite proportionnelle a la part de lectures suspectes (max 0.7).
    const score = Math.max(0, Math.min(1, 1 - Math.min(0.7, ratio * 0.8)));
    try {
      await prisma.trustScore.upsert({
        where: { userId },
        update: { score, signals: { readEnds: n, botLike: b, ratio: Math.round(ratio * 100) / 100 } as any },
        create: { userId, score, signals: { readEnds: n, botLike: b, ratio: Math.round(ratio * 100) / 100 } as any },
      });
      written++;
    } catch { /* best-effort */ }
  }
  return written;
}

// ═══════════════════════════════════════════════════════════════════════════
// ANALYSE IA DE CONTENU (Phase 3) — themes / mots-cles / emotion / rythme.
// Un appel IA par recit (DeepSeek si configure), en tache differee.
// Sert la recommandation « cold-start » (similarite de contenu quand un recit
// n'a pas encore de lecteurs). Sans cle : no-op silencieux.
// ═══════════════════════════════════════════════════════════════════════════
function parseJsonLoose(text: string): any {
  try {
    // Retire d'eventuelles balises de code ```json ... ```
    const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1) return null;
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch { return null; }
}

async function analyzeStoryContent(storyId: string): Promise<boolean> {
  if (!AI_CONFIGURED) return false;
  const story = await prisma.story.findUnique({
    where: { id: storyId },
    select: { id: true, title: true, description: true, genre: true, chapters: { where: { isPublished: true }, orderBy: { order: 'asc' }, take: 1, select: { content: true } } },
  });
  if (!story) return false;
  const firstChapter = (story.chapters?.[0]?.content || '').replace(/<[^>]+>/g, ' ').slice(0, 4000);
  const sys = "Tu es un analyste litteraire. A partir des informations d'un roman, renvoie STRICTEMENT un objet JSON valide (aucun texte autour) avec les cles : "
    + '"themes" (tableau de 3 a 6 themes en francais, mots simples), '
    + '"keywords" (tableau de 5 a 8 mots-cles), '
    + '"emotion" (tonalite dominante en un mot: tension, tendresse, melancolie, humour, peur, espoir, ...), '
    + '"pacing" (nombre 0 a 1: 0 contemplatif, 1 haletant), '
    + '"narration" ("premiere personne" | "troisieme personne" | "multiple").';
  const userText = `Titre: ${story.title}\nGenre: ${story.genre}\nResume: ${story.description || '(aucun)'}\nDebut du texte:\n${firstChapter}`;
  try {
    const raw = await callGemini(sys, userText, 512);
    const j = parseJsonLoose(raw);
    if (!j) return false;
    const themes = Array.isArray(j.themes) ? j.themes.slice(0, 6).map((x: any) => String(x).slice(0, 40)) : [];
    const keywords = Array.isArray(j.keywords) ? j.keywords.slice(0, 10).map((x: any) => String(x).slice(0, 40)) : [];
    const emotion = typeof j.emotion === 'string' ? j.emotion.slice(0, 40) : null;
    const pacing = typeof j.pacing === 'number' ? Math.max(0, Math.min(1, j.pacing)) : 0.5;
    const narration = typeof j.narration === 'string' ? j.narration.slice(0, 40) : null;
    await prisma.storyContentAI.upsert({
      where: { storyId: story.id },
      update: { themes, keywords, emotion, pacing, narration, model: AI_MODEL, updatedAt: new Date() },
      create: { storyId: story.id, themes, keywords, emotion, pacing, narration, model: AI_MODEL },
    });
    return true;
  } catch (e) {
    console.warn('[RECO-AI] analyse echouee', storyId, (e as any)?.message || e);
    return false;
  }
}

// Analyse quelques recits publies encore non analyses (borne pour le quota).
async function analyzePendingContent(maxPerRun = 5): Promise<number> {
  if (!AI_CONFIGURED) return 0;
  const analyzed = await prisma.storyContentAI.findMany({ select: { storyId: true } });
  const done = new Set(analyzed.map((a) => a.storyId));
  const candidates = await prisma.story.findMany({
    where: { status: 'PUBLIE' },
    select: { id: true },
    orderBy: { createdAt: 'desc' },
    take: 300,
  });
  const pending = candidates.map((c) => c.id).filter((id) => !done.has(id)).slice(0, maxPerRun);
  let n = 0;
  for (const id of pending) {
    const ok = await analyzeStoryContent(id);
    if (ok) n++;
    await new Promise((r) => setTimeout(r, 1500)); // douceur avec le quota Gemini
  }
  return n;
}

// ----- Système de niveaux (XP) -----
// Barème validé (deux jauges séparées : lecteur / auteur).
const XP = {
  readChapter: 10, finishBook: 50, likeGiven: 2, commentGiven: 5,
  favoriteGiven: 3, followGiven: 5,
  publishChapter: 30, publishStory: 80,
  likeReceived: 3, favoriteReceived: 5, commentReceived: 4, followerGained: 10,
};

export async function createServerInstance() {
  const app = express();
  // Nécessaire pour obtenir la vraie IP client derrière un proxy (Render, etc.)
  app.set('trust proxy', 1);
  const httpServer = createServer(app);

  // Liste blanche d'origines CORS (séparées par des virgules). En production, on
  // refuse les origines inconnues ; en développement on autorise tout.
  const allowedOrigins = (process.env.CORS_ORIGINS || process.env.APP_URL || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  // Origines de l'app native (Capacitor) : toujours tolérées pour Socket.io.
  const SOCKET_NATIVE_ORIGINS = ['capacitor://localhost', 'ionic://localhost', 'http://localhost', 'https://localhost'];
  // IMPORTANT : les origines natives (Capacitor/APK) doivent TOUJOURS être
  // autorisées pour Socket.io, sinon l'APK ne peut pas établir la connexion
  // temps réel (messages, notifications, présence) en production — même quand
  // CORS_ORIGINS n'est pas défini. Le web est servi en same-origin (pas de CORS).
  const corsOrigin: any =
    allowedOrigins.length > 0
      ? [...allowedOrigins, ...SOCKET_NATIVE_ORIGINS]
      : process.env.NODE_ENV === 'production'
        ? SOCKET_NATIVE_ORIGINS
        : '*';

  const io = new Server(httpServer, {
    cors: { origin: corsOrigin, methods: ['GET', 'POST', 'PUT', 'DELETE'] },
    // Messages socket bornes (signalisation d'appel, saisie...) : 200 Ko.
    maxHttpBufferSize: 200_000,
  });
  const emitRequestsCleared = (convIds: string[], userIds: string[]) => {
    for (const conversationId of convIds) for (const uid of userIds) io.to(`user:${uid}`).emit('conversation_request_updated', { conversationId, requestStatus: 'ACCEPTED' });
  };
  // Anti-harcelement : au plus 5 appels lances par minute et par membre.
  const CALL_OFFER_LIMIT = 5;
  const callOffers = new Map<string, number[]>();
  const callOfferAllowed = (uid: string): boolean => {
    const now = Date.now();
    const recent = (callOffers.get(uid) || []).filter((t) => now - t < 60_000);
    if (recent.length >= CALL_OFFER_LIMIT) { callOffers.set(uid, recent); return false; }
    recent.push(now);
    callOffers.set(uid, recent);
    return true;
  };
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of callOffers) if (!v.some((t) => now - t < 60_000)) callOffers.delete(k);
  }, 5 * 60_000).unref?.();

  /** Ajoute de l'XP à une jauge (lecteur/auteur). Best-effort, jamais bloquant. */
  async function awardXp(userId: string | undefined, pool: 'reader' | 'author', amount: number): Promise<void> {
    if (!userId || amount <= 0) return;
    try {
      const field = pool === 'author' ? 'authorXp' : 'readerXp';
      await prisma.user.update({ where: { id: userId }, data: { [field]: { increment: amount } } });
      // Seuls les sockets du bénéficiaire rechargent (les vues tierces sont
      // rafraîchies par leur propre polling).
      io.to(`user:${userId}`).emit('reading_progress_changed');
    } catch { /* l'XP ne doit jamais casser l'action principale */ }
  }

  /**
   * Ajoute de l'XP avec un PLAFOND JOURNALIER par type d'action (anti-abus).
   * Utilise User.xpMeta = { date: 'YYYY-MM-DD', counters: { [key]: n } }.
   */
  async function awardCappedXp(userId: string | undefined, pool: 'reader' | 'author', amount: number, key: string, dailyMax: number): Promise<void> {
    if (!userId || amount <= 0) return;
    try {
      // Verrou de LIGNE (SELECT ... FOR UPDATE) : les requetes paralleles sont
      // serialisees et le plafond est respecte. (L'ancien verrou optimiste
      // comparait un JSON avec `equals`, ce qui echouait toujours apres la
      // premiere action du jour : une seule XP plafonnee par jour.)
      const granted = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<{ xpMeta: unknown }>>`SELECT "xpMeta" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
        if (!rows.length) return false;
        const today = new Date().toISOString().slice(0, 10);
        let meta: any = (rows[0].xpMeta as any) || {};
        if (meta.date !== today || typeof meta.counters !== 'object' || meta.counters === null) meta = { date: today, counters: {} };
        const used = Number(meta.counters[key]) || 0;
        if (used >= dailyMax) return false; // plafond atteint pour aujourd'hui
        meta = { ...meta, counters: { ...meta.counters, [key]: used + 1 } };
        const field = pool === 'author' ? 'authorXp' : 'readerXp';
        await tx.user.update({ where: { id: userId }, data: { xpMeta: meta, [field]: { increment: amount } } });
        return true;
      });
      if (granted) io.to(`user:${userId}`).emit('reading_progress_changed');
    } catch { /* best-effort */ }
  }



  // Multi-instances : sans cet adaptateur, une notification temps réel émise par
  // l'instance A n'atteint pas un client connecté à l'instance B. Avec Redis,
  // la diffusion Socket.io est partagée entre toutes les instances.
  if (redis) {
    io.adapter(createAdapter(redis, redis.duplicate()));
    console.log('[SOCKET.IO] Adaptateur Redis actif (diffusion multi-instances).');
  }

  // Notifie un utilisateur en TEMPS RÉEL (socket, app ouverte) ET en PUSH (FCM,
  // app fermée). Best-effort : le push est un no-op si FCM n'est pas configuré.
  const notifyUser = (userId: string, notification: any) => {
    io.to(`user:${userId}`).emit('new_notification', notification);
    const data: Record<string, string> = { type: String(notification?.type || '') };
    const nd = notification?.data || {};
    if (nd.conversationId) data.conversationId = String(nd.conversationId);
    if (nd.groupId) data.groupId = String(nd.groupId);
    if (nd.storyId) data.storyId = String(nd.storyId);
    // Commentaire / réponse : le tap sur le push ouvre le chapitre et le commentaire.
    if (nd.chapterId) data.chapterId = String(nd.chapterId);
    if (nd.commentId) data.commentId = String(nd.commentId);
    if (Number.isInteger(nd.paragraphIndex)) data.paragraphIndex = String(nd.paragraphIndex);
    if (nd.actorId) data.actorId = String(nd.actorId);
    // Pour les messages : marqueur + expéditeur → la notification native peut
    // proposer « Répondre » et « Marquer comme lu ».
    if (String(notification?.type || '').toUpperCase() === 'MESSAGE') {
      data.category = 'message';
      if (nd.actorId) data.senderId = String(nd.actorId);
      if (nd.actorName) data.senderName = String(nd.actorName);
    }
    // Texte du push dans la langue préférée du destinataire (User.locale).
    void (async () => {
      const target = await prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }).catch(() => null);
      const text = pushTextFor(notification || {}, target?.locale);
      await sendPushToUser(userId, { title: text.title, body: text.body, data });
    })().catch(() => {});
  };

  // Notifie les ABONNÉS de l'auteur qu'un NOUVEAU CHAPITRE est disponible —
  // la boucle qui ramène les lecteurs (et récompense la régularité des
  // auteurs). Appelée uniquement à la TRANSITION vers « publié » d'un chapitre
  // d'un récit lui-même publié (jamais lors d'une simple re-sauvegarde).
  // Publication anonyme : AUCUNE notification aux abonnes (elles reveleraient
  // l'auteur). Le recit partiel transmis par certains appelants n'a pas
  // toujours le champ : on le relit alors en base.
  const storyIsAnonymous = async (story: any): Promise<boolean> => {
    if (typeof story?.isAnonymous === 'boolean') return story.isAnonymous;
    if (!story?.id) return false;
    const row = await prisma.story.findUnique({ where: { id: story.id }, select: { isAnonymous: true } });
    return row?.isAnonymous === true;
  };

  // « ME PREVENIR » : a la sortie d'un chapitre annonce, chaque lecteur qui l'a
  // demande recoit une notification, puis sa demande est effacee. Renvoie les
  // lecteurs prevenus (exclus ensuite de la notification aux abonnes).
  // Recit anonyme : le texte ne nomme pas l'auteur, l'envoi reste donc possible.
  const notifyChapterReminders = async (story: any, chapter: any): Promise<Set<string>> => {
    const sent = new Set<string>();
    try {
      if (!story || story.status !== 'PUBLIE' || !chapter?.isPublished) return sent;
      const anonymous = await storyIsAnonymous(story);
      const payload = {
        ...(anonymous ? {} : { actorId: story.authorId }),
        storyId: story.id,
        storyTitle: story.title,
        chapterId: chapter.id,
        chapterTitle: chapter.title || '',
      } as any;
      for (;;) {
        const rows = await prisma.chapterReminder.findMany({
          where: { chapterId: chapter.id }, select: { id: true, userId: true }, orderBy: { id: 'asc' }, take: 500,
        });
        if (!rows.length) break;
        for (let i = 0; i < rows.length; i += 10) {
          await Promise.all(rows.slice(i, i + 10).map(async (r) => {
            try {
              const n = await prisma.notification.create({
                data: {
                  userId: r.userId,
                  type: 'NEW_CHAPTER',
                  ...notificationContent('chapterReminder', { chapter: chapter.title || '', story: story.title }),
                  data: payload,
                },
              });
              sent.add(r.userId);
              notifyUser(r.userId, n);
            } catch { /* un destinataire en echec ne bloque pas les autres */ }
          }));
        }
        await prisma.chapterReminder.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
        if (rows.length < 500) break;
      }
    } catch (e) {
      console.error('[REMINDER] notification « Me prevenir » :', e);
    }
    return sent;
  };

  const notifyFollowersNewChapter = async (story: any, chapter: any, exclude?: Set<string>) => {
    try {
      if (!story || story.status !== 'PUBLIE' || !chapter?.isPublished) return;
      if (await storyIsAnonymous(story)) return;
      const author = await prisma.user.findUnique({ where: { id: story.authorId }, select: { username: true, avatar: true } });
      const payload = {
        actorId: story.authorId,
        actorName: author?.username || '',
        actorAvatar: author?.avatar || '',
        storyId: story.id,
        storyTitle: story.title,
        chapterId: chapter.id,
        chapterTitle: chapter.title || '',
      } as any;
      // Envoi par LOTS de 10 (séquentiels) : des milliers de create lancés en
      // parallèle épuisaient le pool de connexions Prisma à chaque publication
      // d'un auteur populaire. Le create individuel est conservé (l'id réel est
      // requis par le temps réel / marquer-comme-lu côté client).
      // TOUS les abonnes, par pages de 1000 (avant : coupe silencieuse a 2000).
      let cursor: string | undefined;
      for (;;) {
        const followers = await prisma.follow.findMany({
          where: { followingId: story.authorId },
          select: { id: true, followerId: true },
          orderBy: { id: 'asc' },
          take: 1000,
          ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
        });
        if (!followers.length) break;
        // Lecteurs deja prevenus par « Me prevenir » : pas de doublon.
        const targets = exclude?.size ? followers.filter((f) => !exclude.has(f.followerId)) : followers;
        for (let i = 0; i < targets.length; i += 10) {
          const batch = targets.slice(i, i + 10);
          await Promise.all(batch.map(async (f) => {
            try {
              const n = await prisma.notification.create({
                data: {
                  userId: f.followerId,
                  type: 'NEW_CHAPTER',
                  ...notificationContent('newChapter', { actor: author?.username || '', chapter: chapter.title || '', story: story.title }),
                  data: payload,
                },
              });
              notifyUser(f.followerId, n);
            } catch { /* un destinataire en échec ne bloque pas les autres */ }
          }));
        }
        cursor = followers[followers.length - 1].id;
        if (followers.length < 1000) break;
      }
    } catch (e) {
      console.error('[NEW-CHAPTER] notification abonnés :', e);
    }
  };

  // VERSION AUDIO : le premier audio premium d'un chapitre vient d'arriver
  // (premiumAudio.ts, POST /complete). Les lecteurs du livre recoivent une
  // notification qui ouvre ce chapitre. Une seule par chapitre, quel que soit
  // le nombre de voix livrees ensuite.
  const notifyReadersChapterAudio = async (chapterId: string, lang: string) => {
    const chapter = await prisma.chapter.findUnique({
      where: { id: chapterId },
      select: { id: true, title: true, isPublished: true,
        story: { select: { id: true, title: true, status: true, authorId: true, isAnonymous: true, language: true } } },
    });
    const story = chapter?.story;
    if (!chapter || !story || !chapter.isPublished || story.status !== 'PUBLIE' || story.language !== lang) return;
    const recipients = await chapterAudioRecipients(prisma, story.id, story.authorId);
    const payload = {
      ...(story.isAnonymous ? {} : { actorId: story.authorId }),
      storyId: story.id,
      storyTitle: story.title,
      chapterId: chapter.id,
      chapterTitle: chapter.title || '',
      audio: true,
    } as any;
    const content = notificationContent('chapterAudio', { chapter: chapter.title || '', story: story.title });
    for (let i = 0; i < recipients.length; i += 10) {
      await Promise.all(recipients.slice(i, i + 10).map(async (userId) => {
        try {
          const n = await prisma.notification.create({ data: { userId, type: 'NEW_CHAPTER', ...content, data: payload } });
          notifyUser(userId, n);
        } catch { /* un destinataire en echec ne bloque pas les autres */ }
      }));
    }
    console.log(`[premium-audio] version audio annoncee : chapitre ${chapter.id}, ${recipients.length} lecteur(s)`);
  };

  // Notifie les abonnés qu'une NOUVELLE ŒUVRE est publiée (première publication
  // du récit uniquement). Couvre aussi le cas des chapitres publiés AVANT
  // l'œuvre : leurs notifications individuelles avortent tant que le récit est
  // en brouillon, celle-ci prend le relais au moment où il paraît.
  const notifyFollowersStoryPublished = async (story: any) => {
    try {
      if (!story) return;
      if (await storyIsAnonymous(story)) return;
      const followers = await prisma.follow.findMany({
        where: { followingId: story.authorId },
        select: { followerId: true },
        take: 2000,
      });
      if (!followers.length) return;
      const author = await prisma.user.findUnique({ where: { id: story.authorId }, select: { username: true, avatar: true } });
      const payload = {
        actorId: story.authorId,
        actorName: author?.username || '',
        actorAvatar: author?.avatar || '',
        storyId: story.id,
        storyTitle: story.title,
      } as any;
      for (let i = 0; i < followers.length; i += 10) {
        const batch = followers.slice(i, i + 10);
        await Promise.all(batch.map(async (f) => {
          try {
            const n = await prisma.notification.create({
              data: {
                userId: f.followerId,
                type: 'NEW_STORY',
                ...notificationContent('newStory', { actor: author?.username || '', story: story.title }),
                data: payload,
              },
            });
            notifyUser(f.followerId, n);
          } catch { /* un destinataire en échec ne bloque pas les autres */ }
        }));
      }
    } catch (e) {
      console.error('[NEW-STORY] notification abonnés :', e);
    }
  };

  // Diffuse en TEMPS RÉEL les compteurs d'un récit à son auteur (et aux clients)
  // après un like/favori → la stat « Mentions » du profil se met à jour sans
  // rafraîchissement.
  const emitStoryStats = async (storyId: string) => {
    try {
      const story = await prisma.story.findUnique({
        where: { id: storyId },
        select: { authorId: true, _count: { select: { likes: true, favorites: true } } },
      });
      if (!story) return;
      io.emit('story_stats', { storyId, likes: story._count.likes, favoritesCount: story._count.favorites });
    } catch { /* best-effort */ }
  };

  const PORT = Number(process.env.PORT || 3000);
  const JWT_SECRET = process.env.JWT_SECRET || 'plume_secret_dev_change_later';

  // En production, le secret JWT est obligatoire : sans cela n'importe qui
  // pourrait forger des tokens valides avec la valeur par défaut publique.
  if (
    process.env.NODE_ENV === 'production' &&
    (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16)
  ) {
    throw new Error(
      'JWT_SECRET manquant ou trop court en production (16 caractères minimum requis).'
    );
  }

  // Email configuration (used for sender extraction)
  // Expediteur : uniquement via SMTP_FROM (aucune adresse personnelle dans le code).
  const smtpFrom = (process.env.SMTP_FROM || '').trim();

  // Le code OTP n'est JAMAIS journalise en production. Hors production, seulement
  // si OTP_DEV_LOG=1 est explicitement defini (tests locaux sans fournisseur e-mail).
  function logOtpForDev(email: string, code: string) {
    if (process.env.NODE_ENV === 'production' || process.env.OTP_DEV_LOG !== '1') return;
    console.warn(`[PLUME EMAIL][DEV] OTP pour ${email} : ${code}`);
  }

  async function sendOtpEmail(email: string, code: string, reason: 'register' | 'reset' | 'email_change' | 'account_delete') {
    const subject = reason === 'register'
      ? 'PLUME - Création de votre compte'
      : reason === 'email_change'
        ? 'PLUME - Confirmation de votre nouvelle adresse e-mail'
        : reason === 'account_delete'
          ? 'PLUME - Confirmation de la suppression de votre compte'
          : 'PLUME - Réinitialisation de votre mot de passe';

    const reasonText = reason === 'register'
      ? "Pour finaliser votre inscription sur la plateforme littéraire PLUME, veuillez utiliser le code de validation à 6 chiffres ci-dessous :"
      : reason === 'email_change'
        ? "Vous avez demandé à associer cette adresse e-mail à votre compte PLUME. Veuillez utiliser le code de validation à 6 chiffres ci-dessous pour confirmer que vous en êtes bien le propriétaire :"
        : reason === 'account_delete'
          ? "Vous avez demandé la suppression DÉFINITIVE de votre compte PLUME. Pour confirmer, utilisez le code à 6 chiffres ci-dessous :"
        : "Nous avons reçu une demande de réinitialisation de votre mot de passe PLUME. Veuillez utiliser le code de validation à 6 chiffres ci-dessous pour continuer :";

    const htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 8px;">
          <h2 style="color: #7c3aed; text-align: center;">PLUME</h2>
          <p>Bonjour,</p>
          <p>${reasonText}</p>
          <div style="text-align: center; margin: 30px 0;">
            <span style="font-size: 24px; font-weight: bold; letter-spacing: 4px; padding: 10px 20px; background-color: #f3f4f6; border-radius: 4px; border: 1px dashed #7c3aed; color: #111827;">
              ${code}
            </span>
          </div>
          <p style="font-size: 12px; color: #6b7280; text-align: center; margin-top: 40px;">
            Ce code est valide pendant 10 minutes. Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail en toute sécurité.
          </p>
        </div>
    `;

    const brevoApiKey = process.env.BREVO_API_KEY || '';

    if (!brevoApiKey) {
      if (process.env.NODE_ENV === 'production') {
        console.error('[PLUME EMAIL] BREVO_API_KEY manquante en production : e-mail OTP non envoye.');
        return { ok: false as const, reason: 'BREVO_API_KEY manquante' };
      }
      console.warn('[PLUME EMAIL] BREVO_API_KEY manquante (simulation hors production).');
      logOtpForDev(email, code);
      return { ok: true as const };
    }
    if (!smtpFrom) {
      console.error('[PLUME EMAIL] SMTP_FROM non defini : expediteur inconnu.');
      return { ok: false as const, reason: 'SMTP_FROM manquant' };
    }

    let senderName = "PLUME";
    let senderEmail = smtpFrom;
    const match = smtpFrom.match(/^(?:"?([^"]*)"?\s)?<?([^>]+)>?$/);
    if (match) {
      senderName = match[1]?.trim() || "PLUME";
      senderEmail = match[2]?.trim();
    }

    try {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'api-key': brevoApiKey,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          sender: {
            name: senderName,
            email: senderEmail
          },
          to: [
            {
              email: email
            }
          ],
          subject: subject,
          htmlContent: htmlContent
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Erreur HTTP ${response.status} : ${errorText}`);
      }

      console.log(`[PLUME EMAIL] OTP envoyé avec succès à ${email}`);
      return { ok: true as const };
    } catch (error: any) {
      const reason = String(error?.message || error);
      console.error("[PLUME EMAIL] Erreur Brevo lors de l'envoi d'e-mail :", reason);
      logOtpForDev(email, code);
      return { ok: false as const, reason };
    }
  }

  // Compression gzip des reponses (JSON, JS, CSS) : ~3 fois moins de donnees.
  app.use(compression());
  app.use(express.json({ limit: '10mb' }));

  // ── CORS HTTP (en plus de la config Socket.io) ─────────────────────────────
  // Indispensable pour le build natif (Capacitor) : l'app y tourne sur une
  // origine locale (capacitor://localhost, https://localhost) et appelle le
  // backend en cross-origin. On autorise ces origines + la whitelist configurée,
  // avec les credentials (cookie/Authorization).
  const NATIVE_ORIGINS = ['capacitor://localhost', 'ionic://localhost', 'http://localhost', 'https://localhost'];
  const httpAllowedOrigins = new Set([...allowedOrigins, ...NATIVE_ORIGINS]);
  // Hors production, on tolère les origines de développement local (localhost /
  // 127.0.0.1 sur n'importe quel port) EN PLUS de la whitelist — mais on ne
  // réfléchit JAMAIS une origine arbitraire avec `Allow-Credentials: true`
  // (vol de session cross-origin si NODE_ENV est mal positionné).
  const isLocalDevOrigin = (o: string) =>
    process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  app.use((req, res, next) => {
    const origin = req.headers.origin as string | undefined;
    const allow = origin && (httpAllowedOrigins.has(origin) || isLocalDevOrigin(origin));
    if (allow && origin) {
      res.header('Access-Control-Allow-Origin', origin);
      res.header('Vary', 'Origin');
      res.header('Access-Control-Allow-Credentials', 'true');
      res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Timezone, X-App-Locale');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  // ── En-têtes de sécurité (durcissement, sans dépendance type helmet) ────────
  // Protège contre le MIME-sniffing, le clickjacking et les fuites de referrer.
  // HSTS en prod. CSP posée en mode bloquant (voir ci-dessous).
  //
  // CSP en mode BLOQUANT. Elle a d'abord ete deployee en report-only : les
  // rapports collectes (/api/csp-report) n'ont revele que des ressources
  // LEGITIMES bloquees (Google Fonts + feuille de style Google Identity),
  // desormais autorisees ci-dessous. Aucun script/connexion illegitime.
  // `report-uri` reste actif : les eventuelles nouvelles violations sont encore
  // journalisees, meme en mode bloquant. Pour revenir en observation sans
  // blocage : renommer l'en-tete en `Content-Security-Policy-Report-Only`.
  const CSP_POLICY = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    // Scripts : le bundle de l'app + Google Identity Services (bouton Google).
    // 'wasm-unsafe-eval' : compilation WebAssembly de la voix Piper (sur l'appareil).
    "script-src 'self' 'wasm-unsafe-eval' https://accounts.google.com https://apis.google.com https://open.spotify.com",
    // Styles : inline (attributs style React / Tailwind) + Google Fonts (CSS) +
    // feuille de style de Google Identity.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
    // Images : Cloudinary, avatars Google, data:/blob: (previews locales).
    "img-src 'self' data: blob: https:",
    // Polices : Google Fonts (gstatic) + data:.
    "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net",
    // API same-origin + WebSocket (socket.io) + Google.
    "connect-src 'self' https: wss:",
    // Audio des messages / lecture immersive.
    "media-src 'self' blob: data: https:",
    // Iframe du bouton Google.
    // + lecteurs des OST de chapitre (YouTube sans cookies, Spotify).
    "frame-src https://accounts.google.com https://www.youtube-nocookie.com https://open.spotify.com",
    "worker-src 'self' blob:",
    'report-uri /api/csp-report',
  ].join('; ');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(self), camera=()');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    }
    // CSP (bloquante) uniquement sur les reponses de DOCUMENT/ASSET (pas l'API
    // JSON) : c'est la page chargee qui declenche/évalue la politique.
    if (!req.path.startsWith('/api')) {
      // Vite injects its React refresh preamble and uses a local ws: HMR socket.
      // Keep the stricter production policy for deployed builds.
      const policy = process.env.NODE_ENV === 'production' ? CSP_POLICY : CSP_POLICY
        .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
        .replace("connect-src 'self'", "connect-src 'self' ws:");
      res.setHeader('Content-Security-Policy', policy);
    }
    next();
  });

  // ── Rate limiting simple en mémoire (par IP) ───────────────────────────────
  // Protège les routes sensibles (login, OTP, reset) contre le brute-force et le
  // spam. Note : en mémoire uniquement — pour du multi-instance, utiliser Redis.
  // Compteur d'instanciation : donne à chaque limiteur un espace de clés Redis
  // distinct et STABLE (les limiteurs sont créés dans le même ordre au démarrage
  // de chaque instance), pour que le comptage soit partagé et cohérent.
  let rateLimiterSeq = 0;
  function createRateLimiter(opts: { windowMs: number; max: number; message?: string }) {
    const namespace = `rl:${rateLimiterSeq++}`;
    const hits = new Map<string, { count: number; resetAt: number }>();
    const cleanup = setInterval(() => {
      const now = Date.now();
      for (const [key, value] of hits) {
        if (value.resetAt <= now) hits.delete(key);
      }
    }, opts.windowMs);
    if (typeof cleanup.unref === 'function') cleanup.unref();

    const tooMany = (res: any, retryAfterSec: number) => {
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      return res.status(429).json({
        error: opts.message || 'Trop de requêtes, veuillez réessayer plus tard.',
      });
    };

    return async (req: any, res: any, next: any) => {
      // Désactivé en test pour ne pas rendre les tests flaky.
      // E2E_DISABLE_RATE_LIMIT : parcours Playwright locaux/CI, jamais en production.
      if (process.env.NODE_ENV === 'test' || (process.env.E2E_DISABLE_RATE_LIMIT === '1' && process.env.NODE_ENV !== 'production')) return next();
      const ip = req.ip || req.connection?.remoteAddress || 'unknown';

      // Chemin Redis (multi-instances) : compteur partagé via INCR + expiration.
      if (redis) {
        try {
          const key = `${namespace}:${ip}`;
          // SET NX + INCR atomiques (MULTI) : la clé a toujours un TTL.
          const results = await redis.multi().set(key, '0', 'PX', opts.windowMs, 'NX').incr(key).exec();
          const count = Number(results?.[1]?.[1] ?? 0);
          if (count > opts.max) {
            const ttl = await redis.pttl(key);
            return tooMany(res, Math.ceil((ttl > 0 ? ttl : opts.windowMs) / 1000));
          }
          return next();
        } catch (e) {
          // Redis indisponible : on retombe sur le compteur mémoire ci-dessous.
        }
      }

      // Repli en mémoire (mono-instance / Redis absent).
      const now = Date.now();
      const entry = hits.get(ip);
      if (!entry || entry.resetAt <= now) {
        hits.set(ip, { count: 1, resetAt: now + opts.windowMs });
        return next();
      }
      entry.count += 1;
      if (entry.count > opts.max) {
        return tooMany(res, Math.ceil((entry.resetAt - now) / 1000));
      }
      return next();
    };
  }

  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: 'Trop de tentatives. Réessayez dans quelques minutes.',
  });
  const otpLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: "Trop de demandes de code. Réessayez dans quelques minutes.",
  });
  // Vérification de code : compteur distinct de la demande (sinon redemander
  // un code puis le vérifier épuise vite le même quota).
  const otpVerifyLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: 'Trop de tentatives de vérification. Réessayez dans quelques minutes.',
  });
  // Télémétrie d'erreurs : on borne le débit pour éviter le spam de logs.
  const clientErrorLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 20,
    message: 'Trop de rapports d’erreur.',
  });
  // Recherche publique : borne le debit pour eviter l'enumeration / le spam.
  const searchLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 40,
    message: 'Trop de recherches. Patiente quelques secondes.',
  });
  // Creation de CONTENU (recits, chapitres, commentaires, tomes) : borne le debit
  // pour eviter le spam de creation et l'amplification de notifications. Genereux
  // pour ne pas gener un usage normal, mais coupe les rafales automatisees.
  const contentLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 40,
    message: 'Trop de créations en peu de temps. Patiente un moment.',
  });

  // ─────────────────────────────────────────────────────────────────────────
  // TELEMETRIE DE LECTURE (Phase 0 recommandation) — POST /api/events.
  // Recoit des LOTS d'evenements (le client accumule et envoie par paquets) et
  // les journalise en append-only dans ReadingEvent. Aucun calcul ici : on
  // collecte proprement, l'agregation viendra en Phase 1. Debit borne, taille
  // et types valides pour ne pas polluer le journal.
  // ─────────────────────────────────────────────────────────────────────────
  const EVENT_TYPES = new Set([
    'read_start', 'read_progress', 'read_end', 'complete', 'abandon',
    'vote', 'favorite', 'comment', 'share', 'follow', 'quote',
  ]);
  const eventsLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 120, // le client envoie par paquets -> tres peu de requetes en pratique
    message: 'Trop d’événements. Patiente un moment.',
  });
  app.post('/api/events', requireAuth, eventsLimiter, async (req: any, res) => {
    try {
      const list = Array.isArray(req.body?.events) ? req.body.events : [];
      if (!list.length) return res.json({ ok: true, n: 0 });
      const now = Date.now();
      const rows = list.slice(0, 100).map((e: any) => {
        const type = String(e?.type || '');
        const storyId = String(e?.storyId || '').trim();
        if (!EVENT_TYPES.has(type) || !storyId) return null;
        // On borne la charge utile (evite un payload geant) et on n'accepte que
        // des cles connues, converties en nombres/strings surs.
        let payload: any = null;
        if (e?.payload && typeof e.payload === 'object') {
          const p = e.payload;
          payload = {};
          for (const k of ['percent', 'dwellMs', 'wpm', 'fromPercent', 'paragraph', 'chapterIndex']) {
            if (typeof p[k] === 'number' && Number.isFinite(p[k])) payload[k] = p[k];
          }
          if (typeof p.device === 'string') payload.device = p.device.slice(0, 24);
        }
        return {
          userId: req.user.id,
          storyId: storyId.slice(0, 64),
          chapterId: e?.chapterId ? String(e.chapterId).slice(0, 64) : null,
          type,
          payload,
          sessionId: e?.sessionId ? String(e.sessionId).slice(0, 48) : null,
          // trustAtTime fige la confiance de l'utilisateur (1 tant que l'anti-
          // fraude n'existe pas). Champ pret pour la Phase 3.
          trustAtTime: 1,
          // Horodatage serveur (on ignore l'horloge client, manipulable).
          createdAt: new Date(now),
        };
      }).filter(Boolean) as any[];
      if (!rows.length) return res.json({ ok: true, n: 0 });
      // Clés étrangères : un storyId/chapterId inexistant ferait échouer tout le
      // lot. On ne garde que les références valides (chapterId inconnu -> null).
      const storyIds = Array.from(new Set(rows.map((r) => r.storyId as string)));
      const chapterIds = Array.from(new Set(rows.map((r) => r.chapterId).filter(Boolean) as string[]));
      const [knownStories, knownChapters] = await Promise.all([
        prisma.story.findMany({ where: { id: { in: storyIds } }, select: { id: true } }),
        chapterIds.length
          ? prisma.chapter.findMany({ where: { id: { in: chapterIds } }, select: { id: true, storyId: true } })
          : Promise.resolve([] as Array<{ id: string; storyId: string }>),
      ]);
      const storySet = new Set(knownStories.map((s) => s.id));
      const chapterStory = new Map(knownChapters.map((c) => [c.id, c.storyId]));
      const validRows = rows
        .filter((r) => storySet.has(r.storyId))
        .map((r) => (r.chapterId && chapterStory.get(r.chapterId) !== r.storyId ? { ...r, chapterId: null } : r));
      if (!validRows.length) return res.json({ ok: true, n: 0 });
      await prisma.readingEvent.createMany({ data: validRows });
      res.json({ ok: true, n: validRows.length });
    } catch (error) {
      console.error('[EVENTS]', error);
      // On ne renvoie jamais d'erreur bloquante : la telemetrie ne doit JAMAIS
      // degrader l'experience de lecture.
      res.json({ ok: false });
    }
  });

  // Déclenchement MANUEL de l'agrégation StoryStats (admin). Utile pour tester
  // sans attendre le cron horaire.
  app.post('/api/admin/reco/aggregate', requireAuth, async (req: any, res) => {
    if (!isAdminUser(req.user)) return res.status(403).json({ error: 'Action interdite.' });
    try {
      const n = await aggregateStoryStats();
      res.json({ ok: true, updated: n });
    } catch (e: any) {
      res.status(500).json({ error: String(e?.message || e).slice(0, 200) });
    }
  });

  // Déclenchements manuels (admin) : anti-fraude + analyse IA de contenu.
  app.post('/api/admin/reco/trust', requireAuth, async (req: any, res) => {
    if (!isAdminUser(req.user)) return res.status(403).json({ error: 'Action interdite.' });
    try { res.json({ ok: true, updated: await computeTrustScores() }); }
    catch (e: any) { res.status(500).json({ error: String(e?.message || e).slice(0, 200) }); }
  });
  app.post('/api/admin/reco/analyze', requireAuth, async (req: any, res) => {
    if (!isAdminUser(req.user)) return res.status(403).json({ error: 'Action interdite.' });
    if (!AI_RECO_ENABLED) return res.status(503).json(AI_DISABLED_BODY('Analyse IA du contenu désactivée.'));
    try { res.json({ ok: true, analyzed: await analyzePendingContent(10) }); }
    catch (e: any) { res.status(500).json({ error: String(e?.message || e).slice(0, 200) }); }
  });

  // Tableau d'ÉQUITÉ (§11) : coefficient de Gini de l'exposition (lectures) par
  // AUTEUR. 0 = parfaitement égalitaire, 1 = un seul auteur capte tout. Sert à
  // surveiller l'effet « les riches deviennent plus riches ».
  app.get('/api/admin/reco/equity', requireAuth, async (req: any, res) => {
    if (!isAdminUser(req.user)) return res.status(403).json({ error: 'Action interdite.' });
    try {
      const stories = await prisma.story.findMany({ where: { status: 'PUBLIE' }, select: { authorId: true, reads: true } });
      const byAuthor = new Map<string, number>();
      for (const s of stories) byAuthor.set(s.authorId, (byAuthor.get(s.authorId) || 0) + (s.reads || 0));
      const values = Array.from(byAuthor.values()).sort((a, b) => a - b);
      const n = values.length;
      const totalReads = values.reduce((a, b) => a + b, 0);
      // Coefficient de Gini.
      let gini = 0;
      if (n > 0 && totalReads > 0) {
        let cum = 0;
        for (let i = 0; i < n; i++) cum += (i + 1) * values[i];
        gini = (2 * cum) / (n * totalReads) - (n + 1) / n;
      }
      // Part captée par le top 10 %.
      const topCount = Math.max(1, Math.floor(n * 0.1));
      const topReads = values.slice(n - topCount).reduce((a, b) => a + b, 0);
      const topShare = totalReads > 0 ? topReads / totalReads : 0;
      res.json({
        authors: n,
        publishedStories: stories.length,
        totalReads,
        gini: Math.round(gini * 1000) / 1000,
        top10PercentShare: Math.round(topShare * 1000) / 1000,
        interpretation: gini < 0.4 ? 'sain' : gini < 0.6 ? 'a surveiller' : 'concentration forte',
      });
    } catch (e: any) {
      res.status(500).json({ error: String(e?.message || e).slice(0, 200) });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────
  // VOIX NEURONALE (livre audio « premium ») via ElevenLabs.
  // La cle API reste cote serveur (ELEVENLABS_API_KEY). On synthetise un
  // passage a la fois et on met en cache le mp3 (hash du texte + voix) pour ne
  // PAS refacturer un passage deja lu. Sans cle configuree, la route repond que
  // le service est indisponible et l'app retombe sur la voix native.
  // ─────────────────────────────────────────────────────────────────────────
  const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY || '';
  const ELEVEN_MODEL = process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2';
  // Voix naturelle PRINCIPALE : Google Cloud TTS (cle GOOGLE_TTS_API_KEY,
  // quota mensuel en base, cache durable Postgres). Voir docs/VOIX.md.
  const googleTts = createGoogleTts({
    apiKey: process.env.GOOGLE_TTS_API_KEY || '',
    monthlyCharLimit: parseMonthlyLimit(process.env.GOOGLE_TTS_MONTHLY_CHAR_LIMIT ?? ''),
    family: normalizeFamily(process.env.GOOGLE_TTS_VOICE_FAMILY),
    store: createPrismaTtsStore(prisma, parseCacheMaxBytes(process.env.TTS_CACHE_MAX_MB)),
    fetchImpl: (url, init) => fetch(url, init),
  });
  // CADENAS sur les voix serveur (ElevenLabs, Google, narrateurs premium) :
  // tant que SERVER_VOICES_ENABLED !== 'true', seule la voix Piper de
  // l'appareil (repli : voix du telephone) est servie, meme sur appel direct.
  const NATURAL_VOICE = SERVER_VOICES_ENABLED && (googleTts.enabled || !!ELEVEN_KEY);

  // Fonctions disponibles (public) : le client masque les UI IA desactivees.
  app.get('/api/features', (_req, res) => {
    res.json({
      aiAssist: AI_ASSIST_ENABLED,
      aiTranslation: TRANSLATION_ENABLED,
      aiReco: AI_RECO_ENABLED,
      neuralVoice: NATURAL_VOICE,
      naturalVoice: NATURAL_VOICE,
      // Voix Google configuree : prioritaire sur la voix Piper de l'appareil.
      googleVoice: SERVER_VOICES_ENABLED && googleTts.enabled,
      // Narrateurs premium et voix serveur (cadenas cote client si false).
      serverVoices: SERVER_VOICES_ENABLED,
      calls: CALLS_ENABLED,
    });
  });
  // Voix : si ELEVENLABS_VOICE_ID est fourni, on l'utilise. SINON on resout
  // AUTOMATIQUEMENT une voix du compte (les comptes gratuits ne peuvent utiliser
  // que LEURS voix « premade », pas les voix de bibliotheque -> sinon 402).
  // Voix par defaut compatible COMPTE GRATUIT (verifiee : renvoie 200). Les
  // anciennes voix (Rachel, Aria...) sont passees payantes ("library voices").
  // "Sarah" (EXAVITQu4vr4xnSDxMaL) fonctionne en gratuit ; le modele multilingue
  // lui fait lire le francais correctement.
  const DEFAULT_FREE_VOICE = 'EXAVITQu4vr4xnSDxMaL';
  let resolvedVoiceId: string | null = process.env.ELEVENLABS_VOICE_ID || null;
  const resolveVoiceId = async (): Promise<string> => {
    if (resolvedVoiceId) return resolvedVoiceId;
    if (!ELEVEN_KEY) return DEFAULT_FREE_VOICE;
    // On tente de lister les voix du compte (necessite la permission "Voices" ;
    // si la cle est limitee a "Text to Speech", cet appel echoue -> on retombe
    // sur la voix gratuite par defaut, qui fonctionne aussi).
    try {
      const r = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': ELEVEN_KEY } });
      if (r.ok) {
        const data: any = await r.json().catch(() => ({}));
        const voices: any[] = Array.isArray(data?.voices) ? data.voices : [];
        const isFrench = (v: any) => /fr/i.test(JSON.stringify(v?.labels || {})) || /fr/i.test(v?.fine_tuning?.language || '');
        const usable = voices.filter((v) => v.category !== 'professional'); // evite les voix payantes evidentes
        const pick =
          usable.find((v) => v.category === 'premade' && isFrench(v)) ||
          usable.find((v) => v.category === 'premade') ||
          usable.find((v) => isFrench(v)) ||
          usable[0];
        if (pick?.voice_id) { resolvedVoiceId = pick.voice_id; return resolvedVoiceId; }
      }
    } catch { /* liste indisponible -> repli */ }
    resolvedVoiceId = DEFAULT_FREE_VOICE;
    return resolvedVoiceId;
  };
  const TTS_MAX_CHARS = 2000; // borne par requete ElevenLabs (protege le quota)
  const GOOGLE_TTS_MAX_CHARS = 6000; // un paragraphe ; decoupe < 5000 octets cote Google
  // Cache LRU minimal en memoire (borne a ~200 passages).
  const ttsCache = new Map<string, Buffer>();
  const TTS_CACHE_MAX = 200;
  const ttsCacheGet = (k: string): Buffer | undefined => {
    const v = ttsCache.get(k);
    if (v) { ttsCache.delete(k); ttsCache.set(k, v); } // rafraichit l'ordre LRU
    return v;
  };
  const ttsCacheSet = (k: string, v: Buffer) => {
    ttsCache.set(k, v);
    if (ttsCache.size > TTS_CACHE_MAX) { const first = ttsCache.keys().next().value; if (first) ttsCache.delete(first); }
  };
  const ttsLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 120, // ~2/s : suffit pour lire en continu, borne les abus
    message: 'Trop de requetes audio. Patiente un moment.',
  });

  // Le client sonde ceci pour savoir s'il doit proposer la voix neuronale.
  // Public (ne renvoie qu'un booleen, aucune donnee sensible). Avec ?probe=1,
  // effectue un test reel minimal aupres d'ElevenLabs et renvoie le code de
  // reponse en amont (sert a diagnostiquer, ex. plan gratuit bloque depuis un
  // datacenter -> 401 "detected_unusual_activity").
  // Le mode ?probe=1 (appel payant en amont) est reserve aux administrateurs,
  // authentifies et limites ; la reponse simple reste publique.
  const ttsProbeLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 5, message: 'Trop de sondes TTS.' });
  const ttsProbeGuard = (req: any, res: any, next: any) => {
    if (String(req.query?.probe || '') !== '1' || !ELEVEN_KEY || !SERVER_VOICES_ENABLED) return next();
    ttsProbeLimiter(req, res, () => requireAuth(req, res, () => {
      if (!isAdminUser(req.user)) return res.status(403).json({ error: 'Accès refusé.' });
      next();
    }));
  };
  app.get('/api/tts/health', ttsProbeGuard, async (req: any, res) => {
    if (String(req.query?.probe || '') !== '1' || !ELEVEN_KEY || !SERVER_VOICES_ENABLED) {
      return res.json({ available: NATURAL_VOICE });
    }
    try {
      const rawVoice = typeof req.query?.voice === 'string' ? req.query.voice : '';
      if (rawVoice && !isValidElevenVoiceId(rawVoice)) return res.status(400).json({ error: 'Voix invalide.' });
      const forced = rawVoice;
      const voiceId = forced || (await resolveVoiceId());
      if (!voiceId) return res.json({ available: true, upstreamStatus: 0, error: 'Aucune voix disponible sur le compte.' });
      const upstream = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
        method: 'POST',
        headers: { 'xi-api-key': ELEVEN_KEY, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify({ text: 'Bonjour.', model_id: ELEVEN_MODEL }),
      });
      let detail = '';
      const ct = upstream.headers.get('content-type') || '';
      if (!upstream.ok || !ct.includes('audio')) { try { detail = (await upstream.text()).slice(0, 300); } catch { /* ignore */ } }
      res.json({ available: true, voiceId, upstreamStatus: upstream.status, contentType: ct, detail });
    } catch (e: any) {
      res.json({ available: true, upstreamStatus: 0, error: String(e?.message || e).slice(0, 200) });
    }
  });

  app.post('/api/tts', requireAuth, ttsLimiter, async (req: any, res) => {
    if (!SERVER_VOICES_ENABLED) return res.status(503).json(SERVER_VOICES_DISABLED_BODY);
    try {
      const raw = typeof req.body?.text === 'string' ? req.body.text : '';
      const fullText = raw.trim().slice(0, GOOGLE_TTS_MAX_CHARS);
      if (!fullText) return res.status(400).json({ error: 'Texte vide.' });
      const lang = normalizeTtsLang(req.body?.lang);
      const gender = normalizeGender(req.body?.gender);

      // 1) Google (si cle et quota mensuel non atteint).
      if (googleTts.enabled) {
        try {
          const g = await googleTts.synthesize(fullText, lang, gender);
          if (g.status === 'ok') {
            res.set('Content-Type', 'audio/mpeg');
            res.set('X-TTS-Provider', 'google');
            res.set('X-TTS-Cache', g.cache);
            return res.send(g.audio);
          }
        } catch (e) {
          console.error('[TTS] Google', e instanceof Error ? e.message : e);
        }
      }
      // 2) ElevenLabs (si cle) ; 3) sinon 503 -> voix du telephone.
      if (!ELEVEN_KEY) return res.status(503).json({ error: 'Voix naturelle indisponible.' });
      const text = fullText.slice(0, TTS_MAX_CHARS);
      const voiceId = await resolveVoiceId();
      if (!voiceId) return res.status(503).json({ error: 'Aucune voix disponible.' });

      const hash = crypto.createHash('sha256').update(`${voiceId}|${ELEVEN_MODEL}|${text}`).digest('hex');
      const cached = ttsCacheGet(hash);
      if (cached) {
        res.set('Content-Type', 'audio/mpeg');
        res.set('X-TTS-Cache', 'hit');
        return res.send(cached);
      }

      const ttsQuotaErr = usage.take('ttsChars', req.user, text.length);
      if (ttsQuotaErr) return res.status(429).json({ error: ttsQuotaErr, quota: true });
      const upstream = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
        method: 'POST',
        headers: {
          'xi-api-key': ELEVEN_KEY,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text,
          model_id: ELEVEN_MODEL,
          voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.0, use_speaker_boost: true },
        }),
      });

      if (!upstream.ok) {
        // 401 (cle) / 402 (quota) / 429 (debit) : on relaie le code pour que
        // l'app bascule proprement sur la voix native.
        const status = [401, 402, 429].includes(upstream.status) ? upstream.status : 502;
        let detail = '';
        try { detail = (await upstream.text()).slice(0, 300); } catch { /* ignore */ }
        console.error('[TTS] ElevenLabs', upstream.status, detail);
        usage.refund('ttsChars', req.user, text.length);
        return res.status(status).json({ error: 'Synthèse vocale indisponible.' });
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      ttsCacheSet(hash, buf);
      res.set('Content-Type', 'audio/mpeg');
      res.set('X-TTS-Cache', 'miss');
      return res.send(buf);
    } catch (error) {
      console.error('[TTS] error', error);
      return res.status(502).json({ error: 'Erreur de synthèse vocale.' });
    }
  });

  // Collecte des rapports de violation CSP (envoyes par le navigateur en mode
  // report-only). Parseur dedie (content-type application/csp-report), debit
  // borne, journalisation compacte. Aucune donnee sensible ; toujours 204.
  app.post(
    '/api/csp-report',
    clientErrorLimiter,
    express.json({ type: ['application/csp-report', 'application/reports+json', 'application/json'], limit: '16kb' }),
    (req: any, res) => {
      try {
        const body: any = req.body || {};
        const r = body['csp-report'] || (Array.isArray(body) ? body[0]?.body : body) || {};
        const directive = r['violated-directive'] || r.effectiveDirective || r.violatedDirective || '?';
        const blocked = r['blocked-uri'] || r.blockedURL || '?';
        console.warn(`[CSP-REPORT] directive=${String(directive).slice(0, 80)} blocked=${String(blocked).slice(0, 200)}`);
      } catch { /* rapport malforme : ignore */ }
      res.status(204).end();
    },
  );

  // Le JWT embarque la version de session (tv) : si l'utilisateur réinitialise
  // son mot de passe ou est banni, tokenVersion est incrémenté en base et tous
  // les tokens émis avant deviennent immédiatement invalides.
  function createToken(userId: string, tokenVersion = 0) {
    return jwt.sign({ userId, tv: tokenVersion }, JWT_SECRET, { expiresIn: '30d' });
  }

  // Valide un utilisateur chargé en base contre le payload du token : compte
  // existant, non suspendu, et version de session à jour. Utilisé par l'API et
  // le handshake socket pour appliquer ban + révocation PARTOUT.
  function tokenStillValid(user: any, decoded: { tv?: number }): boolean {
    if (!user) return false;
    if (user.isBanned) return false;
    return (decoded.tv ?? 0) === (user.tokenVersion ?? 0);
  }

  const AUTH_COOKIE = 'plume_token';
  const AUTH_COOKIE_MAX_AGE = 30 * 24 * 60 * 60 * 1000; // 30 jours

  // Pose le JWT dans un cookie httpOnly : inaccessible au JavaScript (donc non
  // volable via XSS), contrairement à un stockage localStorage.
  function setAuthCookie(res: any, token: string) {
    res.cookie(AUTH_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: AUTH_COOKIE_MAX_AGE,
      path: '/',
    });
  }

  function clearAuthCookie(res: any) {
    res.clearCookie(AUTH_COOKIE, { path: '/' });
  }

  // Lit le token depuis l'en-tête Authorization (clients cross-origin / mobile)
  // ou, à défaut, depuis le cookie httpOnly (application web same-origin).
  function getTokenFromRequest(req: any): string | null {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const headerToken = authHeader.slice('Bearer '.length).trim();
      if (headerToken) return headerToken;
    }
    const cookieHeader = req.headers.cookie;
    if (cookieHeader) {
      const found = cookieHeader
        .split(';')
        .map((c: string) => c.trim())
        .find((c: string) => c.startsWith(`${AUTH_COOKIE}=`));
      if (found) return decodeURIComponent(found.slice(AUTH_COOKIE.length + 1));
    }
    return null;
  }

  const MIN_USER_AGE = 13;
  function birthDateGateOpen(user: any, req: any): boolean {
    if (isAdminUser(user)) return true;
    // Seuls les comptes Google (créés sans date de naissance) sont concernés :
    // l'inscription classique exige déjà la date (13 ans minimum).
    if (!user.googleId && !user.birthDate) return true;
    if (user.birthDate && ageInYears(new Date(user.birthDate)) >= MIN_USER_AGE) return true;
    const path = String(req.path || req.originalUrl || '').split('?')[0];
    return isSignupCompletionPath(req.method, path, user.id);
  }

  // Inscription incomplete (type de compte non choisi, ex. compte Google) :
  // memes routes ouvertes que pour la date de naissance, le reste est bloque.
  function signupGateOpen(user: any, req: any): boolean {
    if (isAdminUser(user) || user.signupCompleted !== false) return true;
    const path = String(req.path || req.originalUrl || '').split('?')[0];
    return isSignupCompletionPath(req.method, path, user.id);
  }

  // Moderation (sanctions, signalements, reglages) : voir src/server/moderation.ts.
  const moderation = createModeration({ prisma, requireAuth: (req, res, next) => requireAuth(req, res, next), isAdminUser, notify: (uid, n) => notifyUser(uid, n) });
  // Plafonds quotidiens des services payants/limites + envoi d'images signe.
  const usage = createUsageGuard({ prisma, requireAuth: (req, res, next) => requireAuth(req, res, next), isAdminUser, notify: (uid, n) => notifyUser(uid, n) });
  usage.register(app);

  // Jours de connexion (defis) : une ecriture par membre et par jour UTC au
  // plus, memorisee ici pour ne pas toucher la base a chaque requete.
  const loginDaysSeen = { day: '', ids: new Set<string>() };
  function recordLoginDay(userId: string) {
    const day = dayKey(Date.now());
    if (loginDaysSeen.day !== day) { loginDaysSeen.day = day; loginDaysSeen.ids = new Set(); }
    if (loginDaysSeen.ids.has(userId)) return;
    loginDaysSeen.ids.add(userId);
    // Jamais bloquant : une erreur ici ne doit pas refuser la requete.
    try {
      Promise.resolve(prisma.loginDay.createMany({ data: [{ userId, day }], skipDuplicates: true })).catch(() => { loginDaysSeen.ids.delete(userId); });
    } catch { loginDaysSeen.ids.delete(userId); }
  }

  async function requireAuth(req: any, res: any, next: any) {
    try {
      const token = getTokenFromRequest(req);
      if (!token) {
        return res.status(401).json({ error: 'Non connecté' });
      }
      const decoded = jwt.verify(token, JWT_SECRET) as { userId: string; tv?: number };
      const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
      if (!user) return res.status(401).json({ error: 'Utilisateur introuvable' });
      // Compte suspendu : l'accès à TOUTE l'API est coupé (pas seulement le
      // login), même avec un JWT encore chronologiquement valide.
      if (user.isBanned) return res.status(403).json({ error: 'Votre compte a été suspendu par un administrateur.' });
      // Token émis avant une révocation (reset de mot de passe…) : refusé.
      if (!tokenStillValid(user, decoded)) return res.status(401).json({ error: 'Session expirée, veuillez vous reconnecter.' });
      // Âge minimum : un compte sans date de naissance (ex. créé via Google) ou
      // de moins de 13 ans ne peut rien ÉCRIRE tant que son profil n'est pas
      // complété (seule la complétion du profil, la déconnexion et la suppression
      // du compte restent ouvertes).
      // Suspension temporaire : lecture seule (sauf contester / se deconnecter).
      if (req.method !== 'GET' && !/^\/api\/(appeals|me\/moderation|auth\/logout)/.test(req.path || req.originalUrl || '') && await moderation.suspended(user.id)) {
        return res.status(403).json({ error: 'Ton compte est temporairement suspendu par la moderation.', code: 'SUSPENDED' });
      }
      if (req.method !== 'GET' && !birthDateGateOpen(user, req)) {
        return res.status(403).json({ error: 'Renseignez votre date de naissance pour continuer.', code: 'BIRTHDATE_REQUIRED' });
      }
      if (req.method !== 'GET' && !signupGateOpen(user, req)) {
        return res.status(403).json({ error: 'Choisissez votre type de compte pour continuer.', code: 'SIGNUP_INCOMPLETE' });
      }
      // Langue préférée (pushs traduits) : en-tête X-App-Locale posé par le
      // client (langue de l'app), sinon Accept-Language. Écrit seulement si elle change.
      const preferredLocale = matchNotificationLocale(req.headers['x-app-locale']) ?? matchNotificationLocale(req.headers['accept-language']);
      if (preferredLocale && preferredLocale !== (user as any).locale) {
        prisma.user.update({ where: { id: user.id }, data: { locale: preferredLocale } }).catch(() => {});
      }
      req.user = user;
      recordLoginDay(user.id);
      next();
    } catch (err: any) {
      console.warn(`[AUTH] Echec authentification :`, err.message || err);
      return res.status(401).json({ error: 'Session invalide' });
    }
  }


  async function getUserFromAuthorizationHeader(req: any) {
    const token = getTokenFromRequest(req);
    if (!token) return null;
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as { userId: string; tv?: number };
      const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
      // Mêmes règles que requireAuth : un banni / un token révoqué = anonyme.
      return tokenStillValid(user, decoded) ? user : null;
    } catch {
      return null;
    }
  }

  // Authentification de la connexion WebSocket via le JWT (handshake).
  // Empêche un client anonyme d'écouter les notifications/messages d'autrui.
  io.use(async (socket, next) => {
    // Token via handshake.auth (clients mobiles) ou via le cookie httpOnly
    // envoyé automatiquement par le navigateur en same-origin. PAS via la
    // query string (elle finirait en clair dans les logs des proxys).
    const token =
      (socket.handshake.auth && (socket.handshake.auth as any).token) ||
      getTokenFromRequest(socket.request as any);
    if (!token) return next(new Error('Authentification requise'));
    try {
      const decoded = jwt.verify(String(token), JWT_SECRET) as { userId: string; tv?: number };
      // Vérification en base (comme requireAuth) : un compte suspendu ou un
      // token révoqué ne doit pas pouvoir garder un canal temps réel ouvert.
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, isBanned: true, tokenVersion: true },
      });
      if (!tokenStillValid(user, decoded)) return next(new Error('Session invalide'));
      (socket.data as any).userId = decoded.userId;
      return next();
    } catch {
      return next(new Error('Session invalide'));
    }
  });

  // Présence en ligne (style WhatsApp). Map userId → nombre de connexions
  // actives (un même utilisateur peut avoir plusieurs onglets/appareils).
  // Mono-instance : suffisant pour le déploiement actuel.
  const onlineUsers = new Map<string, number>();

  // Liste des membres d'un groupe (cache court) — utilisée par les relais
  // socket (saisie/appels de groupe). SÉCURITÉ : on ne fait JAMAIS confiance aux
  // memberIds fournis par le client (sinon un utilisateur pourrait envoyer de
  // fausses notifications « écrit… » ou de faux appels à n'importe qui). On
  // dérive toujours les membres de la base.
  // Blocage entre deux utilisateurs (cache court) : consulté par les relais
  // socket à haute fréquence (saisie, appels). Un utilisateur bloqué ne doit
  // plus pouvoir faire sonner ni « écrire à » sa victime — y compris en push.
  const blockPairCache = new Map<string, { blocked: boolean; exp: number }>();
  const isBlockedPair = async (aId: string | undefined, bId: string | undefined): Promise<boolean> => {
    if (!aId || !bId || aId === bId) return false;
    const key = aId < bId ? `${aId}:${bId}` : `${bId}:${aId}`;
    const now = Date.now();
    const cached = blockPairCache.get(key);
    if (cached && cached.exp > now) return cached.blocked;
    const blocked = await blockExistsBetween(aId, bId).catch(() => false);
    blockPairCache.set(key, { blocked, exp: now + 30_000 });
    return blocked;
  };

  // Pseudo (cache court) pour les relais socket : jamais pris du client.
  const usernameCache = new Map<string, { name: string; exp: number }>();
  // Menage periodique des caches a expiration (sinon ils grossissent sans fin
  // sur une instance qui ne redemarre jamais).
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of blockPairCache) if (v.exp <= now) blockPairCache.delete(k);
    for (const [k, v] of usernameCache) if (v.exp <= now) usernameCache.delete(k);
  }, 10 * 60_000).unref?.();
  const getSocketUsername = async (userId: string): Promise<string> => {
    const now = Date.now();
    const cached = usernameCache.get(userId);
    if (cached && cached.exp > now) return cached.name;
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { username: true } }).catch(() => null);
    const name = u?.username || '';
    usernameCache.set(userId, { name, exp: now + 60_000 });
    return name;
  };

  // Coupe immédiatement le canal temps réel d'un utilisateur (bannissement,
  // révocation de session). Fonctionne via l'adaptateur Redis en multi-instance.
  const disconnectUserSockets = (userId: string) => {
    try { io.in(`user:${userId}`).disconnectSockets(true); } catch { /* best-effort */ }
  };

  const groupMembersCache = new Map<string, { ids: string[]; exp: number }>();
  const getGroupMemberIds = async (groupId: string): Promise<string[]> => {
    const now = Date.now();
    const cached = groupMembersCache.get(groupId);
    if (cached && cached.exp > now) return cached.ids;
    const g = await prisma.readingGroup
      .findUnique({ where: { id: groupId }, select: { members: { select: { id: true } } } })
      .catch(() => null);
    const ids = g ? g.members.map((m) => m.id) : [];
    groupMembersCache.set(groupId, { ids, exp: now + 30_000 });
    return ids;
  };
  // Contacts autorisés à voir la présence d'un utilisateur : participants de ses
  // conversations, co-membres de ses clubs, abonnés/abonnements et amis, MOINS
  // les blocages (dans les deux sens). Recalculé à chaque `join`.
  const presenceContacts = new Map<string, Set<string>>();
  const loadPresenceContacts = async (userId: string, store = true): Promise<Set<string>> => {
    const [convs, groups, follows, friends, blocks] = await Promise.all([
      prisma.conversation.findMany({ where: { participants: { some: { id: userId } } }, select: { participants: { select: { id: true } } } }),
      prisma.readingGroup.findMany({ where: { members: { some: { id: userId } } }, select: { members: { select: { id: true } } } }),
      prisma.follow.findMany({ where: { OR: [{ followerId: userId }, { followingId: userId }] }, select: { followerId: true, followingId: true } }),
      prisma.friendship.findMany({ where: { status: 'ACCEPTED', OR: [{ requesterId: userId }, { receiverId: userId }] }, select: { requesterId: true, receiverId: true } }),
      prisma.blockedUser.findMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] }, select: { blockerId: true, blockedId: true } }),
    ]);
    const ids = new Set<string>();
    convs.forEach((c) => c.participants.forEach((p) => ids.add(p.id)));
    groups.forEach((g) => g.members.forEach((m) => ids.add(m.id)));
    follows.forEach((f) => { ids.add(f.followerId); ids.add(f.followingId); });
    friends.forEach((f) => { ids.add(f.requesterId); ids.add(f.receiverId); });
    blocks.forEach((b) => { ids.delete(b.blockerId); ids.delete(b.blockedId); });
    ids.delete(userId);
    if (store) presenceContacts.set(userId, ids);
    return ids;
  };
  const emitPresence = (userId: string, online: boolean) => {
    const contacts = presenceContacts.get(userId);
    if (!contacts) return;
    contacts.forEach((id) => io.to(`user:${id}`).emit('presence_update', { userId, online }));
  };
  const markOnline = (userId: string) => {
    const n = (onlineUsers.get(userId) || 0) + 1;
    onlineUsers.set(userId, n);
    if (n === 1) emitPresence(userId, true);
  };
  const markOffline = (userId: string) => {
    const n = (onlineUsers.get(userId) || 0) - 1;
    if (n <= 0) {
      onlineUsers.delete(userId);
      emitPresence(userId, false);
      presenceContacts.delete(userId);
    } else {
      onlineUsers.set(userId, n);
    }
  };

  // Appels de GROUPE (maillage WebRTC) : participants actifs par groupe.
  const groupCallParticipants = new Map<string, Set<string>>();
  const leaveGroupCall = (groupId: string, userId: string) => {
    const set = groupCallParticipants.get(groupId);
    if (!set || !set.has(userId)) return;
    set.delete(userId);
    set.forEach((id) => io.to(`user:${id}`).emit('group_call:participant_left', { groupId, userId }));
    if (set.size === 0) groupCallParticipants.delete(groupId);
  };

  io.on('connection', (socket) => {
    const authUserId = (socket.data as any).userId as string | undefined;
    console.log(`[SOCKET] utilisateur connecté - socketId: ${socket.id}`);

    // On ignore l'identifiant fourni par le client : un utilisateur ne peut
    // rejoindre que SA propre room, déduite du token vérifié.
    socket.on('join', () => {
      if (!authUserId) return;
      socket.join(`user:${authUserId}`);
      console.log(`[SOCKET] room join - userId: ${authUserId}, socketId: ${socket.id}`);
      socket.emit('joined', { userId: authUserId });
      // Présence : limitée aux CONTACTS (pas de diffusion globale). Un même
      // socket n'est compté qu'une fois, même s'il ré-émet `join`.
      const firstJoin = !(socket.data as any).presenceJoined;
      (socket.data as any).presenceJoined = true;
      const countOnline = () => {
        if (!firstJoin || !socket.connected) return;
        markOnline(authUserId);
        (socket.data as any).presenceCounted = true;
      };
      loadPresenceContacts(authUserId)
        .then((contacts) => {
          countOnline();
          socket.emit('presence_list', filterPresence(onlineUsers.keys(), contacts));
        })
        .catch(countOnline);

      // Rattrapage « remis » : à la connexion, on marque distribués les messages
      // reçus en attente et on prévient leurs expéditeurs (2 plumes blanches).
      (async () => {
        try {
          const convs = await prisma.conversation.findMany({ where: { participants: { some: { id: authUserId } } }, select: { id: true } });
          const ids = convs.map((c) => c.id);
          if (!ids.length) return;
          const pending = await prisma.message.findMany({ where: { conversationId: { in: ids }, senderId: { not: authUserId }, isDelivered: false }, select: { id: true, senderId: true } });
          if (!pending.length) return;
          await prisma.message.updateMany({ where: { id: { in: pending.map((m) => m.id) } }, data: { isDelivered: true } });
          const bySender = new Map<string, string[]>();
          for (const m of pending) { const a = bySender.get(m.senderId) || []; a.push(m.id); bySender.set(m.senderId, a); }
          for (const [sid, mids] of bySender) io.to(`user:${sid}`).emit('message_delivered', { messageIds: mids });
        } catch { /* best-effort */ }
      })();
    });

    // Accusé de distribution en direct : le destinataire confirme la réception
    // d'un message ; on le marque « remis » et on prévient l'expéditeur.
    socket.on('message_ack', async (p: { messageId: string }) => {
      if (!authUserId || !p?.messageId) return;
      try {
        // On ne fait confiance qu'au token : le message doit exister, l'accusé
        // doit venir d'un PARTICIPANT (autre que l'expediteur), et on notifie le
        // VRAI expediteur (jamais un senderId fourni par le client).
        const msg = await prisma.message.findUnique({
          where: { id: p.messageId },
          include: { conversation: { include: { participants: { select: { id: true } } } } },
        });
        if (!msg || msg.senderId === authUserId) return;
        if (!msg.conversation.participants.some((pp) => pp.id === authUserId)) return;
        await prisma.message.update({ where: { id: p.messageId }, data: { isDelivered: true } }).catch(() => {});
        socket.to(`user:${msg.senderId}`).emit('message_delivered', { messageIds: [p.messageId] });
      } catch { /* ignore */ }
    });

    // L'expediteur d'un « ecrit… » est TOUJOURS l'utilisateur du token
    // (anti-usurpation), et un blocage actif coupe le relais dans les deux sens.
    socket.on('typing', async (payload: { receiverId: string; kind?: string }) => {
      if (authUserId && payload?.receiverId) {
        if (await isBlockedPair(authUserId, payload.receiverId)) return;
        socket.to(`user:${payload.receiverId}`).emit('typing', { senderId: authUserId, receiverId: payload.receiverId, kind: payload.kind });
      }
    });

    socket.on('stop_typing', async (payload: { receiverId: string; kind?: string }) => {
      if (authUserId && payload?.receiverId) {
        if (await isBlockedPair(authUserId, payload.receiverId)) return;
        socket.to(`user:${payload.receiverId}`).emit('stop_typing', { senderId: authUserId, receiverId: payload.receiverId, kind: payload.kind });
      }
    });

    // Saisie dans un GROUPE : relayée aux VRAIS membres (issus de la base), et
    // seulement si l'expéditeur est lui-même membre. On ignore les memberIds du
    // client (anti-usurpation / anti-spam de fausses notifications).
    socket.on('group_typing', async (p: { groupId: string; senderName?: string; kind?: string }) => {
      if (!authUserId || !p?.groupId) return;
      const members = await getGroupMemberIds(p.groupId);
      if (!members.includes(authUserId)) return;
      // Nom dérivé de la base (jamais celui fourni par le client).
      const senderName = await getSocketUsername(authUserId);
      members.filter((id) => id !== authUserId).forEach((id) =>
        socket.to(`user:${id}`).emit('group_typing', { groupId: p.groupId, senderId: authUserId, senderName, kind: p.kind }));
    });
    socket.on('group_stop_typing', async (p: { groupId: string; kind?: string }) => {
      if (!authUserId || !p?.groupId) return;
      const members = await getGroupMemberIds(p.groupId);
      if (!members.includes(authUserId)) return;
      members.filter((id) => id !== authUserId).forEach((id) =>
        socket.to(`user:${id}`).emit('group_stop_typing', { groupId: p.groupId, senderId: authUserId, kind: p.kind }));
    });

    // ----- Signalisation WebRTC (appels audio) -----
    // Le serveur ne fait que RELAYER les messages de signalisation entre les
    // deux pairs (offre/réponse SDP + candidats ICE). Le flux audio lui-même
    // est pair-à-pair (P2P) et ne transite jamais par le serveur. L'identité de
    // l'appelant est déduite du token vérifié (authUserId), jamais du client.
    // Push d'appel entrant : si le destinataire n'est PAS connecté (donc HORS
    // de l'appli), on l'alerte via FCM pour qu'il sache qu'on l'appelle. S'il
    // est en ligne, l'overlay temps réel (socket) suffit → pas de doublon.
    const pushIncomingCall = async (toUserId: string, groupId?: string) => {
      try {
        if (!authUserId || !toUserId) return;
        if (onlineUsers.has(toUserId)) return;
        const caller = await prisma.user.findUnique({ where: { id: authUserId }, select: { username: true } });
        const callerName = caller?.username || 'Quelqu’un';
        let groupName: string | undefined;
        if (groupId) {
          const g = await prisma.readingGroup.findUnique({ where: { id: groupId }, select: { name: true } }).catch(() => null);
          groupName = g?.name || undefined;
        }
        const callee = await prisma.user.findUnique({ where: { id: toUserId }, select: { locale: true } }).catch(() => null);
        const callText = renderNotification(
          groupId ? (groupName ? 'groupCallNamed' : 'groupCall') : 'callIncoming',
          { actor: callerName, group: groupName || '' },
          callee?.locale,
        );
        await sendPushToUser(toUserId, {
          title: callText.title,
          body: callText.body,
          data: {
            category: 'call',
            callerId: authUserId,
            callerName,
            ...(groupId ? { groupId } : {}),
          },
        });
      } catch { /* best-effort */ }
    };

    // Chaque relais 1-1 : `from` fixé depuis le token, destinataire valide et
    // aucun blocage entre les deux. Seul `call:end` passe malgré un blocage, pour
    // qu'un appel en cours se termine proprement des deux côtés (aucune donnée).
    const validPeer = (to: unknown): to is string => typeof to === 'string' && !!to && to !== authUserId;
    // Appels desactives : aucun relais de signalisation (ni sonnerie, ni push).
    if (CALLS_ENABLED) {
    socket.on('call:offer', async (p: { to: string; sdp: any }) => {
      if (!authUserId || !validPeer(p?.to)) return;
      // Un blocage actif interdit d'appeler : ni sonnerie temps réel, ni push.
      if (await isBlockedPair(authUserId, p.to)) return;
      if (!callOfferAllowed(authUserId)) return;
      // Identité de l'appelant dérivée de la base (nom/avatar non usurpables).
      const me = await prisma.user.findUnique({ where: { id: authUserId }, select: { id: true, username: true, avatar: true } }).catch(() => null);
      if (!me) return;
      const caller = { id: me.id, name: me.username, avatar: me.avatar || '' };
      socket.to(`user:${p.to}`).emit('call:incoming', { from: authUserId, caller, callerProfile: caller, sdp: p.sdp });
      pushIncomingCall(p.to).catch(() => {});
    });
    socket.on('call:answer', async (p: { to: string; sdp: any }) => {
      if (!authUserId || !validPeer(p?.to)) return;
      if (await isBlockedPair(authUserId, p.to)) return;
      socket.to(`user:${p.to}`).emit('call:answered', { from: authUserId, sdp: p.sdp });
    });
    socket.on('call:ice', async (p: { to: string; candidate: any }) => {
      if (!authUserId || !validPeer(p?.to)) return;
      if (await isBlockedPair(authUserId, p.to)) return;
      socket.to(`user:${p.to}`).emit('call:ice', { from: authUserId, candidate: p.candidate });
    });
    socket.on('call:reject', async (p: { to: string }) => {
      if (!authUserId || !validPeer(p?.to)) return;
      if (await isBlockedPair(authUserId, p.to)) return;
      socket.to(`user:${p.to}`).emit('call:rejected', { from: authUserId });
    });
    socket.on('call:end', (p: { to: string }) => {
      if (!authUserId || !validPeer(p?.to)) return;
      socket.to(`user:${p.to}`).emit('call:ended', { from: authUserId });
    });

    // ----- Appels de GROUPE (maillage WebRTC, audio) -----
    // SÉCURITÉ : seuls les MEMBRES du groupe (vérifiés en base) peuvent rejoindre
    // et déclencher des invitations ; la liste invitée est dérivée de la base,
    // jamais des memberIds du client (anti-faux appels).
    socket.on('group_call:join', async (p: { groupId: string }) => {
      if (!authUserId || !p?.groupId) return;
      const members = await getGroupMemberIds(p.groupId);
      if (!members.includes(authUserId)) return;
      let set = groupCallParticipants.get(p.groupId);
      if (!set) { set = new Set(); groupCallParticipants.set(p.groupId, set); }
      // Liste des participants DÉJÀ en appel envoyée à l'arrivant (il créera les
      // connexions vers eux). Puis on l'ajoute et on prévient les autres.
      // memberIds : TOUS les membres du club (issus de la base) ; le client
      // n'accepte de signaux que de ces membres.
      socket.emit('group_call:participants', { groupId: p.groupId, userIds: Array.from(set), memberIds: members });
      set.add(authUserId);
      set.forEach((id) => { if (id !== authUserId) io.to(`user:${id}`).emit('group_call:participant_joined', { groupId: p.groupId, userId: authUserId }); });
      // Sonnerie : invite les MEMBRES (issus de la base) qui ne sont pas déjà en appel.
      members.filter((id) => id !== authUserId && !set!.has(id)).forEach((id) => {
        io.to(`user:${id}`).emit('group_call:invite', { groupId: p.groupId, from: authUserId, memberIds: members });
        pushIncomingCall(id, p.groupId).catch(() => {});
      });
    });
    socket.on('group_call:leave', (p: { groupId: string }) => {
      if (!authUserId || !p?.groupId) return;
      leaveGroupCall(p.groupId, authUserId);
    });
    // Relais de signalisation de groupe : l'émetteur ET le destinataire doivent
    // être membres du club (vérifié en base), `from` vient du token.
    const canGroupSignal = async (p: { groupId?: unknown; to?: unknown }): Promise<boolean> => {
      if (!authUserId || typeof p?.groupId !== 'string' || !validPeer(p?.to)) return false;
      const members = await getGroupMemberIds(p.groupId);
      return canRelayGroupSignal(members, authUserId, p.to as string);
    };
    socket.on('group_call:offer', async (p: { groupId: string; to: string; sdp: any }) => {
      if (!(await canGroupSignal(p))) return;
      socket.to(`user:${p.to}`).emit('group_call:offer', { groupId: p.groupId, from: authUserId, sdp: p.sdp });
    });
    socket.on('group_call:answer', async (p: { groupId: string; to: string; sdp: any }) => {
      if (!(await canGroupSignal(p))) return;
      socket.to(`user:${p.to}`).emit('group_call:answer', { groupId: p.groupId, from: authUserId, sdp: p.sdp });
    });
    socket.on('group_call:ice', async (p: { groupId: string; to: string; candidate: any }) => {
      if (!(await canGroupSignal(p))) return;
      socket.to(`user:${p.to}`).emit('group_call:ice', { groupId: p.groupId, from: authUserId, candidate: p.candidate });
    });

    }

    socket.on('disconnect', () => {
      console.log(`[SOCKET] utilisateur déconnecté - socketId: ${socket.id}`);
      if (authUserId) {
        if ((socket.data as any).presenceCounted) markOffline(authUserId);
        // Retire l'utilisateur des appels de groupe seulement s'il n'a plus
        // aucun autre socket ouvert (autre onglet / appareil encore en appel).
        if (!onlineUsers.has(authUserId)) {
          Array.from(groupCallParticipants.keys()).forEach((gid) => leaveGroupCall(gid, authUserId));
        }
      }
    });
  });

  // ----- Notifications push (FCM) : enregistrement des appareils -----
  app.post('/api/devices/register', requireAuth, async (req: any, res) => {
    try {
      const token = String(req.body?.token || '').trim();
      const platform = String(req.body?.platform || 'android').slice(0, 20);
      if (!token) return res.status(400).json({ error: 'token requis' });
      // Un jeton est unique : on le (ré)affecte à l'utilisateur courant.
      await prisma.deviceToken.upsert({
        where: { token },
        update: { userId: req.user.id, platform },
        create: { token, platform, userId: req.user.id },
      });
      res.status(201).json({ success: true });
    } catch (error) {
      console.error('[PUSH] register:', error);
      res.status(500).json({ error: 'Erreur lors de l’enregistrement de l’appareil.' });
    }
  });

  // Clé publique VAPID pour l'abonnement Web Push (PWA). Publique par nature ;
  // renvoie null si le Web Push n'est pas configuré (le client n'insiste pas).
  app.get('/api/push/vapid', (_req, res) => {
    res.json({ key: process.env.VAPID_PUBLIC_KEY || null });
  });

  // Configuration ICE (STUN/TURN) des appels WebRTC, PILOTABLE PAR ENV — le
  // jour où un vrai compte TURN est créé (ex. Metered, 0,5 Go/mois gratuit),
  // il suffit de définir TURN_URLS / TURN_USERNAME / TURN_CREDENTIAL sur
  // Render : les appels deviennent fiables SANS reconstruire l'application.
  // Sans env : repli sur STUN Google + relais public OpenRelay (best-effort).
  app.get('/api/webrtc/ice', requireAuth, (_req, res) => {
    // Credentials TURN : jamais mis en cache (rotation possible cote env).
    res.set('Cache-Control', 'no-store');
    const servers: any[] = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ];
    const turnUrls = (process.env.TURN_URLS || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (turnUrls.length && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
      servers.push({ urls: turnUrls, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL });
    } else {
      servers.push(
        { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
        { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
        { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
      );
    }
    res.json({ iceServers: servers });
  });

  app.post('/api/devices/unregister', requireAuth, async (req: any, res) => {
    try {
      const token = String(req.body?.token || '').trim();
      if (token) await prisma.deviceToken.deleteMany({ where: { token, userId: req.user.id } });
      res.json({ success: true });
    } catch (error) {
      console.error('[PUSH] unregister:', error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', message: 'Le serveur backend de PLUME fonctionne.', time: new Date().toISOString() });
  });

  // Android App Links : verification de propriete du domaine. On n'expose une
  // empreinte que si ANDROID_CERT_SHA256 est defini (sinon tableau vide -> pas de
  // fausse verification). Format attendu : empreinte(s) SHA-256 separees par des
  // virgules (AB:CD:...). Permet aux liens /r/<id> et /g/<code> d'ouvrir l'app.
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const raw = (process.env.ANDROID_CERT_SHA256 || '').trim();
    const fingerprints = raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [];
    if (!fingerprints.length) return res.json([]);
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: 'com.plume.app', sha256_cert_fingerprints: fingerprints },
      },
    ]);
  });

  // Telechargement direct de l'APK Android (testeurs, hors Play Store). Le
  // workflow android-release publie le dernier APK signe dans la release
  // GitHub « apk-latest » (depot public) ; ce lien stable y redirige toujours.
  app.get('/telecharger/android', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.redirect(302, 'https://github.com/udje266-cell/PLUME/releases/download/apk-latest/PLUME.apk');
  });

  app.get('/api/info', (_req, res) => {
    res.json({ appName: 'PLUME Platform', version: '1.0.0' });
  });

  // Auth
  app.post('/api/auth/otp/request', otpLimiter, async (req, res) => {
    try {
      const { email, reason } = req.body;
      if (!email || !reason) {
        return res.status(400).json({ error: 'Email et raison requis' });
      }

      const normalizedEmail = normalizeEmailInput(email);
      if (!normalizedEmail) return res.status(400).json({ error: 'E-mail invalide.' });

      if (reason === 'register' || reason === 'email_change') {
        // Dans les deux cas, l'adresse visée ne doit appartenir à personne :
        // le code envoyé PROUVE que le demandeur contrôle cette boîte mail.
        const existingUser = await prisma.user.findFirst({ where: { email: normalizedEmail } });
        if (existingUser) {
          return res.status(400).json({ error: 'Cet e-mail est déjà associé à un compte Plume.' });
        }
      } else if (reason === 'reset' || reason === 'account_delete') {
        // account_delete : confirmation de suppression pour les comptes sans mot
        // de passe ; même anti-énumération que le reset.
        const existingUser = await prisma.user.findFirst({ where: { email: normalizedEmail } });
        if (!existingUser) {
          // Anti-énumération : on renvoie la même réponse que si le compte
          // existait, sans générer ni envoyer de code.
          return res.json({ message: 'Si un compte existe, un code de validation a été envoyé.', email });
        }
      } else {
        return res.status(400).json({ error: 'Raison invalide.' });
      }

      // Plafond e-mails (Brevo gratuit : 300/jour) : par adresse et global.
      if (process.env.BREVO_API_KEY) {
        const mailQuotaErr = usage.take('email', { id: `mail:${normalizedEmail}` });
        if (mailQuotaErr) return res.status(429).json({ error: mailQuotaErr, quota: true });
      }
      console.log(`[OTP] Génération OTP pour ${normalizedEmail}`);
      const code = generateOtpCode();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

      // Delete existing OTP for this email and expired OTPs globally
      await prisma.otp.deleteMany({
        where: {
          OR: [
            { email: normalizedEmail },
            { expiresAt: { lt: new Date() } }
          ]
        }
      });

      // Save OTP code BEFORE calling sendOtpEmail()
      await prisma.otp.create({
        data: {
          email: normalizedEmail,
          code,
          expiresAt,
        },
      });
      console.log(`[OTP] Sauvegarde OTP réussie pour ${normalizedEmail}`);

      const emailConfigured = !!process.env.BREVO_API_KEY;
      const sent = await sendOtpEmail(email, code, reason);

      // INSCRIPTION : l'envoi d'e-mail ne doit JAMAIS bloquer la création d'un
      // compte. Si l'e-mail n'est pas configuré OU si l'envoi échoue (compte
      // Brevo neuf encore restreint, quota, domaine freemail refusé…), on
      // renvoie le code directement à l'app pour que l'inscription aboutisse.
      // (Sans risque de prise de contrôle : le compte n'existe pas encore et le
      // code ne permet de créer QUE ce compte-là, avec cette adresse.)
      if (reason === 'register') {
        if (sent.ok && emailConfigured) {
          return res.json({ message: 'Code OTP envoyé avec succès.', email });
        }
        // En PRODUCTION, on ne renvoie JAMAIS le code au client : un echec
        // d'envoi (Brevo indisponible/quota) ne doit pas permettre de creer un
        // compte lie a un e-mail qu'on ne controle pas (usurpation). On renvoie
        // une vraie erreur. Le fallback `devCode` reste uniquement hors prod.
        if (process.env.NODE_ENV === 'production') {
          return res.status(502).json({ error: "L'envoi de l'e-mail de vérification a échoué. Réessaie dans un moment." });
        }
        return res.json({
          message: sent.ok
            ? 'Code OTP (mode test : e-mail non configuré).'
            : "L'e-mail n'a pas pu être envoyé ; utilise le code affiché ci-dessous.",
          email,
          devCode: code,
          emailError: sent.ok ? undefined : (sent.reason || '').slice(0, 300),
        });
      }

      // RÉINITIALISATION / CHANGEMENT D'E-MAIL : on ne renvoie JAMAIS le code
      // (sinon prise de contrôle / appropriation d'une adresse d'autrui). Un
      // échec d'envoi est donc une vraie erreur ici.
      if (!emailConfigured) {
        return res.status(503).json({ error: "Opération indisponible : le service e-mail n'est pas configuré." });
      }
      if (!sent.ok) {
        return res.status(500).json({ error: "Échec de l'envoi de l'e-mail de validation. Réessaie dans un instant." });
      }

      res.json({ message: 'Code OTP envoyé avec succès.', email });
    } catch (error) {
      console.error('[PLUME OTP] Request error:', error);
      res.status(500).json({ error: "Erreur lors de la demande d'OTP." });
    }
  });

  app.post('/api/auth/register', authLimiter, async (req, res) => {
    try {
      if (!(await moderation.signupsOpen())) return res.status(503).json({ error: 'Les inscriptions sont momentanement fermees.', code: 'SWITCH' });
      const { username, email, password, role, gender, birthDate, avatar, bio, favoriteGenres, code } = req.body;
      if (!username || !email || !password || !code) return res.status(400).json({ error: 'username, email, password et code OTP sont requis' });

      if (!validatePassword(password)) {
        return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.' });
      }
      if (!validateUsername(username)) {
        return res.status(400).json({ error: "Le nom d'utilisateur doit contenir entre 3 et 30 caractères." });
      }
      if (typeof avatar === 'string' && avatar.length > IMAGE_FIELD_MAX) {
        return res.status(400).json({ error: 'Image de profil trop lourde (2 Mo maximum).' });
      }
      if (typeof bio === 'string' && bio.length > 500) {
        return res.status(400).json({ error: 'Bio trop longue (500 caractères maximum).' });
      }

      // Âge minimum (13 ans) : garde-fou requis vu les classifications de contenu.
      const birthErr = validateBirthDate(birthDate);
      if (birthErr) return res.status(400).json({ error: birthErr });
      const cleanUsername = String(username).trim();

      const normalizedEmail = normalizeEmailInput(email);
      if (!normalizedEmail) return res.status(400).json({ error: 'E-mail invalide.' });

      const existingUser = await prisma.user.findFirst({
        where: {
          OR: [
            { email: normalizedEmail },
            { username: { equals: cleanUsername, mode: 'insensitive' } }
          ]
        }
      });
      if (existingUser) {
        return res.status(400).json({ error: 'Cet utilisateur existe déjà' });
      }

      // Vérifie ET consomme le code (usage unique) avec compteur de tentatives.
      const otpCheck = await checkOtp(normalizedEmail, code, true);
      if (!otpCheck.ok) {
        console.log(`[OTP] Vérification échouée pour ${normalizedEmail}`);
        return res.status(otpCheck.status).json({ error: otpCheck.error });
      }
      console.log(`[OTP] Vérification réussie pour ${normalizedEmail}`);

      const passwordHash = await bcrypt.hash(password, 12);
      // SECURITE : l'inscription publique ne peut JAMAIS créer un administrateur.
      // Seuls 'Lecteur' et 'Auteur' sont acceptés ; tout le reste retombe sur
      // 'Lecteur'. (Le rôle admin se confère uniquement côté base / endpoint admin.)
      const safeRole = role === 'Auteur' ? 'Auteur' : 'Lecteur';
      const finalRole = roleToPrisma(safeRole);
      const finalGender = genderToPrisma(gender);

      console.log('[REGISTRATION] Tentative de création utilisateur avec les données normalisées :', {
        username: cleanUsername,
        email: normalizedEmail,
        role: finalRole,
        gender: finalGender,
      });

      const user = await prisma.user.create({
        data: {
          username: cleanUsername,
          email: normalizedEmail,
          passwordHash,
          role: finalRole,
          gender: finalGender,
          birthDate: birthDate ? new Date(birthDate) : null,
          avatar: avatar || null,
          bio: bio || '',
          favoriteGenres: JSON.stringify(boundedStringList(favoriteGenres, FAVORITE_GENRES_MAX, GENRE_NAME_MAX)),
        },
        include: { followers: true, following: true, blockedUsers: true },
      });
      console.log(`[AUTH] utilisateur authentifié - userId: ${user.id}, username: ${user.username} (inscription)`);
      const token = createToken(user.id, user.tokenVersion ?? 0);
      setAuthCookie(res, token);
      res.status(201).json({ token, user: serializeUser(user, true) });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Erreur lors de l'inscription" });
    }
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ error: 'email et password sont requis' });
      }
      // L'email est normalisé (trim + minuscules) à l'inscription : on aligne ici
      // (un espace résiduel ne doit pas faire échouer une connexion valide).
      const user = await prisma.user.findUnique({
        where: { email: email.trim().toLowerCase() },
        include: { followers: true, following: true, blockedUsers: true },
      });
      if (!user || !user.passwordHash) return res.status(401).json({ error: 'Identifiants incorrects' });
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) return res.status(401).json({ error: 'Identifiants incorrects' });
      // Compte suspendu par un administrateur : connexion refusée.
      if (user.isBanned) return res.status(403).json({ error: 'Votre compte a été suspendu par un administrateur.' });
      const token = createToken(user.id, user.tokenVersion ?? 0);
      setAuthCookie(res, token);
      res.json({ token, user: serializeUser(user, true) });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la connexion' });
    }
  });

  // ── « Continuer avec Google » ──
  // Reçoit un ID token Google (Web GIS ou plugin natif), le VÉRIFIE côté serveur
  // (signature + audience), puis : lie/retrouve le compte par googleId, sinon
  // par e-mail (anti-doublon), sinon crée un nouveau compte. Ouvre une session
  // (même JWT + cookie httpOnly que la connexion classique).
  app.post('/api/auth/google', authLimiter, async (req, res) => {
    try {
      if (!GOOGLE_CLIENT_IDS.length) {
        return res.status(503).json({ error: 'La connexion Google n’est pas configurée sur le serveur.' });
      }
      const idToken = String(req.body?.idToken || req.body?.credential || '');
      if (!idToken) return res.status(400).json({ error: 'Jeton Google manquant.' });

      let payload: any;
      try {
        payload = await verifyGoogleIdToken(idToken);
      } catch (e: any) {
        console.warn('[GOOGLE] jeton invalide :', e?.message);
        return res.status(401).json({ error: 'Jeton Google invalide ou expiré.' });
      }
      if (!payload || !payload.sub) return res.status(401).json({ error: 'Jeton Google invalide.' });
      // Defense en profondeur : on exige que l'e-mail Google soit EXPLICITEMENT
      // verifie (un claim absent est traite comme non verifie).
      if (payload.email_verified !== true) return res.status(403).json({ error: 'Adresse Google non vérifiée.' });

      const googleId: string = payload.sub;
      const email: string = String(payload.email || '').trim().toLowerCase();
      const fullName: string = payload.name || (email ? email.split('@')[0] : 'Plume');
      const picture: string | null = payload.picture || null;
      if (!email) return res.status(400).json({ error: 'Adresse e-mail absente du compte Google.' });

      const include = { followers: true, following: true, blockedUsers: true } as const;

      // 1) Compte déjà lié à ce compte Google.
      let user: any = await prisma.user.findUnique({ where: { googleId }, include });

      // 2) Sinon, compte existant avec CET e-mail → on lie le googleId (anti-doublon).
      if (!user) {
        const byEmail = await prisma.user.findUnique({ where: { email }, include });
        if (byEmail) {
          user = await prisma.user.update({
            where: { id: byEmail.id },
            data: { googleId, emailVerified: true, avatar: byEmail.avatar || picture },
            include,
          });
        }
      }

      // 3) Sinon, création automatique d'un nouveau compte à partir de Google.
      if (!user) {
        const username = await uniqueUsernameFrom(fullName);
        if (!(await moderation.signupsOpen())) return res.status(503).json({ error: 'Les inscriptions sont momentanement fermees.', code: 'SWITCH' });
        user = await prisma.user.create({
          data: {
            username,
            email,
            googleId,
            emailVerified: true,
            role: 'Lecteur',
            // Le type de compte (Lecteur/Auteur) est choisi juste apres, dans
            // l'ecran de fin d'inscription (POST /api/auth/complete-signup).
            signupCompleted: false,
            avatar: picture,
            bio: '',
            favoriteGenres: '[]',
          },
          include,
        });
        console.log(`[GOOGLE] nouveau compte cree - userId: ${user.id}, username: ${user.username}`);
      }

      if (user.isBanned) return res.status(403).json({ error: 'Votre compte a été suspendu par un administrateur.' });

      const token = createToken(user.id, user.tokenVersion ?? 0);
      setAuthCookie(res, token);
      console.log(`[AUTH] connexion Google - userId: ${user.id}, username: ${user.username}`);
      res.json({ token, user: serializeUser(user, true) });
    } catch (error) {
      console.error('[GOOGLE] ', error);
      res.status(500).json({ error: 'Erreur lors de la connexion Google.' });
    }
  });

  app.post('/api/auth/demo-login', authLimiter, async (req, res) => {
    try {
      // Cette route délivre un token sans mot de passe (prise de contrôle de
      // n'importe quel compte existant, admin compris) : elle exige un opt-in
      // EXPLICITE `ALLOW_DEMO_LOGIN=1` ET un environnement non-production. Ainsi
      // une simple méprise sur NODE_ENV (non défini, "staging"…) ne suffit plus
      // à l'ouvrir — il faut l'activer volontairement.
      if (process.env.ALLOW_DEMO_LOGIN !== '1' || process.env.NODE_ENV === 'production') {
        return res.status(404).json({ error: 'Route introuvable.' });
      }
      const { email, username, role, avatar, bio, birthDate, gender, favoriteGenres } = req.body;
      if (!email || !username) {
        return res.status(400).json({ error: 'Email et nom d’utilisateur requis' });
      }
      // Age minimum 13 ans (cohérent avec l'inscription) quand une date de
      // naissance est fournie : les comptes Google la renseignent après coup.
      if (birthDate) {
        const b = new Date(birthDate);
        if (isNaN(b.getTime()) || b >= new Date()) {
          return res.status(400).json({ error: 'Date de naissance invalide.' });
        }
        const years = (Date.now() - b.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
        if (years < 13) {
          return res.status(400).json({ error: 'Vous devez avoir au moins 13 ans.' });
        }
      }

      const normalizedEmail = email.toLowerCase();
      let user = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        include: { followers: true, following: true, blockedUsers: true },
      });

      if (!user) {
        if (!(await moderation.signupsOpen())) return res.status(503).json({ error: 'Les inscriptions sont momentanement fermees.', code: 'SWITCH' });
        user = await prisma.user.create({
          data: {
            username,
            email: normalizedEmail,
            passwordHash: await bcrypt.hash('Plume12345', 12),
            role: roleToPrisma(role),
            gender: genderToPrisma(gender),
            birthDate: birthDate ? new Date(birthDate) : null,
            avatar: avatar || null,
            bio: bio || '',
            favoriteGenres: JSON.stringify(favoriteGenres || []),
          },
          include: { followers: true, following: true, blockedUsers: true },
        });
      }

      console.log(`[AUTH DEMO] utilisateur connecté - userId: ${user.id}, username: ${user.username}`);
      const token = createToken(user.id, user.tokenVersion ?? 0);
      setAuthCookie(res, token);
      res.json({ token, user: serializeUser(user, true) });
    } catch (error) {
      console.error('[AUTH DEMO] Erreur lors du demo-login:', error);
      res.status(500).json({ error: 'Erreur serveur lors de la connexion démo.' });
    }
  });

  // Fin d'inscription (compte Google) : choix du type de compte + date de
  // naissance si absente. Autorise UNIQUEMENT tant que signupCompleted=false ;
  // ne consomme pas hasChangedRole. Ensuite, la regle normale s'applique.
  app.post('/api/auth/complete-signup', authLimiter, requireAuth, async (req: any, res) => {
    try {
      const me = req.user;
      const decision = resolveInitialRole(me.signupCompleted !== false, req.body?.initialRole);
      if (!decision.allowed || !decision.role) return res.status(decision.status ?? 400).json({ error: decision.error, field: 'role' });
      const data: any = { role: decision.role, signupCompleted: true };
      const birthDate = req.body?.birthDate;
      if (birthDate !== undefined && birthDate !== null && birthDate !== '') {
        const birthErr = validateBirthDate(birthDate);
        if (birthErr) return res.status(400).json({ error: birthErr, field: 'birthDate' });
        data.birthDate = new Date(birthDate);
      } else if (!me.birthDate && !isAdminUser(me)) {
        return res.status(400).json({ error: 'Date de naissance requise.', field: 'birthDate' });
      }
      // Garde atomique : un seul passage possible meme en cas de requetes concurrentes.
      const upd = await prisma.user.updateMany({ where: { id: me.id, signupCompleted: false }, data });
      if (upd.count !== 1) return res.status(409).json({ error: 'Inscription déjà terminée.' });
      const user = await prisma.user.findUnique({
        where: { id: me.id },
        include: { followers: true, following: true, blockedUsers: true },
      });
      res.json({ user: serializeUser(user, true) });
    } catch (error) {
      console.error('[AUTH] complete-signup :', error);
      res.status(500).json({ error: 'Erreur lors de la finalisation de l’inscription.' });
    }
  });

  app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
    try {
      const { email, password, code } = req.body;

      if (!email || !password) {
        return res.status(400).json({ error: 'Email et nouveau mot de passe requis.' });
      }

      if (!validatePassword(password)) {
        return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.' });
      }

      const normalizedEmail = normalizeEmailInput(email);
      if (!normalizedEmail) return res.status(400).json({ error: 'E-mail invalide.' });

      // La réinitialisation exige TOUJOURS un code OTP prouvant la possession de
      // la boîte mail — même pour une session déjà authentifiée. Sans cela, le
      // porteur d'un JWT encore valide (appareil partagé, token exfiltré)
      // pourrait fixer un nouveau mot de passe sans connaître l'ancien et
      // verrouiller le compte (contournement de la ré-authentification exigée
      // par « changer le mot de passe »). Un utilisateur connecté qui veut
      // changer son mot de passe passe par /api/auth/change-password.
      if (!code) {
        return res.status(400).json({ error: 'Code OTP requis.' });
      }
      const otpCheck = await checkOtp(normalizedEmail, code, true);
      if (!otpCheck.ok) {
        return res.status(otpCheck.status).json({ error: otpCheck.error });
      }

      const user = await prisma.user.findFirst({ where: { email: normalizedEmail } });
      if (!user) {
        // Le code OTP n'est généré que pour des comptes existants : à ce stade,
        // l'absence d'utilisateur reste traitée de façon générique
        // (anti-énumération).
        return res.status(400).json({ error: OTP_GENERIC_ERROR });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      // tokenVersion++ : tous les JWT émis AVANT la réinitialisation deviennent
      // invalides — un token volé ne survit pas à la reprise de contrôle du compte.
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      });
      disconnectUserSockets(user.id);

      res.json({ message: 'Mot de passe réinitialisé avec succès.' });
    } catch (error) {
      console.error('[PLUME] reset password error:', error);
      res.status(500).json({ error: 'Erreur lors de la réinitialisation du mot de passe.' });
    }
  });

  // CRÉATION d'un mot de passe par un utilisateur connecté qui n'en a PAS encore
  // (compte créé via Google). Aucun mot de passe actuel à vérifier — la session
  // authentifiée suffit. Refusé si un mot de passe existe déjà (utiliser alors
  // « changer le mot de passe »). Permet ensuite la connexion par e-mail + MDP.
  app.post('/api/auth/create-password', authLimiter, requireAuth, async (req: any, res) => {
    try {
      const { password } = req.body || {};
      if (!validatePassword(password)) {
        return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.' });
      }
      const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { id: true, passwordHash: true } });
      if (!user) return res.status(404).json({ error: 'Utilisateur introuvable.' });
      if (user.passwordHash) {
        return res.status(400).json({ error: 'Un mot de passe existe déjà. Utilisez « Changer le mot de passe ».' });
      }
      const passwordHash = await bcrypt.hash(password, 12);
      // Pas de tokenVersion++ : on ne déconnecte pas l'utilisateur qui vient de
      // définir son mot de passe (il reste sur sa session Google en cours).
      await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
      res.json({ message: 'Mot de passe créé avec succès.' });
    } catch (error) {
      console.error('[PLUME] create password error:', error);
      res.status(500).json({ error: 'Erreur lors de la création du mot de passe.' });
    }
  });

  // Changement de mot de passe par un utilisateur connecté : vérifie le mot de
  // passe actuel avant d'enregistrer le nouveau.
  app.post('/api/auth/change-password', authLimiter, requireAuth, async (req: any, res) => {
    try {
      const { currentPassword, newPassword } = req.body || {};
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'Mot de passe actuel et nouveau mot de passe requis.' });
      }
      if (!validatePassword(newPassword)) {
        return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.' });
      }
      const user = await prisma.user.findUnique({ where: { id: req.user.id } });
      if (!user || !user.passwordHash) {
        return res.status(400).json({ error: 'Aucun mot de passe défini pour ce compte.' });
      }
      const valid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!valid) {
        return res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
      }
      const passwordHash = await bcrypt.hash(newPassword, 12);
      // tokenVersion++ : déconnecte tous les AUTRES appareils/sessions. On
      // ré-émet un token frais pour que la session courante, elle, continue.
      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash, tokenVersion: { increment: 1 } },
        select: { tokenVersion: true },
      });
      const token = createToken(user.id, updated.tokenVersion);
      setAuthCookie(res, token);
      res.json({ message: 'Mot de passe mis à jour avec succès.', token });
    } catch (error) {
      console.error('[PLUME] change password error:', error);
      res.status(500).json({ error: 'Erreur lors du changement de mot de passe.' });
    }
  });

  app.post('/api/auth/verify-otp', otpVerifyLimiter, async (req, res) => {
    try {
      const { email, code } = req.body;
      if (!email || !code) {
        return res.status(400).json({ error: 'Email et code OTP requis.' });
      }

      const normalizedEmail = normalizeEmailInput(email);
      if (!normalizedEmail) return res.status(400).json({ error: 'E-mail invalide.' });
      // Pré-vérification sans consommer le code (consume=false) : il reste
      // utilisable pour l'inscription/réinitialisation finale.
      const otpCheck = await checkOtp(normalizedEmail, code, false);
      if (!otpCheck.ok) {
        console.log(`[OTP] Vérification échouée pour ${normalizedEmail}`);
        return res.status(otpCheck.status).json({ error: otpCheck.error });
      }
      console.log(`[OTP] Vérification réussie pour ${normalizedEmail}`);
      res.json({ message: 'Code OTP valide.' });
    } catch (error) {
      console.error('[PLUME OTP] Verify route error:', error);
      res.status(500).json({ error: 'Erreur lors de la vérification de l\'OTP.' });
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: any, res) => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.user.id },
        include: { followers: true, following: true, blockedUsers: true },
      });
      if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });
      res.json(serializeUser(user, true));
    } catch (error) {
      console.error('[AUTH] /me:', error);
      res.status(500).json({ error: 'Erreur serveur.' });
    }
  });

  // Statistiques REELLES des succes auteur de l'utilisateur connecte (abonnes,
  // commentaires/reactions recus, couvertures, resumes, series de jours,
  // horaires d'ecriture). ?tz=<fuseau IANA> : heures calculees en heure locale.
  app.get('/api/me/achievement-stats', requireAuth, async (req: any, res) => {
    try {
      const stats = await computeAuthorActivityStats(prisma, req.user.id, normalizeTimeZone(req.query.tz));
      res.set('Cache-Control', 'private, no-store');
      res.json(stats);
    } catch (error) {
      console.error('[ACHIEVEMENTS] stats:', error);
      res.status(500).json({ error: 'Erreur lors du calcul des statistiques.' });
    }
  });

  // Progression de certification calculée à partir des données réelles (même
  // source que le badge serveur), pour que l'UI n'affiche pas un pourcentage
  // localStorage divergent du badge.
  app.get('/api/me/certification', requireAuth, async (req: any, res) => {
    try {
      const role = roleFromPrisma(req.user.role);
      // Administrateur = propriétaire : tous les accomplissements débloqués + certifié.
      const ownerAllUnlocked = role === 'Administrateur';
      const stats = await computeAuthorStats(req.user.id, normalizeTimeZone(req.query.tz));
      const evalRes = countAndEvaluateCertification('Auteur', stats, req.user.id, ownerAllUnlocked);
      res.json({
        role,
        authorPercent: evalRes.authorPercent,
        authorUnlocked: evalRes.unlockedAuthorCount,
        authorTotal: 100,
        shouldCertify: ownerAllUnlocked || (role === 'Auteur' && evalRes.shouldCertify),
        isVerified: ownerAllUnlocked || Boolean(req.user.isVerified),
      });
    } catch (error) {
      console.error('[CERT] progression:', error);
      res.status(500).json({ error: 'Erreur lors du calcul de la certification.' });
    }
  });

  app.post('/api/auth/logout', (_req, res) => {
    clearAuthCookie(res);
    res.json({ success: true });
  });

  // « Me déconnecter partout » : tokenVersion++ invalide tous les JWT existants
  // (API + handshake socket), on coupe les sockets ouverts du compte, puis on
  // renvoie un NOUVEAU token pour garder l'appareil courant connecté.
  app.post('/api/auth/logout-all', requireAuth, async (req: any, res) => {
    try {
      const updated = await prisma.user.update({
        where: { id: req.user.id },
        data: { tokenVersion: { increment: 1 } },
        select: { tokenVersion: true },
      });
      disconnectUserSockets(req.user.id);
      const token = createToken(req.user.id, updated.tokenVersion);
      setAuthCookie(res, token);
      res.json({ success: true, token });
    } catch (error) {
      console.error('[AUTH] logout-all:', error);
      res.status(500).json({ error: 'Erreur lors de la déconnexion des appareils.' });
    }
  });

  // Users
  // Annuaire réservé aux CONNECTÉS : anonymement, cette route dumpait toute la
  // table (profils énumérables). Et sans `?limit`, on borne quand même la
  // réponse (les listes non paginées ne survivent pas à la croissance).
  app.get('/api/users', requireAuth, async (req: any, res) => {
    try {
      // Les emails ne sont exposés qu'aux administrateurs.
      const isAdmin = isAdminUser(req.user);
      const pagination = parsePagination(req);
      if (pagination.take === undefined) pagination.take = 500;
      // Listes legeres : seuls les identifiants des abonnes/suivis (pas les
      // lignes completes), les blocages uniquement pour SOI (jamais pour autrui).
      const users = await prisma.user.findMany({
        include: {
          followers: { select: { followerId: true } },
          following: { select: { followingId: true } },
          blockedUsers: { where: { blockerId: req.user.id }, select: { blockedId: true } },
        },
        orderBy: { createdAt: 'desc' },
        ...pagination,
      });
      res.json(users.map((u) => serializeUser(u, isAdmin || u.id === req.user.id, req.user.id)));
    } catch (error) {
      console.error('[PLUME] Erreur lors du chargement des utilisateurs :', error);
      res.status(500).json({ error: 'Erreur lors du chargement des utilisateurs' });
    }
  });

  // Suggestions « À découvrir » : UNIQUEMENT des membres aux mêmes tendances
  // littéraires (genres favoris, lus ou écrits en commun), triés par affinité
  // puis activité. Exclut soi-même, les comptes suivis, bloqués (deux sens) et
  // bannis. Aucun genre commun => liste vide (jamais de suggestion au hasard).
  const SUGGESTION_POOL = 300;
  const SUGGESTION_READS = 40;
  const storyGenresOf = (s: any): string[] => {
    const list = parseJsonArray(s?.genres);
    return list.length ? list : (s?.genre ? [s.genre] : []);
  };
  const tastesInclude = {
    stories: { where: { status: 'PUBLIE' as any }, select: { genre: true, genres: true }, take: 30 },
    readingHistory: { select: { story: { select: { genre: true, genres: true } } }, orderBy: { createdAt: 'desc' as const }, take: SUGGESTION_READS },
  };
  const tastesOf = (u: any) => ({
    favoriteGenres: parseJsonArray(u.favoriteGenres),
    writtenGenres: (u.stories || []).flatMap(storyGenresOf),
    readGenres: (u.readingHistory || []).flatMap((h: any) => storyGenresOf(h.story)),
  });
  const sendPeopleSuggestions = async (req: any, res: any) => {
    const { page, limit } = parseSuggestionPage(req.query || {});
    try {
      const me = await prisma.user.findUnique({
        where: { id: req.user.id },
        include: { ...tastesInclude, following: { select: { followingId: true } }, blockedUsers: { select: { blockedId: true } }, blockedBy: { select: { blockerId: true } } },
      });
      if (!me) return res.json({ items: [], total: 0, page, limit });
      const excluded = new Set<string>([
        me.id,
        PLUME_SYSTEM_ID,
        ...me.following.map((f: any) => f.followingId),
        ...me.blockedUsers.map((b: any) => b.blockedId),
        ...me.blockedBy.map((b: any) => b.blockerId),
      ]);
      const candidates = await prisma.user.findMany({
        where: { id: { notIn: Array.from(excluded) }, isBanned: false },
        include: { ...tastesInclude, followers: true, following: true, blockedUsers: true },
        orderBy: { updatedAt: 'desc' },
        take: SUGGESTION_POOL,
      });
      const ranked = rankByTaste(tastesOf(me), candidates.map((u: any) => ({
        user: u,
        tastes: tastesOf(u),
        activity: (u.stories?.length || 0) * 3 + (u.readingHistory?.length || 0) + (u.followers?.length || 0),
      })));
      const slice = ranked.slice((page - 1) * limit, page * limit);
      const items = slice.map(({ user, sharedGenres }) => {
        const { stories: _s, readingHistory: _r, ...rest } = user as any;
        return { ...serializeUser(rest, false, req.user.id), sharedGenres };
      });
      res.json({ items, total: ranked.length, page, limit });
    } catch (error) {
      console.error('[SUGGESTIONS] erreur:', error);
      res.status(500).json({ error: 'Suggestions indisponibles' });
    }
  };
  app.get('/api/users/suggestions', requireAuth, sendPeopleSuggestions);
  // Ancienne route conservée (même réponse paginée).
  app.get('/api/suggestions/people', requireAuth, sendPeopleSuggestions);

  app.get('/api/users/:id', async (req: any, res) => {
    try {
      const user = await prisma.user.findUnique({ where: { id: req.params.id }, include: { followers: true, following: true, blockedUsers: true } });
      if (!user) return res.status(404).json({ error: 'Utilisateur non trouvé' });
      // L'email n'est renvoyé que pour soi-même ou un administrateur.
      const requester = await getUserFromAuthorizationHeader(req);
      const includePrivate = requester?.id === user.id || isAdminUser(requester);
      res.json(serializeUser(user, includePrivate, requester?.id));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du chargement de l’utilisateur' });
    }
  });

  // Création directe d'utilisateur : réservée aux administrateurs. L'inscription
  // publique passe par /api/auth/otp/request + /api/auth/register (avec OTP).
  app.post('/api/users', requireAuth, async (req: any, res) => {
    try {
      if (!isAdminUser(req.user)) {
        return res.status(403).json({ error: 'Action interdite' });
      }
      const user = req.body;
      if (!user.username || !user.email) {
        return res.status(400).json({ error: 'username et email sont requis' });
      }
      if (user.password && !validatePassword(user.password)) {
        return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.' });
      }
      if (!validateUsername(user.username)) {
        return res.status(400).json({ error: "Le nom d'utilisateur doit contenir entre 3 et 30 caractères." });
      }
      const adminUsername = String(user.username).trim();
      const normalizedEmail = normalizeEmailInput(user.email);
      if (!normalizedEmail) return res.status(400).json({ error: 'E-mail invalide.' });
      const existingUser = await prisma.user.findFirst({ where: { OR: [{ email: normalizedEmail }, { username: { equals: adminUsername, mode: 'insensitive' } }] } });
      if (existingUser) return res.status(400).json({ error: 'Cet utilisateur existe déjà.' });
      const newUser = await prisma.user.create({
        data: {
          // L'id est généré par la base : on n'accepte pas d'id arbitraire.
          username: adminUsername,
          email: normalizedEmail,
          passwordHash: user.password ? await bcrypt.hash(user.password, 12) : null,
          role: roleToPrisma(user.role),
          gender: genderToPrisma(user.gender),
          birthDate: user.birthDate ? new Date(user.birthDate) : null,
          avatar: user.avatar || null,
          bio: user.bio || '',
          favoriteGenres: JSON.stringify(user.favoriteGenres || []),
        },
        include: { followers: true, following: true, blockedUsers: true },
      });
      res.status(201).json(serializeUser(newUser, true));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Erreur lors de la création de l'utilisateur" });
    }
  });

  const STATS_MAX_KEYS = 100;
  const STATS_MAX_VALUE = 10_000_000;
  function sanitizeUserStats(raw: unknown): Record<string, number> | undefined {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    const entries = Object.entries(raw as Record<string, unknown>);
    if (entries.length > STATS_MAX_KEYS) return undefined;
    const out: Record<string, number> = {};
    for (const [k, v] of entries) {
      if (k.length > 64 || typeof v !== 'number' || !Number.isFinite(v)) continue;
      out[k] = Math.max(0, Math.min(STATS_MAX_VALUE, Math.floor(v)));
    }
    return out;
  }

  app.put('/api/users/:id', requireAuth, async (req: any, res) => {
    try {
      const authUser = req.user;
      const isSelf = authUser.id === req.params.id;
      const isAdmin = isAdminUser(authUser);

      // Un utilisateur ne peut modifier que son propre profil (sauf admin).
      if (!isSelf && !isAdmin) {
        return res.status(403).json({ error: 'Action interdite' });
      }

      const user = req.body;

      // État actuel : nécessaire pour détecter un VRAI changement de pseudo/e-mail
      // et appliquer les délais (anti-abus).
      const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
      if (!existing) return res.status(404).json({ error: 'Utilisateur non trouvé' });

      const now = new Date();
      const DAY = 86_400_000;
      const USERNAME_COOLDOWN_DAYS = 30;
      const EMAIL_COOLDOWN_DAYS = 90;
      const fmt = (d: Date) => d.toLocaleDateString('fr-FR');

      const newUsername = typeof user.username === 'string' ? user.username.trim() : undefined;
      const newEmail = typeof user.email === 'string' ? user.email.toLowerCase().trim() : undefined;
      const usernameChanging = newUsername !== undefined && newUsername.length > 0 && newUsername !== existing.username;
      const emailChanging = newEmail !== undefined && newEmail.length > 0 && newEmail !== (existing.email || '').toLowerCase();

      // Délais de modification — appliqués côté SERVEUR (source de vérité), pas
      // seulement côté client. Les administrateurs en sont exemptés.
      if (!isAdmin) {
        if (usernameChanging && existing.usernameChangedAt) {
          const nextAllowed = new Date(existing.usernameChangedAt.getTime() + USERNAME_COOLDOWN_DAYS * DAY);
          if (now < nextAllowed) {
            return res.status(429).json({
              error: `Le nom d'utilisateur n'est modifiable qu'une fois tous les 30 jours. Prochaine modification possible le ${fmt(nextAllowed)}.`,
              field: 'username',
              nextChangeAt: nextAllowed.toISOString(),
            });
          }
        }
        if (emailChanging && existing.emailChangedAt) {
          const nextAllowed = new Date(existing.emailChangedAt.getTime() + EMAIL_COOLDOWN_DAYS * DAY);
          if (now < nextAllowed) {
            return res.status(429).json({
              error: `L'adresse e-mail n'est modifiable qu'une fois tous les 90 jours. Prochaine modification possible le ${fmt(nextAllowed)}.`,
              field: 'email',
              nextChangeAt: nextAllowed.toISOString(),
            });
          }
        }
      }

      // Unicité de l'e-mail s'il change (message clair plutôt qu'erreur Prisma opaque).
      if (emailChanging) {
        const taken = await prisma.user.findFirst({ where: { email: newEmail, id: { not: req.params.id } }, select: { id: true } });
        if (taken) return res.status(409).json({ error: 'Cet e-mail est déjà utilisé par un autre compte.' });
      }

      // PREUVE DE PROPRIÉTÉ de la nouvelle adresse : un code OTP envoyé à la
      // NOUVELLE boîte mail est exigé (sinon on peut s'approprier l'adresse de
      // quelqu'un d'autre). Les administrateurs en sont exemptés.
      if (emailChanging && !isAdmin) {
        const emailOtp = typeof user.emailOtp === 'string' ? user.emailOtp.trim() : '';
        if (!emailOtp) {
          return res.status(400).json({
            error: 'Un code de confirmation envoyé à la nouvelle adresse est requis.',
            field: 'email',
            otpRequired: true,
          });
        }
        const otpCheck = await checkOtp(newEmail, emailOtp, true);
        if (!otpCheck.ok) {
          return res.status(otpCheck.status).json({ error: otpCheck.error, field: 'email' });
        }
      }

      // Borne la longueur de la bio (anti-bloat des objets utilisateur).
      if (typeof user.bio === 'string' && user.bio.length > 500) {
        return res.status(400).json({ error: 'Bio trop longue (500 caractères maximum).' });
      }
      // Pseudo : format vérifié aussi en mise à jour (pas seulement à l'inscription).
      if (usernameChanging && !validateUsername(newUsername)) {
        return res.status(400).json({ error: "Le nom d'utilisateur doit contenir entre 3 et 30 caractères.", field: 'username' });
      }
      // Images (URL ou base64) plafonnées : la base ne stocke pas des dizaines
      // de Mo resservis ensuite à tous les clients.
      // Seules les images MODIFIEES sont revalidees : une banniere deja en base
      // (ancien format) ne doit pas faire echouer l'enregistrement d'un autre
      // champ (vitrine de trophees, bio...).
      const avatarChanging = typeof user.avatar === 'string' && user.avatar !== (existing.avatar || '');
      const bannerChanging = typeof user.banner === 'string' && user.banner !== (existing.banner || '');
      if (avatarChanging && user.avatar.length > IMAGE_FIELD_MAX) {
        return res.status(400).json({ error: 'Image de profil trop lourde (2 Mo maximum).' });
      }
      if (bannerChanging && user.banner.length > IMAGE_FIELD_MAX) {
        return res.status(400).json({ error: 'Bannière trop lourde (2 Mo maximum).' });
      }
      // Bannière : data:image, https, et vidéo seulement depuis le Cloudinary de ce cloud.
      if (bannerChanging && user.banner
        && !isAcceptableBannerUrl(user.banner, process.env.VITE_CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME || '')) {
        return res.status(400).json({ error: 'Bannière invalide.', field: 'banner' });
      }
      // Date de naissance : si fournie, revalider (13+, non future, valide) —
      // même règle qu'à l'inscription. Empêche une date invalide/mineure d'être
      // persistée (et un `new Date(invalide)` de faire échouer l'update en 500).
      if (user.birthDate !== undefined && user.birthDate !== null && user.birthDate !== '') {
        const birthErr = validateBirthDate(user.birthDate);
        if (birthErr) return res.status(400).json({ error: birthErr, field: 'birthDate' });
      }

      // Banniere de la boutique : seulement si elle est achetee.
      if (typeof user.commentBanner === 'string' && user.commentBanner.startsWith('banner_')) {
        const owns = await prisma.userItem.findUnique({ where: { userId_itemId: { userId: req.params.id, itemId: user.commentBanner } } });
        if (!owns) return res.status(403).json({ error: 'Banniere non achetee.', field: 'commentBanner' });
      }
      // Banniere « couronne » : reservee aux detenteurs d'une legende (verifie ici).
      if (user.commentBanner === 'crown') {
        const legends = publicProjection(migrateUnlocks(readLegendUnlocks((existing as any).legendaryUnlocks)).unlocks);
        if (!legends.length) return res.status(403).json({ error: 'Banniere reservee aux detenteurs d\'une legende.', field: 'commentBanner' });
      }
      const ownedLegendIds = new Set(
        publicProjection(migrateUnlocks(readLegendUnlocks((existing as any).legendaryUnlocks)).unlocks).map((l: any) => l.id as string),
      );
      const badPref = invalidPreferenceField(user);
      if (badPref) return res.status(400).json({ error: 'Préférence invalide.', field: badPref });

      // Champs librement modifiables par le propriétaire du compte.
      // (pseudo/e-mail ajoutés conditionnellement plus bas, avec horodatage.)
      const data: any = {
        bio: user.bio ?? undefined,
        avatar: user.avatar ?? undefined,
        banner: user.banner ?? undefined,
        gender: user.gender ? genderToPrisma(user.gender) : undefined,
        birthDate: user.birthDate ? new Date(user.birthDate) : undefined,
        favoriteGenres: Array.isArray(user.favoriteGenres) ? JSON.stringify(boundedStringList(user.favoriteGenres, FAVORITE_GENRES_MAX, GENRE_NAME_MAX)) : undefined,
        customStickers: Array.isArray(user.customStickers) ? JSON.stringify(capTotalSize(boundedStringList(user.customStickers, CUSTOM_STICKERS_MAX, IMAGE_FIELD_MAX), CUSTOM_STICKERS_TOTAL_MAX)) : undefined,
        showFollowers: user.showFollowers,
        showFollowing: user.showFollowing,
        showFriends: user.showFriends,
        showMentions: user.showMentions,
        privateProfile: user.privateProfile,
        showBooksRead: user.showBooksRead,
        showBooksWritten: user.showBooksWritten,
        showPalmares: user.showPalmares,
        showPlumePopularity: user.showPlumePopularity,
        showGender: user.showGender,
        allowMessages: user.allowMessages,
        whoCanFollow: user.whoCanFollow,
        whoCanComment: user.whoCanComment,
        readingTheme: user.readingTheme,
        readingFontSize: user.readingFontSize,
        readingFontFamily: user.readingFontFamily,
        readingFullscreen: user.readingFullscreen,
        autoSaveEnabled: user.autoSaveEnabled,
        confirmDeleteStory: user.confirmDeleteStory,
        // Vitrine : 3 emplacements max, champs bornes (id, titre, palier). Une
        // legende n'y figure que si elle est REELLEMENT obtenue.
        showcase: user.showcase === undefined ? undefined : (Array.isArray(user.showcase)
          ? user.showcase.slice(0, 3).filter((x: any) => x && typeof x.id === 'string'
            && (!x.id.startsWith('l_') || ownedLegendIds.has(x.id.slice(2)))).map((x: any) => ({
              id: String(x.id).slice(0, 64),
              title: typeof x.title === 'string' ? x.title.slice(0, 120) : '',
              tier: ['bronze', 'silver', 'gold'].includes(x.tier) ? x.tier : null,
            }))
          : null),
        showcaseEnabled: typeof user.showcaseEnabled === 'boolean' ? user.showcaseEnabled : undefined,
        legendFlairEnabled: typeof user.legendFlairEnabled === 'boolean' ? user.legendFlairEnabled : undefined,
        // Banniere de commentaire : id du catalogue uniquement (null = aucune).
        commentBanner: user.commentBanner === null ? null : (typeof user.commentBanner === 'string' && COMMENT_BANNER_IDS.includes(user.commentBanner) ? user.commentBanner : undefined),
        // Statistiques de succes : objet de compteurs (UserStats). On n'ecrase
        // que si un objet est fourni (jamais avec autre chose).
        // Schéma borné (compteurs numériques finis, nombre de clés limité) ;
        // `undefined` si invalide. hasChangedRole n'est JAMAIS piloté par le
        // client (posé par le serveur lors d'un changement de rôle).
        stats: sanitizeUserStats(user.stats),
      };
      if (isAdmin && typeof user.hasChangedRole === 'boolean') data.hasChangedRole = user.hasChangedRole;

      // Pseudo / e-mail : appliqués SEULEMENT s'ils changent réellement, avec
      // horodatage du changement (sert au calcul des délais). Un changement par
      // un admin n'enclenche pas de cooldown pour l'utilisateur.
      if (usernameChanging) {
        data.username = newUsername;
        if (!isAdmin) data.usernameChangedAt = now;
      }
      if (emailChanging) {
        data.email = newEmail;
        if (!isAdmin) data.emailChangedAt = now;
        // La nouvelle adresse vient d'être prouvée par OTP (sauf action admin,
        // où elle reste à re-vérifier par l'utilisateur).
        data.emailVerified = !isAdmin;
      }

      // isVerified n'est JAMAIS piloté par le client : la certification est
      // recalculée par le serveur depuis des données autoritatives (voir plus
      // bas). Seul un administrateur peut forcer manuellement le badge.
      let adminSetVerification = false;
      if (isAdmin && user.isVerified !== undefined) {
        data.isVerified = Boolean(user.isVerified);
        adminSetVerification = true;
      }

      // Changement de rôle : on interdit toute auto-promotion en
      // Administrateur. Seul un admin peut accorder ce rôle.
      // Pour un non-admin : Lecteur <-> Auteur UNE seule fois (règle serveur).
      if (user.role !== undefined) {
        const requestedRole = roleToPrisma(user.role);
        if (isAdmin) {
          data.role = requestedRole;
        } else {
          const decision = resolveSelfRoleChange(roleToPrisma(existing.role), requestedRole, !!existing.hasChangedRole);
          if (!decision.allowed) return res.status(403).json({ error: decision.error, field: 'role' });
          if (decision.changed) {
            data.role = requestedRole;
            data.hasChangedRole = true;
          }
        }
      }

      // Champs de modération : réservés aux administrateurs.
      if (isAdmin) {
        data.isFlagged = user.isFlagged;
        data.flagReason = user.flagReason;
        if (user.featured !== undefined) data.featured = Boolean(user.featured);
      }

      const updatedUser = await prisma.user.update({
        where: { id: req.params.id },
        data,
        include: { followers: true, following: true, blockedUsers: true },
      });

      // Invalidate public snapshots immediately when sharing permissions change.
      // The event carries no profile or reading data; every client rechecks access.
      if (updatedUser.showBooksRead !== existing.showBooksRead || updatedUser.privateProfile !== existing.privateProfile) {
        // Uniquement l'utilisateur et ses contacts (abonnés, conversations,
        // clubs) — les seuls susceptibles d'afficher sa lecture en direct.
        const targetId = req.params.id;
        io.to(`user:${targetId}`).emit('reading_progress_changed');
        loadPresenceContacts(targetId, false)
          .then((ids) => ids.forEach((id) => io.to(`user:${id}`).emit('reading_progress_changed')))
          .catch(() => {});
      }

      // Sauf override admin explicite, on (re)calcule la certification d'après
      // les données réelles (rôle Auteur + accomplissements DB).
      if (!adminSetVerification) {
        const fresh = await prisma.user.findUnique({ where: { id: req.params.id }, include: { followers: true, following: true, blockedUsers: true } });
        await recomputeCertification(req.params.id);
        const reloaded = await prisma.user.findUnique({ where: { id: req.params.id }, include: { followers: true, following: true, blockedUsers: true } });
        return res.json(serializeUser(reloaded || fresh || updatedUser, true));
      }
      res.json(serializeUser(updatedUser, true));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la modification du profil.' });
    }
  });

  // Suppression de compte (RGPD + exigence obligatoire Apple/Google pour les
  // apps avec comptes). Un utilisateur supprime son propre compte ; un admin
  // peut supprimer n'importe quel compte. Les données liées (récits, chapitres,
  // commentaires, likes, favoris, follows, messages, notifications…) partent en
  // cascade via les relations onDelete: Cascade du schéma Prisma.
  app.delete('/api/users/:id', requireAuth, async (req: any, res) => {
    try {
      const authUser = req.user;
      const isSelf = authUser.id === req.params.id;
      const isAdmin = isAdminUser(authUser);
      if (!isSelf && !isAdmin) return res.status(403).json({ error: 'Action interdite' });

      const existing = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, email: true, passwordHash: true } });
      if (!existing) return res.status(404).json({ error: 'Utilisateur introuvable' });

      // RÉ-AUTHENTIFICATION pour une auto-suppression : un JWT volé ou un
      // appareil partagé ne suffit pas. Mot de passe si le compte en a un,
      // sinon code e-mail (raison `account_delete`).
      if (isSelf) {
        if (existing.passwordHash) {
          const password = typeof req.body?.password === 'string' ? req.body.password : '';
          const valid = password ? await bcrypt.compare(password, existing.passwordHash) : false;
          if (!valid) return res.status(401).json({ error: 'Mot de passe incorrect.', reauthRequired: true });
        } else {
          const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
          if (!code) return res.status(400).json({ error: 'Un code de confirmation envoyé par e-mail est requis.', reauthRequired: true });
          const otpCheck = await checkOtp(existing.email.toLowerCase(), code, true);
          if (!otpCheck.ok) return res.status(otpCheck.status).json({ error: otpCheck.error, reauthRequired: true });
        }
      }

      // Jetons push (FCM) : colonne userId sans relation FK -> non couverte par
      // la cascade en base. On la nettoie explicitement quel que soit le chemin
      // de suppression (RGPD : la donnée d'appareil ne doit pas survivre).
      await prisma.deviceToken.deleteMany({ where: { userId: req.params.id } });

      // Sauvegarde des groupes : si l'utilisateur supprime est PROPRIETAIRE d'un
      // groupe qui compte d'autres membres actifs, on transfere la propriete au
      // membre qui a REJOINT le groupe le plus tot (GroupMember.joinedAt), sinon
      // le `onDelete: Cascade` sur creatorId detruirait le groupe et les messages
      // des autres membres.
      // Transfert de propriété des groupes : exécuté dans la MÊME transaction que
      // la suppression (pas d'état partiel en cas d'échec au milieu).
      const transferOwnedGroups = async (tx: any): Promise<Array<{ groupId: string; heir: string }>> => {
        const transfers: Array<{ groupId: string; heir: string }> = [];
        const ownedGroups = await tx.readingGroup.findMany({ where: { creatorId: req.params.id }, select: { id: true } });
        for (const g of ownedGroups) {
          // Heritier = membre ACTIF le plus ancien par date d'adhesion reelle.
          const heirMember = await tx.groupMember.findFirst({
            where: { groupId: g.id, status: 'active', userId: { not: req.params.id } },
            orderBy: { joinedAt: 'asc' },
            select: { userId: true },
          });
          const heir = heirMember?.userId;
          if (!heir) continue; // groupe vide : le cascade le supprime
          await tx.readingGroup.update({ where: { id: g.id }, data: { creatorId: heir } });
          await tx.groupMember.upsert({
            where: { groupId_userId: { groupId: g.id, userId: heir } },
            update: { role: 'owner', status: 'active' },
            create: { groupId: g.id, userId: heir, role: 'owner', status: 'active' },
          });
          transfers.push({ groupId: g.id, heir });
        }
        return transfers;
      };
      let transfers: Array<{ groupId: string; heir: string }> = [];

      try {
        // Voie rapide : transfert + suppression atomiques, la cascade fait le reste.
        transfers = await prisma.$transaction(async (tx) => {
          const done = await transferOwnedGroups(tx);
          await tx.user.delete({ where: { id: req.params.id } });
          return done;
        });
      } catch (delErr: any) {
        // Contrainte de clé étrangère (cascade absente pour une relation) :
        // on nettoie explicitement TOUTES les données rattachées, puis on
        // supprime l'utilisateur. La suppression aboutit dans tous les cas.
        const isFk = delErr?.code === 'P2003' || /foreign key|constraint/i.test(String(delErr?.message || ''));
        console.warn(`[DELETE-USER] delete direct echoue (${delErr?.code || '?'}) -> nettoyage explicite`, delErr?.message);
        if (!isFk) throw delErr;
        // La transaction a été annulée : on refait le transfert (atomique) avant
        // le nettoyage explicite, pour ne pas détruire les groupes des autres.
        transfers = await prisma.$transaction((tx) => transferOwnedGroups(tx));
        await deleteUserEverything(req.params.id);
      }

      // Vérification : l'utilisateur ne doit plus exister.
      const stillThere = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true } });
      if (stillThere) {
        console.error(`[DELETE-USER] ECHEC : ${req.params.id} existe encore apres suppression.`);
        return res.status(500).json({ error: 'La suppression n’a pas abouti. Réessaie.' });
      }
      transfers.forEach(({ groupId, heir }) => io.to(`user:${heir}`).emit('group_updated', { id: groupId }));
      disconnectUserSockets(req.params.id);

      // L'utilisateur qui supprime SON compte voit aussi sa session révoquée.
      if (isSelf) res.clearCookie(AUTH_COOKIE, { path: '/' });
      res.status(204).end();
    } catch (error: any) {
      console.error('[DELETE-USER]', error?.code, error?.message, error);
      res.status(500).json({ error: 'Erreur lors de la suppression du compte.' });
    }
  });

  // Suspension / réactivation d'un compte (modération). RÉSERVÉ aux admins.
  // Bannir = bloquer la connexion + dépublier les récits (données préservées,
  // donc réversible). `{ banned: false }` réactive le compte.
  app.post('/api/users/:id/ban', requireAuth, async (req: any, res) => {
    try {
      if (!isAdminUser(req.user)) {
        return res.status(403).json({ error: 'Action réservée aux administrateurs.' });
      }
      if (req.user.id === req.params.id) {
        return res.status(400).json({ error: 'Un administrateur ne peut pas se suspendre lui-même.' });
      }
      const target = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, role: true } });
      if (!target) return res.status(404).json({ error: 'Utilisateur introuvable.' });
      if (isAdminUser(target)) {
        return res.status(403).json({ error: 'Impossible de suspendre un autre administrateur.' });
      }

      const banned = req.body?.banned !== false; // défaut = suspendre
      // À la suspension : tokenVersion++ pour invalider immédiatement les JWT en
      // circulation (double filet avec le refus isBanned de requireAuth : de
      // vieux tokens ne redeviennent pas valides après une réactivation).
      await prisma.user.update({
        where: { id: req.params.id },
        data: { isBanned: banned, ...(banned ? { tokenVersion: { increment: 1 } } : {}) },
      });
      if (banned) disconnectUserSockets(req.params.id);

      // À la suspension, on dépublie ses récits (retirés du public, données
      // conservées) ; à la réactivation, on ne re-publie pas automatiquement.
      if (banned) {
        await prisma.story.updateMany({ where: { authorId: req.params.id, status: 'PUBLIE' }, data: { status: 'BROUILLON' } });
      }

      res.json({ success: true, banned });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la suspension du compte.' });
    }
  });

  // Signalement d'un compte : tout utilisateur connecté peut signaler, mais
  // seul ce flux (et non un PUT arbitraire) peut positionner isFlagged.
  // Signalement d'une ŒUVRE par un lecteur. Avant, l'app passait par la
  // modification de l'œuvre (réservée à l'auteur) : le serveur refusait en
  // silence et l'admin ne recevait rien. Les admins sont notifiés à chaque
  // signalement ; l'œuvre n'est masquée qu'au-delà d'un seuil de lecteurs
  // distincts (un compte isolé ne peut pas faire disparaître un livre).
  app.post('/api/stories/:id/report', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const story = await prisma.story.findUnique({ where: { id: req.params.id }, select: { id: true, title: true, authorId: true, isFlagged: true, status: true } });
      // Un brouillon d'autrui est traité comme inexistant (pas de sonde d'existence).
      if (!story || (story.status !== 'PUBLIE' && story.authorId !== req.user.id)) return res.status(404).json({ error: 'Œuvre introuvable' });
      if (story.authorId === req.user.id) return res.status(400).json({ error: 'Vous ne pouvez pas signaler votre propre œuvre.' });
      const reason = typeof req.body?.reason === 'string' && req.body.reason.trim() ? req.body.reason.trim().slice(0, 500) : null;
      const alreadyReported = await prisma.storyReport.findUnique({
        where: { reporterId_storyId: { reporterId: req.user.id, storyId: story.id } },
        select: { id: true },
      });
      await prisma.storyReport.upsert({
        where: { reporterId_storyId: { reporterId: req.user.id, storyId: story.id } },
        update: { reason },
        create: { reporterId: req.user.id, storyId: story.id, reason },
      });
      const count = await prisma.storyReport.count({ where: { storyId: story.id } });
      let flagged = story.isFlagged;
      if (!story.isFlagged && count >= REPORT_FLAG_THRESHOLD) {
        await prisma.story.update({ where: { id: story.id }, data: { isFlagged: true, flagReason: reason || `Signalée par ${count} lecteurs` } });
        flagged = true;
      }
      // Admins notifiés UNIQUEMENT au premier signalement de ce lecteur (une
      // répétition ne fait que mettre à jour le motif, sans spam).
      const admins = alreadyReported ? [] : await prisma.user.findMany({ where: { role: 'Administrateur' }, select: { id: true } });
      for (const a of admins) {
        const notification = await prisma.notification.create({
          data: {
            userId: a.id,
            type: 'STORY_REPORT' as any,
            ...notificationContent(reason ? 'storyReportReason' : 'storyReport', {
              actor: req.user.username || '', story: story.title, count, reason: reason ? reason.slice(0, 120) : '',
            }),
            data: { storyId: story.id, storyTitle: story.title, actorId: req.user.id, actorName: req.user.username, actorAvatar: req.user.avatar || '' } as any,
          },
        });
        notifyUser(a.id, notification);
      }
      console.log(`[REPORT] oeuvre ${story.id} signalee par ${req.user.id} (total distinct: ${count})`);
      res.json({ success: true, reportCount: count, isFlagged: flagged });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du signalement.' });
    }
  });

  app.post('/api/users/:id/report', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const reportedId = req.params.id;
      if (reportedId === req.user.id) {
        return res.status(400).json({ error: 'Vous ne pouvez pas vous signaler vous-même.' });
      }
      const { reason } = req.body || {};
      const target = await prisma.user.findUnique({ where: { id: reportedId }, select: { id: true, isFlagged: true } });
      if (!target) return res.status(404).json({ error: 'Utilisateur introuvable' });

      const cleanReason = typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 500) : null;

      // Un seul signalement par couple (reporter, signalé) : idempotent, donc un
      // utilisateur ne peut pas gonfler le compteur en répétant l'appel.
      await prisma.report.upsert({
        where: { reporterId_reportedId: { reporterId: req.user.id, reportedId } },
        update: { reason: cleanReason },
        create: { reporterId: req.user.id, reportedId, reason: cleanReason },
      });

      // Le compte n'est marqué pour modération qu'au-delà d'un seuil de
      // signalements DISTINCTS (anti-abus / harcèlement par un compte isolé).
      const reportCount = await prisma.report.count({ where: { reportedId } });
      let flagged = target.isFlagged;
      if (!target.isFlagged && reportCount >= REPORT_FLAG_THRESHOLD) {
        await prisma.user.update({
          where: { id: reportedId },
          data: { isFlagged: true, flagReason: cleanReason || `Signalé par ${reportCount} utilisateurs` },
        });
        flagged = true;
      }
      console.log(`[REPORT] compte ${reportedId} signalé par ${req.user.id} (total distinct: ${reportCount})`);
      res.json({ success: true, reportCount, isFlagged: flagged });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du signalement.' });
    }
  });

  // Configuration publique côté client, lue au RUNTIME. Permet à l'app native
  // (APK) d'obtenir la config Cloudinary sans qu'elle soit figée au build :
  // le serveur, lui, a les variables d'environnement.
  app.get('/api/config', (_req, res) => {
    res.json({
      cloudinary: {
        cloudName: process.env.VITE_CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME || '',
        uploadPreset: process.env.VITE_CLOUDINARY_UPLOAD_PRESET || process.env.CLOUDINARY_UPLOAD_PRESET || '',
      },
    });
  });

  // Sonde de santé ultra-légère (aucun accès base) : utilisée par le keep-alive
  // (auto-ping + workflow GitHub) pour empêcher la mise en veille du plan gratuit.
  app.get('/healthz', (_req, res) => res.status(200).type('text/plain').send('ok'));

  // Télémétrie d'erreurs client : l'app (ErrorBoundary + handlers globaux)
  // remonte ici les crashs JS. On les trace dans les logs serveur (visibles sur
  // Render) → on détecte les écrans noirs/plantages SANS dépendre d'une capture.
  app.post('/api/client-error', clientErrorLimiter, (req: any, res) => {
    const b = req.body || {};
    const clip = (v: any, n: number) => String(v ?? '').slice(0, n);
    console.error('[CLIENT-ERROR]', JSON.stringify({
      message: clip(b.message, 500),
      url: clip(b.url, 300),
      userId: clip(b.userId, 60),
      info: clip(b.info, 1200),
      stack: clip(b.stack, 2000),
      ua: clip(b.ua, 200),
      at: new Date().toISOString(),
    }));
    res.status(204).end();
  });

  // Search
  // Échappe les métacaractères LIKE (\ % _) saisis par l'utilisateur pour qu'ils
  // soient traités littéralement (le caractère d'échappement est le backslash).
  const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => '\\' + c);

  // La recherche utilise unaccent(lower(...)) pour être insensible à la casse ET
  // aux accents (« eveil » trouve « Éveil »). On récupère d'abord les IDs en SQL
  // brut, puis on recharge via Prisma pour conserver les includes/sérialisation.
  // Connecté uniquement (cohérent avec /api/users, anti-énumération) ; comptes
  // bannis exclus ; préférences de confidentialité appliquées au spectateur.
  app.get('/api/search/users', searchLimiter, requireAuth, async (req: any, res) => {
    try {
      const q = String(req.query.q || '').trim();
      if (!q) return res.json([]);
      const pattern = `%${escapeLike(q)}%`;
      const rows = await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "User"
        WHERE unaccent(lower("username")) LIKE unaccent(lower(${pattern})) ESCAPE '\\'
           OR unaccent(lower("bio")) LIKE unaccent(lower(${pattern})) ESCAPE '\\'
        LIMIT 20`;
      const ids = rows.map((r) => r.id);
      if (ids.length === 0) return res.json([]);
      const users = await prisma.user.findMany({
        where: { id: { in: ids.filter((id) => id !== PLUME_SYSTEM_ID) }, isBanned: false },
        include: { followers: true, following: true, blockedUsers: true },
      });
      res.json(users.map((u) => serializeUser(u, false, req.user.id)));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la recherche.' });
    }
  });

  app.get('/api/search/stories', searchLimiter, async (req, res) => {
    try {
      const q = String(req.query.q || '').trim();
      if (!q) return res.json([]);
      const pattern = `%${escapeLike(q)}%`;
      // La recherche ne révèle jamais les brouillons (seuls les récits publiés).
      const rows = await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Story"
        WHERE "status" = 'PUBLIE' AND (
              unaccent(lower("title")) LIKE unaccent(lower(${pattern})) ESCAPE '\\'
           OR unaccent(lower("description")) LIKE unaccent(lower(${pattern})) ESCAPE '\\'
           OR unaccent(lower("genre")) LIKE unaccent(lower(${pattern})) ESCAPE '\\'
           OR unaccent(lower("tags")) LIKE unaccent(lower(${pattern})) ESCAPE '\\')
        ORDER BY "createdAt" DESC
        LIMIT 30`;
      const ids = rows.map((r) => r.id);
      if (ids.length === 0) return res.json([]);
      const stories = await prisma.story.findMany({
        // Récits signalés/masqués exclus ; métadonnées de chapitres seulement
        // (pas de contenu HTML sur une route publique -> anti-DoS).
        where: { id: { in: ids }, isFlagged: false },
        include: {
          author: true,
          chapters: { orderBy: { order: 'asc' }, select: { id: true, title: true, order: true, isPublished: true, publishedAt: true, views: true, reads: true, likes: true, tomeId: true, soundtrack: true } },
          tomes: { orderBy: { order: 'asc' } },
          likes: { select: { userId: true } },
          favorites: { select: { userId: true } },
        },
      });
      // On restaure l'ordre du tri SQL (createdAt DESC), perdu par le `in`.
      const order = new Map(ids.map((id, i) => [id, i]));
      stories.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
      res.json(stories.map((s) => serializeStory(filterDraftChapters(s, undefined, false))));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la recherche.' });
    }
  });

  // Fil personnalisé : applique l'algorithme de diffusion partagé
  // (src/utils/recommendation) côté serveur, sur l'ensemble du catalogue publié,
  // avec pagination par curseur. ?discovery=0..1 règle découverte↔pertinence.
  app.get('/api/feed', requireAuth, async (req: any, res) => {
    try {
      const discovery = Math.max(0, Math.min(1, parseDiscovery(req.query.discovery)));
      const limit = Math.max(1, Math.min(50, parseInt(String(req.query.limit ?? '20'), 10) || 20));
      const cursor = Math.max(0, parseInt(String(req.query.cursor ?? '0'), 10) || 0);
      // focus=1 : « Selection pour toi » recentree sur les gouts du lecteur.
      const tasteOnly = String(req.query.focus ?? '') === '1';

      // Requérant enrichi (forme User côté client) pour l'algorithme.
      const me = await prisma.user.findUnique({
        where: { id: req.user.id },
        include: {
          followers: true,
          following: true,
          blockedUsers: true,
          readingHistory: { select: { storyId: true } },
          favorites: { select: { storyId: true } },
          likes: { select: { storyId: true } },
        },
      });
      if (!me) return res.status(404).json({ error: 'Utilisateur introuvable' });
      const user: any = serializeUser(me, true);
      const readStoryIds = (me.readingHistory || []).map((h: any) => h.storyId);
      user.readingHistory = Array.from(new Set(readStoryIds));
      // On ne re-pousse pas dans le fil les récits déjà lus, aimés ou en favori :
      // « Pour toi » sert à faire DÉCOUVRIR, pas à ressasser ce qu'on connaît déjà.
      const excludeStoryIds = Array.from(new Set([
        ...readStoryIds,
        ...(me.favorites || []).map((f: any) => f.storyId),
        ...(me.likes || []).map((l: any) => l.storyId),
      ]));

      // Catalogue publié enrichi : on expose likedBy/favoritedBy (ids) pour les
      // briques sociale et collaborative, absents de serializeStory.
      const dbStories = await prisma.story.findMany({
        where: { status: 'PUBLIE' },
        include: {
          author: true,
          // Le fil « Pour toi » sert l'affichage de CARTES : pas besoin du contenu
          // des chapitres (le plus lourd). On ne charge que les metadonnees ->
          // payload + memoire fortement reduits (anti-DoS quand le catalogue grossit).
          chapters: { orderBy: { order: 'asc' }, select: { id: true, title: true, order: true, isPublished: true, publishedAt: true, views: true, reads: true, likes: true } },
          likes: { select: { userId: true } },
          favorites: { select: { userId: true } },
        },
        // Garde-fou de croissance : on classe les 500 récits les plus récents,
        // pas la table entière (le ranking en mémoire ne scale pas au-delà).
        orderBy: { createdAt: 'desc' },
        take: 500,
      });
      // Rétention réelle (télémétrie, Phase 1) pour les récits candidats. On
      // n'injecte le storyScore QUE si l'échantillon est suffisant (>= seuil),
      // sinon le recommandeur garde son comportement historique (note bayésienne).
      const statsRows = await prisma.storyStats.findMany({
        where: { storyId: { in: dbStories.map((s: any) => s.id) } },
        select: { storyId: true, storyScore: true, starters: true },
      });
      const retentionById = new Map<string, number>();
      for (const st of statsRows) {
        if (st.starters >= RECO_MIN_STARTERS) retentionById.set(st.storyId, st.storyScore);
      }

      const stories = dbStories.map((s: any) => {
        const serialized: any = serializeStory(filterDraftChapters(s, undefined, false));
        return {
          ...serialized,
          // Fallback de date pour les récits publiés sans publishedAt explicite.
          publishDate: serialized.publishDate || (s.createdAt ? new Date(s.createdAt).toISOString().split('T')[0] : undefined),
          likedBy: (s.likes || []).map((l: any) => l.userId),
          favoritedBy: (s.favorites || []).map((f: any) => f.userId),
          // Signal de rétention réelle (0..1), injecté dans la brique « qualité »
          // du recommandeur. Absent si pas assez de données -> comportement inchangé.
          retentionScore: retentionById.get(s.id),
        };
      });

      const ranked = recommendStories(stories as any, user, {
        weights: weightsForDiscovery(discovery),
        explorationRatio: explorationRatioForDiscovery(discovery),
        excludeStoryIds,
        tasteOnly,
      });

      const page = ranked.slice(cursor, cursor + limit);
      const nextCursor = cursor + limit < ranked.length ? cursor + limit : null;
      res.json({
        items: page.map((p) => ({ story: p.story, reasons: p.reasons, isExploration: p.isExploration })),
        nextCursor,
        total: ranked.length,
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la génération du fil.' });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────
  // RECO Phase 2 — « Les lecteurs ont aussi aimé » (item-item par co-occurrence).
  // On prend le PUBLIC d'un récit (lecteurs qui l'ont aimé / mis en favori /
  // terminé), on regarde ce que ce public a AUSSI aimé/terminé, et on classe par
  // co-occurrence (probabilité conditionnelle) mélangée au StoryScore (qualité).
  // Repli sur le même genre trié par qualité si le public est trop mince.
  // ─────────────────────────────────────────────────────────────────────────
  app.get('/api/reco/similar/:id', requireAuth, async (req: any, res) => {
    try {
      const targetId = String(req.params.id);
      const limit = Math.max(1, Math.min(20, parseInt(String(req.query.limit ?? '10'), 10) || 10));
      const target = await prisma.story.findUnique({ where: { id: targetId }, select: { id: true, genre: true, ageRating: true } });
      if (!target) return res.json([]);

      // Récits déjà lus / aimés / en favori par le demandeur (à exclure) + auteurs bloqués.
      const me = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: {
          birthDate: true,
          blockedUsers: { select: { blockedId: true } },
          readingHistory: { select: { storyId: true } },
          likes: { select: { storyId: true } },
          favorites: { select: { storyId: true } },
        },
      });
      const blocked = new Set((me?.blockedUsers || []).map((b: any) => b.blockedId));
      const seen = new Set<string>([
        targetId,
        ...(me?.readingHistory || []).map((h: any) => h.storyId),
        ...(me?.likes || []).map((l: any) => l.storyId),
        ...(me?.favorites || []).map((f: any) => f.storyId),
      ]);

      // 1) Public du récit cible (borné). Likes ∪ favoris ∪ complétions (télémétrie).
      const [tLikes, tFavs, tComplete] = await Promise.all([
        prisma.storyLike.findMany({ where: { storyId: targetId }, select: { userId: true }, take: 1000 }),
        prisma.favorite.findMany({ where: { storyId: targetId }, select: { userId: true }, take: 1000 }),
        prisma.readingEvent.findMany({ where: { storyId: targetId, type: 'complete' }, select: { userId: true }, take: 1000 }),
      ]);
      const audience = new Set<string>([
        ...tLikes.map((x) => x.userId), ...tFavs.map((x) => x.userId), ...tComplete.map((x) => x.userId),
      ]);
      audience.delete(req.user.id);

      const coCount = new Map<string, number>();
      if (audience.size >= 3) {
        // 2) Ce que ce public a AUSSI aimé/favori/terminé.
        const ids = Array.from(audience).slice(0, 800);
        const [oLikes, oFavs, oComplete] = await Promise.all([
          prisma.storyLike.findMany({ where: { userId: { in: ids } }, select: { storyId: true }, take: 20000 }),
          prisma.favorite.findMany({ where: { userId: { in: ids } }, select: { storyId: true }, take: 20000 }),
          prisma.readingEvent.findMany({ where: { userId: { in: ids }, type: 'complete' }, select: { storyId: true }, take: 20000 }),
        ]);
        for (const row of [...oLikes, ...oFavs, ...oComplete]) {
          if (seen.has(row.storyId)) continue;
          coCount.set(row.storyId, (coCount.get(row.storyId) || 0) + 1);
        }
      }

      // 3) Récupère les récits candidats (co-occurrence ou repli même-genre) et classe.
      const candidateIds = coCount.size
        ? Array.from(coCount.keys())
        : []; // repli plus bas si vide
      let candidates = candidateIds.length
        ? await prisma.story.findMany({
            where: { id: { in: candidateIds }, status: 'PUBLIE', isFlagged: false },
            include: { author: true, chapters: { orderBy: { order: 'asc' }, select: { id: true, title: true, order: true, isPublished: true, publishedAt: true } } },
            take: 200,
          })
        : await prisma.story.findMany({
            where: { genre: target.genre, status: 'PUBLIE', isFlagged: false, id: { not: targetId } },
            include: { author: true, chapters: { orderBy: { order: 'asc' }, select: { id: true, title: true, order: true, isPublished: true, publishedAt: true } } },
            orderBy: { reads: 'desc' },
            take: 40,
          });

      // Qualité (StoryScore) des candidats pour départager.
      const statsRows = await prisma.storyStats.findMany({
        where: { storyId: { in: candidates.map((c: any) => c.id) } },
        select: { storyId: true, storyScore: true },
      });
      const qById = new Map(statsRows.map((s) => [s.storyId, s.storyScore]));

      // COLD-START par le CONTENU (Phase 3) : en repli (pas de public), on
      // classe aussi par similarité de thèmes/mots-clés issus de l'analyse IA.
      const isFallback = candidateIds.length === 0;
      const contentSimById = new Map<string, number>();
      if (isFallback) {
        const aiRows = await prisma.storyContentAI.findMany({
          where: { storyId: { in: [targetId, ...candidates.map((c: any) => c.id)] } },
          select: { storyId: true, themes: true, keywords: true },
        });
        const bag = (r: any): Set<string> => new Set([
          ...((Array.isArray(r?.themes) ? r.themes : []) as any[]),
          ...((Array.isArray(r?.keywords) ? r.keywords : []) as any[]),
        ].map((x) => String(x).toLowerCase()));
        const targetAI = aiRows.find((r) => r.storyId === targetId);
        const targetBag = targetAI ? bag(targetAI) : new Set<string>();
        if (targetBag.size) {
          for (const r of aiRows) {
            if (r.storyId === targetId) continue;
            const b = bag(r);
            let inter = 0;
            for (const t of b) if (targetBag.has(t)) inter++;
            const union = targetBag.size + b.size - inter;
            contentSimById.set(r.storyId, union > 0 ? inter / union : 0);
          }
        }
      }

      const scored = candidates
        .filter((c: any) => !seen.has(c.id) && !blocked.has(c.authorId) && c.authorId !== req.user.id)
        .map((c: any) => {
          const co = coCount.get(c.id) || 0;
          const affinity = audience.size ? co / audience.size : 0;  // P(candidat | public cible)
          const quality = qById.get(c.id) || 0;
          const contentSim = contentSimById.get(c.id) || 0;
          const score = isFallback
            ? 0.55 * contentSim + 0.4 * quality + 0.0001 * (c.reads || 0)
            : 0.7 * affinity + 0.3 * quality;
          return { c, score };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(({ c }: any) => serializeStory(filterDraftChapters(c, undefined, false)));

      res.json(scored);
    } catch (error) {
      console.error('[RECO] similar:', error);
      res.json([]); // jamais bloquant : une reco absente n'est pas une erreur visible
    }
  });

  // Express 4 : les handlers async déclarés à partir d'ici renvoient un 500
  // (via next(err)) au lieu de laisser la requête pendante sur erreur.
  wrapAsyncRoutes(app);

  // Stories
  const STORIES_LIST_DEFAULT_MAX = Math.max(1, parseInt(process.env.STORIES_LIST_MAX || '', 10) || 300);
  app.get('/api/stories', async (req: any, res) => {
    try {
      // Routes publiques : on ne renvoie que les récits publiés, plus les
      // brouillons du demandeur lui-même (identifié via le cookie/token) et
      // tout pour un administrateur.
      const requester = await getUserFromAuthorizationHeader(req);
      const isAdmin = isAdminUser(requester);
      // Catalogue : recits publies (+ les siens), administrateur compris.
      const where = requester
        ? { OR: [{ status: 'PUBLIE' }, { authorId: requester.id }] }
        : { status: 'PUBLIE' };
      // Liste bornée par défaut (le client charge le catalogue d'un coup et lit
      // le texte des chapitres depuis cette liste : le contenu reste inclus,
      // sauf `?fields=summary` qui l'omet pour les usages « liste »).
      const pagination = parsePagination(req);
      // `?mine=1` : uniquement les récits du demandeur, texte intégral (éditeurs).
      const mineOnly = req.query.mine === '1';
      if (mineOnly && !requester) return res.status(401).json({ error: 'Authentification requise' });
      const take = mineOnly ? undefined : (pagination.take ?? STORIES_LIST_DEFAULT_MAX);
      const summaryOnly = !mineOnly && req.query.fields === 'summary';
      const chaptersInclude = summaryOnly
        ? { orderBy: { order: 'asc' as const }, omit: { content: true } }
        : { orderBy: { order: 'asc' as const } };
      const stories = await prisma.story.findMany({ where: mineOnly ? { authorId: requester!.id } : where, include: { author: true, chapters: chaptersInclude, tomes: { orderBy: { order: 'asc' } }, likes: true, favorites: true, stats: { select: { trendScore: true } } }, orderBy: { createdAt: 'desc' }, take, skip: mineOnly ? undefined : pagination.skip });
      const visible = stories.map((s) => filterDraftChapters(s, requester?.id, isAdmin));
      if (summaryOnly) {
        // Résumé : mots/paragraphes calculés côté serveur (cache par updatedAt),
        // seul le texte des chapitres nouveaux ou modifiés est relu en base.
        const allChapters = visible.flatMap((s: any) => s.chapters || []);
        const stale = allChapters.filter((c: any) => !chapterStatsCache.get(c.id, chapterStamp(c)));
        if (stale.length) {
          const rows = await prisma.chapter.findMany({ where: { id: { in: stale.map((c: any) => c.id) } }, select: { id: true, content: true, updatedAt: true } });
          rows.forEach((r) => chapterStatsCache.set(r.id, chapterStamp(r), chapterTextStats(r.content)));
        }
        return res.json(visible.map((s: any) => anonymizeStoryLikers(serializeStory({
          ...s,
          chapters: (s.chapters || []).map((c: any) => ({ ...c, ...(chapterStatsCache.get(c.id, chapterStamp(c)) || {}) })),
        }, anonymityViewer(requester)), requester)));
      }
      res.json(visible.map((s) => anonymizeStoryLikers(serializeStory(s, anonymityViewer(requester)), requester)));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du chargement des histoires' });
    }
  });

  app.get('/api/stories/:id', async (req: any, res) => {
    try {
      const story = await prisma.story.findUnique({
        where: { id: req.params.id },
        include: { author: true, chapters: { orderBy: { order: 'asc' } }, tomes: { orderBy: { order: 'asc' } }, likes: true, favorites: true, comments: { include: { user: { select: SAFE_USER_SELECT }, replies: { include: { user: { select: SAFE_USER_SELECT } }, orderBy: { createdAt: 'asc' } } }, orderBy: { createdAt: 'desc' } } },
      });
      if (!story) return res.status(404).json({ error: 'Récit non trouvé' });
      const requester = await getUserFromAuthorizationHeader(req);
      const isAdmin = isAdminUser(requester);
      const isOwner = requester?.id === story.authorId;
      // Un brouillon n'est visible que par son auteur ou un administrateur.
      if (story.status !== 'PUBLIE' && !isOwner && !isAdmin) {
        return res.status(404).json({ error: 'Récit non trouvé' });
      }
      res.json(anonymizeStoryLikers(serializeStory(filterDraftChapters(story, requester?.id, isAdmin), anonymityViewer(requester)), requester));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du chargement du récit' });
    }
  });

  // Bornes de taille par champ texte (le corps JSON est déjà plafonné à 10mb
  // globalement ; ceci évite qu'un seul champ n'atteigne cette taille).
  const LIMITS = { title: 300, description: 8000, chapterContent: 200_000, comment: 8000 };
  const tooLong = (v: unknown, max: number) => typeof v === 'string' && v.length > max;
  const textChanged = (existing: { title: string; content: string }, body: any) =>
    (typeof body.title === 'string' && body.title !== existing.title)
    || (typeof body.content === 'string' && sanitizeStoredHtml(body.content) !== existing.content);

  // Champs annexes d'un recit : tailles bornees (ces donnees sont servies a
  // TOUS les lecteurs). Une image deja en base n'est pas revalidee.
  const storyFieldsError = (story: any, existing?: { cover: string | null; bannerImage: string | null } | null): string | null => {
    for (const key of ['cover', 'bannerImage'] as const) {
      const v = story[key];
      if (typeof v === 'string' && v.length > STORY_IMAGE_MAX && v !== (existing?.[key] || '')) return 'Image trop lourde (900 Ko maximum).';
    }
    for (const key of ['category', 'ambiance', 'format'] as const) {
      if (typeof story[key] === 'string' && story[key].length > 80) return 'Champ trop long.';
    }
    if (story.tags !== undefined) {
      if (!Array.isArray(story.tags) || story.tags.length > 20 || story.tags.some((t: unknown) => typeof t !== 'string' || t.length > 40)) return 'Mots-cles invalides (20 maximum, 40 caracteres chacun).';
    }
    if (story.id !== undefined && story.id !== null && (typeof story.id !== 'string' || !/^[A-Za-z0-9_-]{6,64}$/.test(story.id))) return 'Identifiant invalide.';
    return null;
  };

  app.post('/api/stories', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const story = req.body;
      if (await moderation.guard(req, res, 'publish')) return;
      if (tooLong(story.title, LIMITS.title) || tooLong(story.description, LIMITS.description)) {
        return res.status(400).json({ error: 'Titre (max 300) ou description (max 8000) trop long.' });
      }
      // On accepte désormais plusieurs genres principaux. Le champ scalaire
      // `genre` (obligatoire dans le schéma) reçoit le premier genre pour
      // conserver la compatibilité, tandis que la liste complète est
      // sérialisée dans `genres`.
      if (story.license !== undefined && !parseStoryLicense(story.license)) return res.status(400).json({ error: 'Licence inconnue.' });
      const fieldsErr = storyFieldsError(story);
      if (fieldsErr) return res.status(400).json({ error: fieldsErr });
      const genresList = (Array.isArray(story.genres) && story.genres.length
        ? story.genres
        : (story.genre ? [story.genre] : []))
        .filter((g: unknown): g is string => typeof g === 'string' && g.trim().length > 0);
      const newStory = await prisma.story.create({
        data: {
          id: story.id || undefined,
          title: story.title || 'Sans titre',
          description: story.description || '',
          cover: story.cover || null,
          bannerImage: typeof story.bannerImage === 'string' && story.bannerImage ? story.bannerImage : null,
          genre: genresList[0] || 'Non classé',
          genres: JSON.stringify(genresList),
          category: story.category || null,
          ambiance: story.ambiance || null,
          format: story.format || null,
          language: normalizeStoryLanguage(story.language),
          allowTranslation: story.allowTranslation !== false,
          // Publication anonyme : l'auteur reste cache aux autres membres.
          isAnonymous: story.isAnonymous === true,
          license: normalizeStoryLicense(story.license),
          tags: JSON.stringify(story.tags || []),
          status: storyStatusToPrisma(story.status),
          // Les compteurs (views/reads/rating) et le statut de modération
          // (isFlagged) ne sont jamais pilotés par le client : ils partent des
          // valeurs par défaut du schéma et n'évoluent que via les routes
          // dédiées (/read, /like) ou la modération admin.
          ageRating: ageRatingToPrisma(story.ageRating),
          structure: story.structure === 'tomes' ? 'tomes' : 'chapters',
          authorId: req.user.id,
          publishedAt: story.status === 'Publié' ? new Date() : null,
        },
        include: { author: true, chapters: { orderBy: { order: 'asc' } }, tomes: { orderBy: { order: 'asc' } }, likes: true, favorites: true },
      });
      // Journal d'ecriture (non bloquant : recordWritingActivity ne leve pas).
      void recordWritingActivity(prisma, { userId: req.user.id, storyId: newStory.id, timeZone: timeZoneFromRequest(req) });
      await recomputeCertification(req.user.id);
      res.status(201).json(serializeStory(newStory, anonymityViewer(req.user)));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Erreur lors de la création de l'histoire" });
    }
  });

  app.put('/api/stories/:id', requireAuth, async (req: any, res) => {
    try {
      const existing = await prisma.story.findUnique({ where: { id: req.params.id } });
      if (!existing) return res.status(404).json({ error: 'Récit non trouvé' });
      const isAdmin = isAdminUser(req.user);
      if (existing.authorId !== req.user.id && !isAdmin) return res.status(403).json({ error: 'Action interdite' });
      // Administrateur sur l'histoire d'un autre : jamais de reecriture du
      // texte, seulement les champs de moderation (signalement, mise en avant).
      if (existing.authorId !== req.user.id) {
        const mod: Record<string, unknown> = {};
        if (req.body?.isFlagged !== undefined) { mod.isFlagged = !!req.body.isFlagged; mod.flagReason = req.body.isFlagged ? String(req.body.flagReason || '').slice(0, 500) || null : null; }
        if (req.body?.featured !== undefined) mod.featured = Boolean(req.body.featured);
        const updated = await prisma.story.update({ where: { id: req.params.id }, data: mod, include: { author: true, chapters: { orderBy: { order: 'asc' } }, tomes: { orderBy: { order: 'asc' } }, likes: true, favorites: true } });
        await moderation.audit(req.user.id, `STORY_MODERATION:${Object.keys(mod).join(',')}`, 'STORY', existing.id);
        return res.json(serializeStory(updated, anonymityViewer(req.user)));
      }
      const story = req.body;
      if (tooLong(story.title, LIMITS.title) || tooLong(story.description, LIMITS.description)) {
        return res.status(400).json({ error: 'Titre (max 300) ou description (max 8000) trop long.' });
      }
      if (story.license !== undefined && !parseStoryLicense(story.license)) return res.status(400).json({ error: 'Licence inconnue.' });
      const fieldsErr = storyFieldsError({ ...story, id: undefined }, existing);
      if (fieldsErr) return res.status(400).json({ error: fieldsErr });
      const genresUpdate = Array.isArray(story.genres)
        ? story.genres.filter((g: unknown): g is string => typeof g === 'string' && g.trim().length > 0)
        : null;
      const data: any = {
        title: story.title,
        description: story.description,
        cover: story.cover,
        // Banniere : chaine => remplace, null/'' => retire, absente => inchangee.
        bannerImage: story.bannerImage === undefined ? undefined : (typeof story.bannerImage === 'string' && story.bannerImage ? story.bannerImage : null),
        genre: genresUpdate && genresUpdate.length ? genresUpdate[0] : story.genre,
        genres: genresUpdate ? JSON.stringify(genresUpdate) : undefined,
        category: story.category,
        ambiance: story.ambiance,
        format: story.format,
        language: story.language === undefined ? undefined : normalizeStoryLanguage(story.language),
        allowTranslation: typeof story.allowTranslation === 'boolean' ? story.allowTranslation : undefined,
        isAnonymous: typeof story.isAnonymous === 'boolean' ? story.isAnonymous : undefined,
        license: story.license === undefined ? undefined : normalizeStoryLicense(story.license),
        tags: Array.isArray(story.tags) ? JSON.stringify(story.tags) : undefined,
        status: story.status ? storyStatusToPrisma(story.status) : undefined,
        ageRating: story.ageRating ? ageRatingToPrisma(story.ageRating) : undefined,
        // Mode d'organisation (chapitres/tomes) modifiable seulement s'il est fourni.
        structure: story.structure === 'tomes' ? 'tomes' : (story.structure === 'chapters' ? 'chapters' : undefined),
        // Date de publication figée à la transition brouillon → publié : une
        // simple re-sauvegarde d'un récit publié ne la fait plus dériver.
        publishedAt: story.status === 'Publié' && existing.status !== 'PUBLIE' ? new Date() : undefined,
      };
      // views/reads/rating ne sont jamais modifiables par le client (sinon
      // gonflage des statistiques). Le statut de modération (isFlagged/
      // flagReason) est réservé aux administrateurs : un auteur ne peut pas
      // lever un signalement sur sa propre histoire.
      if (isAdmin) {
        data.isFlagged = story.isFlagged;
        data.flagReason = story.flagReason;
        if (story.featured !== undefined) data.featured = Boolean(story.featured);
      }
      const updatedStory = await prisma.story.update({
        where: { id: req.params.id },
        data,
        include: { author: true, chapters: { orderBy: { order: 'asc' } }, tomes: { orderBy: { order: 'asc' } }, likes: true, favorites: true },
      });
      await recomputeCertification(existing.authorId);
      // PREMIÈRE publication du récit (publishedAt encore vide avant) :
      // XP auteur + notification « nouvelle œuvre » aux abonnés. Le garde
      // publishedAt empêche le farming XP et le spam par dépublier/republier.
      if (existing.status !== 'PUBLIE' && data.status === 'PUBLIE' && !existing.publishedAt) {
        awardXp(existing.authorId, 'author', XP.publishStory).catch(() => {});
        notifyFollowersStoryPublished(updatedStory).catch(() => {});
      }
      res.json(serializeStory(updatedStory, anonymityViewer(req.user)));
    } catch (error) {
      console.error(error);
      res.status(404).json({ error: 'Récit non trouvé ou erreur de modification' });
    }
  });

  app.delete('/api/stories/:id', requireAuth, async (req: any, res) => {
    try {
      const story = await prisma.story.findUnique({ where: { id: req.params.id } });
      if (!story) return res.status(404).json({ error: 'Récit non trouvé' });
      if (story.authorId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      await prisma.story.delete({ where: { id: req.params.id } });
      await recomputeCertification(story.authorId);
      res.status(204).end();
    } catch (error) {
      console.error(error);
      res.status(404).json({ error: 'Récit non trouvé ou erreur de suppression' });
    }
  });

  // Chapters
  app.get('/api/stories/:storyId/chapters', async (req: any, res) => {
    const story = await prisma.story.findUnique({ where: { id: req.params.storyId }, select: { authorId: true, status: true } });
    if (!story) return res.json([]);
    const requester = await getUserFromAuthorizationHeader(req);
    const isAdmin = isAdminUser(requester);
    const isOwner = requester?.id === story.authorId;
    // Brouillon non visible aux tiers ; pour un récit publié, on masque les
    // chapitres encore non publiés à quiconque n'en est pas l'auteur/admin.
    if (story.status !== 'PUBLIE' && !isOwner && !isAdmin) return res.json([]);
    const where: any = { storyId: req.params.storyId };
    if (!isOwner && !isAdmin) where.isPublished = true;
    const chapters = await prisma.chapter.findMany({ where, orderBy: { order: 'asc' } });
    res.json(chapters.map(serializeChapter));
  });

  app.post('/api/stories/:storyId/chapters', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const story = await prisma.story.findUnique({ where: { id: req.params.storyId } });
      if (!story) return res.status(404).json({ error: 'Récit non trouvé' });
      if (story.authorId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      const chapter = req.body;
      if (tooLong(chapter.title, LIMITS.title) || tooLong(chapter.content, LIMITS.chapterContent)) {
        return res.status(400).json({ error: 'Titre (max 300) ou contenu (max 200000) du chapitre trop long.' });
      }
      // Ordre calculé CÔTÉ SERVEUR (max existant + 1) pour garantir l'unicité
      // imposée par @@unique([storyId, order]). Auparavant l'ordre valait toujours
      // 1 → le 2e chapitre violait la contrainte et n'était jamais enregistré.
      const tomeId = await resolveTomeId(chapter.tomeId, req.params.storyId);
      // Collision d'ordre possible si deux créations arrivent en même temps
      // (P2002 sur @@unique([storyId, order])) : on recalcule et on réessaie.
      let newChapter: any = null;
      for (let attempt = 0; attempt < 3 && !newChapter; attempt++) {
        const lastCh = await prisma.chapter.findFirst({
          where: { storyId: req.params.storyId },
          orderBy: { order: 'desc' },
          select: { order: true },
        });
        try {
          newChapter = await prisma.chapter.create({
            data: {
              id: chapter.id || undefined,
              title: chapter.title || 'Chapitre sans titre',
              content: sanitizeStoredHtml(chapter.content || ''),
              order: (lastCh?.order ?? 0) + 1,
              tomeId, // NULL si non fourni / invalide (chapitre hors tome).
              isPublished: Boolean(chapter.isPublished ?? (chapter.status === 'Publié')),
              // views/reads partent à 0 (défaut schéma) : non pilotables par le client.
              storyId: req.params.storyId,
              publishedAt: chapter.isPublished || chapter.status === 'Publié' ? new Date() : null,
            },
          });
        } catch (e: any) {
          // Même identifiant déjà enregistré (requête rejouée) : idempotent.
          if (e?.code === 'P2002' && chapter.id) {
            const already = await prisma.chapter.findUnique({ where: { id: String(chapter.id) } });
            if (already && already.storyId === req.params.storyId) return res.status(200).json(serializeChapter(already));
          }
          if (e?.code !== 'P2002' || attempt === 2) throw e;
        }
      }
      if (story.authorId === req.user.id) {
        void recordWritingActivity(prisma, {
          userId: req.user.id, storyId: story.id, chapterId: newChapter.id,
          words: countActivityWords(newChapter.content), timeZone: timeZoneFromRequest(req),
        });
      }
      await recomputeCertification(story.authorId);
      // XP auteur : +30 si le chapitre est créé directement publié.
      if (newChapter.isPublished) awardXp(story.authorId, 'author', XP.publishChapter).catch(() => {});
      // Nouveau chapitre publié d'un récit publié → on prévient les abonnés.
      if (newChapter.isPublished) notifyFollowersNewChapter(story, newChapter).catch(() => {});
      res.status(201).json(serializeChapter(newChapter));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la création du chapitre' });
    }
  });

  // Handler UNIQUE de mise à jour de chapitre (deux routes, même logique :
  // l'XP de première publication n'était accordée que sur l'une d'elles).
  // Date de publication programmee fournie par le client : undefined = inchange,
  // null = annulee, sinon date FUTURE (au plus un an). Toute autre valeur : inchange.
  const SCHEDULE_MAX_MS = 365 * 24 * 60 * 60 * 1000;
  const scheduleFrom = (raw: unknown): Date | null | undefined => {
    if (raw === null) return null;
    if (typeof raw !== 'string') return undefined;
    const d = new Date(raw);
    const t = d.getTime();
    if (!Number.isFinite(t) || t <= Date.now() || t - Date.now() > SCHEDULE_MAX_MS) return undefined;
    return d;
  };
  // Fichiers audio des OST : seulement ceux heberges sur NOTRE compte Cloudinary.
  const ownCloudSoundtrack = (cues: ReturnType<typeof normalizeSoundtrack>) => {
    if (!cues) return null;
    const cloud = process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME || '';
    const kept = cues.filter((c) => c.source !== 'audio' || (!!cloud && c.ref.startsWith(`https://res.cloudinary.com/${cloud}/`)));
    return kept.length ? kept : null;
  };
  const updateChapterHandler = async (req: any, res: any) => {
    const chapterId: string = req.params.chapterId ?? req.params.id;
    try {
      const existingChapter = await prisma.chapter.findUnique({ where: { id: chapterId }, include: { story: true } });
      if (!existingChapter) return res.status(404).json({ error: 'Chapitre non trouvé' });
      if (existingChapter.story.authorId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      const chapter = req.body;
      // Mêmes plafonds qu'à la création : sans quoi la limite était contournable
      // en mise à jour (jusqu'aux 10 Mo du body).
      if (tooLong(chapter.title, LIMITS.title) || tooLong(chapter.content, LIMITS.chapterContent)) {
        return res.status(400).json({ error: 'Titre (max 300) ou contenu (max 200000) du chapitre trop long.' });
      }
      // Affectation de tome : traitée seulement si le client la fournit
      // explicitement (undefined => on ne touche pas au tome courant).
      const tomeUpdate = chapter.tomeId !== undefined
        ? { tomeId: await resolveTomeId(chapter.tomeId, existingChapter.storyId) }
        : {};
      const updatedChapter = await prisma.chapter.update({
        where: { id: chapterId },
        data: {
          title: chapter.title,
          // Mise à jour partielle : contenu absent => inchangé (sinon effacé).
          content: typeof chapter.content === 'string' ? sanitizeStoredHtml(chapter.content) : undefined,
          // Date de dernière modification du texte (trophée « Le Sans Faute »).
          contentUpdatedAt: textChanged(existingChapter, chapter) ? new Date() : undefined,
          // 'order' n'est PAS modifiable ici : ecrire l'order fourni par le client
          // pouvait violer @@unique([storyId, order]) (P2002) et faire echouer la
          // sauvegarde silencieusement. L'ordre est fixe a la creation.
          // views/reads volontairement omis : non modifiables par le client.
          ...tomeUpdate,
          isPublished: typeof chapter.isPublished === 'boolean' ? chapter.isPublished : undefined,
          // La date de publication est figée à la PREMIÈRE publication : une
          // simple re-sauvegarde d'un chapitre publié ne la fait plus dériver.
          publishedAt: chapter.isPublished && !existingChapter.isPublished ? new Date() : undefined,
          // Publication programmee : publier maintenant l'annule ; sinon date future (max 1 an) ou null.
          scheduledAt: chapter.isPublished === true ? null : scheduleFrom(chapter.scheduledAt),
          // Annonce (case, accroche, titre mystere) : champs absents = inchanges.
          ...announcementPatch(chapter),
          // OST : absente = inchangee ; null ou liste vide = retiree.
          ...(chapter.soundtrack !== undefined ? { soundtrack: (ownCloudSoundtrack(normalizeSoundtrack(chapter.soundtrack)) as unknown as Prisma.InputJsonValue) ?? Prisma.DbNull } : {}),
        },
      });
      // Journal d'ecriture : seulement si le CONTENU change vraiment, et par l'auteur.
      if (existingChapter.story.authorId === req.user.id && updatedChapter.content !== existingChapter.content) {
        void recordWritingActivity(prisma, {
          userId: req.user.id, storyId: existingChapter.storyId, chapterId: updatedChapter.id,
          words: countActivityWords(updatedChapter.content), timeZone: timeZoneFromRequest(req),
        });
      }
      await recomputeCertification(existingChapter.story.authorId);
      // XP auteur : +30 à la PREMIÈRE publication SEULEMENT (publishedAt encore
      // vide avant) — sinon dépublier/republier en boucle = XP infini. Même
      // garde pour la notification aux abonnés (anti-spam).
      const firstPublication = !existingChapter.isPublished && updatedChapter.isPublished && !existingChapter.publishedAt;
      if (firstPublication) awardXp(existingChapter.story.authorId, 'author', XP.publishChapter).catch(() => {});
      // Lecteurs « Me prevenir » d'abord, puis les abonnes (premiere publication).
      if (!existingChapter.isPublished && updatedChapter.isPublished) {
        void notifyChapterReminders(existingChapter.story, updatedChapter)
          .then((sent) => (firstPublication ? notifyFollowersNewChapter(existingChapter.story, updatedChapter, sent) : undefined))
          .catch(() => {});
      }
      // Programmation ajoutee, deplacee ou annulee : relire la prochaine echeance.
      if (process.env.NODE_ENV !== 'test' && (existingChapter.scheduledAt?.getTime() ?? null) !== (updatedChapter.scheduledAt?.getTime() ?? null)) {
        void scheduledPublisher.rearm();
      }
      res.json(serializeChapter(updatedChapter));
    } catch (error) {
      console.error(error);
      res.status(404).json({ error: 'Chapitre non trouvé ou erreur de modification' });
    }
  };
  app.put('/api/chapters/:id', requireAuth, updateChapterHandler);

  app.delete('/api/chapters/:id', requireAuth, async (req: any, res) => {
    try {
      const existingChapter = await prisma.chapter.findUnique({ where: { id: req.params.id }, include: { story: true } });
      if (!existingChapter) return res.status(404).json({ error: 'Chapitre non trouvé' });
      if (existingChapter.story.authorId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      await prisma.chapter.delete({ where: { id: req.params.id } });
      await recomputeCertification(existingChapter.story.authorId);
      res.status(204).end();
    } catch (error) {
      console.error(error);
      res.status(404).json({ error: 'Chapitre non trouvé ou erreur de suppression' });
    }
  });


  app.put('/api/stories/:storyId/chapters/:chapterId', requireAuth, updateChapterHandler);

  // PUBLICATION PROGRAMMEE : chaque minute, publie les chapitres arrives a
  // echeance (XP + abonnes prevenus, comme une publication manuelle). Si le
  // serveur dormait, le rattrapage se fait des son reveil.
  // Garde de re-entree : un passage a la fois (reveil du serveur + minuterie).
  let schedulingRunning = false;
  const runScheduledPublishing = async () => {
    if (schedulingRunning) return;
    schedulingRunning = true;
    try {
      const due = await prisma.chapter.findMany({
        where: { isPublished: false, scheduledAt: { lte: new Date() } },
        include: { story: true },
        orderBy: { scheduledAt: 'asc' },
        take: 50,
      });
      let published = 0;
      for (const ch of due) {
        try {
          // Reservation ATOMIQUE : seul le passage qui bascule le chapitre le publie
          // (plusieurs instances / clic manuel concurrent : jamais de doublon).
          const claimed = await prisma.chapter.updateMany({
            where: { id: ch.id, isPublished: false, scheduledAt: { not: null } },
            data: { isPublished: true, scheduledAt: null, publishedAt: ch.publishedAt ?? new Date() },
          });
          if (claimed.count !== 1) continue;
          published += 1;
          await recomputeCertification(ch.story.authorId).catch((e) => console.warn('[SCHEDULE] certification', e?.message || e));
          const updated = await prisma.chapter.findUnique({ where: { id: ch.id } });
          if (!ch.publishedAt) awardXp(ch.story.authorId, 'author', XP.publishChapter).catch((e) => console.warn('[SCHEDULE] xp', e?.message || e));
          if (updated) {
            const sent = await notifyChapterReminders(ch.story, updated);
            if (!ch.publishedAt) notifyFollowersNewChapter(ch.story, updated, sent).catch((e) => console.warn('[SCHEDULE] notif', e?.message || e));
          }
        } catch (e) {
          // Un chapitre en erreur (supprime entre-temps...) ne bloque pas les suivants.
          console.warn('[SCHEDULE] chapitre', ch.id, (e as any)?.message || e);
        }
      }
      if (published) console.log(`[SCHEDULE] chapitres publies : ${published}`);
    } catch (e) {
      console.warn('[SCHEDULE] publication programmee echouee :', (e as any)?.message || e);
    } finally {
      schedulingRunning = false;
    }
  };
  // Plus de requete chaque minute (elle empechait la base Neon de se mettre en
  // veille et epuisait son quota de calcul) : on dort jusqu'a la prochaine
  // echeance connue, au plus 6 h ; nouvel essai apres 10 min si la base ne
  // repond pas. Une programmation de chapitre relance la minuterie (rearm).
  const scheduledPublisher = createNextRunScheduler({
    findNextDue: async () => {
      const next = await prisma.chapter.findFirst({
        where: { isPublished: false, scheduledAt: { not: null } },
        orderBy: { scheduledAt: 'asc' },
        select: { scheduledAt: true },
      });
      return next?.scheduledAt ?? null;
    },
    run: runScheduledPublishing,
    safetyMs: 6 * 60 * 60 * 1000,
    retryMs: 10 * 60 * 1000,
    onError: (e) => console.warn('[SCHEDULE] prochaine echeance illisible :', (e as any)?.message || e),
  });
  if (process.env.NODE_ENV !== 'test') {
    setTimeout(() => { void scheduledPublisher.start(); }, 20 * 1000).unref?.();
  }

  // ----- ANNONCES DE CHAPITRES PROGRAMMES -----
  // Seuls les champs publics de l'annonce sortent (jamais le texte du chapitre).
  const ANNOUNCE_SELECT = {
    id: true, storyId: true, title: true, order: true, isPublished: true,
    scheduledAt: true, announced: true, teaser: true, hideTitle: true,
  } as const;
  const liveAnnouncementWhere = () => ({
    isPublished: false, announced: true, scheduledAt: { gt: new Date() },
    story: { status: 'PUBLIE', isFlagged: false },
  });
  const decorateAnnouncements = async (chapters: any[], viewerId: string) => {
    const now = new Date();
    const live = chapters.filter((c) => isLiveAnnouncement(c, now.getTime()));
    if (!live.length) return [];
    const ids = live.map((c) => c.id);
    const [counts, mine, numbers] = await Promise.all([
      prisma.chapterReminder.groupBy({ by: ['chapterId'], where: { chapterId: { in: ids } }, _count: { _all: true } }),
      prisma.chapterReminder.findMany({ where: { userId: viewerId, chapterId: { in: ids } }, select: { chapterId: true } }),
      Promise.all(live.map((c) => prisma.chapter.count({ where: chaptersBeforeAnnouncementWhere(c, now) }))),
    ]);
    const countMap = new Map<string, number>(counts.map((r: any) => [r.chapterId, r._count._all]));
    const mineSet = new Set(mine.map((r) => r.chapterId));
    return live.map((c, i) => publicAnnouncement(c, {
      number: numbers[i] + 1, waiting: countMap.get(c.id) || 0, reminded: mineSet.has(c.id),
    }));
  };

  app.get('/api/stories/:storyId/announcements', requireAuth, async (req: any, res) => {
    try {
      const chapters = await prisma.chapter.findMany({
        where: { storyId: String(req.params.storyId), ...liveAnnouncementWhere() },
        select: ANNOUNCE_SELECT, orderBy: { scheduledAt: 'asc' }, take: 5,
      });
      res.json({ announcements: await decorateAnnouncements(chapters, req.user.id) });
    } catch (e: any) {
      console.error('[ANNOUNCE] liste', e?.message || e);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Rubrique « Bientot » : annonces des livres de la bibliotheque du lecteur
  // (favoris, lectures commencees, listes) et des auteurs suivis (hors anonymes).
  app.get('/api/announcements/upcoming', requireAuth, async (req: any, res) => {
    try {
      const uid = req.user.id;
      const [favs, progress, lists, follows] = await Promise.all([
        prisma.favorite.findMany({ where: { userId: uid }, select: { storyId: true }, take: 500 }),
        prisma.readingProgress.findMany({ where: { userId: uid }, distinct: ['storyId'], select: { storyId: true }, take: 500 }),
        prisma.readingListEntry.findMany({ where: { userId: uid }, select: { storyId: true }, take: 500 }),
        prisma.follow.findMany({ where: { followerId: uid }, select: { followingId: true }, take: 1000 }),
      ]);
      const storyIds = [...new Set([...favs, ...progress, ...lists].map((r) => r.storyId))];
      const authorIds = follows.map((f) => f.followingId);
      if (!storyIds.length && !authorIds.length) return res.json({ announcements: [] });
      const chapters = await prisma.chapter.findMany({
        where: {
          ...liveAnnouncementWhere(),
          OR: [
            ...(storyIds.length ? [{ storyId: { in: storyIds } }] : []),
            ...(authorIds.length ? [{ story: { authorId: { in: authorIds }, isAnonymous: false } }] : []),
          ],
          NOT: { story: { authorId: uid } },
        },
        select: ANNOUNCE_SELECT, orderBy: { scheduledAt: 'asc' }, take: 10,
      });
      res.json({ announcements: await decorateAnnouncements(chapters, uid) });
    } catch (e: any) {
      console.error('[ANNOUNCE] bientot', e?.message || e);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  const reminderLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 30, message: 'Trop de demandes.' });
  const setReminder = (on: boolean) => async (req: any, res: any) => {
    try {
      const ch = await prisma.chapter.findUnique({
        where: { id: String(req.params.id) },
        select: { ...ANNOUNCE_SELECT, story: { select: { authorId: true, status: true, isFlagged: true } } },
      });
      if (!ch || ch.story.status !== 'PUBLIE' || ch.story.isFlagged || !isLiveAnnouncement(ch)) {
        return res.status(404).json({ error: 'Annonce introuvable' });
      }
      if (ch.story.authorId === req.user.id) return res.status(400).json({ error: "L'auteur ne peut pas s'inscrire a sa propre annonce." });
      if (on) {
        await prisma.chapterReminder.upsert({
          where: { userId_chapterId: { userId: req.user.id, chapterId: ch.id } },
          create: { userId: req.user.id, chapterId: ch.id }, update: {},
        });
      } else {
        await prisma.chapterReminder.deleteMany({ where: { userId: req.user.id, chapterId: ch.id } });
      }
      const [announcement] = await decorateAnnouncements([ch], req.user.id);
      res.json({ announcement });
    } catch (e: any) {
      console.error('[ANNOUNCE] rappel', e?.message || e);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  };
  app.post('/api/chapters/:id/reminder', reminderLimiter, requireAuth, setReminder(true));
  app.delete('/api/chapters/:id/reminder', reminderLimiter, requireAuth, setReminder(false));

  app.delete('/api/stories/:storyId/chapters/:chapterId', requireAuth, async (req: any, res) => {
    try {
      const existingChapter = await prisma.chapter.findUnique({ where: { id: req.params.chapterId }, include: { story: true } });
      if (!existingChapter) return res.status(404).json({ error: 'Chapitre non trouvé' });
      if (existingChapter.story.authorId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      await prisma.chapter.delete({ where: { id: req.params.chapterId } });
      await recomputeCertification(existingChapter.story.authorId);
      res.status(204).end();
    } catch (error) {
      console.error(error);
      res.status(404).json({ error: 'Chapitre non trouvé ou erreur de suppression' });
    }
  });

  // ----- Tomes (volumes) : regroupement optionnel de chapitres -----
  // Réservés à l'auteur / admin. La lecture des tomes se fait via serializeStory
  // (ils accompagnent l'œuvre), pas besoin d'un GET dédié.
  app.post('/api/stories/:storyId/tomes', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const story = await prisma.story.findUnique({ where: { id: req.params.storyId }, select: { authorId: true } });
      if (!story) return res.status(404).json({ error: 'Récit non trouvé' });
      if (story.authorId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
      if (!title) return res.status(400).json({ error: 'Titre du tome requis.' });
      if (title.length > 200) return res.status(400).json({ error: 'Titre du tome trop long (200 caractères maximum).' });
      const description = typeof req.body.description === 'string' ? req.body.description.slice(0, 2000) : '';
      // Ordre calculé côté serveur (max + 1). En cas de collision d'unicité
      // (deux créations simultanées → P2002), on recalcule et on réessaie.
      let tome: any = null;
      for (let attempt = 0; attempt < 3 && !tome; attempt++) {
        const last = await prisma.tome.findFirst({ where: { storyId: req.params.storyId }, orderBy: { order: 'desc' }, select: { order: true } });
        try {
          tome = await prisma.tome.create({
            data: { storyId: req.params.storyId, title, description, order: (last?.order ?? 0) + 1 },
          });
        } catch (e: any) {
          if (e?.code !== 'P2002' || attempt === 2) throw e;
        }
      }
      res.status(201).json(serializeTome(tome));
    } catch (error) {
      console.error('[TOME] création :', error);
      res.status(500).json({ error: 'Erreur lors de la création du tome.' });
    }
  });

  app.put('/api/tomes/:id', requireAuth, async (req: any, res) => {
    try {
      const existing = await prisma.tome.findUnique({ where: { id: req.params.id }, include: { story: { select: { authorId: true } } } });
      if (!existing) return res.status(404).json({ error: 'Tome non trouvé' });
      if (existing.story.authorId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      const data: any = {};
      if (typeof req.body.title === 'string') {
        const t = req.body.title.trim();
        if (!t) return res.status(400).json({ error: 'Titre du tome requis.' });
        if (t.length > 200) return res.status(400).json({ error: 'Titre du tome trop long (200 caractères maximum).' });
        data.title = t;
      }
      if (typeof req.body.description === 'string') data.description = req.body.description.slice(0, 2000);
      const tome = await prisma.tome.update({ where: { id: req.params.id }, data });
      res.json(serializeTome(tome));
    } catch (error) {
      console.error('[TOME] modification :', error);
      res.status(500).json({ error: 'Erreur lors de la modification du tome.' });
    }
  });

  app.delete('/api/tomes/:id', requireAuth, async (req: any, res) => {
    try {
      const existing = await prisma.tome.findUnique({ where: { id: req.params.id }, include: { story: { select: { authorId: true } } } });
      if (!existing) return res.status(404).json({ error: 'Tome non trouvé' });
      if (existing.story.authorId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      // Les chapitres du tome ne sont PAS supprimés : la FK SetNull les remet
      // simplement « hors tome » (jamais de perte de contenu).
      await prisma.tome.delete({ where: { id: req.params.id } });
      res.status(204).end();
    } catch (error) {
      console.error('[TOME] suppression :', error);
      res.status(500).json({ error: 'Erreur lors de la suppression du tome.' });
    }
  });

  // Comments
  // « reading_progress_changed » n'est envoyé qu'aux sockets concernés par la
  // lecture d'un utilisateur : lui-même, l'auteur lu, ses abonnés et les
  // membres de ses clubs (les vues /api/live-reading possibles).
  async function emitReadingProgressChanged(readerId: string, authorId?: string): Promise<void> {
    const [followers, memberships] = await Promise.all([
      prisma.follow.findMany({ where: { followingId: readerId }, select: { followerId: true }, take: 2000 }),
      prisma.groupMember.findMany({ where: { userId: readerId }, select: { groupId: true } }),
    ]);
    const coMembers = memberships.length
      ? await prisma.groupMember.findMany({ where: { groupId: { in: memberships.map((m) => m.groupId) } }, select: { userId: true }, take: 5000 })
      : [];
    const ids = new Set<string>([readerId, ...(authorId ? [authorId] : []), ...followers.map((f) => f.followerId), ...coMembers.map((m) => m.userId)]);
    io.to([...ids].map((id) => `user:${id}`)).emit('reading_progress_changed');
  }

  // Un récit est accessible s'il est publié, ou au demandeur auteur/admin.
  async function canAccessStory(storyId: string, user: any): Promise<boolean> {
    const story = await prisma.story.findUnique({ where: { id: String(storyId) }, select: { authorId: true, status: true } });
    if (!story) return false;
    return story.status === 'PUBLIE' || story.authorId === user?.id || isAdminUser(user);
  }

  // Récit et chapitre ciblés par un nouveau commentaire : le chapitre doit
  // appartenir au récit, et un tiers ne commente que du contenu publié.
  async function resolveCommentTarget(storyId: string, chapterId: string, user: any) {
    const story = await prisma.story.findUnique({ where: { id: String(storyId) }, select: { authorId: true, title: true, status: true, author: { select: { whoCanComment: true } } } });
    if (!story) return { status: 404, error: 'Récit non trouvé' } as const;
    const privileged = story.authorId === user.id || isAdminUser(user);
    if (!privileged && story.status !== 'PUBLIE') return { status: 404, error: 'Récit non trouvé' } as const;
    const chapter = await prisma.chapter.findFirst({
      where: { id: String(chapterId), storyId: String(storyId), ...(privileged ? {} : { isPublished: true }) },
      select: { id: true, title: true },
    });
    if (!chapter) return { status: 404, error: 'Chapitre non trouvé' } as const;
    return { story, chapter } as const;
  }

  app.get('/api/comments', requireAuth, async (req: any, res) => {
    // Auth requise + plafond : evite le dump anonyme de TOUS les commentaires et
    // le DoS quand leur nombre explose. Hors admin : seulement les commentaires
    // des récits publiés, de mes récits, ou les miens.
    const visibility = isAdminUser(req.user)
      ? {}
      : { removedAt: null, OR: [{ story: { status: 'PUBLIE' as const } }, { story: { authorId: req.user.id } }, { userId: req.user.id }] };
    const comments = await prisma.comment.findMany({ where: visibility, include: { user: { select: SAFE_USER_SELECT }, commentLikes: { select: { userId: true } }, replies: { include: { user: { select: SAFE_USER_SELECT } } } }, orderBy: { createdAt: 'desc' }, take: 2000 });
    res.json(comments.map(serializeComment));
  });

  app.get('/api/stories/:storyId/comments', async (req, res) => {
    const story = await prisma.story.findUnique({ where: { id: req.params.storyId }, select: { authorId: true, status: true } });
    if (!story) return res.json([]);
    if (story.status !== 'PUBLIE') {
      const requester = await getUserFromAuthorizationHeader(req);
      if (!requester || (requester.id !== story.authorId && !isAdminUser(requester))) return res.json([]);
    }
    const comments = await prisma.comment.findMany({ where: { storyId: req.params.storyId, ...(isAdminUser((req as any).user) ? {} : { removedAt: null }) }, include: { user: { select: SAFE_USER_SELECT }, commentLikes: { select: { userId: true } }, replies: { include: { user: { select: SAFE_USER_SELECT } }, orderBy: { createdAt: 'asc' } } }, orderBy: { createdAt: 'desc' }, ...(parsePagination(req).take ? parsePagination(req) : { take: 500 }) });
    res.json(comments.map(serializeComment));
  });

  // Handler UNIQUE de création de commentaire (deux routes : paragraphIndex et
  // XP étaient ignorés par la route imbriquée).
  const createCommentHandler = async (req: any, res: any) => {
    try {
      const { chapterId, content } = req.body;
      const storyId = req.params.storyId ?? req.body.storyId;
      const pi = Number(req.body?.paragraphIndex);
      const paragraphIndex = Number.isInteger(pi) && pi >= 0 && pi < 100000 ? pi : null;
      if (!storyId || !chapterId || !content) return res.status(400).json({ error: 'storyId, chapterId et content sont requis' });
      if (tooLong(content, LIMITS.comment)) return res.status(400).json({ error: 'Commentaire trop long (max 8000 caractères).' });
      if (await moderation.guard(req, res, 'comment')) return;
      if (await moderation.filterText(res, String(content))) return;
      const target = await resolveCommentTarget(storyId, chapterId, req.user);
      if (!('story' in target)) return res.status(target.status).json({ error: target.error });
      const { story, chapter } = target;
      const permission = await ensureCanComment(req.user.id, story.authorId, story.author?.whoCanComment);
      if (!permission.ok) return res.status(403).json({ error: permission.error });
      const comment = await prisma.comment.create({ data: { storyId, chapterId, userId: req.user.id, content, paragraphIndex }, include: { user: { select: SAFE_USER_SELECT }, replies: true } });
      // XP : commentaire (plafonné côté donneur), bonus à l'auteur du récit.
      if (story.authorId !== req.user.id) {
        awardCappedXp(req.user.id, 'reader', XP.commentGiven, 'commentGiven', 10).catch(() => {});
        awardCappedXp(story.authorId, 'author', XP.commentReceived, 'commentReceived', 30).catch(() => {});
      }
      if (story.authorId !== req.user.id) {
        const notification = await prisma.notification.create({
          data: {
            userId: story.authorId,
            type: 'COMMENT' as any,
            // Le chapitre est nommé : l'auteur sait où répondre sans fouiller le livre.
            ...notificationContent('commentInChapter', { actor: req.user.username || '', story: story.title, chapter: chapter.title }),
            data: {
              actorId: req.user.id,
              actorName: req.user.username,
              actorAvatar: req.user.avatar || '',
              storyId: storyId,
              storyTitle: story.title,
              chapterId,
              chapterTitle: chapter.title,
              paragraphIndex,
              commentId: comment.id,
              excerpt: content.length > 60 ? content.slice(0, 57) + '...' : content,
            } as any
          }
        });
        notifyUser(story.authorId, notification);
      }
      res.status(201).json(serializeComment(comment));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la création du commentaire' });
    }
  };
  app.post('/api/comments', requireAuth, contentLimiter, createCommentHandler);

  app.post('/api/stories/:storyId/comments', requireAuth, contentLimiter, createCommentHandler);

  app.put('/api/comments/:id', requireAuth, async (req: any, res) => {
    try {
      const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';
      if (!content) return res.status(400).json({ error: 'content est requis' });
      if (content.length > LIMITS.comment) return res.status(400).json({ error: 'Texte trop long (max 8000 caractères).' });
      const existing = await prisma.comment.findUnique({ where: { id: req.params.id } });
      if (!existing) return res.status(404).json({ error: 'Commentaire non trouvé' });
      // Seul l'AUTEUR du commentaire (ou un admin) peut en MODIFIER le contenu.
      // L'auteur du récit peut modérer en SUPPRIMANT (cf. DELETE), mais pas
      // réécrire les propos d'un lecteur.
      if (existing.userId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      const comment = await prisma.comment.update({ where: { id: req.params.id }, data: { content }, include: { user: { select: SAFE_USER_SELECT }, replies: { include: { user: { select: SAFE_USER_SELECT } } } } });
      res.json(serializeComment(comment));
    } catch (error) {
      console.error(error);
      res.status(404).json({ error: 'Commentaire non trouvé ou erreur de modification' });
    }
  });

  app.put('/api/comments/:id/like', requireAuth, async (req: any, res) => {
    try {
      const likedByMe = Boolean(req.body.likedByMe);
      const commentId = req.params.id;
      const existing = await prisma.comment.findUnique({ where: { id: commentId } });
      if (!existing) return res.status(404).json({ error: 'Commentaire non trouvé' });

      // On enregistre le like par (utilisateur, commentaire) : la contrainte
      // d'unicité rend l'opération idempotente. Un utilisateur ne peut donc plus
      // gonfler/dégonfler arbitrairement le compteur avec des +/-1 répétés.
      if (likedByMe) {
        await prisma.commentLike.upsert({
          where: { userId_commentId: { userId: req.user.id, commentId } },
          update: {},
          create: { userId: req.user.id, commentId },
        });
      } else {
        await prisma.commentLike.deleteMany({ where: { userId: req.user.id, commentId } });
      }

      // Le compteur dénormalisé est recalculé depuis la source de vérité, jamais
      // dérivé d'une valeur transmise par le client.
      const likes = await prisma.commentLike.count({ where: { commentId } });
      const comment = await prisma.comment.update({
        where: { id: commentId },
        data: { likes },
        include: { user: { select: SAFE_USER_SELECT }, replies: { include: { user: { select: SAFE_USER_SELECT } } } },
      });
      res.json(serializeComment(comment));
    } catch (error) {
      console.error(error);
      res.status(404).json({ error: 'Commentaire non trouvé' });
    }
  });

  app.delete('/api/comments/:id', requireAuth, async (req: any, res) => {
    try {
      const existing = await prisma.comment.findUnique({ where: { id: req.params.id }, include: { story: true } });
      if (!existing) return res.status(404).json({ error: 'Commentaire non trouvé' });
      if (existing.userId !== req.user.id && existing.story.authorId !== req.user.id && !isAdminUser(req.user)) return res.status(403).json({ error: 'Action interdite' });
      // Moderation : un administrateur RETIRE (masque, reversible, journalise)
      // le commentaire d'un autre au lieu de le detruire.
      if (existing.userId !== req.user.id && existing.story.authorId !== req.user.id) {
        await prisma.comment.update({ where: { id: existing.id }, data: { removedAt: new Date() } });
        await moderation.audit(req.user.id, 'REMOVE_COMMENT', 'COMMENT', existing.id, String(req.body?.reason || '').slice(0, 500) || null);
        return res.json({ ok: true, removed: true });
      }
      await prisma.comment.delete({ where: { id: req.params.id } });
      res.status(204).end();
    } catch (error) {
      console.error(error);
      res.status(404).json({ error: 'Commentaire non trouvé ou erreur de suppression' });
    }
  });

  app.post('/api/comments/:id/replies', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';
      if (!content) return res.status(400).json({ error: 'content est requis' });
      if (content.length > LIMITS.comment) return res.status(400).json({ error: 'Texte trop long (max 8000 caractères).' });
      if (await moderation.guard(req, res, 'comment')) return;
      if (await moderation.filterText(res, content)) return;
      // On vérifie que le commentaire parent existe AVANT d'insérer la réponse,
      // sinon Prisma lève une erreur de clé étrangère renvoyée en 500 opaque.
      const parent = await prisma.comment.findUnique({ where: { id: req.params.id }, select: { userId: true, storyId: true, chapterId: true, paragraphIndex: true } });
      if (!parent) return res.status(404).json({ error: 'Commentaire non trouvé' });
      // Mêmes règles qu'un commentaire : visibilité du récit, réglage
      // whoCanComment de l'auteur, et aucun blocage avec l'auteur du commentaire.
      const target = await resolveCommentTarget(parent.storyId, parent.chapterId, req.user);
      if (!('story' in target)) return res.status(target.status).json({ error: target.error });
      const permission = await ensureCanComment(req.user.id, target.story.authorId, target.story.author?.whoCanComment);
      if (!permission.ok) return res.status(403).json({ error: permission.error });
      if (await blockExistsBetween(req.user.id, parent.userId)) {
        return res.status(403).json({ error: 'Action impossible : un blocage est actif.' });
      }
      const reply =await prisma.commentReply.create({ data: { commentId: req.params.id, userId: req.user.id, content }, include: { user: { select: SAFE_USER_SELECT } } });
      if (parent.userId !== req.user.id) {
        const notification = await prisma.notification.create({
          data: {
            userId: parent.userId,
            type: 'COMMENT_REPLY' as any,
            ...notificationContent('commentReplyInChapter', { actor: req.user.username || '', story: target.story.title, chapter: target.chapter.title }),
            data: {
              actorId: req.user.id,
              actorName: req.user.username,
              actorAvatar: req.user.avatar || '',
              storyId: parent.storyId,
              storyTitle: target.story.title,
              chapterId: parent.chapterId,
              chapterTitle: target.chapter.title,
              paragraphIndex: parent.paragraphIndex,
              commentId: req.params.id,
              excerpt: content.length > 60 ? content.slice(0, 57) + '...' : content,
            } as any
          }
        });
        notifyUser(parent.userId, notification);
      }
      res.status(201).json(serializeComment({ ...reply, replies: [] }));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la création de la réponse' });
    }
  });

  // Notifications
  // « Signaler un problème technique » (Réglages) : avant, le formulaire ne
  // transmettait rien. Le rapport est maintenant envoyé aux administrateurs
  // sous forme de notification (temps réel + push).
  app.post('/api/support/report', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const text = String(req.body?.text || '').trim().slice(0, 2000);
      if (text.length < 5) return res.status(400).json({ error: 'Décris le problème en quelques mots.' });
      const device = String(req.body?.device || '').slice(0, 300);
      const page = String(req.body?.page || '').slice(0, 200);
      // Capture d'ecran : uniquement une URL https de NOTRE Cloudinary.
      const cloud = process.env.VITE_CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME || '';
      const rawShot = String(req.body?.screenshotUrl || '');
      const screenshotUrl = cloud && rawShot.startsWith(`https://res.cloudinary.com/${cloud}/image/upload/`) && rawShot.length < 500 ? rawShot : '';
      const admins = await prisma.user.findMany({ where: { role: 'Administrateur' }, select: { id: true } });
      for (const a of admins) {
        const notification = await prisma.notification.create({
          data: {
            userId: a.id,
            type: 'SUPPORT_REPORT' as any,
            ...notificationContent('supportReport', { actor: req.user.username || '', text: text.length > 180 ? text.slice(0, 177) + '…' : text }),
            data: { actorId: req.user.id, actorName: req.user.username, actorAvatar: req.user.avatar || '', excerpt: screenshotUrl ? `${text}\n📷 ${screenshotUrl}` : text, device, page, screenshotUrl } as any,
          },
        });
        notifyUser(a.id, notification);
      }
      console.log(`[SUPPORT] rapport de ${req.user.id} (${text.length} car.) -> ${admins.length} admin(s)`);
      res.status(201).json({ ok: true });
    } catch (error) {
      console.error('[SUPPORT]', error);
      res.status(500).json({ error: "Le rapport n'a pas pu être envoyé." });
    }
  });

  app.get('/api/notifications/:userId', requireAuth, async (req: any, res) => {
    if (req.user.id !== req.params.userId) return res.status(403).json({ error: 'Action interdite' });
    // Borné : le client n'affiche que les ~120 dernières de toute façon.
    const notifications = await prisma.notification.findMany({ where: { userId: req.params.userId }, orderBy: { createdAt: 'desc' }, take: 200 });
    res.json(notifications);
  });

  app.put('/api/notifications/:id/read', requireAuth, async (req: any, res) => {
    try {
      // On vérifie l'appartenance AVANT toute écriture (sinon IDOR : on
      // marquerait comme lue la notification d'autrui).
      const existing = await prisma.notification.findUnique({ where: { id: req.params.id } });
      if (!existing) return res.status(404).json({ error: 'Notification introuvable' });
      if (existing.userId !== req.user.id) {
        return res.status(403).json({ error: 'Action interdite' });
      }
      const notification = await prisma.notification.update({ where: { id: req.params.id }, data: { isRead: true } });
      res.json(notification);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la mise à jour de la notification' });
    }
  });

  app.put('/api/notifications/:userId/read-all', requireAuth, async (req: any, res) => {
    if (req.user.id !== req.params.userId) return res.status(403).json({ error: 'Action interdite' });
    // `ids` (optionnel) : ne marquer que ces notifications (ex. « marquer
    // comme lu » d'une seule catégorie). Absent → toutes.
    const rawIds = req.body?.ids;
    if (rawIds !== undefined && (!Array.isArray(rawIds) || rawIds.length > 500 || rawIds.some((v: unknown) => typeof v !== 'string' || v.length > 100))) {
      return res.status(400).json({ error: 'Liste invalide' });
    }
    if (Array.isArray(rawIds) && rawIds.length === 0) return res.json({ success: true });
    await prisma.notification.updateMany({
      where: { userId: req.params.userId, isRead: false, ...(Array.isArray(rawIds) ? { id: { in: rawIds } } : {}) },
      data: { isRead: true },
    });
    res.json({ success: true });
  });

  // In-memory anti-spam rate limiter
  const lastMessageTimes = new Map<string, number>();
  setInterval(() => {
    const cutoff = Date.now() - 60 * 60_000;
    for (const [k, t] of lastMessageTimes) if (t < cutoff) lastMessageTimes.delete(k);
  }, 15 * 60_000).unref?.();

  // Conversations & Messages
  // Verrou par paire de participants : plusieurs taps rapides sur « Message »
  // lancaient des creations EN PARALLELE, chacune ne voyant pas encore l'autre
  // -> conversations vides en double. On serialise donc les creations d'une
  // meme paire (la 2e retrouve alors la conversation creee par la 1re).
  const conversationCreateLocks = new Map<string, Promise<void>>();
  const CONVERSATION_PARTICIPANTS_MAX = 50;
  app.post('/api/conversations', requireAuth, contentLimiter, async (req: any, res) => {
    let releaseLock: () => void = () => {};
    let lockKey = '';
    try {
      const { participantIds } = req.body;

      if (!participantIds || !Array.isArray(participantIds) || participantIds.length === 0) {
        return res.status(400).json({ error: 'participantIds (tableau non vide) est requis' });
      }
      if (participantIds.length > CONVERSATION_PARTICIPANTS_MAX) {
        return res.status(400).json({ error: `Trop de participants (${CONVERSATION_PARTICIPANTS_MAX} maximum).` });
      }

      // Ensure current user is in participants
      const targetIds = Array.from(new Set([req.user.id, ...participantIds.map((x: any) => String(x))]));
      // Une conversation avec soi-meme seulement n'a pas de sens.
      if (targetIds.length < 2) {
        return res.status(400).json({ error: 'Impossible de démarrer une conversation avec soi-même.' });
      }

      lockKey = [...targetIds].sort().join('|');
      const previous = conversationCreateLocks.get(lockKey);
      const current = new Promise<void>((resolve) => { releaseLock = resolve; });
      conversationCreateLocks.set(lockKey, current);
      if (previous) await previous.catch(() => {});

      // Verify that all users exist
      const users = await prisma.user.findMany({
        where: { id: { in: targetIds } }
      });
      if (users.length !== targetIds.length) {
        console.warn(`[CONVERSATION] erreur création : certains participants n'existent pas dans targetIds: ${JSON.stringify(targetIds)}`);
        return res.status(400).json({ error: 'Un ou plusieurs participants n’existent pas' });
      }

      // Réglage « accepte les messages » + blocages : on n'autorise pas à ouvrir
      // une conversation avec un utilisateur qui les refuse ou qui est en
      // relation de blocage avec l'initiateur.
      const others = users.filter((u: any) => u.id !== req.user.id);
      for (const other of others) {
        if (other.allowMessages === false) {
          return res.status(403).json({ error: 'Cet utilisateur n’accepte pas les messages.' });
        }
        if (await blockExistsBetween(req.user.id, other.id)) {
          return res.status(403).json({ error: 'Action impossible : un blocage est actif.' });
        }
      }

      // If it's a 1-to-1 conversation, try to find an existing one
      let existingConversation: any = null;
      if (targetIds.length === 2) {
        const userConversations = await prisma.conversation.findMany({
          where: {
            participants: {
              some: { id: req.user.id }
            }
          },
          include: {
            participants: { select: SAFE_USER_SELECT },
            _count: { select: { messages: true } },
          },
          // S'il existe des doublons : celle qui a des messages, puis la plus
          // recente (la meme que celle affichee dans la liste).
          orderBy: { updatedAt: 'desc' },
        });

        const matches = userConversations.filter(conv => {
          const ids = conv.participants.map(p => p.id);
          return ids.length === 2 && targetIds.every(id => ids.includes(id));
        });
        const best = matches.find((c: any) => c._count?.messages > 0) || matches[0];
        if (best) {
          const { _count, ...rest } = best as any;
          existingConversation = rest;
        }
      }

      if (existingConversation) {
        console.log(`[CONVERSATION] conversation existante renvoyée - conversationId: ${existingConversation.id}`);
        return res.json(existingConversation);
      }

      // Demande de message (1-a-1 uniquement) : si l'initiateur n'est PAS ami
      // avec l'autre, la conversation demarre en PENDING et l'initiateur est
      // soumis a la limite d'envoi tant que l'autre n'a pas accepte.
      let requestStatus = 'NONE';
      let requesterId: string | null = null;
      if (targetIds.length === 2) {
        const other = others[0];
        if (other && !(await areFriends(req.user.id, other.id))) {
          requestStatus = 'PENDING';
          requesterId = req.user.id;
        }
      }

      // Create new conversation
      const conversation = await prisma.conversation.create({
        data: {
          requestStatus,
          requesterId,
          participants: {
            connect: targetIds.map(id => ({ id }))
          }
        },
        include: {
          participants: { select: SAFE_USER_SELECT }
        }
      });

      // Broadcast creation to all participants
      targetIds.forEach(id => {
        io.to(`user:${id}`).emit('conversation_created', conversation);
      });

      console.log(`[CONVERSATION] conversation créée - conversationId: ${conversation.id}`);
      res.status(201).json(conversation);
    } catch (error: any) {
      console.error(`[CONVERSATION] erreur création :`, error);
      res.status(500).json({ error: 'Erreur lors de la création de la conversation.' });
    } finally {
      releaseLock();
      if (lockKey && conversationCreateLocks.get(lockKey)) {
        // Nettoyage : on ne garde le verrou que s'il appartient encore a une
        // requete en attente plus recente.
        const pending = conversationCreateLocks.get(lockKey);
        pending?.then(() => { if (conversationCreateLocks.get(lockKey) === pending) conversationCreateLocks.delete(lockKey); });
      }
    }
  });

  // Accepter / decliner une DEMANDE de message. Seul le DESTINATAIRE (celui
  // qui n'est pas l'initiateur) peut agir. Accepter -> echanges illimites.
  app.post('/api/conversations/:id/request/:action', requireAuth, async (req: any, res) => {
    try {
      const action = req.params.action;
      if (action !== 'accept' && action !== 'reject') return res.status(400).json({ error: 'Action invalide' });
      const conv = await prisma.conversation.findUnique({
        where: { id: req.params.id },
        include: { participants: { select: { id: true } } },
      });
      if (!conv) return res.status(404).json({ error: 'Conversation introuvable' });
      if (!conv.participants.some((p) => p.id === req.user.id)) return res.status(403).json({ error: 'Action interdite' });
      if (conv.requestStatus !== 'PENDING') return res.status(400).json({ error: 'Aucune demande en attente' });
      if (conv.requesterId === req.user.id) return res.status(403).json({ error: "Vous ne pouvez pas répondre à votre propre demande." });

      const newStatus = action === 'accept' ? 'ACCEPTED' : 'REJECTED';
      await prisma.conversation.update({ where: { id: conv.id }, data: { requestStatus: newStatus } });
      conv.participants.forEach((p) =>
        io.to(`user:${p.id}`).emit('conversation_request_updated', { conversationId: conv.id, requestStatus: newStatus }));
      res.json({ conversationId: conv.id, requestStatus: newStatus });
    } catch (error) {
      console.error('[REQUEST] ', error);
      res.status(500).json({ error: 'Erreur lors du traitement de la demande' });
    }
  });

  app.get('/api/conversations', requireAuth, async (req: any, res) => {
    try {
      const conversations = await prisma.conversation.findMany({
        where: {
          participants: {
            some: { id: req.user.id }
          }
        },
        include: {
          participants: { select: SAFE_USER_SELECT },
          pins: { where: { userId: req.user.id }, select: { createdAt: true } },
          hiddenBy: { where: { userId: req.user.id }, select: { hiddenAt: true } },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: {
              sender: { select: SAFE_USER_SELECT }, reactions: true
            }
          }
        },
        orderBy: { updatedAt: 'desc' }
      });

      // Qui m'a bloqué ? (une seule requête) -> le client verrouille le
      // composer au lieu de laisser taper/téléverser pour un rejet garanti.
      const blockers = await prisma.blockedUser.findMany({
        where: { blockedId: req.user.id },
        select: { blockerId: true },
      });
      const blockerIds = new Set(blockers.map((b) => b.blockerId));

      // Compute unread count for each conversation
      // Conversations supprimées « pour moi » : masquées tant qu'aucun message
      // plus récent que la suppression n'est arrivé.
      const notHidden = conversations.filter((conv) => {
        const hiddenAt = conv.hiddenBy[0]?.hiddenAt;
        if (!hiddenAt) return true;
        const last = conv.messages[0]?.createdAt;
        return !!last && last > hiddenAt;
      });
      // Non-lus : UNE requête groupée pour les conversations non masquées
      // (au lieu d'un count par conversation) ; les rares conversations
      // masquées-puis-réapparues gardent un count borné par hiddenAt.
      const unreadWhere = { senderId: { not: req.user.id }, isRead: false, deletedForEveryone: false };
      const plainIds = notHidden.filter((c) => !c.hiddenBy[0]?.hiddenAt).map((c) => c.id);
      const unreadRows = plainIds.length
        ? await prisma.message.groupBy({ by: ['conversationId'], where: { conversationId: { in: plainIds }, ...unreadWhere }, _count: { _all: true } })
        : [];
      const unreadByConv = new Map(unreadRows.map((r) => [r.conversationId, r._count._all]));
      const conversationsWithUnread = await Promise.all(
        notHidden.map(async ({ hiddenBy, ...conv }) => {
          const hiddenAt = hiddenBy[0]?.hiddenAt;
          const unreadCount = hiddenAt
            ? await prisma.message.count({ where: { conversationId: conv.id, createdAt: { gt: hiddenAt }, ...unreadWhere } })
            : (unreadByConv.get(conv.id) || 0);
          // Demande de message : si JE suis l'initiateur d'une demande encore
          // PENDING, on renvoie combien de messages il me reste.
          let requestMessagesLeft: number | undefined;
          if (conv.requestStatus === 'PENDING' && conv.requesterId === req.user.id) {
            const sent = await prisma.message.count({ where: { conversationId: conv.id, senderId: req.user.id } });
            requestMessagesLeft = Math.max(0, MESSAGE_REQUEST_LIMIT - sent);
          }
          const { pins, ...conversation } = conv;
          return {
            ...conversation,
            messages: await hydrateDirectMessages(prisma, conversation.messages),
            isPinned: pins.length > 0,
            pinnedAt: pins[0]?.createdAt ?? null,
            unreadCount,
            blockedByPartner: conv.participants.some((p: any) => p.id !== req.user.id && blockerIds.has(p.id)),
            requestMessagesLeft,
          };
        })
      );

      // Conversation « fantome » (l'autre participant a supprime son compte) et
      // vide : inutile de l'afficher.
      const visible = conversationsWithUnread.filter((c: any) =>
        c.participants.some((p: any) => p.id !== req.user.id) || (c.messages && c.messages.length > 0));
      // Doublons 1-a-1 VIDES avec la meme personne (crees par des taps
      // rapides) : on n'en garde qu'une. Une conversation qui contient des
      // messages n'est jamais masquee.
      const keyOf = (c: any) => c.participants.length === 2
        ? c.participants.map((p: any) => p.id).sort().join('|') : '';
      const withMessages = new Set(visible.filter((c: any) => c.messages?.length && keyOf(c)).map(keyOf));
      const seenEmpty = new Set<string>();
      res.set('Cache-Control', 'private, no-store').json(visible.filter((c: any) => {
        const k = keyOf(c);
        if (!k || c.messages?.length) return true;
        if (withMessages.has(k) || seenEmpty.has(k)) return false;
        seenEmpty.add(k);
        return true;
      }));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la récupération des conversations' });
    }
  });

  // Personal, idempotent pin. Even administrators must be a participant.
  app.put('/api/conversations/:id/pin', requireAuth, async (req: any, res) => {
    if (typeof req.body?.pinned !== 'boolean') return res.status(400).json({ error: 'État d’épinglage invalide.' });
    try {
      const conversation = await prisma.conversation.findFirst({ where: { id: req.params.id, participants: { some: { id: req.user.id } } }, select: { id: true } });
      if (!conversation) return res.status(404).json({ error: 'Conversation introuvable.' });
      const key = { userId: req.user.id, conversationId: conversation.id };
      const pin = req.body.pinned
        ? await prisma.conversationPin.upsert({ where: { userId_conversationId: key }, create: key, update: {} })
        : (await prisma.conversationPin.deleteMany({ where: key }), null);
      const result = { conversationId: conversation.id, isPinned: !!pin, pinnedAt: pin?.createdAt ?? null };
      io.to(`user:${req.user.id}`).emit('conversation_pin_updated', result);
      res.set('Cache-Control', 'private, no-store').json(result);
    } catch (error) {
      console.error('[INBOX] pin:', error);
      res.status(500).json({ error: 'L’épinglage n’a pas pu être enregistré.' });
    }
  });

  // Suppression d'une conversation : réservée à un participant (ou admin).
  app.delete('/api/conversations/:id', requireAuth, async (req: any, res) => {
    try {
      const conv = await prisma.conversation.findUnique({
        where: { id: req.params.id },
        include: { participants: { select: { id: true } } },
      });
      if (!conv) return res.status(404).json({ error: 'Conversation introuvable.' });

      const isParticipant = conv.participants.some((p) => p.id === req.user.id);
      if (!isParticipant) {
        return res.status(403).json({ error: 'Action interdite.' });
      }

      // Suppression « pour moi » : l'historique de l'autre participant est
      // conservé (preuves en cas de harcèlement). Suppression physique
      // seulement quand tous les participants l'ont masquée, ou par un admin
      // non participant (modération).
      if (!isParticipant) {
        await prisma.conversation.delete({ where: { id: req.params.id } });
        conv.participants.forEach((p) => io.to(`user:${p.id}`).emit('conversation_deleted', { conversationId: req.params.id }));
        return res.status(204).end();
      }
      const key = { userId: req.user.id, conversationId: conv.id };
      await prisma.conversationHidden.upsert({
        where: { userId_conversationId: key },
        create: key,
        update: { hiddenAt: new Date() },
      });
      await prisma.conversationPin.deleteMany({ where: key });
      const hiddenCount = await prisma.conversationHidden.count({ where: { conversationId: conv.id } });
      if (hiddenCount >= conv.participants.length) {
        await prisma.conversation.delete({ where: { id: conv.id } }).catch(() => {});
      }
      io.to(`user:${req.user.id}`).emit('conversation_deleted', { conversationId: conv.id });
      res.status(204).end();
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la suppression de la conversation.' });
    }
  });

  app.get('/api/conversations/:id/messages', requireAuth, async (req: any, res) => {
    try {
      console.log(`[CONVERSATION] accès aux messages - conversationId: ${req.params.id}, userId: ${req.user.id}`);
      const conversation = await prisma.conversation.findUnique({
        where: { id: req.params.id },
        include: { participants: { select: SAFE_USER_SELECT } }
      });

      if (!conversation) {
        console.warn(`[CONVERSATION] erreur accès - conversationId: ${req.params.id} non trouvée`);
        return res.status(404).json({ error: 'Conversation non trouvée' });
      }

      const isParticipant = conversation.participants.some(p => p.id === req.user.id);
      if (!isParticipant) {
        console.warn(`[CONVERSATION] erreur accès - conversationId: ${req.params.id}, action interdite pour userId: ${req.user.id}`);
        return res.status(403).json({ error: 'Action interdite' });
      }

      // Pagination : ?paged=1&limit=N&before=<ISO> renvoie { messages, hasMore }
      // (page de messages plus anciens que `before`). Sans `paged`, ancien
      // format (tableau des 500 derniers) pour les clients non mis a jour.
      const paged = req.query.paged === '1';
      const limit = Math.min(500, Math.max(1, parseInt(String(req.query.limit || (paged ? 80 : 500)), 10) || 80));
      const where: any = { conversationId: req.params.id, ...olderMessagesCursor(req.query.before, req.query.beforeId) };
      // Historique masqué par une suppression « pour moi ».
      const hidden = await prisma.conversationHidden.findUnique({
        where: { userId_conversationId: { userId: req.user.id, conversationId: req.params.id } },
        select: { hiddenAt: true },
      });
      if (hidden) where.AND = [{ createdAt: { gt: hidden.hiddenAt } }];
      const rows = await prisma.message.findMany({
        where,
        include: {
          sender: { select: SAFE_USER_SELECT }, reactions: true
        },
        orderBy: MESSAGE_PAGE_ORDER,
        take: limit + 1,
      });
      const hasMore = rows.length > limit;
      const messages = await hydrateDirectMessages(prisma, rows.slice(0, limit).reverse());

      if (paged) return res.json({ messages, hasMore });
      res.json(messages);
    } catch (error) {
      console.error(`[CONVERSATION] erreur accès - conversationId: ${req.params.id}:`, error);
      res.status(500).json({ error: 'Erreur lors de la récupération des messages' });
    }
  });

  app.post('/api/messages', requireAuth, async (req: any, res) => {
    try {
      const { conversationId, content, replyToId } = req.body;
      // L'expéditeur est TOUJOURS l'utilisateur authentifié : on ignore tout
      // senderId fourni par le client (sinon usurpation d'identité possible).
      const senderId = req.user.id;

      if (!conversationId || !content) {
        console.warn(`[MESSAGE] Paramètres manquants : conversationId=${conversationId}, content=${content}`);
        return res.status(400).json({ error: 'conversationId et content sont requis' });
      }

      // Content length limit (anti-spam / validation)
      if (typeof content !== 'string') return res.status(400).json({ error: 'Contenu invalide.' });
      if (await moderation.guard(req, res, 'dm')) return;
      if (await moderation.filterText(res, content)) return;
      const trimmed = content.trim();
      if (!trimmed) {
        return res.status(400).json({ error: 'Le contenu du message ne peut pas être vide' });
      }
      if (trimmed.length > 2000) {
        return res.status(400).json({ error: 'Le contenu du message ne doit pas dépasser 2000 caractères' });
      }

      // Anti-spam : 1 message / 150ms par utilisateur. Cohérent multi-instances
      // via Redis (SET NX PX) ; repli en mémoire si Redis absent.
      let spamBlocked = false;
      if (redis) {
        try {
          const ok = await redis.set(`spam:msg:${req.user.id}`, '1', 'PX', 150, 'NX');
          spamBlocked = ok !== 'OK';
        } catch {
          const now = Date.now();
          spamBlocked = now - (lastMessageTimes.get(req.user.id) || 0) < 150;
          if (!spamBlocked) lastMessageTimes.set(req.user.id, now);
        }
      } else {
        const now = Date.now();
        spamBlocked = now - (lastMessageTimes.get(req.user.id) || 0) < 150;
        if (!spamBlocked) lastMessageTimes.set(req.user.id, now);
      }
      if (spamBlocked) {
        console.warn(`[MESSAGE] Bloqué par l’anti-spam - utilisateur: ${req.user.id}`);
        return res.status(429).json({ error: 'Veuillez patienter avant d’envoyer un autre message (anti-spam)' });
      }

      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
        include: { participants: { select: SAFE_USER_SELECT } }
      });

      if (!conversation) {
        console.warn(`[MESSAGE] Conversation non trouvée : ${conversationId}`);
        return res.status(404).json({ error: 'Conversation non trouvée' });
      }

      const isParticipant = conversation.participants.some(p => p.id === senderId);
      if (!isParticipant) {
        console.warn(`[MESSAGE] Utilisateur ${senderId} non participant à la conversation ${conversationId}`);
        return res.status(403).json({ error: 'Action interdite' });
      }
      // Les messages de PLUME (compte systeme) n'attendent pas de reponse.
      if (conversation.participants.some((p) => p.id === PLUME_SYSTEM_ID)) {
        return res.status(403).json({ error: 'Cette conversation ne recoit pas de reponses.', code: 'SYSTEM_CONVERSATION' });
      }

      // Un blocage (dans un sens ou l'autre) interdit l'envoi de message.
      for (const p of conversation.participants) {
        if (p.id !== senderId && await blockExistsBetween(senderId, p.id)) {
          return res.status(403).json({ error: 'Action impossible : un blocage est actif.' });
        }
      }

      const shareError = await validateChatShare(prisma, trimmed);
      if (shareError) return res.status(400).json({ error: shareError });
      if (replyToId && (typeof replyToId !== 'string' || !await prisma.message.findFirst({ where: { id: replyToId, conversationId }, select: { id: true } }))) return res.status(400).json({ error: 'Le message cité n’appartient pas à cette discussion.' });

      // Demande de message (facon TikTok) : entre deux personnes NON amies,
      // l'initiateur est limite tant que le destinataire n'a pas accepte.
      if (conversation.participants.length === 2
          && conversation.requestStatus !== 'NONE'
          && conversation.requestStatus !== 'ACCEPTED') {
        const otherId = conversation.participants.find((p) => p.id !== senderId)?.id;
        if (await areFriends(senderId, otherId)) {
          // Devenus amis depuis la demande : plus aucune limite.
          emitRequestsCleared(await clearMessageRequestsBetween(senderId, otherId as string), [senderId, otherId as string]);
          conversation.requestStatus = 'ACCEPTED';
        } else if (senderId === conversation.requesterId) {
          // Initiateur soumis a la limite.
          if (conversation.requestStatus === 'REJECTED') {
            return res.status(403).json({ error: 'Votre demande de message a été déclinée.', code: 'MESSAGE_REQUEST_REJECTED' });
          }
          const sentCount = await prisma.message.count({ where: { conversationId, senderId } });
          if (sentCount >= MESSAGE_REQUEST_LIMIT) {
            return res.status(403).json({
              error: `Vous avez atteint la limite de ${MESSAGE_REQUEST_LIMIT} messages. Attendez que la personne accepte votre demande pour continuer.`,
              code: 'MESSAGE_REQUEST_LIMIT',
            });
          }
        } else {
          // Le destinataire repond : acceptation IMPLICITE (echanges illimites).
          await prisma.conversation.update({ where: { id: conversationId }, data: { requestStatus: 'ACCEPTED' } });
          conversation.requestStatus = 'ACCEPTED';
          conversation.participants.forEach((p) =>
            io.to(`user:${p.id}`).emit('conversation_request_updated', { conversationId, requestStatus: 'ACCEPTED' }));
        }
      }

      // « Remis » (2 plumes blanches) : vrai si un destinataire est en ligne au
      // moment de l'envoi (il recevra l'événement temps réel). Sinon, marqué
      // remis plus tard quand il se connecte / charge la conversation.
      const recipientOnline = conversation.participants.some(
        (p) => p.id !== senderId && onlineUsers.has(p.id)
      );

      // Create message
      let message;
      try {
        message = await prisma.message.create({
          data: {
            conversationId,
            senderId,
            content: trimmed,
            replyToId: typeof replyToId === 'string' ? replyToId : null,
            isDelivered: recipientOnline,
            isRead: false
          },
          include: {
            sender: { select: SAFE_USER_SELECT }, reactions: true
          }
        });
        console.log(`[MESSAGE] sauvegarde - messageId: ${message.id}`);
      } catch (dbErr) {
        console.error(`[MESSAGE] erreur sauvegarde :`, dbErr);
        throw dbErr;
      }

      // Update conversation updatedAt timestamp
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() }
      });

      // Find the actual sender details
      const actualSender = conversation.participants.find(p => p.id === senderId) || req.user;

      // Create system notification for all other participants and emit via socket
      await Promise.all(
        conversation.participants
          .filter(p => p.id !== senderId)
          .map(async (p) => {
            // Aperçu lisible (façon WhatsApp) : nom de l'expéditeur en titre,
            // contenu du message en corps (sticker/note vocale résumés).
            const preview = messagePreview({ content: trimmed }).slice(0, 140);
            const notification = await prisma.notification.create({
              data: {
                userId: p.id,
                type: 'MESSAGE' as any,
                ...notificationContent('message', { actor: actualSender.username, preview }),
                data: {
                  actorId: actualSender.id,
                  actorName: actualSender.username,
                  actorAvatar: actualSender.avatar || '',
                  conversationId,
                  excerpt: preview,
                } as any
              }
            });
            notifyUser(p.id, notification);
          })
      );

      const [serialized] = await hydrateDirectMessages(prisma, [message]);
      // Broadcast message to all conversation participants
      conversation.participants.forEach(p => {
        io.to(`user:${p.id}`).emit('new_message', serialized);
        console.log(`[SOCKET] message émis - conversationId: ${conversationId}, messageId: ${message.id}, destinataire: ${p.id}`);
      });

      res.status(201).json(serialized);
    } catch (error) {
      console.error('[MESSAGE] Erreur sauvegarde globale :', error);
      res.status(500).json({ error: 'Erreur lors de l’envoi du message' });
    }
  });

  app.put('/api/messages/read', requireAuth, async (req: any, res) => {
    try {
      const { conversationId } = req.body;
      if (!conversationId) {
        return res.status(400).json({ error: 'conversationId est requis' });
      }

      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
        include: { participants: { select: SAFE_USER_SELECT } }
      });

      if (!conversation) {
        return res.status(404).json({ error: 'Conversation non trouvée' });
      }

      const isParticipant = conversation.participants.some(p => p.id === req.user.id);
      if (!isParticipant) {
        return res.status(403).json({ error: 'Action interdite' });
      }

      // Mark all messages as read
      await prisma.message.updateMany({
        where: {
          conversationId,
          senderId: { not: req.user.id },
          isRead: false
        },
        data: {
          isRead: true
        }
      });

      // Broadcast update to all participants
      conversation.participants.forEach(p => {
        io.to(`user:${p.id}`).emit('messages_read', { conversationId, readerId: req.user.id });
      });

      res.json({ success: true });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du marquage comme lu' });
    }
  });

  // Modifier un message TEXTE envoyé par soi, dans un délai de 5 minutes.
  app.put('/api/messages/:id', requireAuth, async (req: any, res) => {
    try {
      const msg = await prisma.message.findUnique({ where: { id: req.params.id }, include: { conversation: { include: { participants: { select: { id: true } } } } } });
      if (!msg) return res.status(404).json({ error: 'Message introuvable' });
      if (msg.senderId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      if (msg.deletedForEveryone) return res.status(400).json({ error: 'Message supprimé' });
      if (Date.now() - new Date(msg.createdAt).getTime() > 5 * 60 * 1000) {
        return res.status(403).json({ error: 'Modification possible uniquement dans les 5 minutes.' });
      }
      const content = String(req.body?.content || '').trim();
      if (!content) return res.status(400).json({ error: 'Contenu vide.' });
      if (content.length > 2000) return res.status(400).json({ error: 'Message trop long.' });
      if (!isEditableChatText(msg.content) || !isEditableChatText(content)) return res.status(400).json({ error: 'Seuls les messages texte peuvent être modifiés.' });
      const shareError = await validateChatShare(prisma, content);
      if (shareError) return res.status(400).json({ error: shareError });
      const updated = await prisma.message.update({ where: { id: req.params.id }, data: { content, editedAt: new Date() }, include: { sender: { select: SAFE_USER_SELECT }, reactions: true } });
      const [serialized] = await hydrateDirectMessages(prisma, [updated]);
      msg.conversation.participants.forEach((p) => io.to(`user:${p.id}`).emit('message_updated', serialized));
      res.json(serialized);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la modification du message' });
    }
  });

  // Supprimer un message POUR TOUT LE MONDE (uniquement ses propres messages).
  app.delete('/api/messages/:id', requireAuth, async (req: any, res) => {
    try {
      const msg = await prisma.message.findUnique({ where: { id: req.params.id }, include: { conversation: { include: { participants: { select: { id: true } } } } } });
      if (!msg) return res.status(404).json({ error: 'Message introuvable' });
      if (msg.senderId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      // « Supprimer pour tout le monde » limite a 6 minutes apres l'envoi.
      if (Date.now() - new Date(msg.createdAt).getTime() > 6 * 60 * 1000) {
        return res.status(403).json({ error: 'Délai dépassé (6 min) pour supprimer pour tout le monde' });
      }
      const updated = await prisma.message.update({ where: { id: req.params.id }, data: { deletedForEveryone: true, content: '' }, include: { sender: { select: SAFE_USER_SELECT }, reactions: true } });
      const [serialized] = await hydrateDirectMessages(prisma, [updated]);
      msg.conversation.participants.forEach((p) => io.to(`user:${p.id}`).emit('message_updated', serialized));
      res.json(serialized);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la suppression du message' });
    }
  });

  // ── Groupes de lecture ──────────────────────────────────────────────────────
  const GROUP_INCLUDE = {
    members: true,
    memberships: { include: { user: { select: { id: true, username: true, avatar: true, isVerified: true } } } },
    messages: { include: { sender: { select: SAFE_USER_SELECT } }, orderBy: { createdAt: 'desc' as const }, take: 1 },
  };

  // ---- Helpers de roles/permissions de groupe -----------------------------
  // Renvoie l'adhesion (role/statut) d'un utilisateur dans un groupe.
  const getMembership = async (groupId: string, userId: string) =>
    prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } } });

  // Role EFFECTIF (le createur est toujours owner, meme si la ligne manque).
  const effectiveRole = async (group: any, userId: string): Promise<string | null> => {
    if (group.creatorId === userId) return 'owner';
    const gm = await getMembership(group.id, userId);
    if (!gm || gm.status !== 'active') return null;
    return gm.role || 'member';
  };

  // Garantit l'existence d'une ligne d'adhesion (utile pour les anciens groupes).
  const ensureMembership = async (groupId: string, userId: string, role: string, status = 'active') => {
    await prisma.groupMember.upsert({
      where: { groupId_userId: { groupId, userId } },
      update: { status, ...(role ? { role } : {}) },
      create: { groupId, userId, role: role || 'member', status },
    });
  };

  app.post('/api/groups', requireAuth, async (req: any, res) => {
    try {
      const { name, description, storyId, memberIds } = req.body || {};
      if (!name || !String(name).trim()) {
        return res.status(400).json({ error: 'Le nom du groupe est requis.' });
      }
      const requested = Array.isArray(memberIds) ? memberIds : [];
      // On ne peut inviter que ses AMIS (abonnement mutuel ∪ amitiés acceptées) —
      // pas n'importe qui sur la plateforme. Un administrateur en est exempté.
      const isAdmin = isAdminUser(req.user);
      const friendSet = isAdmin ? null : await friendIdSetOf(req.user.id);
      const allowedRequested = friendSet ? requested.filter((id: string) => friendSet.has(id)) : requested;
      const ids = Array.from(new Set([req.user.id, ...allowedRequested]));
      // On ne connecte que des membres réels.
      const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true } });
      const validIds = users.map((u) => u.id);
      const group = await prisma.readingGroup.create({
        data: {
          name: String(name).trim().slice(0, 120),
          description: String(description || '').slice(0, 500),
          storyId: storyId || null,
          creatorId: req.user.id,
          members: { connect: validIds.map((id) => ({ id })) },
          // Roles : le createur est PROPRIETAIRE, les autres membres simples.
          memberships: {
            create: validIds.map((id) => ({
              userId: id,
              role: id === req.user.id ? 'owner' : 'member',
              status: 'active',
            })),
          },
        },
        include: GROUP_INCLUDE,
      });
      const serialized = serializeGroup(group);
      validIds.forEach((id) => io.to(`user:${id}`).emit('group_created', serialized));
      res.status(201).json(serialized);
    } catch (error) {
      console.error('[GROUP] création:', error);
      res.status(500).json({ error: 'Erreur lors de la création du groupe.' });
    }
  });

  app.get('/api/groups', requireAuth, async (req: any, res) => {
    try {
      const groups = await prisma.readingGroup.findMany({
        where: { members: { some: { id: req.user.id } } },
        include: GROUP_INCLUDE,
        orderBy: { updatedAt: 'desc' },
      });
      // Non-lus par groupe : messages des autres posterieurs a mon dernier
      // marquage de lecture (GroupRead) — aucun marquage = tout est non lu.
      // Une seule requete agregee (au lieu d'un COUNT par groupe : N+1).
      const ids = groups.map((g) => g.id);
      const counts = ids.length ? await prisma.$queryRaw<Array<{ groupId: string; n: number }>>`
        SELECT m."groupId" AS "groupId", COUNT(*)::int AS n
        FROM "GroupMessage" m
        LEFT JOIN "GroupRead" r ON r."groupId" = m."groupId" AND r."userId" = ${req.user.id}
        WHERE m."groupId" = ANY(${ids}::text[])
          AND m."senderId" <> ${req.user.id}
          AND m."deletedForEveryone" = false
          AND (r."lastRead" IS NULL OR m."createdAt" > r."lastRead")
        GROUP BY m."groupId"` : [];
      const unreadByGroup = new Map(counts.map((c) => [c.groupId, Number(c.n) || 0]));
      res.json(groups.map((g) => ({ ...serializeGroup(g), unreadCount: unreadByGroup.get(g.id) || 0 })));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du chargement des groupes.' });
    }
  });

  // Derniers messages de TOUS les groupes de l'utilisateur en une requete HTTP
  // (le client faisait un appel par groupe). Declaree AVANT `/api/groups/:id`.
  app.get('/api/groups/recent-messages', requireAuth, async (req: any, res) => {
    try {
      const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || 100), 10) || 100));
      const groups = await prisma.readingGroup.findMany({
        where: { members: { some: { id: req.user.id } } },
        select: { id: true },
        take: 200,
      });
      const pages = await Promise.all(groups.map(async (g) => {
        const rows = await prisma.groupMessage.findMany({
          where: { groupId: g.id },
          include: { sender: { select: SAFE_USER_SELECT }, reactions: true },
          orderBy: MESSAGE_PAGE_ORDER,
          take: limit + 1,
        });
        return {
          groupId: g.id,
          hasMore: rows.length > limit,
          messages: rows.slice(0, limit).reverse().map((m: any) => serializeGroupMessage(m, req.user.id)),
        };
      }));
      res.json(pages);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du chargement des messages des groupes.' });
    }
  });

  app.get('/api/groups/:id/messages', requireAuth, async (req: any, res) => {
    try {
      const group = await prisma.readingGroup.findUnique({ where: { id: req.params.id }, include: { members: { select: { id: true } } } });
      if (!group) return res.status(404).json({ error: 'Groupe introuvable' });
      if (!group.members.some((m) => m.id === req.user.id)) return res.status(403).json({ error: 'Action interdite' });
      // Pagination identique aux conversations 1-a-1 (?paged=1&limit&before).
      const paged = req.query.paged === '1';
      const limit = Math.min(500, Math.max(1, parseInt(String(req.query.limit || (paged ? 80 : 500)), 10) || 80));
      const where: any = { groupId: req.params.id, ...olderMessagesCursor(req.query.before, req.query.beforeId) };
      const rows = await prisma.groupMessage.findMany({
        where,
        include: { sender: { select: SAFE_USER_SELECT }, reactions: true },
        orderBy: MESSAGE_PAGE_ORDER,
        take: limit + 1,
      });
      const hasMore = rows.length > limit;
      const messages = rows.slice(0, limit).reverse().map((m: any) => serializeGroupMessage(m, req.user.id));
      if (paged) return res.json({ messages, hasMore });
      res.json(messages);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du chargement des messages du groupe.' });
    }
  });

  app.post('/api/groups/:id/messages', requireAuth, async (req: any, res) => {
    try {
      const content = String(req.body?.content || '').trim();
      const replyToId = req.body?.replyToId ? String(req.body.replyToId) : null;
      const wantAnnouncement = !!req.body?.isAnnouncement;
      if (!content) return res.status(400).json({ error: 'Le contenu du message ne peut pas être vide.' });
      if (content.length > 2000) return res.status(400).json({ error: 'Message trop long (2000 caractères max).' });
      if (await moderation.guard(req, res, 'dm')) return;
      if (await moderation.filterText(res, content)) return;
      const group = await prisma.readingGroup.findUnique({ where: { id: req.params.id }, include: { members: { select: { id: true, username: true } } } });
      if (!group) return res.status(404).json({ error: 'Groupe introuvable' });
      if (!group.members.some((m) => m.id === req.user.id)) return res.status(403).json({ error: 'Action interdite' });
      const myRole = await effectiveRole(group, req.user.id);
      const isAdminPlus = groupRoleRank(myRole || 'member') >= GROUP_ROLE_RANK.admin;
      // Mode annonce : seuls les admins peuvent ecrire.
      if (group.messagePermission === 'admins' && !isAdminPlus) {
        return res.status(403).json({ error: 'Seuls les administrateurs peuvent envoyer des messages dans ce groupe.' });
      }
      const shareError = await validateChatShare(prisma, content);
      if (shareError) return res.status(400).json({ error: shareError });
      if (replyToId && !await prisma.groupMessage.findFirst({ where: { id: replyToId, groupId: group.id }, select: { id: true } })) return res.status(400).json({ error: 'Le message cité n’appartient pas à ce club.' });
      // Partage de medias desactive.
      const isMedia = isGroupMediaContent(content);
      if (!group.allowMedia && isMedia) {
        return res.status(403).json({ error: 'Le partage de médias est désactivé dans ce groupe.' });
      }
      // Seuls les admins peuvent marquer un message comme annonce.
      const isAnnouncement = wantAnnouncement && isAdminPlus;
      const message = await prisma.groupMessage.create({
        data: { groupId: req.params.id, senderId: req.user.id, content, replyToId, isAnnouncement },
        include: { sender: { select: SAFE_USER_SELECT }, reactions: true },
      });
      await prisma.readingGroup.update({ where: { id: req.params.id }, data: { updatedAt: new Date() } });
      // clientId : id temporaire de l'affichage optimiste, renvoye tel quel pour
      // que les appareils de l'expediteur dedupliquent sans doublon.
      const clientId = typeof req.body?.clientId === 'string' && /^[\w-]{1,64}$/.test(req.body.clientId) ? req.body.clientId : undefined;
      const serialized = { ...serializeGroupMessage(message), ...(clientId ? { clientId } : {}) };
      group.members.forEach((m) => io.to(`user:${m.id}`).emit('new_group_message', serialized));

      // Notification + push aux AUTRES membres (l'app peut etre fermee).
      // Un SPOILER (||…||) ne doit JAMAIS apparaitre en clair dans la notif :
      // on le remplace par une etiquette neutre avant de construire l'apercu.
      const gPreview = messagePreview({ content }).slice(0, 140);

      // MENTIONS (@pseudo) facon WhatsApp : on repere les membres tagues dans le
      // texte pour leur envoyer une notification DEDIEE (« vous a mentionne »),
      // plus visible qu'une notif de message ordinaire. On gere aussi @tous /
      // @everyone (tout le groupe) reserve aux admins.
      const mentionedNames = new Set(
        (content.match(/@([\p{L}0-9_]{2,})/gu) || []).map((s) => s.slice(1).toLowerCase())
      );
      const wantsAll = isAdminPlus && (mentionedNames.has('tous') || mentionedNames.has('everyone') || mentionedNames.has('all'));
      const mentionedIds = new Set<string>();
      if (wantsAll) {
        group.members.forEach((m) => { if (m.id !== req.user.id) mentionedIds.add(m.id); });
      } else if (mentionedNames.size) {
        group.members.forEach((m) => {
          if (m.id !== req.user.id && m.username && mentionedNames.has(m.username.toLowerCase())) mentionedIds.add(m.id);
        });
      }

      await Promise.all(
        group.members
          .filter((m) => m.id !== req.user.id)
          .map(async (m) => {
            const mentioned = mentionedIds.has(m.id);
            const notif = await prisma.notification.create({
              data: {
                userId: m.id,
                type: 'MESSAGE' as any,
                ...notificationContent(mentioned ? 'groupMention' : 'groupMessage', {
                  actor: req.user.username || '', group: group.name, preview: gPreview,
                }),
                data: {
                  actorId: req.user.id,
                  actorName: req.user.username,
                  groupId: group.id,
                  excerpt: gPreview,
                  mention: mentioned ? true : undefined,
                } as any,
              },
            });
            notifyUser(m.id, notif);
          })
      );

      res.status(201).json(serialized);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de l’envoi du message de groupe.' });
    }
  });

  // ─── SONDAGES DE GROUPE ──────────────────────────────────────────────────
  // Le sondage est un message dont le contenu commence par « [poll] » + JSON
  // { q: question, o: [options] }. Ici : lecture des resultats + vote.
  const parsePoll = (content: string): { q: string; o: string[] } | null => {
    if (!content || !content.startsWith('[poll]')) return null;
    try {
      const j = JSON.parse(content.slice(6));
      if (j && typeof j.q === 'string' && Array.isArray(j.o) && j.o.length >= 2) return { q: j.q, o: j.o.map((x: any) => String(x)) };
    } catch { /* ignore */ }
    return null;
  };
  const pollMemberGuard = async (messageId: string, userId: string) => {
    const msg = await prisma.groupMessage.findUnique({ where: { id: messageId }, select: { id: true, groupId: true, content: true } });
    if (!msg) return { error: 404 as const };
    const poll = parsePoll(msg.content);
    if (!poll) return { error: 400 as const };
    const group = await prisma.readingGroup.findUnique({ where: { id: msg.groupId }, include: { members: { select: { id: true } } } });
    if (!group || !group.members.some((m) => m.id === userId)) return { error: 403 as const };
    return { msg, poll, group };
  };

  app.get('/api/groups/messages/:id/poll', requireAuth, async (req: any, res) => {
    try {
      const g = await pollMemberGuard(req.params.id, req.user.id);
      if ('error' in g) return res.status(g.error).json({ error: 'Sondage indisponible.' });
      const votes = await prisma.groupPollVote.findMany({ where: { messageId: g.msg.id }, select: { userId: true, optionIndex: true } });
      const tallies = new Array(g.poll.o.length).fill(0);
      let myVote: number | null = null;
      for (const v of votes) { if (v.optionIndex >= 0 && v.optionIndex < tallies.length) tallies[v.optionIndex]++; if (v.userId === req.user.id) myVote = v.optionIndex; }
      res.json({ question: g.poll.q, options: g.poll.o, tallies, myVote, total: votes.length });
    } catch (e) {
      console.error('[POLL] read', e);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  app.post('/api/groups/messages/:id/vote', requireAuth, async (req: any, res) => {
    try {
      const g = await pollMemberGuard(req.params.id, req.user.id);
      if ('error' in g) return res.status(g.error).json({ error: 'Vote impossible.' });
      const optionIndex = Number(req.body?.optionIndex);
      if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= g.poll.o.length) {
        return res.status(400).json({ error: 'Option invalide.' });
      }
      await prisma.groupPollVote.upsert({
        where: { messageId_userId: { messageId: g.msg.id, userId: req.user.id } },
        update: { optionIndex },
        create: { messageId: g.msg.id, userId: req.user.id, optionIndex },
      });
      const votes = await prisma.groupPollVote.findMany({ where: { messageId: g.msg.id }, select: { userId: true, optionIndex: true } });
      const tallies = new Array(g.poll.o.length).fill(0);
      for (const v of votes) if (v.optionIndex >= 0 && v.optionIndex < tallies.length) tallies[v.optionIndex]++;
      // Diffusion aux membres pour un rafraichissement en direct (best-effort).
      const memberIds = await getGroupMemberIds(g.msg.groupId);
      memberIds.forEach((id) => io.to(`user:${id}`).emit('group_poll_updated', { messageId: g.msg.id, tallies, total: votes.length }));
      res.json({ tallies, myVote: optionIndex, total: votes.length });
    } catch (e) {
      console.error('[POLL] vote', e);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // Modifier son propre message de groupe (texte, <= 5 min).
  app.put('/api/groups/messages/:id', requireAuth, async (req: any, res) => {
    try {
      const content = String(req.body?.content || '').trim();
      if (!content) return res.status(400).json({ error: 'Contenu vide.' });
      if (content.length > 2000) return res.status(400).json({ error: 'Message trop long (2000 caractères max).' });
      const msg = await prisma.groupMessage.findUnique({ where: { id: req.params.id } });
      if (!msg) return res.status(404).json({ error: 'Message introuvable' });
      if (msg.senderId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      if (msg.deletedForEveryone) return res.status(400).json({ error: 'Message supprimé' });
      if (Date.now() - new Date(msg.createdAt).getTime() > 5 * 60 * 1000) {
        return res.status(403).json({ error: 'Délai dépassé (5 min) pour modifier' });
      }
      if (!isEditableChatText(msg.content) || !isEditableChatText(content)) return res.status(400).json({ error: 'Seuls les messages texte peuvent être modifiés.' });
      const shareError = await validateChatShare(prisma, content);
      if (shareError) return res.status(400).json({ error: shareError });
      if (isGroupMediaContent(content)) {
        const group = await prisma.readingGroup.findUnique({ where: { id: msg.groupId }, select: { allowMedia: true } });
        if (group?.allowMedia === false) return res.status(403).json({ error: 'Le partage de médias est désactivé dans ce club.' });
      }
      const updated = await prisma.groupMessage.update({ where: { id: req.params.id }, data: { content, editedAt: new Date() }, include: { sender: { select: SAFE_USER_SELECT } } });
      const serialized = serializeGroupMessage(updated);
      const members = await getGroupMemberIds(msg.groupId);
      members.forEach((id) => io.to(`user:${id}`).emit('group_message_updated', serialized));
      res.json(serialized);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la modification.' });
    }
  });

  // Supprimer pour tout le monde son propre message de groupe (<= 6 min).
  app.delete('/api/groups/messages/:id', requireAuth, async (req: any, res) => {
    try {
      const msg = await prisma.groupMessage.findUnique({ where: { id: req.params.id } });
      if (!msg) return res.status(404).json({ error: 'Message introuvable' });
      if (msg.senderId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
      if (Date.now() - new Date(msg.createdAt).getTime() > 6 * 60 * 1000) {
        return res.status(403).json({ error: 'Délai dépassé (6 min) pour supprimer pour tout le monde' });
      }
      const updated = await prisma.groupMessage.update({ where: { id: req.params.id }, data: { deletedForEveryone: true, content: '' }, include: { sender: { select: SAFE_USER_SELECT } } });
      const serialized = serializeGroupMessage(updated);
      const members = await getGroupMemberIds(msg.groupId);
      members.forEach((id) => io.to(`user:${id}`).emit('group_message_updated', serialized));
      res.json(serialized);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la suppression.' });
    }
  });

  // Marque le groupe comme LU jusqu'a maintenant pour l'utilisateur courant.
  app.put('/api/groups/:id/read', requireAuth, async (req: any, res) => {
    try {
      const members = await getGroupMemberIds(req.params.id);
      if (!members.includes(req.user.id)) return res.status(403).json({ error: 'Action interdite' });
      const now = new Date();
      await prisma.groupRead.upsert({
        where: { groupId_userId: { groupId: req.params.id, userId: req.user.id } },
        update: { lastRead: now },
        create: { groupId: req.params.id, userId: req.user.id, lastRead: now },
      });
      const at = now.toISOString();
      members.forEach((id) => io.to(`user:${id}`).emit('group_read', { groupId: req.params.id, userId: req.user.id, at }));
      res.json({ success: true, at });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // Etat de lecture (par membre) de TOUS les groupes de l'utilisateur.
  app.get('/api/groups/reads', requireAuth, async (req: any, res) => {
    try {
      const groups = await prisma.readingGroup.findMany({
        where: { members: { some: { id: req.user.id } } },
        select: { id: true },
      });
      const ids = groups.map((g) => g.id);
      if (!ids.length) return res.json([]);
      const reads = await prisma.groupRead.findMany({
        where: { groupId: { in: ids } },
        select: { groupId: true, userId: true, lastRead: true },
      });
      res.json(reads.map((r) => ({ groupId: r.groupId, userId: r.userId, at: r.lastRead.toISOString() })));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // Helper : renvoie le groupe (roster complet) et notifie ses membres en direct.
  const broadcastGroupUpdate = async (groupId: string) => {
    const fresh = await prisma.readingGroup.findUnique({ where: { id: groupId }, include: GROUP_INCLUDE });
    if (!fresh) return null;
    const serialized = serializeGroup(fresh);
    // On notifie aussi bien les membres actifs que les personnes en attente/bannies
    // (pour qu'elles voient leur statut evoluer).
    const ids = new Set<string>([
      ...fresh.members.map((m: any) => m.id),
      ...(fresh.memberships || []).map((gm: any) => gm.userId),
    ]);
    ids.forEach((id) => io.to(`user:${id}`).emit('group_updated', serialized));
    return serialized;
  };

  // Charge un groupe et le role effectif de l'appelant ; gere 404/403 standard.
  const loadGroupForActor = async (groupId: string, userId: string) => {
    const group = await prisma.readingGroup.findUnique({ where: { id: groupId } });
    if (!group) return { error: 404 as const };
    const role = await effectiveRole(group, userId);
    return { group, role };
  };

  const genInviteCode = () => crypto.randomBytes(6).toString('base64url');

  // Découverte : groupes PUBLICS (visible & ouvert), pour les rejoindre sans
  // lien. IMPORTANT : cette route DOIT etre declaree AVANT `/api/groups/:id`,
  // sinon Express fait matcher « /api/groups/public » sur « :id » (id="public")
  // -> le handler ci-dessous n'est jamais atteint et l'app recoit un 404
  // « Groupe introuvable » (avec jeton) ou 401 (sans jeton).
  app.get('/api/groups/public', requireAuth, async (req: any, res) => {
    try {
      const groups = await prisma.readingGroup.findMany({
        where: { visibility: 'public' },
        select: {
          id: true, name: true, description: true, avatar: true, storyId: true,
          requireApproval: true, createdAt: true,
          _count: { select: { members: true } },
          members: { where: { id: req.user.id }, select: { id: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 60,
      });
      res.json(groups.map((g) => ({
        id: g.id,
        name: g.name,
        description: g.description || '',
        avatar: g.avatar || undefined,
        storyId: g.storyId || undefined,
        memberCount: g._count.members,
        requireApproval: !!g.requireApproval,
        isMember: g.members.length > 0,
      })));
    } catch (error) {
      console.error('[GROUPS] public:', error);
      res.status(500).json({ error: 'Erreur lors du chargement des groupes publics.' });
    }
  });

  // GET un groupe complet (roster) — reserve aux membres actifs.
  app.get('/api/groups/:id', requireAuth, async (req: any, res) => {
    try {
      const group = await prisma.readingGroup.findUnique({ where: { id: req.params.id }, include: GROUP_INCLUDE });
      if (!group) return res.status(404).json({ error: 'Groupe introuvable' });
      if (!group.members.some((m: any) => m.id === req.user.id)) return res.status(403).json({ error: 'Action interdite' });
      res.json(serializeGroup(group));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // Modifier un groupe : infos (nom/desc/photo) + parametres (visibilite,
  // permissions, approbation...). Permissions par champ.
  app.put('/api/groups/:id', requireAuth, async (req: any, res) => {
    try {
      const { group, role, error } = await loadGroupForActor(req.params.id, req.user.id);
      if (error) return res.status(404).json({ error: 'Groupe introuvable' });
      if (!role) return res.status(403).json({ error: 'Action interdite' });
      const isAdminPlus = groupRoleRank(role) >= GROUP_ROLE_RANK.admin;
      const b = req.body || {};
      const data: any = {};

      // Infos du groupe : selon whoCanEditInfo.
      const canEditInfo = group!.whoCanEditInfo === 'all' || isAdminPlus;
      const wantsInfo = ['name', 'description', 'avatar'].some((k) => b[k] !== undefined);
      if (wantsInfo) {
        if (!canEditInfo) return res.status(403).json({ error: 'Vous n’êtes pas autorisé à modifier les infos du groupe.' });
        if (typeof b.name === 'string' && b.name.trim()) data.name = b.name.trim().slice(0, 120);
        if (typeof b.description === 'string') data.description = b.description.slice(0, 1000);
        if (typeof b.avatar === 'string') data.avatar = b.avatar;
      }

      // Parametres de gouvernance : admin minimum.
      const govKeys = ['visibility', 'whoCanEditInfo', 'messagePermission', 'allowReactions', 'allowMedia', 'requireApproval'];
      const wantsGov = govKeys.some((k) => b[k] !== undefined);
      if (wantsGov) {
        if (!isAdminPlus) return res.status(403).json({ error: 'Seuls les administrateurs peuvent modifier les paramètres.' });
        if (['public', 'private', 'invite'].includes(b.visibility)) data.visibility = b.visibility;
        if (['all', 'admins'].includes(b.whoCanEditInfo)) data.whoCanEditInfo = b.whoCanEditInfo;
        if (['all', 'admins'].includes(b.messagePermission)) data.messagePermission = b.messagePermission;
        if (typeof b.allowReactions === 'boolean') data.allowReactions = b.allowReactions;
        if (typeof b.allowMedia === 'boolean') data.allowMedia = b.allowMedia;
        if (typeof b.requireApproval === 'boolean') data.requireApproval = b.requireApproval;
      }

      if (!Object.keys(data).length) return res.json(await broadcastGroupUpdate(req.params.id));
      await prisma.readingGroup.update({ where: { id: req.params.id }, data });
      res.json(await broadcastGroupUpdate(req.params.id));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la modification du groupe.' });
    }
  });

  // Ajouter des membres directement — admin minimum.
  app.post('/api/groups/:id/members', requireAuth, async (req: any, res) => {
    try {
      const { group, role, error } = await loadGroupForActor(req.params.id, req.user.id);
      if (error) return res.status(404).json({ error: 'Groupe introuvable' });
      if (groupRoleRank(role || '') < GROUP_ROLE_RANK.admin) return res.status(403).json({ error: 'Seuls les administrateurs peuvent ajouter des membres.' });
      const requestedAdd: string[] = Array.isArray(req.body?.memberIds) ? req.body.memberIds : [];
      if (!requestedAdd.length) return res.status(400).json({ error: 'Aucun membre à ajouter.' });
      // On ne peut ajouter que ses AMIS (amitié ACCEPTED), jamais un compte
      // banni ni quelqu'un avec qui un blocage existe (dans un sens ou l'autre).
      // Un administrateur PLATEFORME est exempté de la condition d'amitié
      // (pas des comptes bannis ni des blocages).
      const isPlatformAdmin = isAdminUser(req.user);
      const ctx = await addableMemberContext(req.user.id, requestedAdd, isPlatformAdmin);
      const { allowed: ids, rejected } = partitionAddableMembers(requestedAdd, ctx);
      if (rejected.length) {
        return res.status(403).json({ error: 'Vous ne pouvez ajouter que des amis (ni bannis ni bloqués).', code: 'CLUB_ADD_NOT_FRIEND', rejected });
      }
      if (!ids.length) return res.status(400).json({ error: 'Aucun membre à ajouter.' });
      const users = await prisma.user.findMany({ where: { id: { in: ids }, isBanned: false }, select: { id: true } });
      const validIds = users.map((u) => u.id);
      await prisma.readingGroup.update({
        where: { id: req.params.id },
        data: { members: { connect: validIds.map((id) => ({ id })) } },
      });
      for (const id of validIds) await ensureMembership(req.params.id, id, 'member', 'active');
      groupMembersCache.delete(req.params.id);
      const serialized = await broadcastGroupUpdate(req.params.id);
      // Les nouveaux membres recoivent le groupe complet (group_updated ne suffit
      // pas : le groupe n'est pas encore dans leur liste).
      validIds.forEach((id) => io.to(`user:${id}`).emit('group_created', serialized));
      res.json(serialized);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de l’ajout de membres.' });
    }
  });

  // Retirer / exclure un membre — admin (sur role inferieur) ; ou depart volontaire.
  app.delete('/api/groups/:id/members/:userId', requireAuth, async (req: any, res) => {
    try {
      const { group, role, error } = await loadGroupForActor(req.params.id, req.user.id);
      if (error) return res.status(404).json({ error: 'Groupe introuvable' });
      const targetId = req.params.userId;
      const isSelf = targetId === req.user.id;
      const targetRole = await effectiveRole(group!, targetId);
      if (targetId === group!.creatorId) return res.status(400).json({ error: 'Le propriétaire ne peut pas être retiré du groupe.' });
      if (!isSelf) {
        if (groupRoleRank(role || '') < GROUP_ROLE_RANK.admin) return res.status(403).json({ error: 'Action interdite.' });
        if (groupRoleRank(targetRole || 'member') >= groupRoleRank(role || '')) {
          return res.status(403).json({ error: 'Vous ne pouvez pas exclure un membre de rang égal ou supérieur.' });
        }
      }
      await prisma.readingGroup.update({ where: { id: req.params.id }, data: { members: { disconnect: { id: targetId } } } });
      await prisma.groupMember.updateMany({ where: { groupId: req.params.id, userId: targetId }, data: { status: 'removed' } });
      groupMembersCache.delete(req.params.id);
      await broadcastGroupUpdate(req.params.id);
      io.to(`user:${targetId}`).emit('group_removed', { groupId: req.params.id });
      res.status(204).end();
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du retrait du membre.' });
    }
  });

  // Definir le ROLE d'un membre (admin/moderateur/membre) ou TRANSFERER la propriete.
  app.post('/api/groups/:id/members/:userId/role', requireAuth, async (req: any, res) => {
    try {
      const { group, role, error } = await loadGroupForActor(req.params.id, req.user.id);
      if (error) return res.status(404).json({ error: 'Groupe introuvable' });
      const newRole = String(req.body?.role || '');
      if (!['admin', 'moderator', 'member', 'owner'].includes(newRole)) return res.status(400).json({ error: 'Rôle invalide.' });
      const targetId = req.params.userId;
      if (targetId === req.user.id) return res.status(400).json({ error: 'Vous ne pouvez pas changer votre propre rôle.' });
      const actorRank = groupRoleRank(role || '');
      if (actorRank < GROUP_ROLE_RANK.admin) return res.status(403).json({ error: 'Action interdite.' });
      const targetRole = await effectiveRole(group!, targetId);
      if (!targetRole) return res.status(404).json({ error: 'Membre introuvable.' });

      // Transfert de propriete : reserve au proprietaire.
      if (newRole === 'owner') {
        if (role !== 'owner') return res.status(403).json({ error: 'Seul le propriétaire peut transférer la propriété.' });
        await ensureMembership(req.params.id, targetId, 'owner', 'active');
        await ensureMembership(req.params.id, req.user.id, 'admin', 'active');
        await prisma.readingGroup.update({ where: { id: req.params.id }, data: { creatorId: targetId } });
        return res.json(await broadcastGroupUpdate(req.params.id));
      }

      // Nommer/retirer un ADMIN : reserve au proprietaire.
      if ((newRole === 'admin' || targetRole === 'admin') && role !== 'owner') {
        return res.status(403).json({ error: 'Seul le propriétaire peut nommer ou retirer un administrateur.' });
      }
      // On ne touche pas a un rang superieur/egal au sien (hors owner).
      if (role !== 'owner' && groupRoleRank(targetRole) >= actorRank) {
        return res.status(403).json({ error: 'Action interdite sur ce membre.' });
      }
      if (targetId === group!.creatorId) return res.status(400).json({ error: 'Le rôle du propriétaire ne peut pas être modifié.' });

      await ensureMembership(req.params.id, targetId, newRole, 'active');
      res.json(await broadcastGroupUpdate(req.params.id));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du changement de rôle.' });
    }
  });

  // Bannir un membre — admin (sur rang inferieur).
  app.post('/api/groups/:id/members/:userId/ban', requireAuth, async (req: any, res) => {
    try {
      const { group, role, error } = await loadGroupForActor(req.params.id, req.user.id);
      if (error) return res.status(404).json({ error: 'Groupe introuvable' });
      const targetId = req.params.userId;
      if (targetId === group!.creatorId) return res.status(400).json({ error: 'Le propriétaire ne peut pas être banni.' });
      if (groupRoleRank(role || '') < GROUP_ROLE_RANK.admin) return res.status(403).json({ error: 'Action interdite.' });
      const targetRole = await effectiveRole(group!, targetId);
      if (groupRoleRank(targetRole || 'member') >= groupRoleRank(role || '')) return res.status(403).json({ error: 'Action interdite sur ce membre.' });
      await prisma.readingGroup.update({ where: { id: req.params.id }, data: { members: { disconnect: { id: targetId } } } });
      await ensureMembership(req.params.id, targetId, 'member', 'banned');
      groupMembersCache.delete(req.params.id);
      await broadcastGroupUpdate(req.params.id);
      io.to(`user:${targetId}`).emit('group_removed', { groupId: req.params.id });
      res.status(204).end();
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du bannissement.' });
    }
  });

  // Lever un bannissement (le membre n'est PAS reintegre automatiquement).
  app.post('/api/groups/:id/members/:userId/unban', requireAuth, async (req: any, res) => {
    try {
      const { role, error } = await loadGroupForActor(req.params.id, req.user.id);
      if (error) return res.status(404).json({ error: 'Groupe introuvable' });
      if (groupRoleRank(role || '') < GROUP_ROLE_RANK.admin) return res.status(403).json({ error: 'Action interdite.' });
      await prisma.groupMember.updateMany({ where: { groupId: req.params.id, userId: req.params.userId, status: 'banned' }, data: { status: 'removed' } });
      res.json(await broadcastGroupUpdate(req.params.id));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // ---- Lien d'invitation ---------------------------------------------------
  app.get('/api/groups/:id/invite', requireAuth, async (req: any, res) => {
    try {
      const { group, role, error } = await loadGroupForActor(req.params.id, req.user.id);
      if (error) return res.status(404).json({ error: 'Groupe introuvable' });
      if (groupRoleRank(role || '') < GROUP_ROLE_RANK.admin) return res.status(403).json({ error: 'Action interdite.' });
      let code = group!.inviteCode;
      if (!code) {
        code = genInviteCode();
        await prisma.readingGroup.update({ where: { id: req.params.id }, data: { inviteCode: code } });
      }
      res.json({ code, enabled: group!.inviteEnabled !== false });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  app.post('/api/groups/:id/invite/reset', requireAuth, async (req: any, res) => {
    try {
      const { role, error } = await loadGroupForActor(req.params.id, req.user.id);
      if (error) return res.status(404).json({ error: 'Groupe introuvable' });
      if (groupRoleRank(role || '') < GROUP_ROLE_RANK.admin) return res.status(403).json({ error: 'Action interdite.' });
      const code = genInviteCode();
      await prisma.readingGroup.update({ where: { id: req.params.id }, data: { inviteCode: code } });
      res.json({ code });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  app.post('/api/groups/:id/invite/toggle', requireAuth, async (req: any, res) => {
    try {
      const { role, error } = await loadGroupForActor(req.params.id, req.user.id);
      if (error) return res.status(404).json({ error: 'Groupe introuvable' });
      if (groupRoleRank(role || '') < GROUP_ROLE_RANK.admin) return res.status(403).json({ error: 'Action interdite.' });
      const enabled = !!req.body?.enabled;
      await prisma.readingGroup.update({ where: { id: req.params.id }, data: { inviteEnabled: enabled } });
      res.json({ enabled });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // Apercu d'un groupe via code (avant de rejoindre).
  app.get('/api/groups/preview/:code', requireAuth, async (req: any, res) => {
    try {
      const group = await prisma.readingGroup.findUnique({ where: { inviteCode: req.params.code }, include: { members: { select: { id: true } } } });
      if (!group || group.inviteEnabled === false) return res.status(404).json({ error: 'Lien d’invitation invalide ou désactivé.' });
      res.json({ id: group.id, name: group.name, avatar: group.avatar || undefined, description: group.description || '', memberCount: group.members.length, requireApproval: !!group.requireApproval, visibility: group.visibility || 'private' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // (La route GET /api/groups/public est declaree plus haut, AVANT
  // /api/groups/:id, pour ne pas etre masquee par le parametre :id.)

  app.post('/api/groups/join', requireAuth, async (req: any, res) => {
    try {
      const code = String(req.body?.code || '').trim();
      const groupId = String(req.body?.groupId || '').trim();
      let group: any = null;
      if (code) {
        group = await prisma.readingGroup.findUnique({ where: { inviteCode: code }, include: { members: { select: { id: true } } } });
        if (!group || group.inviteEnabled === false) return res.status(404).json({ error: 'Lien d’invitation invalide ou désactivé.' });
      } else if (groupId) {
        // Adhesion DIRECTE par identifiant : reservee aux groupes PUBLICS (les
        // « privé »/« invite » exigent un lien / un ajout par un admin).
        group = await prisma.readingGroup.findUnique({ where: { id: groupId }, include: { members: { select: { id: true } } } });
        if (!group) return res.status(404).json({ error: 'Groupe introuvable.' });
        if (group.visibility !== 'public') {
          return res.status(403).json({ error: 'Ce groupe n’est pas public : il faut un lien d’invitation.' });
        }
      } else {
        return res.status(400).json({ error: 'Code ou groupe requis.' });
      }
      const existing = await getMembership(group.id, req.user.id);
      if (existing?.status === 'banned') return res.status(403).json({ error: 'Vous avez été banni de ce groupe.' });
      if (group.members.some((m: any) => m.id === req.user.id)) {
        return res.json({ status: 'member', group: serializeGroup(await prisma.readingGroup.findUnique({ where: { id: group.id }, include: GROUP_INCLUDE })) });
      }
      // Visibilite REELLEMENT appliquee : un groupe « Privé » ne se rejoint PAS via
      // un lien (seul un administrateur peut ajouter des membres). Avant, n'importe
      // qui avec le lien pouvait entrer dans un groupe pourtant marque prive.
      if (group.visibility === 'private') {
        return res.status(403).json({ error: 'Ce groupe est privé : seul un administrateur peut vous y ajouter.' });
      }
      if (group.requireApproval) {
        // Demande déjà en attente : no-op (pas de nouvelle notification aux admins).
        if (existing?.status === 'pending') return res.json({ status: 'pending' });
        await ensureMembership(group.id, req.user.id, 'member', 'pending');
        await broadcastGroupUpdate(group.id);
        // ALERTER les administrateurs : sans ca, la demande d'adhesion etait une
        // « action sans consequence » (aucune notification, l'admin devait ouvrir
        // les reglages du groupe par hasard). On notifie chaque admin/proprietaire
        // (temps reel + push), en evitant de se notifier soi-meme.
        try {
          const admins = await prisma.groupMember.findMany({
            where: { groupId: group.id, role: { in: ['owner', 'admin'] }, status: 'active' },
            select: { userId: true },
          });
          const adminIds = new Set<string>(admins.map((a) => a.userId));
          if (group.creatorId) adminIds.add(group.creatorId);
          adminIds.delete(req.user.id);
          for (const adminId of adminIds) {
            const notification = await prisma.notification.create({
              data: {
                userId: adminId,
                type: 'GROUP_REQUEST' as any,
                ...notificationContent('groupRequest', { actor: req.user.username || '', group: group.name }),
                data: {
                  groupId: group.id,
                  groupName: group.name,
                  actorId: req.user.id,
                  actorName: req.user.username,
                  actorAvatar: req.user.avatar || '',
                } as any,
              },
            });
            notifyUser(adminId, notification);
          }
        } catch (e) {
          console.error('[GROUPS] notif demande adhesion:', e);
        }
        return res.json({ status: 'pending' });
      }
      await prisma.readingGroup.update({ where: { id: group.id }, data: { members: { connect: { id: req.user.id } } } });
      await ensureMembership(group.id, req.user.id, 'member', 'active');
      groupMembersCache.delete(group.id);
      const serialized = await broadcastGroupUpdate(group.id);
      io.to(`user:${req.user.id}`).emit('group_created', serialized);
      res.json({ status: 'joined', group: serialized });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de l’adhésion.' });
    }
  });

  // Approuver / refuser une demande d'adhesion (approbation manuelle).
  app.post('/api/groups/:id/requests/:userId/approve', requireAuth, async (req: any, res) => {
    try {
      const { role, error } = await loadGroupForActor(req.params.id, req.user.id);
      if (error) return res.status(404).json({ error: 'Groupe introuvable' });
      if (groupRoleRank(role || '') < GROUP_ROLE_RANK.admin) return res.status(403).json({ error: 'Action interdite.' });
      const pending = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: req.params.id, userId: req.params.userId } } });
      if (!pending || pending.status !== 'pending') return res.status(404).json({ error: 'Demande introuvable.' });
      await prisma.readingGroup.update({ where: { id: req.params.id }, data: { members: { connect: { id: req.params.userId } } } });
      await prisma.groupMember.update({ where: { groupId_userId: { groupId: req.params.id, userId: req.params.userId } }, data: { status: 'active' } });
      groupMembersCache.delete(req.params.id);
      const serialized = await broadcastGroupUpdate(req.params.id);
      io.to(`user:${req.params.userId}`).emit('group_created', serialized);
      res.json({ success: true });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  app.post('/api/groups/:id/requests/:userId/reject', requireAuth, async (req: any, res) => {
    try {
      const { role, error } = await loadGroupForActor(req.params.id, req.user.id);
      if (error) return res.status(404).json({ error: 'Groupe introuvable' });
      if (groupRoleRank(role || '') < GROUP_ROLE_RANK.admin) return res.status(403).json({ error: 'Action interdite.' });
      await prisma.groupMember.updateMany({ where: { groupId: req.params.id, userId: req.params.userId, status: 'pending' }, data: { status: 'removed' } });
      res.json(await broadcastGroupUpdate(req.params.id));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // ---- Contenu : epingles, suppression admin, reactions -------------------
  const relayMessageUpdate = async (messageId: string) => {
    const fresh = await prisma.groupMessage.findUnique({ where: { id: messageId }, include: { sender: { select: SAFE_USER_SELECT }, reactions: true } });
    if (!fresh) return null;
    const serialized = serializeGroupMessage(fresh);
    const members = await getGroupMemberIds(fresh.groupId);
    members.forEach((id) => io.to(`user:${id}`).emit('group_message_updated', serialized));
    return serialized;
  };

  const pinHandler = (pin: boolean) => async (req: any, res: any) => {
    try {
      const msg = await prisma.groupMessage.findUnique({ where: { id: req.params.id } });
      if (!msg) return res.status(404).json({ error: 'Message introuvable' });
      const { group, role, error } = await loadGroupForActor(msg.groupId, req.user.id);
      if (error || !group) return res.status(404).json({ error: 'Groupe introuvable' });
      if (groupRoleRank(role || '') < GROUP_ROLE_RANK.moderator) return res.status(403).json({ error: 'Action interdite.' });
      await prisma.groupMessage.update({ where: { id: req.params.id }, data: { pinned: pin, pinnedAt: pin ? new Date() : null } });
      res.json(await relayMessageUpdate(req.params.id));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  };
  app.post('/api/groups/messages/:id/pin', requireAuth, pinHandler(true));
  app.post('/api/groups/messages/:id/unpin', requireAuth, pinHandler(false));

  app.get('/api/groups/:id/pinned', requireAuth, async (req: any, res) => {
    try {
      const members = await getGroupMemberIds(req.params.id);
      if (!members.includes(req.user.id)) return res.status(403).json({ error: 'Action interdite' });
      const pins = await prisma.groupMessage.findMany({ where: { groupId: req.params.id, pinned: true, deletedForEveryone: false }, include: { sender: { select: SAFE_USER_SELECT }, reactions: true }, orderBy: { pinnedAt: 'desc' } });
      res.json(pins.map((m: any) => serializeGroupMessage(m, req.user.id)));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // Suppression de N'IMPORTE QUEL message par un moderateur/admin.
  app.delete('/api/groups/messages/:id/admin', requireAuth, async (req: any, res) => {
    try {
      const msg = await prisma.groupMessage.findUnique({ where: { id: req.params.id } });
      if (!msg) return res.status(404).json({ error: 'Message introuvable' });
      const { role, error } = await loadGroupForActor(msg.groupId, req.user.id);
      if (error) return res.status(404).json({ error: 'Groupe introuvable' });
      const actorRank = groupRoleRank(role || '');
      if (actorRank < GROUP_ROLE_RANK.moderator) return res.status(403).json({ error: 'Action interdite.' });
      // Comme pour l'exclusion : on ne modère pas un rang égal ou supérieur.
      if (msg.senderId && msg.senderId !== req.user.id) {
        const g = await prisma.readingGroup.findUnique({ where: { id: msg.groupId }, select: { creatorId: true } });
        const authorRole = g ? await effectiveRole(g, msg.senderId) : null;
        if (authorRole && groupRoleRank(authorRole) >= actorRank) return res.status(403).json({ error: 'Action interdite.' });
      }
      await prisma.groupMessage.update({ where: { id: req.params.id }, data: { deletedForEveryone: true, deletedByAdmin: true, content: '', pinned: false } });
      res.json(await relayMessageUpdate(req.params.id));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // Reagir a un message (toggle) — si les reactions sont autorisees.
  // Supprimer un groupe entierement — reserve au proprietaire.
  app.delete('/api/groups/:id', requireAuth, async (req: any, res) => {
    try {
      const group = await prisma.readingGroup.findUnique({ where: { id: req.params.id }, include: { members: { select: { id: true } }, memberships: { select: { userId: true } } } });
      if (!group) return res.status(404).json({ error: 'Groupe introuvable' });
      if (group.creatorId !== req.user.id) return res.status(403).json({ error: 'Seul le propriétaire peut supprimer le groupe.' });
      const recipients = new Set<string>([...group.members.map((m: any) => m.id), ...group.memberships.map((g: any) => g.userId)]);
      await prisma.readingGroup.delete({ where: { id: req.params.id } });
      groupMembersCache.delete(req.params.id);
      recipients.forEach((id) => io.to(`user:${id}`).emit('group_removed', { groupId: req.params.id }));
      res.status(204).end();
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la suppression du groupe.' });
    }
  });

  const GROUP_REACTIONS = new Set<string>(['👍', '❤️', '😂', '😮', '😢', '🙏', ...CHAT_REACTIONS]);
  app.post('/api/groups/messages/:id/react', requireAuth, async (req: any, res) => {
    try {
      const emoji = String(req.body?.emoji || '').slice(0, 8);
      if (!emoji) return res.status(400).json({ error: 'Emoji requis.' });
      const msg = await prisma.groupMessage.findUnique({ where: { id: req.params.id }, include: { group: true } });
      if (!msg) return res.status(404).json({ error: 'Message introuvable' });
      const members = await getGroupMemberIds(msg.groupId);
      if (!members.includes(req.user.id)) return res.status(403).json({ error: 'Action interdite' });
      if (msg.group.allowReactions === false) return res.status(403).json({ error: 'Les réactions sont désactivées dans ce groupe.' });
      const existing = await prisma.groupMessageReaction.findUnique({ where: { messageId_userId_emoji: { messageId: req.params.id, userId: req.user.id, emoji } } });
      // Ajout : liste blanche et message non supprimé (le retrait reste toujours possible).
      if (!existing && (!GROUP_REACTIONS.has(emoji) || msg.deletedForEveryone)) return res.status(400).json({ error: 'Réaction invalide.' });
      if (existing) {
        await prisma.groupMessageReaction.delete({ where: { id: existing.id } });
      } else {
        await prisma.groupMessageReaction.create({ data: { messageId: req.params.id, userId: req.user.id, emoji } });
      }
      res.json(await relayMessageUpdate(req.params.id));
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // Follow
  app.post('/api/users/:id/follow', requireAuth, async (req: any, res) => {
    const followingId = req.params.id;
    try {
      if (followingId === req.user.id) {
        return res.status(400).json({ error: 'Tu ne peux pas te suivre toi-même' });
      }
      const target = await prisma.user.findUnique({ where: { id: followingId }, select: { whoCanFollow: true } });
      if (!target) return res.status(404).json({ error: 'Utilisateur introuvable' });
      // Réglage « Qui peut me suivre » : 'none' bloque tout nouvel abonnement.
      if (target.whoCanFollow === 'none') {
        return res.status(403).json({ error: 'Cet utilisateur n’accepte pas de nouveaux abonnés.' });
      }
      // Un blocage (dans un sens ou l'autre) interdit le suivi.
      if (await blockExistsBetween(req.user.id, followingId)) {
        return res.status(403).json({ error: 'Action impossible : un blocage est actif.' });
      }
      const alreadyFollowing = await prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: req.user.id, followingId } },
        select: { id: true },
      });
      const follow = await prisma.follow.upsert({
        where: { followerId_followingId: { followerId: req.user.id, followingId } },
        update: {},
        create: { followerId: req.user.id, followingId },
      });
      // XP : nouvel abonnement uniquement (l'abonné = lecteur, le suivi = auteur).
      if (!alreadyFollowing) {
        // Plafonds journaliers : s'abonner / se desabonner en boucle ne rapporte plus d'XP infinie.
        awardCappedXp(req.user.id, 'reader', XP.followGiven, 'followGiven', 20).catch(() => {});
        awardCappedXp(followingId, 'author', XP.followerGained, 'followerGained', 50).catch(() => {});
      }

      // Notification au PREMIER abonnement seulement : le follow-unfollow en
      // boucle ne re-notifie pas (anti-spam / harcèlement).
      let notification: any = null;
      if (!alreadyFollowing) {
        notification = await prisma.notification.create({
          data: {
            userId: followingId,
            type: 'FOLLOW' as any,
            ...notificationContent('follow', { actor: req.user.username || '' }),
            data: {
              actorId: req.user.id,
              actorName: req.user.username,
              actorAvatar: req.user.avatar || '',
            } as any
          },
        });
        notifyUser(followingId, notification);
      }
      
      // Real-time synchronization socket events for follow
      io.to(`user:${followingId}`).emit('user_followed', { followerId: req.user.id, followingId });
      io.to(`user:${req.user.id}`).emit('user_followed', { followerId: req.user.id, followingId });

      // Fetch updated users
      const updatedCurrentUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        include: { followers: true, following: true, blockedUsers: true }
      });
      const updatedTargetUser = await prisma.user.findUnique({
        where: { id: followingId },
        include: { followers: true, following: true, blockedUsers: true }
      });

      console.log(`[FOLLOW] succès de l'abonnement - followerId: ${req.user.id}, followingId: ${followingId}`);
      res.status(201).json({ 
        follow, 
        notification,
        currentUser: serializeUser(updatedCurrentUser, true),
        targetUser: serializeUser(updatedTargetUser, false, req.user.id)
      });
    } catch (error) {
      console.error(`[FOLLOW] erreur lors de l'abonnement - followerId: ${req.user.id}, followingId: ${followingId} :`, error);
      res.status(500).json({ error: "Erreur lors de l'abonnement" });
    }
  });

  app.delete('/api/users/:id/follow', requireAuth, async (req: any, res) => {
    const followingId = req.params.id;
    try {
      await prisma.follow.deleteMany({
        where: {
          followerId: req.user.id,
          followingId,
        },
      });

      // Real-time synchronization socket events for unfollow
      io.to(`user:${followingId}`).emit('user_unfollowed', { followerId: req.user.id, followingId });
      io.to(`user:${req.user.id}`).emit('user_unfollowed', { followerId: req.user.id, followingId });

      // Fetch updated users
      const updatedCurrentUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        include: { followers: true, following: true, blockedUsers: true }
      });
      const updatedTargetUser = await prisma.user.findUnique({
        where: { id: followingId },
        include: { followers: true, following: true, blockedUsers: true }
      });

      console.log(`[FOLLOW] succès de désabonnement - followerId: ${req.user.id}, followingId: ${followingId}`);
      res.status(200).json({
        currentUser: serializeUser(updatedCurrentUser, true),
        targetUser: serializeUser(updatedTargetUser, false, req.user.id)
      });
    } catch (error) {
      console.error(`[FOLLOW] erreur lors du désabonnement - followerId: ${req.user.id}, followingId: ${followingId} :`, error);
      res.status(500).json({ error: 'Abonnement non trouvé' });
    }
  });

  app.get('/api/users/:id/followers', async (req, res) => {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ error: 'Utilisateur non trouvé' });
    const viewer = await getUserFromAuthorizationHeader(req);
    const isSelfOrAdmin = viewer?.id === target.id || isAdminUser(viewer);
    if (!isSelfOrAdmin && !canListSocial('followers', target)) return res.status(403).json({ error: 'La liste des abonnés est privée' });
    const followers = await prisma.follow.findMany({ where: { followingId: req.params.id }, include: { follower: { select: SAFE_USER_SELECT } }, orderBy: { createdAt: 'desc' }, ...socialListPage(req) });
    res.json(followers.map((f: any) => serializeUser(f.follower)));
  });

  app.get('/api/users/:id/following', async (req, res) => {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ error: 'Utilisateur non trouvé' });
    const viewer = await getUserFromAuthorizationHeader(req);
    const isSelfOrAdmin = viewer?.id === target.id || isAdminUser(viewer);
    if (!isSelfOrAdmin && !canListSocial('following', target)) return res.status(403).json({ error: 'La liste des suivis est privée' });
    const following = await prisma.follow.findMany({ where: { followerId: req.params.id }, include: { following: { select: SAFE_USER_SELECT } }, orderBy: { createdAt: 'desc' }, ...socialListPage(req) });
    res.json(following.map((f: any) => serializeUser(f.following)));
  });

  // Friends
  const FRIEND_REQUEST_RETRY_MS = 30 * 24 * 60 * 60 * 1000; // délai après un refus
  app.post('/api/friends/request/:id', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const receiverId = req.params.id;
      if (receiverId === req.user.id) return res.status(400).json({ error: 'Demande impossible' });
      const target = await prisma.user.findUnique({ where: { id: receiverId }, select: { id: true } });
      if (!target) return res.status(404).json({ error: 'Utilisateur introuvable' });
      if (await blockExistsBetween(req.user.id, receiverId)) {
        return res.status(403).json({ error: 'Action impossible : un blocage est actif.' });
      }
      const [mine, inverse] = await Promise.all([
        prisma.friendship.findUnique({ where: { requesterId_receiverId: { requesterId: req.user.id, receiverId } } }),
        prisma.friendship.findUnique({ where: { requesterId_receiverId: { requesterId: receiverId, receiverId: req.user.id } } }),
      ]);
      // Déjà amis, ou demande déjà en attente : aucune nouvelle notification.
      if (mine?.status === 'ACCEPTED' || mine?.status === 'PENDING') return res.status(200).json(mine);
      if (inverse?.status === 'ACCEPTED') return res.status(200).json(inverse);
      // L'autre m'avait déjà demandé : on accepte sa demande.
      if (inverse?.status === 'PENDING') {
        const accepted = await prisma.friendship.update({ where: { id: inverse.id }, data: { status: 'ACCEPTED' as any } });
        emitRequestsCleared(await clearMessageRequestsBetween(req.user.id, receiverId).catch(() => []), [req.user.id, receiverId]);
        const acceptedNotif = await prisma.notification.create({
          data: {
            userId: receiverId,
            type: 'FRIEND_ACCEPTED' as any,
            ...notificationContent('friendAccepted', { actor: req.user.username || '' }),
            data: { actorId: req.user.id, actorName: req.user.username, actorAvatar: req.user.avatar || '' } as any,
          },
        });
        notifyUser(receiverId, acceptedNotif);
        return res.status(200).json(accepted);
      }
      // Refusée récemment : pas de relance (anti-harcèlement).
      if (mine?.status === 'REJECTED' && Date.now() - new Date(mine.updatedAt).getTime() < FRIEND_REQUEST_RETRY_MS) {
        return res.status(429).json({ error: 'Cette demande a été refusée récemment.' });
      }
      const friendship = mine
        ? await prisma.friendship.update({ where: { id: mine.id }, data: { status: 'PENDING' as any } })
        : await prisma.friendship.create({ data: { requesterId: req.user.id, receiverId } });
      const notification = await prisma.notification.create({
        data: {
          userId: receiverId,
          type: 'FRIEND_REQUEST' as any,
          ...notificationContent('friendRequest', { actor: req.user.username || '' }),
          data: {
            actorId: req.user.id,
            actorName: req.user.username,
            actorAvatar: req.user.avatar || '',
          } as any
        }
      });
      notifyUser(receiverId, notification);
      res.status(201).json(friendship);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Erreur lors de l'envoi de la demande d'ami" });
    }
  });

  app.post('/api/friends/accept/:id', requireAuth, async (req: any, res) => {
    try {
      // Autorisation vérifiée AVANT modification (sinon IDOR : on pourrait
      // accepter une demande d'ami dont on n'est pas le destinataire).
      const existing = await prisma.friendship.findUnique({ where: { id: req.params.id } });
      if (!existing) return res.status(404).json({ error: 'Demande introuvable' });
      if (existing.receiverId !== req.user.id) {
        return res.status(403).json({ error: 'Action interdite' });
      }
      const friendship = await prisma.friendship.update({ where: { id: req.params.id }, data: { status: 'ACCEPTED' as any } });
      emitRequestsCleared(await clearMessageRequestsBetween(friendship.requesterId, friendship.receiverId).catch(() => []), [friendship.requesterId, friendship.receiverId]);
      const notification = await prisma.notification.create({
        data: {
          userId: friendship.requesterId,
          type: 'FRIEND_ACCEPTED' as any,
          ...notificationContent('friendAccepted', { actor: req.user.username || '' }),
          data: {
            actorId: req.user.id,
            actorName: req.user.username,
            actorAvatar: req.user.avatar || '',
          } as any
        }
      });
      notifyUser(friendship.requesterId, notification);
      res.json(friendship);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Erreur lors de l'acceptation de la demande" });
    }
  });

  app.post('/api/friends/reject/:id', requireAuth, async (req: any, res) => {
    try {
      const existing = await prisma.friendship.findUnique({ where: { id: req.params.id } });
      if (!existing) return res.status(404).json({ error: 'Demande introuvable' });
      if (existing.receiverId !== req.user.id) {
        return res.status(403).json({ error: 'Action interdite' });
      }
      const friendship = await prisma.friendship.update({ where: { id: req.params.id }, data: { status: 'REJECTED' as any } });
      res.json(friendship);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du rejet de la demande' });
    }
  });

  app.get('/api/friends', requireAuth, async (req: any, res) => {
    const friendships = await prisma.friendship.findMany({
      where: { status: 'ACCEPTED' as any, OR: [{ requesterId: req.user.id }, { receiverId: req.user.id }] },
      include: { requester: true, receiver: true },
      orderBy: { updatedAt: 'desc' },
    });
    res.json(friendships.map((f: any) => serializeUser(f.requesterId === req.user.id ? f.receiver : f.requester)));
  });

  app.delete('/api/friends/:id', requireAuth, async (req: any, res) => {
    const friendship = await prisma.friendship.findUnique({ where: { id: req.params.id } });
    if (!friendship) return res.status(404).json({ error: 'Relation non trouvée' });
    if (friendship.requesterId !== req.user.id && friendship.receiverId !== req.user.id) return res.status(403).json({ error: 'Action interdite' });
    await prisma.friendship.delete({ where: { id: req.params.id } });
    res.status(204).end();
  });

  // Likes and Favorites
  app.post('/api/stories/:id/like', requireAuth, async (req: any, res) => {
    try {
      if (!(await canAccessStory(req.params.id, req.user))) return res.status(404).json({ error: 'Récit non trouvé' });
      const alreadyLiked = await prisma.storyLike.findUnique({ where: { userId_storyId: { userId: req.user.id, storyId: req.params.id } }, select: { id: true } });
      const like = await prisma.storyLike.upsert({ where: { userId_storyId: { userId: req.user.id, storyId: req.params.id } }, update: {}, create: { userId: req.user.id, storyId: req.params.id } });
      const story = await prisma.story.findUnique({ where: { id: req.params.id } });
      // XP : seulement à un NOUVEAU like (pas au re-like), plafonné côté donneur.
      if (!alreadyLiked && story && story.authorId !== req.user.id) {
        awardCappedXp(req.user.id, 'reader', XP.likeGiven, 'likeGiven', 20).catch(() => {});
        awardCappedXp(story.authorId, 'author', XP.likeReceived, 'likeReceived', 50).catch(() => {});
      }
      // Notification UNIQUEMENT au premier like (le re-like d'un même utilisateur
      // ne re-notifie pas : anti-spam / harcèlement par vagues de like-unlike).
      if (!alreadyLiked && story && story.authorId !== req.user.id) {
        const notification = await prisma.notification.create({
          data: {
            userId: story.authorId,
            type: 'LIKE' as any,
            ...notificationContent('like', { actor: req.user.username || '', story: story.title }),
            data: {
              actorId: req.user.id,
              actorName: req.user.username,
              actorAvatar: req.user.avatar || '',
              storyId: req.params.id,
              storyTitle: story.title,
            } as any
          }
        });
        notifyUser(story.authorId, notification);
      }
      // Le total de likes reçus alimente la certification de l'auteur.
      if (story) recomputeCertification(story.authorId).catch(() => {});
      emitStoryStats(req.params.id).catch(() => {});
      res.status(201).json(like);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du like' });
    }
  });

  app.delete('/api/stories/:id/like', requireAuth, async (req: any, res) => {
    await prisma.storyLike.delete({ where: { userId_storyId: { userId: req.user.id, storyId: req.params.id } } }).catch(() => null);
    const story = await prisma.story.findUnique({ where: { id: req.params.id }, select: { authorId: true } });
    if (story) recomputeCertification(story.authorId).catch(() => {});
    emitStoryStats(req.params.id).catch(() => {});
    res.status(204).end();
  });

  // « J'AIME » PAR CHAPITRE : un par lecteur et par chapitre, jamais l'auteur.
  // La ligne ChapterLike est la preuve ; Chapter.likes et Story.chapterLikes
  // n'evoluent que si une ligne a vraiment ete creee ou supprimee.
  const chapterForLike = async (chapterId: string, user: any) => {
    const chapter = await prisma.chapter.findUnique({ where: { id: chapterId }, select: { id: true, storyId: true, isPublished: true, story: { select: { authorId: true } } } });
    if (!chapter || !chapter.isPublished || !(await canAccessStory(chapter.storyId, user))) return null;
    return chapter;
  };
  const chapterLikeState = async (chapterId: string, userId: string) => {
    const [ch, mine] = await Promise.all([
      prisma.chapter.findUnique({ where: { id: chapterId }, select: { likes: true, story: { select: { chapterLikes: true } } } }),
      prisma.chapterLike.findUnique({ where: { userId_chapterId: { userId, chapterId } }, select: { id: true } }),
    ]);
    return { liked: !!mine, likes: Math.max(0, ch?.likes ?? 0), storyChapterLikes: Math.max(0, ch?.story?.chapterLikes ?? 0) };
  };
  app.post('/api/chapters/:id/like', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const chapter = await chapterForLike(req.params.id, req.user);
      if (!chapter) return res.status(404).json({ error: 'Chapitre non trouvé' });
      if (chapter.story.authorId === req.user.id) return res.status(403).json({ error: 'Tu ne peux pas aimer ton propre chapitre.' });
      const created = await prisma.chapterLike.createMany({ data: [{ userId: req.user.id, storyId: chapter.storyId, chapterId: chapter.id }], skipDuplicates: true });
      if ((created?.count || 0) > 0) {
        await prisma.$transaction([
          prisma.chapter.update({ where: { id: chapter.id }, data: { likes: { increment: 1 } } }),
          prisma.story.update({ where: { id: chapter.storyId }, data: { chapterLikes: { increment: 1 } } }),
        ]);
      }
      res.status(201).json(await chapterLikeState(chapter.id, req.user.id));
    } catch (error) {
      console.error('[CHAPTER:like]', error);
      res.status(500).json({ error: 'Erreur lors du like' });
    }
  });
  app.delete('/api/chapters/:id/like', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const removed = await prisma.chapterLike.deleteMany({ where: { userId: req.user.id, chapterId: req.params.id } });
      if (removed.count > 0) {
        const ch = await prisma.chapter.findUnique({ where: { id: req.params.id }, select: { storyId: true } });
        if (ch) {
          await prisma.$transaction([
            prisma.chapter.updateMany({ where: { id: req.params.id, likes: { gt: 0 } }, data: { likes: { decrement: 1 } } }),
            prisma.story.updateMany({ where: { id: ch.storyId, chapterLikes: { gt: 0 } }, data: { chapterLikes: { decrement: 1 } } }),
          ]);
        }
      }
      res.json(await chapterLikeState(req.params.id, req.user.id));
    } catch (error) {
      console.error('[CHAPTER:unlike]', error);
      res.status(500).json({ error: 'Erreur lors du like' });
    }
  });
  // Chapitres d'un recit que le lecteur connecte a aimes (pour la liseuse).
  app.get('/api/stories/:id/chapter-likes', requireAuth, async (req: any, res) => {
    try {
      const rows = await prisma.chapterLike.findMany({ where: { storyId: req.params.id, userId: req.user.id }, select: { chapterId: true } });
      res.json({ liked: rows.map((r) => r.chapterId) });
    } catch (error) {
      console.error('[CHAPTER:likes]', error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  // Qui a aime : membres connectes uniquement, profils prives exclus.
  app.get('/api/stories/:id/likes', requireAuth, async (req: any, res) => {
    const likes = await prisma.storyLike.findMany({ where: { storyId: req.params.id, user: { privateProfile: false } }, include: { user: { select: SAFE_USER_SELECT } }, orderBy: { createdAt: 'desc' }, ...socialListPage(req) });
    res.json(likes.map((l: any) => serializeUser(l.user)));
  });

  // Notation des histoires (1 à 5). La note d'une histoire (Story.rating) est la
  // MOYENNE recalculée des notes réelles — jamais une valeur fournie par le client.
  app.post('/api/stories/:id/rate', requireAuth, async (req: any, res) => {
    try {
      const value = Math.round(Number(req.body.value));
      if (!Number.isFinite(value) || value < 1 || value > 5) {
        return res.status(400).json({ error: 'La note doit être comprise entre 1 et 5.' });
      }
      const story = await prisma.story.findUnique({ where: { id: req.params.id }, select: { id: true, authorId: true, status: true } });
      if (!story || story.status !== 'PUBLIE') return res.status(404).json({ error: 'Récit non trouvé' });
      if (story.authorId === req.user.id) return res.status(403).json({ error: 'Tu ne peux pas noter ta propre œuvre.' });
      await prisma.storyRating.upsert({
        where: { userId_storyId: { userId: req.user.id, storyId: req.params.id } },
        update: { value },
        create: { userId: req.user.id, storyId: req.params.id, value },
      });
      const agg = await prisma.storyRating.aggregate({ where: { storyId: req.params.id }, _avg: { value: true }, _count: true });
      const average = agg._avg.value || 0;
      await prisma.story.update({ where: { id: req.params.id }, data: { rating: average } });
      res.json({ rating: average, count: agg._count, myRating: value });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de la notation.' });
    }
  });

  app.get('/api/stories/:id/rating', async (req: any, res) => {
    const agg = await prisma.storyRating.aggregate({ where: { storyId: req.params.id }, _avg: { value: true }, _count: true });
    let myRating = 0;
    const requester = await getUserFromAuthorizationHeader(req);
    if (requester) {
      const mine = await prisma.storyRating.findUnique({ where: { userId_storyId: { userId: requester.id, storyId: req.params.id } } });
      myRating = mine?.value || 0;
    }
    res.json({ rating: agg._avg.value || 0, count: agg._count, myRating });
  });

  app.post('/api/stories/:id/favorite', requireAuth, async (req: any, res) => {
    try {
      if (!(await canAccessStory(req.params.id, req.user))) return res.status(404).json({ error: 'Récit non trouvé' });
      const alreadyFav = await prisma.favorite.findUnique({ where: { userId_storyId: { userId: req.user.id, storyId: req.params.id } }, select: { id: true } });
      const favorite = await prisma.favorite.upsert({ where: { userId_storyId: { userId: req.user.id, storyId: req.params.id } }, update: {}, create: { userId: req.user.id, storyId: req.params.id } });
      const story = await prisma.story.findUnique({ where: { id: req.params.id } });
      // XP : nouveau favori uniquement (action idempotente, pas de farming).
      if (!alreadyFav && story && story.authorId !== req.user.id) {
        awardCappedXp(req.user.id, 'reader', XP.favoriteGiven, 'favoriteGiven', 20).catch(() => {});
        awardCappedXp(story.authorId, 'author', XP.favoriteReceived, 'favoriteReceived', 50).catch(() => {});
      }
      // Même règle que le like : on ne notifie que le PREMIER ajout en favori.
      if (!alreadyFav && story && story.authorId !== req.user.id) {
        const notification = await prisma.notification.create({
          data: {
            userId: story.authorId,
            type: 'FAVORITE' as any,
            ...notificationContent('favorite', { actor: req.user.username || '', story: story.title }),
            data: {
              actorId: req.user.id,
              actorName: req.user.username,
              actorAvatar: req.user.avatar || '',
              storyId: req.params.id,
              storyTitle: story.title,
            } as any
          }
        });
        notifyUser(story.authorId, notification);
      }
      emitStoryStats(req.params.id).catch(() => {});
      res.status(201).json(favorite);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de l’ajout en favori' });
    }
  });

  app.delete('/api/stories/:id/favorite', requireAuth, async (req: any, res) => {
    await prisma.favorite.delete({ where: { userId_storyId: { userId: req.user.id, storyId: req.params.id } } }).catch(() => null);
    emitStoryStats(req.params.id).catch(() => {});
    res.status(204).end();
  });

  app.get('/api/me/favorites', requireAuth, async (req: any, res) => {
    const favorites = await prisma.favorite.findMany({ where: { userId: req.user.id }, include: { story: { include: { author: true, chapters: { orderBy: { order: 'asc' } }, tomes: { orderBy: { order: 'asc' } }, likes: true, favorites: true } } }, orderBy: { createdAt: 'desc' } });
    // Brouillons (récit ou chapitres) masqués comme partout ailleurs.
    const isAdmin = isAdminUser(req.user);
    res.json(favorites
      .filter((f: any) => isAdmin || f.story.status === 'PUBLIE' || f.story.authorId === req.user.id)
      .map((f: any) => serializeStory(filterDraftChapters(f.story, req.user.id, isAdmin), anonymityViewer(req.user))));
  });

  // Reading
  app.post('/api/stories/:id/read', requireAuth, async (req: any, res) => {
    try {
      let chapterId = req.body.chapterId || null;
      // INTÉGRITÉ : le récit doit exister ; un chapterId fourni doit appartenir
      // à CE récit (sinon on pouvait gonfler les compteurs d'un chapitre
      // arbitraire) ; et l'auteur ne gonfle pas ses propres compteurs.
      const story = await prisma.story.findUnique({ where: { id: req.params.id }, select: { authorId: true, status: true } });
      if (!story) return res.status(404).json({ error: 'Récit non trouvé' });
      const privileged = story.authorId === req.user.id || isAdminUser(req.user);
      if (!privileged && story.status !== 'PUBLIE') return res.status(404).json({ error: 'Récit non trouvé' });
      if (chapterId) {
        const ch = await prisma.chapter.findUnique({ where: { id: chapterId }, select: { storyId: true, isPublished: true } });
        if (!ch || ch.storyId !== req.params.id || (!privileged && !ch.isPublished)) chapterId = null; // id étranger / brouillon : ignoré
      }
      const isSelfRead = story.authorId === req.user.id;
      // Anti-gonflage : les compteurs ne sont incrémentés qu'une fois par
      // fenêtre glissante (6 h) et par utilisateur. L'historique de lecture,
      // lui, est toujours enregistré.
      const since = new Date(Date.now() - 6 * 60 * 60 * 1000);
      const alreadyCounted = await prisma.readingHistory.findFirst({
        where: { userId: req.user.id, storyId: req.params.id, chapterId, createdAt: { gte: since } },
        select: { id: true },
      });
      // XP lecteur : +10 à la PREMIÈRE lecture d'un chapitre (jamais rejouable).
      const everReadChapter = chapterId
        ? await prisma.readingHistory.findFirst({ where: { userId: req.user.id, storyId: req.params.id, chapterId }, select: { id: true } })
        : await prisma.readingHistory.findFirst({ where: { userId: req.user.id, storyId: req.params.id }, select: { id: true } });
      const history = await prisma.readingHistory.create({ data: { userId: req.user.id, storyId: req.params.id, chapterId } });
      // « Lectures » du RECIT : +1 par lecteur et par CHAPITRE ouvert, une seule
      // fois pour toujours (1 lecteur x 10 chapitres = 10 ; 2 lecteurs = 20).
      // La contrainte unique (lecteur, chapitre) de ChapterView rend le
      // comptage idempotent, meme si deux requetes arrivent en meme temps.
      // L'auteur qui relit son œuvre garde son historique (reprise de lecture)
      // mais n'incrémente NI les compteurs publics NI son XP lecteur.
      // Les « vues » (ouverture de la fiche) sont comptees a part : /view.
      let firstChapterView = false;
      if (chapterId && !isSelfRead) {
        const created = await prisma.chapterView.createMany({
          data: [{ userId: req.user.id, storyId: req.params.id, chapterId }],
          skipDuplicates: true,
        });
        firstChapterView = (created?.count || 0) > 0;
      }
      if (firstChapterView) {
        await prisma.story.update({ where: { id: req.params.id }, data: { reads: { increment: 1 } } }).catch(() => null);
      }
      if (!isSelfRead && chapterId && (firstChapterView || !alreadyCounted)) {
        await prisma.chapter.update({
          where: { id: chapterId },
          data: { ...(firstChapterView ? { reads: { increment: 1 } } : {}), ...(!alreadyCounted ? { views: { increment: 1 } } : {}) },
        }).catch(() => null);
      }
      if (!everReadChapter && !isSelfRead) awardXp(req.user.id, 'reader', XP.readChapter).catch(() => {});
      res.status(201).json(history);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de l’enregistrement de la lecture' });
    }
  });

  // VUE de la fiche d'un recit (page de presentation ouverte) : une fois par
  // visiteur et par 6 h, jamais l'auteur. Distincte des lectures de chapitres.
  app.post('/api/stories/:id/view', requireAuth, async (req: any, res) => {
    try {
      const story = await prisma.story.findUnique({ where: { id: req.params.id }, select: { authorId: true, status: true } });
      if (!story || story.status !== 'PUBLIE') return res.status(204).end();
      if (story.authorId === req.user.id) return res.status(204).end();
      const since = new Date(Date.now() - 6 * 60 * 60 * 1000);
      const recent = await prisma.readingEvent.findFirst({
        where: { userId: req.user.id, storyId: req.params.id, type: 'story_view', createdAt: { gte: since } },
        select: { id: true },
      });
      if (!recent) {
        await prisma.readingEvent.create({ data: { userId: req.user.id, storyId: req.params.id, type: 'story_view' } });
        await prisma.story.update({ where: { id: req.params.id }, data: { views: { increment: 1 } } });
      }
      res.status(204).end();
    } catch (error) {
      console.error('[STORY-VIEW]', error);
      res.status(204).end();
    }
  });

  // ----- Tableau de bord AUTEUR -----
  // La vérité sur la lecture : ouvertures ET lectures complètes par chapitre
  // (table ChapterRead = défilé jusqu'au bout), lecteurs distincts, taux de
  // complétion (lecteurs du dernier chapitre / lecteurs du premier). C'est ce
  // que les compteurs bruts (vues/likes) ne disent jamais : OÙ on décroche.
  const MIN_READERS_FOR_RATE = 5;
  app.get('/api/me/author-stats', requireAuth, async (req: any, res) => {
    try {
      const stories = await prisma.story.findMany({
        where: { authorId: req.user.id },
        select: {
          id: true, title: true, status: true, views: true, reads: true,
          chapters: { orderBy: { order: 'asc' }, select: { id: true, title: true, order: true, isPublished: true, views: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      const chapterIds = stories.flatMap((s) => s.chapters.map((c) => c.id));
      // Lecteurs DISTINCTS par récit (au moins un chapitre lu en entier).
      const storyIds = stories.map((s) => s.id);
      // Lecteurs UNIQUES : toute personne (hors auteur) ayant OUVERT au moins un
      // chapitre — pas seulement ceux qui en ont fini un.
      const readerRows = storyIds.length
        ? await prisma.readingHistory.findMany({ where: { storyId: { in: storyIds }, userId: { not: req.user.id }, chapterId: { not: null } }, select: { storyId: true, userId: true }, distinct: ['storyId', 'userId'] })
        : [];
      const readersByStory = new Map<string, number>();
      for (const r of readerRows) readersByStory.set(r.storyId, (readersByStory.get(r.storyId) || 0) + 1);

      // TÉLÉMÉTRIE (Phase 0) : par chapitre, lecteurs qui COMMENCENT vs qui
      // FINISSENT, et temps de lecture moyen. Permet le vrai « point de
      // décrochage » (là où les lecteurs abandonnent).
      const startersByCh = new Map<string, Set<string>>();
      const finishersByCh = new Map<string, Set<string>>();
      const dwellSumByCh = new Map<string, number>();
      const dwellCntByCh = new Map<string, number>();
      const dwellByChUser = new Map<string, number>();
      // Qui OUVRE / qui FINIT chaque chapitre : sources fiables (historique de
      // lecture et lectures completes), auteur exclu.
      const openRows = chapterIds.length
        ? await prisma.readingHistory.findMany({ where: { chapterId: { in: chapterIds }, userId: { not: req.user.id } }, select: { chapterId: true, userId: true }, distinct: ['chapterId', 'userId'] })
        : [];
      const finishRows = chapterIds.length
        ? await prisma.chapterRead.findMany({ where: { chapterId: { in: chapterIds }, userId: { not: req.user.id } }, select: { chapterId: true, userId: true } })
        : [];
      const addSet = (m: Map<string, Set<string>>, ch: string, uid: string) => { if (!m.has(ch)) m.set(ch, new Set()); m.get(ch)!.add(uid); };
      for (const r of openRows) if (r.chapterId) addSet(startersByCh, r.chapterId, r.userId);
      for (const r of finishRows) addSet(finishersByCh, r.chapterId, r.userId);
      if (chapterIds.length) {
        const evs = await prisma.readingEvent.findMany({
          where: { chapterId: { in: chapterIds }, type: 'read_end', userId: { not: req.user.id } },
          select: { chapterId: true, userId: true, type: true, payload: true },
          take: 200_000,
        });
        for (const e of evs) {
          if (!e.chapterId) continue;
          if (e.type === 'read_end') {
            const p: any = e.payload || {};
            const pct = typeof p.percent === 'number' ? p.percent : 0;
            const d = typeof p.dwellMs === 'number' ? p.dwellMs : 0;
            const wpm = typeof p.wpm === 'number' ? p.wpm : 0;
            const botLike = wpm > 1500 || (d < 800 && pct > 40);
            // Une session de lecture émet PLUSIEURS read_end (pause, arrière-plan…) :
            // on CUMULE le temps par lecteur, puis on fait la moyenne par lecteur
            // (avant : moyenne par événement → « 4 s » pour un chapitre de 45 min).
            if (d > 0 && !botLike) {
              const k = e.chapterId + '|' + e.userId;
              dwellByChUser.set(k, (dwellByChUser.get(k) || 0) + d / 1000);
            }
          }
        }
      }

      for (const [k, sec] of dwellByChUser) {
        const ch = k.slice(0, k.indexOf('|'));
        dwellSumByCh.set(ch, (dwellSumByCh.get(ch) || 0) + sec);
        dwellCntByCh.set(ch, (dwellCntByCh.get(ch) || 0) + 1);
      }

      const result = stories.map((s) => {
        const pub = s.chapters.filter((c) => c.isPublished);
        const chapters = pub.map((c) => {
          const dc = dwellCntByCh.get(c.id) || 0;
          return {
            id: c.id,
            title: c.title,
            order: c.order,
            opens: c.views || 0,
            fullReads: finishersByCh.get(c.id)?.size || 0,
            // Enrichissement télémétrie (0 tant que peu de données).
            starters: startersByCh.get(c.id)?.size || 0,
            finishers: finishersByCh.get(c.id)?.size || 0,
            avgReadSec: dc > 0 ? Math.round((dwellSumByCh.get(c.id) || 0) / dc) : 0,
          };
        });
        // Complétion (une seule méthode) : lecteurs ayant FINI le dernier chapitre
        // / lecteurs ayant OUVERT le premier. Sous 5 lecteurs : pas assez de
        // données (null) plutôt qu'un pourcentage trompeur.
        const firstStarters = chapters[0]?.starters || 0;
        const lastFinishers = chapters.length ? chapters[chapters.length - 1].finishers : 0;
        const completion = firstStarters >= MIN_READERS_FOR_RATE
          ? Math.min(100, Math.round((lastFinishers / firstStarters) * 100))
          : null;
        return {
          id: s.id,
          title: s.title,
          status: storyStatusFromPrisma(s.status),
          views: s.views || 0,
          readers: readersByStory.get(s.id) || 0,
          completion,
          chapters,
        };
      });
      res.json({ stories: result });
    } catch (error) {
      console.error('[AUTHOR-STATS]', error);
      res.status(500).json({ error: "Erreur lors du calcul des statistiques d'auteur" });
    }
  });

  // ── RECAP MENSUEL (« Ton mois sur PLUME ») ──────────────────────────────────
  // Chiffres d'un mois calendaire (UTC) pour le membre connecte : lecture,
  // ecriture, communaute. Lectures de SES propres oeuvres exclues.
  app.get('/api/me/recap', requireAuth, async (req: any, res) => {
    try {
      const raw = String(req.query.month || '');
      const now = new Date();
      const m = /^(\d{4})-(\d{2})$/.exec(raw);
      const year = m ? Number(m[1]) : now.getUTCFullYear();
      const month = m ? Number(m[2]) - 1 : now.getUTCMonth();
      if (month < 0 || month > 11) return res.status(400).json({ error: 'Mois invalide.' });
      const start = new Date(Date.UTC(year, month, 1));
      const end = new Date(Date.UTC(year, month + 1, 1));
      const inMonth = { gte: start, lt: end };
      const uid = req.user.id;

      const reads = await prisma.chapterRead.findMany({
        where: { userId: uid, createdAt: inMonth, story: { authorId: { not: uid } } },
        select: { storyId: true, chapterId: true },
      });
      const storyIds = Array.from(new Set(reads.map((r) => r.storyId)));
      const stories = storyIds.length ? await prisma.story.findMany({
        where: { id: { in: storyIds } },
        select: { id: true, title: true, genre: true, cover: true, chapters: { where: { isPublished: true }, orderBy: { order: 'desc' }, take: 1, select: { id: true } } },
      }) : [];
      const readChapterIds = new Set(reads.map((r) => r.chapterId));
      const perStory = new Map<string, number>();
      for (const r of reads) perStory.set(r.storyId, (perStory.get(r.storyId) || 0) + 1);
      const perGenre = new Map<string, number>();
      for (const st of stories) if (st.genre) perGenre.set(st.genre, (perGenre.get(st.genre) || 0) + (perStory.get(st.id) || 0));
      const topStoryRow = [...perStory.entries()].sort((a, b) => b[1] - a[1])[0];
      const topStory = topStoryRow ? stories.find((st) => st.id === topStoryRow[0]) : null;
      const topGenre = [...perGenre.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
      const storiesFinished = stories.filter((st) => st.chapters[0] && readChapterIds.has(st.chapters[0].id)).length;

      const [commentsPosted, likesGiven, writing, chaptersPublished, readsReceived, newFollowers, likesReceived] = await Promise.all([
        prisma.comment.count({ where: { userId: uid, createdAt: inMonth } }),
        prisma.storyLike.count({ where: { userId: uid, createdAt: inMonth } }),
        prisma.writingActivity.aggregate({ where: { userId: uid, at: inMonth }, _sum: { words: true } }),
        prisma.chapter.count({ where: { story: { authorId: uid }, isPublished: true, publishedAt: inMonth } }),
        prisma.chapterRead.count({ where: { story: { authorId: uid }, userId: { not: uid }, createdAt: inMonth } }),
        prisma.follow.count({ where: { followingId: uid, createdAt: inMonth } }),
        prisma.storyLike.count({ where: { story: { authorId: uid }, userId: { not: uid }, createdAt: inMonth } }),
      ]);

      res.json({
        month: `${year}-${String(month + 1).padStart(2, '0')}`,
        reading: {
          chaptersRead: reads.length,
          storiesFinished,
          storiesStarted: storyIds.length,
          topGenre,
          topStory: topStory ? { id: topStory.id, title: topStory.title, cover: topStory.cover || null } : null,
        },
        writing: {
          wordsWritten: writing._sum.words || 0,
          chaptersPublished,
          readsReceived,
          likesReceived,
          newFollowers,
        },
        community: { commentsPosted, likesGiven },
      });
    } catch (error) {
      console.error('[RECAP]', error);
      res.status(500).json({ error: 'Erreur lors du calcul du recap.' });
    }
  });

  // ── DEFIS & BOUTIQUE ───────────────────────────────────────────────────────
  // Les Plumes se gagnent UNIQUEMENT en reussissant des defis (progression
  // calculee par le serveur). La boutique ne vend que du cosmetique.
  const canWriteRole = (role: string) => roleFromPrisma(role) !== 'Lecteur';
  const monthClaims = async (userId: string, now: number) => {
    const d = new Date(now);
    const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    const claimed = await prisma.challengeClaim.count({ where: { userId, createdAt: { gte: start, lt: end }, challengeId: { notIn: ['streak_bonus', ...LOGIN_CHALLENGE_IDS] } } });
    const total = monthlyChallengeTotal(d.getUTCFullYear(), d.getUTCMonth());
    return { claimed, total, unlocked: monthlyUnlocked(claimed, total) };
  };
  const readEquipped = (raw: unknown): Equipped => {
    const out: Equipped = {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const slot of EQUIP_SLOTS) {
        const v = (raw as Record<string, unknown>)[slot];
        if (typeof v === 'string' && SHOP_ITEM_BY_ID.has(v)) out[slot] = v;
      }
    }
    return out;
  };

  // La Collection d'or est toujours achetable pour l'administrateur.
  const monthClaimsFor = async (user: any, now: number) => {
    const m = await monthClaims(user.id, now);
    return isAdminUser(user) ? { ...m, unlocked: true } : m;
  };

  app.get('/api/challenges', requireAuth, async (req: any, res) => {
    try {
      const now = Date.now();
      const me = await prisma.user.findUnique({ where: { id: req.user.id }, select: { role: true, plumes: true } });
      if (!me) return res.status(404).json({ error: 'Utilisateur introuvable.' });
      const { daily, weekly } = activeChallenges(now, canWriteRole(me.role));
      const periodOf = (c: ChallengeDef) => (c.period === 'day' ? dayKey(now) : weekKey(now));
      const claims = await prisma.challengeClaim.findMany({
        where: { userId: req.user.id, periodKey: { in: [dayKey(now), weekKey(now)] } },
        select: { challengeId: true, periodKey: true },
      });
      const claimedSet = new Set(claims.map((c) => `${c.challengeId}|${c.periodKey}`));
      const describe = async (c: ChallengeDef) => ({
        id: c.id, period: c.period, target: c.target, reward: c.reward,
        progress: Math.min(c.target, await challengeProgress(req.user.id, c, now)),
        claimed: claimedSet.has(`${c.id}|${periodOf(c)}`),
      });
      // Serie : semaines consecutives (jusqu'a la precedente) avec le defi hebdo reussi.
      const weekClaims = await prisma.challengeClaim.findMany({
        where: { userId: req.user.id, challengeId: { startsWith: 'w_' } }, select: { periodKey: true }, orderBy: { createdAt: 'desc' }, take: 60,
      });
      const weeksDone = new Set(weekClaims.map((w) => w.periodKey));
      let w = weekNumber(now);
      if (!weeksDone.has(`w${w}`)) w -= 1; // semaine en cours pas encore faite : on part de la precedente
      let streak = 0;
      while (weeksDone.has(`w${w}`) && streak < 60) { streak += 1; w -= 1; }
      res.json({
        plumes: me.plumes,
        daily: await Promise.all(daily.map(describe)),
        // `weekly` (un seul) reste pour les anciennes versions de l'appli.
        weekly: await describe(weekly[0]),
        weeklies: await Promise.all(weekly.map(describe)),
        dayEndsAt: new Date(new Date(dayKey(now) + 'T00:00:00Z').getTime() + 24 * 3600 * 1000).toISOString(),
        weekEndsAt: new Date(weekEndsAt(now)).toISOString(),
        month: await monthClaimsFor(req.user, now),
        streak, streakWeeks: STREAK_WEEKS, streakBonus: STREAK_BONUS,
      });
    } catch (error) {
      console.error('[CHALLENGES]', error);
      res.status(500).json({ error: 'Erreur lors du chargement des defis.' });
    }
  });

  // Encaisser un defi REUSSI (verifie par le serveur, une seule fois par periode).
  app.post('/api/challenges/claim', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const now = Date.now();
      const me = await prisma.user.findUnique({ where: { id: req.user.id }, select: { role: true } });
      if (!me) return res.status(404).json({ error: 'Utilisateur introuvable.' });
      const { daily, weekly } = activeChallenges(now, canWriteRole(me.role));
      const def = [...daily, ...weekly].find((c) => c.id === String(req.body?.id || ''));
      if (!def) return res.status(400).json({ error: 'Defi inconnu ou expire.' });
      const progress = await challengeProgress(req.user.id, def, now);
      if (progress < def.target) return res.status(400).json({ error: 'Defi pas encore reussi.' });
      const periodKey = def.period === 'day' ? dayKey(now) : weekKey(now);
      let bonus = 0;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.challengeClaim.create({ data: { userId: req.user.id, challengeId: def.id, periodKey, reward: def.reward } });
          // Bonus de serie : 4 semaines d'affilee de defis hebdomadaires.
          if (def.period === 'week') {
            const w = weekNumber(now);
            const prev = await tx.challengeClaim.count({ where: { userId: req.user.id, challengeId: { startsWith: 'w_' }, periodKey: { in: Array.from({ length: STREAK_WEEKS - 1 }, (_, i) => `w${w - 1 - i}`) } } });
            if (prev >= STREAK_WEEKS - 1) {
              const already = await tx.challengeClaim.findUnique({ where: { userId_challengeId_periodKey: { userId: req.user.id, challengeId: 'streak_bonus', periodKey } } });
              if (!already) {
                await tx.challengeClaim.create({ data: { userId: req.user.id, challengeId: 'streak_bonus', periodKey, reward: STREAK_BONUS } });
                bonus = STREAK_BONUS;
              }
            }
          }
          await tx.user.update({ where: { id: req.user.id }, data: { plumes: { increment: def.reward + bonus } } });
        });
      } catch (e: any) {
        if (e?.code === 'P2002') return res.status(409).json({ error: 'Defi deja encaisse.' });
        throw e;
      }
      const after = await prisma.user.findUnique({ where: { id: req.user.id }, select: { plumes: true } });
      res.json({ ok: true, reward: def.reward, bonus, plumes: after?.plumes ?? 0 });
    } catch (error) {
      console.error('[CHALLENGES:claim]', error);
      res.status(500).json({ error: "Le defi n'a pas pu etre encaisse." });
    }
  });

  app.get('/api/shop', requireAuth, async (req: any, res) => {
    try {
      const now = Date.now();
      const [me, owned, month] = await Promise.all([
        prisma.user.findUnique({ where: { id: req.user.id }, select: { plumes: true, equipped: true, shopDiscoveredAt: true } }),
        prisma.userItem.findMany({ where: { userId: req.user.id }, select: { itemId: true } }),
        monthClaimsFor(req.user, now),
      ]);
      if (!me) return res.status(404).json({ error: 'Utilisateur introuvable.' });
      // Pack du Marchand complete pour les decouvreurs : un objet ajoute au pack
      // apres coup (ex. la carte de message) leur est offert aussi, sans doublon.
      const ownedIds = new Set(owned.map((o) => o.itemId));
      if (me.shopDiscoveredAt || ownedIds.has('frame_merchant')) {
        const missing = MERCHANT_PACK.filter((id) => !ownedIds.has(id));
        if (missing.length) {
          await prisma.userItem.createMany({ data: missing.map((itemId) => ({ userId: req.user.id, itemId })), skipDuplicates: true });
          missing.forEach((id) => { ownedIds.add(id); owned.push({ itemId: id }); });
        }
      }
      // Pack Premiere aube : meme logique, a partir du cadre recu.
      if (ownedIds.has('frame_dawn')) {
        const missing = DAWN_PACK.filter((id) => !ownedIds.has(id));
        if (missing.length) {
          await prisma.userItem.createMany({ data: missing.map((itemId) => ({ userId: req.user.id, itemId })), skipDuplicates: true });
          missing.forEach((id) => { ownedIds.add(id); owned.push({ itemId: id }); });
        }
      }
      res.json({
        plumes: me.plumes,
        owned: owned.map((o) => o.itemId),
        equipped: readEquipped(me.equipped),
        onSale: SHOP_ITEMS.filter((i) => isOnSale(i, now)).map((i) => i.id),
        featuredRotation: featuredRotation(now),
        weekEndsAt: new Date(weekEndsAt(now)).toISOString(),
        month,
      });
    } catch (error) {
      console.error('[SHOP]', error);
      res.status(500).json({ error: 'Erreur lors du chargement de la boutique.' });
    }
  });

  // Bonus de decouverte de la boutique secrete : verse UNE seule fois par
  // compte (mise a jour conditionnelle atomique, sans course possible).
  const SHOP_DISCOVERY_BONUS = 10000;
  // ===== Le secret de la boutique (propre a chaque compte) =====
  // Onglet « Secret » des 4 defis de la semaine reussis (au total) ;
  // fragment II une fois le premier acte (7 touches sur la version) accompli.
  const SECRET_WEEKLY_NEEDED = 4;
  const secretState = async (userId: string) => {
    const [weeklyDone, me, pack] = await Promise.all([
      prisma.challengeClaim.count({ where: { userId, challengeId: { startsWith: 'w_' } } }),
      prisma.user.findUnique({ where: { id: userId }, select: { secretTapsAt: true, shopDiscoveredAt: true, role: true } }),
      // Le pack du Marchand n'est donne qu'a la decouverte : il en est la preuve
      // durable (la boutique ne disparait plus, meme apres une remise a zero).
      prisma.userItem.findUnique({ where: { userId_itemId: { userId, itemId: 'frame_merchant' } } }),
    ]);
    // L'administrateur garde toujours l'acces a la boutique.
    const found = !!me?.shopDiscoveredAt || !!pack || isAdminUser(me);
    return { unlocked: weeklyDone >= SECRET_WEEKLY_NEEDED, tapsDone: !!me?.secretTapsAt || found, found, admin: isAdminUser(me) };
  };
  app.get('/api/secret', requireAuth, async (req: any, res) => {
    try { res.json(await secretState(req.user.id)); } catch (error) {
      console.error('[SECRET]', error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });
  app.post('/api/secret/taps', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const r = await prisma.user.updateMany({ where: { id: req.user.id, secretTapsAt: null }, data: { secretTapsAt: new Date() } });
      res.json({ first: r.count === 1, ...(await secretState(req.user.id)) });
    } catch (error) {
      console.error('[SECRET:taps]', error);
      res.status(500).json({ error: 'Erreur.' });
    }
  });

  app.post('/api/shop/discover', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      // Le serveur verifie lui-meme le secret : 4 defis de la semaine reussis
      // ET le premier acte accompli (ou boutique deja trouvee). Sinon rien.
      const st = await secretState(req.user.id);
      const me0 = await prisma.user.findUnique({ where: { id: req.user.id }, select: { secretTapsAt: true } });
      if (!st.found && !(st.unlocked && me0?.secretTapsAt)) return res.status(403).json({ error: 'Le marchand ne te connait pas encore.' });
      const now = new Date();
      const found = await prisma.user.updateMany({ where: { id: req.user.id, shopDiscoveredAt: null }, data: { shopDiscoveredAt: now } });
      // Le bonus n'est verse qu'une fois par compte, meme apres une remise a zero de l'acces.
      const bonus = await prisma.user.updateMany({
        where: { id: req.user.id, shopBonusAt: null },
        data: { shopBonusAt: now, plumes: { increment: SHOP_DISCOVERY_BONUS } },
      });
      // Pack du Marchand : offert a chaque decouvreur (sans doublon possible).
      if (found.count === 1) {
        await prisma.userItem.createMany({ data: MERCHANT_PACK.map((itemId) => ({ userId: req.user.id, itemId })), skipDuplicates: true });
      }
      const me = await prisma.user.findUnique({ where: { id: req.user.id }, select: { plumes: true } });
      res.json({ first: found.count === 1, pack: found.count === 1, granted: bonus.count === 1, bonus: bonus.count === 1 ? SHOP_DISCOVERY_BONUS : 0, plumes: me?.plumes ?? 0 });
    } catch (error) {
      console.error('[SHOP:discover]', error);
      res.status(500).json({ error: 'Erreur lors de la decouverte de la boutique.' });
    }
  });

  // ADMIN : comptes ayant decouvert la boutique secrete (plus recents d'abord).
  app.get('/api/admin/shop-discoverers', requireAuth, async (req: any, res) => {
    if (!isAdminUser(req.user)) return res.status(403).json({ error: 'Action interdite.' });
    try {
      const users = await prisma.user.findMany({
        where: { OR: [{ shopDiscoveredAt: { not: null } }, { shopItems: { some: { itemId: 'frame_merchant' } } }] },
        orderBy: { shopDiscoveredAt: { sort: 'desc', nulls: 'last' } },
        take: 500,
        select: { id: true, username: true, avatar: true, shopDiscoveredAt: true, shopBonusAt: true, plumes: true, _count: { select: { shopItems: true } } },
      });
      res.json({ discoverers: users.map((u) => ({ id: u.id, username: u.username, avatar: u.avatar, discoveredAt: u.shopDiscoveredAt || u.shopBonusAt, plumes: u.plumes, items: u._count.shopItems })) });
    } catch (error) {
      console.error('[ADMIN:shop-discoverers]', error);
      res.status(500).json({ error: 'Erreur lors du chargement.' });
    }
  });

  app.post('/api/shop/buy', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const now = Date.now();
      const item = SHOP_ITEM_BY_ID.get(String(req.body?.itemId || ''));
      if (!item) return res.status(404).json({ error: 'Article introuvable.' });
      if (!isOnSale(item, now)) return res.status(400).json({ error: "Cet article n'est pas en vente cette semaine." });
      if (item.exclusive && !(await monthClaimsFor(req.user, now)).unlocked) {
        return res.status(403).json({ error: 'Reussis plus de la moitie des defis du mois pour acheter cet article.' });
      }
      const grant = item.contents ? [item.id, ...item.contents] : [item.id];
      try {
        await prisma.$transaction(async (tx) => {
          const has = await tx.userItem.findUnique({ where: { userId_itemId: { userId: req.user.id, itemId: item.id } } });
          if (has) throw Object.assign(new Error('owned'), { status: 409 });
          // Pack deja en partie possede : on ne paie que les elements manquants.
          let price = item.price;
          if (item.contents) {
            const mine = await tx.userItem.findMany({ where: { userId: req.user.id, itemId: { in: item.contents } }, select: { itemId: true } });
            price = packPriceFor(item, mine.map((m) => m.itemId));
            if (price <= 0) throw Object.assign(new Error('owned'), { status: 409 });
          }
          // Debit CONDITIONNEL : jamais de solde negatif, meme en double clic.
          const debit = await tx.user.updateMany({ where: { id: req.user.id, plumes: { gte: price } }, data: { plumes: { decrement: price } } });
          if (debit.count !== 1) throw Object.assign(new Error('funds'), { status: 402 });
          await tx.userItem.createMany({ data: grant.map((itemId) => ({ userId: req.user.id, itemId })), skipDuplicates: true });
        });
      } catch (e: any) {
        if (e?.status === 409 || e?.code === 'P2002') return res.status(409).json({ error: 'Tu possedes deja cet article.' });
        if (e?.status === 402) return res.status(402).json({ error: 'Pas assez de Plumes.' });
        throw e;
      }
      const after = await prisma.user.findUnique({ where: { id: req.user.id }, select: { plumes: true } });
      res.json({ ok: true, plumes: after?.plumes ?? 0, granted: grant });
    } catch (error) {
      console.error('[SHOP:buy]', error);
      res.status(500).json({ error: "L'achat n'a pas pu aboutir." });
    }
  });

  // Equiper / retirer un article possede (une case par categorie).
  app.post('/api/shop/equip', requireAuth, async (req: any, res) => {
    try {
      const slot = String(req.body?.slot || '') as EquipSlot;
      if (!EQUIP_SLOTS.includes(slot)) return res.status(400).json({ error: 'Categorie invalide.' });
      const itemId = req.body?.itemId === null ? null : String(req.body?.itemId || '');
      if (itemId) {
        const item = SHOP_ITEM_BY_ID.get(itemId);
        if (!item || item.category !== slot) return res.status(400).json({ error: 'Article invalide.' });
        const has = await prisma.userItem.findUnique({ where: { userId_itemId: { userId: req.user.id, itemId } } });
        if (!has) return res.status(403).json({ error: "Tu ne possedes pas cet article." });
      }
      const me = await prisma.user.findUnique({ where: { id: req.user.id }, select: { equipped: true } });
      const equipped = { ...readEquipped(me?.equipped), [slot]: itemId };
      // Banniere de la boutique : c'est aussi la banniere affichee sur les commentaires.
      const bannerUpdate = slot === 'banner' ? { commentBanner: itemId } : {};
      await prisma.user.update({ where: { id: req.user.id }, data: { equipped: equipped as any, ...bannerUpdate } });
      res.json({ ok: true, equipped: readEquipped(equipped) });
    } catch (error) {
      console.error('[SHOP:equip]', error);
      res.status(500).json({ error: "L'article n'a pas pu etre equipe." });
    }
  });

  // ── TROPHEES LEGENDAIRES & SECRETS ──────────────────────────────────────────
  // Toute la logique d'obtention vit dans src/server/legendary.ts (jamais dans le
  // bundle client). Ces endpoints n'exposent JAMAIS une condition ni un seuil ;
  // un secret verrouille est totalement absent des reponses.
  function readUnlockMap(raw: any): UnlockMap {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const out: UnlockMap = {};
      for (const [k, v] of Object.entries(raw)) if (typeof v === 'string') out[k] = v;
      return out;
    }
    return {};
  }

  // RARETE des legendes (part des membres qui les detiennent), recalculee au
  // plus toutes les 10 minutes. Les anciens deblocages (regles v1) ne comptent pas.
  const HOLDERS_TTL_MS = 10 * 60 * 1000;
  let holdersCache: { at: number; total: number; holders: Record<string, number> } | null = null;
  async function legendaryRarity() {
    if (holdersCache && Date.now() - holdersCache.at < HOLDERS_TTL_MS) return holdersCache;
    const rows = await prisma.user.findMany({ select: { legendaryUnlocks: true } });
    const maps = rows.map((r) => migrateUnlocks(readUnlockMap(r.legendaryUnlocks)).unlocks);
    holdersCache = { at: Date.now(), total: rows.length, holders: countHolders(maps) };
    return holdersCache;
  }
  async function withRarity<T extends { id: string }>(list: T[]) {
    try {
      const r = await legendaryRarity();
      return list.map((l) => {
        const holders = r.holders[l.id] || 0;
        return { ...l, holders, holdersPercent: r.total ? Math.round((holders / r.total) * 1000) / 10 : 0 };
      });
    } catch {
      return list;
    }
  }

  // Evalue les trophees du membre courant, persiste les nouveaux deblocages, et
  // renvoie SA liste (secrets caches tant que non obtenus). `newlyUnlocked` sert
  // a la celebration cote client.
  app.get('/api/me/legendary', requireAuth, async (req: any, res) => {
    try {
      const me = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { role: true, legendaryUnlocks: true },
      });
      if (!me) return res.status(404).json({ error: 'Utilisateur introuvable.' });
      const migrated = migrateUnlocks(readUnlockMap(me.legendaryUnlocks));
      const isAdmin = isAdminUser(me);
      const nowIso = new Date().toISOString();
      const { unlocks, newlyUnlocked } = await evaluateAndMerge(req.user.id, migrated.unlocks, nowIso, isAdmin);
      if (newlyUnlocked.length || migrated.changed) {
        await prisma.user.update({ where: { id: req.user.id }, data: { legendaryUnlocks: unlocks as any } });
        if (newlyUnlocked.length) holdersCache = null;
      }
      res.json({
        legendaries: await withRarity(ownerProjection(unlocks)),
        newlyUnlocked, // ids seulement — le client affiche nom/icone depuis la liste
      });
    } catch (error) {
      console.error('[LEGENDARY:me]', error);
      res.status(500).json({ error: 'Erreur lors du calcul des legendes.' });
    }
  });

  // Trophees legendaires DEBLOQUES d'un utilisateur (profil public). Ne renvoie
  // que l'acquis, sans aucune condition ; les secrets non obtenus restent
  // invisibles. N'evalue rien (affichage seul de ce qui est deja gagne).
  app.get('/api/users/:id/legendary', requireAuth, async (req: any, res) => {
    try {
      const u = await prisma.user.findUnique({
        where: { id: req.params.id },
        select: { legendaryUnlocks: true, legendFlairEnabled: true, privateProfile: true, showPalmares: true, equipped: true },
      });
      if (!u) return res.status(404).json({ error: 'Utilisateur introuvable.' });
      const all = publicProjection(migrateUnlocks(readUnlockMap(u.legendaryUnlocks)).unlocks);
      const self = req.user.id === req.params.id || isAdminUser(req.user);
      // Confidentialite : profil prive, palmares masque ou blocage -> liste vide
      // (l'effet dore reste, il est visible partout ou apparait le pseudo).
      const hidden = !self && (u.privateProfile === true || u.showPalmares === false || await isBlockedPair(req.user.id, req.params.id));
      const legendaries = hidden ? [] : await withRarity(all);
      const flair = all.length > 0 && u.legendFlairEnabled !== false;
      // flair : cadre dore + nom en or (au moins une legende ET effet active).
      // Cosmetiques equipes (boutique), visibles par tous.
      const eq = readEquipped(u.equipped);
      res.json({ legendaries, flair, cosmetics: { frame: eq.frame || null, nameColor: eq.nameColor || null, messageCard: eq.messageCard || null } });
    } catch (error) {
      console.error('[LEGENDARY:public]', error);
      res.status(500).json({ error: 'Erreur lors de la lecture des legendes.' });
    }
  });

  // ADMIN uniquement : definitions completes AVEC les conditions exactes. Seul
  // endroit ou les criteres secrets sont revele, et seulement a un administrateur.
  // DIAGNOSTIC de PRODUCTION (ADMIN uniquement) : verifie d'un coup d'œil si les
  // services critiques sont bien configures avant publication. Ne renvoie JAMAIS
  // la valeur d'un secret — uniquement sa PRESENCE/validite. `readyToPublish`
  // est vrai si tous les points CRITIQUES sont au vert.
  app.get('/api/admin/diagnostic', requireAuth, async (req: any, res) => {
    try {
      if (!isAdminUser(req.user)) {
        return res.status(403).json({ error: 'Action reservee aux administrateurs.' });
      }
      const env = process.env;
      const has = (v?: string) => typeof v === 'string' && v.trim().length > 0;

      // Base de donnees : ping reel.
      let dbOk = false;
      try { await prisma.$queryRaw`SELECT 1`; dbOk = true; } catch { dbOk = false; }

      const jwtSet = has(env.JWT_SECRET);
      const jwtStrong = jwtSet && (env.JWT_SECRET as string).length >= 16
        && env.JWT_SECRET !== 'plume_secret_dev_change_later';
      const smtpFromDefault = !has(env.SMTP_FROM);

      const checks = [
        { key: 'nodeEnv', severity: 'critical', ok: env.NODE_ENV === 'production',
          detail: `NODE_ENV=${env.NODE_ENV || '(non defini)'}` },
        { key: 'database', severity: 'critical', ok: dbOk,
          detail: dbOk ? 'connexion OK' : 'echec de connexion' },
        { key: 'jwtSecret', severity: 'critical', ok: jwtStrong,
          detail: !jwtSet ? 'JWT_SECRET absent' : (!jwtStrong ? 'faible ou valeur par defaut' : 'defini et robuste') },
        { key: 'email', severity: 'critical', ok: has(env.BREVO_API_KEY),
          detail: has(env.BREVO_API_KEY) ? 'BREVO_API_KEY defini (OTP fonctionnels)' : 'BREVO_API_KEY absent -> AUCUN e-mail OTP envoye' },
        { key: 'googleOAuth', severity: 'important', ok: has(env.GOOGLE_CLIENT_ID) || has(env.GOOGLE_CLIENT_IDS),
          detail: (has(env.GOOGLE_CLIENT_ID) || has(env.GOOGLE_CLIENT_IDS)) ? 'configure' : 'connexion Google desactivee' },
        { key: 'cloudinary', severity: 'important',
          ok: (has(env.CLOUDINARY_CLOUD_NAME) || has(env.VITE_CLOUDINARY_CLOUD_NAME)) && (has(env.CLOUDINARY_UPLOAD_PRESET) || has(env.VITE_CLOUDINARY_UPLOAD_PRESET)),
          detail: 'upload d\'images (avatars/couvertures)' },
        { key: 'adminAccount', severity: 'important', ok: has(env.ADMIN_PASSWORD),
          detail: has(env.ADMIN_PASSWORD) ? 'compte admin provisionne' : 'ADMIN_PASSWORD absent' },
        { key: 'smtpFrom', severity: 'optional', ok: !smtpFromDefault,
          detail: smtpFromDefault ? 'expediteur = gmail par defaut (SPF/DKIM douteux)' : 'domaine expediteur personnalise' },
        { key: 'redis', severity: 'optional', ok: has(env.REDIS_URL),
          detail: has(env.REDIS_URL) ? 'multi-instances coherent' : 'compteurs en memoire (mono-instance)' },
        { key: 'push', severity: 'optional', ok: has(env.FIREBASE_SERVICE_ACCOUNT) || has(env.VAPID_PUBLIC_KEY),
          detail: 'notifications push (FCM/Web Push)' },
        { key: 'webrtcTurn', severity: 'optional', ok: has(env.TURN_URLS),
          detail: has(env.TURN_URLS) ? 'serveur TURN configure' : 'appels possiblement KO en reseau restreint' },
        { key: 'ia', severity: 'optional', ok: !!(env.DEEPSEEK_API_KEY || env.GEMINI_API_KEY),
          detail: (env.DEEPSEEK_API_KEY ? 'fournisseur IA : DeepSeek' : (env.GEMINI_API_KEY ? 'fournisseur IA : Gemini (repli)' : 'aucun fournisseur IA'))
            + ` ; assistant ${AI_ASSIST_ENABLED ? 'actif' : 'desactive'}, traduction ${TRANSLATION_ENABLED ? (deepl.configured ? 'active (DeepL)' : 'active') : 'desactivee'}, analyse reco ${AI_RECO_ENABLED ? 'active' : 'desactivee'}` },
      ];

      const readyToPublish = checks.filter((c) => c.severity === 'critical').every((c) => c.ok);
      res.json({
        nodeEnv: env.NODE_ENV || null,
        readyToPublish,
        checks,
        legend: { critical: 'obligatoire pour publier', important: 'fortement recommande', optional: 'facultatif' },
      });
    } catch (error) {
      console.error('[DIAGNOSTIC]', error);
      res.status(500).json({ error: 'Erreur lors du diagnostic.' });
    }
  });

  app.get('/api/admin/legendary', requireAuth, async (req: any, res) => {
    try {
      if (!isAdminUser(req.user)) {
        return res.status(403).json({ error: 'Action reservee aux administrateurs.' });
      }
      let unlocks: UnlockMap | undefined;
      if (typeof req.query.userId === 'string' && req.query.userId) {
        const u = await prisma.user.findUnique({
          where: { id: req.query.userId },
          select: { legendaryUnlocks: true },
        });
        unlocks = readUnlockMap(u?.legendaryUnlocks);
      }
      res.json({ definitions: adminProjection(unlocks) });
    } catch (error) {
      console.error('[LEGENDARY:admin]', error);
      res.status(500).json({ error: 'Erreur lors de la lecture des definitions.' });
    }
  });

  app.get('/api/me/history', requireAuth, async (req: any, res) => {
    // ?latest=1 : seule la position de reprise (identifiants), sans le texte des
    // récits. Le démarrage de l'app n'a besoin que de ça (la réponse complète
    // pesait plusieurs Mo : ~20 s sur réseau mobile lent).
    if (req.query.latest === '1') {
      const isAdminLatest = isAdminUser(req.user);
      const rows = await prisma.readingHistory.findMany({
        where: { userId: req.user.id },
        select: { storyId: true, chapterId: true, createdAt: true, story: { select: { status: true, authorId: true } }, chapter: { select: { isPublished: true } } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      });
      const visible = rows.find((h: any) => h.story && (isAdminLatest || h.story.authorId === req.user.id
        || (h.story.status === 'PUBLIE' && (!h.chapter || h.chapter.isPublished))));
      return res.json(visible ? [{ storyId: visible.storyId, chapterId: visible.chapterId, createdAt: visible.createdAt }] : []);
    }
    // Borné aux 300 dernières entrées : l'historique trace CHAQUE ouverture de
    // chapitre, il grossit vite (le client n'en affiche qu'une fraction).
    const history = await prisma.readingHistory.findMany({ where: { userId: req.user.id }, include: { story: { include: { author: true, chapters: { orderBy: { order: 'asc' } }, tomes: { orderBy: { order: 'asc' } }, likes: true, favorites: true } }, chapter: true }, orderBy: { createdAt: 'desc' }, take: 300 });
    // Brouillons (récit ou chapitre) d'autrui masqués : pas de fuite de texte.
    const isAdmin = isAdminUser(req.user);
    const canSee = (h: any) => isAdmin || h.story?.authorId === req.user.id;
    res.json(history
      .filter((h: any) => h.story && (h.story.status === 'PUBLIE' || canSee(h)))
      .map((h: any) => ({
        ...h,
        story: serializeStory(filterDraftChapters(h.story, req.user.id, isAdmin), anonymityViewer(req.user)),
        chapter: h.chapter && (h.chapter.isPublished || canSee(h)) ? serializeChapter(h.chapter) : null,
      })));
  });

  // Effacer tout l'historique de lecture de l'utilisateur courant.
  app.delete('/api/me/history', requireAuth, async (req: any, res) => {
    try {
      await prisma.readingHistory.deleteMany({ where: { userId: req.user.id } });
      res.status(204).end();
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Erreur lors de l'effacement de l'historique" });
    }
  });

  // Portabilité des données (RGPD art. 20, CCPA, LGPD…) : export JSON des
  // données de l'utilisateur courant. Aucun secret : ni hash de mot de passe,
  // ni version de jeton, ni identifiant Google, ni jetons d'appareils.
  app.get('/api/me/export', requireAuth, contentLimiter, async (req: any, res) => {
    try {
      const uid = req.user.id as string;
      const EXPORT_CAP = 5000;
      const p: any = prisma;
      const safe = (fn: () => Promise<unknown>) => fn().catch(() => []);
      const [user, stories, comments, replies, messages, groupMessages, follows, followers, friendships,
        favorites, likes, ratings, progress, readingList, history, quotes, notes, blocked, notifications, collections, writingActivity] = await Promise.all([
        prisma.user.findUnique({ where: { id: uid } }),
        safe(() => p.story.findMany({ where: { authorId: uid }, include: { chapters: true } })),
        safe(() => p.comment.findMany({ where: { userId: uid }, take: EXPORT_CAP })),
        safe(() => p.commentReply.findMany({ where: { userId: uid }, take: EXPORT_CAP })),
        safe(() => p.message.findMany({ where: { senderId: uid }, take: EXPORT_CAP, orderBy: { createdAt: 'desc' } })),
        safe(() => p.groupMessage.findMany({ where: { senderId: uid }, take: EXPORT_CAP, orderBy: { createdAt: 'desc' } })),
        safe(() => p.follow.findMany({ where: { followerId: uid } })),
        safe(() => p.follow.findMany({ where: { followingId: uid } })),
        safe(() => p.friendship.findMany({ where: { OR: [{ requesterId: uid }, { receiverId: uid }] } })),
        safe(() => p.favorite.findMany({ where: { userId: uid } })),
        safe(() => p.storyLike.findMany({ where: { userId: uid } })),
        safe(() => p.storyRating.findMany({ where: { userId: uid } })),
        safe(() => p.readingProgress.findMany({ where: { userId: uid } })),
        safe(() => p.readingListEntry.findMany({ where: { userId: uid } })),
        safe(() => p.readingHistory.findMany({ where: { userId: uid }, take: EXPORT_CAP, orderBy: { createdAt: 'desc' } })),
        safe(() => p.savedQuote.findMany({ where: { userId: uid } })),
        safe(() => p.passageNote.findMany({ where: { userId: uid } })),
        safe(() => p.blockedUser.findMany({ where: { blockerId: uid } })),
        safe(() => p.notification.findMany({ where: { userId: uid }, take: EXPORT_CAP, orderBy: { createdAt: 'desc' } })),
        safe(() => p.bookCollection.findMany({ where: { userId: uid }, include: { books: true } })),
        safe(() => p.writingActivity.findMany({ where: { userId: uid }, take: EXPORT_CAP, orderBy: { at: 'desc' } })),
      ]);
      if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });
      const { passwordHash, tokenVersion, googleId, xpMeta, isFlagged, flagReason, ...profile } = user as any;
      res.setHeader('Content-Disposition', `attachment; filename="plume-export-${new Date().toISOString().slice(0, 10)}.json"`);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        exportedAt: new Date().toISOString(),
        format: 'plume-export/v1',
        profile: { ...profile, hasPassword: !!passwordHash, linkedGoogleAccount: !!googleId },
        stories, comments, commentReplies: replies, messagesSent: messages, groupMessagesSent: groupMessages,
        following: follows, followers, friendships, favorites, likes, ratings,
        readingProgress: progress, readingList, readingHistory: history, savedQuotes: quotes,
        passageNotes: notes, blockedUsers: blocked, notifications, collections, writingActivity,
      });
    } catch (error) {
      console.error('[EXPORT]', error);
      res.status(500).json({ error: "Impossible de générer l'export pour le moment." });
    }
  });

  // Position de REPRISE multi-appareils : dernière progression enregistrée
  // pour CE récit (chapitre + % de défilement). Alimentée par le client via
  // POST /api/chapters/:id/progress pendant la lecture.
  app.get('/api/me/progress/:storyId', requireAuth, async (req: any, res) => {
    try {
      // On ne renvoie qu'une position pointant vers un chapitre encore PUBLIÉ
      // (un chapitre dépublié après coup rendrait la reprise introuvable côté
      // client) — repli sur la position publiée la plus récente.
      const last = await prisma.readingProgress.findFirst({
        where: { userId: req.user.id, storyId: req.params.storyId, chapter: { isPublished: true } },
        orderBy: { lastReadAt: 'desc' },
        select: { chapterId: true, progressPercent: true, paragraphIndex: true, lastReadAt: true },
      });
      res.json(last || null);
    } catch (error) {
      console.error('[PROGRESS] lecture :', error);
      res.status(500).json({ error: 'Erreur lors du chargement de la progression' });
    }
  });

  // ----- État de lecture partagé entre appareils (app native ↔ PWA) -----
  // Listes de lecture + chapitres réellement lus, en une seule requête au
  // démarrage. Le client FUSIONNE (union) avec son état local.
  registerLibraryRoutes(app, prisma, requireAuth, io);
  moderation.register(app);
  registerPremiumAudioRoutes(app, { prisma, requireAuth, isAdminUser, createRateLimiter, serverVoicesEnabled: SERVER_VOICES_ENABLED, onFirstChapterAudio: notifyReadersChapterAudio });
  // Voix premium : en DEVELOPPEMENT uniquement, fichiers MP3 deposes par
  // kaggle/premium-voices/generate.py --upload=local (test de bout en bout).
  if (process.env.NODE_ENV !== 'production' && process.env.PREMIUM_AUDIO_ALLOW_LOCAL === '1') {
    app.use(LOCAL_AUDIO_ROUTE, express.static(path.resolve(process.env.PREMIUM_AUDIO_LOCAL_DIR || '.data/premium-audio-local')));
  }
  registerChatRoutes(app, prisma, requireAuth, io);
  registerDawnPackRoutes({ app, prisma, requireAuth, io, isAdmin: isAdminUser, notifyUser, hydrate: hydrateDirectMessages, userSelect: SAFE_USER_SELECT });

  app.get('/api/me/reading-state', requireAuth, async (req: any, res) => {
    try {
      const [entries, chapterReads, progress, nearlyDone] = await Promise.all([
        prisma.readingListEntry.findMany({ where: { userId: req.user.id }, select: { storyId: true, list: true } }),
        prisma.chapterRead.findMany({ where: { userId: req.user.id }, select: { storyId: true, chapterId: true } }),
        prisma.readingProgress.findMany({ where: { userId: req.user.id, chapter: { isPublished: true } }, distinct: ['storyId'], select: { storyId: true } }),
        // Position serveur au-dela du seuil (autre appareil) : le chapitre compte comme lu.
        prisma.readingProgress.findMany({ where: { userId: req.user.id, progressPercent: { gte: CHAPTER_READ_PERCENT } }, select: { storyId: true, chapterId: true } }),
      ]);
      const reads = mergeFullyRead(chapterReads, nearlyDone);
      res.json({
        currentlyReading: entries.filter((e) => e.list === 'currently').map((e) => e.storyId),
        completedStories: entries.filter((e) => e.list === 'completed').map((e) => e.storyId),
        readLater: entries.filter((e) => e.list === 'later').map((e) => e.storyId),
        fullyRead: reads,
        // Récits commencés (position de lecture ou chapitre lu) : la Bibliothèque
        // les classe « En cours » ; le profil doit afficher la même chose.
        started: [...new Set([...progress.map((p) => p.storyId), ...reads.map((r) => r.storyId)])],
      });
    } catch (error) {
      console.error('[READING-STATE] chargement:', error);
      res.status(500).json({ error: "Erreur lors du chargement de l'état de lecture" });
    }
  });

  // Ajout/retrait IDEMPOTENT d'un récit dans une liste (rejouable par la file
  // hors-ligne sans effet de bord).
  app.post('/api/me/reading-list', requireAuth, async (req: any, res) => {
    try {
      const storyId = typeof req.body.storyId === 'string' ? req.body.storyId : '';
      const list = String(req.body.list || '');
      const active = Boolean(req.body.active);
      if (!storyId || !['currently', 'completed', 'later'].includes(list)) {
        return res.status(400).json({ error: 'storyId et list (currently|completed|later) sont requis' });
      }
      if (active) {
        await prisma.readingListEntry.upsert({
          where: { userId_storyId_list: { userId: req.user.id, storyId, list } },
          update: {},
          create: { userId: req.user.id, storyId, list },
        });
      } else {
        await prisma.readingListEntry.deleteMany({ where: { userId: req.user.id, storyId, list } });
      }
      res.status(200).json({ success: true });
    } catch (error) {
      console.error('[READING-LIST] mise à jour:', error);
      res.status(500).json({ error: 'Erreur lors de la mise à jour de la liste de lecture' });
    }
  });

  // Chapitre RÉELLEMENT lu (défilé jusqu'au bout) : idempotent, alimente la
  // progression de lecture partagée — distinct de /read qui trace l'OUVERTURE.
  app.post('/api/stories/:storyId/chapters/:chapterId/complete', requireAuth, async (req: any, res) => {
    try {
      // INTÉGRITÉ des statistiques : on ne compte une « lecture complète » que
      // pour un chapitre RÉEL, PUBLIÉ, appartenant bien au récit indiqué — et
      // jamais pour l'auteur sur sa propre œuvre (auto-gonflage). Sans ces
      // gardes, n'importe qui pouvait fausser les stats de n'importe quel auteur.
      const chapter = await prisma.chapter.findUnique({
        where: { id: req.params.chapterId },
        select: { id: true, storyId: true, isPublished: true, story: { select: { authorId: true, status: true } } },
      });
      if (!chapter || chapter.storyId !== req.params.storyId) {
        return res.status(404).json({ error: 'Chapitre introuvable pour ce récit.' });
      }
      if (!chapter.isPublished || chapter.story.status !== 'PUBLIE') {
        return res.status(400).json({ error: 'Chapitre non publié.' });
      }
      if (chapter.story.authorId === req.user.id) {
        // L'auteur qui relit son œuvre ne compte pas comme lecteur (no-op OK,
        // pour ne pas faire échouer la file hors-ligne du client).
        return res.status(200).json({ skipped: true });
      }
      const wasRead = await prisma.chapterRead.findUnique({
        where: { userId_chapterId: { userId: req.user.id, chapterId: chapter.id } },
        select: { id: true },
      });
      const read = await prisma.chapterRead.upsert({
        where: { userId_chapterId: { userId: req.user.id, chapterId: chapter.id } },
        update: {},
        // storyId pris du CHAPITRE (jamais du client) : cohérence garantie.
        create: { userId: req.user.id, storyId: chapter.storyId, chapterId: chapter.id },
      });
      // XP « livre termine » : premiere lecture complete du DERNIER chapitre publie.
      if (!wasRead) {
        const last = await prisma.chapter.findFirst({
          where: { storyId: chapter.storyId, isPublished: true },
          orderBy: { order: 'desc' },
          select: { id: true },
        });
        if (last?.id === chapter.id) awardCappedXp(req.user.id, 'reader', XP.finishBook, 'finishBook', 5).catch(() => {});
      }
      res.status(201).json(read);
    } catch (error) {
      console.error('[CHAPTER-READ] enregistrement:', error);
      res.status(500).json({ error: 'Erreur lors de l’enregistrement de la lecture du chapitre' });
    }
  });

  // ----- Citations sauvegardées (persistées par compte) -----
  app.get('/api/me/quotes', requireAuth, async (req: any, res) => {
    try {
      const quotes = await prisma.savedQuote.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 500 });
      res.json(quotes);
    } catch (error) {
      console.error('[QUOTES] chargement:', error);
      res.status(500).json({ error: 'Erreur lors du chargement des citations' });
    }
  });

  app.post('/api/me/quotes', requireAuth, async (req: any, res) => {
    try {
      const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';
      if (!content) return res.status(400).json({ error: 'content est requis' });
      if (content.length > 2000) return res.status(400).json({ error: 'Citation trop longue (2000 caractères maximum).' });
      const quote = await prisma.savedQuote.create({
        data: {
          userId: req.user.id,
          content,
          storyId: typeof req.body.storyId === 'string' ? req.body.storyId : null,
          chapterId: typeof req.body.chapterId === 'string' ? req.body.chapterId : null,
          storyTitle: typeof req.body.storyTitle === 'string' ? req.body.storyTitle.slice(0, 300) : null,
          author: typeof req.body.author === 'string' ? req.body.author.slice(0, 100) : null,
        },
      });
      res.status(201).json(quote);
    } catch (error) {
      console.error('[QUOTES] création:', error);
      res.status(500).json({ error: 'Erreur lors de la sauvegarde de la citation' });
    }
  });

  app.delete('/api/me/quotes/:id', requireAuth, async (req: any, res) => {
    try {
      await prisma.savedQuote.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
      res.status(204).end();
    } catch (error) {
      console.error('[QUOTES] suppression:', error);
      res.status(500).json({ error: 'Erreur lors de la suppression de la citation' });
    }
  });

  // ─── ANNOTATIONS DE LECTURE (surlignage + note perso, privees) ───────────
  // Mes annotations pour un recit (ancrees au paragraphe).
  // « J'aime » sur les passages d'un chapitre : compteurs publics + les miens.
  app.get('/api/passage-likes', requireAuth, async (req: any, res) => {
    try {
      const chapterId = String(req.query.chapterId || '');
      if (!chapterId) return res.status(400).json({ error: 'chapterId requis' });
      const rows = await prisma.passageLike.groupBy({ by: ['paragraphIndex'], where: { chapterId }, _count: { _all: true } });
      const mine = await prisma.passageLike.findMany({ where: { chapterId, userId: req.user.id }, select: { paragraphIndex: true } });
      const counts: Record<number, number> = {};
      rows.forEach((r: any) => { counts[r.paragraphIndex] = r._count._all; });
      res.json({ counts, mine: mine.map((m) => m.paragraphIndex) });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du chargement des likes.' });
    }
  });

  const findReadableChapter = (chapterId: string, storyId: string, user: any) =>
    prisma.chapter.findFirst({
      where: {
        id: chapterId,
        storyId,
        ...(isAdminUser(user) ? {} : { OR: [{ isPublished: true, story: { status: 'PUBLIE' } }, { story: { authorId: user.id } }] }),
      },
      select: { id: true },
    });
  app.post('/api/passage-likes/toggle', requireAuth, async (req: any, res) => {
    try {
      const storyId = String(req.body?.storyId || '');
      const chapterId = String(req.body?.chapterId || '');
      const paragraphIndex = Number(req.body?.paragraphIndex);
      if (!storyId || !chapterId || !Number.isInteger(paragraphIndex) || paragraphIndex < 0) {
        return res.status(400).json({ error: 'Paramètres invalides.' });
      }
      // Le chapitre doit appartenir au récit (cohérence + clés étrangères).
      // Chapitre du récit ET lisible (publié, ou récit de l'utilisateur / admin).
      if (!(await findReadableChapter(chapterId, storyId, req.user))) {
        return res.status(404).json({ error: 'Chapitre non trouvé' });
      }
      const key = { userId_chapterId_paragraphIndex: { userId: req.user.id, chapterId, paragraphIndex } };
      const existing = await prisma.passageLike.findUnique({ where: key });
      if (existing) await prisma.passageLike.delete({ where: key });
      else await prisma.passageLike.create({ data: { userId: req.user.id, storyId, chapterId, paragraphIndex } });
      const count = await prisma.passageLike.count({ where: { chapterId, paragraphIndex } });
      res.json({ liked: !existing, count });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du like.' });
    }
  });

  app.get('/api/me/annotations', requireAuth, async (req: any, res) => {
    try {
      const storyId = typeof req.query.storyId === 'string' ? req.query.storyId : undefined;
      const rows = await prisma.passageNote.findMany({
        where: { userId: req.user.id, ...(storyId ? { storyId } : {}) },
        orderBy: { createdAt: 'asc' },
        take: 2000,
      });
      res.json(rows);
    } catch (error) {
      console.error('[ANNOT] chargement:', error);
      res.status(500).json({ error: 'Erreur lors du chargement des annotations' });
    }
  });

  // Cree/met a jour l'annotation d'un paragraphe (upsert par chapitre+index).
  // Si color ET note sont vides -> on SUPPRIME la ligne (plus d'annotation).
  app.post('/api/me/annotations', requireAuth, async (req: any, res) => {
    try {
      const storyId = String(req.body?.storyId || '');
      const chapterId = String(req.body?.chapterId || '');
      const paragraphIndex = Number(req.body?.paragraphIndex);
      if (!storyId || !chapterId || !Number.isInteger(paragraphIndex) || paragraphIndex < 0) {
        return res.status(400).json({ error: 'storyId, chapterId et paragraphIndex sont requis.' });
      }
      const color = typeof req.body?.color === 'string' && req.body.color ? req.body.color.slice(0, 24) : null;
      const note = typeof req.body?.note === 'string' && req.body.note.trim() ? req.body.note.trim().slice(0, 2000) : null;

      if (!color && !note) {
        await prisma.passageNote.deleteMany({ where: { userId: req.user.id, chapterId, paragraphIndex } });
        return res.json({ deleted: true });
      }
      // Chapitre du récit ET lisible (publié, ou récit de l'utilisateur / admin).
      if (!(await findReadableChapter(chapterId, storyId, req.user))) {
        return res.status(404).json({ error: 'Chapitre non trouvé' });
      }
      const row = await prisma.passageNote.upsert({
        where: { userId_chapterId_paragraphIndex: { userId: req.user.id, chapterId, paragraphIndex } },
        update: { color, note, updatedAt: new Date() },
        create: { userId: req.user.id, storyId, chapterId, paragraphIndex, color, note },
      });
      res.status(201).json(row);
    } catch (error) {
      console.error('[ANNOT] upsert:', error);
      res.status(500).json({ error: 'Erreur lors de l’enregistrement de l’annotation' });
    }
  });

  // Snapshot filtered on EVERY request: privacy changes and blocks take effect immediately.
  app.get('/api/live-reading', requireAuth, async (req: any, res) => {
    try {
      const userId = typeof req.query.userId === 'string' ? req.query.userId : undefined;
      let storyId = typeof req.query.storyId === 'string' ? req.query.storyId : undefined;
      const groupId = typeof req.query.groupId === 'string' ? req.query.groupId : undefined;
      if ([userId, storyId, groupId].filter(Boolean).length !== 1) {
        return res.status(400).json({ error: 'Un seul filtre est requis.' });
      }
      let memberIds: string[] | undefined;
      if (groupId) {
        const group = await prisma.readingGroup.findUnique({
          where: { id: groupId }, select: { storyId: true, members: { select: { id: true } } },
        });
        if (!group || !group.members.some(m => m.id === req.user.id)) return res.sendStatus(403);
        if (!group.storyId) return res.json([]);
        storyId = group.storyId;
        memberIds = group.members.map(m => m.id);
      }
      const rows = await prisma.readingProgress.findMany({
        where: {
          ...(userId ? { userId } : memberIds ? { userId: { in: memberIds } } : {}),
          ...(storyId ? { storyId } : {}),
          lastReadAt: { gte: new Date(Date.now() - 5 * 60_000) },
          chapter: { isPublished: true }, story: { status: 'PUBLIE' },
          user: { isBanned: false, OR: [
            { id: req.user.id },
            { showBooksRead: true, privateProfile: false,
              blockedBy: { none: { blockerId: req.user.id } },
              blockedUsers: { none: { blockedId: req.user.id } } },
          ] },
        },
        orderBy: { lastReadAt: 'desc' }, distinct: ['userId'], take: 100,
        select: { userId: true, storyId: true, chapterId: true, progressPercent: true, lastReadAt: true,
          user: { select: { username: true } }, story: { select: { title: true } }, chapter: { select: { title: true } } },
      });
      res.set('Cache-Control', 'no-store').json(rows);
    } catch (error) {
      console.error('[LIVE-READING]', error);
      res.status(500).json({ error: 'Progression indisponible.' });
    }
  });

  app.post('/api/chapters/:id/progress', requireAuth, async (req: any, res) => {
    try {
      const chapter = await prisma.chapter.findUnique({ where: { id: req.params.id }, include: { story: { select: { authorId: true, status: true } } } });
      if (!chapter) return res.status(404).json({ error: 'Chapitre non trouvé' });
      // Un chapitre non publié (ou d'un récit non publié) ne doit pas être
      // lisible/traçable par autrui : 404 sauf à l'auteur/admin.
      const privileged = chapter.story?.authorId === req.user.id || isAdminUser(req.user);
      if (!privileged && (!chapter.isPublished || chapter.story?.status !== 'PUBLIE')) {
        return res.status(404).json({ error: 'Chapitre non trouvé' });
      }
      const paragraphIndex = req.body?.paragraphIndex ?? null;
      if (paragraphIndex !== null && (!Number.isInteger(paragraphIndex) || paragraphIndex < 0 || paragraphIndex > 1_000_000)) {
        return res.status(400).json({ error: 'Position de paragraphe invalide.' });
      }
      const rawPercent = Number(req.body?.progressPercent);
      // Number.isFinite : NaN traversait Math.min/max et finissait en base.
      const progressPercent = Number.isFinite(rawPercent) ? Math.min(100, Math.max(0, rawPercent)) : 0;
      const progress = await prisma.readingProgress.upsert({
        where: { userId_storyId_chapterId: { userId: req.user.id, storyId: chapter.storyId, chapterId: chapter.id } },
        update: { progressPercent, paragraphIndex, lastReadAt: new Date() },
        create: { userId: req.user.id, storyId: chapter.storyId, chapterId: chapter.id, progressPercent, paragraphIndex },
        include: { story: true, chapter: { omit: { content: true } } },
      });
      // Signal ciblé (et non io.emit global) : le lecteur, l'auteur, ses
      // abonnés et les membres de ses clubs, seuls concernés par /api/live-reading.
      emitReadingProgressChanged(req.user.id, chapter.story?.authorId).catch(() => {});
      res.json({ ...progress, story: { ...progress.story, tags: parseJsonArray(progress.story.tags) }, chapter: serializeChapter(progress.chapter) });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors de l’enregistrement de la progression' });
    }
  });

  app.get('/api/stories/:id/progress', requireAuth, async (req: any, res) => {
    try {
      const progress = await prisma.readingProgress.findMany({ where: { userId: req.user.id, storyId: req.params.id }, include: { chapter: true }, orderBy: { lastReadAt: 'desc' } });
      res.json(progress.map((p: any) => ({ ...p, chapter: serializeChapter(p.chapter) })));
    } catch (error) {
      console.error('[PROGRESS] liste :', error);
      res.status(500).json({ error: 'Erreur lors du chargement de la progression' });
    }
  });

  // Diagnostic public de l'assistant IA : indique si une cle Gemini est
  // configuree ET si un vrai ping vers l'API reussit. N'expose JAMAIS la cle.
  // Resultat mis en cache 60 s pour eviter tout abus (1 vrai appel/minute max).
  let aiHealthCache: { at: number; body: any } | null = null;
  // Diagnostic réservé aux administrateurs : déclenche un vrai appel (payant).
  app.get('/api/ai/health', requireAuth, async (req: any, res) => {
    if (!isAdminUser(req.user)) return res.status(403).json({ error: 'Accès refusé.' });
    const features = { aiAssist: AI_ASSIST_ENABLED, aiTranslation: AI_TRANSLATION_ENABLED, aiReco: AI_RECO_ENABLED };
    if (!AI_CONFIGURED) return res.json({ configured: false, ok: false, provider: AI_PROVIDER, model: AI_MODEL, features });
    if (!AI_ASSIST_ENABLED && !AI_TRANSLATION_ENABLED && !AI_RECO_ENABLED) {
      return res.json({ configured: true, ok: false, disabled: true, provider: AI_PROVIDER, model: AI_MODEL, features });
    }
    const now = Date.now();
    if (aiHealthCache && now - aiHealthCache.at < 60000) return res.json(aiHealthCache.body);
    let body: any;
    try {
      const sample = await callGemini('Reponds uniquement par le mot: PONG', 'ping', 16);
      body = { configured: true, ok: !!sample, provider: AI_PROVIDER, model: AI_MODEL, features, sample: (sample || '').slice(0, 40) };
    } catch (e: any) {
      body = { configured: true, ok: false, provider: AI_PROVIDER, model: AI_MODEL, features, error: String(e?.message || '').slice(0, 200) };
    }
    aiHealthCache = { at: now, body };
    res.json(body);
  });

  // Assistant d'ecriture IA (Gemini). Renvoie 503 {unavailable:true} si aucune
  // cle n'est configuree -> le client bascule sur le moteur local hors-ligne.
  const lastAiTimes = new Map<string, number>();
  // ─────────────────────────────────────────────────────────────────────────
  // TRADUCTION AUTOMATIQUE d'un chapitre (cache par langue, invalide par hash).
  // ─────────────────────────────────────────────────────────────────────────
  const translateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 12,
    message: 'Trop de traductions demandées. Patiente un moment.',
  });
  type TranslationResult = { title: string; content: string; lang: string; cached: boolean };
  const translationLocks = new Map<string, Promise<TranslationResult>>();

  async function translateWithDeepL(chapter: { title: string; content: string }, source: string, lang: TranslationLanguage): Promise<{ title: string; content: string }> {
    const chunks = splitIntoChunks(chapter.content);
    const filled = chunks.map((c, i) => ({ c, i })).filter(({ c }) => c.trim());
    const html = looksLikeHtml(chapter.content);
    const [titleOut] = chapter.title.trim() ? await deepl.translate([chapter.title], source, lang) : [chapter.title];
    const outs = filled.length ? await deepl.translate(filled.map(({ c }) => c), source, lang, { html }) : [];
    const parts = [...chunks];
    filled.forEach(({ c, i }, k) => {
      if (!outs[k]?.trim()) throw new DeepLError('Reponse DeepL vide', 200);
      parts[i] = preserveEdgeWhitespace(c, outs[k]);
    });
    return { title: titleOut?.trim() || chapter.title, content: parts.join('') };
  }

  async function saveTranslation(chapterId: string, lang: TranslationLanguage, hash: string, title: string, content: string, model: string) {
    await prisma.chapterTranslation.upsert({
      where: { chapterId_lang: { chapterId, lang } },
      update: { contentHash: hash, title, content, model, createdAt: new Date() },
      create: { chapterId, lang, contentHash: hash, title, content, model },
    });
  }

  async function translateChapter(chapter: { id: string; title: string; content: string }, source: string, lang: TranslationLanguage, hash: string): Promise<TranslationResult> {
    // DeepL d'abord ; en cas d'echec (quota du mois, panne), l'IA prend le relais.
    if (deepl.configured) {
      try {
        const out = await translateWithDeepL(chapter, source, lang);
        await saveTranslation(chapter.id, lang, hash, out.title, out.content, 'deepl');
        return { ...out, lang, cached: false };
      } catch (e: any) {
        console.warn('[translate] DeepL indisponible, repli sur l\'IA :', e?.message || e);
        if (!AI_TRANSLATION_READY) throw e;
      }
    }
    const sys = translationSystemPrompt(lang, source);
    const title = chapter.title.trim()
      ? cleanModelOutput(await callAI(sys, chapter.title, 256, 30000)) || chapter.title
      : chapter.title;
    const parts: string[] = [];
    for (const chunk of splitIntoChunks(chapter.content)) {
      if (!chunk.trim()) { parts.push(chunk); continue; }
      const out = cleanModelOutput(await callAI(sys, chunk, 4096, 90000));
      if (!out) throw new Error('Reponse vide');
      parts.push(preserveEdgeWhitespace(chunk, out));
    }
    const content = parts.join('');
    await saveTranslation(chapter.id, lang, hash, title, content, AI_MODEL);
    return { title, content, lang, cached: false };
  }

  app.post('/api/chapters/:id/translate', requireAuth, translateLimiter, async (req: any, res) => {
    if (!TRANSLATION_ENABLED) return res.status(503).json(AI_DISABLED_BODY('La traduction automatique est désactivée pour le moment.'));
    try {
      const lang = String(req.body?.lang || '');
      if (!isTranslationLanguage(lang)) return res.status(400).json({ error: 'Langue de traduction non prise en charge.' });
      const chapter = await prisma.chapter.findUnique({
        where: { id: String(req.params.id) },
        include: { story: { select: { authorId: true, language: true, allowTranslation: true, license: true, status: true } } },
      });
      if (!chapter) return res.status(404).json({ error: 'Chapitre introuvable.' });
      const isAuthor = chapter.story.authorId === req.user.id || isAdminUser(req.user);
      if ((!chapter.isPublished || chapter.story.status !== 'PUBLIE') && !isAuthor) return res.status(404).json({ error: 'Chapitre introuvable.' });
      // Licence sans derivees (ND) : traduction interdite.
      if (!licenseAllowsTranslation(chapter.story.license)) return res.status(403).json({ error: "La licence de cette œuvre n'autorise pas la traduction." });
      if (!chapter.story.allowTranslation) return res.status(403).json({ error: "L'auteur n'autorise pas la traduction de cette œuvre." });
      const source = normalizeStoryLanguage(chapter.story.language);
      if (source === lang) return res.status(400).json({ error: 'Cette œuvre est déjà dans cette langue.' });

      const hash = chapterContentHash(chapter.title, chapter.content);
      const cached = await prisma.chapterTranslation.findUnique({ where: { chapterId_lang: { chapterId: chapter.id, lang } } });
      if (cached && cached.contentHash === hash) {
        return res.json({ title: cached.title, content: cached.content, lang, cached: true });
      }
      if (!deepl.configured && !AI_TRANSLATION_READY) return res.status(503).json({ error: 'La traduction automatique est indisponible pour le moment.', unavailable: true });

      // Verrou memoire : deux demandes simultanees partagent la meme traduction.
      const lockKey = `${chapter.id}:${lang}:${hash}`;
      let job = translationLocks.get(lockKey);
      if (!job) {
        const quotaErr = usage.take('translate', req.user);
        if (quotaErr) return res.status(429).json({ error: quotaErr, quota: true });
        job = translateChapter(chapter, source, lang, hash).finally(() => translationLocks.delete(lockKey));
        translationLocks.set(lockKey, job);
      }
      res.json(await job);
    } catch (e: any) {
      console.error('[translate]', e?.message || e);
      res.status(502).json({ error: 'La traduction a échoué. Réessaie plus tard.' });
    }
  });

  app.post('/api/ai/assist', requireAuth, async (req: any, res) => {
    if (!AI_ASSIST_ENABLED) return res.status(503).json(AI_DISABLED_BODY('Assistant IA désactivé.'));
    const mode = String(req.body?.mode || '');
    const conf = AI_PROMPTS[mode];
    if (!conf) return res.status(400).json({ error: 'Mode IA inconnu.' });
    const text = String(req.body?.text || '').slice(0, 12000);
    if (text.trim().length < 10) return res.status(400).json({ error: 'Texte trop court pour l’assistant.' });
    // Anti-abus : 1 requete / 2 s / utilisateur.
    const now = Date.now();
    if (now - (lastAiTimes.get(req.user.id) || 0) < 2000) {
      return res.status(429).json({ error: 'Patiente un instant avant une nouvelle requete IA.' });
    }
    const quotaErr = usage.take('ai', req.user);
    if (quotaErr) return res.status(429).json({ error: quotaErr, quota: true });
    lastAiTimes.set(req.user.id, now);
    // Purge des entrées périmées (la Map ne grossit plus indéfiniment).
    if (lastAiTimes.size > 1000) {
      for (const [uid, t] of lastAiTimes) if (now - t >= 2000) lastAiTimes.delete(uid);
    }
    try {
      const result = await callGemini(conf.sys, text, conf.max);
      if (!result) { usage.refund('ai', req.user); return res.status(502).json({ error: 'Réponse vide de l’assistant IA.' }); }
      res.json({ result });
    } catch (e: any) {
      usage.refund('ai', req.user);
      console.error('[AI] assist:', e?.message || e);
      res.status(502).json({ error: 'Échec de l’assistant IA.' });
    }
  });

  // Block users
  app.post('/api/users/:id/block', requireAuth, async (req: any, res) => {
    try {
      const blockedId = req.params.id;
      if (blockedId === req.user.id) return res.status(400).json({ error: 'Tu ne peux pas te bloquer toi-même' });
      if (!(await prisma.user.findUnique({ where: { id: blockedId }, select: { id: true } }))) return res.status(404).json({ error: 'Utilisateur introuvable' });
      // Bloquer coupe aussi tout lien social : abonnements dans les deux sens,
      // amitié et demandes d'ami en attente. Atomique (transaction). Pas de
      // compteur dénormalisé : les nombres d'abonnés sont dérivés des relations.
      const me = req.user.id as string;
      const [block] = await prisma.$transaction([
        prisma.blockedUser.upsert({
          where: { blockerId_blockedId: { blockerId: me, blockedId } },
          update: {},
          create: { blockerId: me, blockedId },
        }),
        prisma.follow.deleteMany({ where: { OR: [{ followerId: me, followingId: blockedId }, { followerId: blockedId, followingId: me }] } }),
        prisma.friendship.deleteMany({ where: { OR: [{ requesterId: me, receiverId: blockedId }, { requesterId: blockedId, receiverId: me }] } }),
      ]);
      // Application immédiate aux relais temps réel (saisie/appels).
      blockPairCache.delete(req.user.id < blockedId ? `${req.user.id}:${blockedId}` : `${blockedId}:${req.user.id}`);
      // Le bloqué verrouille son composer en direct (message neutre côté client).
      io.to(`user:${blockedId}`).emit('block_status', { userId: req.user.id, blocked: true });
      res.status(201).json(block);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Erreur lors du blocage' });
    }
  });

  app.delete('/api/users/:id/block', requireAuth, async (req: any, res) => {
    await prisma.blockedUser.deleteMany({ where: { blockerId: req.user.id, blockedId: req.params.id } });
    blockPairCache.delete(req.user.id < req.params.id ? `${req.user.id}:${req.params.id}` : `${req.params.id}:${req.user.id}`);
    io.to(`user:${req.params.id}`).emit('block_status', { userId: req.user.id, blocked: false });
    res.status(204).end();
  });

  app.get('/api/me/blocked', requireAuth, async (req: any, res) => {
    const blocks = await prisma.blockedUser.findMany({
      where: { blockerId: req.user.id },
      include: { blocked: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(blocks.map((b: any) => serializeUser(b.blocked)));
  });

  if (process.env.NODE_ENV !== 'test') {
    if (process.env.NODE_ENV !== 'production') {
      console.log('Mode développement : Initialisation du serveur de développement Vite...');
      const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
      app.use(vite.middlewares);
    } else {
      console.log('Mode production : Service des fichiers statiques depuis "dist"...');
      const distPath = process.cwd().endsWith('dist') ? process.cwd() : path.resolve(process.cwd(), 'dist');
      // Fichiers versionnes (/assets/*-hash.js) : cache d'un an, immuable.
      // index.html : toujours revalide (sinon une mise a jour reste invisible).
      app.use(express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          else if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) res.setHeader('Cache-Control', 'no-cache');
          // Illustrations des cosmetiques : l'APK telecharge les plus lourdes a la
          // demande ; cache d'une semaine pour ne les telecharger qu'une fois.
          else if (filePath.includes(`${path.sep}cosmetics${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=604800');
        },
      }));
      app.get('*', (req, res) => {
        // Route API inconnue : 404 JSON (pas index.html en 200).
        if (isApiPath(req.path)) return res.status(404).json({ error: 'Route introuvable.' });
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  return { app, httpServer, io };
}

if (process.env.NODE_ENV !== 'test') {
  // Garantit le compte ADMINISTRATEUR du propriétaire (gated par ADMIN_PASSWORD).
  // Exécuté DANS le process serveur au démarrage → fiable quelles que soient les
  // commandes de build / start de l'hébergeur (ne dépend ni du seed ni de tsx).
  const ensureAdmin = async () => {
    const status = await ensureAdminAccount(prisma);
    if (status === 'ok') console.log('[ADMIN] ✅ Compte administrateur garanti');
  };

  createServerInstance().then(({ httpServer }) => {
    const PORT = Number(process.env.PORT || 3000);
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`[PLUME App] Backend + Socket.io en écoute sur http://0.0.0.0:${PORT}`);
      ensureAdmin().catch((e) => console.error('[ADMIN] erreur :', e?.message || e));
    });

    // Anti-veille (plan gratuit Render) : tant que le service est ÉVEILLÉ, il se
    // pingue lui-même via son URL PUBLIQUE toutes les ~13 min. Render compte cet
    // appel entrant et remet le minuteur d'inactivité (15 min) à zéro → le
    // service ne s'endort plus. Bien plus fiable que le cron GitHub (souvent
    // retardé/sauté). Aucune dépendance externe ni configuration requise :
    // Render fournit automatiquement RENDER_EXTERNAL_URL.
    const publicUrl = (process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || '').replace(/\/+$/, '');
    if (publicUrl && process.env.NODE_ENV === 'production' && typeof fetch === 'function') {
      const KEEPALIVE_MS = 13 * 60 * 1000;
      // Heures creuses (1 h-6 h UTC = heure d'Abidjan) : pas d'auto-ping, le
      // service peut s'endormir ; le cron GitHub le réveille à 6 h. Budget :
      // ~19 h/jour × 31 j ≈ 600 h < 750 h gratuites/mois (voir keep-backend-awake.yml).
      const QUIET_START_UTC = 1;
      const QUIET_END_UTC = 6;
      setInterval(() => {
        const hour = new Date().getUTCHours();
        if (hour >= QUIET_START_UTC && hour < QUIET_END_UTC) return;
        fetch(`${publicUrl}/healthz`, { method: 'GET' })
          .then((r) => console.log(`[KEEPALIVE] auto-ping ${publicUrl}/healthz → ${r.status}`))
          .catch((e) => console.warn('[KEEPALIVE] auto-ping échoué :', e?.message || e));
      }, KEEPALIVE_MS).unref?.();
    }

    // Rétention des NOTIFICATIONS : sans purge, la table croît sans limite
    // (une ligne PAR ABONNÉ à chaque publication de chapitre). On supprime les
    // notifications LUES de plus de 30 jours et TOUTES celles de plus de 120
    // jours — au démarrage puis une fois par jour.
    const purgeOldNotifications = async () => {
      try {
        const d30 = new Date(Date.now() - 30 * 86_400_000);
        const d120 = new Date(Date.now() - 120 * 86_400_000);
        const a = await prisma.notification.deleteMany({ where: { isRead: true, createdAt: { lt: d30 } } });
        const b = await prisma.notification.deleteMany({ where: { createdAt: { lt: d120 } } });
        if (a.count || b.count) console.log(`[RETENTION] notifications purgées : ${a.count + b.count}`);
      } catch (e) {
        console.warn('[RETENTION] purge notifications échouée :', (e as any)?.message || e);
      }
    };
    purgeOldNotifications();
    setInterval(purgeOldNotifications, 24 * 60 * 60 * 1000).unref?.();


    // MOTEUR DE RECOMMANDATION — agrégation StoryStats depuis la télémétrie.
    // Premier passage 90 s après le démarrage (laisser le boot se stabiliser),
    // puis toutes les 6 heures. Best-effort : n'interrompt jamais le service.
    const runAggregation = () => {
      aggregateStoryStats()
        .then((n) => { if (n) console.log(`[RECO] StoryStats recalculés : ${n} récits`); })
        .catch((e) => console.warn('[RECO] agrégation échouée :', (e as any)?.message || e));
    };
    // Toutes les 6 h (avant : chaque heure). Chaque passage relit 60 jours de
    // lectures : le faire 24 fois par jour reveillait la base et consommait
    // l'essentiel du transfert reseau Neon. Meme rythme que les TrustScore.
    setTimeout(runAggregation, 90 * 1000).unref?.();
    setInterval(runAggregation, 6 * 60 * 60 * 1000).unref?.();

    // Anti-fraude (Phase 3) : recalcul des TrustScore toutes les 6 h.
    const runTrust = () => {
      computeTrustScores()
        .then((n) => { if (n) console.log(`[RECO] TrustScore recalculés : ${n} comptes`); })
        .catch((e) => console.warn('[RECO] trust échoué :', (e as any)?.message || e));
    };
    setTimeout(runTrust, 150 * 1000).unref?.();
    setInterval(runTrust, 6 * 60 * 60 * 1000).unref?.();

    // Analyse IA de contenu (Phase 3) : quelques récits par heure, si Gemini
    // est configuré (sinon no-op). Étalé pour respecter le quota.
    if (AI_RECO_ENABLED) {
      const runContentAI = () => {
        analyzePendingContent(5)
          .then((n) => { if (n) console.log(`[RECO-AI] récits analysés : ${n}`); })
          .catch((e) => console.warn('[RECO-AI] analyse échouée :', (e as any)?.message || e));
      };
      setTimeout(runContentAI, 180 * 1000).unref?.();
      setInterval(runContentAI, 60 * 60 * 1000).unref?.();
    }

    // Arrêt propre (redéploiements / autoscaling) : on cesse d'accepter de
    // nouvelles connexions puis on libère Prisma et Redis pour ne pas fuiter de
    // connexions à la base — critique en multi-instances.
    let shuttingDown = false;
    const shutdown = (signal: string) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`[PLUME App] Arrêt (${signal})…`);
      httpServer.close(async () => {
        try { await prisma.$disconnect(); } catch { /* ignore */ }
        try { await redis?.quit(); } catch { /* ignore */ }
        process.exit(0);
      });
      // Filet de sécurité si la fermeture traîne.
      setTimeout(() => process.exit(0), 10000).unref();
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  }).catch((err) => {
    console.error('Erreur au démarrage du serveur principal :', err);
    // Sortie en échec : l'hébergeur (Render) redémarre l'instance.
    process.exit(1);
  });
}

