// Stockage durable des fichiers Piper (moteur + voix) dans la Cache API :
// disponible dans la page ET dans le Web Worker, persistant, hors ligne.

import { ENGINE_FILES, PIPER_VOICES, configUrl, modelUrl, type PiperVoice } from './voices';

export const PIPER_CACHE = 'plume-piper-v1';

export interface DownloadProgress { loaded: number; total: number }

function cachesAvailable(): boolean {
  return typeof caches !== 'undefined';
}

export async function isCached(url: string): Promise<boolean> {
  if (!cachesAvailable()) return false;
  try {
    const c = await caches.open(PIPER_CACHE);
    return !!(await c.match(url));
  } catch { return false; }
}

export async function readCached(url: string): Promise<ArrayBuffer | null> {
  if (!cachesAvailable()) return null;
  const c = await caches.open(PIPER_CACHE);
  const res = await c.match(url);
  return res ? res.arrayBuffer() : null;
}

export function voiceUrls(v: PiperVoice): string[] { return [modelUrl(v), configUrl(v)]; }
export function engineUrls(): string[] { return ENGINE_FILES.map((f) => f.url); }

export async function isEngineCached(): Promise<boolean> {
  const all = await Promise.all(engineUrls().map(isCached));
  return all.every(Boolean);
}

export async function isVoiceCached(v: PiperVoice): Promise<boolean> {
  const all = await Promise.all(voiceUrls(v).map(isCached));
  return all.every(Boolean);
}

/** Voix completement telechargees. */
export async function listCachedVoices(): Promise<PiperVoice[]> {
  const flags = await Promise.all(PIPER_VOICES.map(isVoiceCached));
  return PIPER_VOICES.filter((_, i) => flags[i]);
}

/**
 * Telecharge des fichiers (ceux deja en cache sont sautes) avec progression
 * globale. Annulable : rien n'est ecrit pour un fichier interrompu.
 */
export async function downloadFiles(
  files: readonly { url: string; sizeBytes: number }[],
  onProgress?: (p: DownloadProgress) => void,
  signal?: AbortSignal,
): Promise<void> {
  const c = await caches.open(PIPER_CACHE);
  const total = files.reduce((s, f) => s + f.sizeBytes, 0);
  let done = 0;
  for (const f of files) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (await c.match(f.url)) { done += f.sizeBytes; onProgress?.({ loaded: done, total }); continue; }
    const res = await fetch(f.url, { signal, mode: 'cors' });
    if (!res.ok || !res.body) throw new Error(`download ${res.status}`);
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      chunks.push(value);
      got += value.length;
      onProgress?.({ loaded: done + Math.min(got, f.sizeBytes), total });
    }
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const type = res.headers.get('Content-Type') || 'application/octet-stream';
    await c.put(f.url, new Response(new Blob(chunks as BlobPart[], { type }), { headers: { 'Content-Type': type, 'Content-Length': String(got) } }));
    done += f.sizeBytes;
    onProgress?.({ loaded: done, total });
  }
}

export async function deleteVoice(v: PiperVoice): Promise<void> {
  if (!cachesAvailable()) return;
  const c = await caches.open(PIPER_CACHE);
  await Promise.all(voiceUrls(v).map((u) => c.delete(u)));
  // Plus aucune voix : on libere aussi le moteur (~30 Mo).
  if (!(await listCachedVoices()).length) await Promise.all(engineUrls().map((u) => c.delete(u)));
}
