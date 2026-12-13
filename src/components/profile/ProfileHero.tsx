import React, { useEffect, useRef, useState } from 'react';
import { AvatarFrame, IMAGE_FRAMES, NAME_COLOR_CLASS, framePhotoScale } from '../shop/CosmeticArt';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Edit, Image as ImageIcon, Lock, Menu, MoreHorizontal, Share2 } from 'lucide-react';
import type { User } from '../../types';
import BannerMedia from './BannerMedia';
import { formatCount } from '../../i18n/format';

/** Nom sur UNE ligne : la taille de police diminue jusqu'a tenir (puis « … »). */
function FitOneLine({ text, max, min }: { text: string; max: number; min: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState(max);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let s = max;
      el.style.fontSize = `${s}px`;
      while (s > min && el.scrollWidth > el.clientWidth) { s -= 1; el.style.fontSize = `${s}px`; }
      setSize(s);
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(el.parentElement ?? el);
    return () => ro?.disconnect();
  }, [text, max, min]);
  return <span ref={ref} className="block min-w-0 overflow-hidden text-ellipsis whitespace-nowrap" style={{ fontSize: size }}>{text}</span>;
}

export type HeroCountKind = 'following' | 'followers' | 'friends' | 'mentions';

export interface HeroCounts {
  following: number | null;
  followers: number | null;
  friends: number | null;
  /** null = j'aime masques par le proprietaire (showMentions). */
  likes: number | null;
}

interface Props {
  user: User;
  isOwnProfile: boolean;
  banner: string;
  onBannerError: () => void;
  counts: HeroCounts;
  onCountClick: (kind: HeroCountKind) => void;
  /** Avatar deja rendu (ProfileAvatar) : le hero ne gere que sa position. */
  avatar: React.ReactNode;
  /** Petit « + » pour changer la photo (mon profil uniquement). */
  avatarAction?: React.ReactNode;
  /** Selecteur de banniere, affiche par-dessus la banniere. */
  bannerOverlay?: React.ReactNode;
  /** Ligne secondaire sous le pseudo (role, sexe, id admin…). */
  meta?: React.ReactNode;
  verifiedBadge?: React.ReactNode;
  handle: string;
  onEditProfile?: () => void;
  onToggleBannerPicker?: () => void;
  onOpenMenu?: () => void;
  onBack?: () => void;
  onShare?: () => void;
  /** Entrees du menu ⋯ d'un profil tiers (signaler, bloquer…). */
  moreMenu?: React.ReactNode;
  /** Detenteur d'au moins une legende : cadre dore anime + nom en or. */
  isLegend?: boolean;
  /** Cosmetiques de la boutique (cadre, effet sur la banniere, couleur du pseudo). */
  frame?: string | null;
  nameColor?: string | null;
}

const ROUND_BTN =
  'pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/30 text-white backdrop-blur-md transition hover:bg-black/45 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80';

/**
 * En-tete de profil (mon profil et tiers) : grande banniere fondue dans le fond
 * de page, boutons ronds translucides, nom + @pseudo a gauche, avatar a droite
 * qui chevauche la banniere, puis compteurs compacts. Les sens gauche/droite
 * s'inversent automatiquement en RTL (classes start/end).
 */
