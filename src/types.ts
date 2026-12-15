/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'Lecteur' | 'Auteur' | 'Administrateur';

export interface User {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  avatar: string;
  banner?: string;
  bio: string;
  followers: string[];
  following: string[];
  isVerified: boolean;
  signUpDate: string;
  favoriteGenres: string[];
  customStickers?: string[];
  birthDate?: string;
  gender?: 'Homme' | 'Femme';
  hasChangedRole?: boolean;
  // false tant que le type de compte n'a pas ete choisi (inscription Google).
  signupCompleted?: boolean;
  usernameChangedAt?: string | null;
  emailChangedAt?: string | null;
  isFlagged?: boolean;
  flagReason?: string;
  isBanned?: boolean;
  featured?: boolean;
  readerXp?: number;
  authorXp?: number;
  showPalmares?: boolean;
  // Afficher sa popularité Plume (badge de niveau auteur) sur son profil public.
  showPlumePopularity?: boolean;
  // Afficher son sexe sur son profil public (masquable dans les paramètres).
  showGender?: boolean;
  /** Compteurs servis aux tiers (null = profil prive). */
  followersCount?: number | null;
  followingCount?: number | null;
  friendsCount?: number | null;
  /** Listes qu'un tiers ne peut pas consulter (le nombre reste visible). */
  hiddenLists?: { followers: boolean; following: boolean; friends: boolean };
  /** Genres en commun avec le membre connecte (suggestions « A decouvrir »). */
  sharedGenres?: string[];
  showFollowers?: boolean;
  showFollowing?: boolean;
  showFriends?: boolean;
  showMentions?: boolean;
  privateProfile?: boolean;
  showBooksRead?: boolean;
  showBooksWritten?: boolean;
  allowMessages?: boolean;
  whoCanFollow?: string;
  whoCanComment?: string;
  blockedUsers?: string[];
  readingTheme?: string;
  readingFontSize?: string;
  readingFontFamily?: string;
  readingFullscreen?: boolean;
  readingHistory?: string[];
  autoSaveEnabled?: boolean;
  confirmDeleteStory?: boolean;
  activeConnections?: string[];
  emailVerified?: boolean;
  // Vitrine de trophees mis en avant (snapshots), visible par tous les visiteurs.
  showcase?: { id: string; title: string; tier?: string | null }[];
  // Vitrine affichee aux autres (false : le serveur ne sert pas showcase aux tiers).
  showcaseEnabled?: boolean;
  /** Cadre dore + nom en or des detenteurs de legende (true par defaut). */
  legendFlairEnabled?: boolean;
  /** Banniere animee de ses commentaires (catalogue utils/commentBanners). */
  commentBanner?: string | null;
  // Statistiques de progression des succes (UserStats), persistees serveur.
  stats?: Record<string, number>;
  // Le compte possède-t-il un mot de passe ? (faux pour les comptes Google tant
  // qu'ils n'en ont pas créé un). Sert à proposer « Créer un mot de passe ».
  hasPassword?: boolean;
}

export interface Chapter {
  id: string;
  title: string;
  content: string;
  publishDate: string;
  publishedAt?: string;
  /** Publication programmee (ISO) : le serveur publiera le chapitre a cette date. */
  scheduledAt?: string | null;
  /** Annonce du chapitre programme (compte a rebours visible des lecteurs). */
  announced?: boolean;
  /** Phrase d'accroche de l'annonce (150 caracteres au plus). */
  teaser?: string | null;
  /** Titre mystere : le titre reste cache dans l'annonce. */
  hideTitle?: boolean;
  /** OST du chapitre : reperes musicaux par paragraphe. */
  soundtrack?: import('./utils/soundtrack').SoundtrackCue[] | null;
  isPublished: boolean;
  order?: number;
  views: number;
  viewedBy?: string[];
  reads: number;
  /** « J'aime » recus par ce chapitre (un par lecteur). */
  likes?: number;
  // Tome OPTIONNEL auquel appartient le chapitre (null/absent = hors tome).
  tomeId?: string | null;
  // Liste « résumé » (sans texte) : statistiques fournies par le serveur.
  wordCount?: number;
  paragraphCount?: number;
  contentUpdatedAt?: string | null;
}

