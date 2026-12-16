/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Upload d'images vers Cloudinary (avatars, bannières, couvertures, PlumeCard…).
 *
 * Robuste en APK natif : la config Cloudinary est d'abord lue au BUILD
 * (import.meta.env.VITE_CLOUDINARY_*), et à défaut récupérée au RUNTIME depuis
 * le backend (`/api/config`) — indispensable pour l'app native où les variables
 * de build peuvent manquer. Gère la progression, un timeout, un réessai
 * automatique et des messages d'erreur explicites.
 */

import i18n from '../i18n';
import { CHAT_DOCUMENT_TYPES, CHAT_FILE_LIMIT } from './chatContent';

const MAX_BYTES = 10 * 1024 * 1024; // 10 Mo
const UPLOAD_TIMEOUT_MS = 60_000;

let cachedConfig: { cloudName: string; uploadPreset: string } | null = null;

async function getCloudinaryConfig(): Promise<{ cloudName: string; uploadPreset: string }> {
  // 1) Config injectée au build (web servi same-origin).
  const envCloud = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
  const envPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;
  if (envCloud && envPreset) return { cloudName: envCloud, uploadPreset: envPreset };

  // 2) Sinon (typiquement en natif) : config fournie par le backend au runtime.
  if (cachedConfig) return cachedConfig;
  try {
    const res = await fetch('/api/config');
    if (res.ok) {
      const data = await res.json();
      const c = data?.cloudinary;
      if (c?.cloudName && c?.uploadPreset) {
        cachedConfig = { cloudName: c.cloudName, uploadPreset: c.uploadPreset };
        return cachedConfig;
      }
    }
  } catch {
    /* on tombe sur l'erreur ci-dessous */
  }
  throw new Error(i18n.t('errors:upload.unavailable'));
}

/** Parametres d'un envoi : signe par le serveur (prefere) ou preset non signe (repli). */
type UploadAuth =
  | { kind: 'signed'; cloudName: string; apiKey: string; timestamp: number; signature: string; folder: string }
  | { kind: 'preset'; cloudName: string; uploadPreset: string };

/**
 * Demande au serveur une signature d'envoi (le secret Cloudinary ne quitte
 * jamais le serveur, et chaque envoi est compte par compte). Si le serveur
 * n'est pas configure pour signer, on retombe sur le preset non signe.
 */
async function getUploadAuth(resource: CloudinaryResource): Promise<UploadAuth> {
  let res: Response | null = null;
  try {
    res = await fetch('/api/uploads/signature', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resource }),
    });
  } catch {
    res = null;
  }
  if (res?.ok) {
    const d = await res.json().catch(() => null);
    if (d?.cloudName && d?.apiKey && d?.signature) {
      return { kind: 'signed', cloudName: d.cloudName, apiKey: d.apiKey, timestamp: d.timestamp, signature: d.signature, folder: d.folder };
    }
  }
  if (res && res.status === 429) {
    const d = await res.json().catch(() => null);
    throw new Error(d?.error || i18n.t('errors:upload.failed'));
  }
  const { cloudName, uploadPreset } = await getCloudinaryConfig();
  return { kind: 'preset', cloudName, uploadPreset };
}

/** Erreur passagère (réseau / délai) : un réessai automatique est tenté. */
class TransientUploadError extends Error {}

type CloudinaryResource = 'image' | 'raw' | 'video';

const VIDEO_TIMEOUT_MS = 120_000;

