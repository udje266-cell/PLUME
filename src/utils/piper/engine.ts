// Moteur Piper cote page : telechargement des voix (Wi-Fi uniquement, place
// disponible, annulation, progression), synthese via le Web Worker avec
// pre-generation du paragraphe suivant.

import { Capacitor, registerPlugin } from '@capacitor/core';
import { markPiperUsed } from './preloadPolicy';
import { deleteVoice, downloadFiles, isEngineCached, isVoiceCached, listCachedVoices, type DownloadProgress } from './cache';
import {
  ENGINE_FILES, configUrl, defaultPiperQuality, downloadAllowed, findVoice, otherVariant, hasRoomFor, modelUrl, pickPiperVoice, rateToLengthScale, toConnectionKind,
  type ConnectionKind, type PiperGender, type PiperQuality, type PiperVoice,
} from './voices';

// ── Reglage « Wi-Fi uniquement » (par appareil) ───────────────────────────
const WIFI_ONLY_KEY = 'plume.piper.wifiOnly';

export function getWifiOnly(): boolean {
  try { return localStorage.getItem(WIFI_ONLY_KEY) !== '0'; } catch { return true; }
}
export function setWifiOnly(on: boolean): void {
  try { localStorage.setItem(WIFI_ONLY_KEY, on ? '1' : '0'); } catch { /* stockage indisponible */ }
}

// ── Reglage « Voix standard : qualite / rapide » (par appareil) ──────────
const QUALITY_KEY = 'plume.piper.quality';

export function getPiperQuality(): PiperQuality {
  try {
    const v = localStorage.getItem(QUALITY_KEY);
    if (v === 'quality' || v === 'fast') return v;
  } catch { /* stockage indisponible */ }
  const nav = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { deviceMemory?: number });
  return defaultPiperQuality({ cores: nav?.hardwareConcurrency, memoryGb: nav?.deviceMemory });
}
export function setPiperQuality(q: PiperQuality): void {
  try { localStorage.setItem(QUALITY_KEY, q); } catch { /* stockage indisponible */ }
}

// ── Type de connexion : plugin Capacitor Network s'il est installe, sinon
// navigator.connection. ────────────────────────────────────────────────────
interface NetworkPlugin { getStatus(): Promise<{ connected: boolean; connectionType: string }> }
let network: NetworkPlugin | null = null; // enregistre a la demande

export async function getConnectionKind(): Promise<ConnectionKind> {
  try {
    if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Network')) {
      network ??= registerPlugin<NetworkPlugin>('Network');
      const s = await network.getStatus();
      return toConnectionKind(s.connectionType, s.connected);
    }
  } catch { /* repli navigateur */ }
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  const conn = (navigator as Navigator & { connection?: { type?: string } }).connection;
  return toConnectionKind(conn?.type, online);
}

// ── Support ────────────────────────────────────────────────────────────────
export function piperSupported(): boolean {
  return typeof window !== 'undefined' && typeof WebAssembly === 'object' && typeof Worker !== 'undefined'
    && typeof caches !== 'undefined' && typeof BigInt64Array !== 'undefined';
}

// ── Etat des telechargements (observable par l'interface) ────────────────
export interface PiperDownloadState { voice: PiperVoice; loaded: number; total: number }
type Listener = (s: PiperDownloadState | null) => void;
const listeners = new Set<Listener>();
let current: { state: PiperDownloadState; abort: AbortController; promise: Promise<boolean> } | null = null;
const readyVoices = new Set<string>();

export function onPiperDownload(l: Listener): () => void {
  listeners.add(l);
  l(current?.state ?? null);
  return () => { listeners.delete(l); };
}
function emit(s: PiperDownloadState | null) { listeners.forEach((l) => l(s)); }

export function cancelPiperDownload(): void { current?.abort.abort(); }

/** Voix + moteur prets hors ligne ? (memorise apres la premiere verification) */
export async function isPiperReady(v: PiperVoice): Promise<boolean> {
  if (readyVoices.has(v.key)) return true;
  const ok = (await isVoiceCached(v)) && (await isEngineCached());
  if (ok) readyVoices.add(v.key);
  return ok;
}

