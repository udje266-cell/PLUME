/**
 * Bannière de PROFIL : ratio, détection des médias animés, limites d'envoi et
 * CADRAGE (point focal + zoom) des fichiers animés.
 *
 * Choix de stockage du cadrage : un fragment d'URL `#fx=..&fy=..&z=..` ajouté à
 * l'URL Cloudinary. Aucune migration (le champ `banner` reste une chaîne),
 * le fragment n'est jamais envoyé au CDN (pas d'impact cache) et le cadrage
 * voyage partout où l'URL est déjà propagée (profil, aperçus, cache local).
 * Module pur (aucune dépendance DOM) : partagé avec le serveur.
 */

/** Ratio unique recadrage = affichage : ce qui est sélectionné est ce qui s'affiche. */
export const BANNER_ASPECT = 5 / 2;

export const BANNER_LIMITS = {
  staticBytes: 5 * 1024 * 1024,
  animatedImageBytes: 8 * 1024 * 1024,
  videoBytes: 15 * 1024 * 1024,
  videoSeconds: 10,
} as const;

export const BANNER_ZOOM_MIN = 1;
export const BANNER_ZOOM_MAX = 3;

export type BannerMediaKind = 'static' | 'animatedImage' | 'video' | 'unsupported';

const VIDEO_MIME = /^video\/(mp4|webm)$/i;

/** GIF animé : plus d'un bloc « Graphic Control Extension » ou boucle NETSCAPE. */
export function isAnimatedGif(bytes: Uint8Array): boolean {
  if (bytes.length < 6 || String.fromCharCode(...bytes.subarray(0, 3)) !== 'GIF') return false;
  let frames = 0;
  for (let i = 0; i < bytes.length - 2; i++) {
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) {
      frames += 1;
      if (frames > 1) return true;
    }
  }
  return false;
}

/** WebP animé : en-tête VP8X avec le drapeau « animation » (bit 0x02). */
export function isAnimatedWebp(bytes: Uint8Array): boolean {
  if (bytes.length < 21) return false;
  const tag = (o: number) => String.fromCharCode(...bytes.subarray(o, o + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WEBP' || tag(12) !== 'VP8X') return false;
  return (bytes[20] & 0x02) !== 0;
}

/** Type de bannière d'après le MIME et les premiers octets du fichier. */
export function detectBannerMediaKind(mime: string, head: Uint8Array): BannerMediaKind {
  if (VIDEO_MIME.test(mime)) return 'video';
  if (!mime.startsWith('image/')) return 'unsupported';
  if (mime === 'image/gif' && isAnimatedGif(head)) return 'animatedImage';
  if (mime === 'image/webp' && isAnimatedWebp(head)) return 'animatedImage';
  return 'static';
}

/** Clé i18n (namespace profile) de l'erreur, ou null si le fichier est accepté. */
export function validateBannerMedia(kind: BannerMediaKind, bytes: number, durationSeconds?: number): string | null {
  if (kind === 'unsupported') return 'image.bannerUnsupported';
  if (kind === 'static' && bytes > BANNER_LIMITS.staticBytes) return 'image.tooLarge';
  if (kind === 'animatedImage' && bytes > BANNER_LIMITS.animatedImageBytes) return 'image.animatedTooLarge';
  if (kind === 'video') {
    if (bytes > BANNER_LIMITS.videoBytes) return 'image.videoTooLarge';
    if (durationSeconds === undefined || !Number.isFinite(durationSeconds)) return 'image.videoUnreadable';
    if (durationSeconds > BANNER_LIMITS.videoSeconds + 0.25) return 'image.videoTooLong';
  }
  return null;
}

/** Cadrage : position (object-position, en %) et zoom. */
export interface BannerFraming {
  fx: number;
  fy: number;
  z: number;
}

export const DEFAULT_FRAMING: BannerFraming = { fx: 50, fy: 50, z: 1 };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function clampFraming(f: BannerFraming): BannerFraming {
  return {
    fx: Math.round(clamp(f.fx, 0, 100) * 10) / 10,
    fy: Math.round(clamp(f.fy, 0, 100) * 10) / 10,
    z: Math.round(clamp(f.z, BANNER_ZOOM_MIN, BANNER_ZOOM_MAX) * 100) / 100,
  };
}

/** Ajoute le cadrage en fragment (remplace un fragment existant). */
export function serializeBannerUrl(src: string, framing: BannerFraming): string {
  const base = src.split('#')[0];
  const f = clampFraming(framing);
  return `${base}#fx=${f.fx}&fy=${f.fy}&z=${f.z}`;
}

/** Sépare l'URL de média et son cadrage (valeurs invalides → défaut). */
export function parseBannerUrl(url: string): { src: string; framing: BannerFraming } {
  const hashAt = url.indexOf('#');
  if (hashAt < 0 || url.startsWith('data:')) return { src: url, framing: DEFAULT_FRAMING };
  const params = new URLSearchParams(url.slice(hashAt + 1));
  const num = (k: string, d: number) => {
    const n = Number(params.get(k));
    return params.has(k) && Number.isFinite(n) ? n : d;
  };
  return {
    src: url.slice(0, hashAt),
    framing: clampFraming({ fx: num('fx', 50), fy: num('fy', 50), z: num('z', 1) }),
  };
}

export function isVideoBannerUrl(url: string): boolean {
  const src = url.split('#')[0].split('?')[0];
  return /\/video\/upload\//.test(src) || /\.(mp4|webm|mov)$/i.test(src);
}

/** Image fixe d'une vidéo Cloudinary (1re image), servie en JPEG. */
export function videoPosterUrl(url: string): string {
  const src = url.split('#')[0];
  if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(src)) return '';
  return src.replace('/video/upload/', '/video/upload/so_0/').replace(/\.(mp4|webm|mov)$/i, '.jpg');
}

/** Image fixe d'un GIF/WebP animé Cloudinary (1re image), pour mouvement réduit. */
export function stillImageUrl(url: string): string {
  const src = url.split('#')[0];
  if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(src)) return src;
  if (!/\.(gif|webp)$/i.test(src)) return src;
  return src.replace('/image/upload/', '/image/upload/pg_1/').replace(/\.(gif|webp)$/i, '.jpg');
}

/**
 * Validation serveur du champ `banner` : data:image (préréglages), https
 * (images existantes), et pour une VIDÉO uniquement le Cloudinary de ce cloud.
 */
export function isAcceptableBannerUrl(value: string, cloudName: string): boolean {
  if (value.startsWith('data:image/')) return !/^data:image\/svg\+xml[^,]*,.*<script/i.test(value);
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  if (isVideoBannerUrl(value)) {
    return Boolean(cloudName) && u.hostname === 'res.cloudinary.com'
      && u.pathname.startsWith(`/${cloudName}/video/upload/`);
  }
  return true;
}
