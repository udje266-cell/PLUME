import type { Resource } from 'i18next';
import { SUPPORTED_LANGUAGES } from './languages';

/**
 * Chargement STATIQUE (eager) de src/locales/<lang>/<namespace>.json :
 * tout est embarqué dans le bundle, donc disponible hors ligne dans l'APK.
 */
// Cote serveur (Node, bundle esbuild), import.meta.glob n'existe pas : on lit
// alors les JSON sur le disque, pour que le serveur demarre et garde les textes.
function loadModules(): Record<string, Record<string, unknown>> {
  // Vite remplace l'appel import.meta.glob a la compilation (navigateur, APK, tests) ;
  // sous Node seul (serveur), import.meta.env n'existe pas et l'appel n'est pas execute.
  if ((import.meta as { env?: unknown }).env) {
    return import.meta.glob<Record<string, unknown>>('../locales/*/*.json', { eager: true, import: 'default' });
  }
  return loadFromDisk();
}

function loadFromDisk(): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('node:fs') as typeof import('node:fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('node:path') as typeof import('node:path');
    const root = path.join(process.cwd(), 'src', 'locales');
    for (const lang of fs.readdirSync(root)) {
      const dir = path.join(root, lang);
      if (!fs.statSync(dir).isDirectory()) continue;
      for (const file of fs.readdirSync(dir)) {
        if (!file.endsWith('.json')) continue;
        out[`../locales/${lang}/${file}`] = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      }
    }
  } catch {
    // Pas de systeme de fichiers : textes absents, les cles par defaut s'affichent.
  }
  return out;
}

const modules = loadModules();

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