export default function ProfileHero(props: Props) {
  const { t } = useTranslation('profile');
  const { user, isOwnProfile, counts, onCountClick } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('keydown', onKey); };
  }, [menuOpen]);

  const stats: Array<{ kind: HeroCountKind; value: number | null; label: string }> = [
    { kind: 'following', value: counts.following, label: t('stats.following') },
    { kind: 'followers', value: counts.followers, label: t('stats.followers') },
    { kind: 'friends', value: counts.friends, label: t('stats.friends') },
    { kind: 'mentions', value: counts.likes, label: t('stats.likes') },
  ];

  return (
    <header className="relative select-none">
      {/* Banniere pleine largeur, fondue dans le fond de page. */}
      <div className="relative -mx-4 -mt-2 aspect-[5/2] overflow-hidden sm:-mx-6">
        <BannerMedia url={props.banner} alt={t('banner.alt')} onError={props.onBannerError} />
        <div aria-hidden className="absolute inset-x-0 top-0 h-1/2 min-h-[72px] bg-gradient-to-b from-black/45 to-transparent" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-b from-transparent via-[#FAF8FD]/60 to-[#FAF8FD] dark:via-[#14100D]/65 dark:to-[#14100D]" />

        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between p-3" style={{ paddingTop: 'calc(0.75rem + env(safe-area-inset-top))' }}>
          {isOwnProfile ? (
            <button id="profile-hero-edit" type="button" onClick={props.onEditProfile} className={ROUND_BTN} aria-label={t('header.editProfile')} title={t('header.editProfile')}>
              <Edit className="h-[18px] w-[18px]" />
            </button>
          ) : (
            <button id="profile-hero-back" type="button" onClick={props.onBack} className={ROUND_BTN} aria-label={t('hero.back')} title={t('hero.back')}>
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
            </button>
          )}

          <div className="flex items-center gap-2">
            {isOwnProfile ? (
              <>
                <button id="banner-picker-toggle" type="button" onClick={props.onToggleBannerPicker} className={ROUND_BTN} aria-label={t('hero.changeBanner')} title={t('hero.changeBanner')}>
                  <ImageIcon className="h-[18px] w-[18px]" />
                </button>
                <button id="profile-settings-btn" type="button" onClick={props.onOpenMenu} className={ROUND_BTN} aria-label={t('banner.settings')} title={t('banner.settings')}>
                  <Menu className="h-5 w-5" />
                </button>
              </>
            ) : (
              <>
                <button id="profile-hero-share" type="button" onClick={props.onShare} className={ROUND_BTN} aria-label={t('hero.share')} title={t('hero.share')}>
                  <Share2 className="h-[18px] w-[18px]" />
                </button>
                <div ref={menuRef} className="relative pointer-events-auto">
                  <button id="profile-hero-more" type="button" onClick={() => setMenuOpen((o) => !o)} className={ROUND_BTN} aria-label={t('hero.more')} aria-haspopup="menu" aria-expanded={menuOpen}>
                    <MoreHorizontal className="h-5 w-5" />
                  </button>
                  {menuOpen && (
                    <div role="menu" onClick={() => setMenuOpen(false)} className="absolute end-0 top-12 z-30 min-w-[220px] overflow-hidden rounded-2xl border border-[#ECE7F3] bg-[#FAF8FD] py-1 shadow-[0_12px_32px_rgba(36,26,20,0.18)] dark:border-[#3A2F27] dark:bg-[#1E1814] animate-fade-in">
                      {props.moreMenu}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
        {props.bannerOverlay}
      </div>

      {/* Identite : nom a gauche, avatar a droite qui chevauche la banniere. */}
      <div className="relative z-10 -mt-14 flex items-end gap-3">
        <div className="min-w-0 flex-1 pb-1">
          <h1 className={`flex min-w-0 flex-nowrap items-center gap-1.5 font-serif font-extrabold leading-[1.1] tracking-[-0.03em] ${props.isLegend ? 'plume-legend-name' : (props.nameColor && NAME_COLOR_CLASS[props.nameColor]) || 'text-[#241A14] dark:text-[#F1E8DA]'}`}>
            <FitOneLine text={user.username} max={34} min={14} />
            {props.verifiedBadge}
          </h1>
          <p className="mt-0.5 truncate text-[15px] font-medium text-[#8A7A6A] dark:text-[#A89A88]" dir="ltr">@{props.handle}</p>
          {props.meta}
        </div>
        <div className={`relative shrink-0 ${framePhotoScale(props.frame) < 1 ? 'mb-6 mr-2' : ''}`}>
          {/* Avec un cadre de la boutique : ni marge ni fond autour de la photo,
              sinon un anneau sombre (mode sombre) separe la photo du cadre. */}
          <div className={`relative rounded-full ${props.frame && IMAGE_FRAMES[props.frame] ? '' : props.isLegend && !props.frame ? 'p-1 plume-legend-ring' : 'p-1 bg-[#FAF8FD] shadow-[0_6px_24px_rgba(124,58,237,0.18)] dark:bg-[#14100D] dark:shadow-[0_6px_24px_rgba(0,0,0,0.5)]'}`}>
            {/* Cadre de la boutique cale sur le ROND de la photo (pas sur le bloc
                qui contient aussi le bouton +). */}
            <AvatarFrame frame={props.frame} />
            <div style={{ transform: `scale(${framePhotoScale(props.frame)})` }}>
              {props.isLegend && !props.frame ? <div className="rounded-full bg-[#FAF8FD] p-0.5 dark:bg-[#14100D]">{props.avatar}</div> : props.avatar}
            </div>
          </div>
          {props.avatarAction}
        </div>
      </div>

      {/* Compteurs compacts : TOUJOURS visibles (seules les listes peuvent etre privees). */}
      <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-1 text-[14px]">
        {stats.map((s, i) => (
          <React.Fragment key={s.kind}>
            {i > 0 && <span aria-hidden className="px-0.5 text-[#CDBFAE] dark:text-[#4A3B2F]">·</span>}
            <button
              id={`profile-stat-${s.kind}-${user.id}`}
              type="button"
              onClick={() => onCountClick(s.kind)}
              className="inline-flex min-h-[44px] items-baseline gap-1 rounded-lg px-1 transition hover:bg-[#EBE4FB]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] dark:hover:bg-[#2A2140]"
            >
              {s.value === null
                ? <Lock className="h-3.5 w-3.5 self-center text-[#8A7A6A]" aria-label={t('stats.hidden')} />
                : <span className="font-extrabold text-[#241A14] dark:text-[#F1E8DA]">{formatCount(s.value)}</span>}
              <span className="text-[#6B5A48] dark:text-[#B8A992]">{s.label}</span>
            </button>
          </React.Fragment>
        ))}
      </div>
    </header>
  );
}

/** Fenetre « Ce membre a choisi de garder cette liste privee ». */
export function PrivateListNotice() {
  const { t } = useTranslation('profile');
  return (
    <div id="profile-private-list" className="flex flex-col items-center justify-center space-y-3 py-4 text-center">
      <div className="rounded-full bg-[#EBE4FB] p-3 text-[#7C3AED] dark:bg-[#2A2140] dark:text-[#B9A2F1]">
        <Lock className="h-6 w-6" />
      </div>
      <p className="font-serif text-lg font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('list.privateListTitle')}</p>
      <p className="max-w-[240px] text-sm leading-relaxed text-[#6B5A48] dark:text-[#B8A992]">{t('list.privateList')}</p>
      <p className="max-w-[240px] text-xs text-[#8A7A6A]">{t('list.privateListHint')}</p>
    </div>
  );
}
