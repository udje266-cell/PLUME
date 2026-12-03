import { useCallback, useEffect, useMemo, useState } from 'react';
import { authHeaders } from '../../utils/auth';
import { useFeatures } from '../../utils/features';
import {
  defaultTranslationTarget, isTranslationLanguage, translationPrefKey, translationTargets,
  type TranslationLanguage,
} from '../../utils/storyLanguage';

export interface ChapterTranslationText {
  title: string;
  content: string;
  lang: TranslationLanguage;
}

interface Params {
  storyId: string;
  storyLanguage: unknown;
  allowTranslation?: boolean;
  chapterId: string;
  uiLanguage: unknown;
}

function readPref(storyId: string, targets: TranslationLanguage[]): TranslationLanguage | null {
  try {
    const v = localStorage.getItem(translationPrefKey(storyId));
    return isTranslationLanguage(v) && targets.includes(v) ? v : null;
  } catch { return null; }
}

/**
 * Traduction automatique d'un chapitre dans le lecteur. La langue choisie est
 * mémorisée PAR LIVRE : les chapitres suivants sont traduits automatiquement.
 */
export function useChapterTranslation({ storyId, storyLanguage, allowTranslation, chapterId, uiLanguage }: Params) {
  const targets = useMemo(() => translationTargets(storyLanguage), [storyLanguage]);
  const defaultTarget = useMemo(() => defaultTranslationTarget(storyLanguage, uiLanguage), [storyLanguage, uiLanguage]);
  // Traduction IA desactivable cote serveur : la preference memorisee est
  // conservee mais ignoree tant que la fonction est coupee.
  const { aiTranslation } = useFeatures();
  const available = aiTranslation && allowTranslation !== false && targets.length > 0;
  // Fonction coupee cote serveur : bouton affiche avec un CADENAS (non cliquable).
  const locked = !aiTranslation && allowTranslation !== false && targets.length > 0;
  const [storedTarget, setTarget] = useState<TranslationLanguage | null>(() => (allowTranslation !== false && targets.length > 0 ? readPref(storyId, targets) : null));
  const target = available ? storedTarget : null;
  const [cache, setCache] = useState<Record<string, ChapterTranslationText>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Incrémenté par enable() : permet de relancer après une erreur même si la
  // langue choisie n'a pas changé.
  const [retry, setRetry] = useState(0);
  // Changement de livre sans remontage : on recharge la préférence du nouveau
  // livre (ajustement d'état pendant le rendu, motif recommandé par React).
  const [prefStoryId, setPrefStoryId] = useState(storyId);
  if (prefStoryId !== storyId) {
    setPrefStoryId(storyId);
    setTarget(allowTranslation !== false && targets.length > 0 ? readPref(storyId, targets) : null);
    setError(null);
    setLoading(false);
  }

  const key = target ? `${chapterId}:${target}` : '';
  const hasChapter = Boolean(chapterId) && chapterId !== '__empty__';

  useEffect(() => {
    if (!available || !target || !hasChapter || cache[key]) { setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/chapters/${encodeURIComponent(chapterId)}/translate`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ lang: target }),
    })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw Object.assign(new Error(data?.error || 'error'), { status: r.status });
        if (cancelled) return;
        setCache((prev) => ({ ...prev, [key]: { title: String(data.title || ''), content: String(data.content || ''), lang: target } }));
      })
      .catch((e: { status?: number }) => {
        if (cancelled) return;
        setError(e?.status === 503 ? 'unavailable' : e?.status === 403 ? 'refused' : 'failed');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; setLoading(false); };
  }, [available, target, hasChapter, chapterId, key, cache, retry]);

  const enable = useCallback((lang: TranslationLanguage) => {
    setError(null);
    setTarget(lang);
    setRetry((n) => n + 1);
    try { localStorage.setItem(translationPrefKey(storyId), lang); } catch { /* stockage indisponible */ }
  }, [storyId]);

  const disable = useCallback(() => {
    setTarget(null);
    setError(null);
    setLoading(false);
    try { localStorage.removeItem(translationPrefKey(storyId)); } catch { /* stockage indisponible */ }
  }, [storyId]);

  /** Traduction déjà chargée d'un chapitre quelconque (lecture audio enchaînée). */
  const getCached = useCallback(
    (id: string): ChapterTranslationText | null => (target ? cache[`${id}:${target}`] ?? null : null),
    [cache, target],
  );

  return {
    available,
    locked,
    targets,
    defaultTarget,
    target,
    active: key ? cache[key] ?? null : null,
    loading,
    error,
    enable,
    disable,
    getCached,
  };
}
