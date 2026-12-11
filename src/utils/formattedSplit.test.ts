import { describe, it, expect } from 'vitest';
import { rebuildFormattedParagraphs } from './formattedSplit';

// Mini-arbre DOM (pas de navigateur dans les tests).
type N = { nodeType: number; tagName?: string; textContent?: string; childNodes: N[] };
const t = (s: string): N => ({ nodeType: 3, textContent: s, childNodes: [] });
const e = (tag: string, ...kids: Array<N | string>): N => ({ nodeType: 1, tagName: tag.toUpperCase(), childNodes: kids.map((k) => (typeof k === 'string' ? t(k) : k)) });
const run = (root: N, paras: string[]) => rebuildFormattedParagraphs(root as unknown as Node, paras);

describe('decoupage en paragraphes avec mise en forme', () => {
  it('garde gras, italique, souligne et barre a la bonne place', () => {
    const root = e('div', e('div', 'Il ', e('b', 'courut'), ' vers la ', e('i', 'mer grise'), '. Puis il ', e('u', 'attendit'), ' ', e('s', 'longtemps'), '.'));
    expect(run(root, ['Il courut vers la mer grise.', 'Puis il attendit longtemps.'])).toEqual([
      'Il <b>courut</b> vers la <i>mer grise</i>.', 'Puis il <u>attendit</u> <s>longtemps</s>.',
    ]);
  });

  it('gere une marque qui chevauche deux paragraphes', () => {
    const root = e('div', e('i', 'Fin du premier. Debut du second'), ' suite.');
    expect(run(root, ['Fin du premier.', 'Debut du second suite.'])).toEqual(['<i>Fin du premier.</i>', '<i>Debut du second</i> suite.']);
  });

  it('refuse si le texte propose a ete reecrit', () => {
    expect(run(e('div', 'Le chat dort.'), ['Le chien dort.'])).toBeNull();
  });
});
