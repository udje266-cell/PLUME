import { beforeEach, describe, expect, it, vi } from 'vitest';
import { diagPause, diagSoundEnd, diagSoundStart, diagStart, diagStep, formatAudioDiag, getAudioDiag, onAudioDiag } from './audioDiag';

describe('audioDiag', () => {
  beforeEach(() => { vi.useFakeTimers(); onAudioDiag(null); });

  it('mesure le delai du premier son et les etapes', () => {
    const seen = vi.fn();
    onAudioDiag(seen);
    diagStart();
    diagStep('modèle', 1800);
    vi.advanceTimersByTime(2300);
    diagSoundStart('Piper');
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ engine: 'Piper', steps: { modèle: 1800 } }), 'start');
    expect(formatAudioDiag({ engine: 'Piper', totalMs: 2300, steps: { modèle: 1800, synthèse: 500 }, maxGapMs: 0 }))
      .toBe('Piper · 2300 ms (modèle 1800, synthèse 500)');
  });

  it('retient le plus long silence, hors pause', () => {
    diagStart();
    diagSoundStart('Serveur');
    diagSoundEnd(); vi.advanceTimersByTime(250); diagSoundStart('Serveur');
    diagSoundEnd(); vi.advanceTimersByTime(900); diagSoundStart('Serveur');
    diagSoundEnd(); diagPause(); vi.advanceTimersByTime(5000); diagSoundStart('Serveur');
    expect(getAudioDiag()?.maxGapMs).toBe(900);
  });
});
