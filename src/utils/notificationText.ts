/**
 * Texte affiché d'une notification, traduit dans la langue active à partir de
 * `params` ({ key, vars }) posés par le serveur. Les anciennes notifications
 * (sans params) gardent leur texte stocké (français).
 */
import i18n from '../i18n';

interface NotificationLike {
  title?: string | null;
  message?: string | null;
  params?: unknown;
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

function readParams(raw: unknown): { key: string; vars: Record<string, unknown> } | null {
  if (!raw || typeof raw !== 'object') return null;
  const { key, vars } = raw as { key?: unknown; vars?: unknown };
  if (typeof key !== 'string' || !/^\w+$/.test(key)) return null;
  return { key, vars: vars && typeof vars === 'object' ? (vars as Record<string, unknown>) : {} };
}

export function notificationText(
  n: NotificationLike,
  t: Translate = i18n.t.bind(i18n) as Translate,
  exists: (key: string) => boolean = (k) => i18n.exists(k),
): { title: string; message: string } {
  const fallback = { title: n.title || 'PLUME', message: n.message || '' };
  const params = readParams(n.params);
  if (!params) return fallback;
  const base = `notifications:templates.${params.key}`;
  if (!exists(`${base}.title`)) return fallback;
  const opts = { ...params.vars, interpolation: { escapeValue: false } };
  return { title: t(`${base}.title`, opts), message: t(`${base}.body`, opts) };
}
