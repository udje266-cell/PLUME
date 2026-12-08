import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import type { User } from '../../types';
import { authHeaders } from '../../utils/auth';
import { formatCount } from '../../i18n/format';
import { socialCount } from '../../utils/profileCounts';

interface Props {
  /** Change quand mes abonnements changent : recharge la liste. */
  refreshKey: string;
  excludeId?: string;
  labelGenre: (g: string) => string;
  renderAvatar: (u: User) => React.ReactNode;
  onViewProfile?: (id: string) => void;
  onFollow?: (id: string) => void;
}

interface SuggestionPage { items: User[]; total: number }

/**
 * « A decouvrir » : uniquement des membres aux memes tendances litteraires
 * (calcul serveur). Aucun profil compatible => section masquee.
 */
export default function ProfileSuggestions({ refreshKey, excludeId, labelGenre, renderAvatar, onViewProfile, onFollow }: Props) {
  const { t } = useTranslation('profile');
  const [items, setItems] = useState<User[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/users/suggestions?limit=12', { headers: authHeaders(), signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { items: [], total: 0 }))
      .then((page: SuggestionPage) => setItems(Array.isArray(page?.items) ? page.items : []))
      .catch(() => { if (!controller.signal.aborted) setItems([]); });
    return () => controller.abort();
  }, [refreshKey]);

  const visible = items.filter((u) => u.id !== excludeId);
  if (visible.length === 0) return null;

  return (
    <section id="profile-suggestions" aria-labelledby="profile-suggestions-title" className="space-y-4 border-t-[1.5px] border-dashed border-[#CDBFAE] pt-6 dark:border-[#3A2F27]">
      <h4 id="profile-suggestions-title" className="flex items-center gap-2 font-serif text-2xl font-bold tracking-[-0.03em] text-[#241A14] dark:text-[#F1E8DA]">
        <Sparkles className="h-4 w-4 text-[#9B78EA]" />
        {t('discover.title')}
      </h4>
      <div className="flex gap-3 overflow-x-auto scroll-smooth pb-1 scrollbar-none">
        {visible.map((su) => {
          const followers = socialCount(su, 'followers', false);
          const shared = (su.sharedGenres || []).slice(0, 3).map(labelGenre).join(', ');
          return (
            <div
              key={su.id}
              id={`suggested-user-card-${su.id}`}
              role="button"
              tabIndex={0}
              onClick={() => onViewProfile?.(su.id)}
              onKeyDown={(e) => { if (e.key === 'Enter') onViewProfile?.(su.id); }}
              className="flex w-[200px] flex-none cursor-pointer flex-col items-center gap-2 rounded-[20px] border border-[#ECE7F3] bg-[#FBF7EF] p-4 text-center transition hover:shadow-[0_2px_12px_rgba(124,58,237,0.12)] dark:border-[#3A2F27] dark:bg-[#1E1814]"
            >
              {renderAvatar(su)}
              <p className="w-full truncate text-sm font-extrabold text-[#241A14] dark:text-[#F1E8DA]">{su.username}</p>
              {followers !== null && (
                <p className="text-xs text-[#8A7A6A]">{formatCount(followers)} {t('stats.followers')}</p>
              )}
              {shared && (
                <p className="line-clamp-2 min-h-[2.5em] text-xs font-semibold text-[#6A2FCF] dark:text-[#B9A2F1]">
                  {t('discover.sharedGenres', { genres: shared })}
                </p>
              )}
              <button
                id={`suggested-follow-${su.id}`}
                type="button"
                onClick={(e) => { e.stopPropagation(); onFollow?.(su.id); setItems((prev) => prev.filter((u) => u.id !== su.id)); }}
                className="mt-auto min-h-[40px] w-full rounded-full bg-[#7C3AED] px-3 text-sm font-bold text-white transition hover:bg-[#6A2FCF] dark:bg-[#B9A2F1] dark:text-[#14100D]"
              >
                {t('follow.subscribe')}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
