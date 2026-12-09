import { describe, it, expect } from 'vitest';
import { sanitizeStoredHtml } from './htmlSanitize';
import { contentToParagraphs } from './chapterParagraphs';

const OK = 'https://res.cloudinary.com/demo/image/upload/v1/plume/abc.jpg';

describe('illustrations de chapitre', () => {
  it('garde une image PLUME et retire tous ses autres attributs', () => {
    expect(sanitizeStoredHtml(`<div><img class="x" src="${OK}" onerror="alert(1)"></div>`)).toBe(`<div><img src="${OK}"></div>`);
  });

  it('retire une image hors Cloudinary ou une URL piegee', () => {
    expect(sanitizeStoredHtml('<img src="https://evil.com/a.jpg">')).toBe('');
    expect(sanitizeStoredHtml('<img src="javascript:alert(1)">')).toBe('');
    expect(sanitizeStoredHtml(`<img src="${OK}&quot;onerror=x">`)).toBe('');
  });

  it("ignore un marqueur interne glisse dans le texte", () => {
    expect(sanitizeStoredHtml(`a\u0000PLUMEIMG:https://evil.com/x\u0000b`)).toBe('aPLUMEIMG:https://evil.com/xb');
  });

  it("fait de l'illustration son propre paragraphe de lecture", () => {
    const paras = contentToParagraphs(`<div>Avant</div><div><img src="${OK}"></div><div>Après</div>`);
    expect(paras).toEqual([
      { html: 'Avant', text: 'Avant' },
      { html: '', text: '', image: OK },
      { html: 'Après', text: 'Après' },
    ]);
  });
});
