/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Editeur d'ecriture IMMERSIF (mobile-first), WYSIWYG :
 *  - zone d'ecriture contentEditable -> gras / italique / souligne VISIBLES en
 *    direct (comme WhatsApp), stockage en HTML leger (<b>/<i>/<u>) ;
 *  - auto-sauvegarde INVISIBLE (debounce + brouillon local + serveur) + bouton
 *    de sauvegarde MANUELLE ; toute sauvegarde lit les valeurs courantes (refs)
 *    pour ne jamais perdre les dernieres modifs a la sortie ;
 *  - mode immersion sans distraction ; navigation entre chapitres par swipe.
 */

import { confirmDelete } from './ui/ConfirmHost';
import { useEffect, useRef, useState, useCallback } from 'react';
import { ChevronLeft, Check, Loader2, Bold, Italic, Underline, Minus, Undo2, Redo2, Maximize2, List, Trash2, Save, Sparkles, X, AlignLeft, Type, Tag, Wand2, Quote, Eye, EyeOff, Lock, ImagePlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Story, Chapter } from '../types';
import i18n from '../i18n';
import { formatNumber } from '../i18n/format';
import { useAndroidBack } from '../utils/backButton';
import { authHeaders } from '../utils/auth';
import { loadFeatures, useFeatures } from '../utils/features';
import { plainFromHtml } from '../utils/chapterParagraphs';
import { rebuildFormattedParagraphs } from '../utils/formattedSplit';
import { sanitizeStoredHtml, CHAPTER_IMAGE_URL } from '../utils/htmlSanitize';
import { uploadImageToCloudinary } from '../utils/uploadImage';
import { showToast } from '../utils/native';

// Assistant d'ecriture en priorite LOCAL. On tente le serveur (DeepSeek) avec un
// TIMEOUT court ; a la moindre indisponibilite (quota/429, erreur, lenteur,
// reseau), on renvoie null -> l'appelant bascule SILENCIEUSEMENT sur le moteur
// local (aucun blocage, aucune erreur affichee). Ainsi le volet fonctionne
// toujours, meme sans cle IA valide.
async function requestAI(mode: string, text: string): Promise<string | null> {
  // Assistant IA desactive (drapeau serveur) : aucun appel, repli local direct.
  if (!(await loadFeatures()).aiAssist) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    let res: Response;
    try {
      res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ mode, text }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    // 503 (non configuree), 429 (quota), 4xx/5xx : dans TOUS les cas on retombe
    // sur le moteur local, sans exception ni message d'erreur.
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.result === 'string' && data.result.trim() ? data.result.trim() : null;
  } catch {
    return null; // timeout / abort / reseau -> repli local
  }
}

interface ImmersiveEditorProps {
  story: Story;
  chapter: Chapter | null;
  fontFamily?: string;
  fontSize?: string;
  onPersistNew: (data: Partial<Chapter>) => Chapter | void;
  onPersistUpdate: (chapterId: string, data: Partial<Chapter>) => void;
  onDelete?: (chapterId: string) => void;
  onClose: () => void;
  onSwitchChapter: (target: Chapter | 'new') => void;
}

type SaveState = 'idle' | 'dirty' | 'saving' | 'saved';

const DRAFT_KEY = (storyId: string, chId: string) => `plume_chapter_draft_${storyId}_${chId}`;

function plainTextOf(html: string): string {
  return plainFromHtml(html || '').trim();
}

/* ===========================================================================
   MINI-IA D'ECRITURE — Decoupage intelligent d'un texte en paragraphes.
   Moteur local (aucune cle API, fonctionne hors-ligne) : analyse de ponctuation
   francaise, gestion des dialogues (tirets cadratins / guillemets), des
   abreviations et des nombres, regroupement equilibre des phrases et passage a
   la ligne sur les marqueurs de rupture narrative (temps, lieu, opposition).
   =========================================================================== */

const FR_ABBREVIATIONS = new Set([
  'm', 'mm', 'mme', 'mmes', 'mlle', 'mlles', 'mr', 'dr', 'drs', 'pr', 'me', 'mgr',
  'st', 'ste', 'sts', 'stes', 'vs', 'etc', 'cf', 'ex', 'p', 'pp', 'no', 'nos', 'n',
  'art', 'env', 'av', 'bd', 'fbg', 'rte', 'tel', 'fig', 'al', 'ph', 'jc', 'apr',
  'min', 'max', 'rd', 'bis', 'ch', 'vol', 'chap', 'cad', 'qqn', 'qqch', 'vol',
]);

// Marqueurs de RUPTURE : provoquent un nouveau paragraphe quand une phrase debute par eux.
const FR_TRANSITIONS = [
  'soudain', 'tout a coup', "tout d'un coup", 'tout d un coup', 'cependant', 'pourtant',
  'neanmoins', 'toutefois', 'plus tard', 'le lendemain', 'la veille', 'le jour suivant',
  'le surlendemain', 'quelques instants plus tard', 'quelques minutes plus tard',
  'quelques heures plus tard', 'quelques jours plus tard', 'au meme moment', 'au meme instant',
  'pendant ce temps', 'puis', 'ensuite', 'enfin', 'alors', 'aussitot', 'peu apres',
  'le soir', 'le matin', 'la nuit', 'au matin', 'au soir', "c'est alors", 'c est alors',
  'des lors', 'finalement', 'de retour', 'plus loin', 'au loin', 'dehors', 'a l interieur',
  "a l'interieur", 'un instant plus tard', 'une fois', 'apres un moment', 'des le lendemain',
];

