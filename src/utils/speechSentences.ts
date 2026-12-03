/**
 * Lecture audio PHRASE PAR PHRASE : decoupage d'un paragraphe en phrases
 * courtes (fr/en/es/pt/de/ar) et file de synthese avec quelques phrases
 * d'avance. La 1re phrase sonne des qu'elle est prete ; les suivantes sont
 * synthetisees pendant la lecture.
 */

/** Longueur maximale d'un morceau (au-dela on coupe aux virgules / espaces). */
export const MAX_SENTENCE_CHARS = 200;
/** Nombre de phrases synthetisees d'avance pendant la lecture. */
export const SENTENCE_LOOKAHEAD = 2;

// Abreviations courantes (minuscule, sans point) : pas de fin de phrase apres.
const ABBREVIATIONS = new Set([
  'm', 'mm', 'mme', 'mmes', 'mlle', 'dr', 'pr', 'st', 'ste', 'etc', 'cf', 'p', 'pp', 'vol', 'chap', 'no', 'n',
  'mr', 'mrs', 'ms', 'prof', 'jr', 'sr', 'vs', 'e.g', 'i.e',
  'sr', 'sra', 'srta', 'dra', 'ud', 'uds', 'sto', 'sta',
  'z.b', 'bzw', 'usw', 'hr', 'fr', 'nr', 'ca',
]);

// Ponctuation de fin de phrase (latine + arabe ؟ et ۔).
const ENDERS = '.!?…؟۔';
// Guillemets / parentheses fermants absorbes par la phrase qui se termine.
const CLOSERS = '»"\')]”’';

function isAbbreviation(text: string, dot: number): boolean {
  const before = text.slice(0, dot);
  const m = /([\p{L}.]+)$/u.exec(before);
  if (!m) return false;
  const word = m[1].toLowerCase();
  if (ABBREVIATIONS.has(word)) return true;
  // Initiale (« J. Verne ») : une seule majuscule.
  return m[1].length === 1 && /\p{Lu}/u.test(m[1]);
}

/** Coupe en phrases selon la ponctuation forte (sans limite de longueur). */
function splitOnEnders(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (!ENDERS.includes(ch)) continue;
    if (ch === '.') {
      if (/\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? '')) continue; // 3.14
      if (isAbbreviation(text, i)) continue;
    }
    let j = i;
    for (;;) {
      if (j + 1 < text.length && (ENDERS.includes(text[j + 1]) || CLOSERS.includes(text[j + 1]))) { j++; continue; }
      // Typographie francaise : « Viens ! » (espace avant le guillemet fermant).
      if (text[j + 1] === ' ' && CLOSERS.includes(text[j + 2] ?? '')) { j += 2; continue; }
      break;
    }
    const next = text[j + 1];
    if (next !== undefined && next !== ' ') continue; // « a.b » : pas une fin
    // Incise apres une replique (« Viens ! » dit-elle) : la phrase continue.
    if (next === ' ' && /\p{Ll}/u.test(text[j + 2] ?? '')) continue;
    out.push(text.slice(start, j + 1).trim());
    start = j + 1;
    i = j;
  }
  const rest = text.slice(start).trim();
  if (rest) out.push(rest);
  return out.filter(Boolean);
}

/** Coupe un morceau trop long aux virgules / points-virgules, puis aux espaces. */
function splitLong(sentence: string, max: number): string[] {
  if (sentence.length <= max) return [sentence];
  const out: string[] = [];
  let rest = sentence;
  while (rest.length > max) {
    const window = rest.slice(0, max + 1);
    let cut = Math.max(window.lastIndexOf(', '), window.lastIndexOf('; '), window.lastIndexOf(': '), window.lastIndexOf('، '), window.lastIndexOf(' — '));
    if (cut > max / 3) cut += 1; // garde la virgule dans le 1er morceau
    else cut = window.lastIndexOf(' ');
    if (cut <= 0) cut = max; // un seul « mot » geant
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/**
 * Decoupe un paragraphe en morceaux a dire (phrases de MAX_SENTENCE_CHARS au
 * plus). Le texte concatene est identique au paragraphe (aux espaces pres) :
 * meme nombre de caracteres envoyes a la synthese serveur (quota).
 */
export function splitForSpeech(paragraph: string, max = MAX_SENTENCE_CHARS): string[] {
  const text = paragraph.replace(/\s+/g, ' ').trim();
  if (!text) return [];
  return splitOnEnders(text).flatMap((s) => splitLong(s, max));
}

export interface SentenceQueueOptions<T> {
  sentences: readonly string[];
  /** Lance la synthese d'une phrase (appele au plus une fois par phrase). */
  synth: (sentence: string, index: number) => Promise<T | null>;
  /** Joue un audio synthetise ; se resout a la fin de la lecture. */
  play: (audio: T, index: number) => Promise<void>;
  /** Lecture annulee (Pause/Stop/autre paragraphe) ? */
  isStale: () => boolean;
  /** Phrases synthetisees d'avance (en plus de celle en cours). */
  lookahead?: number;
  /**
   * La file atteint la fin du paragraphe : prepare `count` phrases du passage
   * suivant (paragraphe ou chapitre suivant) pour une lecture continue.
   */
  prefetchBeyond?: (count: number) => void;
  /** Appele juste avant de jouer la 1re phrase. */
  onFirstAudio?: () => void;
}

/**
 * Joue les phrases dans l'ordre, en gardant `lookahead` syntheses d'avance.
 * Rejette si une synthese ou une lecture echoue ; se resout a la fin (ou
 * des que la lecture est annulee).
 */
export async function playSentenceQueue<T>(o: SentenceQueueOptions<T>): Promise<void> {
  const ahead = Math.max(0, o.lookahead ?? SENTENCE_LOOKAHEAD);
  const jobs: Array<Promise<T | null> | undefined> = [];
  const ensure = (i: number) => {
    if (i < o.sentences.length && !jobs[i]) {
      const job = o.synth(o.sentences[i], i);
      job.catch(() => { /* rejet traite a l'attente */ });
      jobs[i] = job;
    }
  };
  let beyond = 0;
  const n = o.sentences.length;
  for (let i = 0; i < n; i++) {
    for (let k = i; k <= i + ahead; k++) ensure(k);
    const overflow = Math.min(ahead, i + ahead - (n - 1));
    if (overflow > beyond) { beyond = overflow; o.prefetchBeyond?.(overflow); }
    const audio = await jobs[i]!;
    if (o.isStale()) return;
    if (audio === null) throw new Error('synthesis-empty');
    if (i === 0) o.onFirstAudio?.();
    await o.play(audio, i);
    if (o.isStale()) return;
  }
}