export async function downloadSizeFor(v: PiperVoice): Promise<number> {
  const engine = (await isEngineCached()) ? 0 : ENGINE_FILES.reduce((s, f) => s + f.sizeBytes, 0);
  return engine + v.sizeBytes;
}

export type DownloadRefusal = 'wifi' | 'offline' | 'space' | 'unsupported';

/** Peut-on lancer le telechargement maintenant ? null = oui, sinon la raison. */
export async function checkDownload(v: PiperVoice): Promise<DownloadRefusal | null> {
  if (!piperSupported()) return 'unsupported';
  const kind = await getConnectionKind();
  if (kind === 'none') return 'offline';
  if (!downloadAllowed(getWifiOnly(), kind)) return 'wifi';
  let estimate: { quota?: number; usage?: number } | null = null;
  try { estimate = (await navigator.storage?.estimate?.()) ?? null; } catch { estimate = null; }
  if (!hasRoomFor(await downloadSizeFor(v), estimate)) return 'space';
  return null;
}

/** Telecharge moteur + voix (une seule operation a la fois). true si pret. */
export function downloadPiperVoice(v: PiperVoice): Promise<boolean> {
  if (current) return current.promise;
  const abort = new AbortController();
  const files = [...ENGINE_FILES, { url: configUrl(v), sizeBytes: 7_000 }, { url: modelUrl(v), sizeBytes: v.sizeBytes }];
  const state: PiperDownloadState = { voice: v, loaded: 0, total: files.reduce((s, f) => s + f.sizeBytes, 0) };
  const promise = (async () => {
    try { await navigator.storage?.persist?.(); } catch { /* facultatif */ }
    try {
      await downloadFiles(files, (p: DownloadProgress) => {
        if (!current) return;
        current.state = { voice: v, loaded: p.loaded, total: p.total };
        emit(current.state);
      }, abort.signal);
      readyVoices.add(v.key);
      return true;
    } catch {
      return false;
    } finally {
      current = null;
      emit(null);
    }
  })();
  current = { state, abort, promise };
  emit(state);
  return promise;
}

export async function removePiperVoice(v: PiperVoice): Promise<void> {
  readyVoices.delete(v.key);
  await deleteVoice(v);
}

export { listCachedVoices, pickPiperVoice, otherVariant };

