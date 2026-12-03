/// <reference lib="webworker" />
// Synthese Piper dans un Web Worker (l'interface ne bloque jamais).
// Tout vient de la Cache API (telecharge au prealable par la page) :
// fonctionne hors ligne. Un seul fil ONNX (pas besoin de SharedArrayBuffer,
// donc pas d'en-tetes COOP/COEP, compatible WebView Android).

import * as ort from 'onnxruntime-web/wasm';
// Glue Emscripten (MIT) du phonemiseur espeak-ng ; le .wasm et le .data sont
// fournis depuis le cache.
import createPiperPhonemize from '@diffusionstudio/piper-wasm/build/piper_phonemize.js';
import { readCached } from './cache';
import { ENGINE_FILES, configUrl, findVoice, modelUrl } from './voices';
import { decompose, mergeVowelClusters, phonemesToIds, splitSentences, type PhonemeIdMap } from './phonemes';

interface VoiceConfig {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  phoneme_id_map: PhonemeIdMap;
  vowel_clusters?: string[][];
  num_speakers: number;
}

interface PhonemizeModule { callMain(args: string[]): void }

type SynthRequest = { type: 'synth'; id: number; voiceKey: string; speakerId?: number; text: string; lengthScale: number };
type CancelRequest = { type: 'cancel'; id: number };
/** Chargement anticipe du modele (lancement de l'app), sans synthese. */
type LoadRequest = { type: 'load'; voiceKey: string };

const SENTENCE_SILENCE_S = 0.2;

let ortReady: Promise<void> | null = null;
let phonemizer: Promise<PhonemizeModule> | null = null;
let lastPrint: string | null = null;
let loaded: { key: string; session: ort.InferenceSession; config: VoiceConfig } | null = null;
let loading: Promise<NonNullable<typeof loaded>> | null = null;
const cancelled = new Set<number>();

/** Etape en cours (diagnostic d'un blocage sur l'appareil). */
function stage(name: string) { self.postMessage({ stage: name }); }

async function mustRead(url: string): Promise<ArrayBuffer> {
  const buf = await readCached(url);
  if (!buf) throw new Error('not-cached');
  return buf;
}

function initOrt(): Promise<void> {
  ortReady ??= (stage('ort-read'), mustRead(ENGINE_FILES[0].url)).then((wasm) => {
    stage('ort-config');
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmBinary = wasm;
  });
  return ortReady;
}

function initPhonemizer(): Promise<PhonemizeModule> {
  phonemizer ??= (async () => {
    stage('phon-read');
    const [wasm, data] = await Promise.all([mustRead(ENGINE_FILES[1].url), mustRead(ENGINE_FILES[2].url)]);
    stage('phon-init');
    return createPiperPhonemize({
      noInitialRun: true,
      wasmBinary: wasm,
      getPreloadedPackage: () => data,
      locateFile: (u: string) => u,
      print: (s: string) => { lastPrint = s; },
      printErr: () => { /* avertissements espeak ignores */ },
    }) as Promise<PhonemizeModule>;
  })();
  return phonemizer;
}

async function loadVoice(key: string) {
  if (loaded?.key === key) return loaded;
  if (loading) { const l = await loading; if (l.key === key) return l; }
  const v = findVoice(key);
  if (!v) throw new Error('unknown-voice');
  loading = (async () => {
    await initOrt();
    stage('model-read');
    const [model, cfg] = await Promise.all([mustRead(modelUrl(v)), mustRead(configUrl(v))]);
    stage('model-session');
    const config = JSON.parse(new TextDecoder().decode(cfg)) as VoiceConfig;
    if (loaded) { try { await loaded.session.release(); } catch { /* ignore */ } loaded = null; }
    const session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'] });
    loaded = { key, session, config };
    return loaded;
  })();
  try { return await loading; } finally { loading = null; }
}

async function phonemize(text: string, espeakVoice: string): Promise<string[]> {
  const m = await initPhonemizer();
  lastPrint = null;
  m.callMain(['-l', espeakVoice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
  if (!lastPrint) return [];
  const parsed = JSON.parse(lastPrint) as { phonemes?: string[] };
  return parsed.phonemes ?? [];
}

function toWav(pcm: Float32Array, sampleRate: number): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); view.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); w(36, 'data'); view.setUint32(40, pcm.length * 2, true);
  for (let i = 0, p = 44; i < pcm.length; i++, p += 2) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(p, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return view.buffer;
}

interface SynthResult { wav: ArrayBuffer; modelMs: number; synthMs: number }

async function synth(req: SynthRequest): Promise<SynthResult | null> {
  const t0 = performance.now();
  const voice = await loadVoice(req.voiceKey);
  const t1 = performance.now();
  const { config, session } = voice;
  stage('phonemize');
  const phonemes = await phonemize(req.text, config.espeak.voice);
  stage('infer');
  const sentences = splitSentences(phonemes).map((s) => mergeVowelClusters(decompose(s), config.vowel_clusters));
  const silence = new Float32Array(Math.round(config.audio.sample_rate * SENTENCE_SILENCE_S));
  const parts: Float32Array[] = [];
  for (const sentence of sentences) {
    if (cancelled.has(req.id)) return null;
    const ids = phonemesToIds(sentence, config.phoneme_id_map);
    const feeds: Record<string, ort.Tensor> = {
      input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor('float32', Float32Array.from([config.inference.noise_scale, req.lengthScale * config.inference.length_scale, config.inference.noise_w]), [3]),
    };
    if (config.num_speakers > 1) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([BigInt(req.speakerId ?? 0)]), [1]);
    const out = await session.run(feeds);
    parts.push(out.output.data as Float32Array, silence);
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const pcm = new Float32Array(total);
  let off = 0;
  for (const p of parts) { pcm.set(p, off); off += p.length; }
  return { wav: toWav(pcm, config.audio.sample_rate), modelMs: t1 - t0, synthMs: performance.now() - t1 };
}

self.onmessage = async (e: MessageEvent<SynthRequest | CancelRequest | LoadRequest>) => {
  const msg = e.data;
  if (msg.type === 'cancel') { cancelled.add(msg.id); return; }
  if (msg.type === 'load') {
    // Modele + phonemiseur prets d'avance ; un echec sera retente a la synthese.
    loadVoice(msg.voiceKey).then(() => initPhonemizer()).catch(() => { /* ignore */ });
    return;
  }
  if (msg.type !== 'synth') return;
  try {
    const res = await synth(msg);
    if (!res || cancelled.has(msg.id)) { self.postMessage({ id: msg.id, cancelled: true }); return; }
    self.postMessage({ id: msg.id, wav: res.wav, modelMs: res.modelMs, synthMs: res.synthMs }, [res.wav]);
  } catch (err) {
    self.postMessage({ id: msg.id, error: err instanceof Error ? err.message : String(err) });
  } finally {
    cancelled.delete(msg.id);
  }
};