// Tome / volume : regroupement optionnel de chapitres dans une œuvre.
export interface Tome {
  id: string;
  storyId: string;
  title: string;
  description: string;
  order: number;
}

export interface CommentReply {
  id: string;
  userId: string;
  username: string;
  avatar: string;
  content: string;
  date: string;
  commentBanner?: string | null;
}

export interface Comment {
  id: string;
  storyId: string;
  chapterId: string;
  paragraphIndex?: number | null;
  userId: string;
  username: string;
  avatar: string;
  content: string;
  date: string;
  likes: number;
  replies: CommentReply[];
  likedByMe?: boolean;
  likedBy?: string[];
  /** Banniere animee choisie par l'auteur du commentaire. */
  commentBanner?: string | null;
}

export interface Story {
  id: string;
  // false = récit issu de la liste résumé : le texte des chapitres n'est pas
  // chargé (content vide). Absent/true = contenu complet.
  contentLoaded?: boolean;
  title: string;
  description: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  authorVerified: boolean;
  cover: string;
  // Banniere large optionnelle (fond de la fiche) ; sinon couverture floutee.
  bannerImage?: string | null;
  genre: string;
  genres?: string[];
  // Rétention réelle (0..1) issue de la télémétrie de lecture (moteur de
  // recommandation, Phase 1). Optionnel : absent tant que l'échantillon de
  // lecteurs est trop faible pour être fiable.
  retentionScore?: number;
  category: string;
  ambiance: string;
  format: string;
  language: string;
  allowTranslation?: boolean;
  /** Publication anonyme : l'auteur est cache aux autres membres. */
  isAnonymous?: boolean;
  /** Licence choisie par l'auteur (defaut ALL_RIGHTS_RESERVED). */
  license?: import('./utils/storyLicense').StoryLicense;
  chapters: Chapter[];
  // Mode d'organisation choisi à la création : 'chapters' (défaut) ou 'tomes'.
  structure?: 'chapters' | 'tomes';
  // Tomes optionnels (triés par ordre). Absent/vide = œuvre à lecture plate.
  tomes?: Tome[];
  likes: number;
  likedBy?: string[];
  /** Somme des « j'aime » de tous les chapitres du recit. */
  chapterLikes?: number;
  favoritesCount: number;
  /** Tendance reelle calculee par le serveur (activite recente). 0 = hors tendance. */
  trendScore?: number;
  favoritedBy?: string[];
  tags: string[];
  status: 'Brouillon' | 'Publié';
  publishDate: string;
  views: number;
  viewedBy?: string[];
  reads: number;
  rating: number;
  isFlagged: boolean;
  flagReason?: string;
  featured?: boolean;
  ageRating?: 'all' | '12' | '16' | '18';
}

export interface Message {
  id: string;
  /** Cle d'affichage stable (message provisoire puis definitif). */
  clientKey?: string;
  senderId: string;
  senderName?: string;
  senderAvatar?: string;
  conversationId?: string;
  content: string;
  date: string;
  isRead: boolean;
  isDelivered?: boolean;
  sender?: User;
  receiverId?: string;
  receiverName?: string;
  receiverAvatar?: string;
  createdAt?: string;
  replyToId?: string | null;
  replyTo?: Pick<Message, 'id' | 'senderId' | 'content' | 'deletedForEveryone'> | null;
  reactions?: { emoji: string; count: number; userIds?: string[]; mine?: boolean }[];
  editedAt?: string | null;
  deletedForEveryone?: boolean;
}

