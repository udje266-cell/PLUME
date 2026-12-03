// « Livre audio » : synthèse vocale.
//
//  • Sur mobile (APK Capacitor), on utilise le moteur TTS NATIF Android/iOS via
//    le plugin @capacitor-community/text-to-speech. C'est indispensable : le
//    WebView Android (surtout Samsung) N'EXPOSE PAS l'API Web Speech du
//    navigateur — window.speechSynthesis y est absent/inopérant.
//  • Sur le web, on utilise l'API Web Speech (SpeechSynthesis) du navigateur.
//
// On lit le texte paragraphe par paragraphe : le composant de lecture surligne
// et fait défiler le paragraphe courant, puis enchaîne via le callback onend.

import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { authHeaders } from './auth';
import { loadFeatures, serverVoicesUnlocked } from './features';
import { reportClientError } from './reportError';
import { getPiperStage } from './piper/engine';
import { cancelAllSynthesis, getSynthTiming, prefetch as piperPrefetch, rememberPiperVoice, synthesize as piperSynthesize } from './piper/engine';
import { splitForSpeech, playSentenceQueue } from './speechSentences';
import { diagPause, diagSoundEnd, diagSoundStart, diagStep, type AudioEngineName } from './audioDiag';
import type { PiperVoice } from './piper/voices';

function isNative(): boolean {
  try { return Capacitor.isNativePlatform(); } catch { return false; }
}

// Index de la meilleure voix FRANÇAISE côté natif (choisie une fois, mise en
// cache). Les voix « réseau » (localService = false) ou « enhanced » sont
// nettement plus naturelles que la voix compacte/locale par défaut, robotique.
let nativeVoiceIndex: number | null = null;

async function ensureNativeVoice(): Promise<void> {
  if (!isNative() || nativeVoiceIndex !== null) return;
  try {
    const { voices } = await TextToSpeech.getSupportedVoices();
    const fr = (voices || [])
      .map((v, i) => ({ v, i }))
      .filter(({ v }) => /^fr/i.test(v.lang || ''));
    if (!fr.length) return;
    const looksHiFi = (name: string) => /network|enhanced|premium|neural|wavenet|natural/i.test(name);
    const looksLoFi = (name: string) => /compact|local|eloquence/i.test(name);
    const pick =
      // 1) Voix « réseau » (haute qualité) française.
      fr.find(({ v }) => v.localService === false) ||
      // 2) Nom évoquant une voix améliorée/neurale.
      fr.find(({ v }) => looksHiFi(v.name || v.voiceURI || '')) ||
      // 3) Éviter explicitement les voix compactes/locales robotiques.
      fr.find(({ v }) => !looksLoFi(v.name || v.voiceURI || '')) ||
      // 4) À défaut, la première voix française disponible.
      fr[0];
    nativeVoiceIndex = pick.i;
  } catch { /* on garde la voix par défaut du système */ }
}

function webSpeechAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof (window as any).SpeechSynthesisUtterance !== 'undefined'
  );
}

// Disponible dès qu'on est en natif (plugin) OU que le navigateur supporte
// l'API Web Speech.
export function ttsSupported(): boolean {
  return isNative() || webSpeechAvailable();
}

// Les voix web sont chargées de façon ASYNCHRONE : getVoices() peut d'abord
// renvoyer une liste vide, remplie ensuite via l'événement `voiceschanged`.
// (Non nécessaire en natif : le moteur système gère la langue lui-même.)
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  // En natif : on précharge (et met en cache) la meilleure voix française.
  if (isNative()) { ensureNativeVoice(); return Promise.resolve([]); }
  if (!webSpeechAvailable()) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const immediate = synth.getVoices();
  if (immediate && immediate.length) return Promise.resolve(immediate);
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      try { synth.removeEventListener('voiceschanged', finish); } catch { /* vieux WebView */ }
      resolve(synth.getVoices());
    };
    try { synth.addEventListener('voiceschanged', finish); } catch { /* vieux WebView */ }
    setTimeout(finish, 1200);
  });
}

