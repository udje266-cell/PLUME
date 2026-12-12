/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Recompenses > une categorie de cosmetiques POSSEDES (achetes ou offerts,
 * comme le pack du Marchand) : on equipe ou on retire en un geste.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { authHeaders } from '../../utils/auth';
import { showToast } from '../../utils/native';
import { setShopState, useShop } from '../../utils/shopStore';
import { setCachedCosmetics } from '../../utils/legendFlair';
import { SHOP_ITEM_BY_ID, type EquipSlot, type ShopItem } from '../../utils/shopCatalog';
import { ItemPreview } from '../shop/ShopView';

interface Props {
  userId: string;
  slot: Extract<EquipSlot, 'frame' | 'nameColor' | 'readerTheme' | 'messageCard'>;
  initial: string;
  emptyText: string;
}

/** Liseuse : le theme choisi est memorise dans les reglages de lecture du compte. */
function applyReaderTheme(userId: string, itemId: string | null) {
  const key = `plume_reading_prefs_${userId}`;
  try {
    const cur = JSON.parse(localStorage.getItem(key) || '{}') || {};
    const theme = itemId ? itemId.replace('theme_', '') : 'system';
    localStorage.setItem(key, JSON.stringify({ ...cur, theme }));
  } catch { /* stockage indisponible */ }
}

export default function OwnedCosmetics({ userId, slot, initial, emptyText }: Props) {
  const { t } = useTranslation('misc');
  const shop = useShop();
  const [busy, setBusy] = useState(false);
  const owned = (shop?.owned || []).map((id) => SHOP_ITEM_BY_ID.get(id)).filter((i): i is ShopItem => !!i && i.category === slot);
  const current = shop?.equipped?.[slot] ?? null;

  const equip = async (itemId: string | null) => {
    setBusy(true);
    try {
      const r = await fetch('/api/shop/equip', { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ slot, itemId }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      if (shop) setShopState({ ...shop, equipped: d.equipped });
      if (slot === 'frame' || slot === 'nameColor' || slot === 'messageCard') setCachedCosmetics(userId, { [slot]: itemId });
      if (slot === 'readerTheme') applyReaderTheme(userId, itemId);
      showToast(itemId ? t('shop.equipped') : t('shop.unequipped'));
    } catch (e) {
      showToast((e as Error).message);
    } finally { setBusy(false); }
  };

  if (!owned.length) return <p className="rounded-2xl border border-dashed border-[#D7C9F7] dark:border-[#3A2F27] p-4 text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{emptyText}</p>;
  return (
    <div className="grid grid-cols-2 gap-3">
      <button type="button" disabled={busy} onClick={() => equip(null)} aria-pressed={!current}
        className={`min-h-[120px] rounded-[18px] border-[1.5px] flex items-center justify-center text-[14px] font-bold ${!current ? 'border-[#7C3AED] text-[#6A2FCF] dark:text-[#B9A2F1]' : 'border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA]'}`}>
        {t('shop.noneEquipped')}
      </button>
      {owned.map((item) => {
        const on = current === item.id;
        return (
          <button key={item.id} type="button" disabled={busy} onClick={() => equip(on ? null : item.id)} aria-pressed={on}
            className={`relative rounded-[18px] overflow-hidden border-[1.5px] text-start ${on ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/30' : 'border-[#ECE7F3] dark:border-[#3A2F27]'}`}>
            <span className="relative h-24 flex items-center justify-center bg-[#F5F2FD] dark:bg-[#221A2E] overflow-hidden"><ItemPreview item={item} initial={initial} /></span>
            <span className="flex items-center justify-between gap-1 px-3 py-2 text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA]">
              <span className="truncate">{t(`shop.items.${item.id}`)}</span>
              {on && <Check className="w-4 h-4 shrink-0 text-[#7C3AED]" aria-hidden />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
