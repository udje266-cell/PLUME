/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * BOUTIQUE PLUME (style Discord) : solde de Plumes, defis du jour et de la
 * semaine a encaisser, vitrine limitee de la semaine, rayons, fiche d'achat
 * avec apercu, et « Mes articles » pour equiper. Tout est verifie par le serveur.
 */

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X, Check, Lock, Sparkles, Flame } from 'lucide-react';
import { authHeaders } from '../../utils/auth';
import { showToast } from '../../utils/native';
import { useAndroidBack } from '../../utils/backButton';
import { SHOP_ITEMS, SHOP_ITEM_BY_ID, type ShopItem, type ShopCategory, type EquipSlot } from '../../utils/shopCatalog';
import { refreshShop, setShopState, useShop } from '../../utils/shopStore';
import { setCachedCosmetics } from '../../utils/legendFlair';
import { READER_THEMES } from '../../utils/readerPrefs';
import { AvatarFrame, NAME_COLOR_CLASS, framePhotoScale } from './CosmeticArt';
import BannerArt from '../rewards/BannerArt';
import { IMAGE_BANNERS, NIGHT_BANNERS, NIGHT_BANNER_BOTTOM, PAPER_BANNERS, PAPER_BANNER_STYLE } from '../../utils/commentBanners';
import CommentBannerFrame, { NightSky, PaperHeader } from '../rewards/CommentBannerFrame';
import i18n from '../../i18n';

export { SHOP_OPEN_EVENT as SHOP_EVENT } from '../../utils/shopSecret';
import { SHOP_OPEN_EVENT as SHOP_EVENT } from '../../utils/shopSecret';

interface Challenge { id: string; period: 'day' | 'week'; target: number; reward: number; progress: number; claimed: boolean }
interface ChallengesState {
  plumes: number; daily: Challenge[]; weekly: Challenge; weeklies?: Challenge[]; dayEndsAt: string; weekEndsAt: string;
  month: { claimed: number; total: number; unlocked: boolean }; streak: number; streakWeeks: number; streakBonus: number;
}

const fmt = (n: number) => n.toLocaleString(i18n.language);

export function PlumeCoin({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="#7C3AED" />
      <path d="M21 7 C13 9 10 15 9.5 23 L11.5 23 C12 19 13 16 15 14 C14 17 14 19 14.5 21 C19 19 22 14 21 7Z" fill="#fff" />
      <path d="M9 25 L13 18" stroke="#FDE68A" strokeWidth="1.6" />
    </svg>
  );
}

function timeLeft(iso: string, t: (k: string, o?: Record<string, unknown>) => string): string {
  const ms = Math.max(0, new Date(iso).getTime() - Date.now());
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return d > 0 ? t('shop.leftDays', { d, h }) : t('shop.leftHours', { h, m });
}

/** Apercu visuel d'un article (cadre sur un avatar, effet, banniere...). */
export function ItemPreview({ item, large = false, initial = 'P' }: { item: ShopItem; large?: boolean; initial?: string }) {
  const size = large ? 'w-28 h-28 text-5xl' : 'w-16 h-16 text-2xl';
  const avatar = (frame?: string) => (
    <div className={`relative ${size}`}>
      <div
        className="absolute inset-0 rounded-full bg-gradient-to-br from-[#C4B5FD] to-[#7C3AED] text-white font-serif font-bold flex items-center justify-center"
        style={{ transform: `scale(${framePhotoScale(frame)})` }}
      >
        {initial}
      </div>
      <AvatarFrame frame={frame} />
    </div>
  );
  switch (item.category) {
    case 'frame': return avatar(item.id);
    case 'banner':
      if (NIGHT_BANNERS.has(item.id)) return (
        <div className="absolute inset-0 isolate overflow-hidden" style={{ backgroundColor: NIGHT_BANNER_BOTTOM[item.id], backgroundImage: `url(/cosmetics/banners/${item.id}.webp)`, backgroundSize: '100% auto', backgroundRepeat: 'no-repeat', backgroundPosition: 'top center' }}>
          <NightSky id={item.id} />
        </div>
      );
      if (PAPER_BANNERS.has(item.id)) return (
        <div className="absolute inset-0 isolate overflow-hidden" style={{ background: PAPER_BANNER_STYLE[item.id].paper }}>
          <PaperHeader id={item.id} />
        </div>
      );
      if (IMAGE_BANNERS.has(item.id)) return <img src={`/cosmetics/banners/${item.id}.webp`} alt="" className="absolute inset-0 w-full h-full object-cover plume-banner-img" />;
      return <div className="absolute inset-0 isolate overflow-hidden"><BannerArt id={item.id} /></div>;
    case 'nameColor':
      return <span className={`font-serif font-extrabold ${large ? 'text-4xl' : 'text-2xl'} ${NAME_COLOR_CLASS[item.id]}`}>Hyde</span>;
    case 'readerTheme': {
      const key = item.id.replace('theme_', '') as keyof typeof READER_THEMES;
      const th = READER_THEMES[key];
      return (
        <div className="absolute inset-3 rounded-xl p-3 text-start font-serif text-[14px] leading-snug" style={{ background: th?.bg, color: th?.fg, border: `1px solid ${th?.line}` }}>
          Il était une fois, au bord d'une mer d'encre…
          <div className="h-[2px] mt-2 rounded" style={{ background: th?.accent }} />
        </div>
      );
    }
    case 'pack': {
      const frame = item.contents?.find((c) => c.startsWith('frame_'));
      return <div className="relative">{avatar(frame)}</div>;
    }
    default: return null;
  }
}

