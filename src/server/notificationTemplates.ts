/**
 * Modèles de texte des notifications (in-app + push), partagés avec le client :
 * la source de vérité est `src/locales/<lang>/notifications.json` (namespace
 * `notifications`, clé `templates.<key>.title|body`). Importés statiquement pour
 * que le bundle serveur (esbuild) les embarque : l'image Docker ne contient pas
 * `src/locales`.
 */
import fr from '../locales/fr/notifications.json';
import en from '../locales/en/notifications.json';
import es from '../locales/es/notifications.json';
import pt from '../locales/pt/notifications.json';
import ar from '../locales/ar/notifications.json';
import de from '../locales/de/notifications.json';

export const NOTIFICATION_LOCALES = ['fr', 'en', 'es', 'pt', 'ar', 'de'] as const;
export type NotificationLocale = (typeof NOTIFICATION_LOCALES)[number];
export const DEFAULT_NOTIFICATION_LOCALE: NotificationLocale = 'fr';

export type NotificationTemplateKey = keyof typeof fr.templates;
export type NotificationVars = { [name: string]: string | number };

/** Contenu stocké dans `Notification.params`. */
export type NotificationParams = {
  key: NotificationTemplateKey;
  vars: NotificationVars;
};

interface TemplateFile { templates: Record<string, { title: string; body: string }> }

const TEMPLATES: Record<NotificationLocale, TemplateFile> = { fr, en, es, pt, ar, de };

export function isNotificationTemplateKey(value: unknown): value is NotificationTemplateKey {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(fr.templates, value);
}

/** « pt-BR,pt;q=0.9 » / « en_US » → langue prise en charge, sinon null. */
export function matchNotificationLocale(raw: unknown): NotificationLocale | null {
  if (typeof raw !== 'string' || !raw) return null;
  for (const part of raw.split(',')) {
    const base = part.trim().split(';')[0].toLowerCase().split(/[-_]/)[0];
    if ((NOTIFICATION_LOCALES as readonly string[]).includes(base)) return base as NotificationLocale;
  }
  return null;
}

function interpolate(template: string, vars: NotificationVars): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) =>
    vars[name] === undefined || vars[name] === null ? '' : String(vars[name]));
}

/** Rend titre + corps d'un modèle dans une langue (repli : français). */
export function renderNotification(
  key: NotificationTemplateKey,
  vars: NotificationVars,
  locale?: string | null,
): { title: string; body: string } {
  const lang = matchNotificationLocale(locale ?? '') ?? DEFAULT_NOTIFICATION_LOCALE;
  const tpl = TEMPLATES[lang].templates[key] ?? TEMPLATES.fr.templates[key];
  return { title: interpolate(tpl.title, vars), body: interpolate(tpl.body, vars) };
}

/**
 * Champs à fusionner dans `prisma.notification.create({ data })` : texte
 * français (repli pour les anciens clients) + `params` (traduction côté client).
 */
export function notificationContent(key: NotificationTemplateKey, vars: NotificationVars) {
  const { title, body } = renderNotification(key, vars, DEFAULT_NOTIFICATION_LOCALE);
  const params: NotificationParams = { key, vars };
  return { title, message: body, params };
}

/** Lit `params` d'une notification stockée ; null si absent ou invalide. */
export function readNotificationParams(raw: unknown): NotificationParams | null {
  if (!raw || typeof raw !== 'object') return null;
  const { key, vars } = raw as { key?: unknown; vars?: unknown };
  if (!isNotificationTemplateKey(key)) return null;
  const safeVars = vars && typeof vars === 'object' ? (vars as NotificationVars) : {};
  return { key, vars: safeVars };
}

/** Texte du push dans la langue du destinataire, repli sur le texte stocké. */
export function pushTextFor(
  notification: { title?: string | null; message?: string | null; params?: unknown },
  locale?: string | null,
): { title: string; body: string } {
  const params = readNotificationParams(notification.params);
  if (params) return renderNotification(params.key, params.vars, locale);
  return { title: notification.title || 'PLUME', body: notification.message || '' };
}
