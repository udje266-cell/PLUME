/*
 * PLUME — Service Worker (PWA)
 * - Notifications push (navigateur / iOS PWA / Android).
 * - Clic sur une notification → ouvre directement la conversation concernée,
 *   ou le chapitre (et le commentaire) pour un commentaire / nouveau chapitre.
 * - Cache LÉGER de la coquille pour un démarrage rapide hors-ligne / réseau lent.
 */

const CACHE = 'plume-shell-v5';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/app-icon.png', '/plume-icon.png'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      // Seulement les anciennes coquilles : les voix Piper (plume-piper-*) et
      // autres caches de l'app doivent survivre aux mises a jour du SW.
      await Promise.all(keys.filter((k) => k.startsWith('plume-shell-') && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

// Réseau d'abord pour la navigation (toujours frais), repli sur le cache hors-ligne.
// On NE touche PAS aux requêtes API ni aux modules JS hashés (toujours réseau).
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) return;
  // Telechargement de l'APK (redirection externe) : jamais intercepte ni mis en cache.
  if (url.pathname.startsWith('/telecharger/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          caches.open(CACHE).then((c) => c.put('/index.html', res.clone())).catch(() => {});
          return res;
        })
        .catch(() => caches.match('/index.html').then((r) => r || caches.match('/'))),
    );
    return;
  }

  // Modules JS / styles HASHÉS (immuables) : cache-first + mise en cache au vol.
  // Indispensable pour que l'app DÉMARRE hors-ligne (lecture des livres
  // téléchargés) : sinon index.html se chargeait mais ses /assets/* faisaient
  // 404 → page blanche.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res && res.ok) { const clone = res.clone(); caches.open(CACHE).then((c) => c.put(req, clone)).catch(() => {}); }
        return res;
      } catch {
        return (await caches.match(req)) || Response.error();
      }
    })());
    return;
  }

  // Icônes / manifeste : cache d'abord (rarement modifiés).
  if (SHELL.includes(url.pathname)) {
    event.respondWith(caches.match(req).then((r) => r || fetch(req)));
  }
});

// Réception d'une notification push (app fermée ou en arrière-plan).
self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { body: event.data && event.data.text ? event.data.text() : '' }; }

  const title = payload.title || 'PLUME';
  const options = {
    body: payload.body || '',
    icon: '/app-icon.png',
    badge: '/app-icon.png',
    tag: payload.tag || payload.conversationId || payload.groupId || payload.commentId || payload.chapterId || 'plume',
    renotify: true,
    data: {
      conversationId: payload.conversationId || '',
      groupId: payload.groupId || '',
      type: payload.type || '',
      storyId: payload.storyId || '',
      chapterId: payload.chapterId || '',
      commentId: payload.commentId || '',
      paragraphIndex: payload.paragraphIndex === 0 ? '0' : String(payload.paragraphIndex || ''),
      url: payload.url || '/',
    },
  };

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      // Met à jour le badge d'icône (nombre de non-lus) si fourni.
      if (typeof payload.unread === 'number' && self.registration.navigator && 'setAppBadge' in self.navigator) {
        try { payload.unread > 0 ? await self.navigator.setAppBadge(payload.unread) : await self.navigator.clearAppBadge(); } catch {}
      }
    })(),
  );
});

// Cible d'une notification -> parametres d'URL lus par l'app au demarrage
// (application fermee). Conversation, groupe, ou chapitre (+ commentaire).
function pushTargetQuery(data) {
  const q = new URLSearchParams();
  if (data.conversationId) q.set('pushChat', data.conversationId);
  else if (data.groupId) q.set('pushGroup', data.groupId);
  else if (data.storyId && data.chapterId) {
    q.set('pushStory', data.storyId);
    q.set('pushChapter', data.chapterId);
    if (data.commentId) q.set('pushComment', data.commentId);
    if (data.paragraphIndex !== '' && data.paragraphIndex !== undefined) q.set('pushPara', String(data.paragraphIndex));
  } else if (data.storyId) q.set('pushStory', data.storyId);
  return q.toString();
}

// Clic sur la notification → focalise / ouvre l'app sur la bonne cible.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const query = pushTargetQuery(data);
  const target = query ? '/?' + query : '/';

  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of all) {
        // Une fenêtre PLUME est déjà ouverte : on la focalise et on lui dit quoi ouvrir.
        client.postMessage({
          type: 'plume-open-chat',
          conversationId: data.conversationId || '',
          groupId: data.groupId || '',
          storyId: data.storyId || '',
          chapterId: data.chapterId || '',
          commentId: data.commentId || '',
          paragraphIndex: data.paragraphIndex || '',
        });
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    })(),
  );
});