/**
 * Apercu « en vrai » : le profil (cadre + pseudo) et un commentaire (banniere
 * + pseudo). Pour un pack, tout est porte ensemble ; un element du pack peut
 * etre isole en le touchant.
 */
function LivePreview({ item, focus, initial }: { item: ShopItem; focus: ShopItem | null; initial: string }) {
  const { t } = useTranslation('misc');
  const parts = focus ? [focus] : item.contents ? item.contents.map((c) => SHOP_ITEM_BY_ID.get(c)).filter(Boolean) as ShopItem[] : [item];
  const pick = (cat: string) => parts.find((p) => p.category === cat)?.id || null;
  const frame = pick('frame');
  const banner = pick('banner');
  const nameColor = pick('nameColor');
  if (!frame && !banner && !nameColor) {
    return <div className="relative h-48 rounded-[18px] bg-[#F5F2FD] dark:bg-[#221A2E] overflow-hidden flex items-center justify-center"><ItemPreview item={focus || item} large initial={initial} /></div>;
  }
  const nameCls = nameColor ? NAME_COLOR_CLASS[nameColor] : 'text-[#241A14] dark:text-[#F1E8DA]';
  return (
    <div className="rounded-[18px] bg-[#F5F2FD] dark:bg-[#221A2E] p-4 space-y-3" aria-label={t('shop.preview')}>
      <div className="flex items-center gap-4">
        <div className="relative w-20 h-20 shrink-0">
          <div className="absolute inset-0 rounded-full bg-gradient-to-br from-[#C4B5FD] to-[#7C3AED] text-white font-serif font-bold text-2xl flex items-center justify-center" style={{ transform: `scale(${framePhotoScale(frame)})` }}>{initial}</div>
          <AvatarFrame frame={frame} />
        </div>
        <div className="min-w-0">
          <p className={`font-serif text-[24px] font-extrabold leading-tight truncate ${nameCls}`}>Hyde</p>
          <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">@hyde</p>
        </div>
      </div>
      <CommentBannerFrame bannerId={banner} className="p-3 rounded-[14px] text-start space-y-1.5" plainClassName="bg-white dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27]">
        <p className={`text-[14px] font-bold ${nameCls}`}>Hyde</p>
        <p className="text-[13px] text-[#241A14] dark:text-[#F1E8DA]">{t('shop.previewComment')}</p>
      </CommentBannerFrame>
    </div>
  );
}

// Les packs d'abord (rayon par defaut) ; plus de rayon « Tout ».
const CATS: Array<ShopCategory | 'mine'> = ['pack', 'frame', 'banner', 'nameColor', 'readerTheme', 'mine'];

const CHALLENGES_REFRESH_MS = 20_000;

