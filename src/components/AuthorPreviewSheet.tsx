import UserFrame from './UserFrame';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, ChevronRight, X } from 'lucide-react';
import type { User } from '../types';
import { authHeaders } from '../utils/auth';
import { formatCount, formatNumber } from '../i18n/format';
import { socialCount } from '../utils/profileCounts';

interface Props {
  authorId: string;
  /** Profil déjà connu côté client (liste des utilisateurs), sinon chargé. */
  knownAuthor?: User | null;
  fallbackName: string;
  storiesCount?: number;
  onClose: () => void;
  onViewProfile: (userId: string) => void;
}

/** Mini-fenêtre « À propos de l'auteur » ouverte depuis la fiche d'une œuvre. */
export default function AuthorPreviewSheet({ authorId, knownAuthor, fallbackName, storiesCount, onClose, onViewProfile }: Props) {
  const { t } = useTranslation('detail');
  const [author, setAuthor] = useState<Partial<User> | null>(knownAuthor ?? null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    if (knownAuthor) return;
    let alive = true;
    fetch(`/api/users/${encodeURIComponent(authorId)}`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => { if (alive && u) setAuthor(u.user ?? u); })
      .catch(() => { /* on garde le nom de repli */ });
    return () => { alive = false; };
  }, [authorId, knownAuthor]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const name = author?.username || fallbackName;
  const bio = (author?.bio || '').trim();
  // Nombre d'abonnes TOUJOURS visible (seule la liste peut etre privee) ; null = profil prive.
  const followers = author?.id ? socialCount(author as User, 'followers', false) : null;
  const initial = name.replace(/^@/, '').charAt(0).toUpperCase() || '?';

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={t('authorSheet.title')}>
      <button aria-label={t('authorSheet.close')} className="absolute inset-0 bg-[#241A14]/40 dark:bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-t-[24px] sm:rounded-[24px] bg-[#FAF8FD] dark:bg-[#1E1814] p-5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-[0_-8px_32px_rgba(36,26,20,0.15)] animate-fade-in">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#ECE7F3] dark:bg-[#3A2F27] sm:hidden" />
        <button onClick={onClose} aria-label={t('authorSheet.close')} className="absolute end-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-[#6B5A48] dark:text-[#B8A992] hover:bg-[#F3EFF9] dark:hover:bg-[#2A2140]">
          <X className="h-5 w-5" />
        </button>
        <p className="text-[12px] font-bold uppercase tracking-wide text-[#9A8F86]">{t('authorSheet.title')}</p>
        <div className="mt-3 flex items-center gap-3">
          {author?.avatar && !avatarFailed
            ? <UserFrame userId={authorId}><img src={author.avatar} alt="" onError={() => setAvatarFailed(true)} className="h-16 w-16 shrink-0 rounded-full object-cover" /></UserFrame>
            : <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#EBE4FB] text-[24px] font-serif font-bold text-[#7C3AED] dark:bg-[#2A2140] dark:text-[#B9A2F1]">{initial}</div>}
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-serif text-[20px] font-bold leading-tight text-[#241A14] dark:text-[#F1E8DA]">
              <span className="truncate">{name}</span>
              {author?.isVerified && <BadgeCheck className="h-5 w-5 shrink-0 text-[#7C3AED] dark:text-[#B9A2F1]" aria-label={t('authorSheet.verified')} />}
            </p>
            <p className="mt-1 text-[13px] text-[#6B5A48] dark:text-[#B8A992]">
              {[
                typeof storiesCount === 'number' ? t('authorSheet.works', { count: formatNumber(storiesCount) }) : null,
                followers !== null ? t('authorSheet.followers', { count: formatCount(followers) }) : null,
              ].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <p className={`mt-4 whitespace-pre-line text-[14px] leading-relaxed ${bio ? 'text-[#241A14] dark:text-[#F1E8DA]' : 'italic text-[#9A8F86]'}`}>
          {bio || t('authorSheet.noBio')}
        </p>
        <button
          onClick={() => { onClose(); onViewProfile(authorId); }}
          className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#7C3AED] px-5 text-[15px] font-bold text-white dark:bg-[#B9A2F1] dark:text-[#14100D]"
        >
          {t('authorSheet.viewProfile')}
          <ChevronRight className="h-5 w-5 rtl:rotate-180" />
        </button>
      </div>
    </div>
  );
}
