/**
 * Regles de securite PURES (sans I/O) utilisees par server.ts : elles sont
 * isolees ici pour etre testees unitairement.
 */
import crypto from 'crypto';

/** Comparaison de codes OTP a temps constant (pas d'oracle temporel). */
export function otpCodesEqual(expected: string, provided: unknown): boolean {
  if (typeof provided !== 'string') return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Identifiant de voix ElevenLabs : alphanumerique, 10 a 40 caracteres. */
export function isValidElevenVoiceId(voice: unknown): voice is string {
  return typeof voice === 'string' && /^[A-Za-z0-9]{10,40}$/.test(voice);
}

export type PublicRole = 'Lecteur' | 'Auteur';

/**
 * Decide si un changement de role demande par un NON-administrateur est permis.
 * Regles serveur : seuls Lecteur <-> Auteur, un seul changement par compte, et
 * jamais vers/depuis Administrateur.
 */
export function resolveSelfRoleChange(
  currentRole: string,
  requestedRole: string | undefined,
  hasChangedRole: boolean,
): { allowed: boolean; changed: boolean; error?: string } {
  if (!requestedRole || requestedRole === currentRole) return { allowed: true, changed: false };
  if (currentRole === 'Administrateur' || requestedRole === 'Administrateur') {
    return { allowed: false, changed: false, error: 'Changement de rôle non autorisé.' };
  }
  if (requestedRole !== 'Lecteur' && requestedRole !== 'Auteur') {
    return { allowed: false, changed: false, error: 'Rôle invalide.' };
  }
  if (hasChangedRole) {
    return { allowed: false, changed: false, error: 'Vous avez déjà changé de rôle.' };
  }
  return { allowed: true, changed: true };
}

export interface PrivacyFlags {
  showFollowers?: boolean | null;
  showFollowing?: boolean | null;
  showFriends?: boolean | null;
  showPalmares?: boolean | null;
  privateProfile?: boolean | null;
  showcaseEnabled?: boolean | null;
}

/** Compteurs sociaux publics : null = profil PRIVE uniquement. */
export interface PublicSocialCounts {
  followersCount: number | null;
  followingCount: number | null;
  friendsCount: number | null;
}

/**
 * Compteurs exposes a un tiers, calcules sur les listes COMPLETES (avant
 * filtrage). Comme sur TikTok, les NOMBRES restent visibles meme si le
 * proprietaire masque ses listes (showFollowers/showFollowing/showFriends) :
 * seuls un profil prive les cache.
 */
export function publicSocialCounts(followers: readonly string[] = [], following: readonly string[] = [], prefs: PrivacyFlags): PublicSocialCounts {
  if (prefs.privateProfile === true) return { followersCount: null, followingCount: null, friendsCount: null };
  const followerSet = new Set(followers);
  return {
    followersCount: followers.length,
    followingCount: following.length,
    friendsCount: following.filter((id) => followerSet.has(id)).length,
  };
}

/** Listes (noms, profils) qu'un tiers n'a PAS le droit de consulter. */
export interface HiddenSocialLists {
  followers: boolean;
  following: boolean;
  friends: boolean;
}

export function hiddenSocialLists(prefs: PrivacyFlags): HiddenSocialLists {
  const isPrivate = prefs.privateProfile === true;
  const hideFriends = isPrivate || prefs.showFriends === false;
  return {
    followers: !canListSocial('followers', prefs),
    following: !canListSocial('following', prefs),
    friends: hideFriends,
  };
}

/**
 * Applique les preferences de confidentialite a la projection d'un profil vu
 * par un TIERS. Les listes masquees ne conservent que l'id du spectateur (pour
 * que l'UI sache encore « il me suit / je le suis ») ; le reste est retire.
 * Les compteurs (followersCount…) restent exposes (sauf profil prive) ;
 * `hiddenLists` indique a l'UI quelles listes sont privees.
 */
export function applyPrivacyToPublicProfile<T extends Record<string, unknown>>(
  profile: T & { followers?: string[]; following?: string[] },
  prefs: PrivacyFlags,
  viewerId?: string | null,
): T {
  const keepViewer = (ids: string[] | undefined) =>
    viewerId && Array.isArray(ids) && ids.includes(viewerId) ? [viewerId] : [];
  const isPrivate = prefs.privateProfile === true;
  // Masquer les amis (= suivis mutuels) impose de masquer les deux listes.
  const hideFriends = prefs.showFriends === false;
  const hideFollowers = isPrivate || hideFriends || prefs.showFollowers === false;
  const hideFollowing = isPrivate || hideFriends || prefs.showFollowing === false;
  const hidePalmares = isPrivate || prefs.showPalmares === false;
  const out: Record<string, unknown> = {
    ...profile,
    ...publicSocialCounts(profile.followers, profile.following, prefs),
    hiddenLists: hiddenSocialLists(prefs),
  };
  if (hideFollowers) out.followers = keepViewer(profile.followers);
  if (hideFollowing) out.following = keepViewer(profile.following);
  if (hidePalmares) {
    delete out.stats;
    delete out.showcase;
  }
  // Vitrine desactivee par son proprietaire : jamais servie aux tiers.
  if (prefs.showcaseEnabled === false) delete out.showcase;
  return out as T;
}

/** Une liste d'abonnes/suivis peut-elle etre servie a un tiers ? */
export function canListSocial(kind: 'followers' | 'following', prefs: PrivacyFlags): boolean {
  if (prefs.privateProfile === true || prefs.showFriends === false) return false;
  return kind === 'followers' ? prefs.showFollowers !== false : prefs.showFollowing !== false;
}

/** Filtre la liste de presence aux seuls contacts autorises. */
export function filterPresence(onlineIds: Iterable<string>, contacts: ReadonlySet<string>): string[] {
  return Array.from(onlineIds).filter((id) => contacts.has(id));
}

/** Un relais de signalisation de groupe exige que les deux pairs soient membres. */
export function canRelayGroupSignal(memberIds: readonly string[], from: string, to: string): boolean {
  return from !== to && memberIds.includes(from) && memberIds.includes(to);
}

/** Age (en annees revolues) a une date de reference. */
export function ageInYears(birthDate: Date, now: Date = new Date()): number {
  let age = now.getUTCFullYear() - birthDate.getUTCFullYear();
  const m = now.getUTCMonth() - birthDate.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birthDate.getUTCDate())) age -= 1;
  return age;
}

/**
 * Choix du type de compte a la fin d'une inscription (Google) : autorise
 * uniquement tant que l'inscription n'est pas terminee, Lecteur ou Auteur
 * seulement. Ne consomme PAS le changement de role unique (hasChangedRole).
 */
export function resolveInitialRole(
  signupCompleted: boolean,
  requestedRole: unknown,
): { allowed: boolean; role?: PublicRole; status?: number; error?: string } {
  if (signupCompleted) {
    return { allowed: false, status: 409, error: 'Inscription déjà terminée : le changement de rôle suit la règle normale.' };
  }
  if (requestedRole !== 'Lecteur' && requestedRole !== 'Auteur') {
    return { allowed: false, status: 400, error: 'Rôle invalide.' };
  }
  return { allowed: true, role: requestedRole };
}

/** Routes d'ecriture encore ouvertes a un compte dont l'inscription est incomplete. */
export function isSignupCompletionPath(method: string, path: string, userId: string): boolean {
  const selfPath = `/api/users/${userId}`;
  return (
    ((method === 'PUT' || method === 'DELETE') && path === selfPath) ||
    path === '/api/auth/complete-signup' ||
    path === '/api/auth/logout' ||
    path === '/api/devices/register' ||
    path === '/api/client-error'
  );
}
