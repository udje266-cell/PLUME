// Phonemes espeak -> identifiants du modele Piper (port de piper1-gpl :
// phonemize_espeak.py + phoneme_ids.py). Logique pure, testee.

export type PhonemeIdMap = Record<string, number[]>;

const SENTENCE_END = new Set(['.', '!', '?']);

/** Decoupe la liste plate de phonemes en phrases (apres . ! ?). */
export function splitSentences(phonemes: readonly string[]): string[][] {
  const out: string[][] = [];
  let cur: string[] = [];
  for (const p of phonemes) {
    cur.push(p);
    if (SENTENCE_END.has(p)) {
      out.push(cur);
      cur = [];
    }
  }
  if (cur.some((p) => p.trim())) out.push(cur);
  // Le phonemiseur ajoute une espace apres un terminateur : on la retire en tete.
  return out.map((s) => (s[0] === ' ' ? s.slice(1) : s)).filter((s) => s.length > 0);
}

/** Fusionne les groupes vocaliques connus du modele (Piper >= 1.5). */
export function mergeVowelClusters(phones: readonly string[], clusters: readonly (readonly string[])[] | undefined): string[] {
  if (!clusters || !clusters.length) return [...phones];
  const keys = new Set(clusters.map((c) => c.join('\u0000')));
  const maxLen = Math.max(...clusters.map((c) => c.length));
  const out: string[] = [];
  let i = 0;
  while (i < phones.length) {
    let matched = 0;
    for (let n = Math.min(maxLen, phones.length - i); n > 1; n--) {
      if (keys.has(phones.slice(i, i + n).join('\u0000'))) { matched = n; break; }
    }
    if (matched) {
      out.push(phones.slice(i, i + matched).join(''));
      i += matched;
    } else {
      out.push(phones[i]);
      i += 1;
    }
  }
  return out;
}

/** ^ _ p1 _ p2 _ ... $ (phonemes inconnus ignores). */
export function phonemesToIds(phonemes: readonly string[], idMap: PhonemeIdMap): number[] {
  const pad = idMap._ ?? [0];
  const ids: number[] = [...(idMap['^'] ?? [1]), ...pad];
  for (const p of phonemes) {
    const id = idMap[p];
    if (!id) continue;
    ids.push(...id, ...pad);
  }
  ids.push(...(idMap.$ ?? [2]));
  return ids;
}

/** Decompose en points de code (NFD), comme Piper. */
export function decompose(phonemes: readonly string[]): string[] {
  return phonemes.flatMap((p) => Array.from(p.normalize('NFD')));
}