function postToCloudinary(
  file: File,
  auth: UploadAuth,
  onProgress?: (pct: number) => void,
  resource: CloudinaryResource = 'image',
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const form = new FormData();
    form.append('file', file);
    if (auth.kind === 'signed') {
      form.append('api_key', auth.apiKey);
      form.append('timestamp', String(auth.timestamp));
      form.append('signature', auth.signature);
      form.append('folder', auth.folder);
    } else {
      form.append('upload_preset', auth.uploadPreset);
      form.append('folder', 'plume');
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${auth.cloudName}/${resource}/upload`);
    xhr.timeout = resource === 'video' ? VIDEO_TIMEOUT_MS : UPLOAD_TIMEOUT_MS;

    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
    }
    xhr.onload = () => {
      let data: any = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        return reject(new Error(i18n.t('errors:upload.failed')));
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
        resolve(data.secure_url as string);
      } else if (resource === 'video' && xhr.status >= 400 && xhr.status < 500) {
        // Preset non signé qui refuse la vidéo (voir docs/CLOUDINARY_BANNIERES.md).
        reject(new Error(i18n.t('errors:upload.videoPresetRefused')));
      } else {
        reject(new Error(i18n.t('errors:upload.failed')));
      }
    };
    xhr.onerror = () => reject(new TransientUploadError(i18n.t('errors:upload.network')));
    xhr.ontimeout = () => reject(new TransientUploadError(i18n.t('errors:upload.timeout')));
    xhr.send(form);
  });
}

/** Envoi avec un réessai automatique unique en cas d'erreur réseau / délai. */
async function postWithRetry(
  file: File,
  onProgress: ((pct: number) => void) | undefined,
  resource: CloudinaryResource,
): Promise<string> {
  const auth = await getUploadAuth(resource);
  try {
    return await postToCloudinary(file, auth, onProgress, resource);
  } catch (e) {
    if (!(e instanceof TransientUploadError)) throw e;
    onProgress?.(0);
    return await postToCloudinary(file, auth, onProgress, resource);
  }
}

/**
 * Envoie une vidéo (sticker vidéo) et renvoie son URL sécurisée Cloudinary.
 * Le rognage et la découpe sont appliqués à la LIVRAISON via les transformations
 * d'URL (voir buildVideoStickerUrl) — pas besoin de traiter la vidéo localement.
 */
export async function uploadVideoToCloudinary(file: File, onProgress?: (pct: number) => void): Promise<string> {
  if (!file || !(file instanceof Blob)) {
    throw new Error(i18n.t('errors:upload.invalidVideo'));
  }
  if (file.type && !file.type.startsWith('video/')) {
    throw new Error(i18n.t('errors:upload.notVideo'));
  }
  if (file.size > 30 * 1024 * 1024) {
    throw new Error(i18n.t('errors:upload.videoTooLarge'));
  }
  return postWithRetry(file, onProgress, 'video');
}

/**
 * Envoie une NOTE VOCALE (audio) et renvoie son URL sécurisée. Cloudinary range
 * l'audio sous la ressource « video » → on passe par le même point d'entrée.
 */
export async function uploadVoiceToCloudinary(blob: Blob, onProgress?: (pct: number) => void): Promise<string> {
  if (!blob || !(blob instanceof Blob)) {
    throw new Error(i18n.t('errors:upload.invalidVoice'));
  }
  if (blob.size > 12 * 1024 * 1024) {
    throw new Error(i18n.t('errors:upload.voiceTooLarge'));
  }
  const file = blob instanceof File ? blob : new File([blob], 'voice.webm', { type: blob.type || 'audio/webm' });
  return postWithRetry(file, onProgress, 'video');
}

/** Taille maximale d'une musique d'OST envoyee par un auteur. */
export const MUSIC_MAX_BYTES = 10 * 1024 * 1024;
const MUSIC_TYPES = /\.(mp3|m4a|aac|ogg|oga|wav|flac)$/i;

/**
 * Envoie la MUSIQUE d'un auteur (OST de chapitre) et renvoie son URL sécurisée.
 * Cloudinary range l'audio sous la ressource « video ».
 */
export async function uploadMusicToCloudinary(file: File, onProgress?: (pct: number) => void): Promise<string> {
  if (!file || !(file instanceof Blob)) throw new Error(i18n.t('errors:upload.invalidVoice'));
  const typeOk = (file.type && file.type.startsWith('audio/')) || MUSIC_TYPES.test(file.name || '');
  if (!typeOk) throw new Error(i18n.t('soundtrack:editor.badAudio'));
  if (file.size > MUSIC_MAX_BYTES) throw new Error(i18n.t('soundtrack:editor.audioTooLarge'));
  return postWithRetry(file, onProgress, 'video');
}

/**
 * Envoie une image et renvoie son URL sécurisée.
 * @param onProgress callback de progression (0..100), optionnel.
 */
export async function uploadImageToCloudinary(file: File, onProgress?: (pct: number) => void): Promise<string> {
  if (!file || !(file instanceof Blob)) {
    throw new Error(i18n.t('errors:upload.invalidImage'));
  }
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error(i18n.t('errors:upload.notImage'));
  }
  if (file.size > MAX_BYTES) {
    throw new Error(i18n.t('errors:upload.imageTooLarge'));
  }

  return postWithRetry(file, onProgress, 'image');
}

/** Documents keep their original bytes; the message contains only a validated URL. */
export async function uploadChatDocument(file: File, onProgress?: (pct: number) => void): Promise<string> {
  if (!file || !CHAT_DOCUMENT_TYPES.test(file.name)) throw new Error(i18n.t('errors:upload.documentType'));
  if (!file.size || file.size > CHAT_FILE_LIMIT) throw new Error(i18n.t('errors:upload.documentSize'));
  const auth = await getUploadAuth('raw');
  return postToCloudinary(file, auth, onProgress, 'raw');
}

/**
 * Bannière de profil ANIMÉE (GIF/WebP animé ou vidéo courte) : le fichier
 * d'origine est envoyé tel quel (aucun recadrage canvas qui aplatirait
 * l'animation) ; les limites sont vérifiées en amont (validateBannerMedia).
 */
export async function uploadBannerMedia(file: File, isVideo: boolean, onProgress?: (pct: number) => void): Promise<string> {
  if (!file || !(file instanceof Blob)) throw new Error(i18n.t('errors:upload.invalidImage'));
  return postWithRetry(file, onProgress, isVideo ? 'video' : 'image');
}
