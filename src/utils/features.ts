// Fonctions activables cote serveur (GET /api/features). Les fonctions IA
// payantes sont desactivees par defaut : en cas d'erreur, tout est false.
import { useEffect, useState } from 'react';

export type Features = {
  aiAssist: boolean;
  aiTranslation: boolean;
  aiReco: boolean;
  neuralVoice: boolean;
  /** Voix naturelle serveur (Google Cloud TTS ou ElevenLabs). */
  naturalVoice: boolean;
  googleVoice: boolean;
};

export const DEFAULT_FEATURES: Features = Object.freeze({
  aiAssist: false,
  aiTranslation: false,
  aiReco: false,
  neuralVoice: false,
  naturalVoice: false,
  googleVoice: false,
});

let cached: Features | null = null;
let pending: Promise<Features> | null = null;

function parseFeatures(data: unknown): Features {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  return {
    aiAssist: d.aiAssist === true,
    aiTranslation: d.aiTranslation === true,
    aiReco: d.aiReco === true,
    neuralVoice: d.neuralVoice === true,
    naturalVoice: d.naturalVoice === true || d.neuralVoice === true,
    googleVoice: d.googleVoice === true,
  };
}

export function getCachedFeatures(): Features {
  return cached ?? DEFAULT_FEATURES;
}

export function loadFeatures(): Promise<Features> {
  if (cached) return Promise.resolve(cached);
  if (pending) return pending;
  pending = fetch('/api/features')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((data) => { cached = parseFeatures(data); return cached; })
    .catch(() => DEFAULT_FEATURES)
    .finally(() => { pending = null; });
  return pending;
}

/** Reinitialise le cache (tests). */
export function resetFeaturesCache(): void {
  cached = null;
  pending = null;
}

export function useFeatures(): Features {
  const [features, setFeatures] = useState<Features>(getCachedFeatures);
  useEffect(() => {
    let alive = true;
    loadFeatures().then((f) => { if (alive) setFeatures(f); });
    return () => { alive = false; };
  }, []);
  return features;
}
