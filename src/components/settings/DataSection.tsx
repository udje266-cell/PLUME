import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { authHeaders } from '../../utils/auth';
import type { LegacySettingsCtx } from './types';
import { SettingsCard, SettingsNote } from './ui';
import DeleteAccountControls from './DeleteAccountControls';

/** Portabilité (export JSON) et suppression définitive du compte. */
export default function DataSection({ ctx }: { ctx: LegacySettingsCtx }) {
  const { setShowStatusToast } = ctx;
  const { t } = useTranslation('settings');
  const [isExporting, setIsExporting] = useState(false);

  const toast = (msg: string) => {
    setShowStatusToast(msg);
    setTimeout(() => setShowStatusToast(null), 4000);
  };

  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const res = await fetch('/api/me/export', { headers: authHeaders() });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || t('data.httpError', { status: res.status }));
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `plume-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast(t('data.exportReady'));
    } catch (err: unknown) {
      toast(t('data.exportFailed', { reason: err instanceof Error ? err.message : t('data.networkError') }));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <SettingsCard className="space-y-3">
        <h3 className="font-serif text-[17px] font-semibold text-[#241A14] dark:text-[#F1E8DA]">{t('data.exportTitle')}</h3>
        <SettingsNote>{t('data.exportDesc')}</SettingsNote>
        <button type="button" onClick={handleExport} disabled={isExporting} aria-busy={isExporting}
          className="w-full rounded-full bg-[#7C3AED] hover:bg-[#6A2FCF] disabled:opacity-60 text-white text-[14px] font-semibold flex items-center justify-center gap-2">
          <Download className="w-4 h-4" aria-hidden="true" />{isExporting ? t('data.preparing') : t('data.exportTitle')}
        </button>
      </SettingsCard>
      <SettingsCard className="space-y-3 border-red-200 dark:border-red-900/50">
        <h3 className="font-serif text-[17px] font-semibold text-red-600 dark:text-red-400">{t('data.deleteTitle')}</h3>
        <SettingsNote>{t('data.deleteDesc')}</SettingsNote>
        <DeleteAccountControls ctx={ctx} />
      </SettingsCard>
    </>
  );
}
