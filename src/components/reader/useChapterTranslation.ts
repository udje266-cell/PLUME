import { useCallback, useEffect, useMemo, useState } from 'react';
import { authHeaders } from '../../utils/auth';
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
  const available = allowTranslation !== false && targets.length > 0;
  const [target, setTarget] = useState<TranslationLanguage | null>(() => (available ? readPref(storyId, targets) : null));
  const [cache, setCache] = useState<Record<string, ChapterTranslationText>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const key = target ? `${chapterId}:${target}` : '';
  const hasChapter = Boolean(chapterId) && chapterId !== '__empty__';

  useEffect(() => {
    if (!available || !target || !hasChapter || cache[key]) return;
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
    return () => { cancelled = true; };
  }, [available, target, hasChapter, chapterId, key, cache]);

  const enable = useCallback((lang: TranslationLanguage) => {
    setError(null);
    setTarget(lang);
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
