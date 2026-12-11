import { describe, it, expect } from 'vitest';
import { sanitizeStoredHtml } from './htmlSanitize';
import { contentToParagraphs } from './chapterParagraphs';

describe('fidelite de l import Word', () => {
  const html = '<p>Normal <strong>gras</strong> <em>italique</em> <u>souligné</u> <s>barré</s></p><p><br></p><p><br></p><p class="plume-center">* * *</p><p><strong><em>gras italique</em></strong></p>';

  it('garde gras, italique, souligne, barre et l alignement, sans autre attribut', () => {
    const clean = sanitizeStoredHtml(html.replace('<p class="plume-center">', '<p class="plume-center" onclick="x()">'));
    expect(clean).toContain('<u>souligné</u>');
    expect(clean).toContain('<s>barré</s>');
    expect(clean).toContain('<p class="plume-center">* * *</p>');
    expect(clean).not.toContain('onclick');
  });

  it('les lignes vides deviennent un espacement, sans decaler la numerotation des paragraphes', () => {
    const paras = contentToParagraphs(sanitizeStoredHtml(html));
    expect(paras).toHaveLength(3);
    expect(paras[0].gapAfter).toBe(2);
    expect(paras[1]).toMatchObject({ text: '* * *', align: 'center' });
    expect(paras[2].html).toBe('<strong><em>gras italique</em></strong>');
  });

  it('refuse une classe inconnue', () => {
    expect(sanitizeStoredHtml('<p class="evil">a</p>')).toBe('<p>a</p>');
  });
});