function stripDiacritics(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function escapeHtml(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// HTML de la zone editable -> texte brut en PRESERVANT les sauts de ligne
// (chaque <div>/<p>/<br> devient un retour a la ligne).
function htmlToTextWithBreaks(html: string): string {
  const s = (html || '')
    .replace(/<\/(div|p|h[1-6]|li)>/gi, '\n')
    .replace(/<br\s*\/?>(?!$)/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return plainFromHtml(s).replace(/\u00a0/g, ' ');
}

function isDialogueLine(s: string): boolean {
  return /^\s*([—–-]\s|[«"])/.test(s);
}

function startsWithTransition(sentence: string): boolean {
  const low = stripDiacritics(sentence.trim().toLowerCase());
  return FR_TRANSITIONS.some((t) => {
    const tt = stripDiacritics(t);
    return low === tt || low.startsWith(tt + ' ') || low.startsWith(tt + ',') || low.startsWith(tt + "'") || low.startsWith(tt + '’');
  });
}

// Decoupe un bloc narratif en phrases (ponctuation FR, gestion abreviations/nombres).
function splitSentences(block: string): string[] {
  const text = block.replace(/\s+/g, ' ').trim();
  if (!text) return [];
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '.' || ch === '!' || ch === '?' || ch === '…') {
      // Protege les decimales (3.14) et les abreviations (M. Dupont, etc.).
      if (ch === '.') {
        const prev = text[i - 1];
        const nx = text[i + 1];
        if (prev && /\d/.test(prev) && nx && /\d/.test(nx)) continue;
        let k = i - 1; let w = '';
        while (k >= 0 && /[A-Za-zÀ-ÿ]/.test(text[k])) { w = text[k] + w; k--; }
        if (w && FR_ABBREVIATIONS.has(stripDiacritics(w.toLowerCase()))) continue;
        if (w.length === 1 && /[A-ZÀ-Þ]/.test(w)) continue; // initiale (« J. »)
      }
      // Absorbe une grappe de ponctuation finale et les guillemets fermants.
      let j = i;
      while (j + 1 < text.length && '.!?…»"\')'.includes(text[j + 1])) j++;
      const sep = text[j + 1];
      if (sep === undefined) { out.push(text.slice(start).trim()); start = text.length; break; }
      if (sep === ' ') {
        const after = text[j + 2];
        if (after && /[A-ZÀ-Þ0-9«—–"'(]/.test(after)) {
          out.push(text.slice(start, j + 1).trim());
          start = j + 2;
          i = j + 1;
        }
      }
    }
  }
  if (start < text.length) out.push(text.slice(start).trim());
  return out.filter(Boolean);
}

// Regroupe des phrases en paragraphes equilibres (~2-4 phrases), nouveau
// paragraphe sur marqueur de rupture ou au-dela d'une longueur confortable.
function groupSentences(sentences: string[]): string[] {
  const paras: string[] = [];
  let buf: string[] = [];
  let chars = 0;
  const flush = () => { if (buf.length) { paras.push(buf.join(' ')); buf = []; chars = 0; } };
  for (const s of sentences) {
    const newTopic = buf.length > 0 && startsWithTransition(s);
    const tooLong = buf.length >= 4 || chars > 320;
    if (newTopic || tooLong) flush();
    buf.push(s);
    chars += s.length + 1;
  }
  flush();
  return paras;
}

// Pipeline complet : respecte les coupures fortes (lignes vides) et les
// dialogues, reforme le reste en paragraphes lisibles.
function segmentIntoParagraphs(input: string): string[] {
  const out: string[] = [];
  const blocks = input.split(/\n\s*\n+/);
  for (const block of blocks) {
    const lines = block.split(/\n/).map((l) => l.trim()).filter(Boolean);
    let narrative: string[] = [];
    const flushNarrative = () => {
      if (!narrative.length) return;
      out.push(...groupSentences(splitSentences(narrative.join(' '))));
      narrative = [];
    };
    for (const line of lines) {
      if (isDialogueLine(line)) { flushNarrative(); out.push(line); }
      else narrative.push(line);
    }
    flushNarrative();
  }
  return out.filter(Boolean);
}

// Paragraphes -> HTML pour la zone editable (un <div> par paragraphe, ligne
// vide entre chacun pour aerer la redaction ; rendu correct cote lecture).
function paragraphsToEditorHtml(paras: string[]): string {
  return paras.map((p) => `<div>${escapeHtml(p)}</div>`).join('<div><br></div>');
}

/* ===========================================================================
   MINI-IA — Nettoyage TYPOGRAPHIQUE & PONCTUATION (francais), deterministe.
   Corrige les espaces, la ponctuation, les majuscules de debut de phrase, les
   apostrophes/points de suspension, sans rien inventer.
   =========================================================================== */
function cleanFrenchTypography(input: string): { text: string; changes: number } {
  const before = input;
  // Travaille ligne par ligne pour preserver les paragraphes.
  const lines = input.replace(/\r/g, '').split('\n');
  const cleanedLines = lines.map((line) => {
    let s = line;
    // Espaces multiples -> un seul ; supprime espaces en bord de ligne.
    s = s.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/g, '').replace(/^[ \t]+/g, '');
    if (!s) return s;
    // Apostrophe droite -> typographique.
    s = s.replace(/'/g, '’');
    // Points de suspension : "..." -> "…" ; ".. " ou ".... " normalises.
    s = s.replace(/\.{3,}/g, '…');
    // Pas d'espace AVANT , . ) … et apostrophe.
    s = s.replace(/\s+([,.\)…])/g, '$1');
    // Un espace APRES une fin de phrase (. ! ? …) collee au mot suivant
    // (sans casser les decimales : le lookahead exige une LETTRE).
    s = s.replace(/([.!?…])(?=[A-Za-zÀ-ÿ«“(])/g, '$1 ');
    // Un espace APRES , ; : ) si colle a un mot.
    s = s.replace(/([,;:\)])(?=[A-Za-zÀ-ÿ«“(])/g, '$1 ');
    // Pas d'espace juste apres une parenthese/guillemet ouvrant.
    s = s.replace(/([(«“])\s+/g, '$1');
    // Espace insecable AVANT ; : ! ? et » (typographie FR), si precede d'un mot.
    s = s.replace(/\s*([;:!?»])/g, ' $1').replace(/ +([;:!?»])/g, ' $1');
    // Espace insecable APRES « ouvrant.
    s = s.replace(/«\s*/g, '« ');
    // Recolle les espaces multiples eventuels reintroduits.
    s = s.replace(/ {2,}/g, ' ').trimEnd();
    return s;
  });
  let text = cleanedLines.join('\n').replace(/\n{3,}/g, '\n\n');

  // Majuscule en debut de phrase (apres . ! ? … et en tout debut).
  text = text.replace(/(^|[.!?…]\s+|\n\s*)([a-zà-ÿ])/g, (_m, p1, p2) => p1 + p2.toUpperCase());

  // Nombre de corrections : diff par mots (occurrences ajoutees / retirees).
  const changes = countTokenChanges(before, text);
  return { text, changes };
}

/* ===========================================================================
   MINI-IA — Suggestions de TITRE de chapitre a partir du contenu.
   =========================================================================== */
const FR_STOPWORDS = new Set([
  'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'au', 'aux', 'et', 'ou', 'mais',
  'donc', 'or', 'ni', 'car', 'que', 'qui', 'quoi', 'dont', 'ou', 'a', 'à', 'dans',
  'en', 'par', 'pour', 'sur', 'sous', 'avec', 'sans', 'chez', 'vers', 'entre', 'il',
  'elle', 'ils', 'elles', 'je', 'tu', 'nous', 'vous', 'on', 'se', 'sa', 'son', 'ses',
  'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'leur', 'leurs', 'ce', 'cet', 'cette', 'ces',
  'est', 'sont', 'etait', 'était', 'etre', 'être', 'avoir', 'avait', 'ne', 'pas', 'plus',
  'tout', 'tous', 'toute', 'toutes', 'comme', 'si', 'y', 'lui', 'me', 'te', 'cela', 'ca', 'ça',
]);

// Lexiques THEMATIQUES : label = mot-titre ; "de" = forme genitive correcte
// (genre/elision gere a la main) ; cues = indices a reperer dans le texte.
const FR_THEMES: { label: string; de: string; cues: string[] }[] = [
  { label: 'Trahison', de: 'de la trahison', cues: ['trahi', 'trahison', 'mensonge', 'mentir', 'traitre', 'traître', 'duperie', 'complot'] },
  { label: 'Vengeance', de: 'de la vengeance', cues: ['vengeance', 'venger', 'represaille', 'représaille', 'punir', 'chatiment', 'châtiment'] },
  { label: 'Amour', de: 'de l’amour', cues: ['amour', 'aimer', 'aimait', 'baiser', 'coeur', 'cœur', 'passion', 'tendresse', 'desir', 'désir', 'amoureux', 'amoureuse'] },
  { label: 'Deuil', de: 'du deuil', cues: ['mort', 'mourir', 'mourut', 'deuil', 'tombe', 'cadavre', 'funeraille', 'funéraille', 'disparu', 'larmes', 'pleurer'] },
  { label: 'Peur', de: 'de la peur', cues: ['peur', 'terreur', 'effroi', 'angoisse', 'cauchemar', 'horreur', 'trembler', 'frayeur', 'panique'] },
  { label: 'Secret', de: 'du secret', cues: ['secret', 'cacher', 'cachait', 'dissimuler', 'mystere', 'mystère', 'enigme', 'énigme', 'verite', 'vérité', 'reveler', 'révéler'] },
  { label: 'Exil', de: 'de l’exil', cues: ['exil', 'fuir', 'fuite', 'depart', 'départ', 'voyage', 'quitter', 'errance', 'frontiere', 'frontière'] },
  { label: 'Guerre', de: 'de la guerre', cues: ['guerre', 'bataille', 'combat', 'soldat', 'armee', 'armée', 'sang', 'epee', 'épée', 'ennemi'] },
  { label: 'Pouvoir', de: 'du pouvoir', cues: ['roi', 'reine', 'trone', 'trône', 'pouvoir', 'couronne', 'royaume', 'empire', 'regner', 'régner'] },
  { label: 'Nuit', de: 'de la nuit', cues: ['nuit', 'ombre', 'tenebre', 'ténèbre', 'obscurite', 'obscurité', 'lune', 'minuit', 'sombre'] },
  { label: 'Espoir', de: 'de l’espoir', cues: ['espoir', 'esperer', 'espérer', 'lumiere', 'lumière', 'aube', 'renaitre', 'renaître', 'avenir', 'reve', 'rêve', 'promesse'] },
  { label: 'Famille', de: 'de la famille', cues: ['pere', 'père', 'mere', 'mère', 'fils', 'frere', 'frère', 'soeur', 'sœur', 'famille', 'enfant', 'heritage', 'héritage'] },
];

function titleCase(w: string): string {
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : w;
}

// Patrons de titres francais (moteur local) ; le titre de repli est localise.
function suggestChapterTitles(input: string, fallbackTitle: string): string[] {
  const text = input.replace(/\s+/g, ' ').trim();
  if (!text) return [fallbackTitle];

  const sentences = text.split(/(?<=[.!?…])\s+/).map((s) => s.trim()).filter(Boolean);
  const firstSentence = sentences[0] || text;
  const lastSentence = sentences[sentences.length - 1] || '';

  // --- Mots de contenu ponderes (frequence + bonus 1re / derniere phrase) ---
  const weight = new Map<string, number>();
  const firstLower = firstSentence.toLowerCase();
  const lastLower = lastSentence.toLowerCase();
  for (const raw of text.split(/[^A-Za-zÀ-ÿ]+/)) {
    const w = raw.toLowerCase();
    if (w.length < 4 || FR_STOPWORDS.has(w)) continue;
    let inc = 1;
    if (firstLower.includes(w)) inc += 1;
    if (lastLower.includes(w)) inc += 1;
    weight.set(w, (weight.get(w) || 0) + inc);
  }
  const ranked = [...weight.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w);

  // --- Noms propres (mot capitalise EN MILIEU de phrase) = personnages / lieux ---
  const properFreq = new Map<string, number>();
  for (const s of sentences) {
    s.split(/\s+/).forEach((tok, i) => {
      const clean = tok.replace(/[^A-Za-zÀ-ÿ’'-]/g, '');
      if (i === 0 || clean.length < 3) return; // ignore le 1er mot (debut de phrase)
      if (/^[A-ZÀ-Þ][a-zà-ÿ’'-]+$/.test(clean) && !FR_STOPWORDS.has(clean.toLowerCase())) {
        properFreq.set(clean, (properFreq.get(clean) || 0) + 1);
      }
    });
  }
  const names = [...properFreq.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w);

  // --- Theme dominant (comptage d'indices lexicaux) ---
  const lowAll = text.toLowerCase();
  let theme: { label: string; de: string } | null = null;
  let bestScore = 0;
  for (const t of FR_THEMES) {
    let sc = 0;
    for (const cue of t.cues) {
      const m = lowAll.match(new RegExp(`\\b${cue}`, 'g'));
      if (m) sc += m.length;
    }
    if (sc > bestScore) { bestScore = sc; theme = t; }
  }

  const key = ranked[0] ? titleCase(ranked[0]) : '';
  const key2 = ranked[1] ? titleCase(ranked[1]) : '';
  const name = names[0] || '';
  const name2 = names[1] || '';

  // --- Composition via patrons litteraires (grammaticalement surs) ---
  const out: string[] = [];
  if (theme && name) out.push(`${name}, ${theme.label.toLowerCase() === 'amour' ? 'l’heure ' : 'le poids '}${theme.de}`);
  if (theme) out.push(`L’ombre ${theme.de}`);
  if (name) out.push(`Le secret de ${name}`);
  if (theme) out.push(theme.label);
  if (theme) out.push(`Au nom ${theme.de}`);
  if (name && name2) out.push(`${name} & ${name2}`);
  // « Le jour ou … » construit a partir de la 1re phrase.
  const clause = firstSentence.replace(/[.!?…]+$/, '').split(/\s+/).slice(0, 7).join(' ').toLowerCase();
  if (clause.split(' ').length >= 3) out.push(`Le jour où ${clause}`);
  if (key && theme && key.toLowerCase() !== theme.label.toLowerCase()) out.push(`${key} ${theme.de}`);
  if (key && key2) out.push(`${key} et ${key2.toLowerCase()}`);
  if (key) out.push(key);

  const cleaned = out.map((t) => t.trim()).filter((t) => t.length >= 3 && t.length <= 52);
  const uniq = [...new Set(cleaned)].slice(0, 5);
  uniq.push(fallbackTitle);
  return [...new Set(uniq)].slice(0, 5);
}

/* ===========================================================================
   MINI-IA — ANALYSE DU TEXTE (locale, hors-ligne) pour aider les auteurs :
   statistiques, phrases trop longues, mots repetes, adverbes, verbes faibles,
   debuts de phrase repetitifs, richesse lexicale, et conseils concrets.
   =========================================================================== */
const FR_WEAK_VERBS = new Set([
  'etre', 'est', 'sont', 'etait', 'etaient', 'sera', 'serait', 'suis', 'es', 'soit',
  'avoir', 'a', 'ai', 'as', 'ont', 'avait', 'avaient', 'aura', 'aurait', 'avais',
  'faire', 'fait', 'fais', 'font', 'faisait', 'faisaient', 'fera', 'ferait',
  'dire', 'dit', 'dis', 'disent', 'disait', 'disaient', 'dira',
  'aller', 'va', 'vais', 'vas', 'vont', 'allait', 'mettre', 'met', 'mit',
  'chose', 'choses', 'truc', 'trucs', 'tres', 'vraiment',
]);

interface TextAnalysis {
  words: number;
  sentences: number;
  paragraphs: number;
  readingMin: number;
  avgSentenceLen: number;
  longSentences: { text: string; len: number }[];
  repeatedWords: { word: string; count: number }[];
  adverbCount: number;
  weakVerbPct: number;
  dialoguePct: number;
  startRepeats: { word: string; count: number }[];
  richnessPct: number;
  tips: string[];
}

/** Compte de mots unique pour tout l'editeur (Sommaire, assistant, analyse). */
function countWords(s: string): number {
  return wordTokens(s).length;
}

/** Nombre d'occurrences de « mots » (separes par des espaces) qui different entre deux textes. */
function countTokenChanges(before: string, after: string): number {
  const counts = new Map<string, number>();
  for (const t of before.split(/\s+/).filter(Boolean)) counts.set(t, (counts.get(t) || 0) + 1);
  let added = 0;
  for (const t of after.split(/\s+/).filter(Boolean)) {
    const c = counts.get(t) || 0;
    if (c > 0) counts.set(t, c - 1); else added++;
  }
  let removed = 0;
  for (const c of counts.values()) removed += c;
  return Math.max(added, removed);
}

function wordTokens(s: string): string[] {
  return (s.toLowerCase().match(/[a-zà-ÿ]+(?:[’'-][a-zà-ÿ]+)*/g) || []);
}
function deAccentKey(w: string): string {
  return stripDiacritics(w.replace(/[’'-]/g, ''));
}

function analyzeText(input: string): TextAnalysis {
  const text = input.replace(/\r/g, '').trim();
  // L'éditeur produit une ligne par paragraphe (un saut de ligne simple) :
  // on compte chaque ligne non vide comme un paragraphe.
  const paragraphs = text.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const sentences = splitSentences(text.replace(/\n+/g, ' '));
  const tokens = wordTokens(text);
  const words = tokens.length;
  const sentCount = Math.max(1, sentences.length);
  const avgSentenceLen = words / sentCount;
  const readingMin = Math.max(1, Math.round(words / 200));

  // Mots de contenu repetes (>= 4 occurrences, hors mots-outils).
  const freq = new Map<string, number>();
  for (const w of tokens) {
    const k = deAccentKey(w);
    if (k.length < 4 || FR_STOPWORDS.has(stripDiacritics(w)) || FR_STOPWORDS.has(w)) continue;
    freq.set(k, (freq.get(k) || 0) + 1);
  }
  const repeatedWords = [...freq.entries()].filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([word, count]) => ({ word, count }));

  // Phrases trop longues (>= 30 mots).
  const longSentences = sentences
    .map((s) => ({ text: s, len: wordTokens(s).length }))
    .filter((s) => s.len >= 30)
    .sort((a, b) => b.len - a.len)
    .slice(0, 3);

  // Adverbes en « -ment ».
  const adverbCount = tokens.filter((w) => /ment$/.test(w) && w.length > 5).length;

  // Verbes / mots faibles.
  const weakCount = tokens.filter((w) => FR_WEAK_VERBS.has(deAccentKey(w))).length;
  const weakVerbPct = words ? (weakCount / words) * 100 : 0;

  // Proportion de dialogue (lignes commençant par un tiret cadratin / guillemet).
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const dialogueLines = lines.filter((l) => /^([—–-]\s|«)/.test(l)).length;
  const dialoguePct = lines.length ? (dialogueLines / lines.length) * 100 : 0;

  // Debuts de phrase repetitifs.
  const startFreq = new Map<string, number>();
  for (const s of sentences) {
    const m = s.match(/[A-Za-zÀ-ÿ’'-]+/);
    if (!m) continue;
    const w = m[0].toLowerCase();
    if (FR_STOPWORDS.has(stripDiacritics(w)) || FR_STOPWORDS.has(w)) continue;
    startFreq.set(w, (startFreq.get(w) || 0) + 1);
  }
  const startRepeats = [...startFreq.entries()].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([word, count]) => ({ word, count }));

  // Richesse lexicale (mots uniques / total).
  const richnessPct = words ? (new Set(tokens.map(deAccentKey)).size / words) * 100 : 0;

  const tr = (key: string, opts?: Record<string, unknown>): string => i18n.t(`editor:tips.${key}`, opts);
  const tips: string[] = [];
  if (avgSentenceLen > 25) tips.push(tr('longAvg', { count: formatNumber(Math.round(avgSentenceLen)) }));
  if (longSentences.length) tips.push(tr('longSentences', { count: formatNumber(longSentences.length) }));
  if (repeatedWords.length) tips.push(tr('repeated', { words: repeatedWords.slice(0, 3).map((r) => r.word).join(', ') }));
  if (words > 60 && adverbCount / words > 0.04) tips.push(tr('adverbs', { count: formatNumber(adverbCount) }));
  if (words > 60 && weakVerbPct > 12) tips.push(tr('weakVerbs'));
  if (startRepeats.length) tips.push(tr('startRepeats', { word: startRepeats[0].word }));
  if (words > 120 && richnessPct < 40) tips.push(tr('richness', { pct: formatNumber(richnessPct / 100, { style: 'percent', maximumFractionDigits: 0 }) }));
  if (!tips.length) tips.push(tr('balanced'));

  return { words, sentences: sentCount, paragraphs: paragraphs.length, readingMin, avgSentenceLen, longSentences, repeatedWords, adverbCount, weakVerbPct, dialoguePct, startRepeats, richnessPct, tips };
}

// Resume EXTRACTIF (local) : on garde les phrases les plus representatives
// (score = somme des frequences des mots de contenu, normalisee par longueur).
function extractiveSummary(input: string, maxSentences = 3): string {
  const text = input.replace(/\s+/g, ' ').trim();
  const sentences = splitSentences(text);
  if (sentences.length <= maxSentences) return sentences.join(' ');
  const freq = new Map<string, number>();
  for (const w of wordTokens(text)) {
    const k = deAccentKey(w);
    if (k.length < 4 || FR_STOPWORDS.has(stripDiacritics(w)) || FR_STOPWORDS.has(w)) continue;
    freq.set(k, (freq.get(k) || 0) + 1);
  }
  const scored = sentences.map((s, i) => {
    const toks = wordTokens(s);
    let score = 0;
    for (const w of toks) score += freq.get(deAccentKey(w)) || 0;
    return { i, s, score: score / Math.sqrt(Math.max(4, toks.length)) };
  });
  const top = [...scored].sort((a, b) => b.score - a.score).slice(0, maxSentences).sort((a, b) => a.i - b.i);
  return top.map((t) => t.s).join(' ');
}

function useKeyboardHeight() {
  const [h, setH] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setH(kb > 80 ? kb : 0);
    };
    vv.addEventListener('resize', onResize);
    vv.addEventListener('scroll', onResize);
    onResize();
    return () => { vv.removeEventListener('resize', onResize); vv.removeEventListener('scroll', onResize); };
  }, []);
  return h;
}

export default function ImmersiveEditor({
  story, chapter, fontFamily, fontSize, onPersistNew, onPersistUpdate, onDelete, onClose, onSwitchChapter,
}: ImmersiveEditorProps) {
  const { t, i18n: i18nInstance } = useTranslation('editor');
  // Suggestions de titre générées en français uniquement : masquées sinon.
  const titleSuggestionsAvailable = (i18nInstance.resolvedLanguage || i18nInstance.language || 'fr').startsWith('fr');
  const { aiAssist } = useFeatures();
  const isNew = !chapter;
  const [title, setTitle] = useState(chapter ? chapter.title : t('chapterTemplate', { n: story.chapters.length + 1 }));
  // Statut de publication PAR CHAPITRE. Un nouveau chapitre d'un récit DÉJÀ publié
  // démarre en BROUILLON (pour ne pas exposer un chapitre à moitié écrit) ; sinon
  // publié par défaut (le récit lui-même est encore masqué).
  const [isPublished, setIsPublished] = useState<boolean>(
    chapter ? chapter.isPublished : story.status !== 'Publié'
  );
  const isPublishedRef = useRef(isPublished);
  isPublishedRef.current = isPublished;
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [chromeVisible, setChromeVisible] = useState(true);
  const [showSommaire, setShowSommaire] = useState(false);
  const [wordCount, setWordCount] = useState(() => countWords(plainTextOf(chapter?.content || '')));

  // Assistant d'ecriture. Titres, resume, reecriture et suite passent par la
  // vraie IA (DeepSeek via le serveur) quand une cle est configuree ; sinon repli
  // automatique sur le moteur LOCAL hors-ligne (decoupage, typographie, titres,
  // analyse, resume). Reecriture et « continuer » necessitent l'IA.
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMode, setAiMode] = useState<'menu' | 'paragraphs' | 'typo' | 'title' | 'analyze' | 'summary' | 'rewrite'>('menu');
  const [aiParas, setAiParas] = useState<string[]>([]);
  const [aiNote, setAiNote] = useState<string>('');
  const [aiTypo, setAiTypo] = useState<string>('');
  const [aiTitles, setAiTitles] = useState<string[]>([]);
  const [aiResult, setAiResult] = useState<string>('');
  const [aiAnalysis, setAiAnalysis] = useState<TextAnalysis | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  const editorRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<any>(null);
  const idleRef = useRef<any>(null);
  const createdIdRef = useRef<string | null>(chapter?.id || null);
  // Chapitre supprimé depuis l'éditeur : plus aucune sauvegarde (ni au démontage).
  const deletedRef = useRef(false);
  const lastSavedRef = useRef<string>(`${chapter?.title || ''} ${chapter?.content || ''}`);

  const keyboardH = useKeyboardHeight();

  // Source de verite du contenu : le HTML de la zone editable (non controlee
  // par React pour eviter les sauts de curseur). Title controle en state.
  const titleRef = useRef(title);
  titleRef.current = title;
  const contentRef = useRef<string>(chapter?.content || '');

  // Initialise la zone editable une seule fois (au montage / changement chapitre).
  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = sanitizeStoredHtml(chapter?.content || '');
    contentRef.current = chapter?.content || '';
    // FILET ANTI-PERTE : un brouillon local (ecrit a chaque frappe) qui differe
    // du contenu enregistre signifie qu'une fermeture/crash a eu lieu pendant la
    // fenetre de debounce. On propose de le restaurer — avant, ce brouillon
    // etait ecrit mais JAMAIS relu (filet mort).
    try {
      const draftKey = DRAFT_KEY(story.id, chapter?.id || 'new');
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw);
        const draftText = plainTextOf(draft?.content || '');
        const savedText = plainTextOf(chapter?.content || '');
        const differs = draftText !== savedText || (typeof draft?.title === 'string' && draft.title.trim() && draft.title !== (chapter?.title || ''));
        if (differs && (draftText || (draft?.title || '').trim())) {
          if (window.confirm(t('draftRestoreConfirm'))) {
            if (typeof draft.title === 'string' && draft.title.trim()) { setTitle(draft.title); titleRef.current = draft.title; }
            if (typeof draft.content === 'string') {
              const safeDraft = sanitizeStoredHtml(draft.content);
              contentRef.current = safeDraft;
              if (editorRef.current) editorRef.current.innerHTML = safeDraft;
              setWordCount(countWords(plainTextOf(draft.content)));
            }
            setSaveState('dirty');
            window.setTimeout(() => persistRef.current({ force: true }), 300);
          } else {
            localStorage.removeItem(draftKey);
          }
        }
      }
    } catch { /* brouillon illisible : ignoré */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persist = useCallback((opts?: { force?: boolean }) => {
    if (deletedRef.current) return;
    const nextTitle = titleRef.current;
    const nextContent = contentRef.current;
    const sig = `${nextTitle} ${nextContent}`;
    if (!(opts && opts.force) && sig === lastSavedRef.current) return;

    // Titre nettoyé : on retire un éventuel deux-points/espace orphelin en fin
    // (le gabarit « Chapitre N : » laissé tel quel ne doit pas être enregistré).
    const cleanTitle = nextTitle.replace(/[\s:]+$/, '').trim();
    // Pas de chapitre FANTOME (corps vide + titre resté au gabarit)… mais un
    // titre réellement saisi SUFFIT à persister : avant, taper un titre puis
    // fermer sans corps le perdait silencieusement.
    const defaultTitle = i18n.t('editor:chapterN', { n: story.chapters.length + 1 });
    // Gabarit « Chapitre N » reconnu dans la langue courante (et en français,
    // format historique), quel que soit N.
    const escapeRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const localizedTemplate = new RegExp(`^${escapeRe(i18n.t('editor:chapterN', { n: '__N__' })).replace('__N__', '\\d+')}$`, 'i');
    const titleIsMeaningful = !!cleanTitle && !/^Chapitre\s+\d+$/i.test(cleanTitle) && !localizedTemplate.test(cleanTitle) && cleanTitle !== defaultTitle;
    if (!createdIdRef.current && !plainTextOf(nextContent) && !titleIsMeaningful) return;

    setSaveState('saving');
    try {
      if (createdIdRef.current) {
        onPersistUpdate(createdIdRef.current, { title: cleanTitle || i18n.t('editor:chapterFallback'), content: nextContent, isPublished: isPublishedRef.current });
      } else {
        const created = onPersistNew({
          title: cleanTitle || defaultTitle,
          content: nextContent,
          isPublished: isPublishedRef.current,
          publishDate: new Date().toISOString(),
          views: 0, reads: 0,
        });
        if (created && (created as Chapter).id) createdIdRef.current = (created as Chapter).id;
      }
      lastSavedRef.current = sig;
      try {
        localStorage.removeItem(DRAFT_KEY(story.id, createdIdRef.current || 'new'));
        // Purge aussi le brouillon pré-création (clé 'new') : après la première
        // sauvegarde, createdIdRef change et cette clé devenait orpheline.
        localStorage.removeItem(DRAFT_KEY(story.id, 'new'));
      } catch { /* ignore */ }
      setSaveState('saved');
      window.setTimeout(() => setSaveState((st) => (st === 'saved' ? 'idle' : st)), 1400);
    } catch {
      setSaveState('dirty');
    }
  }, [onPersistNew, onPersistUpdate, story.id, story.chapters.length]);

  const persistRef = useRef(persist);
  persistRef.current = persist;

  const persistNow = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    persistRef.current();
  }, []);

  const saveManually = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    persistRef.current({ force: true });
  };

  // Bascule brouillon <-> publié, persistée immédiatement.
  const togglePublish = () => {
    const next = !isPublishedRef.current;
    isPublishedRef.current = next;
    setIsPublished(next);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    window.setTimeout(() => persistRef.current({ force: true }), 0);
    wakeChrome();
  };

  // Planifie une sauvegarde + brouillon local (appele a chaque frappe/edition).
  const scheduleSave = useCallback(() => {
    setSaveState((st) => (st === 'saved' ? st : 'dirty'));
    try { localStorage.setItem(DRAFT_KEY(story.id, createdIdRef.current || 'new'), JSON.stringify({ title: titleRef.current, content: contentRef.current, at: Date.now() })); } catch { /* ignore */ }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => persistRef.current(), 800);
  }, [story.id]);

  // Sauvegarde forcee a l'arriere-plan + FLUSH au demontage (valeurs courantes).
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') persistRef.current(); };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      persistRef.current();
    };
  }, []);

  // Les boutons restent visibles tant que l'auteur n'a pas commence a ecrire
  // dans cette session (ou que le chapitre est vide) : sinon page blanche sans repere.
  const startedWritingRef = useRef(false);
  const wakeChrome = useCallback(() => {
    setChromeVisible(true);
    if (idleRef.current) clearTimeout(idleRef.current);
    if (!startedWritingRef.current) return;
    idleRef.current = setTimeout(() => setChromeVisible(false), 2600);
  }, []);
  useEffect(() => { wakeChrome(); return () => { if (idleRef.current) clearTimeout(idleRef.current); }; }, [wakeChrome]);

  // Bouton retour Android : ferme d'abord le panneau ouvert (assistant,
  // sommaire), sinon SAUVEGARDE puis ferme l'éditeur — au lieu de renvoyer
  // à l'accueil en perdant le contexte d'écriture.
  useAndroidBack(() => {
    if (aiOpen) { setAiOpen(false); return true; }
    if (showSommaire) { setShowSommaire(false); return true; }
    persistNow();
    onClose();
    return true;
  });

  // Edition : on lit le HTML courant, met a jour refs + compteur, planifie save.
  const onEditorInput = () => {
    const html = editorRef.current?.innerHTML || '';
    contentRef.current = html;
    const words = countWords(plainTextOf(html));
    setWordCount(words);
    startedWritingRef.current = words > 0;
    scheduleSave();
    wakeChrome();
  };

  // Mise en forme WYSIWYG (gras/italique/souligne) via execCommand.
  const applyFormat = (cmd: 'bold' | 'italic' | 'underline') => {
    editorRef.current?.focus();
    try { document.execCommand('styleWithCSS', false, 'false'); } catch { /* ignore */ }
    document.execCommand(cmd, false);
    onEditorInput();
  };
  const insertSeparator = () => {
    editorRef.current?.focus();
    document.execCommand('insertHTML', false, '<div>* * *</div><div><br></div>');
    onEditorInput();
  };
  // Illustration : on retient la position du curseur, on envoie l'image puis
  // on l'insere a cet endroit (sa propre ligne).
  const imageInputRef = useRef<HTMLInputElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const pickImage = () => {
    const sel = window.getSelection();
    savedRangeRef.current = sel && sel.rangeCount && editorRef.current?.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
    imageInputRef.current?.click();
  };
  const onImagePicked = async (file: File | undefined) => {
    if (!file) return;
    setImageUploading(true);
    try {
      const url = await uploadImageToCloudinary(file);
      if (!CHAPTER_IMAGE_URL.test(url)) throw new Error(t('toolbar.imageError'));
      const ed = editorRef.current;
      if (!ed) return;
      ed.focus();
      const sel = window.getSelection();
      if (sel && savedRangeRef.current) { sel.removeAllRanges(); sel.addRange(savedRangeRef.current); }
      else if (sel) { const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); }
      document.execCommand('insertHTML', false, `<div><img src="${url}"></div><div><br></div>`);
      onEditorInput();
    } catch (err) {
      showToast(err instanceof Error && err.message ? err.message : t('toolbar.imageError'));
    } finally {
      setImageUploading(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };
  const doUndo = () => { editorRef.current?.focus(); document.execCommand('undo'); onEditorInput(); };
  const doRedo = () => { editorRef.current?.focus(); document.execCommand('redo'); onEditorInput(); };

  // Mini-IA : ouvre le menu de l'assistant d'ecriture.
  const openAIAssistant = () => { setAiMode('menu'); setAiOpen(true); };

  const currentEditorText = () => htmlToTextWithBreaks(editorRef.current?.innerHTML || '').trim();

  // Decoupage en paragraphes : IA (DeepSeek) si disponible, sinon moteur local.
  const runAIParagraphs = async () => {
    const text = currentEditorText();
    const words = countWords(text);
    setAiMode('paragraphs');
    if (words < 25) {
      setAiParas([]);
      setAiNote(t('notes.paragraphs.tooShort'));
      return;
    }
    setAiBusy(true);
    setAiParas([]);
    setAiNote(t('notes.paragraphs.busy'));
    try {
      const ai = await requestAI('paragraphs', text);
      const paras = ai
        ? ai.split(/\n\s*\n+/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean)
        : segmentIntoParagraphs(text);
      setAiParas(paras);
      setAiNote(paras.length <= 1
        ? t('notes.paragraphs.single')
        : t(ai ? 'notes.paragraphs.proposedAi' : 'notes.paragraphs.proposedLocal', { count: formatNumber(paras.length), words: formatNumber(words) }));
    } catch (e: any) {
      const paras = segmentIntoParagraphs(text);
      setAiParas(paras);
      setAiNote(e?.message || t('notes.paragraphs.proposed', { count: formatNumber(paras.length) }));
    } finally {
      setAiBusy(false);
    }
  };

  // Avertit si du texte mis en forme va etre reecrit en texte simple (les outils
  // qui restructurent le texte ne peuvent pas conserver les <b>/<i>/<u>).
  const confirmFormattingLoss = (): boolean => {
    const html = editorRef.current?.innerHTML || '';
    if (!/<(b|strong|i|em|u)\b/i.test(html)) return true;
    return window.confirm(t('formattingLossConfirm'));
  };

  const applyAIParagraphs = () => {
    if (!aiParas.length || !editorRef.current) { setAiOpen(false); return; }
    // Le decoupage ne fait que deplacer les retours a la ligne : on reprend la
    // mise en forme d'origine (gras, italique, souligne, barre) mot pour mot.
    const kept = rebuildFormattedParagraphs(editorRef.current, aiParas);
    if (!kept && !confirmFormattingLoss()) return;
    const html = kept ? kept.map((p) => `<div>${p}</div>`).join('<div><br></div>') : paragraphsToEditorHtml(aiParas);
    editorRef.current.innerHTML = html;
    contentRef.current = html;
    setWordCount(countWords(plainTextOf(html)));
    setAiOpen(false);
    scheduleSave();
    wakeChrome();
  };

  // Nettoyage typographique : IA (DeepSeek) si disponible, sinon moteur local.
  const runAITypo = async () => {
    const text = currentEditorText();
    setAiMode('typo');
    if (!text) {
      setAiTypo('');
      setAiNote(t('notes.typo.empty'));
      return;
    }
    setAiBusy(true);
    setAiTypo('');
    setAiNote(t('notes.typo.busy'));
    try {
      const ai = await requestAI('typo', text);
      if (ai) {
        setAiTypo(ai);
        setAiNote(t('notes.typo.ai'));
      } else {
        const { text: cleaned, changes } = cleanFrenchTypography(text);
        setAiTypo(cleaned);
        setAiNote(changes === 0 ? t('notes.typo.none') : t('notes.typo.changes', { count: formatNumber(changes) }));
      }
    } catch (e: any) {
      const { text: cleaned } = cleanFrenchTypography(text);
      setAiTypo(cleaned);
      setAiNote(e?.message || t('notes.typo.local'));
    } finally {
      setAiBusy(false);
    }
  };

  const applyAITypo = () => {
    if (!aiTypo || !editorRef.current) { setAiOpen(false); return; }
    if (!confirmFormattingLoss()) return;
    const html = paragraphsToEditorHtml(aiTypo.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean));
    editorRef.current.innerHTML = html;
    contentRef.current = html;
    setWordCount(countWords(plainTextOf(html)));
    setAiOpen(false);
    scheduleSave();
    wakeChrome();
  };

  // Suggestions de titre : vraie IA (DeepSeek) si disponible, sinon moteur local.
  const runAITitle = async () => {
    const text = currentEditorText();
    setAiMode('title');
    const fallbackTitle = t('chapterN', { n: story.chapters.length + (isNew ? 1 : 0) || 1 });
    if (text.trim().length < 20) {
      setAiTitles(suggestChapterTitles(text, fallbackTitle));
      setAiNote(t('notes.title.tooShort'));
      return;
    }
    setAiBusy(true);
    setAiNote(t('notes.title.busy'));
    try {
      const ai = await requestAI('title', text);
      if (ai) {
        const titles = ai.split(/\n+/).map((l) => l.replace(/^[\d.\-•*"'\s]+/, '').replace(/["']$/, '').trim()).filter(Boolean).slice(0, 5);
        setAiTitles(titles.length ? titles : suggestChapterTitles(text, fallbackTitle));
        setAiNote(t('notes.title.ai'));
      } else {
        setAiTitles(suggestChapterTitles(text, fallbackTitle));
        setAiNote(t('notes.title.local'));
      }
    } catch (e: any) {
      setAiTitles(suggestChapterTitles(text, fallbackTitle));
      setAiNote(e?.message || t('notes.title.fallback'));
    } finally {
      setAiBusy(false);
    }
  };

  const applyAITitle = (t: string) => {
    setTitle(t);
    setAiOpen(false);
    scheduleSave();
    wakeChrome();
  };

  // Analyse du texte : statistiques locales (instantanees) + conseils qualitatifs
  // rediges par l'IA quand elle est disponible (sinon conseils heuristiques locaux).
  const runAnalyze = async () => {
    const text = currentEditorText();
    setAiMode('analyze');
    if (countWords(text) < 30) {
      setAiAnalysis(null);
      setAiNote(t('notes.analyze.tooShort'));
      return;
    }
    // Stats locales affichees tout de suite.
    const local = analyzeText(text);
    setAiAnalysis(local);
    setAiBusy(true);
    setAiNote(t('notes.analyze.busy'));
    try {
      const ai = await requestAI('analyze', text);
      if (ai) {
        const tips = ai.split(/\n+/).map((l) => l.replace(/^[\s\-•*]+/, '').trim()).filter(Boolean);
        if (tips.length) setAiAnalysis({ ...local, tips });
        setAiNote(t('notes.analyze.ai'));
      } else {
        setAiNote('');
      }
    } catch {
      setAiNote('');
    } finally {
      setAiBusy(false);
    }
  };

  // Resume : vraie IA (DeepSeek, resume redige) si disponible, sinon extractif local.
  const runSummary = async () => {
    const text = currentEditorText();
    setAiMode('summary');
    if (countWords(text) < 40) {
      setAiResult('');
      setAiNote(t('notes.summary.tooShort'));
      return;
    }
    setAiBusy(true);
    setAiResult('');
    setAiNote(t('notes.summary.busy'));
    try {
      const ai = await requestAI('summary', text);
      setAiResult(ai || extractiveSummary(text, 3));
      setAiNote(ai ? t('notes.summary.ai') : t('notes.summary.local'));
    } catch (e: any) {
      setAiResult(extractiveSummary(text, 3));
      setAiNote(e?.message || t('notes.summary.fallback'));
    } finally {
      setAiBusy(false);
    }
  };

  // Reecriture / amelioration du style (IA uniquement — pas d'equivalent local).
  const runRewrite = async () => {
    const text = currentEditorText();
    setAiMode('rewrite');
    if (countWords(text) < 20) {
      setAiResult('');
      setAiNote(t('notes.rewrite.tooShort'));
      return;
    }
    setAiBusy(true);
    setAiResult('');
    setAiNote(t('notes.rewrite.busy'));
    try {
      const ai = await requestAI('rewrite', text);
      if (ai) {
        setAiResult(ai);
        setAiNote(t('notes.rewrite.ai'));
      } else {
        // Pas d'IA distante : AMÉLIORATION LOCALE — nettoyage typographique
        // (ponctuation, espaces, majuscules) + redécoupage soigné en paragraphes.
        const { text: cleaned } = cleanFrenchTypography(text);
        const polished = segmentIntoParagraphs(cleaned).join('\n\n');
        setAiResult(polished || cleaned);
        setAiNote(t('notes.rewrite.local'));
      }
    } catch {
      const { text: cleaned } = cleanFrenchTypography(text);
      setAiResult(cleaned);
      setAiNote(t('notes.rewrite.localFallback'));
    } finally {
      setAiBusy(false);
    }
  };

  // Applique la reecriture : remplace tout le contenu de l'editeur.
  const applyRewrite = () => {
    if (!aiResult || !editorRef.current) { setAiOpen(false); return; }
    if (!window.confirm(t('rewriteConfirm'))) return;
    const html = paragraphsToEditorHtml(aiResult.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean));
    editorRef.current.innerHTML = html;
    contentRef.current = html;
    setWordCount(countWords(plainTextOf(html)));
    setAiOpen(false);
    scheduleSave();
    wakeChrome();
  };

  const applySummaryAtTop = () => {
    if (!aiResult || !editorRef.current) { setAiOpen(false); return; }
    const intro = `<div><i>${escapeHtml(aiResult)}</i></div><div><br></div>`;
    editorRef.current.innerHTML = intro + editorRef.current.innerHTML;
    contentRef.current = editorRef.current.innerHTML;
    setWordCount(countWords(plainTextOf(contentRef.current)));
    setAiOpen(false);
    scheduleSave();
    wakeChrome();
  };

  // Navigation entre chapitres (swipe horizontal). L'index se base sur l'id
  // RÉEL du chapitre (createdIdRef) : un « nouveau » chapitre déjà auto-créé
  // n'est plus traité comme inexistant (le swipe rouvrait le chapitre courant
  // ou en créait un de trop).
  const idx = createdIdRef.current
    ? story.chapters.findIndex((c) => c.id === createdIdRef.current)
    : story.chapters.length;
  const goRelative = (dir: -1 | 1) => {
    persistNow();
    const target = story.chapters[idx + dir];
    if (target) onSwitchChapter(target);
    else if (dir === 1) onSwitchChapter('new');
  };
  const touchX = useRef<number | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { touchX.current = e.touches[0].clientX; };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return; // ne pas naviguer pendant une selection
    if (Math.abs(dx) > window.innerWidth * 0.32) goRelative(dx < 0 ? 1 : -1);
  };

  // Mapping ROBUSTE des préférences de police : accepte les valeurs du profil
  // ('Sans-Serif'/'Serif'/'Monospace', 'Petit'/'Standard'/'Grand'/'Tres Grand')
  // ET les anciennes valeurs courtes ('sans'/'mono'/'small'/'large').
  const pct = (value: number): string => formatNumber(value / 100, { style: 'percent', maximumFractionDigits: 0 });

  const familyClass =
    fontFamily === 'sans' || fontFamily === 'Sans-Serif' ? 'font-sans'
    : fontFamily === 'mono' || fontFamily === 'Monospace' ? 'font-mono'
    : 'font-serif';
  const sizeStyle =
    fontSize === 'small' || fontSize === 'Petit' ? '16px'
    : fontSize === 'Grand' ? '24px'
    : fontSize === 'Tres Grand' ? '30px'
    : fontSize === 'large' ? '21px'
    : '18px';

  return (
    <div className="fixed inset-0 z-[100] bg-[#FAF8FD] dark:bg-[#14100D] flex flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className={`shrink-0 px-3 h-14 flex items-center gap-1.5 border-b border-[#ECE7F3] dark:border-[#3A2F27] transition-all duration-200 ${chromeVisible ? 'opacity-100' : 'opacity-0 -translate-y-2 pointer-events-none'}`}>
        <button onClick={() => { persistNow(); onClose(); }} className="min-h-[44px] min-w-[44px] -ms-2 flex items-center justify-center text-[#241A14] dark:text-[#F1E8DA] shrink-0" aria-label={t('header.backAria')} title={t('header.backTitle')}>
          <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
        </button>
        <div className="flex-1 min-w-0 flex flex-col">
          <input
            value={title}
            onChange={(e) => { setTitle(e.target.value); scheduleSave(); wakeChrome(); }}
            placeholder={t('header.titlePlaceholder')}
            className="w-full min-w-0 bg-transparent text-[17px] leading-tight font-serif font-bold tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1] placeholder:text-[#8A7A68] focus:outline-none truncate"
          />
          <span className="text-[10.5px] leading-tight text-[#6B5A48] dark:text-[#B8A992] truncate">
            {saveState === 'saving' ? t('header.saving') : t('header.autoSaved')}
          </span>
        </div>
        <span className="text-[#6B5A48] dark:text-[#B8A992] w-5 flex justify-center shrink-0" title={saveState === 'saving' ? t('header.savingShort') : t('header.upToDate')}>
          {saveState === 'saving' ? <Loader2 className="w-4 h-4 animate-spin" />
            : saveState === 'saved' ? <Check className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />
            : saveState === 'dirty' ? <span className="w-1.5 h-1.5 rounded-full bg-[#9B78EA] block" /> : null}
        </span>
        <button
          onClick={togglePublish}
          className={`flex items-center gap-1 text-[11px] font-extrabold min-h-[36px] px-2.5 rounded-[5px] border-[1.5px] border-[#ECE7F3] shrink-0 transition rotate-[-4deg] shadow-[0_2px_12px_rgba(124,58,237,0.08)] ${
            isPublished
              ? 'bg-[#EBE4FB] text-[#241A14]'
              : 'bg-[#9B78EA] text-white'
          }`}
          title={isPublished ? t('header.publishedTitle') : t('header.draftTitle')}
          aria-label={isPublished ? t('header.toDraft') : t('header.publish')}
        >
          {isPublished ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isPublished ? t('status.published') : t('status.draft')}</span>
        </button>
        <button onClick={saveManually} className="flex items-center gap-1 text-[12px] font-extrabold bg-[#9B78EA] hover:brightness-105 text-white border-[1.5px] border-[#ECE7F3] dark:border-[#F1E8DA] shadow-[0_2px_12px_rgba(124,58,237,0.08)] min-h-[36px] px-3 rounded-full shrink-0" aria-label={t('common:save')}>
          <Save className="w-3.5 h-3.5" />
        </button>
        <button onClick={() => setShowSommaire(true)} className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#241A14] dark:text-[#F1E8DA] shrink-0" aria-label={t('header.summary')}><List className="w-5 h-5" /></button>
      </div>

      <div
        className="flex-1 overflow-y-auto"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onClick={() => { if (!chromeVisible) wakeChrome(); }}
      >
        <div
          ref={editorRef}
          contentEditable
          onPaste={(e) => {
            // Collage en TEXTE BRUT : le HTML de Word/Docs (styles inline,
            // spans, classes) salissait le contenu stocke. Pour importer un
            // document entier avec sa mise en forme, passer par « Importer ».
            e.preventDefault();
            const text = e.clipboardData.getData('text/plain');
            if (!text) return;
            // Repli Selection/Range si execCommand échoue (sinon le texte
            // collé était silencieusement perdu).
            if (!document.execCommand('insertText', false, text)) {
              const sel = window.getSelection();
              if (sel && sel.rangeCount > 0) {
                const range = sel.getRangeAt(0);
                range.deleteContents();
                range.insertNode(document.createTextNode(text));
                range.collapse(false);
                sel.removeAllRanges();
                sel.addRange(range);
              }
              onEditorInput();
            }
          }}
          suppressContentEditableWarning
          onInput={onEditorInput}
          onFocus={wakeChrome}
          data-placeholder={t('placeholder')}
          className={`plume-editor w-full min-h-full bg-transparent focus:outline-none break-words ${familyClass} text-[#241A14] dark:text-[#F1E8DA]`}
          style={{
            fontSize: sizeStyle,
            lineHeight: 1.7,
            padding: `10px 14px ${Math.max(120, keyboardH + 80)}px 14px`,
            caretColor: '#7C3AED',
            whiteSpace: 'pre-wrap',
            overflowWrap: 'anywhere',
            width: '100%',
            boxSizing: 'border-box',
          }}
        />
      </div>

      <div
        className={`shrink-0 bg-white dark:bg-[#1E1814] border-t-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-around px-2 transition-opacity ${chromeVisible || keyboardH > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        style={{ height: 48, marginBottom: keyboardH, paddingBottom: keyboardH ? 0 : 'env(safe-area-inset-bottom)' }}
      >
        <button onMouseDown={(e) => e.preventDefault()} onClick={() => applyFormat('bold')} className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F3EFF9] dark:hover:bg-[#2A221C]" aria-label={t('toolbar.bold')}><Bold className="w-4 h-4" /></button>
        <button onMouseDown={(e) => e.preventDefault()} onClick={() => applyFormat('italic')} className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F3EFF9] dark:hover:bg-[#2A221C]" aria-label={t('toolbar.italic')}><Italic className="w-4 h-4" /></button>
        <button onMouseDown={(e) => e.preventDefault()} onClick={() => applyFormat('underline')} className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F3EFF9] dark:hover:bg-[#2A221C]" aria-label={t('toolbar.underline')}><Underline className="w-4 h-4" /></button>
        <button onMouseDown={(e) => e.preventDefault()} onClick={insertSeparator} className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F3EFF9] dark:hover:bg-[#2A221C]" aria-label={t('toolbar.separator')}><Minus className="w-4 h-4" /></button>
        <button onMouseDown={(e) => e.preventDefault()} onClick={pickImage} disabled={imageUploading} className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F3EFF9] dark:hover:bg-[#2A221C] disabled:opacity-50" aria-label={t('toolbar.image')} title={t('toolbar.image')}>{imageUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}</button>
        <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => onImagePicked(e.target.files?.[0])} />
        <button onMouseDown={(e) => e.preventDefault()} onClick={doUndo} className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F3EFF9] dark:hover:bg-[#2A221C]" aria-label={t('toolbar.undo')}><Undo2 className="w-4 h-4" /></button>
        <button onMouseDown={(e) => e.preventDefault()} onClick={doRedo} className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F3EFF9] dark:hover:bg-[#2A221C]" aria-label={t('toolbar.redo')}><Redo2 className="w-4 h-4" /></button>
        <button onMouseDown={(e) => e.preventDefault()} onClick={openAIAssistant} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#EBE4FB] text-[#241A14] border-[1.5px] border-[#ECE7F3] -rotate-6" aria-label={t('toolbar.assistant')} title={t('toolbar.assistant')}><Sparkles className="w-4 h-4" /></button>
        <button onMouseDown={(e) => e.preventDefault()} onClick={() => { editorRef.current?.blur(); setChromeVisible(false); }} className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#7C3AED] dark:text-[#B9A2F1]" aria-label={t('toolbar.immersion')}><Maximize2 className="w-4 h-4" /></button>
      </div>

      {aiOpen && (
        <div className="fixed inset-0 z-[112] bg-[#241A14]/50 flex items-end sm:items-center justify-center p-3" onClick={() => setAiOpen(false)}>
          <div
            className="w-full max-w-xl mx-auto bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[22px] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] overflow-hidden flex flex-col max-h-[82vh] shadow-[0_2px_12px_rgba(124,58,237,0.08)] rotate-[-0.4deg] bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_27px,rgba(28,47,168,0.07)_27px,rgba(28,47,168,0.07)_28px)] dark:bg-none"
            onClick={(e) => e.stopPropagation()}
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className="shrink-0 px-4 py-3 flex items-center gap-2 border-b border-[#ECE7F3] dark:border-[#3A2F27]">
              {aiMode !== 'menu' && (
                <button onClick={() => setAiMode('menu')} className="min-h-[44px] min-w-[44px] -ms-2 flex items-center justify-center text-[#241A14] dark:text-[#F1E8DA] shrink-0" aria-label={t('common:back')}><ChevronLeft className="w-5 h-5 rtl:rotate-180" /></button>
              )}
              <span className="w-9 h-9 rounded-full bg-[#EBE4FB] text-[#241A14] border-[1.5px] border-[#ECE7F3] flex items-center justify-center shrink-0 -rotate-6">
                <Sparkles className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-serif text-xl font-bold tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1] leading-none">
                  {t(`ai.titles.${aiMode}`)}
                </h3>
                {aiMode !== 'menu' && !(aiMode === 'summary' && !aiResult && !aiBusy) && <p className="plume-hand text-[17px] leading-none text-[#9B78EA] mt-1 truncate">{aiNote}</p>}
              </div>
              <button onClick={() => setAiOpen(false)} className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#241A14] dark:text-[#F1E8DA] shrink-0" aria-label={t('common:close')}><X className="w-4 h-4" /></button>
            </div>

            {/* MENU */}
            {aiMode === 'menu' && (
              <div className="p-3 space-y-2">
                <button onClick={runAIParagraphs} className="w-full flex items-center gap-3 p-3 rounded-[16px] bg-white dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] hover:border-[#ECE7F3] dark:hover:border-[#F1E8DA]  text-start transition">
                  <span className="w-10 h-10 rounded-full bg-[#EBE4FB] dark:bg-[#7C3AED]/30 text-[#7C3AED] dark:text-[#B9A2F1] flex items-center justify-center shrink-0"><AlignLeft className="w-4.5 h-4.5" /></span>
                  <span className="min-w-0">
                    <span className="block font-serif text-[15px] font-bold tracking-[-0.01em] text-[#7C3AED] dark:text-[#B9A2F1]">{t('ai.menu.paragraphs')}</span>
                    <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{t('ai.menu.paragraphsDesc')}</span>
                  </span>
                </button>
                <button onClick={aiAssist ? runAITypo : undefined} disabled={!aiAssist} aria-disabled={!aiAssist || undefined} className={`w-full flex items-center gap-3 p-3 rounded-[16px] bg-white dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] text-start transition ${aiAssist ? 'hover:border-[#ECE7F3] dark:hover:border-[#F1E8DA]' : 'opacity-50 cursor-not-allowed'}`}>
                  <span className="w-10 h-10 rounded-full bg-[#EBE4FB] dark:bg-[#7C3AED]/30 text-[#7C3AED] dark:text-[#B9A2F1] flex items-center justify-center shrink-0">{aiAssist ? <Type className="w-4.5 h-4.5" /> : <Lock className="w-4.5 h-4.5" aria-hidden="true" />}</span>
                  <span className="min-w-0">
                    <span className="block font-serif text-[15px] font-bold tracking-[-0.01em] text-[#7C3AED] dark:text-[#B9A2F1]">{t('ai.menu.typo')}</span>
                    <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{aiAssist ? t('ai.menu.typoDesc') : t('ai.comingSoon')}</span>
                  </span>
                </button>
                {titleSuggestionsAvailable && <button onClick={aiAssist ? runAITitle : undefined} disabled={!aiAssist} aria-disabled={!aiAssist || undefined} className={`w-full flex items-center gap-3 p-3 rounded-[16px] bg-white dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] text-start transition ${aiAssist ? 'hover:border-[#ECE7F3] dark:hover:border-[#F1E8DA]' : 'opacity-50 cursor-not-allowed'}`}>
                  <span className="w-10 h-10 rounded-full bg-[#EBE4FB] dark:bg-[#7C3AED]/30 text-[#7C3AED] dark:text-[#B9A2F1] flex items-center justify-center shrink-0">{aiAssist ? <Tag className="w-4.5 h-4.5" /> : <Lock className="w-4.5 h-4.5" aria-hidden="true" />}</span>
                  <span className="min-w-0">
                    <span className="block font-serif text-[15px] font-bold tracking-[-0.01em] text-[#7C3AED] dark:text-[#B9A2F1]">{t('ai.menu.title')}</span>
                    <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{aiAssist ? t('ai.menu.titleDesc') : t('ai.comingSoon')}</span>
                  </span>
                </button>}
                <button onClick={aiAssist ? runAnalyze : undefined} disabled={!aiAssist} aria-disabled={!aiAssist || undefined} className={`w-full flex items-center gap-3 p-3 rounded-[16px] bg-white dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] text-start transition ${aiAssist ? 'hover:border-[#ECE7F3] dark:hover:border-[#F1E8DA]' : 'opacity-50 cursor-not-allowed'}`}>
                  <span className="w-10 h-10 rounded-full bg-[#EBE4FB] dark:bg-[#7C3AED]/30 text-[#7C3AED] dark:text-[#B9A2F1] flex items-center justify-center shrink-0">{aiAssist ? <Wand2 className="w-4.5 h-4.5" /> : <Lock className="w-4.5 h-4.5" aria-hidden="true" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-serif text-[15px] font-bold tracking-[-0.01em] text-[#7C3AED] dark:text-[#B9A2F1]">{t('ai.menu.analyze')}</span>
                    <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{aiAssist ? t('ai.menu.analyzeDesc') : t('ai.comingSoon')}</span>
                  </span>
                </button>
                {/* Reecriture = action IA : CADENAS tant que AI_ASSIST_ENABLED est coupe. */}
                <button
                  onClick={aiAssist ? runRewrite : undefined}
                  disabled={!aiAssist}
                  aria-disabled={!aiAssist || undefined}
                  data-testid="ai-rewrite"
                  className={`w-full flex items-center gap-3 p-3 rounded-[16px] bg-white dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] text-start transition ${aiAssist ? 'hover:border-[#ECE7F3] dark:hover:border-[#F1E8DA]' : 'opacity-50 cursor-not-allowed'}`}
                >
                  <span className="w-10 h-10 rounded-full bg-[#9B78EA] text-white border-[1.5px] border-[#ECE7F3] flex items-center justify-center shrink-0">{aiAssist ? <Wand2 className="w-4.5 h-4.5" /> : <Lock className="w-4.5 h-4.5" aria-hidden="true" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 font-serif text-[15px] font-bold tracking-[-0.01em] text-[#7C3AED] dark:text-[#B9A2F1]">{t('ai.menu.rewrite')} <span className="font-sans text-[11px] font-extrabold bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3] px-1.5 py-0.5 rounded-[4px] rotate-[-6deg]">{t('ai.badge')}</span></span>
                    <span className="block text-[12px] text-[#6B5A48] dark:text-[#B8A992]">{aiAssist ? t('ai.menu.rewriteDesc') : t('ai.comingSoon')}</span>
                  </span>
                </button>
              </div>
            )}

            {/* DECOUPAGE EN PARAGRAPHES */}
            {aiMode === 'paragraphs' && (
              <>
                <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
                  {aiBusy ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-2 text-[#7C3AED] dark:text-[#B9A2F1]">
                      <Loader2 className="w-6 h-6 animate-spin" />
                      <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{aiNote}</p>
                    </div>
                  ) : aiParas.length === 0 ? (
                    <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] leading-relaxed py-6 text-center">{aiNote}</p>
                  ) : (
                    aiParas.map((p, i) => (
                      <div key={i} className="flex gap-2.5">
                        <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3] text-[11px] font-extrabold flex items-center justify-center">{i + 1}</span>
                        <p className="flex-1 min-w-0 text-[12.5px] leading-relaxed text-[#241A14] dark:text-[#F1E8DA] break-words">{p}</p>
                      </div>
                    ))
                  )}
                </div>
                {!aiBusy && aiParas.length > 0 && (
                  <div className="shrink-0 px-4 py-3 border-t-[1.5px] border-dashed border-[#ECE7F3] dark:border-[#3A2F27] flex items-center gap-2" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
                    <button onClick={() => setAiMode('menu')} className="flex-1 min-h-[44px] rounded-full bg-white dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border-[1.5px] border-[#ECE7F3] dark:border-[#F1E8DA] text-[13px] font-bold">{t('common:back')}</button>
                    <button onClick={applyAIParagraphs} className="flex-1 min-h-[44px] rounded-full bg-[#9B78EA] hover:brightness-105 text-white border-[1.5px] border-[#ECE7F3] dark:border-[#F1E8DA] shadow-[0_2px_12px_rgba(124,58,237,0.08)] text-[13px] font-extrabold flex items-center justify-center gap-1.5"><Check className="w-3.5 h-3.5" /> {t('ai.apply')}</button>
                  </div>
                )}
              </>
            )}

            {/* TYPOGRAPHIE */}
            {aiMode === 'typo' && (
              <>
                <div className="flex-1 overflow-y-auto px-4 py-3">
                  {aiBusy ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-2 text-[#7C3AED] dark:text-[#B9A2F1]">
                      <Loader2 className="w-6 h-6 animate-spin" />
                      <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{aiNote}</p>
                    </div>
                  ) : aiTypo ? (
                    <p className="text-[12.5px] leading-relaxed text-[#241A14] dark:text-[#F1E8DA] whitespace-pre-wrap break-words">{aiTypo}</p>
                  ) : (
                    <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] leading-relaxed py-6 text-center">{aiNote}</p>
                  )}
                </div>
                {!aiBusy && aiTypo && (
                  <div className="shrink-0 px-4 py-3 border-t-[1.5px] border-dashed border-[#ECE7F3] dark:border-[#3A2F27] flex items-center gap-2" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
                    <button onClick={() => setAiMode('menu')} className="flex-1 min-h-[44px] rounded-full bg-white dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border-[1.5px] border-[#ECE7F3] dark:border-[#F1E8DA] text-[13px] font-bold">{t('common:back')}</button>
                    <button onClick={applyAITypo} className="flex-1 min-h-[44px] rounded-full bg-[#9B78EA] hover:brightness-105 text-white border-[1.5px] border-[#ECE7F3] dark:border-[#F1E8DA] shadow-[0_2px_12px_rgba(124,58,237,0.08)] text-[13px] font-extrabold flex items-center justify-center gap-1.5"><Check className="w-3.5 h-3.5" /> {t('ai.apply')}</button>
                  </div>
                )}
              </>
            )}

            {/* TITRE */}
            {aiMode === 'title' && titleSuggestionsAvailable && (
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
                {aiBusy && (
                  <div className="flex flex-col items-center justify-center py-8 gap-2 text-[#7C3AED] dark:text-[#B9A2F1]">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{aiNote}</p>
                  </div>
                )}
                {!aiBusy && aiTitles.map((t, i) => (
                  <button key={i} onClick={() => applyAITitle(t)} className="w-full flex items-center justify-between gap-3 p-3 rounded-[16px] bg-white dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] hover:border-[#ECE7F3] dark:hover:border-[#F1E8DA]  text-start transition">
                    <span className="text-[13px] font-bold text-[#241A14] dark:text-[#F1E8DA] break-words min-w-0">{t}</span>
                    <Check className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1] shrink-0" />
                  </button>
                ))}
              </div>
            )}

            {/* ANALYSE DU TEXTE */}
            {aiMode === 'analyze' && (
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
                {!aiAnalysis ? (
                  <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] leading-relaxed py-6 text-center">{aiNote}</p>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { k: t('stats.words'), v: formatNumber(aiAnalysis.words) },
                        { k: t('stats.sentences'), v: formatNumber(aiAnalysis.sentences) },
                        { k: t('stats.reading'), v: t('stats.minutes', { count: formatNumber(aiAnalysis.readingMin) }) },
                        { k: t('stats.paragraphs'), v: formatNumber(aiAnalysis.paragraphs) },
                        { k: t('stats.avgSentence'), v: t('stats.wordsValue', { count: formatNumber(Math.round(aiAnalysis.avgSentenceLen)) }) },
                        { k: t('stats.richness'), v: pct(aiAnalysis.richnessPct) },
                        { k: t('stats.dialogue'), v: pct(aiAnalysis.dialoguePct) },
                        { k: t('stats.adverbs'), v: formatNumber(aiAnalysis.adverbCount) },
                        { k: t('stats.weakVerbs'), v: pct(aiAnalysis.weakVerbPct) },
                      ].map((s) => (
                        <div key={s.k} className="rounded-[14px] bg-white dark:bg-[#14100D] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] p-2 text-center odd:-rotate-1 even:rotate-1">
                          <div className="font-serif text-xl font-bold text-[#7C3AED] dark:text-[#B9A2F1] leading-none">{s.v}</div>
                          <div className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] mt-1">{s.k}</div>
                        </div>
                      ))}
                    </div>

                    <div>
                      <h4 className="font-serif text-base font-bold tracking-[-0.01em] text-[#7C3AED] dark:text-[#B9A2F1] mb-1.5 flex items-center gap-1.5">
                        {t('stats.tips')} {aiBusy && <Loader2 className="w-3 h-3 animate-spin text-[#7C3AED]" />}
                      </h4>
                      <ul className="space-y-1.5">
                        {aiAnalysis.tips.map((t, i) => (
                          <li key={i} className="flex gap-2 text-[12px] leading-snug text-[#241A14] dark:text-[#F1E8DA]">
                            <span className="text-[#9B78EA] font-bold shrink-0">›</span><span className="min-w-0">{t}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {aiAnalysis.repeatedWords.length > 0 && (
                      <div>
                        <h4 className="font-serif text-base font-bold tracking-[-0.01em] text-[#7C3AED] dark:text-[#B9A2F1] mb-1.5">{t('stats.repeatedWords')}</h4>
                        <div className="flex flex-wrap gap-1.5">
                          {aiAnalysis.repeatedWords.map((r) => (
                            <span key={r.word} className="text-[11px] px-2 py-0.5 rounded-full bg-[#EAE0CE] dark:bg-[#2A221C] text-[#241A14] dark:text-[#F1E8DA] font-bold">{r.word} · {formatNumber(r.count)}</span>
                          ))}
                        </div>
                      </div>
                    )}

                    {aiAnalysis.longSentences.length > 0 && (
                      <div>
                        <h4 className="font-serif text-base font-bold tracking-[-0.01em] text-[#7C3AED] dark:text-[#B9A2F1] mb-1.5">{t('stats.longestSentences')}</h4>
                        <ul className="space-y-1.5">
                          {aiAnalysis.longSentences.map((s, i) => (
                            <li key={i} className="text-[11.5px] leading-snug text-[#241A14] dark:text-[#F1E8DA] bg-white dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-[12px] p-2">
                              <span className="text-[11px] font-extrabold text-[#241A14] bg-[#EBE4FB] rounded px-1 me-1">{t('stats.wordsValue', { count: formatNumber(s.len) })}</span>
                              {s.text.length > 160 ? s.text.slice(0, 157) + '…' : s.text}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <button onClick={() => setAiMode('menu')} className="w-full min-h-[44px] rounded-full bg-white dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border-[1.5px] border-[#ECE7F3] dark:border-[#F1E8DA] text-[13px] font-bold mt-1">{t('ai.backToMenu')}</button>
                  </>
                )}
              </div>
            )}

            {/* RÉSUMÉ EXPRESS (extractif local) */}
            {aiMode === 'summary' && (
              <>
                <div className="flex-1 overflow-y-auto px-4 py-3">
                  {aiBusy ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-2 text-[#7C3AED] dark:text-[#B9A2F1]">
                      <Loader2 className="w-6 h-6 animate-spin" />
                      <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{aiNote}</p>
                    </div>
                  ) : aiResult ? (
                    <p className="text-[13px] leading-relaxed text-[#241A14] dark:text-[#F1E8DA] italic break-words">« {aiResult} »</p>
                  ) : (
                    <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] leading-relaxed py-6 text-center">{aiNote}</p>
                  )}
                </div>
                {!aiBusy && aiResult && (
                  <div className="shrink-0 px-4 py-3 border-t-[1.5px] border-dashed border-[#ECE7F3] dark:border-[#3A2F27] flex items-center gap-2" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
                    <button onClick={() => setAiMode('menu')} className="flex-1 min-h-[44px] rounded-full bg-white dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border-[1.5px] border-[#ECE7F3] dark:border-[#F1E8DA] text-[13px] font-bold">{t('common:back')}</button>
                    <button onClick={applySummaryAtTop} className="flex-1 min-h-[44px] rounded-full bg-[#9B78EA] hover:brightness-105 text-white border-[1.5px] border-[#ECE7F3] dark:border-[#F1E8DA] shadow-[0_2px_12px_rgba(124,58,237,0.08)] text-[13px] font-extrabold flex items-center justify-center gap-1.5"><Check className="w-3.5 h-3.5" /> {t('ai.insertTop')}</button>
                  </div>
                )}
              </>
            )}

            {/* RÉÉCRITURE (IA) */}
            {aiMode === 'rewrite' && (
              <>
                <div className="flex-1 overflow-y-auto px-4 py-3">
                  {aiBusy ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-2 text-[#7C3AED] dark:text-[#B9A2F1]">
                      <Loader2 className="w-6 h-6 animate-spin" />
                      <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992]">{aiNote}</p>
                    </div>
                  ) : aiResult ? (
                    <p className="text-[12.5px] leading-relaxed text-[#241A14] dark:text-[#F1E8DA] whitespace-pre-wrap break-words">{aiResult}</p>
                  ) : (
                    <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] leading-relaxed py-6 text-center">{aiNote}</p>
                  )}
                </div>
                {!aiBusy && aiResult && (
                  <div className="shrink-0 px-4 py-3 border-t-[1.5px] border-dashed border-[#ECE7F3] dark:border-[#3A2F27] flex items-center gap-2" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
                    <button onClick={() => setAiMode('menu')} className="flex-1 min-h-[44px] rounded-full bg-white dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border-[1.5px] border-[#ECE7F3] dark:border-[#F1E8DA] text-[13px] font-bold">{t('common:back')}</button>
                    <button onClick={applyRewrite} className="flex-1 min-h-[44px] rounded-full bg-[#9B78EA] hover:brightness-105 text-white border-[1.5px] border-[#ECE7F3] dark:border-[#F1E8DA] shadow-[0_2px_12px_rgba(124,58,237,0.08)] text-[13px] font-extrabold flex items-center justify-center gap-1.5"><Check className="w-3.5 h-3.5" /> {t('ai.replace')}</button>
                  </div>
                )}
              </>
            )}

          </div>
        </div>
      )}

      {showSommaire && (
        <div className="fixed inset-0 z-[110] bg-[#241A14]/50 flex items-end" onClick={() => setShowSommaire(false)}>
          <div className="w-full max-w-xl mx-auto bg-[#FAF8FD] dark:bg-[#1E1814] rounded-t-[22px] border-[1.5px] border-b-0 border-[#ECE7F3] dark:border-[#3A2F27] p-4 max-h-[70vh] overflow-y-auto" onClick={(e) => e.stopPropagation()} style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-serif font-bold text-xl tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1]">{t('toc.title', { count: formatNumber(wordCount) })}</h3>
              {onDelete && createdIdRef.current && (
                <button onClick={async () => {
                  if (!(await confirmDelete(t('deleteConfirm')))) return;
                  const id = createdIdRef.current!;
                  deletedRef.current = true;
                  if (debounceRef.current) clearTimeout(debounceRef.current);
                  try {
                    localStorage.removeItem(DRAFT_KEY(story.id, id));
                    localStorage.removeItem(DRAFT_KEY(story.id, 'new'));
                  } catch { /* ignore */ }
                  onDelete(id);
                  onClose();
                }} className="min-h-[44px] text-[#C2412A] dark:text-[#FF8A6E] text-[13px] font-bold underline underline-offset-4 flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" />{t('common:delete')}</button>
              )}
            </div>
            {story.chapters.map((c, i) => (
              <button key={c.id} onClick={() => { setShowSommaire(false); persistNow(); onSwitchChapter(c); }}
                className={`w-full text-start px-3 min-h-[44px] rounded-full mb-1 flex items-center justify-between ${c.id === createdIdRef.current ? 'bg-[#7C3AED] text-[#FAF8FD] dark:bg-[#B9A2F1] dark:text-[#14100D]' : 'text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F3EFF9] dark:hover:bg-[#2A221C]'}`}>
                <span className="text-[14px] font-bold truncate">{formatNumber(i + 1)}. {c.title || t('toc.untitled')}</span>
                <span className="text-[11px] font-bold opacity-80 shrink-0 ms-2">{c.isPublished ? t('status.published') : t('status.draft')}</span>
              </button>
            ))}
            <button onClick={() => { setShowSommaire(false); persistNow(); onSwitchChapter('new'); }} className="w-full mt-2 min-h-[44px] rounded-full bg-[#9B78EA] hover:brightness-105 text-white border-[1.5px] border-[#ECE7F3] dark:border-[#F1E8DA] shadow-[0_2px_12px_rgba(124,58,237,0.08)] text-sm font-extrabold">{t('toc.newChapter')}</button>
          </div>
        </div>
      )}
    </div>
  );
}
