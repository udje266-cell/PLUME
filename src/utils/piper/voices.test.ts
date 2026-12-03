import { describe, it, expect } from 'vitest';
import {
  PIPER_VOICES, chooseEngine, downloadAllowed, hasGenderChoice, hasRoomFor, pickPiperVoice, rateToLengthScale,
  toConnectionKind, modelUrl, PIPER_VOICES_REVISION,
} from './voices';
import { decompose, mergeVowelClusters, phonemesToIds, splitSentences } from './phonemes';

describe('chooseEngine', () => {
  const base = { serverVoice: false, piperSupported: true, piperVoiceExists: true, piperCached: true };

  it('prefers the server voice when available', () => {
    expect(chooseEngine({ ...base, serverVoice: true })).toBe('server');
  });
  it('uses Piper when the voice is cached', () => {
    expect(chooseEngine(base)).toBe('piper');
  });
  it('falls back to the phone voice when Piper is not downloaded yet', () => {
    expect(chooseEngine({ ...base, piperCached: false })).toBe('device');
  });
  it('falls back to the phone voice when no Piper voice exists or WASM is unsupported', () => {
    expect(chooseEngine({ ...base, piperVoiceExists: false })).toBe('device');
    expect(chooseEngine({ ...base, piperSupported: false })).toBe('device');
  });
});

describe('Wi-Fi only', () => {
  it('blocks cellular downloads when Wi-Fi only is on', () => {
    expect(downloadAllowed(true, 'cellular')).toBe(false);
    expect(downloadAllowed(true, 'wifi')).toBe(true);
  });
  it('allows cellular when the setting is off', () => {
    expect(downloadAllowed(false, 'cellular')).toBe(true);
  });
  it('never downloads offline, allows unknown connection types (desktop)', () => {
    expect(downloadAllowed(false, 'none')).toBe(false);
    expect(downloadAllowed(true, 'unknown')).toBe(true);
  });
  it('normalizes connection types', () => {
    expect(toConnectionKind('wifi')).toBe('wifi');
    expect(toConnectionKind('ethernet')).toBe('wifi');
    expect(toConnectionKind('cellular')).toBe('cellular');
    expect(toConnectionKind('wifi', false)).toBe('none');
    expect(toConnectionKind(undefined)).toBe('unknown');
  });
});

describe('voice catalog', () => {
  it('has a voice for the 6 app languages', () => {
    for (const l of ['fr', 'en', 'es', 'pt', 'ar', 'de']) expect(pickPiperVoice(l)).not.toBeNull();
    expect(pickPiperVoice('it')).toBeNull();
  });
  it('honours the gender when two voices exist, otherwise returns the only one', () => {
    expect(pickPiperVoice('fr', 'male')?.key).toBe('fr_FR-upmc-medium');
    expect(pickPiperVoice('fr', 'female')?.key).toBe('fr_FR-siwis-medium');
    expect(pickPiperVoice('pt', 'female')?.key).toBe('pt_BR-faber-medium');
    expect(hasGenderChoice('de')).toBe(true);
    expect(hasGenderChoice('ar')).toBe(false);
  });
  it('pins the Hugging Face revision and lists a license for every voice', () => {
    for (const v of PIPER_VOICES) {
      expect(modelUrl(v)).toContain(PIPER_VOICES_REVISION);
      expect(v.license).not.toBe('');
    }
  });
});

describe('storage and speed', () => {
  it('requires 20% headroom', () => {
    expect(hasRoomFor(100, { quota: 1000, usage: 800 })).toBe(true);
    expect(hasRoomFor(100, { quota: 1000, usage: 900 })).toBe(false);
    expect(hasRoomFor(100, null)).toBe(true);
  });
  it('maps speed to Piper length_scale', () => {
    expect(rateToLengthScale(1)).toBe(1);
    expect(rateToLengthScale(2)).toBe(0.5);
    expect(rateToLengthScale(0.75)).toBeCloseTo(1.333, 3);
    expect(rateToLengthScale(Number.NaN)).toBe(1);
  });
});

describe('phonemes', () => {
  it('splits sentences on terminators and drops the leading space', () => {
    expect(splitSentences(['a', '.', ' ', 'b', '?'])).toEqual([['a', '.'], ['b', '?']]);
    expect(splitSentences(['a', ','])).toEqual([['a', ',']]);
  });
  it('merges known vowel clusters', () => {
    expect(mergeVowelClusters(['h', 'a', 'ʊ', 's'], [['a', 'ʊ']])).toEqual(['h', 'aʊ', 's']);
    expect(mergeVowelClusters(['a', 'ʊ'], undefined)).toEqual(['a', 'ʊ']);
  });
  it('builds ^ _ p _ $ ids and skips unknown phonemes', () => {
    const map = { '^': [1], _: [0], $: [2], a: [14], b: [15] };
    expect(phonemesToIds(['a', 'x', 'b'], map)).toEqual([1, 0, 14, 0, 15, 0, 2]);
  });
  it('decomposes accents (NFD)', () => {
    expect(decompose(['ɔ̃'])).toEqual(['ɔ', '̃']);
  });
});

describe('voix standard : qualite / rapide', () => {
  it('rapide par defaut sur appareil lent, qualite sinon', async () => {
    const { defaultPiperQuality } = await import('./voices');
    expect(defaultPiperQuality({ cores: 4, memoryGb: 8 })).toBe('fast');
    expect(defaultPiperQuality({ cores: 8, memoryGb: 4 })).toBe('fast');
    expect(defaultPiperQuality({ cores: 8, memoryGb: 8 })).toBe('quality');
    expect(defaultPiperQuality({})).toBe('quality');
  });
  it('choisit la variante low du meme locuteur si elle existe', async () => {
    const { pickPiperVoice, otherVariant, findVoice } = await import('./voices');
    expect(pickPiperVoice('fr', 'female', 'fast')?.key).toBe('fr_FR-siwis-low');
    expect(pickPiperVoice('de', 'male', 'fast')?.key).toBe('de_DE-thorsten-low');
    expect(pickPiperVoice('en', 'female', 'fast')?.key).toBe('en_US-kristin-medium');
    expect(pickPiperVoice('fr', 'female', 'quality')?.key).toBe('fr_FR-siwis-medium');
    expect(otherVariant(findVoice('fr_FR-siwis-low')!)?.key).toBe('fr_FR-siwis-medium');
    expect(findVoice('de_DE-kerstin-low')?.license).toBe('CC0');
  });
});
