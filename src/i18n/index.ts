/**
 * Initialisation i18next. Importé une seule fois depuis main.tsx, avant <App />.
 * Usage dans un composant : `const { t } = useTranslation('settings')` puis
 * `t('language.title')` ; pour le namespace partagé : `t('common:cancel')`.
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { buildResources, NAMESPACES, isBundledLanguage, lazyLocaleBackend } from './resources';
import {
  DEFAULT_LANGUAGE, applyDocumentLanguage, detectInitialLanguage, matchLanguage, persistLanguage,
  type AppLanguage,
} from './languages';

export * from './languages';

const initial = detectInitialLanguage();

// Langues hors bundle initial : chargées à la demande par le backend local
// (changeLanguage attend leur chargement). Côté serveur tout est déjà là.
if (!isBundledLanguage('en')) i18n.use(lazyLocaleBackend);

/** Résolu quand la langue active est prête (fr immédiat, autres : morceau local). */
export const i18nReady: Promise<unknown> = i18n.use(initReactI18next).init({
  resources: buildResources(),
  partialBundledLanguages: true,
  lng: initial,
  fallbackLng: DEFAULT_LANGUAGE,
  ns: NAMESPACES,
  defaultNS: 'common',
  interpolation: { escapeValue: false }, // React échappe déjà
  returnNull: false,
  react: { useSuspense: false },
});

applyDocumentLanguage(initial);
i18n.on('languageChanged', (lng) => {
  const lang = matchLanguage(lng) ?? DEFAULT_LANGUAGE;
  applyDocumentLanguage(lang);
});

/** Langue active, normalisée. */
export function getCurrentLanguage(): AppLanguage {
  return matchLanguage(i18n.resolvedLanguage || i18n.language) ?? DEFAULT_LANGUAGE;
}

/** Change la langue immédiatement (sans redémarrage) et la mémorise. */
export async function changeAppLanguage(lang: AppLanguage): Promise<void> {
  persistLanguage(lang);
  await i18n.changeLanguage(lang);
}

export default i18n;
