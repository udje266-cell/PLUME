import { useState } from 'react';
import { confirmDialog } from './ui/ConfirmHost';
import { createPortal } from 'react-dom';
import { Image, Lock, ShieldAlert, Trash2, UserRound, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { authHeaders } from '../utils/auth';

export default function ConversationMenu({ name, userId, blocked, onClose, onBackground, onProfile, onBlock, onDelete, group }: {
  name: string; userId?: string; blocked: boolean; onClose: () => void; onBackground: () => void; onProfile: () => void;
  onBlock?: () => Promise<boolean>; onDelete?: () => Promise<boolean>; group: boolean;
}) {
  const { t } = useTranslation('messages');
  const [reporting, setReporting] = useState(false), [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [reported, setReported] = useState(false);
  const run = async (action: (() => Promise<boolean>) | undefined) => {
    if (!action || busy) return;
    setBusy(true); setError('');
    try { if (await action()) onClose(); else setError(t('menu.saveFailed')); }
    catch { setError(t('menu.connectionLost')); } finally { setBusy(false); }
  };
  return createPortal(<div className="fixed inset-0 z-[2147483100] bg-[#241A14]/55 flex items-end sm:items-center justify-center p-3" onClick={onClose}>
    <section role="dialog" aria-modal="true" aria-label={group ? t('menu.clubOptions') : t('menu.conversationOptions')} onKeyDown={event => { if (event.key === 'Escape' && !busy) onClose(); }} onClick={event => event.stopPropagation()} className="w-full max-w-sm rounded-[22px] bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] p-3 shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none">
      <div className="flex items-center justify-between p-2 mb-1"><h2 className="font-serif text-lg font-bold tracking-[-0.02em]">{reporting ? t('menu.report') : group ? t('menu.clubOptions') : t('menu.conversationOptions')}</h2><button autoFocus type="button" aria-label={t('menu.close')} onClick={onClose} className="h-11 w-11 flex items-center justify-center rounded-full hover:bg-[#F5F2FD] dark:hover:bg-white/10"><X className="w-4 h-4" /></button></div>
      {error && <p role="alert" className="px-2 text-xs font-semibold text-[#B3261E] dark:text-[#FF8A70]">{error}</p>}
      {reported ? <p role="status" className="p-3 text-sm">{t('menu.reported')}</p> : reporting ? <form onSubmit={async event => { event.preventDefault(); if (!reason.trim() || busy) return; setBusy(true); setError(''); try { const response = await fetch(`/api/users/${encodeURIComponent(userId!)}/report`, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ reason }) }); if (!response.ok) throw new Error(); setReported(true); } catch { setError(t('menu.reportFailed')); } finally { setBusy(false); } }} className="p-2 space-y-3"><label className="block text-xs">{t('menu.reason')}<textarea autoFocus aria-label={t('menu.reason')} maxLength={500} required value={reason} onChange={event => setReason(event.target.value)} className="mt-2 w-full rounded-[14px] p-3 bg-white dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] focus:outline-none focus:ring-2 focus:ring-[#7C3AED] text-sm" rows={4} /></label><button disabled={busy || !reason.trim()} className="w-full rounded-full bg-[#9B78EA] border-[1.5px] border-[#ECE7F3] text-white text-sm font-extrabold min-h-[44px] disabled:opacity-50">{busy ? t('sending') : t('menu.sendReport')}</button></form> : <div className="space-y-1">
        <button type="button" onClick={() => { onClose(); onProfile(); }} className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-sm font-semibold min-h-[44px]"><UserRound className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />{group ? t('menu.clubSettings') : t('menu.viewProfile', { name })}</button>
        <button type="button" onClick={() => { onClose(); onBackground(); }} className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-sm font-semibold min-h-[44px]"><Image className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />{t('bg.title')}</button>
        {!group && userId && <>
          <button type="button" disabled={busy} onClick={async () => { if (blocked || await confirmDialog(t('menu.blockConfirm', { name }), { danger: true })) void run(onBlock); }} className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-sm font-semibold min-h-[44px] disabled:opacity-50"><Lock className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />{blocked ? t('menu.unblock') : t('menu.block')}</button>
          <button type="button" onClick={() => setReporting(true)} className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-sm font-semibold min-h-[44px]"><ShieldAlert className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />{t('menu.report')}</button>
        </>}
        {!group && <button type="button" id="delete-conversation-btn" disabled={busy} onClick={async () => { if (await confirmDialog(t('menu.deleteConfirm', { name }), { danger: true })) void run(onDelete); }} className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-[#9B78EA]/15 text-sm font-semibold min-h-[44px] text-[#B3261E] dark:text-[#FF8A70] disabled:opacity-50"><Trash2 className="w-4 h-4" />{t('menu.delete')}</button>}
      </div>}
    </section>
  </div>, document.body);
}
