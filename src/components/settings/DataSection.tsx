import React, { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { authHeaders } from '../../utils/auth';
import type { LegacySettingsCtx } from './types';
import { SettingsCard, SettingsNote } from './ui';

/** Portabilité (export JSON) et suppression définitive du compte. */
export default function DataSection({ ctx }: { ctx: LegacySettingsCtx }) {
  const { currentUser, onLogout, setIsSettingsOpen, setShowStatusToast } = ctx;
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
        throw new Error(data.error || `Erreur ${res.status}`);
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
      toast('Ton export est prêt : le fichier JSON a été téléchargé.');
    } catch (err: unknown) {
      toast(`L’export a échoué : ${err instanceof Error ? err.message : 'erreur réseau'}.`);
    } finally {
      setIsExporting(false);
    }
  };

  // Même logique que l'ancienne « Zone dangereuse » du compte.
  const handleDelete = async () => {
    const ok = window.confirm('ATTENTION : Veux-tu vraiment supprimer ton compte Plume pour toujours ? Cette opération est irréversible.');
    if (!ok) return;
    try {
      const res = await fetch(`/api/users/${currentUser.id}`, { method: 'DELETE', headers: authHeaders() });
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Erreur ${res.status}`);
      }
      setIsSettingsOpen(false);
      onLogout?.();
      alert('Ton compte et tes données ont été supprimés. Au revoir !');
    } catch (err: unknown) {
      alert(`La suppression a échoué : ${err instanceof Error ? err.message : 'erreur serveur'}. Réessaie plus tard.`);
    }
  };

  return (
    <>
      <SettingsCard className="space-y-3">
        <h3 className="font-serif text-[17px] font-semibold text-[#241A14] dark:text-[#F1E8DA]">Télécharger mes données</h3>
        <SettingsNote>Reçois une copie de ton profil, de tes histoires, commentaires, messages envoyés, lectures et réglages, au format JSON. Les mots de passe et jetons de sécurité ne sont jamais inclus.</SettingsNote>
        <button type="button" onClick={handleExport} disabled={isExporting} aria-busy={isExporting}
          className="w-full rounded-full bg-[#7C3AED] hover:bg-[#6A2FCF] disabled:opacity-60 text-white text-[14px] font-semibold flex items-center justify-center gap-2">
          <Download className="w-4 h-4" aria-hidden="true" />{isExporting ? 'Préparation…' : 'Télécharger mes données'}
        </button>
      </SettingsCard>
      <SettingsCard className="space-y-3 border-red-200 dark:border-red-900/50">
        <h3 className="font-serif text-[17px] font-semibold text-red-600 dark:text-red-400">Supprimer mon compte</h3>
        <SettingsNote>Toutes tes données Plume seront effacées pour toujours : profil, histoires, commentaires, messages et progression.</SettingsNote>
        <button type="button" onClick={handleDelete}
          className="w-full rounded-full border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-[14px] font-semibold flex items-center justify-center gap-2">
          <Trash2 className="w-4 h-4" aria-hidden="true" />Supprimer définitivement
        </button>
      </SettingsCard>
    </>
  );
}
