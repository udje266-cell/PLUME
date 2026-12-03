// Voix Piper (sur l'appareil) dans le lecteur : choix de la voix, lancement du
// telechargement a la premiere ecoute dans une langue, etat de progression.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  checkDownload, downloadPiperVoice, downloadSizeFor, isPiperReady, onPiperDownload, piperSupported, pickPiperVoice,
  warmUpPiper, getPiperQuality, otherVariant, preloadPiperModel, type PiperDownloadState,
} from '../../utils/piper/engine';
import { toMegabytes, type PiperGender, type PiperVoice } from '../../utils/piper/voices';

export function languageName(lang: string, uiLang: string): string {
  try {
    return new Intl.DisplayNames([uiLang], { type: 'language' }).of(lang) ?? lang;
  } catch { return lang; }
}

type Notify = (msg: string) => void;

export function usePiperVoice(notify: Notify) {
  const { t, i18n } = useTranslation('reader');
  const [download, setDownload] = useState<PiperDownloadState | null>(null);
  // Une seule tentative (ou un seul message de refus) par voix et par session.
  const attempted = useRef<Set<string>>(new Set());
  const notifyRef = useRef(notify);
  useEffect(() => { notifyRef.current = notify; }, [notify]);

  useEffect(() => onPiperDownload(setDownload), []);

  /** Voix Piper prete pour cette langue, sinon null (et telechargement lance si permis). */
  const resolveVoice = useCallback(async (lang: string, gender: PiperGender): Promise<PiperVoice | null> => {
    if (!piperSupported()) return null;
    const voice = pickPiperVoice(lang, gender, getPiperQuality());
    if (!voice) return null;
    if (await isPiperReady(voice)) { warmUpPiper(); return voice; }
    // L'autre variante (qualite/rapide) du meme locuteur deja en cache : on la
    // lit en attendant que la variante choisie soit telechargee.
    const alt = otherVariant(voice);
    const altReady = alt && (await isPiperReady(alt)) ? alt : null;
    if (attempted.current.has(voice.key)) return altReady;
    attempted.current.add(voice.key);
    // Verifications et telechargement EN TACHE DE FOND : la voix du telephone
    // demarre tout de suite, sans attendre ces controles.
    void (async () => {
      const refusal = await checkDownload(voice);
      const name = languageName(lang, i18n.language);
      if (refusal === 'wifi') notifyRef.current(t('audio.piperWifiOnly', { lang: name }));
      else if (refusal === 'space') notifyRef.current(t('audio.piperNoSpace', { size: toMegabytes(await downloadSizeFor(voice)) }));
      if (refusal) return;
      const ok = await downloadPiperVoice(voice);
      if (ok) notifyRef.current(t('audio.piperReady', { lang: name }));
      else attempted.current.delete(voice.key); // annule / echec : on pourra reessayer
    })().catch(() => attempted.current.delete(voice.key));
    return altReady; // en attendant : autre variante ou voix du telephone
  }, [i18n.language, t]);

  /** Voix Piper deja prete (sans jamais lancer de telechargement), sinon null. */
  const readyVoice = useCallback(async (lang: string, gender: PiperGender): Promise<PiperVoice | null> => {
    if (!piperSupported()) return null;
    const voice = pickPiperVoice(lang, gender, getPiperQuality());
    if (!voice) return null;
    if (await isPiperReady(voice)) { preloadPiperModel(voice); return voice; }
    const alt = otherVariant(voice);
    if (alt && (await isPiperReady(alt))) { preloadPiperModel(alt); return alt; }
    return null;
  }, []);

  return { download, resolveVoice, readyVoice };
}
