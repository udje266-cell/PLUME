import { describe, expect, it } from 'vitest';
import { MAX_SENTENCE_CHARS, playSentenceQueue, splitForSpeech } from './speechSentences';

describe('splitForSpeech', () => {
  it('coupe aux fins de phrase en gardant guillemets et ponctuation', () => {
    expect(splitForSpeech('Il pleut. « Viens ! » dit-elle. Pourquoi ?')).toEqual(['Il pleut.', '« Viens ! » dit-elle.', 'Pourquoi ?']);
  });
  it('ne coupe pas apres une abreviation, une initiale ou un nombre decimal', () => {
    expect(splitForSpeech('M. Dupont et J. Verne ont 3.5 ans. Fin.')).toEqual(['M. Dupont et J. Verne ont 3.5 ans.', 'Fin.']);
    expect(splitForSpeech('Mr. Smith left. Dr. Who stayed.')).toEqual(['Mr. Smith left.', 'Dr. Who stayed.']);
  });
  it('gere les points de suspension et la ponctuation arabe', () => {
    expect(splitForSpeech('Attends… Bon. ¿Qué? Sí.')).toEqual(['Attends…', 'Bon.', '¿Qué?', 'Sí.']);
    expect(splitForSpeech('كيف حالك؟ أنا بخير.')).toEqual(['كيف حالك؟', 'أنا بخير.']);
  });
  it('coupe une phrase trop longue aux virgules puis aux espaces', () => {
    const long = Array.from({ length: 30 }, (_, i) => `segment numero ${i}`).join(', ') + '.';
    const parts = splitForSpeech(long);
    expect(parts.length).toBeGreaterThan(1);
    parts.forEach((p) => expect(p.length).toBeLessThanOrEqual(MAX_SENTENCE_CHARS + 1));
    expect(parts[0].endsWith(',')).toBe(true);
    const noComma = 'mot '.repeat(120).trim();
    splitForSpeech(noComma).forEach((p) => expect(p.length).toBeLessThanOrEqual(MAX_SENTENCE_CHARS + 1));
  });
  it('conserve tous les caracteres (meme quota serveur)', () => {
    const text = 'Un.  Deux, trois !\n« Quatre » cinq ? ' + 'x, '.repeat(150);
    const strip = (t: string) => t.replace(/\s+/g, '');
    expect(strip(splitForSpeech(text).join(' '))).toBe(strip(text));
  });
  it('renvoie [] pour un texte vide', () => {
    expect(splitForSpeech('   ')).toEqual([]);
  });
});

describe('playSentenceQueue', () => {
  const deferred = () => {
    let resolve!: (v: string) => void;
    const promise = new Promise<string>((r) => { resolve = r; });
    return { promise, resolve };
  };

  it('joue la 1re phrase des qu elle est prete et garde 2 phrases d avance', async () => {
    const jobs = ['a', 'b', 'c', 'd'].map(() => deferred());
    const started: number[] = [];
    const played: string[] = [];
    const beyond: number[] = [];
    const done = playSentenceQueue<string>({
      sentences: ['a', 'b', 'c', 'd'],
      synth: (_s, i) => { started.push(i); return jobs[i].promise; },
      play: async (audio) => { played.push(audio); },
      isStale: () => false,
      lookahead: 2,
      prefetchBeyond: (n) => beyond.push(n),
    });
    expect(started).toEqual([0, 1, 2]);
    jobs[0].resolve('A');
    await Promise.resolve(); await Promise.resolve();
    expect(played).toEqual(['A']);
    jobs.slice(1).forEach((j, k) => j.resolve('BCD'[k]));
    await done;
    expect(played).toEqual(['A', 'B', 'C', 'D']);
    expect(started).toEqual([0, 1, 2, 3]);
    expect(beyond).toEqual([1, 2]);
  });

  it('prepare le passage suivant des le debut pour un paragraphe d une phrase', async () => {
    const beyond: number[] = [];
    await playSentenceQueue<string>({
      sentences: ['seule'], synth: async (s) => s, play: async () => {}, isStale: () => false, prefetchBeyond: (n) => beyond.push(n),
    });
    expect(beyond).toEqual([2]);
  });

  it('s arrete sans jouer quand la lecture est annulee', async () => {
    let stale = false;
    const played: string[] = [];
    await playSentenceQueue<string>({
      sentences: ['a', 'b'], synth: async (s) => s,
      play: async (a) => { played.push(a); stale = true; }, isStale: () => stale,
    });
    expect(played).toEqual(['a']);
  });

  it('rejette si une synthese echoue', async () => {
    await expect(playSentenceQueue<string>({
      sentences: ['a'], synth: () => Promise.reject(new Error('x')), play: async () => {}, isStale: () => false,
    })).rejects.toThrow('x');
  });
});
