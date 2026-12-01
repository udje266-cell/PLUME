/**
 * Initialisation i18next. Importé une seule fois depuis main.tsx, avant <App />.
 * Usage dans un composant : `const { t } = useTranslation('settings')` puis
 * `t('language.title')` ; pour le namespace partagé : `t('common:cancel')`.
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { buildResources, NAMESPACES } from './resources';
import {
  DEFAULT_LANGUAGE, applyDocumentLanguage, detectInitialLanguage, matchLanguage, persistLanguage,
  type AppLanguage,
} from './languages';

export * from './languages';

const initial = detectInitialLanguage();

void i18n.use(initReactI18next).init({
  resources: buildResources(),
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
