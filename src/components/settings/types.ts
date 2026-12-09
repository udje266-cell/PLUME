/**
 * Contexte partagé entre ProfileView (propriétaire de l'état historique des
 * réglages : formulaires, handlers d'API, toasts) et les sous-pages de
 * Paramètres. Typé de façon lâche volontairement : les sections reprennent à
 * l'identique l'ancien JSX ; ProfileView reste la source de vérité typée.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type LegacySettingsCtx = Record<string, any>;

export type SettingsSectionId =
  | 'account'
  | 'public-profile'
  | 'privacy'
  | 'rewards'
  | 'notifications'
  | 'reading'
  | 'write'
  | 'appearance'
  | 'language'
  | 'data'
  | 'help'
  | 'terms'
  | 'privacy-policy'
  | 'about';

export type ThemeMode = 'light' | 'dark' | 'system';

export const SETTINGS_SECTION_IDS: readonly SettingsSectionId[] = [
  'account', 'public-profile', 'privacy', 'rewards', 'notifications', 'reading', 'write', 'appearance',
  'language', 'data', 'help', 'terms', 'privacy-policy', 'about',
];
