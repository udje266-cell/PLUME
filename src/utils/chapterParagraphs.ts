import { sanitizeStoredHtml, CHAPTER_IMAGE_URL } from './htmlSanitize';

/** Paragraphe de lecture ; `image` est present pour une illustration. */
export interface ChapterParagraph { html: string; text: string; image?: string }
const IMG_LINE = '\u0001';

export function escapeText(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
export function sanitizeInlineHtml(html: string): string {
  return html.replace(/<(\/?)([a-zA-Z0-9]+)[^>]*>/g, (_m, slash, tag) => {
    const t = String(tag).toLowerCase();
    return ['b', 'strong', 'i', 'em', 'u', 'br'].includes(t) ? `<${slash}${t}>` : '';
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
    .replace(/<\/(div|p)>/gi, '\n')
    .replace(/<(div|p)[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<hr\s*\/?>/gi, '\n* * *\n');
  return s.split(/\n+/).map((l) => l.trim()).filter(Boolean)
    .map((l): ChapterParagraph => {
      if (l.startsWith(IMG_LINE)) {
        const url = l.slice(1);
        return CHAPTER_IMAGE_URL.test(url) ? { html: '', text: '', image: url } : { html: '', text: '' };
      }
      return { html: sanitizeInlineHtml(l), text: plainFromHtml(l).trim() };
    })
    .filter((p) => p.image || p.text || p.html);
}

