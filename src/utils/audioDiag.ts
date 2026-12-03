/**
 * Diagnostic du demarrage audio (Parametres > Lecture) : moteur, delai clic ->
 * premier son, etapes, et plus long silence observe entre deux morceaux.
 */
const DIAG_KEY = 'plume.audio.diag';

export function getAudioDiagEnabled(): boolean {
  try { return localStorage.getItem(DIAG_KEY) === '1'; } catch { return false; }
}
export function setAudioDiagEnabled(on: boolean): void {
  try { localStorage.setItem(DIAG_KEY, on ? '1' : '0'); } catch { /* stockage indisponible */ }
}

export type AudioEngineName = 'Piper' | 'Serveur' | 'Téléphone' | 'Premium';

export interface AudioDiagReport {
  engine: AudioEngineName;
  totalMs: number;
  steps: Record<string, number>;
  maxGapMs: number;
}

interface DiagState {
  t0: number;
  engine: AudioEngineName | null;
  steps: Record<string, number>;
  firstSoundAt: number | null;
  lastEndAt: number | null;
  maxGapMs: number;
}

let state: DiagState | null = null;
type Listener = (r: AudioDiagReport, kind: 'start' | 'gap') => void;
let listener: Listener | null = null;

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function onAudioDiag(l: Listener | null): void { listener = l; }

/** Clic « Ecouter » : nouvelle mesure. */
export function diagStart(): void {
  state = { t0: now(), engine: null, steps: {}, firstSoundAt: null, lastEndAt: null, maxGapMs: 0 };
}

/** Etape mesuree avant le premier son (ex. modele, synthese, reseau). */
export function diagStep(name: string, ms: number): void {
  if (!state || state.firstSoundAt !== null) return;
  state.steps[name] = Math.round(ms);
}

function report(s: DiagState): AudioDiagReport {
  return { engine: s.engine ?? 'Téléphone', totalMs: Math.round((s.firstSoundAt ?? now()) - s.t0), steps: { ...s.steps }, maxGapMs: Math.round(s.maxGapMs) };
}

/** Un morceau commence a sonner. */
export function diagSoundStart(engine: AudioEngineName): void {
  if (!state) return;
  const t = now();
  if (state.firstSoundAt === null) {
    state.firstSoundAt = t;
    state.engine = engine;
    listener?.(report(state), 'start');
    return;
  }
  if (state.lastEndAt !== null) {
    const gap = t - state.lastEndAt;
    if (gap > state.maxGapMs) {
      state.maxGapMs = gap;
      listener?.(report(state), 'gap');
    }
  }
  state.lastEndAt = null;
}

/** Un morceau a fini de sonner. */
export function diagSoundEnd(): void {
  if (state) state.lastEndAt = now();
}

/** Pause / Stop : un silence volontaire n'est pas compte. */
export function diagPause(): void {
  if (state) state.lastEndAt = null;
}

export function getAudioDiag(): AudioDiagReport | null { return state ? report(state) : null; }

/** « Piper · 2300 ms (modele 1800, synthese 500) · silence max 240 ms » */
export function formatAudioDiag(r: AudioDiagReport): string {
  const steps = Object.entries(r.steps).map(([k, v]) => `${k} ${v}`).join(', ');
  const gap = r.maxGapMs > 0 ? ` · silence max ${r.maxGapMs} ms` : '';
  return `${r.engine} · ${r.totalMs} ms${steps ? ` (${steps})` : ''}${gap}`;
}
