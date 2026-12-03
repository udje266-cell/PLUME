import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { NarratorList } from './NarratorPicker';
import type { ReaderTheme } from '../../utils/readerPrefs';

const T = { bg: '#fff', fg: '#000', surface: '#eee', line: '#ccc', muted: '#666', accent: '#7C3AED', dark: false } as unknown as ReaderTheme;
const render = (locked: boolean) => renderToStaticMarkup(
  <NarratorList T={T} value="standard" onChange={vi.fn()} sampleLang="fr" locked={locked} />,
);
const count = (html: string, needle: string) => html.split(needle).length - 1;

describe('NarratorList (cadenas)', () => {
  it('shows the four premium narrators locked, disabled and without sample', () => {
    const html = render(true);
    for (const id of ['ryan', 'aiden', 'serena', 'chatterbox_f']) expect(html).toContain(`data-testid="narrator-lock-${id}"`);
    for (const name of ['Ryan', 'Aiden', 'Serena', 'Clara']) expect(html).toContain(name);
    expect(count(html, 'data-locked="true"')).toBe(4);
    expect(count(html, 'disabled=""')).toBe(4);
    expect(html).toContain('narrator.comingSoon');
    expect(html).not.toContain('narrator.listen');
  });

  it('removes the automatic choice and keeps the standard voice selected', () => {
    const html = render(true);
    expect(html).not.toContain('narrator.autoName');
    expect(html).toContain('narrator.standardName');
    expect(count(html, 'aria-checked="true"')).toBe(1);
  });

  it('is fully usable when server voices are enabled', () => {
    const html = render(false);
    expect(html).not.toContain('data-locked');
    expect(html).toContain('narrator.autoName');
    expect(count(html, 'title="narrator.listen"')).toBe(4);
  });
});
