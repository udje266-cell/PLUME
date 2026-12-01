import type { Resource } from 'i18next';
import { SUPPORTED_LANGUAGES } from './languages';

/**
 * Chargement STATIQUE (eager) de src/locales/<lang>/<namespace>.json :
 * tout est embarqué dans le bundle, donc disponible hors ligne dans l'APK.
 */
const modules = import.meta.glob<Record<string, unknown>>('../locales/*/*.json', { eager: true, import: 'default' });

export function buildResources(): Resource {
  const resources: Resource = {};
  for (const lang of SUPPORTED_LANGUAGES) resources[lang] = {};
  for (const [path, content] of Object.entries(modules)) {
    const match = path.match(/locales\/([^/]+)\/([^/]+)\.json$/);
    if (!match) continue;
    const [, lang, ns] = match;
    if (!resources[lang]) continue;
    resources[lang] = { ...resources[lang], [ns]: content };
  }
  return resources;
}

export const NAMESPACES: string[] = Array.from(
  new Set(Object.keys(modules).map((p) => p.replace(/^.*\/([^/]+)\.json$/, '$1'))),
);
