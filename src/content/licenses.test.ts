import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { SOFTWARE_CREDITS, VOICE_CREDITS } from './licenses';
import { PIPER_VOICES } from '../utils/piper/voices';

describe('licenses and credits', () => {
  const html = readFileSync('public/licenses.html', 'utf8');

  it('credits every Piper voice of the catalog with the same license', () => {
    for (const v of PIPER_VOICES) {
      const credit = VOICE_CREDITS.find((c) => c.id === v.key);
      expect(credit, v.key).toBeDefined();
      expect(credit?.license.replace('Domaine public', 'Public domain')).toBe(v.license.replace('Domaine public', 'Public domain'));
    }
  });

  it('keeps public/licenses.html in sync (license and source links)', () => {
    for (const c of [...SOFTWARE_CREDITS, ...VOICE_CREDITS]) {
      expect(html).toContain(`id="${c.id}"`);
      expect(html).toContain(c.licenseUrl);
      expect(html).toContain(c.sourceUrl);
    }
  });

  it('links espeak-ng source and the piper-wasm package', () => {
    expect(html).toContain('https://github.com/espeak-ng/espeak-ng');
    expect(html).toContain('@diffusionstudio/piper-wasm');
  });
});