// ── Synthese (Web Worker) ─────────────────────────────────────────────────
let worker: Worker | null = null;
let lastStage = 'start';
/** Derniere etape atteinte par le moteur (diagnostic). */
export function getPiperStage(): string { return lastStage; }
let nextId = 1;
export interface SynthTiming { modelMs: number; synthMs: number }
const timings = new WeakMap<Blob, SynthTiming>();
/** Temps passe a charger le modele / a synthetiser ce morceau (diagnostic). */
export function getSynthTiming(b: Blob): SynthTiming | undefined { return timings.get(b); }
const pending = new Map<number, { resolve: (b: Blob | null) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./piper.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<{ id: number; wav?: ArrayBuffer; error?: string; cancelled?: boolean; stage?: string; modelMs?: number; synthMs?: number }>) => {
    if (e.data.stage) { lastStage = e.data.stage; return; }
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    if (e.data.wav) {
      const blob = new Blob([e.data.wav], { type: 'audio/wav' });
      timings.set(blob, { modelMs: e.data.modelMs ?? 0, synthMs: e.data.synthMs ?? 0 });
      p.resolve(blob);
    }
    else if (e.data.cancelled) p.resolve(null);
    else p.reject(new Error(e.data.error || 'piper'));
  };
  worker.onerror = (ev) => {
    lastStage = 'worker-error: ' + String((ev as ErrorEvent)?.message || '');
    pending.forEach((p) => p.reject(new Error('worker')));
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/** Demarre le worker a l'avance (ouverture du lecteur) : masque son temps de chargement. */
export function warmUpPiper(): void {
  if (piperSupported()) getWorker();
}

// ── Chargement du modele UNE fois par session, des le lancement ─────────
const LAST_VOICE_KEY = 'plume.piper.lastVoice';
let preloadedKey: string | null = null;

/** Memorise la derniere voix Piper utilisee (prechargee au prochain lancement). */
export function rememberPiperVoice(v: PiperVoice): void {
  try { localStorage.setItem(LAST_VOICE_KEY, v.key); } catch { /* stockage indisponible */ }
  markPiperUsed();
}

/** Charge le modele dans le worker (sans synthese) ; sans effet s'il l'est deja. */
export function preloadPiperModel(v: PiperVoice): void {
  if (!piperSupported() || preloadedKey === v.key) return;
  preloadedKey = v.key;
  getWorker().postMessage({ type: 'load', voiceKey: v.key });
}

/**
 * Au lancement de l'app : si la derniere voix Piper utilisee est en cache,
 * charge son modele en tache de fond (moment d'inactivite).
 */
export function preloadLastPiperVoice(audioEnabled: () => boolean): void {
  if (!piperSupported()) return;
  let key: string | null = null;
  try { key = localStorage.getItem(LAST_VOICE_KEY); } catch { key = null; }
  const v = key ? findVoice(key) : null;
  if (!v) return;
  const run = () => {
    if (!audioEnabled()) return;
    isPiperReady(v).then((ok) => { if (ok) preloadPiperModel(v); }).catch(() => { /* pas de prechargement */ });
  };
  // Appelé par main.tsx DÉJÀ en tâche de fond (après l'accueil) : on attend
  // encore un vrai moment d'inactivité, sans délai forcé.
  const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(run);
  else setTimeout(run, 0);
}

interface SynthJob { id: number; promise: Promise<Blob | null> }
// Pre-generation : cle = voix|vitesse|texte.
const prefetched = new Map<string, SynthJob>();
const MAX_PREFETCH = 6;

function jobKey(v: PiperVoice, rate: number, text: string) { return `${v.key}|${rate}|${text}`; }

function startJob(v: PiperVoice, rate: number, text: string): SynthJob {
  const id = nextId++;
  const promise = new Promise<Blob | null>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ type: 'synth', id, voiceKey: v.key, speakerId: v.speakerId, text, lengthScale: rateToLengthScale(rate) });
  });
  return { id, promise };
}

/** Synthese d'un passage (reutilise une pre-generation si elle existe). */
export function synthesize(v: PiperVoice, text: string, rate: number): Promise<Blob | null> {
  const key = jobKey(v, rate, text);
  const job = prefetched.get(key) ?? startJob(v, rate, text);
  prefetched.delete(key);
  return job.promise;
}

/** Lance la generation du passage suivant pendant la lecture du courant. */
export function prefetch(v: PiperVoice, text: string, rate: number): void {
  if (!text.trim()) return;
  const key = jobKey(v, rate, text);
  if (prefetched.has(key)) return;
  while (prefetched.size >= MAX_PREFETCH) {
    const [oldKey, old] = prefetched.entries().next().value as [string, SynthJob];
    cancelJob(old);
    prefetched.delete(oldKey);
  }
  const job = startJob(v, rate, text);
  job.promise.catch(() => prefetched.delete(key));
  prefetched.set(key, job);
}

function cancelJob(job: SynthJob) {
  worker?.postMessage({ type: 'cancel', id: job.id });
}

/**
 * Annule toutes les syntheses en cours / pre-generees. keepPrefetched garde les
 * pre-generations (ex. premier paragraphe pre-synthetise a l'ouverture, au
 * moment ou la lecture demarre).
 */
export function cancelAllSynthesis(keepPrefetched = false): void {
  const kept = new Set<number>();
  if (keepPrefetched) prefetched.forEach((j) => kept.add(j.id));
  else { prefetched.forEach(cancelJob); prefetched.clear(); }
  pending.forEach((p, id) => {
    if (kept.has(id)) return;
    worker?.postMessage({ type: 'cancel', id });
    p.resolve(null);
    pending.delete(id);
  });
}

export type { PiperGender };
