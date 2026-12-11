import { sanitizeStoredHtml, CHAPTER_IMAGE_URL } from './htmlSanitize';

/** Paragraphe de lecture ; `image` est present pour une illustration. */
export interface ChapterParagraph {
  html: string;
  text: string;
  image?: string;
  /** Alignement d'origine (import Word). */
  align?: 'center' | 'right';
  /** Lignes vides qui suivent ce paragraphe (espacement, sans changer la numerotation). */
  gapAfter?: number;
}
const ALIGN_MARK = '\u0005';
const EMPTY_MARK = '\u0006';
const IMG_LINE = '\u0001';

export function escapeText(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
export function sanitizeInlineHtml(html: string): string {
  return html.replace(/<(\/?)([a-zA-Z0-9]+)[^>]*>/g, (_m, slash, tag) => {
    const t = String(tag).toLowerCase();
    return ['b', 'strong', 'i', 'em', 'u', 's', 'strike', 'br'].includes(t) ? `<${slash}${t}>` : '';
  });
}
export function plainFromHtml(html: string): string {
  // SECURITE : on n'affecte JAMAIS innerHTML d'un element du document vivant
  // (meme detache, <img onerror> s'y execute). DOMParser produit un document
  // INERTE : aucun script ni gestionnaire d'evenement n'y est execute.
  if (typeof DOMParser === 'undefined') return html.replace(/<[^>]+>/g, '');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.body.textContent || '';
}
export function contentToParagraphs(rawContent: string): ChapterParagraph[] {
  if (!rawContent) return [];
  // Defense en profondeur : contenu de chapitre ou de traduction assaini avant
  // tout traitement (blocs dangereux supprimes, attributs retires).
  const content = /[<>]/.test(rawContent) ? sanitizeStoredHtml(rawContent) : rawContent;
  const hasHtml = /<\/?(b|strong|i|em|u|div|p|br|span|hr|img|h[1-6]|li|ul|ol|blockquote|table)\b/i.test(content);
  if (!hasHtml) {
    return content.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean)
      .map((t) => ({ html: escapeText(t).replace(/\n/g, '<br>'), text: t }));
  }
  const s = content
    // Illustrations : chacune devient son propre paragraphe.
    .replace(/<img src="([^"]+)">/gi, `\n${IMG_LINE}$1\n`)
    // Structures riches (import Word) rendues avec des équivalents SÛRS :
    // titres → paragraphes en gras, éléments de liste → puces, tableaux →
    // cellules espacées. Avant, ces balises étaient simplement supprimées et
    // leur texte se collait au paragraphe suivant.
    .replace(/<h[1-6][^>]*>/gi, '\n<strong>')
    .replace(/<\/h[1-6]>/gi, '</strong>\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<\/?(ul|ol|blockquote|table|thead|tbody|tr)[^>]*>/gi, '\n')
    .replace(/<\/?t[dh][^>]*>/gi, ' ')
    // Paragraphe vide (saut de ligne du document) : marque d'espacement.
    .replace(/<(div|p)(?:\s+class="[^"]*")?>\s*(?:<br\s*\/?>)?\s*<\/(div|p)>/gi, `\n${EMPTY_MARK}\n`)
    .replace(/<\/(div|p)>/gi, '\n')
    .replace(/<(div|p)\s+class="plume-(center|right)">/gi, (_m, _t, al) => `\n${ALIGN_MARK}${al[0]}`)
    .replace(/<(div|p)[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<hr\s*\/?>/gi, '\n* * *\n');
  const out: ChapterParagraph[] = [];
  let pendingGap = 0;
  for (const raw of s.split(/\n+/).map((l) => l.trim()).filter(Boolean)) {
    if (raw === EMPTY_MARK) {
      // Pas de paragraphe en plus : l'espace s'ajoute au precedent.
      if (out.length) out[out.length - 1].gapAfter = Math.min(3, (out[out.length - 1].gapAfter || 0) + 1);
      else pendingGap += 1;
      continue;
    }
    let l = raw;
    let align: ChapterParagraph['align'];
    if (l.startsWith(ALIGN_MARK)) { align = l[1] === 'c' ? 'center' : 'right'; l = l.slice(2).trim(); }
    const para = toParagraph(l);
    if (!(para.image || para.text || para.html)) continue;
    if (align) para.align = align;
    out.push(para);
  }
  void pendingGap;
  return out;
}

function toParagraph(l: string): ChapterParagraph {
  return [l].map((l): ChapterParagraph => {
      if (l.startsWith(IMG_LINE)) {
        const url = l.slice(1);
        return CHAPTER_IMAGE_URL.test(url) ? { html: '', text: '', image: url } : { html: '', text: '' };
      }
      return { html: sanitizeInlineHtml(l), text: plainFromHtml(l).trim() };
    })[0];
}

