/**
 * Invitation a activer les notifications (web / PWA). Decide s'il faut
 * l'afficher, sans harceler : une reponse est retenue sur cet appareil.
 *  - « Activer » (accepte ou refuse par le navigateur) : plus jamais ;
 *  - « Plus tard » / fermeture : de nouveau dans 14 jours ;
 *  - iPhone hors ecran d'accueil : mode d'emploi, puis meme regle.
 * Les comptes existants la voient aussi : rien ne depend de la date d'inscription.
 */

export const NOTIF_PROMPT_KEY = 'plume_notif_prompt';
export const NOTIF_PROMPT_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

export type NotifPromptAnswer = 'enabled' | 'blocked' | 'later';
export interface NotifPromptRecord { answer: NotifPromptAnswer; at: number }
export type NotifPromptMode = 'none' | 'ask' | 'ios-install';

export interface NotifPromptEnv {
  native: boolean;
  ios: boolean;
  standalone: boolean;
  /** API Notification + PushManager disponibles dans ce navigateur. */
  pushSupported: boolean;
  permission: NotificationPermission | 'unsupported';
  record: NotifPromptRecord | null;
  now: number;
}

export function parseNotifPromptRecord(raw: string | null): NotifPromptRecord | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (v && (v.answer === 'enabled' || v.answer === 'blocked' || v.answer === 'later') && typeof v.at === 'number') return v;
  } catch { /* valeur illisible : comme absente */ }
  return null;
}

export function notifPromptMode(env: NotifPromptEnv): NotifPromptMode {
  if (env.native) return 'none'; // l'APK demande deja l'autorisation au systeme
  if (env.permission === 'granted' || env.permission === 'denied') return 'none';
  const r = env.record;
  if (r && (r.answer === 'enabled' || r.answer === 'blocked')) return 'none';
  if (r && r.answer === 'later' && env.now - r.at < NOTIF_PROMPT_SNOOZE_MS) return 'none';
  // iPhone / iPad : notifications seulement depuis l'icone de l'ecran d'accueil.
  if (env.ios && !env.standalone) return 'ios-install';
  if (!env.pushSupported || env.permission === 'unsupported') return 'none';
  return 'ask';
}
