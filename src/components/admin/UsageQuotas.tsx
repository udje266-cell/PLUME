/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Tableau de bord admin : consommation du jour des services limites
 * (IA, traduction, voix premium, envois de fichiers, e-mails de code).
 */

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gauge } from 'lucide-react';
import { authHeaders } from '../../utils/auth';
import { formatNumber } from '../../i18n/format';

interface UsageKindRow { kind: string; used: number; global: number; perUser: number }
interface UsageData { day: string; kinds: UsageKindRow[]; signedUploads: boolean }

const WARN_RATIO = 0.8;

export default function UsageQuotas() {
  const { t } = useTranslation('admin');
  const [data, setData] = useState<UsageData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/admin/usage', { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: UsageData) => { if (alive) setData(d); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, []);

  return (
    <section aria-labelledby="admin-usage-quotas" className="bg-white dark:bg-[#1E1814] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] p-5">
      <h2 id="admin-usage-quotas" className="font-serif text-[22px] font-bold flex items-center gap-2">
        <Gauge className="w-5 h-5 text-[#7C3AED]" aria-hidden />
        {t('usageQuotas.title')}
      </h2>
      <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] mt-1">{t('usageQuotas.hint')}</p>
      {error && <p className="mt-3 text-[14px] text-[#B42318]">{t('usageQuotas.error')}</p>}
      {data && (
        <>
          <p className={`mt-3 text-[13px] font-bold ${data.signedUploads ? 'text-[#067647]' : 'text-[#B54708]'}`}>
            {t(data.signedUploads ? 'usageQuotas.signedOn' : 'usageQuotas.signedOff')}
          </p>
          <ul className="mt-3 space-y-3">
            {data.kinds.map((k) => {
              const ratio = k.global > 0 ? Math.min(1, k.used / k.global) : 0;
              const bar = ratio >= 1 ? 'bg-[#B42318]' : ratio >= WARN_RATIO ? 'bg-[#E8B23A]' : 'bg-[#7C3AED]';
              return (
                <li key={k.kind}>
                  <div className="flex justify-between gap-2 text-[14px]">
                    <span className="font-bold">{t(`usageQuotas.kinds.${k.kind}`)}</span>
                    <span className="tabular-nums">{formatNumber(k.used)} / {formatNumber(k.global)}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-[#EBE4FB] dark:bg-[#3A2F27] overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={k.global} aria-valuenow={k.used}>
                    <div className={`h-full ${bar}`} style={{ width: `${ratio * 100}%` }} />
                  </div>
                  <span className="text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{t('usageQuotas.perUser', { n: formatNumber(k.perUser) })}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