export default function ShopView({ userId, initial }: { userId: string; initial: string }) {
  const { t } = useTranslation('misc');
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<(typeof CATS)[number]>('pack');
  const [selected, setSelected] = useState<ShopItem | null>(null);
  // Pack : element mis en avant dans l'apercu (null = tout le pack).
  const [focusId, setFocusId] = useState<string | null>(null);
  const [challenges, setChallenges] = useState<ChallengesState | null>(null);
  const [busy, setBusy] = useState(false);
  const shop = useShop();

  const loadChallenges = () => fetch('/api/challenges', { headers: authHeaders() })
    .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setChallenges(d); }).catch(() => {});

  useEffect(() => {
    const onOpen = () => { setOpen(true); setCat('pack'); setSelected(null); refreshShop(); loadChallenges(); };
    window.addEventListener(SHOP_EVENT, onOpen);
    return () => window.removeEventListener(SHOP_EVENT, onOpen);
  }, []);
  // Progression des defis actualisee toute seule tant que la boutique est
  // ouverte (et des qu'on revient sur l'appli) : pas besoin de la rouvrir.
  useEffect(() => {
    if (!open) return;
    const tick = () => { if (document.visibilityState === 'visible') { loadChallenges(); refreshShop(); } };
    const id = window.setInterval(tick, CHALLENGES_REFRESH_MS);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); window.removeEventListener('focus', tick); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useAndroidBack(() => {
    if (selected) { setSelected(null); return true; }
    if (open) { setOpen(false); return true; }
    return false;
  });

  const owned = useMemo(() => new Set(shop?.owned || []), [shop]);
  const onSale = useMemo(() => new Set(shop?.onSale || []), [shop]);
  if (!open) return null;

  const plumes = challenges?.plumes ?? shop?.plumes ?? 0;
  const monthUnlocked = shop?.month.unlocked ?? challenges?.month.unlocked ?? false;
  const featured = SHOP_ITEMS.filter((i) => i.rotation !== undefined && onSale.has(i.id));
  const list = SHOP_ITEMS.filter((i) => {
    if (cat === 'mine') return owned.has(i.id) && i.category !== 'pack';
    if (!onSale.has(i.id)) return false;
    return i.category === cat;
  });

  const claim = async (c: Challenge) => {
    setBusy(true);
    try {
      const r = await fetch('/api/challenges/claim', { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ id: c.id }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      showToast(d.bonus ? t('shop.claimedBonus', { n: fmt(d.reward), bonus: fmt(d.bonus) }) : t('shop.claimed', { n: fmt(d.reward) }));
      await Promise.all([loadChallenges(), refreshShop()]);
    } catch (e) {
      showToast((e as Error).message);
    } finally { setBusy(false); }
  };

  const buy = async (item: ShopItem) => {
    setBusy(true);
    try {
      const r = await fetch('/api/shop/buy', { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ itemId: item.id }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      showToast(t('shop.bought', { name: t(`shop.items.${item.id}`) }));
      await Promise.all([refreshShop(), loadChallenges()]);
    } catch (e) {
      showToast((e as Error).message);
    } finally { setBusy(false); }
  };

  const equip = async (slot: EquipSlot, itemId: string | null) => {
    setBusy(true);
    try {
      const r = await fetch('/api/shop/equip', { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ slot, itemId }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      if (shop) setShopState({ ...shop, equipped: d.equipped });
      if (slot === 'frame' || slot === 'nameColor') setCachedCosmetics(userId, { [slot]: itemId });
      showToast(itemId ? t('shop.equipped') : t('shop.unequipped'));
    } catch (e) {
      showToast((e as Error).message);
    } finally { setBusy(false); }
  };

  const ChallengeRow = ({ c }: { c: Challenge }) => {
    const done = c.progress >= c.target;
    return (
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5 border-t border-[#ECE7F3] dark:border-[#3A2F27] first:border-t-0">
        <span className={`w-7 h-7 rounded-full border-2 flex items-center justify-center ${c.claimed ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : 'border-[#D7C9F7]'}`}>{c.claimed && <Check className="w-4 h-4" aria-hidden />}</span>
        <span className="min-w-0">
          <span className="block text-[14px] font-semibold text-[#241A14] dark:text-[#F1E8DA]">{t(`shop.challenges.${c.id}`, { n: fmt(c.target) })}</span>
          <span className="mt-1 block h-1.5 rounded-full bg-[#EBE4FB] dark:bg-[#2A221C] overflow-hidden"><span className="block h-full bg-[#7C3AED] rounded-full" style={{ width: `${(c.progress / c.target) * 100}%` }} /></span>
          <span className="text-[11px] text-[#6B5A48] dark:text-[#B8A992]">{fmt(c.progress)} / {fmt(c.target)}</span>
        </span>
        {c.claimed ? (
          <span className="text-[12px] font-bold text-[#7C3AED] dark:text-[#B9A2F1]">{t('shop.done')}</span>
        ) : done ? (
          <button type="button" disabled={busy} onClick={() => claim(c)} className="min-h-[40px] px-3 rounded-full bg-[#7C3AED] text-white text-[13px] font-bold flex items-center gap-1 disabled:opacity-60">+{fmt(c.reward)} <PlumeCoin className="w-4 h-4" /></button>
        ) : (
          <span className="flex items-center gap-1 text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992]">+{fmt(c.reward)} <PlumeCoin className="w-4 h-4" /></span>
        )}
      </div>
    );
  };

  const itemCard = (item: ShopItem) => {
    const isOwned = owned.has(item.id);
    const equipped = item.category !== 'pack' && shop?.equipped?.[item.category as EquipSlot] === item.id;
    return (
      <button key={item.id} type="button" onClick={() => { setFocusId(null); setSelected(item); }} className="text-start rounded-[20px] overflow-hidden bg-white dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] flex flex-col active:scale-[0.98] transition">
        <span className="relative h-32 flex items-center justify-center bg-[#F5F2FD] dark:bg-[#221A2E] overflow-hidden">
          <ItemPreview item={item} initial={initial} />
          {item.exclusive && <span className="absolute top-2 start-2 rounded-full bg-gradient-to-r from-[#B07A12] to-[#E8B23A] text-[#2A1B05] text-[11px] font-extrabold px-2 py-0.5">{t('shop.goldCollection')}</span>}
          {item.rotation !== undefined && <span className="absolute top-2 end-2 rounded-full bg-[#E11D48] text-white text-[11px] font-extrabold px-2 py-0.5">{t('shop.limited')}</span>}
        </span>
        <span className="p-3 flex flex-col gap-1">
          <span className="text-[14px] font-bold leading-tight text-[#241A14] dark:text-[#F1E8DA]">{t(`shop.items.${item.id}`)}</span>
          {isOwned
            ? <span className="text-[12px] font-bold text-[#7C3AED] dark:text-[#B9A2F1]">{equipped ? t('shop.equippedTag') : t('shop.owned')}</span>
            : <span className="flex items-center gap-1 text-[15px] font-extrabold text-[#241A14] dark:text-[#F1E8DA]">{fmt(item.price)} <PlumeCoin className="w-4 h-4" /></span>}
        </span>
      </button>
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[2147482400] bg-[#FAF8FD] dark:bg-[#14100D] overflow-y-auto" role="dialog" aria-modal="true" aria-label={t('shop.title')} style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 space-y-5">
        <header className="flex items-center gap-3">
          <h1 className="font-serif text-[34px] font-extrabold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] flex-1">{t('shop.title')}</h1>
          <span className="flex items-center gap-2 rounded-full border-[1.5px] border-[#D7C9F7] bg-white dark:bg-[#1E1814] ps-2 pe-4 py-1.5 font-extrabold text-[18px] text-[#241A14] dark:text-[#F1E8DA]"><PlumeCoin className="w-7 h-7" />{fmt(plumes)}</span>
          <button type="button" onClick={() => setOpen(false)} aria-label={t('shop.close')} className="w-11 h-11 rounded-full flex items-center justify-center text-[#6B5A48] dark:text-[#B8A992] hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C]"><X className="w-5 h-5" /></button>
        </header>
        <p className="-mt-3 text-[14px] text-[#6B5A48] dark:text-[#B8A992]">{t('shop.subtitle')}</p>

        <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
          {/* Defis */}
          <aside className="rounded-[22px] bg-white dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] p-4 h-fit">
            <h2 className="font-serif text-xl font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('shop.daily')}</h2>
            {challenges && <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] mb-1">{t('shop.renews', { left: timeLeft(challenges.dayEndsAt, t) })}</p>}
            {challenges ? challenges.daily.map((c) => <ChallengeRow key={c.id} c={c} />) : <p className="text-[13px] text-[#6B5A48] py-3">{t('shop.loading')}</p>}
            <h2 className="font-serif text-xl font-bold text-[#241A14] dark:text-[#F1E8DA] mt-4">{t('shop.weekly')}</h2>
            {challenges && <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] mb-1">{t('shop.renews', { left: timeLeft(challenges.weekEndsAt, t) })}</p>}
            {challenges && (challenges.weeklies || [challenges.weekly]).map((c) => <ChallengeRow key={c.id} c={c} />)}
            {challenges && (
              <div className="mt-4 rounded-2xl bg-[#F5F2FD] dark:bg-[#221A2E] p-3 space-y-2">
                <p className="text-[14px] font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('shop.month', { claimed: challenges.month.claimed, total: challenges.month.total })}</p>
                <div className="relative h-2.5 rounded-full bg-[#D7C9F7] dark:bg-[#3A2F27] overflow-hidden">
                  <div className="h-full bg-[#7C3AED] rounded-full" style={{ width: `${Math.min(100, (challenges.month.claimed / Math.max(1, challenges.month.total)) * 100)}%` }} />
                  <span className="absolute top-0 bottom-0 start-1/2 w-0.5 bg-[#E8B23A]" aria-hidden />
                </div>
                <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{challenges.month.unlocked ? t('shop.goldUnlocked') : t('shop.goldLocked')}</p>
                <p className="flex items-center gap-1 text-[12px] font-semibold text-[#6B5A48] dark:text-[#B8A992]"><Flame className="w-4 h-4 text-[#F97316]" aria-hidden />{t('shop.streak', { n: challenges.streak, weeks: challenges.streakWeeks, bonus: fmt(challenges.streakBonus) })}</p>
              </div>
            )}
          </aside>

          <main className="space-y-4 min-w-0">
            {featured.length > 0 && (
              <section className="relative overflow-hidden rounded-[26px] p-5 text-white bg-[radial-gradient(120%_90%_at_80%_10%,#5b2a86,#1b1036_70%)] min-h-[200px] grid sm:grid-cols-2 gap-4 items-center">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[12px] font-bold"><Sparkles className="w-3.5 h-3.5" aria-hidden />{t('shop.featured')}</span>
                  <h2 className="font-serif text-[30px] font-extrabold leading-tight mt-2">{t(`shop.rotations.r${shop?.featuredRotation ?? 0}`)}</h2>
                  <p className="text-[14px] opacity-90 mt-1">{t('shop.featuredDesc')}</p>
                  {shop && <p className="mt-2 text-[14px] font-bold text-[#FDE68A]">{t('shop.disappears', { left: timeLeft(shop.weekEndsAt, t) })}</p>}
                </div>
                <div className="flex flex-wrap gap-3 justify-center">
                  {featured.filter((i) => i.category !== 'pack').map((i) => (
                    <button key={i.id} type="button" onClick={() => setSelected(i)} className="relative w-28 h-28 rounded-2xl overflow-hidden bg-white/10 flex items-center justify-center" aria-label={t(`shop.items.${i.id}`)}>
                      <ItemPreview item={i} initial={initial} />
                    </button>
                  ))}
                </div>
              </section>
            )}

            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none" role="tablist">
              {CATS.map((c) => (
                <button key={c} type="button" role="tab" aria-selected={cat === c} onClick={() => setCat(c)} className={`shrink-0 min-h-[44px] px-4 rounded-full text-[14px] font-bold border-[1.5px] ${cat === c ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : 'bg-white dark:bg-[#1E1814] border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA]'}`}>{t(`shop.cats.${c}`)}</button>
              ))}
            </div>
            {list.length ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{list.map(itemCard)}</div>
            ) : (
              <p className="text-center text-[14px] text-[#6B5A48] dark:text-[#B8A992] py-10">{cat === 'mine' ? t('shop.noneOwned') : t('shop.empty')}</p>
            )}
          </main>
        </div>
      </div>

      {selected && (() => {
        const item = selected;
        const isOwned = owned.has(item.id);
        const slot = item.category === 'pack' ? null : (item.category as EquipSlot);
        const isEquipped = !!slot && shop?.equipped?.[slot] === item.id;
        const lockedGold = !!item.exclusive && !monthUnlocked;
        const canBuy = !isOwned && !lockedGold && plumes >= item.price && onSale.has(item.id);
        const packFull = (item.contents || []).reduce((n, c) => n + (SHOP_ITEM_BY_ID.get(c)?.price || 0), 0);
        const focusItem = item.contents ? (focusId ? SHOP_ITEM_BY_ID.get(focusId) || null : null) : null;
        const packOf = item.contents ? null : SHOP_ITEMS.find((p) => p.contents?.includes(item.id)) || null;
        return (
          <div className="fixed inset-0 z-10 bg-black/55 flex items-end sm:items-center justify-center p-3" onClick={() => setSelected(null)}>
            <div role="dialog" aria-modal="true" aria-label={t(`shop.items.${item.id}`)} className="w-full max-w-md rounded-[26px] bg-[#FAF8FD] dark:bg-[#14100D] p-5" style={{ marginBottom: 'env(safe-area-inset-bottom)' }} onClick={(e) => e.stopPropagation()}>
              <LivePreview item={item} focus={focusItem} initial={initial} />
              {item.contents && (
                <>
                  <h3 className="font-serif text-2xl font-extrabold mt-3 text-[#241A14] dark:text-[#F1E8DA]">{t(`shop.items.${item.id}`)}</h3>
                  <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992]">{t('shop.packIncludes', { count: item.contents.length })}</p>
                  <div className="mt-2 flex gap-2" role="tablist">
                    {item.contents.map((cid) => {
                      const ci = SHOP_ITEM_BY_ID.get(cid);
                      if (!ci) return null;
                      return (
                        <button key={cid} type="button" role="tab" aria-selected={focusItem?.id === cid} onClick={() => setFocusId(focusItem?.id === cid ? null : cid)} aria-label={t(`shop.items.${cid}`)}
                          className={`relative w-[72px] h-[56px] rounded-xl overflow-hidden bg-[#F5F2FD] dark:bg-[#221A2E] flex items-center justify-center border-2 ${focusItem?.id === cid ? 'border-[#7C3AED]' : 'border-transparent'}`}>
                          <span className="absolute inset-0 flex items-center justify-center scale-[0.55] origin-center"><ItemPreview item={ci} initial={initial} /></span>
                          {owned.has(cid) && <Check className="absolute top-1 end-1 w-3.5 h-3.5 text-[#7C3AED]" aria-hidden />}
                        </button>
                      );
                    })}
                  </div>
                  {focusItem && <p className="mt-2 text-[14px] font-semibold text-[#241A14] dark:text-[#F1E8DA]">{t(`shop.items.${focusItem.id}`)} <span className="font-normal text-[#6B5A48] dark:text-[#B8A992]">– {t(`shop.cats.${focusItem.category}`)}</span></p>}
                  <p className="mt-2 flex items-center gap-2 text-[16px]">
                    <s className="text-[#8A7A6A] dark:text-[#8A7A6A]">{fmt(packFull)}</s>
                    <span className="flex items-center gap-1 font-extrabold text-[#241A14] dark:text-[#F1E8DA]">{fmt(item.price)} <PlumeCoin className="w-4 h-4" /></span>
                    <span className="rounded-full bg-[#E9F7EE] text-[#1F7A43] text-[12px] font-bold px-2 py-0.5">-{fmt(packFull - item.price)}</span>
                  </p>
                </>
              )}
              {!item.contents && (
                <>
                  <h3 className="font-serif text-2xl font-extrabold mt-3 text-[#241A14] dark:text-[#F1E8DA]">{t(`shop.items.${item.id}`)}</h3>
                  <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992]">{t(`shop.cats.${item.category}`)}{packOf ? ` · ${t('shop.alsoInPack', { name: t(`shop.items.${packOf.id}`) })}` : ''}</p>
                </>
              )}
              {item.exclusive && <p className="mt-2 text-[13px] font-bold text-[#8A5B07] dark:text-[#E8B23A] flex items-center gap-1">{lockedGold ? <Lock className="w-4 h-4" aria-hidden /> : <Check className="w-4 h-4" aria-hidden />}{lockedGold ? t('shop.goldLocked') : t('shop.goldUnlocked')}</p>}
              {item.rotation !== undefined && <p className="mt-1 text-[13px] font-bold text-[#E11D48]">{t('shop.limitedDesc')}</p>}
              {isOwned ? (
                slot && (
                  <button type="button" disabled={busy} onClick={() => equip(slot, isEquipped ? null : item.id)} className="mt-4 w-full min-h-[50px] rounded-full bg-[#7C3AED] text-white font-extrabold disabled:opacity-60">
                    {isEquipped ? t('shop.unequip') : t('shop.equip')}
                  </button>
                )
              ) : (
                <button type="button" disabled={busy || !canBuy} onClick={() => buy(item)} className="mt-4 w-full min-h-[50px] rounded-full bg-[#7C3AED] text-white font-extrabold flex items-center justify-center gap-1.5 disabled:bg-[#CFC4E6] disabled:text-[#5E5478]">
                  {lockedGold ? t('shop.lockedButton') : plumes >= item.price ? <>{t(item.contents ? 'shop.buyPack' : 'shop.buyFor', { n: fmt(item.price) })} <PlumeCoin className="w-5 h-5" /></> : <>{t('shop.missing', { n: fmt(item.price - plumes) })} <PlumeCoin className="w-5 h-5" /></>}
                </button>
              )}
              <button type="button" onClick={() => setSelected(null)} className="mt-2 w-full min-h-[44px] rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('shop.close')}</button>
            </div>
          </div>
        );
      })()}
    </div>,
    document.body,
  );
}

