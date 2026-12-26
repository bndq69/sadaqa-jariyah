// Sadaqah Jariyah — Minimal Notification Service Worker
// Privacy-safe: push stays empty (zero PII sent through push gateways).
// Reads the locally stored dashboard path from Cache API so notificationclick opens the right screen.

var PUSH_META_CACHE = 'sj-push-meta-v1';
var PUSH_TARGET_KEY = '/__sj_push_target';

function readTargetPath() {
  if (typeof caches === 'undefined') return Promise.resolve('/');
  return caches
    .open(PUSH_META_CACHE)
    .then(function (cache) {
      return cache.match(PUSH_TARGET_KEY);
    })
    .then(function (res) {
      if (!res) return '/';
      return res.text().then(function (text) {
        var clean = (text || '').trim();
        return clean && clean.charAt(0) === '/' && clean.indexOf('//') !== 0 ? clean : '/';
      });
    })
    .catch(function () {
      return '/';
    });
}

self.addEventListener('push', function (event) {
  event.waitUntil(
    readTargetPath().then(function (targetPath) {
      return self.registration.showNotification('صدقة جارية', {
        body: 'يوجد تفاعل أو تحديث جديد بانتظارك في لوحة المتابعة.',
        icon: '/favicon.svg',
        badge: '/favicon.svg',
        dir: 'rtl',
        lang: 'ar',
        tag: 'sadaqa-jariyah-update',
        renotify: true,
        data: { url: targetPath },
      });
    }),
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var rawUrl = (event.notification.data && event.notification.data.url) || '';
  var resolveTarget =
    rawUrl && rawUrl.charAt(0) === '/' && rawUrl.indexOf('//') !== 0
      ? Promise.resolve(rawUrl)
      : readTargetPath();

  event.waitUntil(
    resolveTarget.then(function (targetPath) {
      var targetUrl = new URL(targetPath, self.location.origin).href;
      return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clients) {
        var sameOriginClient = null;
        for (var i = 0; i < clients.length; i++) {
          var client = clients[i];
          var clientUrl;
          try {
            clientUrl = new URL(client.url);
          } catch (e) {
            continue;
          }
          if (clientUrl.origin !== self.location.origin) continue;
          if (clientUrl.pathname === targetPath && 'focus' in client) {
            return client.focus();
          }
          if (!sameOriginClient) sameOriginClient = client;
        }
        if (sameOriginClient && 'navigate' in sameOriginClient && 'focus' in sameOriginClient) {
          return sameOriginClient.navigate(targetUrl).then(function (navigated) {
            return navigated ? navigated.focus() : sameOriginClient.focus();
          });
        }
        if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
      });
    }),
  );
});
