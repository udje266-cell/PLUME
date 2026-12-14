/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Build MOBILE : retire de dist/ les animations lourdes que l'app native
 * telecharge a la demande (voir src/utils/cosmeticAsset.ts). Le serveur, lui,
 * les garde (build complet) et les sert.
 */
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs';

const src = readFileSync('src/utils/cosmeticAsset.ts', 'utf8');
const match = src.match(/REMOTE_COSMETIC_KEYS = \[([^\]]+)\]/);
if (!match) {
  console.error('[strip-remote-cosmetics] liste REMOTE_COSMETIC_KEYS introuvable');
  process.exit(1);
}
const keys = [...match[1].matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);
let removed = 0;
let bytes = 0;
for (const key of keys) {
  for (const [dir, prefix] of [['frames', 'frame'], ['banners', 'banner'], ['cards', 'card']]) {
    const file = `dist/cosmetics/${dir}/${prefix}_${key}.webp`;
    if (existsSync(file)) {
      bytes += statSync(file).size;
      rmSync(file);
      removed++;
    }
  }
}
console.log(`[strip-remote-cosmetics] ${removed} animations retirees de l'APK (${(bytes / 1e6).toFixed(1)} Mo), telechargees a la demande.`);
