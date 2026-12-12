/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Paramètres > Récompenses : effets visuels liés aux trophées. Le cadre doré
 * animé et le nom en or des détenteurs de légende s'activent ici ; le choix
 * est enregistré côté serveur (les visiteurs le respectent aussi).
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Crown, CircleUserRound, MessageSquareQuote, MessageSquare, Type, BookOpen } from 'lucide-react';
import type { LegacySettingsCtx } from './types';
import { authHeaders } from '../../utils/auth';
import { SettingsCard, SettingsNote } from './ui';
import CommentBannerPicker from './CommentBannerPicker';
import { setCachedLegendFlair } from '../../utils/legendFlair';
import OwnedCosmetics from './OwnedCosmetics';

type RewardTab = 'frame' | 'banner' | 'nameColor' | 'messageCard' | 'readerTheme';
const TABS: Array<{ key: RewardTab; Icon: typeof Crown }> = [
  { key: 'frame', Icon: CircleUserRound },
  { key: 'banner', Icon: MessageSquareQuote },
  { key: 'nameColor', Icon: Type },
  { key: 'messageCard', Icon: MessageSquare },
  { key: 'readerTheme', Icon: BookOpen },
];

const SWITCH = 'appearance-none shrink-0 w-11 h-6 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#2A221C] checked:bg-[#7C3AED] dark:checked:bg-[#B9A2F1] bg-no-repeat bg-[radial-gradient(circle_at_10px_50%,#FBF7EF_7px,transparent_7.5px)] checked:bg-[radial-gradient(circle_at_calc(100%-10px)_50%,#FBF7EF_7px,transparent_7.5px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 cursor-pointer';

export default function RewardsSection({ ctx }: { ctx: LegacySettingsCtx }) {
  const { t } = useTranslation('settings');
  const { currentUser, onUpdateProfile, setShowStatusToast } = ctx;
  const [enabled, setEnabled] = useState<boolean>(currentUser?.legendFlairEnabled !== false);
  const [tab, setTab] = useState<RewardTab>('frame');
  const initial = (currentUser?.username || 'P').charAt(0).toUpperCase();

  const toggle = (on: boolean) => {
    setEnabled(on);
    const saved = onUpdateProfile?.({ legendFlairEnabled: on });
    // Effet coupe : immediat. Reactive : le serveur dit s'il y a une legende.
    if (!on) setCachedLegendFlair(currentUser.id, false);
    else Promise.resolve(saved).finally(() => {
      fetch(`/api/users/${encodeURIComponent(currentUser.id)}/legendary`, { headers: authHeaders() })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { flair?: boolean } | null) => setCachedLegendFlair(currentUser.id, d?.flair === true))
        .catch(() => {});
    });
    setShowStatusToast?.(on ? t('rewards.flair.on') : t('rewards.flair.off'));
  };

  return (
    <div className="space-y-4">
      {/* Rangement par categorie : tout ce que le compte possede s'y retrouve. */}
      <div className="grid grid-cols-5 gap-1 bg-[#F5F2FD] dark:bg-[#1E1814] p-1 rounded-2xl" role="tablist">
        {TABS.map(({ key, Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`flex flex-col items-center justify-center gap-1 min-h-[56px] rounded-xl text-[11px] font-bold transition ${tab === key ? 'bg-white dark:bg-[#14100D] text-[#6A2FCF] dark:text-[#D7C9F7] shadow-sm' : 'text-[#6B5A48] dark:text-[#B8A992]'}`}>
            <Icon className="w-4 h-4" aria-hidden />{t(`rewards.tabs.${key}`)}
          </button>
        ))}
      </div>

      {tab === 'frame' && (
        <div className="space-y-4">
      <SettingsCard>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center bg-gradient-to-br from-[#FFE9A8] via-[#E8B23A] to-[#B07A12] text-white" aria-hidden>
                  <Crown className="w-5 h-5" />
                </span>
                <div className="space-y-0.5">
                  <label htmlFor="rewards-legend-flair" className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('rewards.flair.label')}</label>
                  <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] block">{t('rewards.flair.desc')}</span>
                </div>
              </div>
              <input
                id="rewards-legend-flair"
                type="checkbox"
                role="switch"
                checked={enabled}
                onChange={(e) => toggle(e.target.checked)}
                className={SWITCH}
              />
            </div>
          </SettingsCard>
          <SettingsNote>{t('rewards.flair.note')}</SettingsNote>

          <OwnedCosmetics userId={currentUser.id} slot="frame" initial={initial} emptyText={t('rewards.emptyFrames')} />
        </div>
      )}
      {tab === 'banner' && (
        <section className="space-y-2">
        <SettingsNote>{t('rewards.banners.desc')}</SettingsNote>
        <CommentBannerPicker
          trophies={ctx.myTrophies || []}
          hasLegend={!!ctx.hasLegend}
          selected={currentUser?.commentBanner ?? null}
          onSelect={(id) => {
            onUpdateProfile?.({ commentBanner: id });
            setShowStatusToast?.(t('rewards.banners.saved'));
          }}
        />
        <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] pt-1">{t('rewards.banners.credit')}</p>
        </section>
      )}
      {tab === 'nameColor' && (
        <div className="space-y-3">
          <SettingsNote>{t('rewards.nameDesc')}</SettingsNote>
          <OwnedCosmetics userId={currentUser.id} slot="nameColor" initial={initial} emptyText={t('rewards.emptyNames')} />
        </div>
      )}
      {tab === 'messageCard' && (
        <div className="space-y-3">
          <SettingsNote>{t('rewards.cardDesc')}</SettingsNote>
          <OwnedCosmetics userId={currentUser.id} slot="messageCard" initial={initial} emptyText={t('rewards.emptyCards')} />
        </div>
      )}
      {tab === 'readerTheme' && (
        <div className="space-y-3">
          <SettingsNote>{t('rewards.readerDesc')}</SettingsNote>
          <OwnedCosmetics userId={currentUser.id} slot="readerTheme" initial={initial} emptyText={t('rewards.emptyReader')} />
        </div>
      )}
    </div>
  );
}