export function pickFrenchVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices || !voices.length) return null;
  const fr = voices.filter((v) => /^fr/i.test(v.lang || ''));
  if (!fr.length) return null;
  // Préférer les voix de meilleure qualité (Google / réseau / non locales),
  // plus naturelles que les voix locales par défaut.
  return (
    fr.find((v) => /google|network|enhanced|natural|premium/i.test(v.name || '')) ||
    fr.find((v) => (v as any).localService === false) ||
    fr.find((v) => /fr[-_]?fr/i.test(v.lang || '')) ||
    fr[0]
  );
}

interface SpeakOpts {
  rate?: number;
  /** Tag BCP 47 de la voix voulue (défaut fr-FR) — ex. en-US pour un texte traduit. */
  lang?: string;
  voice?: SpeechSynthesisVoice | null;
  onend?: () => void;
  onerror?: () => void;
}

export type VoiceGender = 'female' | 'male';

interface NeuralOpts extends SpeakOpts {
  /** Langue de l'oeuvre (fr, en, es, pt, ar, de) : choisit la voix serveur. */
  storyLang?: string;
  gender?: VoiceGender;
}

// Lit UN passage. Garantit qu'au plus un des callbacks (onend / onerror) est
// appelé, pour éviter un double avancement de paragraphe.
export function speakText(text: string, opts: SpeakOpts): void {
  let settled = false;
  const finishEnd = () => { if (!settled) { settled = true; opts.onend?.(); } };
  const finishErr = () => { if (!settled) { settled = true; (opts.onerror || opts.onend)?.(); } };
  if (!text || !text.trim()) { finishEnd(); return; }
  const rate = Math.min(2, Math.max(0.5, opts.rate ?? 1));

  // ── NATIF (Android/iOS) : moteur TTS système via le plugin. ──────────────
  if (isNative()) {
    const opt: any = {
      text,
      lang: opts.lang || 'fr-FR',
      rate,
      // Pitch très légèrement adouci : rend la voix un peu moins métallique.
      pitch: 0.95,
      volume: 1.0,
      category: 'playback',
    };
    // Voix française de meilleure qualité si on en a trouvé une.
    if (nativeVoiceIndex !== null && !opts.lang) opt.voice = nativeVoiceIndex;
    diagSoundStart('Téléphone');
    TextToSpeech.speak(opt).then(() => { diagSoundEnd(); finishEnd(); }).catch(finishErr);
    return;
  }

  // ── WEB : API Web Speech du navigateur. ──────────────────────────────────
  if (!webSpeechAvailable()) { finishEnd(); return; }
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate;
    u.lang = opts.lang || 'fr-FR';
    if (opts.voice) u.voice = opts.voice;
    u.onstart = () => diagSoundStart('Téléphone');
    u.onend = () => { diagSoundEnd(); finishEnd(); };
    u.onerror = finishErr;
    window.speechSynthesis.speak(u);
  } catch {
    finishErr();
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// VOIX NEURONALE (ElevenLabs) via le backend.
// Le serveur (/api/tts) synthetise l'audio avec la cle API (cote serveur) et
// renvoie un mp3 que l'on joue ici. Repli automatique sur la voix native si
// indisponible (pas de cle, quota epuise, reseau).
// ═══════════════════════════════════════════════════════════════════════════

// Élément audio RÉUTILISÉ (débloqué par un geste utilisateur) : sur mobile,
// appeler play() APRÈS un fetch async est souvent bloqué/rendu muet. En
// débloquant un même élément dans le tap puis en réutilisant cet élément, la
// lecture fonctionne.
let sharedAudio: HTMLAudioElement | null = null;
let currentAudio: HTMLAudioElement | null = null;
let neuralAvailable: boolean | null = null; // null = pas encore sonde
// Jeton de generation + requete en vol : ttsCancel() incremente le jeton et
// annule le fetch /api/tts, pour qu'une reponse tardive ne soit jamais jouee
// apres Pause/Stop (ni sur l'ecran suivant).
let neuralGeneration = 0;
let neuralAbort: AbortController | null = null;

// mp3 silencieux minimal (pour débloquer la lecture dans le geste).
const SILENT_MP3 =
  'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4LjI5LjEwMAAAAAAAAAAAAAAA//tQxAADB8AhSmxhIIEVCSiJrDCQBTcu3UrAIwUdkRgQbFAZC1CQEwTJ9mjRvBA4UOLD8nKVOWfh+UlK3z/177OXrfOdKl7pyn3Xf//WreyTEFNRTMuOTkuNVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';

// À appeler DANS un geste utilisateur (le tap ▶️) pour autoriser la lecture
// audio ultérieure (voix neuronale jouée après un fetch async).
export function unlockNeuralAudio(): void {
  try {
    if (!sharedAudio) sharedAudio = new Audio();
    sharedAudio.muted = true;
    sharedAudio.src = SILENT_MP3;
    const p = sharedAudio.play();
    if (p && typeof (p as any).then === 'function') {
      (p as Promise<void>).then(() => {
        // Ne pas couper un vrai paragraphe deja affecte entre-temps.
        if (!sharedAudio || sharedAudio.src !== SILENT_MP3) return;
        try { sharedAudio.pause(); sharedAudio.currentTime = 0; sharedAudio.muted = false; } catch { /* ignore */ }
      }).catch(() => { try { sharedAudio!.muted = false; } catch { /* ignore */ } });
    }
  } catch { /* ignore */ }
}

// Sonde une seule fois : le backend a-t-il une voix neuronale configuree ?
export async function neuralTtsAvailable(): Promise<boolean> {
  // Cadenas (SERVER_VOICES_ENABLED) : ni sonde ni voix serveur.
  const features = await loadFeatures();
  if (!features.serverVoices) return false;
  if (neuralAvailable !== null) return neuralAvailable;
  try {
    const res = await fetch('/api/tts/health', { headers: { Accept: 'application/json' } });
    if (!res.ok) { neuralAvailable = false; return false; }
    const data = await res.json().catch(() => ({}));
    neuralAvailable = !!data.available;
  } catch {
    neuralAvailable = false;
  }
  return neuralAvailable;
}

// Coupe la voix neuronale pour la session (quota epuise / erreur persistante)
// afin de basculer proprement sur la voix native.
function disableNeuralForSession() { neuralAvailable = false; }

function stopCurrentAudio() {
  if (currentAudio) {
    try { currentAudio.pause(); currentAudio.src = ''; currentAudio.load(); } catch { /* ignore */ }
    currentAudio = null;
  }
}

// Joue un blob sur l'element audio PARTAGE (debloque dans le geste) ; se
// resout a la fin. Reutiliser le meme element evite tout trou entre morceaux.
function playBlob(blob: Blob, rate: number, engine: AudioEngineName, isStale: () => boolean): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (isStale()) { resolve(); return; }
    const url = URL.createObjectURL(blob);
    if (!sharedAudio) sharedAudio = new Audio();
    const audio = sharedAudio;
    audio.muted = false;
    audio.src = url;
    audio.playbackRate = rate;
    currentAudio = audio;
    const cleanup = () => {
      audio.onended = null; audio.onerror = null; audio.onplaying = null;
      try { URL.revokeObjectURL(url); } catch { /* ignore */ }
      if (currentAudio === audio) currentAudio = null;
    };
    audio.onplaying = () => diagSoundStart(engine);
    audio.onended = () => { diagSoundEnd(); cleanup(); resolve(); };
    audio.onerror = () => { cleanup(); reject(new Error('audio')); };
    audio.play().catch((e) => { cleanup(); reject(new Error('play: ' + String(e?.name || e))); });
  });
}

