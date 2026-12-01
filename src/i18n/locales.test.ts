import { describe, expect, test } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE } from './languages';

const LOCALES_DIR = path.resolve(__dirname, '../locales');

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((acc, [key, value]) => {
    const full = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'string' ? { ...acc, [full]: value } : { ...acc, ...flatten(value, full) };
  }, {});
}

function load(lang: string, ns: string): Record<string, string> {
  return flatten(JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, lang, `${ns}.json`), 'utf8')) as Tree);
}

const placeholders = (s: string): string[] => (s.match(/\{\{\s*\w+\s*\}\}|<\/?\w+>/g) ?? []).sort();

const namespaces = fs.readdirSync(path.join(LOCALES_DIR, DEFAULT_LANGUAGE))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.replace(/\.json$/, ''));

describe('fichiers de traduction', () => {
  test('le français contient au moins le namespace « common »', () => {
    expect(namespaces).toContain('common');
  });

  test.each(SUPPORTED_LANGUAGES.filter((l) => l !== DEFAULT_LANGUAGE))(
    '%s a exactement les mêmes namespaces que le français',
    (lang) => {
      const files = fs.readdirSync(path.join(LOCALES_DIR, lang)).filter((f) => f.endsWith('.json')).sort();
      expect(files).toEqual(namespaces.map((ns) => `${ns}.json`).sort());
    },
  );

  for (const ns of namespaces) {
    const reference = load(DEFAULT_LANGUAGE, ns);
    test.each(SUPPORTED_LANGUAGES.filter((l) => l !== DEFAULT_LANGUAGE))(
      `${ns} : %s a exactement les mêmes clés que le français`,
      (lang) => {
        const target = load(lang, ns);
        expect(Object.keys(target).sort()).toEqual(Object.keys(reference).sort());
      },
    );
    test.each(SUPPORTED_LANGUAGES.filter((l) => l !== DEFAULT_LANGUAGE))(
      `${ns} : %s garde les mêmes variables {{…}} et balises <…>`,
      (lang) => {
        const target = load(lang, ns);
        for (const [key, value] of Object.entries(reference)) {
          if (value === '') continue; // clé volontairement vide en français
          expect({ key, ph: placeholders(target[key] ?? '') }).toEqual({ key, ph: placeholders(value) });
        }
      },
    );
  }
});
