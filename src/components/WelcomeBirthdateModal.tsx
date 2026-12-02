/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Modale de bienvenue affichée quand un compte n'a pas encore de date de
 * naissance (typiquement après une inscription « Continuer avec Google », qui
 * ne fournit pas l'âge). Elle : (1) informe l'utilisateur qu'il est en mode
 * LECTEUR, (2) collecte sa date de naissance — indispensable pour afficher les
 * œuvres adaptées à son âge (sans elle, l'âge vaut 0 et le contenu classé est
 * masqué). Impossible à fermer sans saisir une date valide (13 ans minimum).
 */

import { useState } from 'react';
import { Feather, BookOpen, Calendar } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { calculateAge } from '../utils/age';

interface Props {
  username: string;
  isReader: boolean; // afficher la mention « mode Lecteur »
  onSubmit: (birthDate: string) => Promise<void>;
}

export default function WelcomeBirthdateModal({ username, isReader, onSubmit }: Props) {
  const { t } = useTranslation('misc');
  const [birthDate, setBirthDate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handle = async () => {
    setError('');
    if (!birthDate) { setError(t('welcome.errors.missing')); return; }
    const d = new Date(birthDate);
    if (isNaN(d.getTime()) || d >= new Date()) { setError(t('welcome.errors.invalid')); return; }
    if (calculateAge(birthDate) < 13) { setError(t('welcome.errors.tooYoung')); return; }
    setBusy(true);
    try {
      await onSubmit(birthDate);
    } catch (e: any) {
      setError(e?.message || t('welcome.errors.saveFailed'));
    } finally {
      // TOUJOURS relâcher `busy`, même en cas de succès : le parent
      // (handleUpdateProfile) NE lève PAS d'exception en cas d'échec réseau —
      // il affiche son alerte et laisse la modale montée. Sans ce finally, un
      // échec transitoire (Render à froid, 401 de course juste après un signup
      // Google) figeait le bouton sur « Enregistrement… » et verrouillait
      // l'utilisateur hors de l'app derrière une modale plein écran non fermable.
      setBusy(false);
    }
  };

  const maxDate = new Date().toLocaleDateString('sv');

  return (
    <div className="fixed inset-0 z-[200] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 font-sans animate-fade-in">
      <div className="w-full max-w-sm bg-white dark:bg-[#1E1814] rounded-[1.75rem] border border-[#7C3AED]/20 shadow-[0_4px_16px_rgba(124,58,237,0.12)] overflow-hidden">
        {/* En-tête de MARQUE, façon écran de connexion PLUME (dégradé violet,
            plume dans un médaillon, accroche). */}
        <div className="relative bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#9B78EA] px-6 pt-7 pb-6 text-white text-center overflow-hidden">
          <div className="absolute -top-10 -end-10 w-32 h-32 rounded-full bg-white/10 blur-2xl pointer-events-none" />
          <div className="absolute -bottom-12 -start-8 w-32 h-32 rounded-full bg-[#B9A2F1]/20 blur-2xl pointer-events-none" />
          <span className="relative inline-flex w-14 h-14 rounded-2xl bg-white/15 backdrop-blur items-center justify-center mb-2.5 ring-1 ring-white/20">
            <Feather className="w-7 h-7" />
          </span>
          <h2 className="relative font-serif font-bold text-xl leading-tight">{t('welcome.title')}</h2>
          <p className="relative text-[11px] text-white/85 mt-1"><Trans t={t} i18nKey="welcome.greeting" values={{ username }} components={{ b: <span className="font-bold" /> }} /> 🪶</p>
          <p className="relative text-[11px] text-white/70 mt-1 italic">{t('welcome.tagline')}</p>
        </div>

        <div className="p-6 space-y-4">
          {isReader && (
            <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#7C3AED]/10 border border-[#7C3AED]/15">
              <BookOpen className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1] shrink-0 mt-0.5" />
              <p className="text-[11px] text-[#241A14] dark:text-[#EDE6DC] leading-snug">
                <Trans t={t} i18nKey="welcome.readerMode" components={{ mode: <span className="font-bold text-[#7C3AED] dark:text-[#B9A2F1]" />, b: <span className="font-bold" /> }} />
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-[#6B5A48] dark:text-[#B8A992] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> {t('welcome.birthDate')}
            </label>
            <input
              type="date"
              value={birthDate}
              max={maxDate}
              onChange={(e) => setBirthDate(e.target.value)}
              aria-label={t('welcome.birthDate')}
              className="w-full px-3 py-2.5 bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl text-sm focus:ring-1 focus:ring-[#7C3AED] focus:outline-none dark:text-white"
            />
            <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] leading-snug">
              {t('welcome.birthDateHint')}
            </p>
          </div>

          {error && (
            <div className="text-[11px] p-2.5 bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 rounded-xl font-bold">
              ⚠️ {error}
            </div>
          )}

          <button
            onClick={handle}
            disabled={busy}
            className="w-full py-3 bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2"
          >
            {busy ? t('welcome.saving') : t('welcome.start')}
          </button>

          <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] text-center leading-snug pt-0.5">
            <Trans t={t} i18nKey="welcome.tip" components={{ b: <span className="font-bold" /> }} />
          </p>
        </div>
      </div>
    </div>
  );
}
