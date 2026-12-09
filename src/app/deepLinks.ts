// Extraction d'un id de RECIT depuis une URL : chemin App-Link `/r/<id>` OU
// ancienne forme `?recit=<id>` (compat). Idem pour un code de GROUPE (`/g/<code>`
// ou `?joingroup=<code>`). Tolerant aux URL relatives.
export function parseRecitId(href: string): string | null {
  try {
    const u = new URL(href, 'https://x');
    const q = u.searchParams.get('recit'); if (q) return q;
    const m = u.pathname.match(/^\/r\/([^/?#]+)/); if (m) return decodeURIComponent(m[1]);
  } catch { /* ignore */ }
  return null;
}
export function parseGroupCode(href: string): string | null {
  try {
    const u = new URL(href, 'https://x');
    const q = u.searchParams.get('joingroup'); if (q) return q;
    const m = u.pathname.match(/^\/g\/([^/?#]+)/); if (m) return decodeURIComponent(m[1]);
  } catch { /* ignore */ }
  return null;
}

/** Id de PROFIL depuis un lien partage : `/u/<id>` (ou `?profil=<id>`). */
export function parseProfileId(href: string): string | null {
  try {
    const u = new URL(href, 'https://x');
    const q = u.searchParams.get('profil'); if (q) return q;
    const m = u.pathname.match(/^\/u\/([^/?#]+)/); if (m) return decodeURIComponent(m[1]);
  } catch { /* ignore */ }
  return null;
}
