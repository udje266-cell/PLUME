/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Choix de la banniere animee affichee sur ses commentaires. Les bannieres se
 * debloquent avec les trophees ; une banniere verrouillee indique comment
 * l'obtenir.
 */

import { useShop } from '../../utils/shopStore';
import { useShopFound } from '../../utils/shopSecret';
import { SHOP_ITEM_BY_ID } from '../../utils/shopCatalog';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Lock } from 'lucide-react';
import { COMMENT_BANNERS, isBannerUnlocked, type CommentBannerDef } from '../../utils/commentBanners';
import { tierLabel, type Trophy } from '../../utils/trophies';
import CommentBannerFrame from '../rewards/CommentBannerFrame';

interface Props {
  trophies: Trophy[];
  hasLegend: boolean;
  selected: string | null;
  onSelect: (id: string | null) => void;
}

export default function CommentBannerPicker({ trophies, hasLegend, selected, onSelect }: Props) {
  const { t } = useTranslation('settings');
  const { t: ta } = useTranslation('achievements');
  const [current, setCurrent] = useState<string | null>(selected);

  const shop = useShop();
  const owned = shop?.owned || [];
  const shopFound = useShopFound();
  // Bannieres de la boutique : seulement celles encore vendues, et invisibles
  // tant que la boutique n'a pas ete decouverte (sauf si deja possedees).
  const visible = COMMENT_BANNERS.filter((def) => {
    if (def.unlock !== 'shop') return true;
    if (owned.includes(def.id)) return true;
    // Une banniere offerte (pack Marchand, Premiere aube) ne se montre qu'a qui l'a recue.
    const item = SHOP_ITEM_BY_ID.get(def.id);
    return shopFound && !!item && !item.granted;
  });
  const howTo = (def: CommentBannerDef): string => {
    if (def.unlock === 'shop') return t('rewards.banners.needShop');
    if (def.unlock === 'legend') return t('rewards.banners.needLegend');
    if (def.unlock === 'anyGold') return t('rewards.banners.needAnyGold');
    return t('rewards.banners.needTrophy', { trophy: ta(`trophies.items.${def.unlock.trophy}.title`), tier: tierLabel(def.unlock.tier) });
  };
  const choose = (id: string | null) => { setCurrent(id); onSelect(id); };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => choose(null)}
        aria-pressed={current === null}
        className={`w-full min-h-[48px] rounded-2xl border px-4 text-start text-sm font-bold flex items-center justify-between ${current === null ? 'border-[#7C3AED] text-[#6A2FCF] dark:text-[#B9A2F1]' : 'border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA]'}`}
      >
        {t('rewards.banners.none')}
        {current === null && <Check className="w-4 h-4" aria-hidden />}
      </button>
      {visible.map((def) => {
        const unlocked = isBannerUnlocked(def, trophies, hasLegend, owned);
        const active = current === def.id;
        return (
          <button
            key={def.id}
            type="button"
            disabled={!unlocked}
            aria-pressed={active}
            onClick={() => choose(def.id)}
            className={`w-full text-start rounded-[18px] transition ${active ? 'ring-2 ring-[#7C3AED] ring-offset-2 ring-offset-[#FAF8FD] dark:ring-offset-[#14100D]' : ''} ${unlocked ? 'active:scale-[0.99]' : 'opacity-60 cursor-not-allowed'}`}
          >
            <CommentBannerFrame bannerId={unlocked ? def.id : null} className="p-3 rounded-[18px]" plainClassName="bg-[#F5F2FD] dark:bg-[#1E1814] border border-dashed border-[#D7C9F7] dark:border-[#3A2F27]">
              <span className="flex items-center gap-2 text-sm font-bold text-[#241A14] dark:text-[#F1E8DA]">
                {!unlocked && <Lock className="w-4 h-4 text-[#9B78EA]" aria-hidden />}
                {t(`rewards.banners.names.${def.id}`)}
                {active && <Check className="w-4 h-4 text-[#7C3AED]" aria-hidden />}
              </span>
              <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992] mt-0.5">
                {unlocked ? t('rewards.banners.unlocked') : howTo(def)}
              </span>
            </CommentBannerFrame>
          </button>
        );
      })}
    </div>
  );
}
