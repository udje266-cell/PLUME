import LiveReadingProgress from './LiveReadingProgress';
import ProfileReadingSharing from './ProfileReadingSharing';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Cropper from 'react-easy-crop';
import type { Area } from 'react-easy-crop';
import { 
  User as UserIcon, 
  Settings, 
  Mail, 
  Calendar, 
  Sparkles, 
  PenTool, 
  BookOpen, 
  CheckCircle, 
  Plus, 
  Users, 
  Trash2,
  BookmarkCheck,
  ShieldAlert,
  Grid,
  Heart,
  Power,
  Save,
  Check,
  Star,
  Eye,
  ChevronLeft,
  BookMarked,
  Sliders,
  Edit,
  Trash,
  Trophy,
  Award,
  Zap,
  Image as ImageIcon,
  MoreVertical,
  ChevronRight,
  FileText,
  Lock,
  KeyRound,
  X,
  LogOut,
  BarChart3,
  Tag
} from 'lucide-react';
import { VerifiedBadge } from './VerifiedBadge';
import { levelProgress } from '../utils/leveling';
import { User, UserRole, Story, Chapter } from '../types';
import LegendaryTrophies from './LegendaryTrophies';
import { computePlumePopularity } from '../utils/plumePopularity';
import { displayRole } from '../utils/role';
import { GENRES } from '../data';
import { uploadImageToCloudinary } from '../utils/uploadImage';
import { authHeaders, setAuthToken } from '../utils/auth';
import { getNotifSettings, saveNotifSettings, notificationPermission, requestNotificationPermission, playNotificationSound, getNotifCategories, saveNotifCategories, type NotifSettings, type NotifType, type NotifCategories, type NotifCategory } from '../utils/notify';
import { ensureWebPush } from '../utils/pwa';
import {

  getUserStats,
  generateReaderAchievements,
  generateAuthorAchievements,
  countAndEvaluateCertification,
  realAuthorStats,
  statsWithRealAuthorData,
  getAchievementEnigma,
  UserStats,
  Achievement
} from '../utils/achievements';

interface ProfileViewProps {
  currentUser: User;
  authorCertification?: { authorPercent: number; authorUnlocked: number } | null;
  viewedUser?: User | null;
  onBackToMyProfile?: () => void;
  onStartWriting?: () => void;
  onUpdateProfile: (updatedFields: Partial<User>) => void | Promise<boolean>;
  onUpdateAndVerifyUserStats?: (updateFn: (stats: UserStats) => void) => void;
  stories: Story[];
  favorites: string[]; // List of story IDs
  onRemoveFavorite: (storyId: string) => void;
  onAddChapter: (storyId: string, chapterData: Partial<Chapter>) => void;
  onUpdateChapter: (storyId: string, chapterId: string, updatedChapter: Partial<Chapter>) => void;
  onDeleteChapter: (storyId: string, chapterId: string) => void;
  onUpdateStory: (storyId: string, updatedStory: Partial<Story>) => void;
  onDeleteStory: (storyId: string) => void;
  currentlyReading: string[];
  completedStories: string[];
  readLater: string[];
  onToggleCurrentlyReading: (storyId: string) => void;
  onToggleCompletedStories: (storyId: string) => void;
  onToggleReadLater: (storyId: string) => void;
  onLogout?: () => void;
  onSelectStory?: (story: Story) => void;
  onFollowAuthor?: (authorId: string) => void;
  onOpenDiscussion?: (userId: string) => void;
  friendIds?: string[];
  onViewProfile?: (userId: string) => void;
  onBlockUser?: (userId: string, block: boolean) => void;
  allUsers?: User[];
}

function ProfileAvatar({ user, className }: { user: Pick<User, 'username' | 'avatar'>; className: string }) {
  const [failed, setFailed] = useState(false);
  React.useEffect(() => setFailed(false), [user.avatar]);
  return <div role="img" aria-label={`Avatar de ${user.username}`} className={`relative overflow-hidden shrink-0 flex items-center justify-center bg-[#8656E6] text-white ${className}`}>
    <span aria-hidden="true" className="font-serif text-2xl font-bold">{user.username.slice(0, 1).toUpperCase()}</span>
    {user.avatar && !failed && <img src={user.avatar} alt="" className="absolute inset-0 w-full h-full object-cover" referrerPolicy="no-referrer" onError={() => setFailed(true)} />}
  </div>;
}

const createVisualBannerPreset = (scene: 'library' | 'forest' | 'city' | 'cosmos') => {
  const scenes: Record<typeof scene, string> = {
    library: `
      <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#09090b"/><stop offset="45%" stop-color="#3b0764"/><stop offset="100%" stop-color="#111827"/>
          </linearGradient>
          <radialGradient id="lamp" cx="78%" cy="14%" r="60%">
            <stop offset="0%" stop-color="#f5d0fe" stop-opacity="0.38"/><stop offset="100%" stop-color="#7C3AED" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="1200" height="400" fill="url(#bg)"/>
        <rect width="1200" height="400" fill="url(#lamp)"/>
        <rect x="0" y="308" width="1200" height="92" fill="#020617" opacity="0.52"/>
        <g opacity="0.95">
          <rect x="70" y="86" width="110" height="226" rx="10" fill="#2e1065"/><rect x="88" y="110" width="18" height="176" fill="#9B78EA" opacity="0.7"/><rect x="115" y="104" width="28" height="182" fill="#F2EADC" opacity="0.22"/><rect x="152" y="122" width="16" height="164" fill="#c084fc" opacity="0.75"/>
          <rect x="210" y="62" width="132" height="250" rx="12" fill="#1e1b4b"/><rect x="232" y="90" width="20" height="196" fill="#ddd6fe" opacity="0.36"/><rect x="266" y="80" width="35" height="206" fill="#7C3AED" opacity="0.72"/><rect x="313" y="104" width="14" height="182" fill="#FAF8FD" opacity="0.35"/>
          <rect x="382" y="114" width="98" height="198" rx="10" fill="#581c87"/><rect x="404" y="136" width="18" height="150" fill="#c4b5fd" opacity="0.63"/><rect x="438" y="132" width="24" height="154" fill="#F2EADC" opacity="0.2"/>
          <rect x="520" y="82" width="120" height="230" rx="10" fill="#2e1065"/><rect x="545" y="108" width="24" height="178" fill="#9B78EA" opacity="0.5"/><rect x="586" y="100" width="34" height="186" fill="#F2EADC" opacity="0.22"/>
        </g>
        <g opacity="0.85">
          <ellipse cx="930" cy="315" rx="190" ry="32" fill="#000" opacity="0.35"/>
          <path d="M802 286 C866 210 980 210 1052 286 Z" fill="#F2EADC" opacity="0.88"/>
          <path d="M836 282 C884 238 965 238 1018 282 Z" fill="#7C3AED" opacity="0.62"/>
          <path d="M802 286 C880 318 974 318 1052 286" fill="none" stroke="#111827" stroke-width="10" opacity="0.35"/>
          <circle cx="930" cy="126" r="52" fill="#f5d0fe" opacity="0.18"/>
        </g>
        <path d="M0 330 C200 285 380 365 570 320 S955 260 1200 324 V400 H0 Z" fill="#000" opacity="0.32"/>
      </svg>
    `,
    forest: `
      <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1e1b4b"/><stop offset="55%" stop-color="#4c1d95"/><stop offset="100%" stop-color="#020617"/></linearGradient>
          <radialGradient id="moon" cx="18%" cy="22%" r="35%"><stop offset="0%" stop-color="#f8fafc" stop-opacity="0.62"/><stop offset="100%" stop-color="#f8fafc" stop-opacity="0"/></radialGradient>
        </defs>
        <rect width="1200" height="400" fill="url(#bg)"/>
        <rect width="1200" height="400" fill="url(#moon)"/>
        <circle cx="210" cy="82" r="44" fill="#f8fafc" opacity="0.82"/>
        <circle cx="238" cy="70" r="44" fill="#1e1b4b" opacity="0.72"/>
        <g opacity="0.95">
          <path d="M80 340 L150 120 L225 340 Z" fill="#111827"/><path d="M160 340 L250 72 L345 340 Z" fill="#18181b"/><path d="M310 340 L410 95 L515 340 Z" fill="#111827"/>
          <path d="M470 340 L595 42 L720 340 Z" fill="#0f172a"/><path d="M690 340 L800 110 L910 340 Z" fill="#18181b"/><path d="M850 340 L980 70 L1115 340 Z" fill="#111827"/>
        </g>
        <g opacity="0.42"><path d="M0 300 C160 250 275 320 420 280 S650 235 800 284 S1040 340 1200 270 V400 H0 Z" fill="#9B78EA"/></g>
        <path d="M0 338 C210 300 350 377 560 332 S940 292 1200 345 V400 H0 Z" fill="#020617" opacity="0.72"/>
      </svg>
    `,
    city: `
      <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#020617"/><stop offset="50%" stop-color="#581c87"/><stop offset="100%" stop-color="#111827"/></linearGradient>
          <radialGradient id="neon" cx="72%" cy="22%" r="55%"><stop offset="0%" stop-color="#c084fc" stop-opacity="0.58"/><stop offset="100%" stop-color="#c084fc" stop-opacity="0"/></radialGradient>
        </defs>
        <rect width="1200" height="400" fill="url(#bg)"/><rect width="1200" height="400" fill="url(#neon)"/>
        <g opacity="0.9">
          <rect x="70" y="180" width="90" height="170" fill="#0f172a"/><rect x="190" y="120" width="120" height="230" fill="#111827"/><rect x="350" y="160" width="80" height="190" fill="#020617"/><rect x="470" y="95" width="150" height="255" fill="#111827"/><rect x="660" y="150" width="105" height="200" fill="#020617"/><rect x="810" y="105" width="130" height="245" fill="#111827"/><rect x="980" y="175" width="110" height="175" fill="#0f172a"/>
        </g>
        <g fill="#e9d5ff" opacity="0.58">
          <rect x="95" y="205" width="14" height="24"/><rect x="125" y="246" width="14" height="24"/><rect x="218" y="148" width="16" height="28"/><rect x="258" y="205" width="16" height="28"/><rect x="500" y="128" width="18" height="30"/><rect x="550" y="184" width="18" height="30"/><rect x="690" y="184" width="18" height="30"/><rect x="852" y="135" width="18" height="30"/><rect x="900" y="204" width="18" height="30"/><rect x="1010" y="205" width="18" height="30"/>
        </g>
        <path d="M0 310 C180 275 335 345 510 305 S870 265 1200 318 V400 H0 Z" fill="#000" opacity="0.44"/>
        <path d="M0 350 H1200" stroke="#9B78EA" stroke-width="3" opacity="0.45"/>
      </svg>
    `,
    cosmos: `
      <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#020617"/><stop offset="45%" stop-color="#312e81"/><stop offset="100%" stop-color="#000000"/></linearGradient>
          <radialGradient id="nebula" cx="53%" cy="40%" r="60%"><stop offset="0%" stop-color="#9B78EA" stop-opacity="0.52"/><stop offset="100%" stop-color="#7C3AED" stop-opacity="0"/></radialGradient>
        </defs>
        <rect width="1200" height="400" fill="url(#bg)"/><rect width="1200" height="400" fill="url(#nebula)"/>
        <g fill="#fff" opacity="0.8"><circle cx="92" cy="78" r="2"/><circle cx="180" cy="155" r="1.5"/><circle cx="345" cy="68" r="2"/><circle cx="500" cy="135" r="1.8"/><circle cx="735" cy="70" r="2"/><circle cx="900" cy="150" r="1.5"/><circle cx="1040" cy="84" r="2"/><circle cx="1120" cy="210" r="1.6"/></g>
        <ellipse cx="610" cy="210" rx="255" ry="82" fill="none" stroke="#ddd6fe" stroke-width="5" opacity="0.34" transform="rotate(-9 610 210)"/>
        <circle cx="610" cy="210" r="88" fill="#7C3AED" opacity="0.45"/><circle cx="575" cy="176" r="42" fill="#f5d0fe" opacity="0.22"/>
        <path d="M0 327 C230 282 370 360 575 315 S930 265 1200 332 V400 H0 Z" fill="#000" opacity="0.55"/>
      </svg>
    `,
  };

  const svg = scenes[scene].replace(/\s+/g, ' ').trim();

  if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
    return `data:image/svg+xml;base64,${window.btoa(svg)}`;
  }

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

const BANNER_PRESETS = [
  createVisualBannerPreset('library'),
  createVisualBannerPreset('forest'),
  createVisualBannerPreset('city'),
  createVisualBannerPreset('cosmos'),
];

const getProfileBannerStorageKey = (userId: string) => `plume_banner_${userId}`;

const getSafeProfileBanner = (userId: string) => {
  const savedBanner = localStorage.getItem(getProfileBannerStorageKey(userId));

  // Les anciens presets Unsplash peuvent ne rien afficher selon le réseau/CORS.
  // On les remplace automatiquement par un preset interne qui fonctionne hors ligne.
  if (!savedBanner || savedBanner.includes('images.unsplash.com')) {
    return BANNER_PRESETS[1];
  }

  return savedBanner;
};


const createImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', (error) => reject(error));
    image.src = url;
  });

const getCroppedImageFile = async (
  imageSrc: string,
  pixelCrop: Area,
  fileName = 'avatar.jpg'
): Promise<File> => {
  const image = await createImage(imageSrc);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');

  if (!context) {
    throw new Error("Impossible de préparer l'image rognée.");
  }

  canvas.width = pixelCrop.width;
  canvas.height = pixelCrop.height;

  context.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    pixelCrop.width,
    pixelCrop.height
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Impossible de rogner l'image."));
        return;
      }

      resolve(new File([blob], fileName, { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.92);
  });
};