export interface Conversation {
  id: string;
  participants: User[];
  messages: Message[];
  createdAt: string;
  updatedAt: string;
  unreadCount?: number;
  isPinned?: boolean;
  pinnedAt?: string | null;
  // L'autre participant m'a bloqué : le composer est verrouillé (message
  // neutre) au lieu de laisser envoyer pour un rejet serveur garanti.
  blockedByPartner?: boolean;
  // Demande de message (façon TikTok) entre personnes non amies.
  // NONE = libre ; PENDING = en attente d'acceptation ; ACCEPTED = illimité ;
  // REJECTED = déclinée.
  requestStatus?: 'NONE' | 'PENDING' | 'ACCEPTED' | 'REJECTED';
  requesterId?: string | null; // l'initiateur soumis à la limite
  requestMessagesLeft?: number; // messages restants pour l'initiateur (si PENDING)
}

// Trophee LEGENDAIRE / SECRET. Les CONDITIONS d'obtention ne transitent JAMAIS
// par le client : ce type ne contient que ce que le serveur accepte d'afficher
// (nom, icone, rarete, date). Un trophee secret non debloque n'apparait jamais
// dans les reponses API, donc jamais dans cette liste.
export interface LegendaryTrophy {
  id: string;
  name: string;
  icon: string;
  rarity: 'legendaire' | 'divin';
  category: 'reader' | 'author';
  secret: boolean;
  unlocked?: boolean; // present en vue proprietaire (les visibles verrouilles aussi)
  unlockedDate: string | null;
  description: string; // vague si verrouille, poetique si debloque — jamais la condition
  /** Rarete : nombre et part des membres qui la detiennent. */
  holders?: number;
  holdersPercent?: number;
}

export interface ReadingProgress {
  storyId: string;
  chapterId: string;
  progressPercent: number;
  lastReadTime: string;
}

export type AppNotificationType = 'follow' | 'friend' | 'comment' | 'like' | 'favorite' | 'message';

export interface AppNotification {
  id: string;
  type: AppNotificationType;
  targetUserId: string;
  actorId: string;
  actorName: string;
  actorAvatar: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  storyId?: string;
  storyTitle?: string;
  chapterId?: string;
  /** Titre du chapitre commenté (notifications de commentaire). */
  chapterTitle?: string;
  /** Paragraphe commenté, quand le commentaire vise un paragraphe. */
  paragraphIndex?: number;
  commentId?: string;
  excerpt?: string;
  conversationId?: string;
  groupId?: string;
  /** Modele de texte serveur ({ key, vars }) : traduit a l'affichage (notificationText). */
  params?: unknown;
}

export type GroupRole = 'owner' | 'admin' | 'moderator' | 'member';
export type GroupMemberStatus = 'active' | 'pending' | 'banned' | 'removed';
export type GroupVisibility = 'public' | 'private' | 'invite';

export interface GroupMembership {
  userId: string;
  role: GroupRole;
  status: GroupMemberStatus;
  joinedAt?: string;
  username: string;
  avatar: string;
  isVerified?: boolean;
}

export interface ReadingGroup {
  id: string;
  name: string;
  description: string;
  avatar?: string;
  creatorId?: string; // proprietaire du groupe
  members: string[]; // User IDs (membres actifs)
  roster?: GroupMembership[]; // roles/statuts/dates d'entree
  lastMessage?: string;
  lastMessageDate?: string;
  unreadCount?: number; // messages des autres depuis mon dernier marquage lu
  storyId?: string; // Tying group to a specific story
  // Parametres (style WhatsApp).
  visibility?: GroupVisibility;
  whoCanEditInfo?: 'all' | 'admins';
  messagePermission?: 'all' | 'admins';
  allowReactions?: boolean;
  allowMedia?: boolean;
  requireApproval?: boolean;
  inviteCode?: string;
  inviteEnabled?: boolean;
}

export interface GroupReaction {
  emoji: string;
  count: number;
  mine: boolean;
  userIds: string[];
}

export interface GroupMessage {
  id: string;
  /** Cle d'affichage stable (message provisoire puis definitif). */
  clientKey?: string;
  groupId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  content: string;
  date: string;
  replyToId?: string | null;
  editedAt?: string | null;
  deletedForEveryone?: boolean;
  deletedByAdmin?: boolean;
  pinned?: boolean;
  pinnedAt?: string | null;
  isAnnouncement?: boolean;
  reactions?: GroupReaction[];
}

