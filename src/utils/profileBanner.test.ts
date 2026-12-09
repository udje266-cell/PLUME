import { describe, expect, test } from 'vitest';
import {
  BANNER_ASPECT, BANNER_LIMITS, detectBannerMediaKind, isAcceptableBannerUrl, isAnimatedGif, isAnimatedWebp,
  isVideoBannerUrl, parseBannerUrl, serializeBannerUrl, stillImageUrl, validateBannerMedia, videoPosterUrl,
} from './profileBanner';

const bytes = (...parts: Array<string | number[]>) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
const GCE = [0x21, 0xf9, 0x04, 0, 0, 0, 0, 0];
const webp = (flags: number) => bytes('RIFF', [0, 0, 0, 0], 'WEBP', 'VP8X', [10, 0, 0, 0], [flags, 0, 0, 0]);
const MB = 1024 * 1024;

describe('ratio', () => {
  test('5:2 partagé recadrage/affichage', () => expect(BANNER_ASPECT).toBe(2.5));
});

describe('détection du type', () => {
  test('GIF avec plusieurs images = animé, une seule = fixe', () => {
    expect(isAnimatedGif(bytes('GIF89a', GCE, [1, 2], GCE))).toBe(true);
    expect(isAnimatedGif(bytes('GIF89a', GCE, [1, 2]))).toBe(false);
  });
  test('WebP : drapeau animation du VP8X', () => {
    expect(isAnimatedWebp(webp(0x02))).toBe(true);
    expect(isAnimatedWebp(webp(0x10))).toBe(false);
    expect(isAnimatedWebp(bytes('RIFF', [0, 0, 0, 0], 'WEBP', 'VP8 ', [0, 0, 0, 0, 0]))).toBe(false);
  });
  test('kind selon MIME + octets', () => {
    expect(detectBannerMediaKind('video/mp4', new Uint8Array())).toBe('video');
    expect(detectBannerMediaKind('video/webm', new Uint8Array())).toBe('video');
    expect(detectBannerMediaKind('video/quicktime', new Uint8Array())).toBe('unsupported');
    expect(detectBannerMediaKind('image/gif', bytes('GIF89a', GCE, GCE))).toBe('animatedImage');
    expect(detectBannerMediaKind('image/webp', webp(0x02))).toBe('animatedImage');
    expect(detectBannerMediaKind('image/png', new Uint8Array())).toBe('static');
    expect(detectBannerMediaKind('application/pdf', new Uint8Array())).toBe('unsupported');
  });
});

describe('validation taille/durée', () => {
  test('limites par type', () => {
    expect(validateBannerMedia('static', 5 * MB)).toBeNull();
    expect(validateBannerMedia('static', 5 * MB + 1)).toBe('image.tooLarge');
    expect(validateBannerMedia('animatedImage', 8 * MB)).toBeNull();
    expect(validateBannerMedia('animatedImage', 8 * MB + 1)).toBe('image.animatedTooLarge');
    expect(validateBannerMedia('video', BANNER_LIMITS.videoBytes + 1, 5)).toBe('image.videoTooLarge');
    expect(validateBannerMedia('video', MB, 10)).toBeNull();
    expect(validateBannerMedia('video', MB, 11)).toBe('image.videoTooLong');
    expect(validateBannerMedia('video', MB, undefined)).toBe('image.videoUnreadable');
    expect(validateBannerMedia('unsupported', 1)).toBe('image.bannerUnsupported');
  });
});

describe('sérialisation du cadrage', () => {
  const url = 'https://res.cloudinary.com/demo/video/upload/v1/plume/a.mp4';
  test('aller-retour', () => {
    const s = serializeBannerUrl(url, { fx: 30, fy: 70.25, z: 1.5 });
    expect(s).toBe(`${url}#fx=30&fy=70.3&z=1.5`);
    expect(parseBannerUrl(s)).toEqual({ src: url, framing: { fx: 30, fy: 70.3, z: 1.5 } });
  });
  test('borne les valeurs et remplace un fragment existant', () => {
    expect(serializeBannerUrl(`${url}#old`, { fx: -5, fy: 200, z: 9 })).toBe(`${url}#fx=0&fy=100&z=3`);
  });
  test('sans fragment ou invalide → défaut ; data: intact', () => {
    expect(parseBannerUrl(url).framing).toEqual({ fx: 50, fy: 50, z: 1 });
    expect(parseBannerUrl(`${url}#fx=abc&z=`).framing).toEqual({ fx: 50, fy: 50, z: 1 });
    const data = 'data:image/svg+xml;utf8,<svg>#x</svg>';
    expect(parseBannerUrl(data).src).toBe(data);
  });
});

describe('URLs dérivées', () => {
  test('vidéo, poster, image fixe', () => {
    expect(isVideoBannerUrl('https://res.cloudinary.com/demo/video/upload/v1/a.webm#fx=1')).toBe(true);
    expect(isVideoBannerUrl('https://res.cloudinary.com/demo/image/upload/v1/a.gif')).toBe(false);
    expect(videoPosterUrl('https://res.cloudinary.com/demo/video/upload/v1/a.mp4#z=2'))
      .toBe('https://res.cloudinary.com/demo/video/upload/so_0/v1/a.jpg');
    expect(stillImageUrl('https://res.cloudinary.com/demo/image/upload/v1/a.gif'))
      .toBe('https://res.cloudinary.com/demo/image/upload/pg_1/v1/a.jpg');
  });
});

describe('validation serveur', () => {
  test('vidéo seulement depuis le Cloudinary de ce cloud', () => {
    expect(isAcceptableBannerUrl('https://res.cloudinary.com/demo/video/upload/v1/a.mp4#fx=1', 'demo')).toBe(true);
    expect(isAcceptableBannerUrl('https://res.cloudinary.com/other/video/upload/v1/a.mp4', 'demo')).toBe(false);
    expect(isAcceptableBannerUrl('https://evil.example/a.mp4', 'demo')).toBe(false);
    expect(isAcceptableBannerUrl('https://res.cloudinary.com/demo/video/upload/v1/a.mp4', '')).toBe(false);
  });
  test('images https et data:image acceptées, le reste refusé', () => {
    expect(isAcceptableBannerUrl('https://res.cloudinary.com/demo/image/upload/v1/a.gif', 'demo')).toBe(true);
    expect(isAcceptableBannerUrl('data:image/png;base64,AAAA', 'demo')).toBe(true);
    expect(isAcceptableBannerUrl('javascript:alert(1)', 'demo')).toBe(false);
    expect(isAcceptableBannerUrl('http://res.cloudinary.com/demo/image/upload/a.png', 'demo')).toBe(false);
  });
});
