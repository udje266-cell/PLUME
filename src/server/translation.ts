/**
 * Traduction automatique des chapitres : logique pure côté serveur
 * (empreinte du contenu, découpe en morceaux, consignes pour l'IA).
 */
import crypto from 'crypto';
import { STORY_LANGUAGE_NAMES, type TranslationLanguage } from '../utils/storyLanguage';

/** Taille cible d'un morceau envoyé à l'IA (caractères). */
export const TRANSLATION_CHUNK_CHARS = 3500;

/** Empreinte sha256 du titre + contenu actuels (invalide le cache si l'auteur modifie). */
export function chapterContentHash(title: string, content: string): string {
  return crypto.createHash('sha256').update(`${title ?? ''}\u0000${content ?? ''}`).digest('hex');
}

// Coupe APRÈS une fin de paragraphe : ligne vide, </p>, </div>, <br>.
const PARAGRAPH_BOUNDARY = /(?<=\n\s*\n|<\/p>|<\/div>|<br\s*\/?>)/i;
const SENTENCE_BOUNDARY = /(?<=[.!?…»"])\s+/;

function splitOversized(unit: string, max: number): string[] {
  if (unit.length <= max) return [unit];
  const out: string[] = [];
  let cur = '';
  for (const sentence of unit.split(SENTENCE_BOUNDARY)) {
    const piece = cur ? `${cur} ${sentence}` : sentence;
    if (piece.length > max && cur) { out.push(cur); cur = sentence; } else { cur = piece; }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Découpe un contenu en morceaux de taille ≤ max, uniquement aux frontières de
 * paragraphe (une phrase seulement si un paragraphe dépasse à lui seul `max`).
 * Pour un contenu sans paragraphe géant, `chunks.join('') === content`.
 */
export function splitIntoChunks(content: string, max = TRANSLATION_CHUNK_CHARS): string[] {
  if (!content) return [];
  const units = content.split(PARAGRAPH_BOUNDARY).flatMap((u) => splitOversized(u, max));
  const chunks: string[] = [];
  let cur = '';
  for (const unit of units) {
    if (cur && cur.length + unit.length > max) { chunks.push(cur); cur = unit; } else { cur += unit; }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

/** Remet autour du texte traduit les blancs de début/fin du morceau source. */
export function preserveEdgeWhitespace(source: string, translated: string): string {
  const lead = source.match(/^\s*/)?.[0] ?? '';
  const trail = source.match(/\s*$/)?.[0] ?? '';
  return `${lead}${translated.trim()}${trail}`;
}

export function translationSystemPrompt(target: TranslationLanguage, source: string): string {
  const targetName = STORY_LANGUAGE_NAMES[target];
  const sourceName = (STORY_LANGUAGE_NAMES as Record<string, string>)[source] || source;
  return [
    `Tu es un traducteur litteraire professionnel. Traduis le texte fourni (${sourceName}) en ${targetName} (${target}).`,
    'Traduction litteraire fidele : garde le ton, le style, le rythme, les dialogues et leur ponctuation, et les noms propres tels quels.',
    "N'ajoute rien, ne resume rien, ne commente rien, ne censure rien.",
    'Conserve EXACTEMENT la structure : meme nombre de paragraphes, memes lignes vides, et les balises HTML eventuelles (<p>, <br>, <b>, <i>, <em>, <strong>…) a leur place.',
    'Renvoie UNIQUEMENT le texte traduit.',
  ].join(' ');
}

/** Retire un éventuel bloc ``` ajouté par le modèle. */
export function cleanModelOutput(text: string): string {
  return String(text || '').replace(/^```[a-z]*\n?/i, '').replace(/\n?```\s*$/, '').trim();
}
