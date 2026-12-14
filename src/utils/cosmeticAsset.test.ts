import { describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('./api', () => ({ API_BASE: '' }));

import { cosmeticSrc, isRemoteCosmetic } from './cosmeticAsset';

describe('cosmeticSrc', () => {
  it('only marks the heavy animated packs as remote', () => {
    expect(isRemoteCosmetic('/cosmetics/frames/frame_fenrir.webp')).toBe(true);
    expect(isRemoteCosmetic('/cosmetics/cards/card_courrier.webp')).toBe(true);
    expect(isRemoteCosmetic('/cosmetics/frames/frame_kitsune.webp')).toBe(false);
    expect(isRemoteCosmetic('/cosmetics/banners/banner_fenrir_bird.webp')).toBe(false);
  });

  it('points to the server in the native app and stays relative on the web', () => {
    const base = 'https://plume.example';
    expect(cosmeticSrc('/cosmetics/banners/banner_griot.webp', true, base)).toBe('https://plume.example/cosmetics/banners/banner_griot.webp');
    expect(cosmeticSrc('/cosmetics/banners/banner_griot.webp', false, base)).toBe('/cosmetics/banners/banner_griot.webp');
    expect(cosmeticSrc('/cosmetics/frames/frame_kitsune.webp', true, base)).toBe('/cosmetics/frames/frame_kitsune.webp');
  });
  it('adds the version to redrawn frames so the 7-day cache does not hide them', () => {
    expect(cosmeticSrc('/cosmetics/frames/frame_anansi.webp', false, '')).toBe('/cosmetics/frames/frame_anansi.webp?v=2');
    expect(cosmeticSrc('/cosmetics/frames/frame_machine.webp', true, 'https://x.test')).toBe('https://x.test/cosmetics/frames/frame_machine.webp?v=2');
    expect(cosmeticSrc('/cosmetics/frames/frame_fenrir.webp', false, '')).toBe('/cosmetics/frames/frame_fenrir.webp');
  });
});
