/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Re-decoupe un texte MIS EN FORME en paragraphes, sans perdre le gras,
 * l'italique, le souligne ni le barre : on suit le texte d'origine caractere
 * par caractere en notant la mise en forme de chacun, puis on rebatit chaque
 * paragraphe propose avec ces memes marques.
 */

type Mark = 'b' | 'i' | 'u' | 's';
interface Ch { c: string; marks: Mark[] }

const TAG_MARK: Record<string, Mark> = { b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u', s: 's', strike: 's' };
const ORDER: Mark[] = ['b', 'i', 'u', 's'];

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Flux de caracteres (espaces compactes) avec leur mise en forme. */
export function formattedStream(root: Node): Ch[] {
  const out: Ch[] = [];
  const push = (c: string, marks: Mark[]) => {
    if (/\s/.test(c)) {
      if (!out.length || out[out.length - 1].c === ' ') return;
      out.push({ c: ' ', marks: [] });
    } else out.push({ c, marks });
  };
  const walk = (node: Node, marks: Mark[]) => {
    if (node.nodeType === 3) { for (const c of node.textContent || '') push(c, marks); return; }
    if (node.nodeType !== 1) return;
    const tag = (node as Element).tagName.toLowerCase();
    if (tag === 'br') { push(' ', marks); return; }
    const m = TAG_MARK[tag];
    const next = m && !marks.includes(m) ? [...marks, m] : marks;
    const block = /^(div|p|h[1-6]|li|blockquote)$/.test(tag);
    if (block) push(' ', marks);
    node.childNodes.forEach((n) => walk(n, next));
    if (block) push(' ', marks);
  };
  walk(root, []);
  while (out.length && out[out.length - 1].c === ' ') out.pop();
  while (out.length && out[0].c === ' ') out.shift();
  return out;
}

/** Une suite de caracteres -> HTML en ouvrant/fermant les marques au bon endroit. */
function charsToHtml(chars: Ch[]): string {
  let html = '';
  let open: Mark[] = [];
  const close = (from: number) => { for (let k = open.length - 1; k >= from; k--) html += `</${open[k]}>`; open = open.slice(0, from); };
  chars.forEach((ch, idx) => {
    // Une espace garde seulement les marques que le caractere suivant partage
    // (sinon « <b>mot </b>suite » au lieu de « <b>mot</b> suite »).
    const nextMarks = chars.slice(idx + 1).find((x) => x.c !== ' ')?.marks || [];
    const want = ch.c === ' ' ? open.filter((m) => nextMarks.includes(m)) : ORDER.filter((m) => ch.marks.includes(m));
    let keep = 0;
    while (keep < open.length && keep < want.length && open[keep] === want[keep]) keep++;
    if (keep < open.length) close(keep);
    for (const m of want.slice(keep)) { html += `<${m}>`; open.push(m); }
    html += escapeHtml(ch.c);
  });
  close(0);
  return html;
}

/**
 * Rebatit les paragraphes proposes avec la mise en forme d'origine.
 * Renvoie null si le texte propose ne correspond pas au texte d'origine
 * (l'outil a reecrit des mots) : on ne devine jamais.
 */
export function rebuildFormattedParagraphs(root: Node, paras: string[]): string[] | null {
  const stream = formattedStream(root);
  let i = 0;
  const result: string[] = [];
  for (const p of paras) {
    const target = p.replace(/\s+/g, ' ').trim();
    while (i < stream.length && stream[i].c === ' ') i++;
    const chars: Ch[] = [];
    for (const c of target) {
      if (c === ' ') {
        if (stream[i]?.c === ' ') { chars.push(stream[i]); i++; }
        else chars.push({ c: ' ', marks: [] });
        continue;
      }
      while (i < stream.length && stream[i].c === ' ') i++;
      if (stream[i]?.c !== c) return null;
      chars.push(stream[i]); i++;
    }
    result.push(charsToHtml(chars));
  }
  // Tout le texte d'origine doit avoir ete repris.
  while (i < stream.length && stream[i].c === ' ') i++;
  return i >= stream.length ? result : null;
}
