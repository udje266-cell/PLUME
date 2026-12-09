/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Partage de récits : URL réelle, Web Share API native et liens d'intention
 * vers les réseaux.
 */

/** Retire les barres obliques finales d'une URL. */
const trimSlash = (url: string): string => url.replace(/\/+$/, '');
const isHttpUrl = (url: string): boolean => /^https?:\/\//i.test(url);

/** Vrai dans l'app native Capacitor (origine `https://localhost` / `capacitor://`). */
function isNativeApp(): boolean {
  try {
    const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    return !!cap?.isNativePlatform?.();
  } catch {
    return false;
  }
}

/**
 * URL de base de l'application pour les liens partagés :
 *  1. `VITE_PUBLIC_URL` si configurée au build (domaine public explicite) ;
 *  2. en web, l'origine courante (`window.location.origin`) ;
 *  3. dans l'app native, `VITE_API_URL` (le backend sert aussi la SPA) ;
 *  4. à défaut, l'origine courante.
 * Aucun domaine n'est codé en dur.
 */
export function appBaseUrl(): string {
  const publicUrl = ((import.meta.env.VITE_PUBLIC_URL as string | undefined) || '').trim();
  if (isHttpUrl(publicUrl)) return trimSlash(publicUrl);
  let origin = '';
  try { origin = window.location.origin || ''; } catch { /* window indisponible */ }
  if (isHttpUrl(origin) && !isNativeApp()) return trimSlash(origin);
  const apiUrl = ((import.meta.env.VITE_API_URL as string | undefined) || '').trim();
  if (isHttpUrl(apiUrl)) return trimSlash(apiUrl);
  return trimSlash(origin);
}

/** Lien profond réel vers un récit. Format par CHEMIN (`/r/<id>`) pour permettre
 *  les App Links Android (ouverture directe dans l'app). Compat : l'ancienne
 *  forme `?recit=<id>` reste consommée par l'app. */
export function storyShareUrl(storyId: string): string {
  return `${appBaseUrl()}/r/${encodeURIComponent(storyId)}`;
}

/** Lien profond vers un PROFIL (`/u/<id>`), App-Links-compatible. */
export function profileShareUrl(userId: string): string {
  return `${appBaseUrl()}/u/${encodeURIComponent(userId)}`;
}

/** Lien d'invitation réel vers un groupe (`/g/<code>`), App-Links-compatible. */
export function groupInviteUrl(code: string): string {
  return `${appBaseUrl()}/g/${encodeURIComponent(code)}`;
}

/**
 * Partage natif via la Web Share API (feuille de partage système du téléphone).
 * Renvoie `true` si la feuille a bien été ouverte, `false` si l'API est absente
 * ou si l'utilisateur a annulé / une erreur est survenue (l'appelant peut alors
 * afficher son propre repli).
 */
export async function shareStoryNative(data: { title: string; text: string; url?: string }): Promise<boolean> {
  // App Android/iOS : la WebView n'a pas navigator.share -> feuille de partage
  // native du telephone (WhatsApp, SMS, Instagram...) via le plugin Capacitor.
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (Capacitor.isNativePlatform()) {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title: data.title, text: data.text, url: data.url, dialogTitle: data.title });
      return true;
    }
  } catch (err) {
    // Annulation par l'utilisateur : on ne bascule pas sur la copie.
    if (/cancel/i.test(String((err as Error)?.message || err))) return true;
  }
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (typeof nav.share !== 'function') return false;
  try {
    await nav.share({ title: data.title, text: data.text, url: data.url });
    return true;
  } catch (err) {
    // AbortError = partage annule : rien a faire ; sinon repli de l'appelant.
    return err instanceof DOMException && err.name === 'AbortError';
  }
}

export type ShareNetwork = 'whatsapp' | 'facebook' | 'twitter' | 'telegram';

/** Construit un lien d'intention réel vers le réseau social demandé. */
export function shareIntentUrl(network: ShareNetwork, opts: { url: string; text: string }): string {
  const u = encodeURIComponent(opts.url);
  const t = encodeURIComponent(opts.text);
  switch (network) {
    case 'whatsapp':
      return `https://wa.me/?text=${encodeURIComponent(`${opts.text} ${opts.url}`)}`;
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?u=${u}`;
    case 'twitter':
      return `https://twitter.com/intent/tweet?text=${t}&url=${u}`;
    case 'telegram':
      return `https://t.me/share/url?url=${u}&text=${t}`;
  }
}

/** Ouvre un lien de partage dans un nouvel onglet, sans fuite d'opener. */
export function openShareIntent(network: ShareNetwork, opts: { url: string; text: string }): void {
  const href = shareIntentUrl(network, opts);
  window.open(href, '_blank', 'noopener,noreferrer');
}
