// Shows notifications while the site is closed. It has no fetch handler: it never changes how
// pages load. The app stores the texts of the chosen language in this cache
// (src/features/notifications/model/devicePush.ts).
const TEXTS_CACHE = 'enit-push';
const TEXTS_URL = '/push-texts';

const readTexts = async () => {
  try {
    const stored = await (await caches.open(TEXTS_CACHE)).match(TEXTS_URL);
    return stored ? await stored.json() : {};
  } catch {
    return {};
  }
};

const fill = (text, params) => text.replace(/{{(\w+)}}/g, (_, name) => params?.[name] ?? '');

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {
    // Shown with the default title below: browsers require a notification for every push.
  }
  event.waitUntil(
    (async () => {
      const { events = {}, lang, dir } = await readTexts();
      const text = Object.hasOwn(events, data.key ?? '') ? events[data.key] : null;
      const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      pages.forEach((page) => page.postMessage({ type: 'notification' }));
      await self.registration.showNotification(text ? fill(text.title, data.params) : data.title || 'ENIT Connect', {
        body: text ? fill(text.message, data.params) : data.message || '',
        icon: '/icons/icon-192.png',
        tag: data.id,
        lang,
        dir,
        data: { link: data.link },
      });
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data?.link;
  // Pages of this app only: "//host" would leave it.
  const url = /^\/(?![/\\])/.test(link ?? '') ? link : '/';
  event.waitUntil(
    (async () => {
      const [page] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (!page) return self.clients.openWindow(url);
      await page.focus();
      page.postMessage({ type: 'open', url });
    })()
  );
});
