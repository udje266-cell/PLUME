import type { BackendModule, ReadCallback, Resource, ResourceLanguage } from 'i18next';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from './languages';

/**
 * Textes de src/locales/<lang>/<namespace>.json.
 *
 * Navigateur / APK : seule la langue de REPLI (fr) est dans le bundle initial ;
 * chaque autre langue est un morceau séparé (« locale-<lang> », voir
 * vite.config.ts), toujours embarqué dans l'APK donc disponible hors ligne,
 * chargé à la demande (langue active au démarrage, ou changement de langue).
 *
 * Node (serveur, bundle esbuild) : import.meta.glob n'existe pas, on lit tous
 * les JSON sur le disque, de façon synchrone.
 */
type Modules = Record<string, Record<string, unknown>>;
type LazyModules = Record<string, () => Promise<Record<string, unknown>>>;

const isVite = !!(import.meta as { env?: unknown }).env;

function eagerFallback(): Modules {
  // Vite remplace l'appel à la compilation ; sous Node seul il n'est pas exécuté.
  return import.meta.glob<Record<string, unknown>>('../locales/fr/*.json', { eager: true, import: 'default' });
}

function lazyOthers(): LazyModules {
  return import.meta.glob<Record<string, unknown>>(['../locales/*/*.json', '!../locales/fr/*.json'], { import: 'default' });
}

function loadFromDisk(): Modules {
  const out: Modules = {};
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
    // Pas de système de fichiers : textes absents, les clés par défaut s'affichent.
  }
  return out;
}

const PATH_RE = /locales\/([^/]+)\/([^/]+)\.json$/;
const parsePath = (p: string): { lang: string; ns: string } | null => {
  const m = p.match(PATH_RE);
  return m ? { lang: m[1], ns: m[2] } : null;
};

const staticModules: Modules = isVite ? eagerFallback() : loadFromDisk();
const lazyModules: LazyModules = isVite ? lazyOthers() : {};

/** Ressources disponibles immédiatement (fr en navigateur, tout côté serveur). */
export function buildResources(): Resource {
  const resources: Resource = {};
  for (const [path, content] of Object.entries(staticModules)) {
    const parsed = parsePath(path);
    if (!parsed || !(SUPPORTED_LANGUAGES as readonly string[]).includes(parsed.lang)) continue;
    resources[parsed.lang] = { ...(resources[parsed.lang] || {}), [parsed.ns]: content };
  }
  return resources;
}

export const NAMESPACES: string[] = Array.from(
  new Set(Object.keys(staticModules).map((p) => parsePath(p)?.ns).filter((ns): ns is string => !!ns)),
);

/** Vrai si la langue est déjà dans le bundle initial (aucun chargement). */
export function isBundledLanguage(lang: string): boolean {
  return !isVite || lang === DEFAULT_LANGUAGE;
}

const languageLoads = new Map<string, Promise<ResourceLanguage>>();

/** Charge (une seule fois) tous les namespaces d'une langue. */
export function loadLanguage(lang: string): Promise<ResourceLanguage> {
  const cached = languageLoads.get(lang);
  if (cached) return cached;
  const entries = Object.entries(lazyModules).filter(([p]) => parsePath(p)?.lang === lang);
  const promise = Promise.all(entries.map(async ([p, load]) => [parsePath(p)!.ns, await load()] as const))
    .then((pairs) => Object.fromEntries(pairs) as ResourceLanguage);
  promise.catch(() => languageLoads.delete(lang)); // nouvel essai possible
  languageLoads.set(lang, promise);
  return promise;
}

/** Backend i18next : fournit les langues non embarquées dans le bundle initial. */
export const lazyLocaleBackend: BackendModule = {
  type: 'backend',
  init: () => { /* rien à configurer */ },
  read(language: string, namespace: string, callback: ReadCallback) {
    if (isBundledLanguage(language)) {
      const ns = buildResources()[language]?.[namespace];
      callback(null, (ns as Record<string, unknown>) || {});
      return;
    }
    loadLanguage(language)
      .then((res) => callback(null, (res[namespace] as Record<string, unknown>) || {}))
      .catch((err) => callback(err, false));
  },
};
