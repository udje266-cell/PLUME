// Captures de la nouvelle interface PLUME sur le serveur de demo LOCAL (comptes fictifs).
// Usage : node tools/capture.mjs  (serveur http://127.0.0.1:3001, base plume_promo)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('/home/user/PLUME/package.json');
const jwt = require('jsonwebtoken');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const B = 'http://127.0.0.1:3001';
const OUT = new URL('../assets/screens/', import.meta.url).pathname;
const DEMO = '/home/user/PLUME/videos/plume-pub/assets/demo/';
const SECRET = process.env.JWT_SECRET || 'plume_secret_dev_change_later'; // secret de dev local uniquement
const tok = jwt.sign({ userId: 'demo-ines' }, SECRET, { expiresIn: '1h' });
const me = await (await fetch(B + '/api/auth/me', { headers: { Authorization: 'Bearer ' + tok } })).json();
const b = await chromium.launch();
const wait = (p, ms) => p.waitForTimeout(ms);

async function session({ lang = 'fr', dark = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1080 / 390, locale: lang });
  await ctx.route('**/promo-demo/**', async (r) => {
    const n = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop());
    try { await r.fulfill({ body: fs.readFileSync(DEMO + n), contentType: n.endsWith('svg') ? 'image/svg+xml' : 'image/png' }); } catch { await r.fulfill({ status: 404 }); }
  });
  await ctx.route('**/api/live-reading**', (r) => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await ctx.addCookies([{ name: 'plume_token', value: tok, url: B, httpOnly: true }]);
  await ctx.addInitScript((u) => {
    if (!sessionStorage.x) {
      sessionStorage.x = 1;
      localStorage.setItem('plume_current_user', JSON.stringify(u.user || u));
      localStorage.setItem('plume_is_logged_in', 'true');
      localStorage.setItem('plume_dark_mode', u.dark);
      localStorage.setItem('plume_lang', u.lang);
    }
  }, { ...me, dark: String(dark), lang });
  const p = await ctx.newPage();
  await p.goto(B, { waitUntil: 'networkidle' }); await wait(p, 3000);
  return { ctx, p };
}
const shot = (p, n, full = false) => p.screenshot({ path: OUT + n + '.png', fullPage: full });
const tryDo = async (label, fn) => { try { await fn(); } catch (e) { console.error('echec', label, e.message.split('\n')[0]); } };

// 1. Accueil dans les 6 langues
for (const lang of process.env.SKIP ? [] : ['fr', 'en', 'es', 'pt', 'de', 'ar']) {
  const { ctx, p } = await session({ lang });
  await shot(p, 'home-' + lang);
  await ctx.close();
}
// 2. Lecteur : reglages, themes, police
{
  const { ctx, p } = await session();
  await tryDo('scroll', async () => { await p.mouse.wheel(0, 700); await wait(p, 1200); await shot(p, 'home-scroll'); });
  await p.goto(B, { waitUntil: 'networkidle' }); await wait(p, 2500);
  await tryDo('detail', async () => { await p.getByRole('button', { name: /^Découvrir/ }).first().click(); await wait(p, 2500); });
  await tryDo('reader', async () => { await p.getByRole('button', { name: /Reprendre au chapitre|Commencer la lecture|Continuer la lecture/ }).first().click(); await wait(p, 3000); await shot(p, 'reader'); });
  await tryDo('reader-scroll', async () => { await p.mouse.wheel(0, 900); await wait(p, 1200); await shot(p, 'reader-scroll'); await p.mouse.wheel(0, -900); await wait(p, 800); });
  await tryDo('settings', async () => { await p.getByRole('button', { name: 'Réglages d’affichage' }).first().click(); await wait(p, 1200); await shot(p, 'reader-settings'); });
  const pick = async (n) => { await p.locator('[role=dialog] button').filter({ hasText: new RegExp('^Aa\\s*' + n + '$') }).first().click(); await wait(p, 900); };
  await tryDo('sepia', async () => { await pick('Sépia'); await pick('Playfair'); await shot(p, 'reader-settings-sepia'); await p.keyboard.press('Escape'); await wait(p, 900); await shot(p, 'reader-sepia'); });
  await tryDo('oled', async () => { await p.getByRole('button', { name: 'Réglages d’affichage' }).first().click(); await wait(p, 900); await pick('OLED'); await pick('Literata'); await p.keyboard.press('Escape'); await wait(p, 900); await shot(p, 'reader-oled'); });
  await tryDo('reset', async () => { await p.getByRole('button', { name: 'Réglages d’affichage' }).first().click(); await wait(p, 900); await pick('Clair'); await pick('PLUME'); });
  if (false) fs.writeFileSync('/tmp/claude-0/-home-user-PLUME/dc9ed7da-966b-58d7-bcfc-7a4263120ca4/scratchpad/btn.txt', (await p.locator('[role=dialog] button, [role=dialog] [role=radio]').evaluateAll(es => es.map(e => (e.getAttribute('aria-label')||'') + '=' + e.innerText.trim()))).join(' | '));
  await ctx.close();
}
// 3. Atelier, profil, messages
{
  const { ctx, p } = await session();
  await tryDo('write', async () => { await p.click('#nav-tab-write'); await wait(p, 2200); await shot(p, 'workshop'); });
  await tryDo('chapters', async () => { await p.getByRole('button', { name: /^Chapitres$/ }).first().click(); await wait(p, 2200); await shot(p, 'chapters'); });
  await tryDo('back', async () => { await p.click('#nav-tab-write'); await wait(p, 2000); });
  await tryDo('modify', async () => { await p.getByRole('button', { name: /^Modifier$/ }).first().click(); await wait(p, 2200); await shot(p, 'book-edit'); await p.mouse.wheel(0, 600); await wait(p, 900); await shot(p, 'book-edit-2'); });
  await tryDo('reload', async () => { await p.goto(B, { waitUntil: 'networkidle' }); await wait(p, 2500); });
  await tryDo('create', async () => { await p.click('#nav-tab-write'); await wait(p, 1800); await p.getByRole('button', { name: /Nouveau|Créer|^\+$/ }).first().click(); await wait(p, 2200); await shot(p, 'create'); });
  await tryDo('messages', async () => { await p.click('#nav-tab-messages'); await wait(p, 2000); await shot(p, 'messages'); });
  await tryDo('clubs', async () => { await p.getByRole('tab', { name: /Clubs/ }).first().click(); await wait(p, 1500); await shot(p, 'clubs'); });
  await tryDo('profile', async () => { await p.click('#nav-tab-profile'); await wait(p, 2500); await shot(p, 'profile'); });
  await tryDo('trophies', async () => { await p.getByText(/Tous mes trophées/).first().click(); await wait(p, 1500); await shot(p, 'trophies'); });
  await ctx.close();
}
// 4. Mode sombre
{
  const { ctx, p } = await session({ dark: true });
  await shot(p, 'home-dark');
  await ctx.close();
}
await b.close();
