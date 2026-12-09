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
 * Si le type de compte n'a pas encore été choisi (inscription Google), une
 * première étape demande Lecteur / Auteur (même boutons que AuthView). Ce
 * choix fait partie de l'inscription : il ne consomme pas le changement de
 * rôle unique (le serveur reste l'autorité, POST /api/auth/complete-signup).
 */

import { useState } from 'react';
import { Feather, BookOpen, Calendar, PenTool } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { calculateAge } from '../utils/age';

export type InitialRole = 'Lecteur' | 'Auteur';

export interface WelcomeSubmit {
  birthDate?: string;
  role?: InitialRole;
}

interface Props {
  username: string;
  needsBirthDate: boolean;
  needsRole: boolean; // type de compte jamais choisi (inscription Google)
  onSubmit: (values: WelcomeSubmit) => Promise<void>;
}

/** Validation locale de la date (le serveur revalide). Retourne une clé d'erreur ou null. */
export function birthDateErrorKey(birthDate: string): string | null {
  if (!birthDate) return 'welcome.errors.missing';
  const d = new Date(birthDate);
  if (isNaN(d.getTime()) || d >= new Date()) return 'welcome.errors.invalid';
  if (calculateAge(birthDate) < 13) return 'welcome.errors.tooYoung';
  return null;
}

export default function WelcomeBirthdateModal({ username, needsBirthDate, needsRole, onSubmit }: Props) {
  const { t } = useTranslation('misc');
  const [birthDate, setBirthDate] = useState('');
  const [role, setRole] = useState<InitialRole | null>(null);
  const [step, setStep] = useState<'role' | 'birth'>(needsRole ? 'role' : 'birth');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const totalSteps = (needsRole ? 1 : 0) + (needsBirthDate ? 1 : 0);
  const isLastStep = step === 'birth' || !needsBirthDate;

  const handle = async () => {
    setError('');
    if (step === 'role') {
      if (!role) { setError(t('welcome.errors.roleMissing')); return; }
      if (needsBirthDate) { setStep('birth'); return; }
    } else {
      const errKey = birthDateErrorKey(birthDate);
      if (errKey) { setError(t(errKey)); return; }
    }
    setBusy(true);
    try {
      await onSubmit({
        ...(needsBirthDate ? { birthDate } : {}),
        ...(needsRole && role ? { role } : {}),
      });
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
      <div role="dialog" aria-modal="true" aria-labelledby="welcome-birthdate-title" className="w-full max-w-sm bg-white dark:bg-[#1E1814] rounded-[1.75rem] border border-[#7C3AED]/20 shadow-[0_4px_16px_rgba(124,58,237,0.12)] overflow-hidden">
        {/* En-tête de MARQUE, façon écran de connexion PLUME (dégradé violet,
            plume dans un médaillon, accroche). */}
        <div className="relative bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#9B78EA] px-6 pt-7 pb-6 text-white text-center overflow-hidden">
          <div className="absolute -top-10 -end-10 w-32 h-32 rounded-full bg-white/10 blur-2xl pointer-events-none" />
          <div className="absolute -bottom-12 -start-8 w-32 h-32 rounded-full bg-[#B9A2F1]/20 blur-2xl pointer-events-none" />
          <span className="relative inline-flex w-14 h-14 rounded-2xl bg-white/15 backdrop-blur items-center justify-center mb-2.5 ring-1 ring-white/20">
            <Feather className="w-7 h-7" />
          </span>
          <h2 id="welcome-birthdate-title" className="relative font-serif font-bold text-xl leading-tight">{t('welcome.title')}</h2>
          <p className="relative text-[11px] text-white/85 mt-1"><Trans t={t} i18nKey="welcome.greeting" values={{ username }} components={{ b: <span className="font-bold" /> }} /> 🪶</p>
          <p className="relative text-[11px] text-white/90 mt-1 italic">{t('welcome.tagline')}</p>
        </div>

        <div className="p-6 space-y-4">
          {totalSteps > 1 && (
            <p className="text-[11px] font-bold text-[#7C3AED] dark:text-[#B9A2F1] text-center">
              {t('welcome.stepOf', { step: step === 'role' ? 1 : 2, total: totalSteps })}
            </p>
          )}

          {step === 'role' ? (
            <div className="space-y-2">
              <label className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA] block">{t('auth:register.accountType')}</label>
              <div role="radiogroup" aria-label={t('auth:register.accountType')} className="space-y-2">
                {(['Lecteur', 'Auteur'] as const).map((r) => {
                  const selected = role === r;
                  const Icon = r === 'Auteur' ? PenTool : BookOpen;
                  return (
                    <button
                      type="button"
                      key={r}
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setRole(r)}
                      className={`w-full min-h-[44px] flex items-start gap-2.5 p-3 rounded-2xl text-start transition-all border-[1.5px] ${
                        selected
                          ? 'bg-[#7C3AED] text-[#FAF8FD] border-[#ECE7F3]'
                          : 'bg-[#F5F2FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border-transparent dark:border-[#3A2F27]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        <span className="block text-[14px] font-bold">{t(r === 'Auteur' ? 'common:roles.author' : 'common:roles.reader')}</span>
                        <span className={`block text-[11px] leading-snug ${selected ? 'text-white/85' : 'text-[#6B5A48] dark:text-[#B8A992]'}`}>
                          {t(r === 'Auteur' ? 'welcome.roleAuthorDesc' : 'welcome.roleReaderDesc')}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] leading-snug">{t('welcome.roleHint')}</p>
            </div>
          ) : (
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
          )}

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
            {busy ? t('welcome.saving') : isLastStep ? t('welcome.start') : t('welcome.next')}
          </button>

          {needsRole && step === 'birth' && (
            <button
              type="button"
              onClick={() => { setError(''); setStep('role'); }}
              disabled={busy}
              className="w-full py-2 text-[11px] font-bold text-[#6B5A48] dark:text-[#B8A992] hover:text-[#7C3AED]"
            >
              {t('welcome.back')}
            </button>
          )}

          <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] text-center leading-snug pt-0.5">
            <Trans t={t} i18nKey="welcome.tip" components={{ b: <span className="font-bold" /> }} />
          </p>
        </div>
      </div>
    </div>
  );
}
