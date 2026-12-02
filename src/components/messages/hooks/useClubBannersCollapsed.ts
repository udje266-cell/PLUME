import { useState } from 'react';



export function useClubBannersCollapsed() {
  const CLUB_BANNERS_KEY = 'plume_club_banners_collapsed';
  const [clubBannersCollapsed, setClubBannersCollapsed] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(CLUB_BANNERS_KEY);
      if (stored !== null) return stored === '1';
    } catch { /* stockage indisponible */ }
    return typeof window !== 'undefined' && window.innerHeight < 900;
  });
  const toggleClubBanners = () => setClubBannersCollapsed(prev => {
    const next = !prev;
    try { localStorage.setItem(CLUB_BANNERS_KEY, next ? '1' : '0'); } catch { /* stockage indisponible */ }
    return next;
  });
  return { CLUB_BANNERS_KEY, clubBannersCollapsed, setClubBannersCollapsed, toggleClubBanners };
}
