/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Tableau de bord admin : comptes qui ont decouvert la boutique secrete
 * (date enregistree par le serveur lors du bonus de decouverte).
 */

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Feather } from 'lucide-react';
import { authHeaders } from '../../utils/auth';
import { formatNumber } from '../../i18n/format';

interface Discoverer {
  id: string;
  username: string;
  avatar: string | null;
  discoveredAt: string | null;
  plumes: number;
  items: number;
}

export default function ShopDiscoverers() {
  const { t, i18n } = useTranslation('admin');
  const [list, setList] = useState<Discoverer[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/admin/shop-discoverers', { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { discoverers: Discoverer[] }) => { if (alive) setList(d.discoverers); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, []);

  const fmtDate = (iso: string) => new Date(iso).toLocaleString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <section aria-labelledby="admin-shop-discoverers" className="bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5">
      <h2 id="admin-shop-discoverers" className="font-serif text-[22px] font-bold flex items-center gap-2">
        <Feather className="w-5 h-5 text-[#B07A12]" aria-hidden />
        {t('shopDiscoverers.title')}
        {list && <span className="ms-1 rounded-full bg-[#EBE4FB] text-[#6A2FCF] text-[13px] font-bold px-2.5 py-0.5">{formatNumber(list.length)}</span>}
      </h2>
      <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] mt-1">{t('shopDiscoverers.hint')}</p>
      {error && <p className="mt-3 text-[14px] text-[#B42318]">{t('shopDiscoverers.error')}</p>}
      {!error && !list && <p className="mt-3 text-[14px] text-[#6B5A48] dark:text-[#B8A992]">{t('shopDiscoverers.loading')}</p>}
      {list && list.length === 0 && <p className="mt-3 text-[14px] text-[#6B5A48] dark:text-[#B8A992]">{t('shopDiscoverers.empty')}</p>}
      {list && list.length > 0 && (
        <ul className="mt-3 divide-y divide-[#ECE7F3] dark:divide-[#3A2F27]">
          {list.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2.5">
              {d.avatar
                ? <img src={d.avatar} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" referrerPolicy="no-referrer" />
                : <span className="w-9 h-9 rounded-full shrink-0 bg-gradient-to-br from-[#C4B5FD] to-[#7C3AED] text-white font-serif font-bold flex items-center justify-center">{d.username.charAt(0).toUpperCase()}</span>}
              <span className="min-w-0 flex-1">
                <span className="block font-bold truncate">{d.username}</span>
                <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{d.discoveredAt ? t('shopDiscoverers.on', { date: fmtDate(d.discoveredAt) }) : '—'}</span>
              </span>
              <span className="text-end text-[12px] text-[#6B5A48] dark:text-[#B8A992] shrink-0">
                <span className="block font-bold text-[14px] text-[#241A14] dark:text-[#F1E8DA]">{t('shopDiscoverers.plumes', { n: formatNumber(d.plumes) })}</span>
                {t('shopDiscoverers.items', { count: d.items, n: formatNumber(d.items) })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