// Pre-chargements de la voix serveur pour le passage SUIVANT (lecture continue).
const neuralPrefetched = new Map<string, Promise<Blob | null>>();
let neuralPrefetchAbort: AbortController | null = null;
const MAX_NEURAL_PREFETCH = 4;

function neuralKey(text: string, lang: string, gender: string) { return `${lang}|${gender}|${text}`; }

function fetchNeural(text: string, lang: string, gender: VoiceGender | undefined, signal?: AbortSignal): Promise<Blob | null> {
  // Cadenas : aucune requete vers /api/tts (repli Piper / voix du telephone).
  if (!serverVoicesUnlocked()) return Promise.reject(new Error('tts locked'));
  return fetch('/api/tts', {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, lang, gender: gender === 'male' ? 'male' : 'female' }),
    signal,
  }).then((res) => {
    if (!res.ok) {
      // 503 = aucune voix naturelle ; 401/402/429 = cle invalide / quota epuise : on desactive le neuronal
      // pour le reste de la session (repli natif).
      if ([401, 402, 429, 503].includes(res.status)) disableNeuralForSession();
      throw new Error('tts ' + res.status);
    }
    return res.blob();
  });
}

function prefetchNeural(sentences: readonly string[], lang: string, gender: VoiceGender | undefined): void {
  if (!neuralPrefetchAbort && typeof AbortController !== 'undefined') neuralPrefetchAbort = new AbortController();
  for (const text of sentences) {
    const key = neuralKey(text, lang, gender ?? 'female');
    if (neuralPrefetched.has(key)) continue;
    if (neuralPrefetched.size >= MAX_NEURAL_PREFETCH) break;
    const p = fetchNeural(text, lang, gender, neuralPrefetchAbort?.signal);
    p.catch(() => neuralPrefetched.delete(key));
    neuralPrefetched.set(key, p);
  }
}

