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
});
