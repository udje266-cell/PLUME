import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { GuideBody } from './UserGuide';
import { GUIDE_FAQ, GUIDE_HELP_TEXT, GUIDE_INTRO, GUIDE_SECTIONS, splitBold } from '../../content/userGuide';

const render = (openId: string | null, loggedIn: boolean) => renderToStaticMarkup(
  <GuideBody openId={openId} onToggle={vi.fn()} loggedIn={loggedIn} onAction={vi.fn()} />,
);

describe('contenu du guide', () => {
  it('a des parties completes aux identifiants uniques', () => {
    const ids = GUIDE_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of GUIDE_SECTIONS) {
      expect(s.title.trim()).not.toBe('');
      expect(s.summary.trim()).not.toBe('');
      expect(s.blocks.length).toBeGreaterThan(0);
    }
    expect(GUIDE_FAQ.length).toBeGreaterThan(5);
  });

  it('ne revele jamais la boutique secrete', () => {
    const all = JSON.stringify([GUIDE_INTRO, GUIDE_SECTIONS, GUIDE_FAQ, GUIDE_HELP_TEXT]).toLowerCase();
    expect(all).not.toContain('boutique');
  });

  it('ferme toujours ses balises de gras', () => {
    const all = JSON.stringify([GUIDE_SECTIONS, GUIDE_FAQ, GUIDE_HELP_TEXT]);
    expect((all.match(/\*\*/g) ?? []).length % 2).toBe(0);
  });
});

describe('splitBold', () => {
  it('separe le texte normal et le gras', () => {
    expect(splitBold('Touche **Lire** puis lis.')).toEqual([
      { text: 'Touche ', bold: false }, { text: 'Lire', bold: true }, { text: ' puis lis.', bold: false },
    ]);
  });
});

describe('GuideBody', () => {
  it('montre les titres, parties repliees', () => {
    const html = render(null, true);
    for (const s of GUIDE_SECTIONS) expect(html).toContain(`data-guide-section="${s.id}"`);
    expect(html).not.toContain('<ol');
    expect((html.match(/aria-expanded="true"/g) ?? []).length).toBe(0);
  });

  it('deplie la partie demandee', () => {
    const html = render('listen', false);
    expect((html.match(/aria-expanded="true"/g) ?? []).length).toBe(1);
    expect(html).toContain('<strong class="font-bold">Écouter ce chapitre</strong>');
  });

  it('montre les raccourcis seulement aux membres connectes', () => {
    expect(render('notifications', true)).toContain('Ouvrir Paramètres › Notifications');
    expect(render('notifications', false)).not.toContain('Ouvrir Paramètres › Notifications');
  });
});