function takeNeural(text: string, lang: string, gender: VoiceGender | undefined, signal?: AbortSignal): Promise<Blob | null> {
  const key = neuralKey(text, lang, gender ?? 'female');
  const hit = neuralPrefetched.get(key);
  if (hit) { neuralPrefetched.delete(key); return hit; }
  return fetchNeural(text, lang, gender, signal);
}

interface ChainOpts { nextText?: string }

// Lit UN paragraphe avec la voix serveur, PHRASE PAR PHRASE : la 1re phrase
// est demandee d'abord, les suivantes en parallele limite (meme total de
// caracteres). En cas d'echec -> onerror (repli voix native).
export function speakNeural(text: string, opts: NeuralOpts & ChainOpts): void {
  let settled = false;
  const finishEnd = () => { if (!settled) { settled = true; opts.onend?.(); } };
  const finishErr = () => { if (!settled) { settled = true; (opts.onerror || opts.onend)?.(); } };
  const sentences = splitForSpeech(text);
  if (!sentences.length) { finishEnd(); return; }
  const rate = Math.min(2, Math.max(0.5, opts.rate ?? 1));
  const lang = opts.storyLang || 'fr';

  neuralAbort?.abort();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  neuralAbort = controller;
  const generation = ++neuralGeneration;
  const isStale = () => generation !== neuralGeneration;
  const t0 = performance.now();

  playSentenceQueue<Blob>({
    sentences,
    isStale,
    synth: (s) => takeNeural(s, lang, opts.gender, controller?.signal),
    onFirstAudio: () => diagStep('réseau', performance.now() - t0),
    play: (blob) => playBlob(blob, rate, 'Serveur', isStale), // vitesse fixe cote serveur -> ajustee ici
    prefetchBeyond: (count) => { if (opts.nextText) prefetchNeural(splitForSpeech(opts.nextText).slice(0, count), lang, opts.gender); },
  }).then(() => {
    if (isStale()) return;
    if (neuralAbort === controller) neuralAbort = null;
    finishEnd();
  }).catch(() => { if (!isStale()) finishErr(); });
}

/** Annule toute requete neuronale en vol (les reponses tardives sont ignorees). */
function cancelPendingNeural(): void {
  neuralGeneration += 1;
  if (neuralAbort) { try { neuralAbort.abort(); } catch { /* ignore */ } neuralAbort = null; }
  if (neuralPrefetchAbort) { try { neuralPrefetchAbort.abort(); } catch { /* ignore */ } neuralPrefetchAbort = null; }
  neuralPrefetched.clear();
}

