// Service worker of the Sklepoo panel: shows push notifications (new orders) and opens the panel page they point to.
// No offline caching: the panel always loads fresh from the server. Served with Cache-Control: no-cache (nginx).
'use strict';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

/** Only a page of this panel ("/sklep/…"); anything else, also "/\\host" that browsers read as another site, opens the start page. */
function panelPath(url) {
  if (typeof url !== 'string' || !url.startsWith('/')) return '/start';
  try {
    const target = new URL(url, self.location.origin);
    return target.origin === self.location.origin ? target.pathname + target.search + target.hash : '/start';
  } catch (e) {
    return '/start';
  }
}

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(self.registration.showNotification(data.title || 'Sklepoo', {
    body: data.body || '',
    tag: data.tag || undefined,
    icon: '/icon-192.png',
    lang: 'pl',
    data: { url: panelPath(data.url) },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(panelPath(event.notification.data && event.notification.data.url), self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
        await client.focus();
        return client.navigate ? client.navigate(target) : undefined;
      }
    }
    return self.clients.openWindow(target);
  })());
});
