/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Assainissement du contenu HTML STOCKE (corps des chapitres), applique cote
 * SERVEUR a l'ecriture (source de verite) — defense en profondeur, pour ne pas
 * dependre uniquement de l'assainissement au rendu cote client.
 *
 * Strategie (pure regex, donc utilisable en Node ET dans le navigateur) :
 *   1. Suppression COMPLETE des blocs dangereux et de leur contenu
 *      (script, style, iframe, object, embed, svg, math, template, noscript).
 *   2. Suppression des commentaires HTML (peuvent cacher des charges utiles).
 *   3. On ne conserve qu'une liste blanche de balises STRUCTURELLES/inline, en
 *      SUPPRIMANT TOUS LEURS ATTRIBUTS — ce qui neutralise d'un coup les
 *      gestionnaires d'evenements (onerror/onclick…), les URL `javascript:` et
 *      les `style=` inline. Toute balise hors liste (img, a, script…) est retiree
 *      (son texte eventuel reste, inoffensif).
 *
 * Le rendu client (ReadingView) transforme ensuite ces balises structurelles en
 * equivalents surs ; conserver leur NOM (sans attribut) suffit a la mise en page.
 */

// Balises conservees (sans aucun attribut). Couvre l'inline sur + les structures
// gerees par le rendu (titres, listes, tableaux, blocs).
const ALLOWED_TAGS = new Set([
  'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'br',
  'p', 'div', 'span', 'hr', 'blockquote',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li',
  'table', 'thead', 'tbody', 'tr', 'td', 'th',
]);

/**
 * Seules les illustrations envoyees par PLUME (Cloudinary, en https) sont
 * gardees dans un chapitre ; l'URL est limitee a des caracteres surs (pas de
 * guillemet, d'espace ni de chevron) et TOUT autre attribut est retire.
 */
export const CHAPTER_IMAGE_URL = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/[A-Za-z0-9_.,\/-]+$/;
const IMG_TAG = /<img\b[^>]*?\bsrc\s*=\s*["']?([^"'\s>]+)["']?[^>]*>/gi;
const IMG_MARK = '\u0000PLUMEIMG:';

export function sanitizeStoredHtml(input: unknown): string {
  if (typeof input !== 'string' || input.length === 0) return '';
  let s = input;

  // 1. Elements dangereux + contenu (y compris balise de fermeture facultative).
  s = s.replace(
    /<(script|style|iframe|object|embed|svg|math|template|noscript)\b[\s\S]*?(?:<\/\1\s*>|$)/gi,
    '',
  );

  // 2. Commentaires HTML.
  s = s.replace(/<!--[\s\S]*?-->/g, '');

  // 2 bis. Illustrations autorisees mises de cote (le reste des <img> disparait).
  s = s.replace(/\u0000/g, '');
  s = s.replace(IMG_TAG, (_m, url: string) => (CHAPTER_IMAGE_URL.test(url) ? `${IMG_MARK}${url}\u0000` : ''));

  // 3. Liste blanche de balises, TOUS attributs supprimes. Toute balise inconnue
  //    (img, a, input, form, ...) est retiree entierement.
  s = s.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (_m, slash: string, tag: string, attrs: string) => {
    const t = tag.toLowerCase();
    if (!ALLOWED_TAGS.has(t)) return '';
    // Seule exception aux attributs : l'alignement d'un paragraphe (import
    // Word), sous forme d'une classe connue et fixe.
    const align = !slash && (t === 'p' || t === 'div') ? /class="plume-(center|right)"/.exec(attrs || '') : null;
    return align ? `<${t} class="plume-${align[1]}">` : `<${slash}${t}>`;
  });

  // 4. Retire une balise TRONQUEE en toute fin de chaine (sans `>`), ex.
  //    « <img src=x onerror=… » : les navigateurs l'ignorent deja (eof-in-tag),
  //    mais on la supprime pour ne rien stocker de suspect.
  s = s.replace(/<\/?[a-zA-Z][^>]*$/g, '');

  // 5. Illustrations restaurees sous une forme unique et sans attribut libre.
  s = s.replace(/\u0000PLUMEIMG:([^\u0000]*)\u0000/g, (_m, url: string) => (CHAPTER_IMAGE_URL.test(url) ? `<img src="${url}">` : ''));
  s = s.replace(/\u0000/g, '');

  return s;
}