// ═══════════════════════════════════════════════════════════════════════════
// VOIX PIPER (sur l'appareil, WebAssembly dans un Web Worker). Aucun texte ne
// quitte l'appareil. Lecture PHRASE PAR PHRASE : 2 phrases d'avance en
// permanence, y compris au-dela du paragraphe (1res phrases du suivant).
// ═══════════════════════════════════════════════════════════════════════════

interface PiperOpts extends Omit<SpeakOpts, 'voice' | 'lang'> {
  piperVoice: PiperVoice;
  /** Texte du passage suivant (paragraphe ou 1er paragraphe du chapitre suivant). */
  nextText?: string;
}

export function speakPiper(text: string, opts: PiperOpts): void {
  let settled = false;
  const finishEnd = () => { if (!settled) { settled = true; opts.onend?.(); } };
  const finishErr = () => { if (!settled) { settled = true; (opts.onerror || opts.onend)?.(); } };
  const sentences = splitForSpeech(text);
  if (!sentences.length) { finishEnd(); return; }
  const rate = Math.min(2, Math.max(0.5, opts.rate ?? 1));
  // Meme jeton que la voix serveur : ttsCancel() rend toute reponse tardive caduque.
  const generation = ++neuralGeneration;
  const isStale = () => generation !== neuralGeneration;
  rememberPiperVoice(opts.piperVoice);

  // Garde-fou : si la 1re phrase ne vient pas (moteur bloque sur l'appareil),
  // on bascule sur la voix du telephone au lieu de rester muet.
  let started = false;
  const timer = setTimeout(() => {
    if (isStale() || settled || started) return;
    lastPiperError = 'timeout @ ' + getPiperStage();
    reportClientError(new Error('piper ' + lastPiperError), 'piper');
    neuralGeneration += 1; // la file en cours devient caduque
    finishErr();
  }, PIPER_TIMEOUT_MS);
  playSentenceQueue<Blob>({
    sentences,
    isStale,
    synth: (s) => piperSynthesize(opts.piperVoice, s, rate),
    onFirstAudio: () => {
      started = true;
      clearTimeout(timer);
    },
    play: (blob, i) => {
      if (i === 0) {
        const t = getSynthTiming(blob);
        if (t) { if (t.modelMs > 0) diagStep('modèle', t.modelMs); diagStep('synthèse', t.synthMs); }
      }
      return playBlob(blob, 1, 'Piper', isStale); // vitesse deja appliquee via length_scale
    },
    prefetchBeyond: (count) => {
      if (!opts.nextText) return;
      for (const s of splitForSpeech(opts.nextText).slice(0, count)) piperPrefetch(opts.piperVoice, s, rate);
    },
  }).then(() => {
    clearTimeout(timer);
    if (!isStale()) finishEnd();
  }).catch((e) => {
    clearTimeout(timer);
    lastPiperError = String(e?.message || e);
    if (lastPiperError !== 'synthesis-empty') reportClientError(e, 'piper');
    if (!isStale()) finishErr();
  });
}

const PIPER_TIMEOUT_MS = 60_000;
let lastPiperError: string | null = null;
/** Derniere erreur de la voix Piper (affichee pour aider au diagnostic). */
export function getLastPiperError(): string | null { return lastPiperError; }

/** keepPrefetched : garde les pre-syntheses Piper (demarrage d'une lecture). */
export function ttsCancel(keepPrefetched = false): void {
  diagPause();
  cancelPendingNeural();
  try { cancelAllSynthesis(keepPrefetched); } catch { /* moteur jamais charge */ }
  stopCurrentAudio();
  if (isNative()) { try { TextToSpeech.stop(); } catch { /* ignore */ } return; }
  if (webSpeechAvailable()) { try { window.speechSynthesis.cancel(); } catch { /* ignore */ } }
}