// Le contenu enregistré par l'éditeur immersif est du HTML (<div>, <br>…).
// Dans ce champ texte simple, on l'affiche en texte brut lisible, un
// paragraphe par ligne, au lieu des balises.
function htmlToPlainText(content: string): string {
  if (!content || !/<\/?(div|p|br|span|b|i|em|strong|h[1-6])\b/i.test(content)) return content || '';
  const s = content
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|h[1-6]|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  const d = document.createElement('div');
  d.innerHTML = s;
  return (d.textContent || '').replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

/** Pseudo affichable sans espaces ni accents (« Inès Kouassi » → « ines_kouassi »). */
export function toHandle(name: string): string {
  return (name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/[^a-z0-9._]+/g, '_').replace(/^_+|_+$/g, '') || 'membre';
}

export default function ProfileView({
  currentUser,
  authorCertification,
  viewedUser,
  onBackToMyProfile,
  onUpdateProfile,
  onUpdateAndVerifyUserStats,
  stories,
  favorites,
  onRemoveFavorite,
  onAddChapter,
  onUpdateChapter,
  onDeleteChapter,
  onUpdateStory,
  onDeleteStory,
  currentlyReading,
  completedStories,
  readLater,
  onToggleCurrentlyReading,
  onToggleCompletedStories,
  onToggleReadLater,
  onLogout,
  onSelectStory,
  onFollowAuthor,
  onOpenDiscussion,
  onViewProfile,
  onBlockUser,
  allUsers = [],
  friendIds,
  onStartWriting,
}: ProfileViewProps) {
  
const freshCurrentUser = allUsers?.find((u) => u.id === currentUser.id) || currentUser;

const freshViewedUser = viewedUser
  ? allUsers?.find((u) => u.id === viewedUser.id) || viewedUser
  : null;

const isOwnProfile = !freshViewedUser || freshViewedUser.id === freshCurrentUser.id;
const user = freshViewedUser || freshCurrentUser;

  const carouselRef = React.useRef<HTMLDivElement>(null);
  const parcoursDetailsRef = React.useRef<HTMLDetailsElement>(null);

  const scrollCarousel = (direction: 'left' | 'right') => {
    if (carouselRef.current) {
      const scrollAmount = direction === 'left' ? -240 : 240;
      carouselRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const [activeSubTab, setActiveSubTab] = useState<'writings' | 'favorites'>('writings');
  React.useEffect(() => { setActiveSubTab('writings'); setIsEditingBio(false); }, [user.id]);
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [bioText, setBioText] = useState(user.bio);
  const [selectedGenre, setSelectedGenre] = useState(GENRES[0]);
  const [isBannerPickerOpen, setIsBannerPickerOpen] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarImageSrc, setAvatarImageSrc] = useState<string | null>(null);
  const [avatarFileName, setAvatarFileName] = useState('avatar.jpg');
  const [avatarCrop, setAvatarCrop] = useState({ x: 0, y: 0 });
  const [avatarZoom, setAvatarZoom] = useState(1);
  const [croppedAvatarPixels, setCroppedAvatarPixels] = useState<Area | null>(null);

  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [bannerImageSrc, setBannerImageSrc] = useState<string | null>(null);
  const [bannerFileName, setBannerFileName] = useState('banner.jpg');
  const [bannerCrop, setBannerCrop] = useState({ x: 0, y: 0 });
  const [bannerZoom, setBannerZoom] = useState(1);
  const [croppedBannerPixels, setCroppedBannerPixels] = useState<Area | null>(null);

  // Suggestion carousel horizontal scroll index tracker to support chevrons
  const [suggestScrollIndex, setSuggestScrollIndex] = useState(0);

  // Report Modal states
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<'account' | 'story'>('account');
  const [reportedStory, setReportedStory] = useState<Story | null>(null);
  const [selectedReportReason, setSelectedReportReason] = useState('Spam');
  const [customReportDetails, setCustomReportDetails] = useState('');
  const [activeUserListModal, setActiveUserListModal] = useState<
  | 'followers'
  | 'following'
  | 'friends'
  | 'mentions'
  | 'private_followers'
  | 'private_following'
  | null
>(null);

  // Local toggles and editable parameters for TikTok settings
  const [activeSettingsTab, setActiveSettingsTab] = useState<'account' | 'privacy' | 'reading' | 'write' | 'notifications' | 'security' | 'about'>('account');
  const [selectedSettingsSection, setSelectedSettingsSection] = useState<'account' | 'privacy' | 'reading' | 'write' | 'notifications' | 'security' | 'about' | null>(null);
  const [localEmail, setLocalEmail] = useState(currentUser.email);
  const [localUsername, setLocalUsername] = useState(currentUser.username);
  const [localBio, setLocalBio] = useState(currentUser.bio || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  // Changement d'e-mail : le serveur exige un code OTP envoyé à la NOUVELLE
  // adresse (preuve de propriété). Étape 1 : envoi du code ; étape 2 : saisie.
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState('');

  // Détection de modifications sur les champs d'identité (pseudo, bio, e-mail).
  const usernameChanged = localUsername.trim() !== currentUser.username && localUsername.trim().length > 0;
  const bioChanged = localBio !== (currentUser.bio || '');
  const emailChanged = localEmail.trim().toLowerCase() !== (currentUser.email || '').toLowerCase();
  const profileDirty = usernameChanged || bioChanged || emailChanged;

  // Délais de modification (mêmes valeurs que le serveur — source de vérité).
  // Les administrateurs en sont exemptés, comme côté backend (!isAdmin).
  const isAdmin = currentUser.role === 'Administrateur';
  const lockedUntil = (changedAt: string | null | undefined, days: number): Date | null => {
    if (isAdmin || !changedAt) return null;
    const next = new Date(new Date(changedAt).getTime() + days * 86_400_000);
    return next > new Date() ? next : null;
  };
  const usernameLockedUntil = lockedUntil(currentUser.usernameChangedAt, 30);
  const emailLockedUntil = lockedUntil(currentUser.emailChangedAt, 90);
  const fmtDate = (d: Date) => d.toLocaleDateString('fr-FR');

  const handleSaveProfile = async () => {
    if (isSavingProfile || !profileDirty) return; // anti double-clic + rien à sauver
    // Pré-vérification des délais (le serveur revalide de toute façon).
    if (usernameChanged && usernameLockedUntil) {
      setShowStatusToast(`Pseudo modifiable à partir du ${fmtDate(usernameLockedUntil)}.`);
      setTimeout(() => setShowStatusToast(null), 4000);
      return;
    }
    if (emailChanged && emailLockedUntil) {
      setShowStatusToast(`E-mail modifiable à partir du ${fmtDate(emailLockedUntil)}.`);
      setTimeout(() => setShowStatusToast(null), 4000);
      return;
    }
    const fields: Partial<User> = {};
    if (usernameChanged) fields.username = localUsername.trim();
    if (bioChanged) fields.bio = localBio;
    if (emailChanged) {
      const cleanEmail = localEmail.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setShowStatusToast('Adresse e-mail invalide.');
        setTimeout(() => setShowStatusToast(null), 3000);
        return;
      }
      // Étape 1 : envoyer le code de confirmation à la NOUVELLE adresse.
      // (Les administrateurs en sont exemptés côté serveur.)
      if (!isAdmin && !emailOtpSent) {
        setIsSavingProfile(true);
        try {
          const res = await fetch('/api/auth/otp/request', {
            method: 'POST',
            headers: authHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ email: cleanEmail.toLowerCase(), reason: 'email_change' }),
          });
          const payload = await res.json().catch(() => ({}));
          if (!res.ok) {
            setShowStatusToast(payload.error || "Impossible d'envoyer le code de confirmation.");
            setTimeout(() => setShowStatusToast(null), 5000);
            return;
          }
          setEmailOtpSent(true);
          setShowStatusToast(`Code envoyé à ${cleanEmail} — saisis-le pour confirmer.`);
          setTimeout(() => setShowStatusToast(null), 5000);
        } catch {
          setShowStatusToast('Erreur réseau : code de confirmation non envoyé.');
          setTimeout(() => setShowStatusToast(null), 4000);
        } finally {
          setIsSavingProfile(false);
        }
        return;
      }
      // Étape 2 : joindre le code saisi à la sauvegarde.
      if (!isAdmin) {
        if (emailOtpCode.trim().length < 4) {
          setShowStatusToast('Entre le code reçu par e-mail pour confirmer la nouvelle adresse.');
          setTimeout(() => setShowStatusToast(null), 4000);
          return;
        }
        (fields as any).emailOtp = emailOtpCode.trim();
      }
      fields.email = cleanEmail;
    }
    setIsSavingProfile(true);
    try {
      const ok = await onUpdateProfile(fields);
      // onUpdateProfile (App) gère déjà l'alerte d'erreur réseau ; succès → toast.
      if (ok !== false) {
        setEmailOtpSent(false);
        setEmailOtpCode('');
        setShowStatusToast('Modifications enregistrées !');
        setTimeout(() => setShowStatusToast(null), 3000);
      }
    } finally {
      setIsSavingProfile(false);
    }
  };

  const [localPassword, setLocalPassword] = useState('********');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword) {
      alert('Indique ton mot de passe actuel et le nouveau.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      alert('Les mots de passe ne correspondent pas !');
      return;
    }
    if (newPassword.length < 8 || !/[a-zA-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
      alert('Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.');
      return;
    }
    setIsSavingPassword(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        // Auth via token mémoire (en-tête) et/ou cookie httpOnly.
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(payload.error || 'Échec de la mise à jour du mot de passe.');
        return;
      }
      // Le serveur révoque les anciens tokens (déconnexion des autres appareils)
      // et en renvoie un frais pour CETTE session : on le stocke immédiatement.
      if (payload.token) setAuthToken(payload.token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setIsChangingPassword(false);
      setShowStatusToast('Mot de passe sécurisé !');
      setTimeout(() => setShowStatusToast(null), 3000);
    } catch (e) {
      console.error('[PLUME] Erreur changement de mot de passe :', e);
      alert("Une erreur réseau s'est produite. Veuillez réessayer.");
    } finally {
      setIsSavingPassword(false);
    }
  };
  const [showStatusToast, setShowStatusToast] = useState<string | null>(null);

  // Préférences de notification PAR CATÉGORIE (persistées + réellement appliquées
  // dans App : coupe son + bannière + toast pour la catégorie désactivée).
  const [notifCats, setNotifCats] = useState<NotifCategories>(() => getNotifCategories());
  const toggleNotifCat = (k: NotifCategory, v: boolean) => {
    setNotifCats((prev) => { const next = { ...prev, [k]: v }; saveNotifCategories(next); return next; });
  };

  // Sons de notification + autorisation push (PWA / navigateur).
  const [soundCfg, setSoundCfg] = useState<NotifSettings>(() => getNotifSettings());
  const [pushPerm, setPushPerm] = useState<NotificationPermission>(notificationPermission());
  const updateSound = (patch: Partial<NotifSettings>) => {
    setSoundCfg((prev) => { const next = { ...prev, ...patch, types: { ...prev.types, ...(patch.types || {}) } }; saveNotifSettings(next); return next; });
  };
  const toggleSoundType = (k: NotifType, v: boolean) => updateSound({ types: { ...soundCfg.types, [k]: v } });
  const enablePush = async () => {
    const p = await requestNotificationPermission();
    setPushPerm(p);
    if (p !== 'granted') return;
    ensureWebPush().catch(() => {});
    // Honnêteté : sur le web/PWA, l'envoi a distance (app fermee) exige une cle
    // VAPID cote serveur. Si elle est absente, on previent l'utilisateur au lieu
    // de laisser croire que les push fonctionnent.
    const isNative = !!(window as any).Capacitor?.isNativePlatform?.();
    if (!isNative) {
      try {
        const r = await fetch('/api/push/vapid');
        const d = await r.json().catch(() => ({}));
        if (!d?.key) {
          setShowStatusToast("Alertes activées sur cet appareil, mais l'envoi à distance (app fermée) n'est pas configuré côté serveur.");
          setTimeout(() => setShowStatusToast(null), 5000);
        }
      } catch { /* hors-ligne : on ne dit rien */ }
    }
  };

  // Help topic sending state
  const [helpProblemText, setHelpProblemText] = useState('');
  const [expandedLegalSection, setExpandedLegalSection] = useState<'terms' | 'policy' | 'help' | null>(null);

  const handleSendReport = () => {
    const finalReason = selectedReportReason + (customReportDetails.trim() ? ` - Précisions: ${customReportDetails.trim()}` : '');
    
    if (reportTarget === 'account') {
      fetch(`/api/users/${user.id}/report`, {
        method: 'POST',
        // Auth via token mémoire (en-tête) et/ou cookie httpOnly.
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reason: finalReason })
      })
      .then(async (res) => {
        if (!res.ok) throw new Error('Échec du signalement');
        alert(`Le compte de @${user.username} a été signalé avec succès pour : "${selectedReportReason}". Les curateurs administratifs vont examiner les faits.`);
        setIsReportModalOpen(false);
        setCustomReportDetails('');
      })
      .catch(e => {
        console.error('[PLUME] Erreur lors de l\'envoi du signalement de compte:', e);
        alert("Oups ! Une erreur réseau s'est produite lors de l'enregistrement du signalement.");
      });
    } else if (reportTarget === 'story' && reportedStory) {
      const st = reportedStory;
      fetch(`/api/stories/${st.id}/report`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reason: finalReason }),
      })
        .then(async (res) => {
          if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Échec du signalement');
          alert(`Merci : « ${st.title} » a été signalée pour « ${selectedReportReason} ». L'équipe de modération va l'examiner.`);
          setIsReportModalOpen(false);
          setReportedStory(null);
          setCustomReportDetails('');
        })
        .catch((e) => alert(`Le signalement n'a pas pu être envoyé : ${e.message || 'erreur réseau'}.`));
    }
  };
  
  const [profileBanner, setProfileBanner] = useState(() => {
    // La bannière est persistée côté serveur (visible par tous) ; le localStorage
    // ne sert que de cache d'affichage immédiat.
    return user.banner || getSafeProfileBanner(user.id);
  });

  // Keep state updated, when viewed user or bio changes
  React.useEffect(() => {
    setBioText(user.bio);
    setProfileBanner(user.banner || getSafeProfileBanner(user.id));
  }, [user.id, user.bio, user.banner]);

  // Changement de profil affiché : on referme l'édition de bio et les
  // panneaux ouverts, sinon l'UI d'édition du profil précédent « fuit »
  // sur le nouveau profil (ex : éditer sa bio puis ouvrir un autre profil).
  React.useEffect(() => {
    setIsEditingBio(false);
    setExpandedMenuStoryId(null);
    setSelectedStoryToManage(null);
    setShowAllAchievements(false);
    setActiveSubTab('writings');
  }, [user.id]);

  // State handles for story context menus & modals
  const [expandedMenuStoryId, setExpandedMenuStoryId] = useState<string | null>(null);
  
  // Animation states for opening book cover with 3D flip page turns
  const [animatingStory, setAnimatingStory] = useState<Story | null>(null);
  const [isBookOpening, setIsBookOpening] = useState(false);

  const triggerBookOpenAnimation = (story: Story) => {
    setAnimatingStory(story);
    setIsBookOpening(false);
    // Small delay to trigger 3D perspective rotation
    setTimeout(() => {
      setIsBookOpening(true);
    }, 50);

    // Swap to detail or reading view after the 3D book has elegantly opened
    setTimeout(() => {
      if (story.authorId === currentUser.id) {
        setSelectedStoryToManage(story);
      } else {
        onSelectStory?.(story);
      }
      setAnimatingStory(null);
      setIsBookOpening(false);
    }, 1200);
  };

  const [storyToDelete, setStoryToDelete] = useState<Story | null>(null);
  const [showAllAchievements, setShowAllAchievements] = useState(false);
  // Onglet par défaut selon le rôle : un Auteur ne voit que ses défis d'auteur,
  // un Lecteur que ses défis de lecteur (les onglets sont aussi gatés par rôle).
  const [achievementsTab, setAchievementsTab] = useState<'reader' | 'author'>(
    currentUser.role === 'Auteur' ? 'author' : 'reader'
  );
  const [achievementsSearch, setAchievementsSearch] = useState('');
  // Badge sélectionné pour afficher son énigme (clic sur n'importe quel trophée,
  // y compris les badges cachés qui conservent leur apparence « ??? »).
  const [selectedAchievement, setSelectedAchievement] = useState<Achievement | null>(null);

  // Liste complète des accomplissements de l'utilisateur courant (pour résoudre
  // les titres des trophées mis en vitrine et alimenter le sélecteur).
  const myAchievementsList = useMemo(() => {
    const uStats = statsWithRealAuthorData(getUserStats(currentUser.id, currentUser.role, currentUser.username), realAuthorStats(stories, currentUser.id));
    const ownerAllUnlocked = currentUser.role === 'Administrateur';
    return [
      ...generateReaderAchievements(uStats, currentUser.id, ownerAllUnlocked),
      ...generateAuthorAchievements(uStats, currentUser.id, ownerAllUnlocked),
    ];
  }, [currentUser.id, currentUser.role, currentUser.username, stories]);
  const resolveAchTitle = (id: string | null) => (id ? (myAchievementsList.find((a) => a.id === id)?.title || id) : '');

  // Étagère à 3 trophées mis en avant sur le profil (choisis par l'utilisateur).
  // Source de vérité : le serveur (currentUser.showcase, visible par TOUS les
  // visiteurs et synchronisé entre appareils). Repli localStorage pour l'édition
  // immédiate hors-ligne / migration des anciennes données.
  const showcaseKey = `plume_showcase_${currentUser.id}`;
  const [showcase, setShowcase] = useState<(string | null)[]>(() => {
    const fromServer = currentUser.showcase;
    if (Array.isArray(fromServer) && fromServer.length) {
      return [fromServer[0]?.id || null, fromServer[1]?.id || null, fromServer[2]?.id || null];
    }
    try {
      const raw = localStorage.getItem(showcaseKey);
      const arr = raw ? JSON.parse(raw) : [];
      return [arr[0] || null, arr[1] || null, arr[2] || null];
    } catch { return [null, null, null]; }
  });
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
  // Vitrine des succes : activable / desactivable depuis la confidentialite.
  const showcaseEnabledKey = `plume_showcase_enabled_${currentUser.id}`;
  const [showcaseEnabled, setShowcaseEnabled] = useState<boolean>(() => {
    try { return localStorage.getItem(showcaseEnabledKey) !== '0'; } catch { return true; }
  });
  const toggleShowcaseEnabled = (on: boolean) => {
    setShowcaseEnabled(on);
    try { localStorage.setItem(showcaseEnabledKey, on ? '1' : '0'); } catch { /* ignore */ }
  };
  const setShowcaseSlot = (slot: number, achId: string | null) => {
    setShowcase((prev) => {
      const next = [...prev];
      next[slot] = achId;
      try { localStorage.setItem(showcaseKey, JSON.stringify(next)); } catch { /* ignore */ }
      // Persistance serveur (snapshots {id,title}) → visible par les visiteurs.
      const snapshots = next
        .filter((id): id is string => !!id)
        .map((id) => ({ id, title: resolveAchTitle(id) }));
      onUpdateProfile({ showcase: snapshots });
      return next;
    });
    setPickerSlot(null);
  };

  // Settings Panel States
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Échap ferme la modale du dessus (détail trophée > listes > trophées > paramètres).
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (selectedAchievement) setSelectedAchievement(null);
      else if (activeUserListModal) setActiveUserListModal(null);
      else if (showAllAchievements) setShowAllAchievements(false);
      else if (isSettingsOpen) setIsSettingsOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedAchievement, activeUserListModal, showAllAchievements, isSettingsOpen]);
  // Création d'un mot de passe (comptes créés via Google, sans mot de passe).
  const [newPwd, setNewPwd] = useState('');
  const [newPwdConfirm, setNewPwdConfirm] = useState('');
  const [pwdMsg, setPwdMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pwdBusy, setPwdBusy] = useState(false);
  const handleCreatePassword = async () => {
    setPwdMsg(null);
    if (newPwd.length < 8 || !/[a-zA-Z]/.test(newPwd) || !/\d/.test(newPwd)) {
      setPwdMsg({ type: 'err', text: 'Au moins 8 caractères, dont une lettre et un chiffre.' });
      return;
    }
    if (newPwd !== newPwdConfirm) {
      setPwdMsg({ type: 'err', text: 'Les deux mots de passe ne correspondent pas.' });
      return;
    }
    setPwdBusy(true);
    try {
      const res = await fetch('/api/auth/create-password', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ password: newPwd }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Création impossible.');
      setPwdMsg({ type: 'ok', text: 'Mot de passe créé ! Tu peux désormais te connecter par e-mail.' });
      setNewPwd(''); setNewPwdConfirm('');
      // Le compte a maintenant un mot de passe : on masque la section — mais on
      // DIFFERE le passage `hasPassword:true` de ~2,2 s, sinon la section (gatée
      // sur `hasPassword === false`) se démonte instantanément et le message de
      // succès n'est jamais visible par l'utilisateur.
      setTimeout(() => onUpdateProfile({ hasPassword: true } as any), 2200);
    } catch (e: any) {
      setPwdMsg({ type: 'err', text: e?.message || 'Création impossible.' });
    } finally {
      setPwdBusy(false);
    }
  };
  const [selectedRoleType, setSelectedRoleType] = useState<UserRole>(currentUser.role);
  const [showRoleChangeConfirm, setShowRoleChangeConfirm] = useState(false);
  
  // Custom metadata editor for ProfileView
  const [editingStoryMeta, setEditingStoryMeta] = useState<Story | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editGenre, setEditGenre] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editAmbiance, setEditAmbiance] = useState('');
  const [editFormat, setEditFormat] = useState('');
  const [editAgeRating, setEditAgeRating] = useState<'all' | '12' | '16' | '18'>('all');
  const [editTags, setEditTags] = useState('');

  const handleOpenEditStoryMeta = (story: Story) => {
    setEditingStoryMeta(story);
    setEditTitle(story.title);
    setEditDesc(story.description);
    setEditGenre(story.genre);
    setEditCategory(story.category || 'Roman');
    setEditAmbiance(story.ambiance || 'Mystérieux');
    setEditFormat(story.format || 'Roman Fleuve');
    setEditAgeRating(story.ageRating || 'all');
    setEditTags((story.tags || []).join(', '));
  };

  const handleSaveStoryMetaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStoryMeta || !editTitle.trim() || !editDesc.trim()) return;

    const tagsArray = editTags.split(',').map(t => t.trim()).filter(Boolean);

    onUpdateStory(editingStoryMeta.id, {
      title: editTitle,
      description: editDesc,
      genre: editGenre,
      category: editCategory,
      ambiance: editAmbiance,
      format: editFormat,
      ageRating: editAgeRating,
      tags: tagsArray
    });

    setEditingStoryMeta(null);
  };

  // Library tab filter
  const [libFilter, setLibFilter] = useState<'all' | 'in_progress' | 'completed' | 'favorites' | 'read_later'>('all');

  // Selected story for detail drawer & chapters management
  const [selectedStoryToManage, setSelectedStoryToManage] = useState<Story | null>(null);

  // Chapter editing screen overlay
  const [editingChapterInStory, setEditingChapterInStory] = useState<{ story: Story; chapter: Chapter | null } | null>(null);
  const [chapterTitle, setChapterTitle] = useState('');
  const [chapterContent, setChapterContent] = useState('');

  const handleSaveBio = () => {
    onUpdateProfile({ bio: bioText });
    setIsEditingBio(false);
  };

  const handleAddGenre = () => {
    if (currentUser.favoriteGenres.includes(selectedGenre)) return;
    onUpdateProfile({
      favoriteGenres: [...currentUser.favoriteGenres, selectedGenre]
    });
  };

  const handleRemoveGenre = (genre: string) => {
    onUpdateProfile({
      favoriteGenres: currentUser.favoriteGenres.filter(g => g !== genre)
    });
  };

  const handleSelectBanner = (url: string) => {
    if (!isOwnProfile) {
      return;
    }

    setProfileBanner(url);
    localStorage.setItem(getProfileBannerStorageKey(currentUser.id), url);
    // Persistance serveur : la bannière devient visible par toute la communauté.
    onUpdateProfile({ banner: url });
    setIsBannerPickerOpen(false);
  };

  const handleBannerUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isOwnProfile) {
      return;
    }

    const file = e.target.files?.[0];
    e.target.value = '';

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Veuillez sélectionner une image.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert("L'image ne doit pas dépasser 5 Mo.");
      return;
    }

    const imagePreviewUrl = URL.createObjectURL(file);

    setBannerImageSrc(imagePreviewUrl);
    setBannerFileName(file.name || 'banner.jpg');
    setBannerCrop({ x: 0, y: 0 });
    setBannerZoom(1);
    setCroppedBannerPixels(null);
    setIsBannerPickerOpen(false);
  };

  const handleCancelBannerCrop = () => {
    if (bannerImageSrc) {
      URL.revokeObjectURL(bannerImageSrc);
    }

    setBannerImageSrc(null);
    setBannerFileName('banner.jpg');
    setBannerCrop({ x: 0, y: 0 });
    setBannerZoom(1);
    setCroppedBannerPixels(null);
  };

  const handleConfirmBannerCrop = async () => {
    if (!isOwnProfile) {
      return;
    }

    if (!bannerImageSrc || !croppedBannerPixels) return;

    try {
      setIsUploadingBanner(true);

      const croppedFile = await getCroppedImageFile(
        bannerImageSrc,
        croppedBannerPixels,
        bannerFileName
      );

      const imageUrl = await uploadImageToCloudinary(croppedFile);

      setProfileBanner(imageUrl);
      localStorage.setItem(getProfileBannerStorageKey(currentUser.id), imageUrl);
      // Persistance serveur : la bannière devient visible par toute la communauté.
      onUpdateProfile({ banner: imageUrl });

      setShowStatusToast('Bannière mise à jour avec succès !');
      setTimeout(() => setShowStatusToast(null), 3000);
      handleCancelBannerCrop();
    } catch (error: any) {
      console.error('[PLUME] Erreur upload bannière Cloudinary:', error);
      alert(error?.message || "Impossible d'envoyer la bannière. Réessayez.");
    } finally {
      setIsUploadingBanner(false);
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Veuillez sélectionner une image.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert("L'image ne doit pas dépasser 5 Mo.");
      return;
    }

    const imagePreviewUrl = URL.createObjectURL(file);

    setAvatarImageSrc(imagePreviewUrl);
    setAvatarFileName(file.name || 'avatar.jpg');
    setAvatarCrop({ x: 0, y: 0 });
    setAvatarZoom(1);
    setCroppedAvatarPixels(null);
  };

  const handleCancelAvatarCrop = () => {
    if (avatarImageSrc) {
      URL.revokeObjectURL(avatarImageSrc);
    }

    setAvatarImageSrc(null);
    setAvatarFileName('avatar.jpg');
    setAvatarCrop({ x: 0, y: 0 });
    setAvatarZoom(1);
    setCroppedAvatarPixels(null);
  };

  const handleConfirmAvatarCrop = async () => {
    if (!avatarImageSrc || !croppedAvatarPixels) return;

    try {
      setIsUploadingAvatar(true);

      const croppedFile = await getCroppedImageFile(
        avatarImageSrc,
        croppedAvatarPixels,
        avatarFileName
      );

      const imageUrl = await uploadImageToCloudinary(croppedFile);

      onUpdateProfile({
        avatar: imageUrl,
      });

      setShowStatusToast('Avatar mis à jour avec succès !');
      setTimeout(() => setShowStatusToast(null), 3000);
      handleCancelAvatarCrop();
    } catch (error: any) {
      console.error('[PLUME] Erreur upload avatar Cloudinary:', error);
      alert(error?.message || "Impossible d'envoyer l'image. Réessayez.");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  // Compile personal writings
  const writtenStories = stories.filter(s => s.authorId === user.id);

  // Liste réelle des comptes bloqués par l'utilisateur courant (résolus via allUsers).
  const blockedUserList = (currentUser.blockedUsers || [])
    .map((id) => allUsers.find((u) => u.id === id))
    .filter((u): u is User => !!u);

  // Petit rendu réutilisable de la liste des comptes bloqués (avec « Débloquer »).
  const renderBlockedList = () => (
    blockedUserList.length === 0 ? (
      <p className="text-[9.5px] text-[#8A7A6A] italic">Aucun utilisateur n'est actuellement bloqué.</p>
    ) : (
      <div className="space-y-1.5">
        {blockedUserList.map((u) => (
          <div key={u.id} className="flex items-center justify-between p-2 bg-white dark:bg-[#14100D] rounded-lg border border-[#ECE7F3] dark:border-[#3A2F27]">
            <span className="text-[10px] font-bold text-[#1E1814] dark:text-[#ECE7F3] truncate">@{toHandle(u.username)}</span>
            <button
              onClick={() => onBlockUser?.(u.id, false)}
              className="text-[9px] font-black uppercase tracking-wide text-[#7C3AED] hover:text-[#6A2FCF] px-2 py-1 rounded-lg hover:bg-[#8656E6]/10 shrink-0"
            >
              Débloquer
            </button>
          </div>
        ))}
      </div>
    )
  );

  const renderSingleBook = (story: Story, globalIndex: number, isDraft: boolean) => {
    // Determine context menu position to prevent overflow/clipping on mobile edges
    const colIndex = globalIndex % 3;
    let menuPositionClass = "absolute right-0 top-7 w-44 bg-white dark:bg-[#1B1B26] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl shadow-lg py-1 z-50 animate-fade-in text-left font-sans origin-top-right";
    if (colIndex === 0) {
      menuPositionClass = "absolute left-0 top-7 w-44 bg-white dark:bg-[#1B1B26] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl shadow-lg py-1 z-50 animate-fade-in text-left font-sans origin-top-left";
    } else if (colIndex === 1) {
      menuPositionClass = "absolute left-1/2 -translate-x-1/2 top-7 w-44 bg-white dark:bg-[#1B1B26] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl shadow-lg py-1 z-50 animate-fade-in text-left font-sans origin-top";
    }

    return (
      <div
        key={story.id}
        id={`${isDraft ? 'drf' : 'pub'}-grid-item-${story.id}`}
        onClick={() => triggerBookOpenAnimation(story)}
        className={`relative flex flex-col items-center group cursor-pointer animate-fade-in odd:[&>div:first-child]:-rotate-2 even:[&>div:first-child]:rotate-1 ${
          expandedMenuStoryId === story.id ? 'z-30' : 'z-10'
        }`}
      >
        <div className="relative aspect-[2/3] w-full bg-[#EFE6D6] dark:bg-[#1E1814] rounded-[7px] shrink-0 border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] shadow-[3px_4px_0_rgba(36,26,20,.25)] transition duration-200 group-hover:!rotate-0 group-hover:-translate-y-1.5">
          {/* Main image clipping container */}
          <div className="absolute inset-0 rounded-[6px] overflow-hidden">
            <img 
              src={story.cover} 
              alt={story.title} 
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            {/* Ambient page edges / physical gradients */}
            <div className="absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-black/25 via-white/10 to-transparent pointer-events-none" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#241A14]/40 via-transparent to-transparent pointer-events-none" />
          </div>
          
          {/* Options : gestion pour le propriétaire, signalement pour un visiteur */}
          <div className="absolute top-1.5 right-1.5 z-20">
            <button
              id={`profile-opt-btn-${story.id}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setExpandedMenuStoryId(expandedMenuStoryId === story.id ? null : story.id);
              }}
              className="w-6 h-6 rounded-lg bg-black/60 hover:bg-black/85 text-white flex items-center justify-center transition border border-white/10 backdrop-blur-xs cursor-pointer shadow-sm active:scale-95"
              title={isOwnProfile ? "Options de l'histoire" : "Signaler l'histoire"}
              aria-label={isOwnProfile ? "Options de l'histoire" : "Signaler l'histoire"}
            >
              <MoreVertical className="w-3.5 h-3.5" />
            </button>
            
            {expandedMenuStoryId === story.id && (
              <>
                <div 
                  className="fixed inset-0 z-30" 
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setExpandedMenuStoryId(null);
                  }} 
                />
                <div 
                  className={menuPositionClass}
                  onClick={(e) => e.stopPropagation()}
                >
                  {isOwnProfile ? (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedMenuStoryId(null);
                          handleOpenEditStoryMeta(story);
                        }}
                        className="w-full px-3.5 py-2 text-[10.5px] font-bold text-[#3A2F27] dark:text-[#ECE7F3] hover:bg-[#7C3AED]/10 hover:text-[#7C3AED] dark:hover:bg-[#7C3AED]/15 transition flex items-center gap-2 cursor-pointer"
                      >
                        <Edit className="w-3.5 h-3.5 text-[#8A7A6A]" />
                        <span>Modifier l'histoire</span>
                      </button>
                      
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedMenuStoryId(null);
                          triggerBookOpenAnimation(story);
                        }}
                        className="w-full px-3.5 py-2 text-[10.5px] font-bold text-[#3A2F27] dark:text-[#ECE7F3] hover:bg-[#7C3AED]/10 hover:text-[#7C3AED] dark:hover:bg-[#7C3AED]/15 transition flex items-center gap-2 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#8A7A6A]" />
                        <span>Continuer l'écriture</span>
                      </button>
                      
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedMenuStoryId(null);
                          const nextStatus = story.status === 'Publié' ? 'Brouillon' : 'Publié';
                          onUpdateStory(story.id, { status: nextStatus });
                        }}
                        className="w-full px-3.5 py-2 text-[10.5px] font-bold text-[#3A2F27] dark:text-[#ECE7F3] hover:bg-[#7C3AED]/10 hover:text-[#7C3AED] dark:hover:bg-[#7C3AED]/15 transition flex items-center gap-2 cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5 text-[#8A7A6A]" />
                        <span>{story.status === 'Publié' ? "Dépublier l'histoire" : "Publier l'histoire"}</span>
                      </button>
                      
                      <div className="border-t border-[#F5F2FD] dark:border-[#3A2F27] my-1" />
                      
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedMenuStoryId(null);
                          // Réglage « Confirmation avant suppression » réellement appliqué :
                          // si désactivé, on supprime directement, sinon on ouvre la modale.
                          if (currentUser.confirmDeleteStory === false) {
                            onDeleteStory(story.id);
                          } else {
                            setStoryToDelete(story);
                          }
                        }}
                        className="w-full px-3.5 py-2 text-[10.5px] font-black text-red-600 hover:bg-red-500/10 transition flex items-center gap-2 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-red-500" />
                        <span>Supprimer l'histoire</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedMenuStoryId(null);
                          triggerBookOpenAnimation(story);
                        }}
                        className="w-full px-3.5 py-2 text-[10.5px] font-bold text-[#3A2F27] dark:text-[#ECE7F3] hover:bg-[#7C3AED]/10 hover:text-[#7C3AED] dark:hover:bg-[#7C3AED]/15 transition flex items-center gap-2 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-[#8656E6]" />
                        <span>Lire l'histoire</span>
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedMenuStoryId(null);
                          setReportTarget('story');
                          setReportedStory(story);
                          setIsReportModalOpen(true);
                        }}
                        className="w-full px-3.5 py-2 text-[10.5px] font-black text-red-600 hover:bg-red-500/10 transition flex items-center gap-2 cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
                        <span>Signaler l'histoire</span>
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Story Metadata Title Footer & labels */}
        <div className="mt-2 text-center w-full min-w-0 font-sans">
          <p className="text-sm font-serif font-bold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] truncate leading-tight group-hover:text-[#7C3AED] dark:group-hover:text-[#B9A2F1] transition">
            {story.title}
          </p>
          
          {isDraft ? (
            <div className="flex items-center justify-center space-x-1 text-[8px] font-mono text-[#8A7A6A] dark:text-[#6B5A48] mt-1">
              <span className="bg-[#ECE7F3] dark:bg-[#14100D] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">Brouillon</span>
            </div>
          ) : (
            <div className="flex items-center justify-center space-x-1.5 text-[8px] font-mono text-[#6B5A48] dark:text-[#6B5A48] mt-1">
              <span className="flex items-center">
                <Eye className="w-2.5 h-2.5 mr-0.5" />
                {story.views}
              </span>
              <span>•</span>
              <span className="flex items-center">
                <Heart className="w-2.5 h-2.5 text-[#8656E6] fill-[#8656E6] mr-0.5" />
                {story.likes}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderStoriesGrid = (filteredStories: Story[], isDraft: boolean) => {
    const showBookshelf = writtenStories.length > 7;

    if (showBookshelf) {
      // Chunk filtered stories into rows of 3 to render physical library shelves
      const rows: Story[][] = [];
      for (let i = 0; i < filteredStories.length; i += 3) {
        rows.push(filteredStories.slice(i, i + 3));
      }

      return (
        <div className="flex flex-col gap-y-12 w-full pt-4 pb-6 px-1.5">
          {rows.map((rowStories, rowIndex) => (
            <div key={rowIndex} className="relative w-full">
              {/* Shelf row content */}
              <div className="grid grid-cols-3 gap-x-4 px-2 relative z-10">
                {rowStories.map((story, indexInRow) => {
                  const globalIndex = rowIndex * 3 + indexInRow;
                  return renderSingleBook(story, globalIndex, isDraft);
                })}
              </div>
              
              {/* Wood Shelf element centered nicely under the books base */}
              <div className="absolute bottom-[-11px] left-0 right-0 h-3.5 bg-[#241A14] dark:bg-[#3A2F27] rounded-sm shadow-[0_4px_0_rgba(36,26,20,.18)] z-0">
                {/* Fine wood accent highlight */}
                <div className="absolute inset-x-0 top-0 h-[2px] bg-white/20 dark:bg-white/5" />
                {/* Under depth shadow within the shelf */}
                <div className="absolute inset-x-0 bottom-0 h-1 bg-black/20" />
              </div>
              {/* Drop ambient shadow underneath the shelf */}
              
            </div>
          ))}
        </div>
      );
    } else {
      // Standard layout when there are <= 7 books under management
      return (
        <div className="grid grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-10 relative z-10">
          {filteredStories.map((story, globalIndex) => renderSingleBook(story, globalIndex, isDraft))}
        </div>
      );
    }
  };

  // Total likes & views across all written stories
  const totalLikes = writtenStories.reduce((acc, curr) => acc + curr.likes, 0);
  const totalViews = writtenStories.reduce((acc, curr) => acc + curr.views, 0);
  const totalReads = writtenStories.reduce((acc, curr) => acc + curr.reads, 0);

  // POPULARITE PLUME — reservee aux AUTEURS. Calee sur les LECTURES, les
  // MENTIONS (j'aime recus) et les ABONNES ; le niveau (0 a 7) exige les trois
  // seuils, la barre de progression est ponderee (40/25/35). Les comptes
  // lecteurs n'ont pas de popularite Plume.
  const isAuthorProfile = user.role === 'Auteur' || user.role === 'Administrateur';
  const plumePopularity = computePlumePopularity(totalReads, totalLikes, user.followers?.length || 0);
  // Visible pour un auteur : toujours sur son propre profil, sinon seulement si
  // l'auteur ne l'a pas masquee (showPlumePopularity, activee par defaut).
  const canSeePlumePopularity = isAuthorProfile && (isOwnProfile || (user.showPlumePopularity ?? true));

  // Amis = abonnement MUTUEL (cohérent quel que soit le point de vue). Sur son
  // propre profil, on y ajoute aussi les amitiés explicites (demandes acceptées)
  // renvoyées par le serveur. Avant : le profil perso n'utilisait QUE les
  // amitiés explicites → un follow mutuel apparaissait « ami » sur le profil de
  // l'autre mais pas sur le sien.
  const followersList = user.followers || [];
  const followingList = user.following || [];
  const mutualFollow = followingList.filter(id => followersList.includes(id));
  const friendsList = isOwnProfile && friendIds
    ? Array.from(new Set([...mutualFollow, ...friendIds]))
    : mutualFollow;
  const friendsCount = friendsList.length;

  // Privacy rules for public visibility of stats categories
  const canSeeFollowing = isOwnProfile || !!user.showFollowing;
  const canSeeFollowers = isOwnProfile || !!user.showFollowers;
  const canSeeFriends = isOwnProfile || !!user.showFriends;
  const canSeeMentions = isOwnProfile || !!user.showMentions;
  // Palmarès & niveaux : visibles par soi-même, ou si l'utilisateur l'autorise
  // (showPalmares, activé par défaut). Réglable dans la confidentialité.
  const canSeePalmares = isOwnProfile || (user.showPalmares ?? true);

  // Filtered Library Stories
  const getLibraryStories = () => {
    switch (libFilter) {
      case 'in_progress':
        return stories.filter(s => currentlyReading.includes(s.id));
      case 'completed':
        return stories.filter(s => completedStories.includes(s.id));
      case 'favorites':
        return stories.filter(s => favorites.includes(s.id));
      case 'read_later':
        return stories.filter(s => readLater.includes(s.id));
      default:
        // Union of all library aspects
        return stories.filter(s => 
          favorites.includes(s.id) || 
          currentlyReading.includes(s.id) || 
          completedStories.includes(s.id) || 
          readLater.includes(s.id)
        );
    }
  };

  const libraryStories = getLibraryStories();

  // Toggle book state Publié vs Brouillon
  const handleToggleStoryPublish = (story: Story) => {
    const isCurrentlyPublished = story.status === 'Publié';
    const nextStatus = isCurrentlyPublished ? 'Brouillon' : 'Publié';
    onUpdateStory(story.id, {
      status: nextStatus
    });
    // Sync local selected object representation
    setSelectedStoryToManage({
      ...story,
      status: nextStatus
    });
  };

  // Turn chapter form draft into reality
  const handleOpenChapterEditor = (story: Story, chapterToEdit: Chapter | null) => {
    setEditingChapterInStory({ story, chapter: chapterToEdit });
    setChapterTitle(chapterToEdit ? chapterToEdit.title : `Chapitre ${story.chapters.length + 1} : `);
    setChapterContent(chapterToEdit ? htmlToPlainText(chapterToEdit.content) : '');
  };

  const handleSaveChapter = () => {
    if (!editingChapterInStory || !chapterTitle.trim() || !chapterContent.trim()) return;

    const { story, chapter } = editingChapterInStory;

    if (chapter) {
      onUpdateChapter(story.id, chapter.id, {
        title: chapterTitle,
        content: chapterContent
      });

      if (selectedStoryToManage && selectedStoryToManage.id === story.id) {
        setSelectedStoryToManage({
          ...selectedStoryToManage,
          chapters: selectedStoryToManage.chapters.map(ch => 
            ch.id === chapter.id ? { ...ch, title: chapterTitle, content: chapterContent } : ch
          )
        });
      }
    } else {
      const newChId = `chapter_${Date.now()}`;
      const newCh: Chapter = {
        id: newChId,
        title: chapterTitle,
        content: chapterContent,
        isPublished: true,
        publishDate: new Date().toISOString(),
        views: 0,
        reads: 0
      };

      onAddChapter(story.id, newCh);

      if (selectedStoryToManage && selectedStoryToManage.id === story.id) {
        setSelectedStoryToManage({
          ...selectedStoryToManage,
          chapters: [...selectedStoryToManage.chapters, newCh]
        });
      }
    }

    setEditingChapterInStory(null);
  };

  const getAge = (dateStr?: string) => {
    if (!dateStr) return null;
    const birth = new Date(dateStr);
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
      age--;
    }
    return age;
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-2 pb-32 space-y-4 animate-fade-in text-left relative min-h-screen">
      
      {avatarImageSrc && (
        <div className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 font-sans">
          <div className="w-full max-w-md bg-[#FAF8FD] dark:bg-[#14100D] rounded-[22px] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none overflow-hidden animate-scale-up">
            <div className="px-5 py-4 border-b border-[#ECE7F3] dark:border-[#3A2F27]">
              <h3 className="font-serif font-bold text-xl tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA]">
                Rogner l'avatar
              </h3>
              <p className="text-[10px] text-[#8A7A6A] mt-1">
                Déplacez l'image et ajustez le zoom avant de valider.
              </p>
            </div>

            <div className="relative h-80 bg-black">
              <Cropper
                image={avatarImageSrc}
                crop={avatarCrop}
                zoom={avatarZoom}
                aspect={1}
                cropShape="round"
                showGrid={false}
                onCropChange={setAvatarCrop}
                onZoomChange={setAvatarZoom}
                onCropComplete={(_, croppedAreaPixels) => setCroppedAvatarPixels(croppedAreaPixels)}
              />
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-wider text-[#8A7A6A]">
                  Zoom
                </label>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.1}
                  value={avatarZoom}
                  onChange={(e) => setAvatarZoom(Number(e.target.value))}
                  className="w-full accent-[#7C3AED]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleCancelAvatarCrop}
                  disabled={isUploadingAvatar}
                  className="min-h-[44px] rounded-full bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA] text-sm font-bold hover:bg-[#EFE6D6] transition disabled:opacity-50"
                >
                  Annuler
                </button>

                <button
                  type="button"
                  onClick={handleConfirmAvatarCrop}
                  disabled={isUploadingAvatar}
                  className="min-h-[44px] rounded-full bg-[#9B78EA] border-[1.5px] border-[#ECE7F3] text-[#241A14] text-sm font-extrabold transition hover:brightness-105 disabled:opacity-50"
                >
                  {isUploadingAvatar ? 'Envoi...' : 'Valider'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {bannerImageSrc && createPortal(
        <div className="fixed inset-0 z-[2147483000] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 font-sans overflow-y-auto">
          <div className="w-full max-w-xl bg-[#FAF8FD] dark:bg-[#14100D] rounded-[22px] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none overflow-hidden animate-scale-up">
            <div className="px-5 py-4 border-b border-[#ECE7F3] dark:border-[#3A2F27]">
              <h3 className="font-serif font-bold text-xl tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA]">
                Rogner la bannière
              </h3>
              <p className="text-[10px] text-[#8A7A6A] mt-1">
                Déplacez l'image et ajustez le zoom pour obtenir une bannière horizontale.
              </p>
            </div>

            <div className="relative h-72 bg-black">
              <Cropper
                image={bannerImageSrc}
                crop={bannerCrop}
                zoom={bannerZoom}
                aspect={16 / 5}
                cropShape="rect"
                showGrid={true}
                onCropChange={setBannerCrop}
                onZoomChange={setBannerZoom}
                onCropComplete={(_, croppedAreaPixels) => setCroppedBannerPixels(croppedAreaPixels)}
              />
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-wider text-[#8A7A6A]">
                  Zoom
                </label>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.1}
                  value={bannerZoom}
                  onChange={(e) => setBannerZoom(Number(e.target.value))}
                  className="w-full accent-[#7C3AED]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleCancelBannerCrop}
                  disabled={isUploadingBanner}
                  className="min-h-[44px] rounded-full bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA] text-sm font-bold hover:bg-[#EFE6D6] transition disabled:opacity-50"
                >
                  Annuler
                </button>

                <button
                  type="button"
                  onClick={handleConfirmBannerCrop}
                  disabled={isUploadingBanner}
                  className="min-h-[44px] rounded-full bg-[#9B78EA] border-[1.5px] border-[#ECE7F3] text-[#241A14] text-sm font-extrabold transition hover:brightness-105 disabled:opacity-50"
                >
                  {isUploadingBanner ? 'Envoi...' : 'Valider'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 1. EDITABLE PROFILE BANNER */}
      <div className="relative h-40 sm:h-56 rounded-[22px] overflow-hidden select-none group border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none">
        <img 
          src={profileBanner} 
          alt="Bannière du profil"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-102"
          onError={() => setProfileBanner(BANNER_PRESETS[0])}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#241A14]/60 via-[#241A14]/10 to-transparent" />
        
        {/* Paramètres Button — UNIQUEMENT sur son propre profil. */}
        {isOwnProfile && (
          <button
            id="profile-settings-btn"
            onClick={() => {
              setSelectedRoleType(currentUser.role);
              setIsSettingsOpen(true);
            }}
            className="absolute top-3 right-3 bg-[#FBF7EF] hover:bg-[#EBE4FB] text-[#241A14] rounded-full w-11 h-11 flex items-center justify-center transition cursor-pointer border-[1.5px] border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] active:scale-95 z-20"
            title="Paramètres de profil" aria-label="Paramètres de profil"
          >
            <Settings className="w-4 h-4 text-[#241A14]" />
          </button>
        )}

        {/* Banner selector activator button */}
        {isOwnProfile && (
          <button
            id="banner-picker-toggle"
            aria-label="Changer la bannière"
            onClick={() => setIsBannerPickerOpen(!isBannerPickerOpen)}
            className="absolute top-3 right-16 bg-[#FBF7EF] hover:bg-[#EBE4FB] text-[#241A14] rounded-full h-11 px-3.5 text-xs flex items-center space-x-1.5 transition whitespace-nowrap cursor-pointer border-[1.5px] border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] z-20"
          >
            <ImageIcon className="w-4 h-4 text-[#241A14] shrink-0" />
            <span className="text-xs font-extrabold hidden sm:inline">Changer de Décor</span>
          </button>
        )}

        {isOwnProfile && isBannerPickerOpen && (
          <div className="absolute top-16 left-2 right-2 overflow-x-auto bg-[#FAF8FD] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-3 z-50 flex space-x-2 shadow-[0_2px_12px_rgba(124,58,237,0.08)] animate-fade-in">
            <label
              htmlFor="banner-upload"
              className="w-14 h-14 shrink-0 rounded-xl overflow-hidden border border-dashed border-[#8656E6]/50 hover:border-[#7C3AED] transition hover:scale-105 shadow-sm flex flex-col items-center justify-center cursor-pointer bg-[#8656E6]/5 text-[#7C3AED] dark:text-[#B9A2F1]"
              title="Importer une bannière"
            >
              {isUploadingBanner ? (
                <span className="text-[9px] font-black animate-pulse">...</span>
              ) : (
                <>
                  <ImageIcon className="w-4 h-4" />
                  <span className="text-[7px] font-black uppercase mt-1">Image</span>
                </>
              )}
            </label>

            <input
              id="banner-upload"
              type="file"
              accept="image/*"
              disabled={isUploadingBanner}
              onChange={handleBannerUpload}
              className="hidden"
            />

            {BANNER_PRESETS.map((preset, idx) => (
              <button
                key={preset}
                id={`preset-banner-btn-${idx}`}
                onClick={() => handleSelectBanner(preset)}
                className="w-14 h-14 shrink-0 rounded-xl overflow-hidden border border-[#ECE7F3] hover:border-[#7C3AED] transition hover:scale-105 shadow-sm"
              >
                <img
                  src={preset}
                  alt={`Bannière prédéfinie ${idx + 1}`}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </button>
            ))}
          </div>
        )}

        {/* Badge de rôle — placé en HAUT-gauche : en bas, l'avatar centré (qui
            déborde sur la couverture) le recouvrait à moitié (« Curateur Littér… »). */}
        <div className="absolute top-3 left-3 flex items-center space-x-1.5 bg-[#EBE4FB] text-[#241A14] font-extrabold text-xs px-3 py-1.5 rounded-md -rotate-3 select-none border-[1.5px] border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)]">
          <BookMarked className="w-3.5 h-3.5 text-[#241A14]" />
          <span>{displayRole(user.role)}</span>
        </div>
      </div>

      {/* 2. OVERLAPPING AVATAR HERO COMPOSITION */}
      <div className="relative flex flex-col items-center justify-center text-center gap-3 z-10" style={{ marginTop: -44 }}>
        <div className="relative">
          <ProfileAvatar user={user} className="w-28 h-28 rounded-full border-[3px] border-[#ECE7F3] dark:border-[#F1E8DA] bg-[#EBE4FB] text-[#241A14] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none mx-auto" />

          {isOwnProfile && (
            <>
              <label
                htmlFor="avatar-upload"
                className="absolute bottom-0 right-0 z-20 w-10 h-10 rounded-full bg-[#9B78EA] hover:brightness-105 text-[#241A14] flex items-center justify-center cursor-pointer border-[1.5px] border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] transition"
                title="Changer l'avatar"
              >
                {isUploadingAvatar ? (
                  <span className="text-[9px] font-black animate-pulse">...</span>
                ) : (
                  <ImageIcon className="w-4 h-4" />
                )}
              </label>

              <input
                id="avatar-upload"
                type="file"
                accept="image/*"
                disabled={isUploadingAvatar}
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </>
          )}
        </div>

        {/* Display name, birthday and gender */}
        <div className="flex flex-col items-center">
          <h1 className="text-[30px] sm:text-4xl leading-tight font-serif font-bold tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA] flex flex-wrap items-center gap-1.5 justify-center break-all">
            {user.username}
            {user.isVerified && <VerifiedBadge size="md" />}
          </h1>
          <p className="plume-hand text-xl text-[#6B5A48] dark:text-[#B8A992] -rotate-1 break-all">@{toHandle(user.username)}</p>
          {isOwnProfile && (
            <button id="profile-edit-button" onClick={() => { setSelectedRoleType(currentUser.role); setActiveSettingsTab('account'); setSelectedSettingsSection('account'); setIsSettingsOpen(true); }} className="mt-3 inline-flex items-center gap-2 min-h-[44px] rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#F1E8DA] bg-[#FBF7EF] dark:bg-[#1E1814] px-5 text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none hover:bg-[#EBE4FB] dark:hover:text-[#241A14] transition">
              <Edit className="h-3.5 w-3.5" /> Modifier mon profil
            </button>
          )}
          
          <p className="text-xs text-[#6B5A48] dark:text-[#B8A992] mt-1">
            {currentUser.role === 'Administrateur' && (
              <>
                ID <span className="font-bold text-[#7C3AED] dark:text-[#B9A2F1]">#{String(user.id).slice(-8).toLowerCase()}</span>
                {user.gender && (
                  <span className="mx-2 text-[#D7C9F7] dark:text-[#3A2F27]">•</span>
                )}
              </>
            )}
            {user.gender && (isOwnProfile || (user.showGender ?? true)) && (
              <span className="font-sans font-bold text-[#3A2F27] dark:text-[#D7C9F7] bg-[#F5F2FD] dark:bg-[#14100D] px-2 py-0.5 rounded-md inline-block uppercase text-[8px]">{user.gender}</span>
            )}
          </p>


        </div>

        {/* INTERACTION ACTIONS FOR OTHER PROFILES */}
        {!isOwnProfile && (
          <div className="flex items-center justify-center gap-2.5 w-full max-w-sm mx-auto pt-1.5 select-none font-sans">
            {/* BUTTON 1: SUIVRE / SUIVRE EN RETOUR / AMIS / NE PLUS SUIVRE */}
            {(() => {
              const iFollow = (currentUser.following || []).includes(user.id);
              const theyFollowMe = (user.following || []).includes(currentUser.id);
              const label = iFollow
                ? (theyFollowMe ? 'Amis' : 'Ne plus suivre')
                : (theyFollowMe ? 'Suivre en retour' : 'Suivre');
              return (
                <button
                  id={`profile-follow-action-${user.id}`}
                  onClick={() => onFollowAuthor?.(user.id)}
                  className={`flex-1 min-h-[44px] py-2.5 px-3 rounded-full border-[1.5px] border-[#ECE7F3] text-sm font-extrabold whitespace-nowrap transition-all duration-200 cursor-pointer flex items-center justify-center space-x-1.5 shadow ${
                    iFollow
                      ? (theyFollowMe
                          ? 'bg-[#7C3AED] text-white hover:bg-[#6A2FCF]'
                          : 'bg-[#1E1814] dark:bg-[#ECE7F3] text-white dark:text-[#14100D] hover:bg-[#14100D]')
                      : 'bg-[#7C3AED] hover:bg-[#6A2FCF] text-white hover:scale-[1.02] active:scale-95'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })()}

            {/* BUTTON 2: MESSAGE */}
            <button
              id={`profile-message-action-${user.id}`}
              onClick={() => onOpenDiscussion?.(user.id)}
              className="flex-1 min-h-[44px] py-2.5 px-3 bg-[#FBF7EF] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] hover:bg-[#EBE4FB] dark:hover:text-[#241A14] rounded-full text-sm font-extrabold whitespace-nowrap transition duration-200 cursor-pointer flex items-center justify-center space-x-1.5 shadow-sm"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Message</span>
            </button>

            {/* BUTTON 3: SIGNALER */}
            <button
              id={`profile-report-toggle-${user.id}`}
              onClick={() => {
                setReportTarget('account');
                setIsReportModalOpen(true);
              }}
              className="min-h-[44px] min-w-[44px] py-2.5 px-3 bg-[#FBF7EF] dark:bg-[#1E1814] text-red-700 dark:text-red-400 hover:bg-red-500/10 border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-full text-xs font-black transition duration-200 cursor-pointer flex items-center justify-center"
              title="Signaler ce profil"
            >
              <ShieldAlert className="w-4 h-4" />
            </button>

            {/* BUTTON 4: BLOQUER / DÉBLOQUER */}
            {(() => {
              const isBlocked = (currentUser.blockedUsers || []).includes(user.id);
              return (
                <button
                  id={`profile-block-toggle-${user.id}`}
                  onClick={() => {
                    if (isBlocked) {
                      onBlockUser?.(user.id, false);
                      setShowStatusToast(`@${user.username} débloqué.`);
                    } else {
                      if (!window.confirm(`Bloquer @${user.username} ? Tu ne verras plus son contenu et vos échanges seront coupés.`)) return;
                      onBlockUser?.(user.id, true);
                      setShowStatusToast(`@${user.username} bloqué.`);
                    }
                    setTimeout(() => setShowStatusToast(null), 2500);
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-black transition duration-200 cursor-pointer flex items-center justify-center border ${
                    isBlocked
                      ? 'bg-[#1E1814] dark:bg-[#ECE7F3] text-white dark:text-[#14100D] border-[#3A2F27] dark:border-[#D7C9F7]'
                      : 'bg-[#6B5A48]/10 text-[#4A3B2F] dark:text-[#D7C9F7] hover:bg-[#6B5A48]/20 border-[#6B5A48]/20 hover:border-[#6B5A48]/40'
                  }`}
                  title={isBlocked ? 'Débloquer ce profil' : 'Bloquer ce profil'}
                >
                  <Lock className="w-4 h-4" />
                </button>
              );
            })()}
          </div>
        )}

        {/* 3. LITERARY CABINET STATS GRID (Four compact columns on one row: Suivis | Abonnés | Amis | Mentions) */}
        <div className="flex items-center justify-around py-2.5 w-full bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] px-1.5 sm:px-3 select-none flex-nowrap overflow-hidden">
          {/* Suivis */}
          <button
            id={`profile-stat-following-${user.id}`}
            onClick={() => setActiveUserListModal('following')}
            className="flex-1 min-h-[44px] flex flex-col items-center justify-center p-1 sm:p-2 rounded-2xl hover:bg-[#EBE4FB]/40 dark:hover:bg-[#EBE4FB]/10 transition cursor-pointer group min-w-0"
          >
            <span className="font-serif text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] leading-tight transition truncate">
              {canSeeFollowing ? (user.following?.length ?? 0) : <Lock className="w-3 h-3 text-[#8A7A6A] dark:text-[#6B5A48] inline-block mb-0.5" />}
            </span>
            <span className="text-[#6B5A48] dark:text-[#B8A992] text-xs font-semibold mt-0.5 truncate">Suivis</span>
          </button>

          <div className="border-r-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] h-7 my-auto shrink-0" />

          {/* Abonnés */}
          <button
            id={`profile-stat-followers-${user.id}`}
            onClick={() => setActiveUserListModal('followers')}
            className="flex-1 min-h-[44px] flex flex-col items-center justify-center p-1 sm:p-2 rounded-2xl hover:bg-[#EBE4FB]/40 dark:hover:bg-[#EBE4FB]/10 transition cursor-pointer group min-w-0"
          >
            <span className="font-serif text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] leading-tight transition truncate">
              {canSeeFollowers ? (user.followers?.length || 0) : <Lock className="w-3 h-3 text-[#8A7A6A] dark:text-[#6B5A48] inline-block mb-0.5" />}
            </span>
            <span className="text-[#6B5A48] dark:text-[#B8A992] text-xs font-semibold mt-0.5 truncate">Abonnés</span>
          </button>

          <div className="border-r-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] h-7 my-auto shrink-0" />

          {/* Amis */}
          <button
            id={`profile-stat-friends-${user.id}`}
            onClick={() => setActiveUserListModal('friends')}
            className="flex-1 min-h-[44px] flex flex-col items-center justify-center p-1 sm:p-2 rounded-2xl hover:bg-[#EBE4FB]/40 dark:hover:bg-[#EBE4FB]/10 transition cursor-pointer group min-w-0"
          >
            <span className="font-serif text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] leading-tight transition truncate">
              {canSeeFriends ? friendsCount : <Lock className="w-3 h-3 text-[#8A7A6A] dark:text-[#6B5A48] inline-block mb-0.5" />}
            </span>
            <span className="text-[#6B5A48] dark:text-[#B8A992] text-xs font-semibold mt-0.5 truncate">Amis</span>
          </button>

          <div className="border-r-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] h-7 my-auto shrink-0" />

          {/* Mentions */}
          <button
            id={`profile-stat-mentions-${user.id}`}
            onClick={() => setActiveUserListModal('mentions')}
            className="flex-1 min-h-[44px] flex flex-col items-center justify-center p-1 sm:p-2 rounded-2xl hover:bg-[#EBE4FB]/40 dark:hover:bg-[#EBE4FB]/10 transition cursor-pointer group min-w-0"
          >
            <span className="font-serif text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] leading-tight transition truncate">
              {canSeeMentions ? totalLikes : <Lock className="w-3 h-3 text-[#8A7A6A] dark:text-[#6B5A48] inline-block mb-0.5" />}
            </span>
            <span className="text-[#6B5A48] dark:text-[#B8A992] text-xs font-semibold mt-0.5 truncate">J'aime</span>
          </button>
        </div>

        {/* 4. BIOGRAPHY PARCHMENT BOX */}
        <div className="relative w-full px-2 text-left space-y-2">
          <div className="absolute top-0 right-1">
            {isOwnProfile && !isEditingBio && (
              <button
                id="tiktok-modifier-profil-btn"
                onClick={() => {
                  setBioText(user.bio);
                  setIsEditingBio(true);
                }}
                className="min-h-[36px] px-3 bg-[#FBF7EF] hover:bg-[#EBE4FB] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] dark:hover:text-[#241A14] rounded-full text-xs font-bold transition cursor-pointer flex items-center gap-1 border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27]"
              >
                <Edit className="w-3 h-3" />
                Modifier
              </button>
            )}
          </div>


          {!isEditingBio ? (
            <p className="text-[15px] text-[#241A14] dark:text-[#F1E8DA] italic font-serif leading-relaxed pr-24 border-l-[3px] border-[#9B78EA] pl-3">
              {user.bio || "Un univers à découvrir, une histoire à partager."}
            </p>
          ) : (
            <div className="space-y-4 pt-1 rounded-[20px] p-3 bg-[#EFE6D6] dark:bg-[#1E1814] border-[1.5px] border-[#CDBFAE] dark:border-[#3A2F27]">
              <textarea
                id="tiktok-bio-textarea"
                value={bioText}
                onChange={(e) => setBioText(e.target.value)}
                rows={3}
                placeholder="Parle de ce que tu aimes lire et écrire..."
                className="w-full bg-[#FBF7EF] dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] text-sm rounded-[14px] p-3 focus:outline-none focus:ring-2 focus:ring-[#7C3AED] text-[#241A14] dark:text-[#F1E8DA]"
              />
              
              <div className="space-y-2 pt-1">
                <label className="block font-serif text-base font-bold text-[#241A14] dark:text-[#F1E8DA]">Mes Genres de prédilection</label>
                <div className="flex flex-wrap gap-1 bg-white dark:bg-[#1E1814] p-2 rounded-xl border border-[#ECE7F3] dark:border-[#3A2F27]">
                  {currentUser.favoriteGenres.length === 0 && (
                    <span className="text-[10px] text-[#8A7A6A] italic">Aucun genre à l'affiche.</span>
                  )}
                  {currentUser.favoriteGenres.map(g => (
                    <span key={g} className="px-2 py-0.5 rounded bg-[#8656E6]/10 text-[#5626A8] dark:text-[#B9A2F1] text-[9px] font-bold border border-[#8656E6]/10 flex items-center space-x-1">
                      <span>{g}</span>
                      <button
                        id={`remove-fav-genre-${g.replace(/\s+/g, '-')}`}
                        onClick={() => handleRemoveGenre(g)}
                        className="text-red-400 hover:text-red-500 font-bold px-0.5 animate-pulse"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>

                <div className="flex items-center space-x-1.5 pt-1">
                  <select
                    id="genre-picker-profile"
                    value={selectedGenre}
                    onChange={(e) => setSelectedGenre(e.target.value)}
                    className="bg-white dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] text-[10px] rounded px-2.5 py-1 focus:outline-none text-[#1E1814] dark:text-[#F5F2FD]"
                  >
                    {GENRES.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <button
                    id="add-genre-btn"
                    onClick={handleAddGenre}
                    className="bg-[#7C3AED] hover:bg-[#5626A8] text-white rounded px-3 py-1 text-[10px] font-bold transform transition active:scale-95 cursor-pointer"
                  >
                    Ajouter
                  </button>
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-[#ECE7F3]/50 dark:border-[#3A2F27]">
                <button
                  id="cancel-bio-btn"
                  onClick={() => {
                    setBioText(user.bio);
                    setIsEditingBio(false);
                  }}
                  className="px-3 py-1 bg-[#F5F2FD] dark:bg-[#14100D] text-[#3A2F27] text-[10px] rounded-lg font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  id="save-bio-btn"
                  onClick={handleSaveBio}
                  className="px-4 py-1 bg-[#7C3AED] hover:bg-[#6A2FCF] text-white text-[10px] rounded-lg font-bold transition cursor-pointer"
                >
                  Sauvegarder
                </button>
              </div>
            </div>
          )}

          {!isEditingBio && (user.favoriteGenres || []).length > 0 && (
            <div className="flex flex-wrap gap-1.5 font-sans">
              {(user.favoriteGenres || []).map(g => (
                <span key={g} className="inline-flex items-center gap-1.5 text-[11px] bg-[#8656E6]/10 text-[#6A2FCF] dark:text-[#B9A2F1] border border-[#8656E6]/15 px-2.5 py-1 rounded-full">
                  <Tag className="w-3 h-3" />{g}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <ProfileReadingSharing key={user.id} user={user} isOwnProfile={isOwnProfile} onUpdateProfile={onUpdateProfile} onManage={() => {
        setActiveSettingsTab('privacy'); setSelectedSettingsSection('privacy'); setIsSettingsOpen(true);
      }} />

      {canSeePalmares && <section aria-label={isOwnProfile ? "Mon parcours" : "Son parcours"} className="rounded-[22px] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FBF7EF] dark:bg-[#1E1814] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none p-4 sm:p-5 space-y-4">
        <h2 className="flex items-center gap-2 font-serif text-2xl font-bold tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]"><BarChart3 className="w-5 h-5 text-[#9B78EA]" />{isOwnProfile ? 'Mon parcours' : 'Son parcours'}</h2>

      {/* NIVEAUX (XP) — deux jauges séparées Lecteur / Auteur, selon le rôle */}
      {canSeePalmares && (() => {
        const showReaderLvl = user.role !== 'Auteur';
        const showAuthorLvl = user.role !== 'Lecteur';
        const rp = levelProgress(user.readerXp || 0);
        const ap = levelProgress(user.authorXp || 0);
        const Gauge = (p: ReturnType<typeof levelProgress>, label: string, accent: string) => (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="flex flex-wrap items-center gap-1 text-sm font-bold text-[#241A14] dark:text-[#F1E8DA]">
                <span>Niveau {p.level}</span> · {label} · <span className="font-serif italic font-semibold text-[#6B5A48] dark:text-[#B8A992]">{p.title}</span>
              </span>
              <span className="text-xs font-semibold shrink-0 text-[#6B5A48] dark:text-[#B8A992]">{p.inLevel}/{p.levelSpan} XP</span>
            </div>
            <div role="progressbar" aria-label={`Progression ${label}`} aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100} className="h-3.5 w-full rounded-full bg-[#EFE6D6] dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] overflow-hidden">
              <div className={`h-full rounded-full ${accent} transition-all`} style={{ width: `${p.percent}%` }} />
            </div>
            <p className="plume-hand text-lg leading-none text-[#6B5A48] dark:text-[#B8A992]">Encore {p.nextLevelXp - p.xp} XP avant le niveau {p.level + 1}.</p>
          </div>
        );
        return (
          <div className="space-y-3 font-sans text-left">
            {showReaderLvl && Gauge(rp, 'Lecteur', 'bg-[#EBE4FB]')}
            {showAuthorLvl && Gauge(ap, 'Auteur', 'bg-[#EBE4FB]')}
          </div>
        );
      })()}

      <div className="grid grid-cols-3 gap-2" aria-label="Trophées à la une">
        {[0, 1, 2].map(slot => {
          const snapshot = isOwnProfile && showcaseEnabled
            ? myAchievementsList.find(a => a.id === showcase[slot] && a.isUnlocked)
            : !isOwnProfile ? user.showcase?.[slot] : null;
          const pickable = isOwnProfile && showcaseEnabled;
          return <button key={slot} type="button" disabled={!pickable}
            // Mon profil : ouvre l'étagère (dans le volet replié) et le choix du trophée.
            onClick={() => { if (!pickable) return; if (parcoursDetailsRef.current) parcoursDetailsRef.current.open = true; setPickerSlot(slot); }}
            className={`rounded-md border-[1.5px] px-2 py-3 min-h-[64px] flex flex-col sm:flex-row items-center gap-1.5 text-center sm:text-left ${slot === 1 ? 'rotate-2' : slot === 0 ? '-rotate-2' : 'rotate-1'} ${pickable ? 'cursor-pointer active:scale-95 transition' : 'cursor-default'} ${snapshot ? 'border-[#ECE7F3] bg-[#EBE4FB] shadow-[0_2px_12px_rgba(124,58,237,0.08)]' : 'border-dashed border-[#CDBFAE] dark:border-[#3A2F27] bg-[#EFE6D6] dark:bg-[#14100D]'}`}>
            <Trophy className={`w-5 h-5 shrink-0 ${snapshot ? 'text-[#241A14]' : 'text-[#8A7A68]'}`} />
            <span className={`text-xs font-extrabold leading-snug ${snapshot ? 'text-[#241A14]' : 'text-[#6B5A48] dark:text-[#B8A992]'}`}>{snapshot?.title || (isOwnProfile ? 'À mettre en avant' : 'À découvrir')}</span>
          </button>;
        })}
      </div>
      <details ref={parcoursDetailsRef} className="group/parcours border-t-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] pt-2">
        <summary className="list-none cursor-pointer flex items-center gap-2 min-h-[44px] text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
          <Trophy className="w-4 h-4 text-[#9B78EA]" /> {isOwnProfile ? 'Voir mes trophées et légendes' : 'Voir ses trophées et légendes'}
          <ChevronRight className="w-4 h-4 ml-auto transition-transform group-open/parcours:rotate-90" />
        </summary>
        <div className="pt-3 space-y-3">
          {isOwnProfile && <button type="button" onClick={() => setShowAllAchievements(true)} className="flex items-center gap-2 rounded-full min-h-[44px] px-4 text-sm font-bold bg-[#FBF7EF] dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#EBE4FB] dark:hover:text-[#241A14] whitespace-nowrap"><Award className="w-4 h-4 shrink-0" />Tous mes trophées<ChevronRight className="w-4 h-4 shrink-0" /></button>}
      {/* LÉGENDES : trophées légendaires/secrets débloqués. En mode `owner` (mon
          profil) l'évaluation serveur se déclenche et célèbre les nouveautés ;
          en mode `public` on n'affiche que les légendes déjà obtenues. */}
      {canSeePalmares && (
        <div className="text-left">
          <LegendaryTrophies
            mode={isOwnProfile ? 'owner' : 'public'}
            userId={isOwnProfile ? undefined : user.id}
            compact
          />
        </div>
      )}

      {/* ÉTAGÈRE À TROPHÉES : 3 succès mis en avant, choisis par l'utilisateur. */}
      {isOwnProfile && showcaseEnabled && (() => {
        const uStats = statsWithRealAuthorData(getUserStats(currentUser.id, currentUser.role, currentUser.username), realAuthorStats(stories, currentUser.id));
        const ownerAllUnlocked = currentUser.role === 'Administrateur';
        const allAch = [
          ...generateReaderAchievements(uStats, currentUser.id, ownerAllUnlocked),
          ...generateAuthorAchievements(uStats, currentUser.id, ownerAllUnlocked),
        ];
        const unlocked = allAch.filter((a) => a.isUnlocked);
        const byId = (id: string | null) => (id ? allAch.find((a) => a.id === id) || null : null);

        return (
          <div className="p-4 rounded-2xl space-y-3 font-sans text-left bg-[#FAF8FD]/70 dark:bg-white/[0.03]">
            <div className="flex justify-between items-center">
              <div className="flex items-center space-x-2">
                <Trophy className="w-4 h-4 text-[#8656E6] shrink-0" />
                <span className="font-bold text-[10px] uppercase tracking-wider text-[#3A2F27] dark:text-[#D7C9F7]">Mes trophées</span>
              </div>
              {isOwnProfile && <span className="text-[9px] text-[#8A7A6A]">Touche un emplacement pour choisir</span>}
            </div>

            {/* Étagère à 3 emplacements */}
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((slot) => {
                const ach = byId(showcase[slot]);
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={!isOwnProfile}
                    onClick={() => isOwnProfile && setPickerSlot(slot)}
                    className={`relative aspect-square rounded-2xl border flex flex-col items-center justify-center p-2 text-center transition ${
                      ach
                        ? 'border-[#9B78EA]/50 bg-[#9B78EA]/15'
                        : 'border-dashed border-[#D7C9F7] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#1E1814]/40'
                    } ${isOwnProfile ? 'active:scale-95' : ''}`}
                  >
                    {ach ? (
                      <>
                        <Trophy className="w-6 h-6 text-[#8656E6] mb-1" />
                        <span className="text-[9px] font-black text-[#1E1814] dark:text-[#F5F2FD] leading-tight line-clamp-2">{ach.title}</span>
                      </>
                    ) : (
                      <span className="text-2xl text-[#D7C9F7] dark:text-[#3A2F27] font-black">+</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Sélecteur de trophée (parmi les succès débloqués). Rendu via un
                PORTAL pour passer AU-DESSUS de la barre de navigation du bas
                (sinon les derniers trophées passaient dessous et n'étaient pas
                cliquables → la sélection ne se sauvegardait pas). */}
            {pickerSlot !== null && createPortal(
              <div className="fixed inset-0 z-[2147483000] bg-black/60 flex items-end sm:items-center justify-center p-3 sm:p-4" onClick={() => setPickerSlot(null)}>
                <div className="w-full max-w-md bg-[#FAF8FD] dark:bg-[#14100D] rounded-3xl overflow-hidden flex flex-col max-h-[80vh] shadow-2xl" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-between p-4 pb-2 shrink-0">
                    <h3 className="font-serif font-bold text-xl tracking-[-0.02em]">Choisir un trophée</h3>
                    {showcase[pickerSlot] && (
                      <button onClick={() => setShowcaseSlot(pickerSlot, null)} className="text-red-500 text-xs font-bold">Retirer</button>
                    )}
                  </div>
                  {unlocked.length === 0 ? (
                    <p className="text-sm text-[#8A7A6A] py-8 px-4 text-center">Aucun trophée débloqué pour le moment. Continue ton aventure !</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-1.5 overflow-y-auto px-4 pt-1" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
                      {unlocked.map((a) => (
                        <button
                          key={a.id}
                          onClick={() => setShowcaseSlot(pickerSlot, a.id)}
                          className="flex items-center gap-2.5 p-2.5 rounded-xl hover:bg-[#8656E6]/10 active:bg-[#8656E6]/15 text-left shrink-0"
                        >
                          <Trophy className="w-4 h-4 text-[#8656E6] shrink-0" />
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-black text-[#14100D] dark:text-white truncate">{a.title}</span>
                            <span className="block text-[10px] text-[#8A7A6A] truncate">{a.realDesc}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>,
              document.body,
            )}
          </div>
        );
      })()}

      {/* Vitrine de trophées d'un AUTRE utilisateur (lecture seule, snapshots serveur). */}
      {!isOwnProfile && Array.isArray(user.showcase) && user.showcase.length > 0 && (
        <div className="p-4 rounded-2xl space-y-3 font-sans text-left bg-[#FAF8FD]/70 dark:bg-white/[0.03]">
          <div className="flex items-center space-x-2">
            <Trophy className="w-4 h-4 text-[#8656E6] shrink-0" />
            <span className="font-bold text-[10px] uppercase tracking-wider text-[#3A2F27] dark:text-[#D7C9F7]">Ses trophées</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((slot) => {
              const ach = user.showcase?.[slot];
              return (
                <div
                  key={slot}
                  className={`relative aspect-square rounded-2xl border flex flex-col items-center justify-center p-2 text-center ${
                    ach
                      ? 'border-[#9B78EA]/50 bg-[#9B78EA]/15'
                      : 'border-dashed border-[#D7C9F7] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#1E1814]/40'
                  }`}
                >
                  {ach ? (
                    <>
                      <Trophy className="w-6 h-6 text-[#8656E6] mb-1" />
                      <span className="text-[9px] font-black text-[#1E1814] dark:text-[#F5F2FD] leading-tight line-clamp-2">{ach.title}</span>
                    </>
                  ) : (
                    <span className="text-2xl text-[#D7C9F7] dark:text-[#3A2F27] font-black">·</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

        {/* LIVRES LUS ET LIVRES ÉCRITS DISPLAY */}
        {(() => {
          // Stats serveur d'abord (exactes pour TOUT profil) ; le localStorage
          // ne connaît que l'activité du visiteur sur CET appareil, donc il ne
          // sert que de repli pour son propre profil.
          const booksReadCount = user.stats?.completedReadCycles
            ?? (isOwnProfile ? getUserStats(user.id, user.role, user.username).completedReadCycles : 0);
          const booksWrittenCount = writtenStories.length;

          const isLecteurAccount = user.role === 'Lecteur';
          const isAuteurAccount = user.role === 'Auteur';
          // Les administrateurs affichent à la fois lectures et écritures.
          const isMixedAccount = user.role === 'Administrateur';

          const displaysRead = (isLecteurAccount || isMixedAccount) && (user.showBooksRead ?? false);
          const displaysWritten = (isAuteurAccount || isMixedAccount) && (user.showBooksWritten ?? false);

          if (!displaysRead && !displaysWritten) return null;

          return (
            <div className="w-full bg-[#FAF8FD] dark:bg-[#14100D] border border-[#8656E6]/10 dark:border-[#5626A8]/15 p-3.5 rounded-2xl text-left space-y-2.5 shadow-xs select-none animate-fade-in">
              <div className="flex items-center space-x-2 text-[10px] font-mono font-black uppercase text-[#6B5A48] dark:text-[#6B5A48] tracking-wider">
                <BookOpen className="w-3.5 h-3.5 text-[#7C3AED] animate-pulse" />
                <span>Activité Littéraire</span>
              </div>

              {(() => {
                const both = displaysRead && displaysWritten;
                // Une seule stat : ligne compacte (label + valeur). Deux stats :
                // tuiles côte à côte. Évite une grande carte vide pour un chiffre.
                const tile = (label: string, value: number) => both ? (
                  <div key={label} className="bg-[#FAF8FD] dark:bg-[#1E1814]/35 border border-[#8656E6]/5 dark:border-[#3A2F27]/60 p-3 rounded-2xl text-center flex flex-col justify-center">
                    <span className="text-[9px] text-[#8A7A6A] dark:text-[#6B5A48] uppercase font-black tracking-widest leading-none">{label}</span>
                    <span className="font-serif text-lg font-black text-[#7C3AED] dark:text-[#9B78EA] mt-1">{value}</span>
                  </div>
                ) : (
                  <div key={label} className="bg-[#FAF8FD] dark:bg-[#1E1814]/35 border border-[#8656E6]/5 dark:border-[#3A2F27]/60 py-2.5 px-3.5 rounded-xl flex items-center justify-between">
                    <span className="text-[10px] text-[#8A7A6A] dark:text-[#6B5A48] uppercase font-black tracking-widest">{label}</span>
                    <span className="font-serif text-xl font-black text-[#7C3AED] dark:text-[#9B78EA] leading-none">{value}</span>
                  </div>
                );
                return (
                  <div className={both ? 'grid grid-cols-2 gap-3' : ''}>
                    {displaysRead && tile('Livres lus', booksReadCount)}
                    {displaysWritten && tile('Livres écrits', booksWrittenCount)}
                  </div>
                );
              })()}
            </div>
          );
        })()}

          {/* POPULARITE PLUME (auteurs uniquement) : niveau + barre de progression
              ponderee vers le palier suivant. Masquable via la confidentialite. */}
          {canSeePlumePopularity && (
            <div className="mt-2.5 flex flex-col items-center gap-1.5">
              <span
                title={`Popularité Plume — basée sur les lectures (40%), les mentions j'aime reçues (25%) et les abonnés (35%).`}
                className="px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider bg-[#8656E6]/15 text-[#6A2FCF] dark:text-[#B9A2F1] border border-[#7C3AED]/20 flex items-center gap-1.5"
              >
                <span className="text-sm leading-none">{plumePopularity.icon}</span>
                Popularité niv.{plumePopularity.level} · {plumePopularity.name}
              </span>
              {plumePopularity.next && (
                <div className="w-40 max-w-full" title={`${plumePopularity.percentToNext}% vers ${plumePopularity.next.name}`}>
                  <div className="h-1.5 w-full rounded-full bg-[#ECE7F3] dark:bg-[#1E1814] overflow-hidden">
                    <div className="h-full rounded-full bg-[#8656E6] transition-all" style={{ width: `${plumePopularity.percentToNext}%` }} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </details>
      </section>}

      <div role="tablist" aria-label="Publications et lectures" className="grid grid-cols-2 gap-1.5 p-1.5 rounded-full bg-[#EFE6D6] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27]">
        <button id="profile-tab-writings" role="tab" aria-selected={activeSubTab === 'writings'} aria-controls="profile-writings" onClick={() => setActiveSubTab('writings')} className={`min-h-[44px] rounded-full text-sm font-bold transition ${activeSubTab === 'writings' ? 'bg-[#7C3AED] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D]' : 'text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#EAE0CE] dark:hover:bg-[#2A221C]'}`}>
          {isOwnProfile ? 'Mes écrits' : 'Ses écrits'} ({writtenStories.length})
        </button>
        <button id="profile-tab-favorites" role="tab" aria-selected={activeSubTab === 'favorites'} aria-controls="profile-readings" onClick={() => setActiveSubTab('favorites')} className={`min-h-[44px] rounded-full text-sm font-bold transition ${activeSubTab === 'favorites' ? 'bg-[#7C3AED] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D]' : 'text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#EAE0CE] dark:hover:bg-[#2A221C]'}`}>
          {isOwnProfile ? 'Mes lectures' : 'Ses lectures'}
        </button>
      </div>

      {/* 6. COZY BOOKSHELVES TAB CONTENTS */}
      <div className="space-y-4 pt-1">
        
        {/* TAB 1: Mon Cabinet d'Écriture */}
        {activeSubTab === 'writings' && (
          <div id="profile-writings" role="tabpanel" aria-labelledby="profile-tab-writings" className="space-y-8 animate-fade-in text-left">
            {writtenStories.length === 0 ? (
              <div className="relative overflow-hidden text-center py-6 px-4 rounded-[22px] border-[1.5px] border-dashed border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FBF7EF] dark:bg-[#1E1814]">
                                <img src="/app-icon.png" alt="" className="relative w-20 h-20 rounded-full object-contain mx-auto -rotate-3" />
                <h2 className="relative font-serif font-bold text-xl tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] mt-2">{isOwnProfile ? 'Ta première histoire commence ici' : 'Une première histoire à venir'}</h2>
                <p className="relative text-xs text-[#6B5A48] dark:text-[#8A7A6A] mt-1">{isOwnProfile ? 'Donne vie à tes idées, un chapitre à la fois.' : 'Les histoires publiées apparaîtront ici.'}</p>
                {isOwnProfile && <button onClick={() => {
                  if (currentUser.role !== 'Lecteur') onStartWriting?.();
                  else { setSelectedRoleType('Auteur'); setActiveSettingsTab('account'); setSelectedSettingsSection('account'); setIsSettingsOpen(true); }
                }} className="relative mt-4 inline-flex items-center justify-center gap-2 rounded-full min-h-[44px] px-6 bg-[#9B78EA] text-[#241A14] text-sm font-extrabold border-[1.5px] border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[0_2px_12px_rgba(124,58,237,0.08)]">
                  <Edit className="w-4 h-4" />Écrire mon premier chapitre
                </button>}
              </div>
            ) : (
              <div className="space-y-8 text-left">
                
                {/* SHELF 1: Published Writings */}
                <div className="space-y-3">
                  <div className="flex items-center space-x-1.5 border-b border-[#8656E6]/15 pb-2">
                    <span className="h-2 w-2 rounded-full bg-[#7C3AED] block animate-pulse" />
                    <h4 className="font-serif font-bold text-lg tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA]">
                      Livres publiés ({writtenStories.filter(s => s.status === 'Publié').length})
                    </h4>
                  </div>
                  <p className="text-xs text-[#6B5A48] dark:text-[#B8A992] font-sans leading-relaxed">
                    {isOwnProfile ? "Tes livres publiés. Touche un livre pour gérer ses chapitres." : `Les livres publiés par ${user.username}.`}
                  </p>

                  {writtenStories.filter(s => s.status === 'Publié').length === 0 ? (
                    <div className="py-8 bg-[#EFE6D6] dark:bg-[#1E1814] text-center rounded-[20px] border-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                      <span className="text-sm text-[#6B5A48] dark:text-[#B8A992] italic">Aucun livre n'a encore été mis sous presse.</span>
                    </div>
                  ) : (
                    <div className="relative pt-6 pb-2 px-6 bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[22px]">
                      {renderStoriesGrid(writtenStories.filter(s => s.status === 'Publié'), false)}

                      {/* GLASS/METALLIC VIOLET BACKDROP shelf (only if not showing wood shelf) */}
                      {writtenStories.length <= 7 && (
                        <div className="w-full h-2.5 bg-[#241A14] dark:bg-[#3A2F27] rounded-sm mt-6 relative z-0" />
                      )}
                    </div>
                  )}
                </div>

                {/* SHELF 2: Drafts — réservé au propriétaire */}
                {isOwnProfile && <div className="space-y-3">
                  <div className="flex items-center space-x-1.5 border-b border-[#8656E6]/15 pb-2">
                    <span className="h-2 w-2 rounded-full bg-[#7C3AED] block animate-pulse" />
                    <h4 className="font-serif font-black text-sm text-[#1E1814] dark:text-[#ECE7F3]">
                      Brouillons ({writtenStories.filter(s => s.status === 'Brouillon').length})
                    </h4>
                  </div>
                  <p className="text-xs text-[#6B5A48] dark:text-[#B8A992] font-sans leading-relaxed">
                    Tes textes en cours d’écriture, visibles par toi seul.
                  </p>

                  {writtenStories.filter(s => s.status === 'Brouillon').length === 0 ? (
                    <div className="py-8 bg-[#F5F2FD]/50 dark:bg-[#14100D]/20 text-center rounded-2xl border border-dashed border-[#ECE7F3] dark:border-[#3A2F27]">
                      <span className="text-sm text-[#6B5A48] dark:text-[#B8A992] italic">Aucun brouillon pour le moment.</span>
                    </div>
                  ) : (
                    <div className="relative pt-6 pb-2 px-6 bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[22px]">
                      {renderStoriesGrid(writtenStories.filter(s => s.status === 'Brouillon'), true)}

                      {/* GLASS/METALLIC VIOLET BACKDROP shelf (only if not showing wood shelf) */}
                      {writtenStories.length <= 7 && (
                        <div className="w-full h-2.5 bg-[#241A14] dark:bg-[#3A2F27] rounded-sm mt-6 relative z-0" />
                      )}
                    </div>
                  )}
                </div>}

              </div>
            )}
          </div>
        )}

        {/* TAB 2: Bibliothèque de Favoris / Cabinet de Lecture */}
        {activeSubTab === 'favorites' && isOwnProfile && (
          <div id="profile-readings" role="tabpanel" aria-labelledby="profile-tab-favorites" className="space-y-6 animate-fade-in text-left">
            
            {/* Elegant headers filters */}
            <div className="flex gap-1 p-1 overflow-x-auto scrollbar-none bg-[#F5F2FD] dark:bg-[#1E1814] rounded-2xl border border-[#ECE7F3]/50 dark:border-[#14100D] select-none">
              {(['all', 'in_progress', 'completed', 'favorites', 'read_later'] as const).map((filter) => (
                <button
                  key={filter}
                  id={`lib-filter-${filter}`}
                  onClick={() => setLibFilter(filter)}
                  className={`flex-1 shrink-0 whitespace-nowrap text-center px-2.5 py-2 rounded-xl text-[9.5px] font-black uppercase tracking-wide transition-all cursor-pointer ${
                    libFilter === filter
                      ? 'bg-[#7C3AED] text-white shadow font-bold'
                      : 'text-[#6B5A48] dark:text-[#8A7A6A] hover:text-[#7C3AED] dark:hover:text-[#8656E6]'
                  }`}
                >
                  {filter === 'all' ? 'Tout' :
                   filter === 'in_progress' ? 'En cours' :
                   filter === 'completed' ? 'Terminés' :
                   filter === 'favorites' ? 'Favoris' : 'À lire'}
                </button>
              ))}
            </div>

            {libraryStories.length === 0 ? (
              <div className="text-center py-16 px-4 bg-[#FAF8FD]/50 dark:bg-[#1E1814]/20 border border-[#ECE7F3]/50 dark:border-[#3A2F27] rounded-3xl">
                <BookOpen className="w-10 h-10 mx-auto text-[#8A7A6A] stroke-1" />
                <h4 className="font-serif font-bold text-xs text-[#3A2F27] dark:text-[#D7C9F7] mt-2">Étagère inoccupée</h4>
                <p className="text-[11px] text-[#8A7A6A] mt-1 max-w-xs mx-auto">
                  Ajoute des livres en favoris ou à ta liste de lecture pour les retrouver ici.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-[10px] text-[#8A7A6A] italic">
                  Touche un livre pour changer son statut de lecture.
                </p>

                {/* PHYSICAL BOOKS DISPLAY GRID */}
                <div className="relative pt-6 pb-2 px-6 bg-[#FAF8FD]/50 dark:bg-[#14100D]/10 border border-[#8656E6]/15 dark:border-[#14100D] rounded-3xl shadow-sm">
                  <div className="grid grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-12 relative z-10">
                    {libraryStories.map((story) => {
                      const isInProgress = currentlyReading.includes(story.id);
                      const isCompleted = completedStories.includes(story.id);
                      const isReadLater = readLater.includes(story.id);
                      const isFav = favorites.includes(story.id);

                      return (
                        <div
                          key={story.id}
                          onClick={() => triggerBookOpenAnimation(story)}
                          className="relative flex flex-col items-center group cursor-pointer"
                        >
                          {/* Standing Book Cover */}
                          <div className="relative aspect-[2/3] w-full bg-[#F5F2FD] dark:bg-[#1E1814] rounded-r-lg overflow-hidden shrink-0 shadow-[4px_10px_16px_rgba(0,0,0,0.22)] transition duration-250 group-hover:-translate-y-2 group-hover:shadow-[8px_16px_24px_rgba(0,0,0,0.38)] border-l-[3.5px] border-black/25">
                            <img 
                              src={story.cover} 
                              alt={story.title} 
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-black/25 via-white/10 to-transparent pointer-events-none" />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#241A14]/40 via-transparent to-transparent pointer-events-none" />

                            {/* Minimal shelf flag markers */}
                            <div className="absolute top-1 right-1 flex flex-col gap-0.5 items-end">
                              {isFav && (
                                <span className="bg-[#7C3AED]/90 text-white rounded p-1 text-[7px] leading-none shrink-0 shadow flex items-center justify-center" title="Favori">
                                  <Star className="w-1.5 h-1.5 fill-white text-white" />
                                </span>
                              )}
                              {isInProgress && <span className="bg-[#6A2FCF]/90 text-white rounded px-1 py-0.5 text-[6px] font-bold uppercase leading-none tracking-wider shrink-0 shadow">LECTURE</span>}
                              {isCompleted && <span className="bg-[#7C3AED]/90 text-white rounded px-1 py-0.5 text-[6px] font-bold uppercase leading-none tracking-wider shrink-0 shadow">VU</span>}
                            </div>
                          </div>

                          {/* Metadata & Mini shelf action controls */}
                          <div className="mt-2 text-center w-full min-w-0">
                            <p className="text-[10px] font-serif font-black text-[#1E1814] dark:text-[#F5F2FD] truncate leading-tight">
                              {story.title}
                            </p>
                            <p className="text-[8px] text-[#8A7A6A] truncate leading-tight mt-0.5">Par {story.authorName}</p>
                            
                            {/* Fast status switcher triggers */}
                            <div className="flex items-center justify-center gap-1 mt-2 p-1 bg-[#F5F2FD] dark:bg-[#14100D]/40 rounded-lg border border-[#8656E6]/5 dark:border-[#3A2F27]">
                              <button
                                id={`lib-toggle-progress-${story.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleCurrentlyReading(story.id);
                                  if (isCompleted) onToggleCompletedStories(story.id);
                                }}
                                className={`p-1 rounded text-[7px] font-black transition cursor-pointer ${
                                  isInProgress ? 'bg-[#7C3AED] text-white animate-pulse' : 'text-[#8A7A6A] hover:text-[#7C3AED]'
                                }`}
                                title="En cours"
                              >
                                <BookOpen className="w-2.5 h-2.5" />
                              </button>
                              <button
                                id={`lib-toggle-completed-${story.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleCompletedStories(story.id);
                                  if (isInProgress) onToggleCurrentlyReading(story.id);
                                }}
                                className={`p-1 rounded text-[7px] font-black transition cursor-pointer ${
                                  isCompleted ? 'bg-[#7C3AED] text-white' : 'text-[#8A7A6A] hover:text-[#7C3AED]'
                                }`}
                                title="Terminée"
                              >
                                <Check className="w-2.5 h-2.5" />
                              </button>
                              <button
                                id={`lib-toggle-later-${story.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleReadLater(story.id);
                                }}
                                className={`p-1 rounded text-[7px] font-black transition cursor-pointer ${
                                  isReadLater ? 'bg-[#5626A8] text-white' : 'text-[#8A7A6A] hover:text-[#9B78EA]'
                                }`}
                                title="À lire plus tard"
                              >
                                <BookmarkCheck className="w-2.5 h-2.5" />
                              </button>
                              <button
                                id={`lib-delete-item-${story.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isFav) onRemoveFavorite(story.id);
                                  if (isInProgress) onToggleCurrentlyReading(story.id);
                                  if (isCompleted) onToggleCompletedStories(story.id);
                                  if (isReadLater) onToggleReadLater(story.id);
                                }}
                                className="p-1 rounded text-[#8A7A6A] hover:text-red-500 transition-colors cursor-pointer"
                                title="Retirer"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* GLASS/METALLIC VIOLET BACKDROP shelf */}
                  <div className="w-full h-2.5 bg-[#241A14] dark:bg-[#3A2F27] rounded-sm mt-6 relative z-0" />
                </div>
              </div>
            )}
          </div>
        )}

        {activeSubTab === 'favorites' && !isOwnProfile && <div id="profile-readings" role="tabpanel" aria-labelledby="profile-tab-favorites" className="rounded-2xl border border-[#ECE7F3] dark:border-[#3A2F27] p-4 text-sm text-[#6B5A48] dark:text-[#8A7A6A]">
          {user.showBooksRead && !user.privateProfile ? <LiveReadingProgress userId={user.id} /> : <p>Ce lecteur ne partage pas ses lectures.</p>}
        </div>}

        {/* 8. CAROUSEL DES PROFILS SUGGÉRÉS DE DÉCOUVERTE */}
        {(() => {
          const suggestedUsers = allUsers.filter(u => u.id !== currentUser.id && u.id !== user.id && !(currentUser.following || []).includes(u.id));
          if (suggestedUsers.length === 0) return null;

          return (
            <div className="pt-6 border-t-[1.5px] border-dashed border-[#CDBFAE] dark:border-[#3A2F27] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Sparkles className="w-4 h-4 text-[#9B78EA]" />
                  <h4 className="font-serif font-bold text-2xl tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">
                    À découvrir
                  </h4>
                </div>
                
                {/* Carousel navigation arrows */}
                <div className="flex items-center space-x-1 font-sans">
                  <button
                    id="suggest-scroll-prev"
                    onClick={() => scrollCarousel('left')}
                    className="w-11 h-11 flex items-center justify-center bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-full text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#EBE4FB] dark:hover:text-[#241A14] transition cursor-pointer"
                    title="Précédent"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    id="suggest-scroll-next"
                    onClick={() => scrollCarousel('right')}
                    className="w-11 h-11 flex items-center justify-center bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-full text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#EBE4FB] dark:hover:text-[#241A14] transition cursor-pointer"
                    title="Suivant"
                  >
                    <ChevronLeft className="w-4 h-4 rotate-180" />
                  </button>
                </div>
              </div>

              <div 
                ref={carouselRef}
                className="flex items-center space-x-3.5 overflow-x-auto scrollbar-none scroll-smooth pb-1"
              >
                {suggestedUsers.map(su => {
                  const followsSu = currentUser.following.includes(su.id);
                  return (
                    <div
                      key={su.id}
                      id={`suggested-user-card-${su.id}`}
                      onClick={() => onViewProfile?.(su.id)}
                      className="flex-none w-[220px] bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] hover:shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:hover:shadow-none p-3 rounded-[20px] grid grid-cols-[40px_1fr] items-center text-left gap-x-3 gap-y-2 shadow-xs hover:shadow-md transition duration-200 cursor-pointer group"
                    >
                      <ProfileAvatar user={su} className="w-10 h-10 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] row-span-2" />

                      <div className="min-w-0 w-full font-sans">
                        <p className="text-[11px] font-sans font-black text-[#1E1814] dark:text-[#F5F2FD] truncate leading-tight group-hover:text-[#8656E6] transition">
                          {su.username}
                        </p>
                        {su.showFollowers !== false && (
                          <p className="text-[9px] text-[#8A7A6A] truncate leading-tight mt-0.5">
                            {su.followers.length} abonné{su.followers.length > 1 ? 's' : ''}
                          </p>
                        )}
                      </div>

                      <div className="text-[8px] font-mono font-bold tracking-wider text-[#5626A8] dark:text-[#9B78EA] bg-[#8656E6]/5 dark:bg-[#5626A8]/10 border border-[#8656E6]/10 px-2 py-0.5 rounded uppercase">
                        {displayRole(su.role) || 'Auteur'}
                      </div>

                      <button
                        id={`suggested-follow-${su.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onFollowAuthor?.(su.id);
                        }}
                        className={`col-span-2 w-full py-2 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition cursor-pointer flex items-center justify-center space-x-1 ${
                          followsSu
                            ? 'bg-[#ECE7F3] dark:bg-[#14100D] text-[#3A2F27] dark:text-[#D7C9F7] hover:bg-[#D7C9F7]'
                            : 'bg-[#7C3AED] hover:bg-[#5626A8] text-white hover:scale-105'
                        }`}
                      >
                        <span>{followsSu ? 'Abonné' : 'Suivre'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* 9. SIGNALEMENT ETHIQUE MODAL POPUP */}
        {isReportModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in select-none p-4">
            <div 
              className="absolute inset-0 bg-black/75 backdrop-blur-sm"
              onClick={() => {
                setIsReportModalOpen(false);
                setReportedStory(null);
              }}
            />

            <div className="relative w-full max-w-sm bg-[#FAF8FD] dark:bg-[#14100D] rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] border border-[#ECE7F3] dark:border-[#5626A8]/40 p-5 space-y-4 animate-scale-up text-left z-10 font-sans">
              <div className="flex items-center space-x-2 text-rose-500">
                <ShieldAlert className="w-5 h-5 animate-pulse" />
                <h4 className="font-serif font-black text-sm text-[#F5F2FD] dark:text-white uppercase tracking-wider">
                  Rapport de signalement
                </h4>
              </div>

              <p className="text-[11px] text-[#6B5A48] leading-relaxed font-serif">
                {reportTarget === 'account' 
                  ? `Tu signales le compte de ${user.username}. Notre équipe regardera sous 24 h.`
                  : `Tu signales le livre "${reportedStory?.title}" de ${user.username}.`}
              </p>

              {/* Select motif */}
              <div className="space-y-1.5">
                <label className="block text-[10px] uppercase font-black tracking-wider text-[#8A7A6A] font-sans">
                  Motif principal de signalement
                </label>
                
                <select
                  id="report-reason-select"
                  value={selectedReportReason}
                  onChange={(e) => setSelectedReportReason(e.target.value)}
                  className="w-full bg-[#FAF8FD] dark:bg-[#15151D] border border-[#D7C9F7] dark:border-[#3A2F27] rounded-xl p-2.5 text-xs text-[#14100D] dark:text-white focus:outline-none focus:ring-1 focus:ring-[#7C3AED] font-bold"
                >
                  {reportTarget === 'account' ? (
                    <>
                      <option value="Spam">Spam (Publicité abusive)</option>
                      <option value="Harcèlement">Harcèlement ou malveillance</option>
                      <option value="Usurpation d'identité">Usurpation d'identité</option>
                      <option value="Contenu inapproprié">Contenu inapproprié</option>
                      <option value="Contenu illégal">Contenu illégal</option>
                      <option value="Autre">Autre motif de comportement</option>
                    </>
                  ) : (
                    <>
                      <option value="Contenu offensant">Contenu offensant / Haineux</option>
                      <option value="Plagiat">Plagiat (Droits d'auteur)</option>
                      <option value="Spam">Spam ou publicité clandestine</option>
                      <option value="Contenu interdit">Contenu interdit ou choquant</option>
                      <option value="Autre">Autre infraction éditoriale</option>
                    </>
                  )}
                </select>
              </div>

              {/* Supplementary description text area */}
              <div className="space-y-1.5">
                <label className="block text-[10px] uppercase font-black tracking-wider text-[#8A7A6A] font-sans">
                  Précisions additionnelles (optionnel)
                </label>
                <textarea
                  id="report-precision-textarea"
                  value={customReportDetails}
                  onChange={(e) => setCustomReportDetails(e.target.value)}
                  rows={3}
                  placeholder="Décrivez avec précision les indices ou liens contredisant la charte d'utilisation..."
                  className="w-full bg-[#FAF8FD] dark:bg-[#15151D] border border-[#D7C9F7] dark:border-[#3A2F27] rounded-xl p-3 text-xs focus:outline-none focus:ring-1 focus:ring-[#7C3AED] text-[#14100D] dark:text-white"
                />
              </div>

              {/* Submit actions */}
              <div className="flex items-center space-x-2 pt-1 font-sans">
                <button
                  id="report-submit-btn"
                  onClick={handleSendReport}
                  className="flex-1 py-2.5 bg-red-650 hover:bg-red-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer text-center"
                >
                  Soumettre le signalement
                </button>
                
                <button
                  id="report-cancel-btn"
                  onClick={() => {
                    setIsReportModalOpen(false);
                    setReportedStory(null);
                    setCustomReportDetails('');
                  }}
                  className="py-2.5 px-4 bg-[#ECE7F3] dark:bg-[#14100D] hover:bg-[#ECE7F3] dark:hover:bg-[#1E1814] text-[#3A2F27] dark:text-[#D7C9F7] rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* 3D BOOK OPENING IMMERSIVE ANIMATION LAYER */}
      {animatingStory && (
        <div 
          className={`fixed inset-0 z-50 flex items-center justify-center transition-all duration-[1200ms] ease-in-out font-sans ${
            isBookOpening ? 'bg-black/97 backdrop-blur-2xl' : 'bg-black/80 backdrop-blur-md'
          }`}
        >
          <div className="flex flex-col items-center justify-center space-y-7 px-6 text-center overflow-hidden">
            {/* 3D Perspective Scene with scale zoom transition */}
            <div 
              className="w-[150px] h-[225px] relative transition-all duration-[1150ms] ease-in-out" 
              style={{ 
                perspective: '1200px',
                transform: isBookOpening ? 'scale(4.2) translateZ(150px)' : 'scale(1) translateZ(0px)',
                opacity: isBookOpening ? 0 : 1
              }}
            >
              {/* Inside Page Block (behind cover) */}
              <div 
                className="absolute inset-0 bg-white dark:bg-[#F5F2FD] rounded-r shadow-md border-y border-r border-[#ECE7F3] dark:border-[#D7C9F7] flex flex-col justify-between p-4 text-center transition-transform duration-1000 ease-out select-none"
                style={{ 
                  transform: 'rotateY(-12deg) translateZ(-1px)',
                  transformOrigin: 'left'
                }}
              >
                <div className="space-y-1 mt-6">
                  <p className="font-serif text-[11px] font-black italic text-[#1E1814] leading-tight">
                    {animatingStory.title}
                  </p>
                  <div className="w-8 h-[1px] bg-[#B9A2F1] mx-auto my-1.5" />
                  <span className="text-[7.5px] text-[#7C3AED] font-mono tracking-widest uppercase font-black">Chapitre I</span>
                </div>
                <div className="text-[7px] text-[#8A7A6A] font-serif italic mb-2">
                  La Plume et l'Ancre
                </div>
              </div>

              {/* Front Cover (swings open to the left) */}
              <div 
                className="absolute inset-0 rounded-r shadow-xl origin-left transition-transform duration-1000 ease-out overflow-hidden select-none"
                style={{ 
                  transform: isBookOpening ? 'rotateY(-155deg)' : 'rotateY(0deg)',
                  backfaceVisibility: 'hidden',
                  zIndex: 20
                }}
               >
                <img 
                  src={animatingStory.cover} 
                  alt={animatingStory.title} 
                  className="w-full h-full object-cover" 
                  referrerPolicy="no-referrer"
                />
                {/* Book spine shadows & fine highlights */}
                <div className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/45 to-transparent pointer-events-none" />
                <div className="absolute inset-y-0 left-3 w-[0.1px] bg-white/20 pointer-events-none" />
              </div>

              {/* Spine/Back cover block */}
              <div 
                className="absolute inset-0 bg-[#1E1814] dark:bg-[#14100D] rounded-r shadow-2xl origin-left"
                style={{ 
                  transform: 'rotateY(-6deg) translateZ(-3px)',
                  zIndex: 5
                }}
              >
                <div className="absolute inset-y-0 left-0 w-2 h-full bg-[#14100D] border-r border-white/5 pointer-events-none" />
              </div>
            </div>

            {/* Title text and elegant spinner which fades and shifts on open */}
            <div 
              className="space-y-2 transition-all duration-[1000ms] ease-in-out"
              style={{
                opacity: isBookOpening ? 0 : 1,
                transform: isBookOpening ? 'scale(0.9) translateY(15px)' : 'scale(1) translateY(0px)'
              }}
            >
              <h4 className="font-serif font-black text-white text-base tracking-wide max-w-sm">
                {animatingStory.title}
              </h4>
              <p className="text-[9px] font-mono uppercase tracking-widest text-[#9B78EA] font-bold flex items-center justify-center gap-2">
                <span className="w-1.5 h-1.5 bg-[#8656E6] rounded-full animate-ping" />
                Ouverture du grimoire...
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 7. BOTTOM SHEET DRAWER: GESTIONNAIRE DE L'HISTOIRE ET CHAPITRES */}
      {selectedStoryToManage && (
        <div className="fixed inset-0 z-50 flex items-end justify-center animate-fade-in select-none">
          {/* Backdrop blurring mask */}
          <div 
            className="absolute inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setSelectedStoryToManage(null)}
          />

          {/* Sheet chassis layout */}
          <div className="relative w-full max-w-xl bg-white dark:bg-[#1E1814] rounded-t-[2rem] shadow-[0_-12px_45px_rgba(0,0,0,0.4)] border-t border-[#ECE7F3] dark:border-[#5626A8]/20 flex flex-col h-[85vh] transition-transform animate-slide-up overflow-hidden">
            
            {/* Top rounded grip marker */}
            <div className="w-12 h-1.5 bg-[#D7C9F7] dark:bg-[#1E1814] rounded-full mx-auto my-3 opacity-60" />

            {/* Header portion */}
            <div className="px-5 pb-3 border-b border-[#F5F2FD] dark:border-[#14100D] flex items-center justify-between">
              <div className="text-left min-w-0 pr-3">
                <span className="text-[10px] uppercase font-mono tracking-wider font-extrabold text-[#7C3AED] dark:text-[#9B78EA]">Régie de manuscrit</span>
                <h3 className="font-serif font-black text-sm text-[#14100D] dark:text-white truncate mt-0.5">
                  {selectedStoryToManage.title}
                </h3>
              </div>

              <button
                id="close-manage-drawer"
                onClick={() => setSelectedStoryToManage(null)}
                className="p-1.5 bg-[#F5F2FD] hover:bg-[#ECE7F3] dark:bg-[#1E1814] dark:hover:bg-[#14100D] rounded-full text-[#6B5A48] hover:text-[#7C3AED] transition cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5 -rotate-90" />
              </button>
            </div>

            {/* Scrollable contents box */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 scrollbar-none text-left">
              
              {/* Cover mini thumbnail & Synopsis overview */}
              <div className="p-4 bg-[#FAF8FD] dark:bg-[#1E1814]/40 rounded-2xl border border-[#ECE7F3] dark:border-[#3A2F27]/60 flex gap-4">
                <img 
                  src={selectedStoryToManage.cover} 
                  alt={selectedStoryToManage.title} 
                  className="w-16 h-24 rounded-lg object-cover flex-shrink-0"
                  referrerPolicy="no-referrer"
                />
                
                <div className="min-w-0 flex flex-col justify-between">
                  <div>
                    <span className="text-[8px] px-2 py-0.5 font-black uppercase rounded-full bg-[#8656E6]/15 text-[#7C3AED] dark:text-[#B9A2F1] border border-[#8656E6]/5">
                      {selectedStoryToManage.genre}
                    </span>
                    <p className="text-[11px] text-[#6B5A48] dark:text-[#8A7A6A] line-clamp-3 leading-normal mt-2">
                      {selectedStoryToManage.description}
                    </p>
                  </div>

                  <div className="flex items-center space-x-2 pt-2">
                    <button
                      id={`profile-publish-toggle-${selectedStoryToManage.id}`}
                      onClick={() => handleToggleStoryPublish(selectedStoryToManage)}
                      className={`flex items-center space-x-1.5 px-3 py-1 border rounded-lg text-[9px] font-black uppercase tracking-wider transition cursor-pointer ${
                        selectedStoryToManage.status === 'Publié' 
                          ? 'bg-[#7C3AED]/10 border-[#8656E6]/20 text-[#7C3AED] hover:bg-[#6A2FCF]/15' 
                          : 'bg-[#6B5A48]/10 border-[#6B5A48]/20 text-[#6B5A48] hover:bg-[#4A3B2F]/15'
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      <span>{selectedStoryToManage.status === 'Publié' ? 'Brouillon' : 'Publier'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Title Chapter block */}
              <div className="space-y-3">
                <div className="flex justify-between items-center pb-2 border-b border-[#F5F2FD] dark:border-[#14100D]">
                  <h4 className="font-extrabold text-[10px] uppercase tracking-widest text-[#7C3AED] dark:text-[#9B78EA]">
                    Chapitres Parus ({selectedStoryToManage.chapters.length})
                  </h4>

                  {/* HIGH VISIBILITY EXCLUSIVE BUTTON TO ADD A NEW CHAPTER */}
                  <button
                    id="profile-add-chapter-btn"
                    onClick={() => handleOpenChapterEditor(selectedStoryToManage, null)}
                    className="flex items-center space-x-1 text-[#7C3AED] hover:text-[#6A2FCF] dark:text-[#9B78EA] font-black text-[10px] uppercase tracking-wider bg-[#8656E6]/10 hover:bg-[#8656E6]/15 px-3 py-1.5 rounded-xl transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Publier un autre chapitre</span>
                  </button>
                </div>

                {selectedStoryToManage.chapters.length === 0 ? (
                  <div className="text-center py-8">
                    <p className="text-xs text-[#8A7A6A]">Aucun chapitre n'a encore été publié sur cet ouvrage.</p>
                    <button
                      id="profile-first-chapter-btn"
                      onClick={() => handleOpenChapterEditor(selectedStoryToManage, null)}
                      className="mt-3 bg-[#7C3AED] text-white rounded-lg px-4 py-2 text-[10px] font-black uppercase tracking-wider transition hover:bg-[#6A2FCF]"
                    >
                      Composer le premier chapitre
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedStoryToManage.chapters.map((ch, idx) => (
                      <div 
                        key={ch.id} 
                        className="flex items-center justify-between p-3.5 bg-[#FAF8FD] dark:bg-[#1E1814]/40 rounded-xl border border-[#F5F2FD] dark:border-[#3A2F27]/50"
                      >
                        <div className="flex items-center space-x-3 text-left">
                          <span className="text-[10px] font-mono font-black bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#9B78EA] w-6 h-6 rounded-full flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <div>
                            <p className="text-xs font-bold text-[#1E1814] dark:text-[#F5F2FD] line-clamp-1">{ch.title}</p>
                            <p className="text-[9px] text-[#8A7A6A] mt-0.5">{(() => { const d = ch.publishDate ? new Date(ch.publishDate) : null; return d && !isNaN(d.getTime()) ? `Paru le ${d.toLocaleDateString('fr-FR')} • ` : ''; })()}{Math.round(ch.content.length / 5)} mots</p>
                          </div>
                        </div>

                        <button
                          id={`profile-edit-ch-${ch.id}`}
                          onClick={() => handleOpenChapterEditor(selectedStoryToManage, ch)}
                          className="px-3 py-1.5 bg-white hover:bg-[#F5F2FD] dark:bg-[#1E1814] dark:hover:bg-[#1E1814] rounded-lg text-[9px] font-extrabold uppercase tracking-wider text-[#4A3B2F] dark:text-[#D7C9F7] border border-[#ECE7F3] dark:border-[#3A2F27] transition shadow-2xs"
                        >
                          Éditer
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>

          </div>
        </div>
      )}

      {/* 8. CHAPTER COMPOSER OVERLAY LAYOUT (Gives the premium document composer vibe!) */}
      {editingChapterInStory && (
        <div className="fixed inset-0 z-[100] bg-white dark:bg-[#0F0F14] flex flex-col animate-fade-in text-left">
          {/* Editor Header */}
          <div className="px-5 py-4 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]/80 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black text-[#7C3AED] dark:text-[#9B78EA] uppercase tracking-widest block">
                {editingChapterInStory.story.title}
              </span>
              <h2 className="text-base font-extrabold text-[#14100D] dark:text-white font-sans">
                {editingChapterInStory.chapter ? 'Réviser le texte' : 'Publier un chapitre'}
              </h2>
            </div>
            
            <button
              id="exit-ch-composer"
              onClick={() => setEditingChapterInStory(null)}
              className="px-4 py-2 text-[10px] font-black uppercase tracking-wider text-[#6B5A48] hover:text-[#7C3AED] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl transition"
            >
              Fermer
            </button>
          </div>

          {/* Composer Forms fields */}
          <div className="flex-1 overflow-y-auto px-5 py-6 space-y-5 max-w-2xl mx-auto w-full pb-20">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-[#7C3AED] dark:text-[#9B78EA] mb-2">
                Titre du Chapitre
              </label>
              <input
                id="chapter-title-profile-input"
                type="text"
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                placeholder="Ex. Chapitre 5 : Les Voiles Célestes"
                className="w-full bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#14100D] rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#7C3AED] text-[#14100D] dark:text-white font-bold"
              />
            </div>

            <div className="flex flex-col flex-1 h-[55vh]">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-[10px] font-black uppercase tracking-widest text-[#7C3AED] dark:text-[#9B78EA]">
                  Contenu du Récit
                </label>
                <span className="text-[9px] text-[#8A7A6A] font-mono">Astuce : sépare tes paragraphes par une ligne vide.</span>
              </div>
              
              <textarea
                id="chapter-content-profile-textarea"
                value={chapterContent}
                onChange={(e) => setChapterContent(e.target.value)}
                placeholder="Écris ton chapitre ici..."
                className="w-full flex-1 font-serif bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#14100D] rounded-xl p-4 text-[#1F2937] dark:text-[#F5F2FD] focus:outline-none focus:ring-1 focus:ring-[#7C3AED] leading-relaxed resize-none text-[15px]"
              />
            </div>

            {/* Action deck */}
            <div className="flex items-center justify-between pt-4 border-t border-[#F5F2FD] dark:border-[#3A2F27]/60">
              
              {editingChapterInStory.chapter ? (
                <button
                  id="profile-delete-chapter-btn"
                  onClick={() => {
                    if (confirm("Détruire définitivement ce chapitre ?")) {
                      onDeleteChapter(editingChapterInStory.story.id, editingChapterInStory.chapter!.id);
                      
                      // Also remove from local sheet presentation list
                      if (selectedStoryToManage) {
                        setSelectedStoryToManage({
                          ...selectedStoryToManage,
                          chapters: selectedStoryToManage.chapters.filter(ch => ch.id !== editingChapterInStory.chapter!.id)
                        });
                      }
                      
                      setEditingChapterInStory(null);
                    }
                  }}
                  className="flex items-center space-x-1.5 text-[10px] font-black uppercase tracking-wider text-red-500 hover:text-red-700 bg-red-500/10 px-4 py-3 rounded-xl transition"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Détruire</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center justify-end space-x-2">
                <button
                  id="profile-cancel-ch-editor"
                  type="button"
                  onClick={() => setEditingChapterInStory(null)}
                  className="px-5 py-3 rounded-xl text-[10px] font-black uppercase tracking-wider text-[#4A3B2F] dark:text-[#D7C9F7] bg-[#FAF8FD] dark:bg-[#1E1814] hover:bg-[#F5F2FD] dark:hover:bg-[#14100D] transition"
                >
                  Annuler
                </button>
                <button
                  id="profile-save-chapter-btn"
                  onClick={handleSaveChapter}
                  disabled={!chapterTitle.trim() || !chapterContent.trim()}
                  className={`flex items-center space-x-1.5 bg-[#7C3AED] text-white rounded-xl px-5 py-3 text-[10px] font-black uppercase tracking-wider hover:bg-[#6A2FCF] transition ${
                    (!chapterTitle.trim() || !chapterContent.trim()) ? 'opacity-40 cursor-not-allowed' : ''
                  }`}
                >
                  <Save className="w-4 h-4" />
                  <span>Sauvegarder et publier</span>
                </button>
              </div>

            </div>

          </div>
        </div>
      )}

      {/* 9. DETAILED ACCOMPLISHMENTS VIEW OVERLAY */}
      {showAllAchievements && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in font-sans"
          onClick={() => { setShowAllAchievements(false); setAchievementsSearch(''); }}
        >
          <div
            role="dialog" aria-modal="true" aria-label="Mes trophées" onKeyDown={event => { if (event.key === 'Escape') setShowAllAchievements(false); }}
            className="bg-[#FAF8FD] dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-3xl max-w-2xl w-full p-6 shadow-2xl relative flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => {
                setShowAllAchievements(false);
                setAchievementsSearch('');
              }}
              className="absolute top-5 right-5 text-[#8A7A6A] hover:text-[#4A3B2F] dark:hover:text-[#ECE7F3] text-lg transition font-black cursor-pointer focus:outline-none"
              title="Fermer" aria-label="Fermer les trophées"
            >
              ✕
            </button>

            {/* Header section with Trophy logo */}
            <div className="flex items-start space-x-3 pb-4 border-b border-[#ECE7F3] dark:border-[#3A2F27]">
              <div className="p-3 bg-[#8656E6]/10 text-[#7C3AED] dark:text-[#9B78EA] rounded-2xl shrink-0">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-serif font-black text-lg text-[#14100D] dark:text-[#FAF8FD] leading-tight">
                  Mes trophées
                </h3>
                <p className="text-[11px] text-[#6B5A48] dark:text-[#8A7A6A] leading-snug mt-1">
                  Débloque des trophées en lisant et en écrivant.
                </p>
              </div>
            </div>

            {/* Subtabs navigation & Search */}
            <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[#ECE7F3] dark:border-[#3A2F27]">
              <div className="flex bg-[#F5F2FD] dark:bg-[#1E1814] p-1 rounded-xl text-[10px] font-bold self-start sm:self-auto uppercase tracking-wide">
                {currentUser.role !== 'Auteur' && (
                  <button
                    onClick={() => {
                      setAchievementsTab('reader');
                      setAchievementsSearch('');
                    }}
                    className={`px-3 py-1.5 rounded-lg transition-all focus:outline-none cursor-pointer ${
                      achievementsTab === 'reader'
                        ? 'bg-[#6A2FCF] text-white shadow-xs'
                        : 'text-[#6B5A48] hover:text-[#1E1814] dark:hover:text-[#D7C9F7]'
                    }`}
                  >
                    Lecteur (125)
                  </button>
                )}
                {currentUser.role !== 'Lecteur' && (
                  <button
                    onClick={() => {
                      setAchievementsTab('author');
                      setAchievementsSearch('');
                    }}
                    className={`px-3 py-1.5 rounded-lg transition-all focus:outline-none cursor-pointer ${
                      achievementsTab === 'author'
                        ? 'bg-[#6A2FCF] text-white shadow-xs'
                        : 'text-[#6B5A48] hover:text-[#1E1814] dark:hover:text-[#D7C9F7]'
                    }`}
                  >
                    Auteur (100)
                  </button>
                )}
              </div>

              {/* Simple search bar (only for search filters on list tabs) */}
              {(
                <div className="relative w-full sm:w-48">
                  <input
                    type="text"
                    placeholder="Rechercher..."
                    value={achievementsSearch}
                    onChange={(e) => setAchievementsSearch(e.target.value)}
                    className="w-full pl-7 pr-3 py-1.5 bg-[#F5F2FD] dark:bg-[#14100D] border border-[#ECE7F3]/50 dark:border-[#3A2F27]/80 rounded-xl text-xs text-[#1E1814] dark:text-[#ECE7F3] placeholder-[#8A7A6A] focus:outline-none focus:border-[#8656E6]"
                  />
                  <div className="absolute left-2.5 top-2.5 text-[#8A7A6A]">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                </div>
              )}
            </div>

            {/* Main Interactive Content container */}
            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1 min-h-[250px]">
              

              {(() => {
                const isReaderMode = achievementsTab === 'reader';
                const ownerAllUnlocked = currentUser.role === 'Administrateur';
                const list = isReaderMode
                  ? generateReaderAchievements(statsWithRealAuthorData(getUserStats(currentUser.id, currentUser.role, currentUser.username), realAuthorStats(stories, currentUser.id)), currentUser.id, ownerAllUnlocked)
                  : generateAuthorAchievements(statsWithRealAuthorData(getUserStats(currentUser.id, currentUser.role, currentUser.username), realAuthorStats(stories, currentUser.id)), currentUser.id, ownerAllUnlocked);
                
                const unlockedList = list.filter(a => a.isUnlocked);
                const pct = list.length ? Math.round((unlockedList.length / list.length) * 100) : 0;
                const remainingCount = list.length - unlockedList.length;

                // Automatic certification threshold checks
                const requiredToCertify = isReaderMode ? 100 : 80;
                // En mode auteur, le statut « certifié » suit le badge serveur
                // (source de vérité), pas le seuil calculé localement.
                const isCertified = isReaderMode ? unlockedList.length >= requiredToCertify : currentUser.isVerified;

                // Calculate rarity distributions
                const countByRarity = (r: 'commun' | 'rare' | 'epic' | 'mythic') => {
                  const sublist = list.filter(a => a.rarity === r);
                  const total = sublist.length;
                  const unlocked = sublist.filter(a => a.isUnlocked).length;
                  const percent = total ? Math.round((unlocked / total) * 100) : 0;
                  return { unlocked, total, percent };
                };

                const communStats = countByRarity('commun');
                const rareStats = countByRarity('rare');
                const epicStats = countByRarity('epic');
                const mythicStats = countByRarity('mythic');

                // Get recently obtained trophies
                const recentTrophies = [...unlockedList].reverse().slice(0, 3);

                // apply filter search. On MASQUE désormais TOUS les succès NON
                // obtenus (compteur global toujours visible en tête via
                // unlockedList.length / list.length). Seuls les débloqués
                // s'affichent, avec ou sans recherche.
                const query = achievementsSearch.toLowerCase().trim();
                const filteredList = unlockedList.filter(ach => {
                  if (!query) return true;
                  return ach.title.toLowerCase().includes(query) || ach.realDesc.toLowerCase().includes(query);
                });

                return (
                  <div className="space-y-4 text-left">
                    {/* Dashboard Metrics Header */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Percent and quick check */}
                      <div className="p-4 bg-[#FAF8FD] dark:bg-[#1E1814] rounded-3xl border border-[#ECE7F3]/50 dark:border-[#3A2F27] flex items-center justify-between">
                        <div className="space-y-1">
                          <span className="text-[10px] uppercase tracking-wider font-extrabold text-[#8A7A6A]">Progression globale</span>
                          <div className="flex items-baseline space-x-1">
                            <span className="text-3xl font-serif font-black text-black dark:text-white leading-none">{pct}%</span>
                            <span className="text-xs text-[#8656E6] font-mono font-bold">({unlockedList.length} / {list.length})</span>
                          </div>
                          <p className="text-[10px] text-[#6B5A48]">
                            {unlockedList.length} obtenu{unlockedList.length > 1 ? 's' : ''} • {remainingCount} restant{remainingCount > 1 ? 's' : ''}
                          </p>
                        </div>
                        {/* Circle progress overlay */}
                        <div className="relative w-14 h-14 shrink-0 flex items-center justify-center font-mono text-xs font-black text-[#7C3AED] dark:text-[#9B78EA] bg-[#8656E6]/5 rounded-full border border-[#8656E6]/10">
                          {pct}%
                        </div>
                      </div>

                      {/* Certification and Badge style */}
                      <div className="p-4 bg-[#FAF8FD] dark:bg-[#1E1814] rounded-3xl border border-[#ECE7F3]/50 dark:border-[#3A2F27] flex flex-col justify-center">
                        {isReaderMode ? (
                          <div className="space-y-1">
                            <span className="text-xs font-serif font-black text-[#7C3AED] dark:text-[#9B78EA] flex items-center">
                              Trophées de lecture
                            </span>
                            <p className="text-[10px] text-[#6B5A48] leading-snug">
                              La certification d'authenticité est réservée aux auteurs ; tes trophées de lecture restent suivis ici.
                            </p>
                          </div>
                        ) : isCertified ? (
                          <div className="space-y-1">
                            <span className="text-xs font-serif font-black text-[#7C3AED] dark:text-[#9B78EA] flex items-center">
                              ✓ Auteur Certifié
                            </span>
                            <p className="text-[10px] text-[#6B5A48] leading-snug">
                              Cet auteur a débloqué au moins 80% des accomplissements auteur.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <span className="text-xs font-serif font-black text-[#8A7A6A] flex items-center">
                              Non certifié
                            </span>
                            <p className="text-[10px] text-[#6B5A48] leading-snug">
                              Requis : {requiredToCertify} accomplissements (80/100). Encore {Math.max(0, requiredToCertify - unlockedList.length)} à débloquer.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Rarity distribution panel */}
                    <div className="p-4 bg-[#FAF8FD] dark:bg-[#1E1814] rounded-3xl border border-[#ECE7F3]/50 dark:border-[#5626A8]/15 space-y-3">
                      <span className="text-[10px] font-bold text-[#6B5A48] dark:text-[#8A7A6A] uppercase tracking-widest block border-b border-[#ECE7F3] dark:border-[#3A2F27] pb-1">
                        Répartition par rareté
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="p-2.5 bg-[#F5F2FD] dark:bg-[#14100D] rounded-2xl border border-[#ECE7F3]/50 dark:border-[#5626A8]/15 text-center">
                          <span className="text-[8.5px] uppercase font-bold text-[#8A7A6A] dark:text-[#6B5A48]">Commun (60%)</span>
                          <div className="text-xs font-mono font-black text-[#1E1814] dark:text-[#F5F2FD] mt-1">
                            {communStats.unlocked} / {communStats.total}
                          </div>
                          <span className="text-[8.5px] font-mono text-[#8656E6]/90">({communStats.percent}%)</span>
                        </div>
                        <div className="p-2.5 bg-[#8656E6]/5 rounded-2xl border border-[#8656E6]/10 text-center">
                          <span className="text-[8.5px] uppercase font-bold text-[#9B78EA]">Rare</span>
                          <div className="text-xs font-mono font-black text-[#7C3AED] dark:text-[#9B78EA] mt-1">
                            {rareStats.unlocked} / {rareStats.total}
                          </div>
                          <span className="text-[8.5px] font-mono text-[#8656E6]/90">({rareStats.percent}%)</span>
                        </div>
                        <div className="p-2.5 bg-[#6A2FCF]/10 rounded-2xl border border-[#6A2FCF]/20 text-center">
                          <span className="text-[8.5px] uppercase font-bold text-[#B9A2F1]">Épique</span>
                          <div className="text-xs font-mono font-black text-[#8656E6] dark:text-[#D7C9F7] mt-1">
                            {epicStats.unlocked} / {epicStats.total}
                          </div>
                          <span className="text-[8.5px] font-mono text-[#8656E6]/90">({epicStats.percent}%)</span>
                        </div>
                        <div className="p-2.5 bg-black rounded-2xl border border-[#8656E6]/30 text-center">
                          <span className="text-[8.5px] uppercase font-extrabold text-white">Mythique</span>
                          <div className="text-xs font-mono font-black text-[#8656E6] dark:text-[#9B78EA] mt-1 animate-pulse">
                            {mythicStats.unlocked} / {mythicStats.total}
                          </div>
                          <span className="text-[8.5px] font-mono text-[#8656E6]">({mythicStats.percent}%)</span>
                        </div>
                      </div>
                    </div>

                    {/* Recently obtained achievements (Derniers Trophées obtenus) */}
                    {recentTrophies.length > 0 && (
                      <div className="p-4 bg-[#FAF8FD] dark:bg-[#1E1814] rounded-3xl border border-[#ECE7F3]/40 dark:border-[#5626A8]/15 space-y-2">
                        <span className="text-[10px] font-bold text-[#8A7A6A] uppercase tracking-wider block">
                          Derniers trophées débloqués
                        </span>
                        <div className="flex flex-col sm:flex-row gap-2">
                          {recentTrophies.map(t => {
                            let rarityBadge = "Commun";
                            let cardStyle = "bg-[#F5F2FD] dark:bg-[#14100D] text-[#6B5A48] dark:text-[#6B5A48] border-[#ECE7F3] dark:border-[#5626A8]/15";
                            if (t.rarity === 'rare') {
                              rarityBadge = "Rare";
                              cardStyle = "bg-[#8656E6]/5 text-[#7C3AED] dark:text-[#9B78EA] border-[#8656E6]/10";
                            } else if (t.rarity === 'epic') {
                              rarityBadge = "Épique";
                              cardStyle = "bg-[#7C3AED] text-white border-[#7C3AED]";
                            } else if (t.rarity === 'mythic') {
                              rarityBadge = "Mythique";
                              cardStyle = "bg-black text-[#9B78EA] border-[#8656E6]/45 shadow-sm";
                            }
                            
                            return (
                              <div key={t.id} className={`flex-1 p-2.5 rounded-2xl border flex items-center justify-between text-xs font-sans ${cardStyle}`}>
                                <div className="space-y-0.5 min-w-0">
                                  <div className="flex items-center space-x-1.5 min-w-0">
                                    <span className="font-serif font-black truncate">{t.title}</span>
                                    <span className="text-[7.5px] uppercase font-bold shrink-0 opacity-80">{rarityBadge}</span>
                                  </div>
                                  <p className="text-[8.5px] opacity-75 truncate">{t.realDesc}</p>
                                </div>
                                <span className="px-1.5 py-0.5 rounded-md bg-black/10 dark:bg-white/10 shrink-0 ml-1" aria-hidden="true">
                                  <Trophy className="w-3 h-3" />
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Results count indicator */}
                    {query && (
                      <p className="text-[10px] text-[#8A7A6A] pl-1">
                        Recherche ({achievementsSearch}) : {filteredList.length} accomplissements trouvés
                      </p>
                    )}

                    {/* Grille de trophées et d'accomplissements */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      {filteredList.map((ach) => {
                        const isUnlocked = ach.isUnlocked;
                        const isSimple = ach.difficulty === 'facile';
                        
                        // If easy & Locked: it is a hidden/mysterious achievement!
                        // Reste caché (« ??? ») mais devient cliquable pour révéler son énigme.
                        if (isSimple && !isUnlocked) {
                          return (
                            <button
                              type="button"
                              key={ach.id}
                              onClick={() => setSelectedAchievement(ach)}
                              title="Cliquer pour révéler l'énigme"
                              className="p-3 rounded-2xl bg-[#FAF8FD]/70 dark:bg-[#1E1814] border border-dashed border-[#ECE7F3] dark:border-[#5626A8]/15 opacity-70 hover:opacity-100 hover:border-[#9B78EA]/40 flex items-center space-x-3 text-left font-sans transition-all duration-300 cursor-pointer w-full"
                            >
                              <div className="p-2.5 bg-[#ECE7F3] dark:bg-[#14100D] text-[#6B5A48] dark:text-[#6B5A48] rounded-2xl shrink-0 border border-[#ECE7F3]/20">
                                <Lock className="w-4 h-4 text-[#8A7A6A]" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-serif font-black text-[#8A7A6A] tracking-wide">???</span>
                                  <span className="text-[7.5px] bg-[#F5F2FD] dark:bg-[#14100D] text-[#8A7A6A] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">Commun</span>
                                </div>
                                <p className="text-[9.5px] text-[#8656E6] dark:text-[#9B78EA] leading-normal mt-0.5 flex items-center gap-1">
                                  <KeyRound className="w-2.5 h-2.5 shrink-0" />
                                  Énigme à découvrir
                                </p>
                              </div>
                            </button>
                          );
                        }

                        // If difficult & Locked: shown as mysterious but name/presence is revealed!
                        if (!isSimple && !isUnlocked) {
                          let rarityBadge = "Rare";
                          let colorStyle = "bg-[#8656E6]/5 text-[#7C3AED] dark:text-[#9B78EA] border-[#8656E6]/10";
                          if (ach.rarity === 'epic') {
                            rarityBadge = "Épique";
                            colorStyle = "bg-[#6A2FCF]/5 text-[#8656E6] border-[#6A2FCF]/10";
                          } else if (ach.rarity === 'mythic') {
                            rarityBadge = "Mythique";
                            colorStyle = "bg-black/35 text-white border-[#8656E6]/20 shadow-xs";
                          }

                          return (
                            <button
                              type="button"
                              key={ach.id}
                              onClick={() => setSelectedAchievement(ach)}
                              title="Cliquer pour révéler l'énigme"
                              className={`p-3 rounded-2xl border flex items-center space-x-3 text-left font-sans transition-all duration-300 hover:scale-[1.01] cursor-pointer w-full ${colorStyle}`}
                            >
                              <div className="p-2.5 bg-[#8656E6]/10 rounded-2xl shrink-0">
                                <Lock className="w-4 h-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-serif font-black tracking-wide line-clamp-1">{ach.title}</span>
                                  <span className="text-[7.5px] bg-black/10 dark:bg-white/10 px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">{rarityBadge}</span>
                                </div>
                                <p className="text-[9.5px] leading-normal mt-0.5 opacity-90 italic pr-2 flex items-center gap-1">
                                  <KeyRound className="w-2.5 h-2.5 shrink-0" />
                                  Énigme à découvrir
                                </p>
                              </div>
                            </button>
                          );
                        }

                        // Unlocked achievements: Full detailed gorgeous layout!
                        let rarityBadge = "Commun";
                        let cardStyle = "bg-[#FAF8FD] dark:bg-[#1E1814] border-[#D7C9F7] dark:border-[#5626A8]/15 text-[#14100D] dark:text-[#F5F2FD]";
                        let glowClass = "";
                        let iconClass = "bg-[#ECE7F3] text-[#3A2F27] dark:bg-[#1E1814] dark:text-[#D7C9F7]";

                        if (ach.rarity === 'rare') {
                          rarityBadge = "Rare";
                          cardStyle = "bg-[#8656E6]/5 border-[#8656E6]/20 dark:bg-[#5626A8]/10 text-[#14100D] dark:text-[#FAF8FD]";
                          iconClass = "bg-[#8656E6]/15 text-[#7C3AED] dark:text-[#B9A2F1]";
                        } else if (ach.rarity === 'epic') {
                          rarityBadge = "Épique";
                          cardStyle = "bg-[#5626A8] text-white border-[#6A2FCF]";
                          glowClass = "shadow-lg shadow-[#5626A8]/25";
                          iconClass = "bg-[#7C3AED] text-white";
                        } else if (ach.rarity === 'mythic') {
                          rarityBadge = "Mythique";
                          cardStyle = "bg-black text-white border-[#8656E6]/40 relative overflow-hidden";
                          glowClass = "shadow-2xl shadow-[#5626A8]/50 border-l-4 border-l-purple-500";
                          iconClass = "bg-[#8656E6] text-white animate-pulse";
                        }

                        return (
                          <button
                            type="button"
                            key={ach.id}
                            onClick={() => setSelectedAchievement(ach)}
                            title="Cliquer pour revoir le détail"
                            className={`p-3 rounded-2xl border flex items-center space-x-3 text-left font-sans transition hover:scale-[1.01] duration-150 cursor-pointer w-full ${cardStyle} ${glowClass}`}
                          >
                            <div className={`p-2.5 rounded-2xl shrink-0 shadow-xs ${iconClass}`}>
                              {achievementsTab === 'author' ? <PenTool className="w-4 h-4" /> : <BookOpen className="w-4 h-4" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-serif font-black tracking-wide leading-none">{ach.title}</span>
                                <span className={`text-[7px] font-mono font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider shrink-0 bg-black/10 text-[#3A2F27] dark:text-[#D7C9F7] border border-black/10`}>
                                  {rarityBadge}
                                </span>
                              </div>
                              <p className="text-[9.5px] leading-relaxed mt-1 opacity-90">{ach.realDesc}</p>
                              {ach.unlockedDate && (
                                <p className="text-[8.5px] text-[#8A7A6A] font-mono mt-0.5">
                                  Obtenu le {ach.unlockedDate}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}

                      {filteredList.length === 0 && (
                        <div className="col-span-2 py-8 text-center text-[#8A7A6A] text-xs">
                          Aucun trophée ne correspond à ta recherche.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

            </div>

            {/* CONFIDENTIAL ADMINISTRATOR FLAG SECTION */}
            {(() => {
              const isAdminView = currentUser.role === 'Administrateur';
              if (!isAdminView) return null;

              return (
                <div className="mt-4 p-4 bg-[#5626A8]/20 border border-[#8656E6]/25 rounded-2xl space-y-2 text-left">
                  <div className="flex items-center space-x-1.5 text-[#9B78EA] dark:text-[#B9A2F1] font-bold text-xs uppercase tracking-wider">
                    <Award className="w-4 h-4 text-[#9B78EA]" />
                    <span>Statut de Certification (Réservé à l'Administration)</span>
                  </div>
                  <div className="text-[10.5px] text-[#D7C9F7] space-y-1 leading-normal">
                    <p>
                      Auteur de lecture analysé : <strong className="text-white font-black">{currentUser.username}</strong> ({displayRole(currentUser.role)})
                    </p>
                    <p>
                      Conformité de certification automatique :{' '}
                      {currentUser.isVerified ? (
                        <span className="text-[#9B78EA] font-bold bg-[#9B78EA]/10 px-2 py-0.5 rounded-full text-[9px] uppercase border border-[#8656E6]/20">
                          ✓ CERTIFIÉ AUTOMATIQUEMENT
                        </span>
                      ) : currentUser.role === 'Auteur' ? (
                        <span className="text-[#8A7A6A] font-bold bg-black/40 px-2 py-0.5 rounded-full text-[9px] uppercase border border-[#5626A8]/20">
                          NON CERTIFIÉ (seuil de 80% des accomplissements auteur non atteint)
                        </span>
                      ) : (
                        <span className="text-[#8A7A6A] font-bold bg-black/40 px-2 py-0.5 rounded-full text-[9px] uppercase border border-[#5626A8]/20">
                          NON APPLICABLE (certification réservée aux auteurs)
                        </span>
                      )}
                    </p>
                    {currentUser.role === 'Auteur' && (
                      <p className="text-[#9B78EA] text-[10px] bg-[#5626A8]/20 p-2 rounded-lg border border-[#5626A8]/25 mt-1">
                        ✓ Les comptes Auteur bénéficient de la certification automatique dès le franchissement du seuil de 80% des trophées d'Écriture.
                      </p>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Bottom Actions footer */}
            <div className="mt-5 pt-3 border-t border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-end font-sans">
              <button
                onClick={() => {
                  setShowAllAchievements(false);
                  setAchievementsSearch('');
                }}
                className="min-h-[44px] px-5 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition cursor-pointer text-center bg-[#7C3AED] hover:bg-[#5626A8] text-white"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9bis. ÉNIGME D'UN BADGE (clic sur n'importe quel trophée) */}
      {selectedAchievement && (() => {
        const ach = selectedAchievement;
        const enigma = getAchievementEnigma(ach);
        const isUnlocked = ach.isUnlocked;
        const isHidden = ach.difficulty === 'facile' && !isUnlocked; // badge caché
        const rarityLabel = ach.rarity === 'mythic' ? 'Mythique'
          : ach.rarity === 'epic' ? 'Épique'
          : ach.rarity === 'rare' ? 'Rare' : 'Commun';
        // Pour un badge caché, on n'affiche jamais son vrai titre.
        const displayTitle = isUnlocked || ach.difficulty === 'difficile' ? ach.title : '??? — Badge mystère';

        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in font-sans"
            onClick={() => setSelectedAchievement(null)}
          >
            <div
              className="bg-white dark:bg-[#15151F] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-3xl max-w-sm w-full p-6 shadow-2xl relative text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setSelectedAchievement(null)}
                className="absolute top-0 right-1 p-1.5 rounded-full text-[#8A7A6A] hover:text-[#7C3AED] hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814] transition"
                title="Fermer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2.5 mb-3">
                <div className={`p-2.5 rounded-2xl shrink-0 ${isUnlocked ? 'bg-[#7C3AED] text-white' : 'bg-[#8656E6]/10 text-[#7C3AED] dark:text-[#9B78EA]'}`}>
                  {isUnlocked ? <Trophy className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-widest font-black text-[#8656E6]">
                    {isUnlocked ? 'Trophée débloqué' : 'Énigme'}
                  </p>
                  <h3 className="text-sm font-serif font-black text-[#14100D] dark:text-white leading-tight line-clamp-2">
                    {displayTitle}
                  </h3>
                </div>
              </div>

              <span className="inline-block text-[8px] bg-[#8656E6]/10 text-[#7C3AED] dark:text-[#B9A2F1] px-2 py-0.5 rounded-full font-black uppercase tracking-wider mb-3">
                {rarityLabel}{isHidden ? ' • Caché' : ''}
              </span>

              {isUnlocked ? (
                <div className="space-y-2">
                  <p className="text-xs text-[#3A2F27] dark:text-[#ECE7F3] leading-relaxed">{ach.realDesc}</p>
                  {ach.unlockedDate && (
                    <p className="text-[10px] text-[#8A7A6A] font-mono">Obtenu le {ach.unlockedDate}</p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {/* L'énigme : citation poétique */}
                  <blockquote className="text-[13px] font-serif italic text-[#1E1814] dark:text-[#F5F2FD] leading-relaxed border-l-2 border-[#8656E6]/50 pl-3">
                    {enigma.riddle}
                  </blockquote>
                  {/* L'indice d'action qui aide à progresser */}
                  <div className="flex items-start gap-2 bg-[#8656E6]/5 border border-[#8656E6]/15 rounded-xl p-3">
                    <Sparkles className="w-3.5 h-3.5 text-[#8656E6] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[9px] uppercase tracking-wider font-black text-[#8656E6] mb-0.5">Indice</p>
                      <p className="text-[11px] text-[#3A2F27] dark:text-[#ECE7F3] leading-snug">{enigma.hint}</p>
                    </div>
                  </div>
                  {isHidden && (
                    <p className="text-[9.5px] text-[#8A7A6A] italic leading-snug">
                      Ce badge reste secret : sa nature exacte ne se révélera qu'une fois débloqué.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* 10. EDIT STORY METADATA OVERLAY MODAL */}
      {editingStoryMeta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in font-sans">
          <div className="bg-white dark:bg-[#15151F] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-2xl max-w-md w-full p-6 shadow-2xl relative text-left">
            <button
              onClick={() => setEditingStoryMeta(null)}
              className="absolute top-4 right-4 text-[#8A7A6A] hover:text-[#3A2F27] dark:hover:text-[#ECE7F3] text-base transition font-black cursor-pointer"
            >
              ✕
            </button>
            <div className="space-y-4">
              <div className="flex items-center space-x-2 pb-2 border-b border-[#F5F2FD] dark:border-[#3A2F27]/50">
                <Edit className="w-4 h-4 text-[#7C3AED]" />
                <h3 className="font-serif font-black text-sm text-[#14100D] dark:text-[#FAF8FD] leading-tight">
                  Modifier les métadonnées de l'œuvre
                </h3>
              </div>

              <form onSubmit={handleSaveStoryMetaSubmit} className="space-y-3.5 max-h-[420px] overflow-y-auto pr-1">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6B5A48] mb-1">Titre de l'histoire</label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#D7C9F7] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#7C3AED] text-[#14100D] dark:text-[#F5F2FD]"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6B5A48] mb-1">Synopsis / Description</label>
                  <textarea
                    required
                    rows={3}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#D7C9F7] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#7C3AED] resize-none text-[#14100D] dark:text-[#F5F2FD]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6B5A48] mb-1">Genre</label>
                    <select
                      value={editGenre}
                      onChange={(e) => setEditGenre(e.target.value)}
                      className="w-full bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#D7C9F7] dark:border-[#3A2F27] rounded-xl px-2 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#7C3AED] text-[#14100D] dark:text-[#F5F2FD]"
                    >
                      {GENRES.map(g => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6B5A48] mb-1">Classification d'âge</label>
                    <select
                      value={editAgeRating}
                      onChange={(e) => setEditAgeRating(e.target.value as any)}
                      className="w-full bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#D7C9F7] dark:border-[#3A2F27] rounded-xl px-2 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#7C3AED] text-[#14100D] dark:text-[#F5F2FD]"
                    >
                      <option value="all">Tout Public</option>
                      <option value="12">12 Ans & Plus</option>
                      <option value="16">Ado Averti (16+)</option>
                      <option value="18">Strict (+18)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6B5A48] mb-1">Mots-clés / Tags (séparés par une virgule)</label>
                  <input
                    type="text"
                    placeholder="Ex: Cyberpunk, Romancé, Enquête"
                    value={editTags}
                    onChange={(e) => setEditTags(e.target.value)}
                    className="w-full bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#D7C9F7] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#7C3AED] text-[#14100D] dark:text-[#F5F2FD]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#F5F2FD] dark:border-[#3A2F27]">
                  <button
                    type="button"
                    onClick={() => setEditingStoryMeta(null)}
                    className="w-full py-2 bg-[#F5F2FD] dark:bg-[#14100D] hover:bg-[#ECE7F3] dark:hover:bg-[#1E1814] text-[#3A2F27] dark:text-[#ECE7F3] rounded-xl text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="w-full py-2 bg-[#7C3AED] hover:bg-[#6A2FCF] text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition cursor-pointer shadow-md shadow-[#8656E6]/10"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 11. STORY METADATA DELETE CONFIRMATION OVERLAY MODAL */}
      {storyToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in font-sans">
          <div className="bg-white dark:bg-[#15151F] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-2xl max-w-sm w-full p-6 shadow-2xl relative text-center">
            <div className="space-y-4">
              <div className="w-12 h-12 bg-red-500/10 text-red-500 rounded-full flex items-center justify-center mx-auto mb-2 animate-pulse">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-black text-base text-[#14100D] dark:text-[#FAF8FD] leading-tight">
                Supprimer "{storyToDelete.title}" ?
              </h3>
              <p className="text-xs text-[#8A7A6A] dark:text-[#8A7A6A] leading-relaxed font-sans">
                Cette action est irréversible. L'œuvre, ses chapitres parus, ses brouillons associés, ses commentaires et ses statistiques de lecture seront définitivement effacés de la plateforme.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2 font-sans">
                <button
                  id="profile-delete-cancel"
                  onClick={() => setStoryToDelete(null)}
                  className="w-full py-2 bg-[#F5F2FD] dark:bg-[#14100D] hover:bg-[#ECE7F3] dark:hover:bg-[#1E1814] text-[#1E1814] dark:text-[#ECE7F3] rounded-xl text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  id="profile-delete-ok"
                  onClick={() => {
                    onDeleteStory(storyToDelete.id);
                    setStoryToDelete(null);
                  }}
                  className="w-full py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition shadow-lg shadow-red-500/10 cursor-pointer"
                >
                  Confirmer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 12. PLUME SETTINGS OVERLAY MODAL */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-sm animate-fade-in font-sans select-none">
          <div role="dialog" aria-modal="true" aria-label="Paramètres" className="bg-[#FAF8FD] dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[22px] max-w-xl w-full h-[85vh] sm:h-[620px] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none relative flex flex-col overflow-hidden text-left">
            
            {selectedSettingsSection === null ? (
              /* =========================================================================
                 SETTINGS ROOT: MAIN VERTICAL LIST VIEW
                 ========================================================================= */
              <>
                {/* Header */}
                <div className="px-5 py-4 border-b border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-between shrink-0">
                  <div className="flex items-center space-x-2 text-[#6A2FCF] font-bold">
                    <Settings className="w-4 h-4 text-[#7C3AED] stroke-[2.5]" />
                    <span className="font-serif font-bold text-2xl tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">
                      Paramètres
                    </span>
                  </div>
                  <button
                    onClick={() => setIsSettingsOpen(false)}
                    className="w-11 h-11 flex items-center justify-center rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FBF7EF] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#EBE4FB] dark:hover:text-[#241A14] transition font-black text-sm cursor-pointer"
                    title="Fermer les paramètres"
                  >
                    ✕
                  </button>
                </div>

                {/* Status Toast Notification banner inside Settings */}
                {showStatusToast && (
                  <div className="mx-5 mt-4 px-4 py-2 bg-[#EBE4FB] text-[#241A14] text-sm font-extrabold rounded-full border-[1.5px] border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] flex items-center justify-between animate-fade-in">
                    <span>{showStatusToast}</span>
                    <button onClick={() => setShowStatusToast(null)} className="font-black text-[#241A14] ml-2 text-xs">✕</button>
                  </div>
                )}

                {/* Vertical list layout details */}
                <div className="flex-1 overflow-y-auto p-5 select-none space-y-3">
                  <p className="plume-hand text-lg text-[#6B5A48] dark:text-[#B8A992] -rotate-1 leading-snug mb-4">
                    Règle ton compte, ta confidentialité et tes préférences.
                  </p>

                  {[
                    { id: 'account', name: 'Compte', icon: UserIcon, desc: 'Identité principale et statistiques littéraires privées' },
                    { id: 'privacy', name: 'Confidentialité', icon: Lock, desc: 'Profil privé, abonnés et ce que les autres voient' },
                    { id: 'reading', name: 'Lecture', icon: BookOpen, desc: 'Taille du texte, polices et thèmes' },
                    ...(currentUser.role !== 'Lecteur' ? [{ id: 'write', name: 'Écriture', icon: PenTool, desc: 'Configurations auteur, brouillons et dossiers' }] : []),
                    { id: 'notifications', name: 'Notifications', icon: Sparkles, desc: 'Paramètres d’alertes de chapitre et de suivis' },
                    { id: 'security', name: 'Sécurité', icon: CheckCircle, desc: 'Changement de mot de passe et connexions' },
                    { id: 'about', name: 'À propos', icon: Sliders, desc: 'Politiques de confidentialité et assistance' }
                  ].map((tab) => {
                    const IconComponent = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        id={`settings-item-${tab.id}`}
                        onClick={() => {
                          setSelectedSettingsSection(tab.id as any);
                          setActiveSettingsTab(tab.id as any);
                        }}
                        className="w-full flex items-center justify-between p-3.5 bg-[#FBF7EF] dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] hover:shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:hover:shadow-none rounded-[20px] transition-all duration-200 cursor-pointer text-left group"
                      >
                        <div className="flex items-center space-x-3">
                          <div className="p-2 bg-[#EBE4FB] border-[1.5px] border-[#ECE7F3] rounded-full text-[#241A14] shrink-0 group-hover:bg-[#9B78EA] transition duration-200">
                            <IconComponent className="w-4 h-4 stroke-[2]" />
                          </div>
                          <div>
                            <span className="block font-serif text-base font-bold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] transition">
                              {tab.name}
                            </span>
                            <span className="block text-xs text-[#6B5A48] dark:text-[#B8A992] mt-0.5 leading-snug">
                              {tab.desc}
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#6B5A48] group-hover:text-[#7C3AED] group-hover:translate-x-0.5 transition duration-200 shrink-0" />
                      </button>
                    );
                  })}

                  <div className="flex flex-col items-center justify-center pt-6 mt-4 border-t border-[#ECE7F3] dark:border-[#3A2F27]/50 text-center text-[#8A7A6A] dark:text-[#6B5A48] select-none">
                    <span className="text-[8px] font-mono tracking-widest uppercase font-black">PLUME MOBILE v1.4.0</span>
                    <span className="text-[8px] font-serif italic mt-1 pb-2">Écritures & Lectures</span>
                  </div>
                </div>

                {/* Footer close option */}
                <div className="px-5 py-3 border-t border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-end bg-[#FBF7EF] dark:bg-[#1E1814] shrink-0 font-sans">
                  <button
                    onClick={() => setIsSettingsOpen(false)}
                    className="min-h-[44px] px-5 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition cursor-pointer text-center sm:w-auto bg-white dark:bg-[#14100D] hover:bg-[#EBE4FB] text-[#241A14] dark:text-[#ECE7F3] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27]"
                  >
                    Fermer
                  </button>
                </div>
              </>
            ) : (
              /* =========================================================================
                 SETTINGS DETAIL: EXPANDED DETAILED CATEGORY VIEW
                 ========================================================================= */
              <>
                {/* Header inside detailed view */}
                <div className="px-5 py-4 border-b border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-between shrink-0">
                  <button
                    onClick={() => setSelectedSettingsSection(null)}
                    className="p-1 px-2.5 text-[#6A2FCF] dark:text-[#9B78EA] hover:bg-[#7C3AED]/10 transition cursor-pointer flex items-center gap-1.5 border border-[#8656E6]/15 rounded-xl text-[10px] font-black uppercase tracking-wide"
                    title="Retour"
                  >
                    <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
                    <span>Retour</span>
                  </button>

                  <h3 className="font-serif font-black text-xs uppercase tracking-wider text-[#6A2FCF] dark:text-[#9B78EA]">
                    {activeSettingsTab === 'account' && "Mon Compte"}
                    {activeSettingsTab === 'privacy' && "Confidentialité"}
                    {activeSettingsTab === 'reading' && "Préférences de Lecture"}
                    {activeSettingsTab === 'write' && "Configuration d'Écriture"}
                    {activeSettingsTab === 'notifications' && "Alertes & Cloches"}
                    {activeSettingsTab === 'security' && "Sécurité du Compte"}
                    {activeSettingsTab === 'about' && "Aide & À propos"}
                  </h3>

                  <button
                    onClick={() => setIsSettingsOpen(false)}
                    className="w-11 h-11 flex items-center justify-center rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FBF7EF] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#EBE4FB] dark:hover:text-[#241A14] transition font-black text-sm cursor-pointer"
                    title="Fermer les paramètres"
                  >
                    ✕
                  </button>
                </div>

                {/* Status Toast Notification banner inside Settings */}
                {showStatusToast && (
                  <div className="mx-5 mt-4 px-4 py-2 bg-[#EBE4FB] text-[#241A14] text-sm font-extrabold rounded-full border-[1.5px] border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] flex items-center justify-between animate-fade-in font-sans">
                    <span>{showStatusToast}</span>
                    <button onClick={() => setShowStatusToast(null)} className="font-black text-[#241A14] ml-2 text-xs">✕</button>
                  </div>
                )}

                {/* Scrollable contents */}
                <div className="flex-1 overflow-y-auto p-5 select-none space-y-6">

                  {/* =========================================================================
                      TAB: ACCOUNT
                      ========================================================================= */}
                  {activeSettingsTab === 'account' && (
                    <div className="space-y-5 animate-scale-up">
                      <p className="text-[10px] text-[#8A7A6A] font-serif leading-relaxed">
                      Ton nom, ton e-mail et ton type de compte.
                    </p>

                    {/* Section: Modifier le profil */}
                    <div className="space-y-4 bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl shadow-sm">
                      <h4 className="text-[10px] font-black uppercase text-[#3A2F27] dark:text-[#D7C9F7] tracking-wider">
                        Modifier le profil
                      </h4>
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label className="text-[9px] uppercase font-black tracking-wider text-[#8A7A6A]">Nom d'utilisateur</label>
                          <input
                            type="text"
                            value={localUsername}
                            onChange={(e) => setLocalUsername(e.target.value)}
                            className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#14100D] dark:text-white px-3 py-2 rounded-xl text-xs focus:border-[#7C3AED] focus:outline-none font-medium"
                          />
                          <p className="text-[8.5px] text-[#8A7A6A] leading-snug">
                            {isAdmin
                              ? 'Modification sans restriction.'
                              : usernameLockedUntil
                                ? `Modifiable à partir du ${fmtDate(usernameLockedUntil)} (1 fois / 30 jours).`
                                : 'Modifiable une seule fois tous les 30 jours.'}
                          </p>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] uppercase font-black tracking-wider text-[#8A7A6A]">Biographie (Présentation)</label>
                          <textarea
                            value={localBio}
                            onChange={(e) => setLocalBio(e.target.value)}
                            rows={3}
                            className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#14100D] dark:text-white px-3 py-2 rounded-xl text-xs focus:border-[#7C3AED] focus:outline-none font-medium leading-relaxed"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Section: Mail Update */}
                    <div className="space-y-3 bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl">
                      <h4 className="text-[10px] font-black uppercase text-[#3A2F27] dark:text-[#D7C9F7] tracking-wider">
                        Adresse E-mail
                      </h4>
                      <input
                        type="email"
                        value={localEmail}
                        onChange={(e) => { setLocalEmail(e.target.value); setEmailOtpSent(false); setEmailOtpCode(''); }}
                        className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#14100D] dark:text-white px-3 py-2 rounded-xl text-xs focus:border-[#7C3AED] focus:outline-none font-medium"
                      />
                      {emailChanged && emailOtpSent && !isAdmin && (
                        <div className="space-y-1">
                          <label className="text-[9px] uppercase font-black tracking-wider text-[#8656E6]">Code de confirmation reçu par e-mail</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            placeholder="123456"
                            value={emailOtpCode}
                            onChange={(e) => setEmailOtpCode(e.target.value.replace(/\D/g, ''))}
                            className="w-full bg-white dark:bg-[#14100D] border border-[#9B78EA] text-[#14100D] dark:text-white px-3 py-2 rounded-xl text-xs tracking-[0.3em] font-bold focus:border-[#7C3AED] focus:outline-none"
                          />
                          <p className="text-[8.5px] text-[#8A7A6A] leading-snug">
                            Un code à 6 chiffres a été envoyé à la nouvelle adresse pour prouver qu'elle t'appartient.
                          </p>
                        </div>
                      )}
                      <p className="text-[8.5px] text-[#8A7A6A] leading-snug">
                        {isAdmin
                          ? 'Administrateur : modification sans restriction.'
                          : emailLockedUntil
                            ? `Modifiable à partir du ${fmtDate(emailLockedUntil)} (1 fois / 90 jours).`
                            : 'Modifiable une seule fois tous les 90 jours. Un code de confirmation sera envoyé à la nouvelle adresse.'}
                      </p>
                    </div>

                    {/* Bouton de sauvegarde — apparaît dès qu'un champ d'identité change */}
                    {profileDirty && (
                      <button
                        id="save-profile-btn"
                        onClick={handleSaveProfile}
                        disabled={isSavingProfile}
                        className={`w-full py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-md ${
                          isSavingProfile
                            ? 'bg-[#9B78EA] text-white cursor-not-allowed'
                            : 'bg-[#7C3AED] hover:bg-[#6A2FCF] text-white cursor-pointer active:scale-[0.99]'
                        }`}
                      >
                        {isSavingProfile ? (
                          <>
                            <span className="w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                            <span>Enregistrement…</span>
                          </>
                        ) : (
                          <>
                            <Save className="w-4 h-4" />
                            <span>Enregistrer les modifications</span>
                          </>
                        )}
                      </button>
                    )}

                    {/* Section: Type de compte */}
                    <div className="space-y-3 bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl">
                      <h4 className="text-[10px] font-black uppercase text-[#7C3AED] dark:text-[#9B78EA] tracking-wider">
                        Type de compte
                      </h4>

                      {currentUser.hasChangedRole ? (
                        <div className="p-3 bg-[#8656E6]/5 dark:bg-[#06060A] border border-[#8656E6]/10 rounded-xl space-y-1">
                          <p className="text-[11px] text-[#14100D] dark:text-[#D7C9F7] font-medium leading-tight">
                            Tu as déjà utilisé ton unique changement.
                          </p>
                          <p className="text-[9px] text-[#8A7A6A]">
                            Chaque compte Plume est verrouillé sur son type définitif (actuellement : {displayRole(currentUser.role)}) pour préserver l'équilibre de sa bibliographie.
                          </p>
                        </div>
                      ) : currentUser.role === 'Administrateur' ? (
                        <div className="p-3 bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl">
                          <p className="text-[10px] text-[#8A7A6A]">
                            Ce type de compte est imposé pour ce compte.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-[10px] text-[#6B5A48] leading-relaxed">
                            Choisis ton type de compte. <strong className="text-[#7C3AED] dark:text-[#9B78EA]">Cette action n'est réalisable qu'une seule fois !</strong>
                          </p>

                          <div className="space-y-2">
                            {[
                              { id: 'Lecteur', name: 'Lecteur', desc: 'Découvrir en lecture et rédiger des commentaires.' },
                              { id: 'Auteur', name: 'Auteur', desc: 'Composer et publier des récits officiels.' }
                            ].map((item) => {
                              const isSelected = selectedRoleType === item.id;
                              return (
                                <button
                                  key={item.id}
                                  onClick={() => setSelectedRoleType(item.id as UserRole)}
                                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#7C3AED]/5 dark:bg-[#5626A8]/10 border-[#6A2FCF] text-[#14100D] dark:text-white'
                                      : 'bg-white dark:bg-[#14100D] border-[#ECE7F3] dark:border-[#3A2F27] text-[#4A3B2F] dark:text-[#8A7A6A] hover:bg-[#FAF8FD]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-[10.5px]">{item.name}</span>
                                    {isSelected && <Check className="w-3.5 h-3.5 text-[#6A2FCF]" />}
                                  </div>
                                  <p className="text-[9px] text-[#6B5A48] dark:text-[#6B5A48] mt-0.5 leading-snug">
                                    {item.desc}
                                  </p>
                                </button>
                              );
                            })}

                            {selectedRoleType !== currentUser.role && (
                              <button
                                onClick={() => setShowRoleChangeConfirm(true)}
                                className="w-full mt-2 py-2 bg-[#7C3AED] hover:bg-[#5626A8] text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition shadow-md cursor-pointer"
                              >
                                Confirmer la modification unique
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* PRIVATE AUDIENCE STATS (Moved from public profile) */}
                    <div className="w-full bg-[#5626A8]/10 to-black/30 p-4 rounded-2xl border border-[#6A2FCF]/20 text-left space-y-3 font-sans">
                      <div className="flex items-center space-x-2 text-[10px] font-black uppercase text-[#9B78EA] tracking-wider">
                        <Sliders className="w-4 h-4 text-[#9B78EA] stroke-2" />
                        <span>Mes statistiques privées</span>
                      </div>
                      
                      <p className="text-[9.5px] text-[#8A7A6A] leading-relaxed font-serif">
                        Ces chiffres ne sont visibles que par toi.
                      </p>

                      <div className="grid grid-cols-2 min-[420px]:grid-cols-4 gap-2 text-center pt-1">
                        <div className="p-2.5 bg-white/70 dark:bg-black/45 rounded-xl border border-[#8656E6]/10 dark:border-white/5">
                          <span className="text-[8px] block text-[#6B5A48] dark:text-[#8A7A6A] uppercase font-bold tracking-wider">Vues</span>
                          <span className="font-mono text-sm font-black text-[#9B78EA] block mt-1">{totalViews}</span>
                          <span className="text-[7px] text-[#6B5A48] block leading-tight mt-0.5">Visites</span>
                        </div>

                        <div className="p-2.5 bg-white/70 dark:bg-black/45 rounded-xl border border-[#8656E6]/10 dark:border-white/5">
                          <span className="text-[8px] block text-[#6B5A48] dark:text-[#8A7A6A] uppercase font-bold tracking-wider">Lectures</span>
                          <span className="font-mono text-sm font-black text-[#9B78EA] block mt-1">{totalReads}</span>
                          <span className="text-[7px] text-[#6B5A48] block leading-tight mt-0.5">Finition</span>
                        </div>

                        <div className="p-2.5 bg-white/70 dark:bg-black/45 rounded-xl border border-[#8656E6]/10 dark:border-white/5">
                          <span className="text-[8px] block text-[#6B5A48] dark:text-[#8A7A6A] uppercase font-bold tracking-wider">Mentions</span>
                          <span className="font-mono text-sm font-black text-rose-400 block mt-1">{totalLikes}</span>
                          <span className="text-[7px] text-[#6B5A48] block leading-tight mt-0.5">Votes</span>
                        </div>

                        <div className="p-2.5 bg-white/70 dark:bg-black/45 rounded-xl border border-[#8656E6]/10 dark:border-white/5">
                          <span className="text-[8px] block text-[#6B5A48] dark:text-[#8A7A6A] uppercase font-bold tracking-wider">Fidélité</span>
                          <span className="font-mono text-sm font-black text-[#9B78EA] block mt-1">
                            {totalViews > 0 ? ((totalReads / totalViews) * 100).toFixed(1) : "0.0"}%
                          </span>
                          <span className="text-[7px] text-[#6B5A48] block leading-tight mt-0.5">Complétion</span>
                        </div>
                      </div>
                    </div>

                    {/* Section: Créer un mot de passe (comptes Google sans MDP).
                        Permet ensuite la connexion par e-mail + mot de passe. */}
                    {isOwnProfile && currentUser.hasPassword === false && (
                      <div className="p-4 bg-[#8656E6]/5 border border-[#8656E6]/15 rounded-2xl space-y-2.5">
                        <div className="space-y-0.5">
                          <span className="text-[10px] font-black uppercase text-[#7C3AED] dark:text-[#9B78EA] tracking-wider flex items-center gap-1.5">
                            <KeyRound className="w-3.5 h-3.5" /> Créer un mot de passe
                          </span>
                          <span className="text-[9px] text-[#6B5A48] block font-medium leading-snug">
                            Ton compte a été créé avec Google. Ajoute un mot de passe pour aussi te connecter par e-mail.
                          </span>
                        </div>
                        <input
                          type="password"
                          value={newPwd}
                          onChange={(e) => setNewPwd(e.target.value)}
                          placeholder="Nouveau mot de passe"
                          autoComplete="new-password"
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#8656E6] dark:text-white"
                        />
                        <input
                          type="password"
                          value={newPwdConfirm}
                          onChange={(e) => setNewPwdConfirm(e.target.value)}
                          placeholder="Confirmer le mot de passe"
                          autoComplete="new-password"
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#8656E6] dark:text-white"
                        />
                        {pwdMsg && (
                          <p className={`text-[10px] font-bold ${pwdMsg.type === 'ok' ? 'text-[#7C3AED] dark:text-[#9B78EA]' : 'text-red-600 dark:text-red-400'}`}>
                            {pwdMsg.type === 'ok' ? '✓ ' : ''}{pwdMsg.text}
                          </p>
                        )}
                        <button
                          onClick={handleCreatePassword}
                          disabled={pwdBusy}
                          className="w-full py-2 bg-[#7C3AED] hover:bg-[#6A2FCF] disabled:opacity-60 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition cursor-pointer"
                        >
                          {pwdBusy ? 'Création…' : 'Créer le mot de passe'}
                        </button>
                      </div>
                    )}

                    {/* Section: Déconnexion (garde la session sinon persistante) */}
                    <div className="p-4 bg-[#FAF8FD] dark:bg-[#1E1814]/40 border border-[#ECE7F3]/60 dark:border-[#3A2F27] rounded-2xl flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <span className="text-[10px] font-black uppercase text-[#4A3B2F] dark:text-[#D7C9F7] tracking-wider block">Session</span>
                        <span className="text-[9px] text-[#6B5A48] block font-medium">Te déconnecter de cet appareil.</span>
                      </div>
                      <button
                        id="settings-logout-btn"
                        onClick={() => {
                          if (window.confirm('Se déconnecter de PLUME sur cet appareil ?')) {
                            setIsSettingsOpen(false);
                            onLogout?.();
                          }
                        }}
                        className="shrink-0 whitespace-nowrap py-2 px-3 bg-[#ECE7F3] hover:bg-[#D7C9F7] dark:bg-[#1E1814] dark:hover:bg-[#3A2F27] text-[#3A2F27] dark:text-[#F5F2FD] rounded-xl text-[9px] font-black uppercase tracking-wider transition cursor-pointer flex items-center gap-1.5"
                      >
                        <LogOut className="w-3.5 h-3.5" /> Déconnexion
                      </button>
                    </div>

                    {/* Section: Supprimer le compte */}
                    <div className="p-4 bg-red-500/5 border border-red-500/10 rounded-2xl flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <span className="text-[10px] font-black uppercase text-red-500 tracking-wider block">Zone dangereuse</span>
                        <span className="text-[9px] text-[#6B5A48] block font-medium">Toutes tes données Plume seront effacées pour toujours.</span>
                      </div>
                      <button
                        onClick={async () => {
                          const confirmDelete = window.confirm("ATTENTION : Veux-tu vraiment supprimer ton compte Plume pour toujours ? Cette opération est irréversible.");
                          if (!confirmDelete) return;
                          try {
                            const res = await fetch(`/api/users/${currentUser.id}`, {
                              method: 'DELETE',
                              headers: authHeaders(),
                            });
                            if (!res.ok && res.status !== 204) {
                              const data = await res.json().catch(() => ({}));
                              throw new Error(data.error || `Erreur ${res.status}`);
                            }
                            setIsSettingsOpen(false);
                            onLogout?.();
                            alert("Ton compte et tes données ont été supprimés. Au revoir !");
                          } catch (err: any) {
                            alert(`La suppression a échoué : ${err.message || 'erreur serveur'}. Réessayez plus tard.`);
                          }
                        }}
                        className="shrink-0 whitespace-nowrap py-2 px-3 bg-red-650 hover:bg-red-750 text-white rounded-xl text-[9px] font-black uppercase tracking-wider transition cursor-pointer"
                      >
                        Supprimer
                      </button>
                    </div>

                    {/* Liens légaux (requis stores) */}
                    <div className="flex items-center justify-center gap-3 pt-1 text-[9px] text-[#8A7A6A]">
                      <a href="/privacy.html" target="_blank" rel="noreferrer" className="hover:text-[#8656E6] underline">Confidentialité</a>
                      <span>·</span>
                      <a href="/terms.html" target="_blank" rel="noreferrer" className="hover:text-[#8656E6] underline">Conditions d'utilisation</a>
                    </div>
                  </div>
                )}


                {/* =========================================================================
                    TAB: PRIVACY
                    ========================================================================= */}
                {activeSettingsTab === 'privacy' && (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[10px] text-[#8A7A6A] font-serif leading-relaxed">
                      Choisis ce que les autres voient de ton activité.
                    </p>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl shadow-sm space-y-4">
                      
                      {/* Profil Privé */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Profil privé</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Seuls les abonnés que tu acceptes verront tes commentaires et favoris.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.privateProfile ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ privateProfile: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Profil passé en Privé !" : "Profil de nouveau Public !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mes abonnés */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher mes abonnés</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Permettre aux autres utilisateurs de voir la liste de mes abonnés.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showFollowers ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showFollowers: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Abonnés visibles publiquement !" : "Abonnés masqués (Privés) !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mes suivis */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher mes suivis</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Permettre aux autres utilisateurs de parcourir mes abonnements d'auteurs.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showFollowing ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showFollowing: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Suivis visibles publiquement !" : "Suivis masqués (Privés) !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mes amis */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher mes amis</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Permettre aux autres utilisateurs de voir la liste de mes amis.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showFriends ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showFriends: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Amis visibles publiquement !" : "Amis masqués (Privés) !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mes mentions */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher mes mentions</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Permettre aux autres utilisateurs de voir mes mentions reçues.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showMentions ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showMentions: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Mentions visibles publiquement !" : "Mentions masquées (Privées) !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher le nombre de livres lus */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Partager mes lectures</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Partager ta lecture en direct et ton nombre de livres terminés. Le partage reste désactivé sur un profil privé.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showBooksRead ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showBooksRead: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Partage des lectures activé !" : "Partage des lectures désactivé !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher le nombre de livres écrits */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher le nombre de livres écrits</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Afficher sur ton profil le nombre de livres que tu as écrits.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.showBooksWritten ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ showBooksWritten: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Affichage du livre écrits activé !" : "Affichage du livre écrits désactivé !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher le palmarès / les niveaux */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher mon palmarès</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Afficher ton niveau et tes trophées sur ton profil public. (Visible par défaut)</span>
                        </div>
                        <input
                          type="checkbox" role="switch"
                          checked={currentUser.showPalmares ?? true}
                          onChange={(e) => {
                            onUpdateProfile({ showPalmares: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Palmarès rendu public !" : "Palmarès masqué !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher mon sexe */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher mon sexe</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Afficher ton genre sur ton profil.</span>
                        </div>
                        <input
                          type="checkbox" role="switch"
                          checked={currentUser.showGender ?? true}
                          onChange={(e) => {
                            onUpdateProfile({ showGender: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Sexe rendu public !" : "Sexe masqué !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Afficher ma popularité Plume (auteurs uniquement) */}
                      {(currentUser.role === 'Auteur' || currentUser.role === 'Administrateur') && (
                        <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                          <div className="space-y-0.5 pr-4">
                            <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher ma popularité Plume</label>
                            <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Afficher ton niveau de popularité sur ton profil (lectures, mentions, abonnés). (Visible par défaut)</span>
                          </div>
                          <input
                            type="checkbox" role="switch"
                            checked={currentUser.showPlumePopularity ?? true}
                            onChange={(e) => {
                              onUpdateProfile({ showPlumePopularity: e.target.checked });
                              setShowStatusToast(e.target.checked ? "Popularité Plume rendue publique !" : "Popularité Plume masquée !");
                              setTimeout(() => setShowStatusToast(null), 2550);
                            }}
                            className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                          />
                        </div>
                      )}

                      {/* Vitrine des succès (étagère à trophées) */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Afficher la vitrine de mes succès</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Afficher sur ton profil les 3 trophées que tu mets en avant. (Visible par défaut)</span>
                        </div>
                        <input
                          type="checkbox" role="switch"
                          checked={showcaseEnabled}
                          onChange={(e) => {
                            toggleShowcaseEnabled(e.target.checked);
                            setShowStatusToast(e.target.checked ? "Vitrine des succès activée !" : "Vitrine des succès masquée !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Messages Privés */}
                      <div className="flex items-center justify-between pb-3 border-b border-[#F5F2FD] dark:border-[#14100D]">
                        <div className="space-y-0.5 pr-4">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Autoriser les messages privés</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Permettre aux visiteurs d'engager une discussion par messagerie interne.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.allowMessages ?? true}
                          onChange={(e) => {
                            onUpdateProfile({ allowMessages: e.target.checked });
                            setShowStatusToast(e.target.checked ? "Messages privés activés !" : "Messages privés restreints !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Qui peut me suivre */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-[#8A7A6A] uppercase tracking-widest block font-mono">Qui peut me suivre</label>
                        <select 
                          value={currentUser.whoCanFollow ?? 'all'}
                          onChange={(e) => {
                            onUpdateProfile({ whoCanFollow: e.target.value });
                            setShowStatusToast("Préférences de suivi sauvegardées !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs px-3 py-2 rounded-xl text-[#14100D] dark:text-[#ECE7F3] focus:outline-none focus:border-[#7C3AED]"
                        >
                          <option value="all">Tout le monde</option>
                          <option value="none">Personne (Bloquer les nouveaux abonnements)</option>
                        </select>
                      </div>

                      {/* Qui peut commenter */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-[#8A7A6A] uppercase tracking-widest block font-mono">Qui peut commenter mes histoires</label>
                        <select 
                          value={currentUser.whoCanComment ?? 'all'}
                          onChange={(e) => {
                            onUpdateProfile({ whoCanComment: e.target.value });
                            setShowStatusToast("Préférences de commentaires sauvegardées !");
                            setTimeout(() => setShowStatusToast(null), 2550);
                          }}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs px-3 py-2 rounded-xl text-[#14100D] dark:text-[#ECE7F3] focus:outline-none focus:border-[#7C3AED]"
                        >
                          <option value="all">Tout le monde, lecteurs connectés</option>
                          <option value="followers">Mes abonnés uniquement</option>
                          <option value="none">Personne (Désactiver l'espace commentaire)</option>
                        </select>
                      </div>

                      {/* Comptes Bloqués (liste réelle) */}
                      <div className="pt-2 space-y-1.5">
                        <label className="text-[10px] font-bold text-[#8A7A6A] uppercase tracking-widest block mb-1 font-mono">Comptes bloqués</label>
                        {renderBlockedList()}
                      </div>
                    </div>
                  </div>
                )}


                {/* =========================================================================
                    TAB: READING
                    ========================================================================= */}
                {activeSettingsTab === 'reading' && (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[10px] text-[#8A7A6A] font-serif leading-relaxed">
                      Taille du texte, police et thème de lecture.
                    </p>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-4">
                      
                      {/* Thème de lecture du texte */}
                      <div className="space-y-1.5 flex-col flex">
                        <label className="text-[10px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">Thème de rendu liseuse</label>
                        <div className="grid grid-cols-3 gap-2">
                          {['Clair', 'Sombre', 'Sépia'].map((themeName) => {
                            const isSel = (currentUser.readingTheme ?? 'Sombre') === themeName;
                            return (
                              <button
                                key={themeName}
                                onClick={() => {
                                  onUpdateProfile({ readingTheme: themeName });
                                  setShowStatusToast(`Thème liseuse défini sur ${themeName}`);
                                  setTimeout(() => setShowStatusToast(null), 2500);
                                }}
                                className={`py-1.5 px-3 rounded-xl text-[10px] uppercase tracking-wide font-black border transition cursor-pointer ${
                                  isSel 
                                    ? 'bg-[#7C3AED] text-white border-[#7C3AED]' 
                                    : 'bg-white dark:bg-[#14100D] text-[#3A2F27] dark:text-[#D7C9F7] border-[#ECE7F3] dark:border-[#3A2F27] hover:bg-[#F5F2FD]'
                                }`}
                              >
                                {themeName}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Taille du texte */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">Taille de police</label>
                        <select 
                          value={currentUser.readingFontSize ?? 'Standard'}
                          onChange={(e) => {
                            onUpdateProfile({ readingFontSize: e.target.value });
                          }}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs px-3 py-2 rounded-xl focus:outline-none"
                        >
                          <option value="Petit">Petite (12px)</option>
                          <option value="Standard">Standard (15px)</option>
                          <option value="Grand">Grande (18px)</option>
                          <option value="Tres Grand">Très Grande (22px)</option>
                        </select>
                      </div>

                      {/* Police de lecture */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">Famille typographique</label>
                        <select 
                          value={currentUser.readingFontFamily ?? 'Sans-Serif'}
                          onChange={(e) => {
                            onUpdateProfile({ readingFontFamily: e.target.value });
                          }}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs px-3 py-2 rounded-xl focus:outline-none"
                        >
                          <option value="Sans-Serif">Sans-Serif (Inter - Moderne)</option>
                          <option value="Serif">Serif (Playfair - Littéraire)</option>
                          <option value="Monospace">Monospace (JetBrains - Technique)</option>
                        </select>
                      </div>

                      {/* Mode Plein Écran */}
                      <div className="flex items-center justify-between pt-1.5 pb-2 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Cacher la barre d'onglets (Plein écran)</label>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.readingFullscreen ?? false}
                          onChange={(e) => {
                            onUpdateProfile({ readingFullscreen: e.target.checked });
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Historique de lecture */}
                      <div className="space-y-2 pt-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] font-bold text-[#4A3B2F] uppercase tracking-wider block font-mono">Historique de lecture</label>
                          <button
                            onClick={async () => {
                              if (!window.confirm("Effacer tout ton historique de lecture ? C'est définitif.")) return;
                              try {
                                const res = await fetch('/api/me/history', { method: 'DELETE', headers: authHeaders() });
                                if (!res.ok && res.status !== 204) throw new Error(`history ${res.status}`);
                                window.dispatchEvent(new CustomEvent('plume:history-cleared'));
                                setShowStatusToast("Historique de lecture effacé !");
                              } catch (e) {
                                console.error('[PLUME] Effacement historique :', e);
                                setShowStatusToast("Échec de l'effacement. Réessayez.");
                              }
                              setTimeout(() => setShowStatusToast(null), 2500);
                            }}
                            className="text-[9px] uppercase font-black text-[#7C3AED] hover:text-[#5626A8] font-serif cursor-pointer"
                          >
                            Effacer tout l’historique
                          </button>
                        </div>
                        <p className="text-[9.5px] text-[#8A7A6A] italic">Ton historique de lecture est privé : toi seul le vois.</p>
                      </div>
                    </div>
                  </div>
                )}


                {/* =========================================================================
                    TAB: WRITE
                    ========================================================================= */}
                {activeSettingsTab === 'write' && (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[10px] text-[#8A7A6A] font-serif leading-relaxed">
                      Paramètres du pupitre créateur d'histoire. Paramétrez les automatismes de composition.
                    </p>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-4">
                      
                      {/* Brouillons en cours */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Statut des Brouillons</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Réseau d'oeuvres archivées ou non-publiées.</span>
                        </div>
                        {(() => {
                          const draftCount = stories.filter((s) => s.authorId === currentUser.id && s.status === 'Brouillon').length;
                          return (
                            <span className="text-[10px] bg-[#8656E6]/10 text-[#7C3AED] px-2 py-0.5 rounded-full font-bold">
                              {draftCount} brouillon{draftCount > 1 ? 's' : ''} sauvegardé{draftCount > 1 ? 's' : ''}
                            </span>
                          );
                        })()}
                      </div>

                      {/* Confirmation suppression */}
                      <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="space-y-0.5">
                          <label className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">Confirmation avant suppression</label>
                          <span className="text-[9px] text-[#6B5A48] block font-medium">Exiger une double validation authentifiée avant de supprimer tes chapitres ou histoires.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={currentUser.confirmDeleteStory ?? true}
                          onChange={(e) => {
                            onUpdateProfile({ confirmDeleteStory: e.target.checked });
                          }}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Gestion rapide des Histoires */}
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[10px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">Vue globale du pupitre</span>
                        <div className="grid grid-cols-2 gap-2 text-center">
                          <div className="p-3 bg-white dark:bg-[#14100D] rounded-xl border border-[#ECE7F3] dark:border-[#3A2F27]">
                            <span className="block text-lg font-serif font-black text-[#7C3AED] leading-tight">
                              {stories.filter(s => s.authorId === currentUser.id && s.status === 'Publié').length}
                            </span>
                            <span className="text-[8.5px] text-[#8A7A6A] uppercase font-bold">Publiées</span>
                          </div>
                          <div className="p-3 bg-white dark:bg-[#14100D] rounded-xl border border-[#ECE7F3] dark:border-[#3A2F27]">
                            <span className="block text-lg font-serif font-black text-[#7C3AED] leading-tight">
                              {stories.filter(s => s.authorId === currentUser.id && s.status === 'Brouillon').length}
                            </span>
                            <span className="text-[8.5px] text-[#8A7A6A] uppercase font-bold font-serif">Brouillons</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}


                {/* =========================================================================
                    TAB: NOTIFICATIONS
                    ========================================================================= */}
                {activeSettingsTab === 'notifications' && (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[10px] text-[#8A7A6A] font-serif leading-relaxed">
                      Choisis les notifications que tu reçois.
                    </p>

                    {/* Autorisation push (navigateur / PWA) */}
                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Notifications push</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Recevoir les alertes même app fermée (web / PWA installée).</span>
                        </div>
                        {pushPerm === 'granted' ? (
                          <span className="text-[10px] font-black uppercase tracking-wide text-[#7C3AED] shrink-0">Activées</span>
                        ) : pushPerm === 'denied' ? (
                          <span className="text-[9px] text-[#8A7A6A] shrink-0 text-right max-w-[120px]">Bloquées : autorise-les dans le navigateur</span>
                        ) : (
                          <button onClick={enablePush} className="shrink-0 text-[10px] font-black uppercase tracking-wide bg-[#7C3AED] hover:bg-[#6A2FCF] text-white px-3 py-1.5 rounded-lg">Activer</button>
                        )}
                      </div>
                    </div>

                    {/* Sons de notification */}
                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-3.5">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Sons de notification</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Active ou coupe les sons, et règle le volume.</span>
                        </div>
                        <input type="checkbox" role="switch" checked={soundCfg.enabled} onChange={(e) => updateSound({ enabled: e.target.checked })} className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer" />
                      </div>

                      {soundCfg.enabled && (
                        <>
                          <div className="flex items-center gap-3">
                            <span className="text-[10px] text-[#6B5A48] w-14 shrink-0">Volume</span>
                            <input type="range" min={0} max={1} step={0.05} value={soundCfg.volume} onChange={(e) => updateSound({ volume: parseFloat(e.target.value) })} className="flex-1 accent-[#7C3AED]" />
                          </div>

                          {([
                            { k: 'message', label: 'Message privé' },
                            { k: 'reply', label: 'Réponse / commentaire' },
                            { k: 'groupInvite', label: 'Invitation à un groupe' },
                            { k: 'achievement', label: 'Succès débloqué' },
                          ] as { k: NotifType; label: string }[]).map((row) => (
                            <div key={row.k} className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-[#3A2F27] dark:text-[#ECE7F3]">{row.label}</span>
                              <div className="flex items-center gap-2 shrink-0">
                                <button type="button" onClick={() => playNotificationSound(row.k, true)} className="text-[9px] font-bold uppercase tracking-wide text-[#7C3AED] hover:text-[#6A2FCF] px-2 py-1 rounded-lg hover:bg-[#8656E6]/10">Tester</button>
                                <input type="checkbox" role="switch" checked={soundCfg.types[row.k]} onChange={(e) => toggleSoundType(row.k, e.target.checked)} className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer" />
                              </div>
                            </div>
                          ))}
                        </>
                      )}
                    </div>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-4">
                      
                      {/* Auteurs suivis */}
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Nouveaux chapitres d'auteurs suivis</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Recevoir une alerte lors d'un nouveau chapitre.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={notifCats.newChapters}
                          onChange={(e) => toggleNotifCat('newChapters', e.target.checked)}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Commentaires */}
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Commentaires reçus</label>
                          <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">Recevoir une notification pour chaque commentaire sur ton histoire.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={notifCats.comments}
                          onChange={(e) => toggleNotifCat('comments', e.target.checked)}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Réponses */}
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Réponses aux commentaires</label>
                          <span className="text-[9px] text-[#6B5A48] block font-medium">Quand quelqu'un répond à ton message.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={notifCats.replies}
                          onChange={(e) => toggleNotifCat('replies', e.target.checked)}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Abonnés */}
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Nouveaux abonnés</label>
                          <span className="text-[9px] text-[#6B5A48] block font-medium">Recevoir des encouragements quand un nouveau lecteur te suit.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={notifCats.followers}
                          onChange={(e) => toggleNotifCat('followers', e.target.checked)}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Accomplissements */}
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Accomplissements débloqués</label>
                          <span className="text-[9px] text-[#6B5A48] block font-medium">Fêter de nouveaux insignes ou accomplissements débloqués.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={notifCats.achievements}
                          onChange={(e) => toggleNotifCat('achievements', e.target.checked)}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>

                      {/* Messages privés */}
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Messages privés</label>
                          <span className="text-[9px] text-[#6B5A48] block font-medium">Alerte enveloppe lorsqu'un nouveau message d'écrivain est reçu.</span>
                        </div>
                        <input 
                          type="checkbox" role="switch"
                          checked={notifCats.dms}
                          onChange={(e) => toggleNotifCat('dms', e.target.checked)}
                          className="appearance-none shrink-0 w-11 h-6 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                )}


                {/* =========================================================================
                    TAB: SECURITY
                    ========================================================================= */}
                {activeSettingsTab === 'security' && (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[10px] text-[#8A7A6A] font-serif leading-relaxed">
                      Protège ton compte contre les connexions non autorisées.
                    </p>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-4">
                      
                      {/* Connexions Actives */}
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-[#6B5A48] uppercase tracking-wider block font-mono">Sessions de Connexion Actives</label>
                        <div className="space-y-1.5 font-mono text-[9px] leading-tight text-[#6B5A48]">
                          <div className="flex items-center justify-between p-2 bg-white dark:bg-[#14100D] rounded-lg border border-[#8656E6]/10">
                            <span>Cet appareil (session actuelle)</span>
                            <span className="text-[#6A2FCF] font-bold uppercase text-[7.5px]">Actif</span>
                          </div>
                          <p className="text-[8.5px] text-[#8A7A6A] italic font-sans px-0.5">Le suivi multi-appareils n'est pas activé : seule ta session actuelle est affichée.</p>
                        </div>
                      </div>

                      {/* Mot De Passe */}
                      <div className="space-y-2.5 pt-2 border-t border-[#F5F2FD] dark:border-[#3A2F27]">
                        <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block font-sans">Changer le mot de passe</label>
                        {isChangingPassword ? (
                          <div className="space-y-2">
                            <input
                              type="password"
                              autoComplete="current-password"
                              placeholder="Mot de passe actuel"
                              value={currentPassword}
                              onChange={(e) => setCurrentPassword(e.target.value)}
                              className="w-full bg-white dark:bg-[#14100D] border border-[#D7C9F7] dark:border-[#3A2F27] text-xs px-3 py-1.5 rounded-xl text-[#1E1814] dark:text-[#ECE7F3]"
                            />
                            <input
                              type="password"
                              autoComplete="new-password"
                              placeholder="Nouveau mot de passe"
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              className="w-full bg-white dark:bg-[#14100D] border border-[#D7C9F7] dark:border-[#3A2F27] text-xs px-3 py-1.5 rounded-xl text-[#1E1814] dark:text-[#ECE7F3]"
                            />
                            <input
                              type="password"
                              autoComplete="new-password"
                              placeholder="Confirmer le nouveau mot de passe"
                              value={confirmNewPassword}
                              onChange={(e) => setConfirmNewPassword(e.target.value)}
                              className="w-full bg-white dark:bg-[#14100D] border border-[#D7C9F7] dark:border-[#3A2F27] text-xs px-3 py-1.5 rounded-xl text-[#1E1814] dark:text-[#ECE7F3]"
                            />
                            <div className="flex space-x-2 pt-1 font-sans">
                              <button
                                disabled={isSavingPassword}
                                onClick={handleChangePassword}
                                className="py-1 px-3 bg-[#7C3AED] hover:bg-[#5626A8] text-white rounded-lg text-[9px] font-black uppercase transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {isSavingPassword ? 'Enregistrement…' : 'Enregistrer'}
                              </button>
                              <button
                                onClick={() => {
                                  setCurrentPassword('');
                                  setNewPassword('');
                                  setConfirmNewPassword('');
                                  setIsChangingPassword(false);
                                }}
                                className="py-1 px-3 bg-[#ECE7F3] dark:bg-[#14100D] text-[#3A2F27] dark:text-[#D7C9F7] rounded-lg text-[9px] font-bold uppercase transition cursor-pointer"
                              >
                                Annuler
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => setIsChangingPassword(true)}
                            className="py-1.5 px-3 bg-[#F5F2FD] hover:bg-[#ECE7F3] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#1E1814] dark:text-[#D7C9F7] rounded-xl text-[10px] font-bold transition cursor-pointer"
                          >
                            Modifier le mot de passe...
                          </button>
                        )}
                      </div>

                      {/* E-mail activé */}
                      <div className="flex items-center justify-between pt-2 border-t border-[#F5F2FD] dark:border-[#3A2F27]">
                        <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block font-sans">Statut d'authentification</label>
                        {currentUser.isVerified ? (
                          <span className="text-[9.5px] bg-[#EBE4FB] dark:bg-[#5626A8]/40 text-[#6A2FCF] dark:text-[#9B78EA] font-bold px-2.5 py-0.5 rounded-full font-sans">
                            Compte vérifié
                          </span>
                        ) : (
                          <span className="text-[9.5px] bg-[#F5F2FD] dark:bg-[#1E1814] text-[#6B5A48] dark:text-[#8A7A6A] font-bold px-2.5 py-0.5 rounded-full font-sans">
                            Non vérifié
                          </span>
                        )}
                      </div>

                      {/* Blocage (liste réelle) */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold text-[#4A3B2F] uppercase tracking-wider block font-mono">Comptes bloqués</label>
                        {renderBlockedList()}
                      </div>
                    </div>
                  </div>
                )}


                {/* =========================================================================
                    TAB: ABOUT
                    ========================================================================= */}
                {activeSettingsTab === 'about' && (
                  <div className="space-y-4 animate-scale-up">
                    <p className="text-[10px] text-[#8A7A6A] font-serif leading-relaxed">
                      Mentions légales, assistance et fiches d'aide de l'application Plume.
                    </p>

                    <div className="bg-[#FAF8FD] dark:bg-[#1E1814]/20 border border-[#8656E6]/5 p-4 rounded-2xl space-y-4">
                      
                      {/* Conditions d'utilisation */}
                      <div className="space-y-1 pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="flex items-center justify-between">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Conditions Générales d'Utilisation</label>
                          <button
                            onClick={() => setExpandedLegalSection(expandedLegalSection === 'terms' ? null : 'terms')}
                            className="text-[#7C3AED] dark:text-[#9B78EA] text-[10px] font-black uppercase cursor-pointer"
                          >
                            {expandedLegalSection === 'terms' ? 'Cacher' : 'Consulter'}
                          </button>
                        </div>
                        {expandedLegalSection === 'terms' && (
                          <p className="text-[9px] text-[#6B5A48] pt-1 leading-relaxed text-justify bg-white dark:bg-[#14100D] p-2.5 rounded-lg border border-[#7C3AED]/10">
                            Bienvenue sur Plume. En utilisant notre service de distribution d'histoires littéraires, vous acceptez de ne pas distribuer de plagiat, de respecter le droit d'auteur des créateurs et d'agir avec correction et courtoisie dans les fils de critique. Toute œuvre enfreignant nos règles éditoriales sera modérée sans préavis.
                          </p>
                        )}
                      </div>

                      {/* Politique de confidentialité */}
                      <div className="space-y-1 pb-3 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27]">
                        <div className="flex items-center justify-between">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Politique de Confidentialité</label>
                          <button
                            onClick={() => setExpandedLegalSection(expandedLegalSection === 'policy' ? null : 'policy')}
                            className="text-[#7C3AED] dark:text-[#9B78EA] text-[10px] font-black uppercase cursor-pointer"
                          >
                            {expandedLegalSection === 'policy' ? 'Cacher' : 'Consulter'}
                          </button>
                        </div>
                        {expandedLegalSection === 'policy' && (
                          <p className="text-[9px] text-[#6B5A48] pt-1 leading-relaxed text-justify bg-white dark:bg-[#14100D] p-2.5 rounded-lg border border-[#7C3AED]/10">
                            Plume se conforme scrupuleusement au Règlement Général sur la Protection des Données (RGPD). Vos listes d'abonnés et d'abonnements sont privées par défaut. Vos messages échangés en interne sont chiffrés en transit. Vous conservez la propriété exclusive de toutes les trames et chapitres textuels rédigés sur l'appareil.
                          </p>
                        )}
                      </div>

                      {/* Signaler un problème */}
                      <div className="space-y-2 pb-1 border-b border-dashed border-[#CDBFAE] dark:border-[#3A2F27] flex flex-col items-start gap-1">
                        <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block font-sans">Signaler un problème technique</label>
                        <textarea 
                          placeholder="Décrivez le problème rencontré sur l'interface..."
                          value={helpProblemText}
                          onChange={(e) => setHelpProblemText(e.target.value)}
                          rows={2}
                          className="w-full bg-white dark:bg-[#14100D] border border-[#D7C9F7] dark:border-[#3A2F27] text-xs px-2.5 py-2 rounded-xl text-[#1E1814] dark:text-[#ECE7F3] outline-none focus:border-[#7C3AED]"
                        />
                        <button
                          onClick={() => {
                            if (helpProblemText.trim()) {
                              const text = helpProblemText.trim();
                              fetch('/api/support/report', {
                                method: 'POST',
                                headers: authHeaders({ 'Content-Type': 'application/json' }),
                                body: JSON.stringify({ text, device: navigator.userAgent }),
                              })
                                .then(async (r) => {
                                  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
                                  setHelpProblemText('');
                                  setShowStatusToast('Merci ! Ton rapport a été envoyé à l’équipe PLUME.');
                                  setTimeout(() => setShowStatusToast(null), 3500);
                                })
                                .catch((err) => alert(`Le rapport n'a pas pu être envoyé : ${err.message || 'connexion'}. Réessaie.`));
                            } else {
                              alert("Veuillez saisir une explication avant d'envoyer.");
                            }
                          }}
                          className="py-1 px-3 bg-[#7C3AED] hover:bg-[#5626A8] text-white rounded-lg text-[9px] font-black uppercase transition cursor-pointer"
                        >
                          Envoyer au support
                        </button>
                      </div>

                      {/* Rubrique d'Aide */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-[11.5px] font-bold text-[#14100D] dark:text-white block">Foire Aux Questions (Aide)</label>
                          <button
                            onClick={() => setExpandedLegalSection(expandedLegalSection === 'help' ? null : 'help')}
                            className="text-[#7C3AED] dark:text-[#9B78EA] text-[10px] font-black uppercase cursor-pointer"
                          >
                            {expandedLegalSection === 'help' ? 'Cacher' : 'Consulter'}
                          </button>
                        </div>
                        {expandedLegalSection === 'help' && (
                          <div className="space-y-2 pt-1 font-serif text-[9px] text-[#4A3B2F] bg-white dark:bg-[#14100D] p-2.5 rounded-lg border border-[#7C3AED]/10">
                            <p><strong>Q : Comment puis-je ajouter un livre ?</strong><br/>R : Accédez à l'onglet "Écriture" (si votre compte est Auteur) et cliquez sur l'icône de plume.</p>
                            <p><strong>Q : Les lecteurs voient-ils qui je suis ?</strong><br/>R : Oui, mais vous pouvez rendre votre profil privé ou masquer vos abonnés dans l'onglet "Confidentialité".</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3 border-t border-[#F5F2FD] dark:border-[#3A2F27] flex items-center justify-between bg-[#FBF7EF] dark:bg-[#1E1814] shrink-0 font-sans">
                {selectedSettingsSection !== null ? (
                  <button
                    onClick={() => setSelectedSettingsSection(null)}
                    className="min-h-[44px] px-5 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition cursor-pointer text-center bg-[#7C3AED] hover:bg-[#5626A8] text-white"
                  >
                    Retour
                  </button>
                ) : (
                  <div />
                )}
                <button
                  onClick={() => setIsSettingsOpen(false)}
                  className="min-h-[44px] px-5 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition cursor-pointer text-center sm:w-auto bg-white dark:bg-[#14100D] hover:bg-[#EBE4FB] text-[#241A14] dark:text-[#ECE7F3] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27]"
                >
                  Fermer
                </button>
              </div>
            </>
          )}
          </div>
        </div>
      )}

      {/* 13. SETTINGS ACCOUNT TYPE CHANGE CONFIRMATION OVERLAY */}
      {showRoleChangeConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in font-sans">
          <div className="bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#5626A8]/25 rounded-2xl max-w-sm w-full p-6 shadow-2xl relative text-center">
            <div className="space-y-4">
              <div className="w-12 h-12 bg-[#8656E6]/10 text-[#7C3AED] rounded-full flex items-center justify-center mx-auto mb-2">
                <Settings className="w-5 h-5" />
              </div>
              <h3 className="font-serif font-black text-base text-[#14100D] dark:text-[#FAF8FD] leading-tight">
                Confirmer la modification ?
              </h3>
              <p className="text-xs text-[#6B5A48] dark:text-[#8A7A6A] leading-relaxed font-sans">
                Cette modification ne pourra être faite qu'une <span className="font-extrabold text-[#7C3AED] dark:text-[#9B78EA]">seule et unique fois</span> par compte. 
                Une fois confirmé, ton type de compte sera définitivement réglé sur <span className="font-bold underline text-[#14100D] dark:text-white">
                  {selectedRoleType}
                </span>.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2 font-sans text-[10px]">
                <button
                  id="settings-confirm-cancel"
                  onClick={() => setShowRoleChangeConfirm(false)}
                  className="py-2.5 bg-[#FAF8FD] dark:bg-[#1E1814] hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814] text-[#3A2F27] dark:text-[#ECE7F3] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl font-black uppercase tracking-wider transition cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  id="settings-confirm-ok"
                  onClick={() => {
                    onUpdateProfile({ 
                      role: selectedRoleType,
                      hasChangedRole: true 
                    });
                    setShowRoleChangeConfirm(false);
                    setIsSettingsOpen(false);
                  }}
                  className="py-2.5 bg-[#7C3AED] hover:bg-[#6A2FCF] text-white rounded-xl font-black uppercase tracking-wider transition shadow-lg shadow-[#8656E6]/15 cursor-pointer"
                >
                  Confirmer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 14. SOCIAL LIST MODAL POPUP (Abonnés, Suivis, Amis, Mentions) */}
      {activeUserListModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-sm animate-fade-in font-sans select-none"
          onClick={() => setActiveUserListModal(null)}
        >
          <div
            role="dialog" aria-modal="true" aria-label="Liste"
            className="bg-[#FAF8FD] dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#5626A8]/40 rounded-2xl max-w-sm w-full h-[380px] shadow-[0_24px_70px_rgba(0,0,0,0.65)] relative flex flex-col overflow-hidden text-left animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-between shrink-0">
              <span className="font-serif font-black text-xs uppercase tracking-wider text-[#6A2FCF] dark:text-[#9B78EA]">
                {activeUserListModal === 'following' && 'Suivis'}
                {activeUserListModal === 'followers' && 'Abonnés'}
                {activeUserListModal === 'friends' && 'Amis'}
                {activeUserListModal === 'mentions' && "J'aime reçus"}
              </span>
              <button
                onClick={() => setActiveUserListModal(null)}
                className="p-1 text-[#8A7A6A] hover:text-black dark:hover:text-white transition font-black text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Content list */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {(() => {
                const isAuthorized = 
                  activeUserListModal === 'following' ? canSeeFollowing :
                  activeUserListModal === 'followers' ? canSeeFollowers :
                  activeUserListModal === 'friends' ? canSeeFriends :
                  canSeeMentions;

                if (!isAuthorized) {
                  return (
                    <div className="flex flex-col items-center justify-center py-12 text-center space-y-3">
                      <div className="p-3 bg-[#ECE7F3] dark:bg-[#1E1814] rounded-full text-[#8A7A6A]">
                        <Lock className="w-6 h-6 stroke-[2]" />
                      </div>
                      <p className="text-[#1E1814] dark:text-[#ECE7F3] text-xs font-bold uppercase tracking-wider">Cette information est privée.</p>
                      <p className="text-[#8A7A6A] text-[9px] leading-relaxed max-w-[210px]">L'utilisateur a restreint l'accès public à cette section de son profil.</p>
                    </div>
                  );
                }

                if (activeUserListModal === 'mentions') {
                  // Le compteur « J'aime » du profil totalise les j'aime reçus
                  // sur les œuvres : le panneau reprend EXACTEMENT ce chiffre
                  // (avant, il était titré « Mentions » et toujours vide).
                  return (
                    <div className="flex flex-col items-center justify-center py-12 text-center space-y-2">
                      <p className="font-serif text-2xl font-black text-[#7C3AED] dark:text-[#9B78EA]">{totalLikes}</p>
                      <p className="text-[#6B5A48] dark:text-[#8A7A6A] text-xs font-bold leading-normal">
                        {totalLikes === 0 ? "Aucun j'aime reçu pour le moment." : `j'aime reçus sur ${totalLikes > 1 ? 'les œuvres' : "l'œuvre"} de ${user.username}.`}
                      </p>
                      <p className="text-[#8A7A6A] text-[9px]">Ce total cumule les j'aime de toutes les œuvres publiées.</p>
                    </div>
                  );
                }

                const listIds = 
                  activeUserListModal === 'following' ? followingList :
                  activeUserListModal === 'followers' ? followersList :
                  friendsList;

                if (listIds.length === 0) {
                  return (
                    <div className="flex flex-col items-center justify-center py-12 text-center text-[#8A7A6A] dark:text-[#6B5A48]">
                      <span className="text-[11px] font-medium font-serif italic">Aucun utilisateur trouvé</span>
                    </div>
                  );
                }

                return (
                  <div className="space-y-2">
                    {listIds.map(id => {
                      const foundUser = allUsers.find(u => u.id === id) || (id === currentUser.id ? currentUser : null);
                      if (!foundUser) return null;
                      return (
                        <div 
                          key={id}
                          onClick={() => {
                            setActiveUserListModal(null);
                            onViewProfile?.(id);
                          }}
                          className="flex items-center justify-between p-2 rounded-xl bg-[#FAF8FD] hover:bg-[#8656E6]/5 dark:bg-[#1E1814]/35 dark:hover:bg-[#5626A8]/15 border border-transparent hover:border-[#8656E6]/10 cursor-pointer transition"
                        >
                          <div className="flex items-center space-x-2.5 min-w-0">
                            <img 
                              src={foundUser.avatar || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100"} 
                              alt={foundUser.username}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-full object-cover border border-[#8656E6]/15 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-bold text-[#14100D] dark:text-white truncate">
                                  {foundUser.username}
                                </span>
                                {foundUser.isVerified && <VerifiedBadge size="xs" />}
                              </div>
                              <span className="block text-[8.5px] font-mono text-[#6B5A48] truncate">
                                {displayRole(foundUser.role)}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-[#8A7A6A] stroke-[2.5]" />
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-end bg-[#FBF7EF] dark:bg-[#1E1814] shrink-0">
              <button
                onClick={() => setActiveUserListModal(null)}
                className="min-h-[44px] px-5 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition cursor-pointer text-center sm:w-auto bg-white dark:bg-[#14100D] hover:bg-[#EBE4FB] text-[#241A14] dark:text-[#ECE7F3] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27]"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
