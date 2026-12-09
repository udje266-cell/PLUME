import { useState } from 'react';
import { confirmDialog } from '../ui/ConfirmHost';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { authHeaders } from '../../utils/auth';
import type { LegacySettingsCtx } from './types';

type Props = {
  ctx: LegacySettingsCtx;
  /** Rendu du bouton d'ouverture (diffère selon la section). */
  triggerClassName?: string;
  triggerLabel?: string;
};

/**
 * Suppression définitive du compte avec RÉ-AUTHENTIFICATION (exigée par le
 * serveur) : mot de passe, ou code e-mail pour les comptes sans mot de passe
 * (ex. créés via Google).
 */
export default function DeleteAccountControls({ ctx, triggerClassName, triggerLabel }: Props) {
  const { currentUser, onLogout, setIsSettingsOpen, setShowStatusToast } = ctx;
  const { t } = useTranslation('settings');
  const hasPassword = (currentUser as { hasPassword?: boolean }).hasPassword !== false;
  const [isConfirming, setIsConfirming] = useState(false);
  const [credential, setCredential] = useState('');

  const toast = (msg: string) => {
    setShowStatusToast(msg);
  };

  const handleStart = async () => {
    if (!(await confirmDialog(t('data.deleteConfirm'), { danger: true }))) return;
    setCredential('');
    setIsConfirming(true);
  };

  const handleSendCode = async () => {
    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: currentUser.email, reason: 'account_delete' }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || t('data.httpError', { status: res.status }));
      }
      toast(t('data.deleteCodeSent'));
    } catch (err: unknown) {
      toast(t('data.deleteFailed', { reason: err instanceof Error ? err.message : t('data.networkError') }));
    }
  };

  const handleDelete = async () => {
    const value = credential.trim();
    if (!value) { toast(t('data.deleteCredentialMissing')); return; }
    try {
      const res = await fetch(`/api/users/${currentUser.id}`, {
        method: 'DELETE',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(hasPassword ? { password: credential } : { code: value }),
      });
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || t('data.httpError', { status: res.status }));
      }
      setIsSettingsOpen(false);
      onLogout?.();
      alert(t('data.deleted'));
    } catch (err: unknown) {
      alert(t('data.deleteFailed', { reason: err instanceof Error ? err.message : t('data.serverError') }));
    }
  };

  if (!isConfirming) {
    return (
      <button type="button" onClick={handleStart}
        className={triggerClassName ?? 'w-full rounded-full border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-[14px] font-semibold flex items-center justify-center gap-2'}>
        {!triggerClassName && <Trash2 className="w-4 h-4" aria-hidden="true" />}{triggerLabel ?? t('data.deleteAction')}
      </button>
    );
  }

  return (
    <div className="space-y-2 w-full">
      <label htmlFor="delete-account-credential" className="block text-[13px] font-medium text-[#241A14] dark:text-[#F1E8DA]">
        {hasPassword ? t('data.deletePasswordLabel') : t('data.deleteCodeLabel')}
      </label>
      {!hasPassword && (
        <button type="button" onClick={handleSendCode}
          className="w-full rounded-full border border-[#7C3AED]/40 text-[#7C3AED] dark:text-[#B9A2F1] text-[13px] font-semibold py-1.5">
          {t('data.deleteSendCode')}
        </button>
      )}
      <input id="delete-account-credential" value={credential} onChange={(e) => setCredential(e.target.value)}
        type={hasPassword ? 'password' : 'text'} inputMode={hasPassword ? undefined : 'numeric'}
        autoComplete={hasPassword ? 'current-password' : 'one-time-code'}
        className="w-full rounded-xl border border-red-200 dark:border-red-900/50 bg-transparent px-3 py-2 text-[14px] text-[#241A14] dark:text-[#F1E8DA]" />
      <div className="flex gap-2">
        <button type="button" onClick={() => setIsConfirming(false)}
          className="flex-1 rounded-full border border-[#D9CBB8] dark:border-[#3A2F27] py-1.5 text-[13px] font-semibold text-[#241A14] dark:text-[#F1E8DA]">
          {t('data.deleteCancel')}
        </button>
        <button type="button" onClick={handleDelete}
          className="flex-1 rounded-full bg-red-600 hover:bg-red-700 text-white py-1.5 text-[13px] font-semibold flex items-center justify-center gap-2">
          <Trash2 className="w-4 h-4" aria-hidden="true" />{t('data.deleteConfirmAction')}
        </button>
      </div>
    </div>
  );
}
