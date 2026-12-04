const SW_VERSION = 'gdl-sw-v1.0.0';
const IDB_NAME = 'gdl_sw_store';
const IDB_STORE = 'auth';

function openAuthDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getSwAuth() {
  try {
    const db = await openAuthDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get('credentials');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'Governo do Leão', body: event.data ? event.data.text() : 'Novo lembrete.' };
  }

  const title = data.title || 'Governo do Leão';
  const options = {
    body: data.body || 'Você tem uma ação programada.',
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: data.tag || ('gdl-schedule-' + (data.scheduleId || 'geral')),
    renotify: data.renotify !== false,
    requireInteraction: Boolean(data.requireInteraction),
    silent: data.soundEnabled === false,
    vibrate: data.soundEnabled === false ? undefined : [180, 90, 180],
    actions: Array.isArray(data.actions) ? data.actions : [],
    data: {
      scheduleId: data.scheduleId || null,
      area: data.area || 'tarefas',
      level: data.level || 1,
      snoozeCount: data.snoozeCount || 0,
      url: '/'
    }
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: 'GDL_PUSH_RECEIVED', payload: data });
        });
      })
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  const notif = event.notification;
  const action = event.action || 'iniciar';
  const data = notif.data || {};
  notif.close();

  const handleAction = async () => {
    const auth = await getSwAuth();
    if (data.scheduleId && auth && auth.deviceToken && auth.apiBase && !String(data.scheduleId).startsWith('teste_')) {
      const apiAction = ['iniciar', 'concluir', 'adiar', 'cancelar'].includes(action) ? action : 'iniciar';
      try {
        await fetch(`${auth.apiBase}/api/schedules/${encodeURIComponent(data.scheduleId)}/interact`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Device-Token': auth.deviceToken
          },
          body: JSON.stringify({ action: apiAction })
        });
      } catch (e) {
        // Offline fallback: open app so user sees pending sync
      }
    }

    if (action === 'concluir' || action === 'adiar') {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clients.forEach((c) => c.postMessage({ type: 'GDL_REFRESH_SCHEDULES' }));
      return;
    }

    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      if ('focus' in client) {
        await client.focus();
        client.postMessage({ type: 'GDL_OPEN_AREA', area: data.area || 'tarefas', scheduleId: data.scheduleId });
        return;
      }
    }
    if (self.clients.openWindow) {
      await self.clients.openWindow('/#area=' + encodeURIComponent(data.area || 'tarefas'));
    }
  };

  event.waitUntil(handleAction());
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    const auth = await getSwAuth();
    if (!auth || !auth.deviceToken || !auth.apiBase || !auth.vapidPublicKey) return;
    function urlBase64ToUint8Array(base64String) {
      const padding = '='.repeat((4 - base64String.length % 4) % 4);
      const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
      const rawData = atob(base64);
      const out = new Uint8Array(rawData.length);
      for (let i = 0; i < rawData.length; ++i) out[i] = rawData.charCodeAt(i);
      return out;
    }
    try {
      const appKey = (event.oldSubscription && event.oldSubscription.options && event.oldSubscription.options.applicationServerKey)
        ? event.oldSubscription.options.applicationServerKey
        : urlBase64ToUint8Array(auth.vapidPublicKey);
      const newSub = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appKey
      });
      await fetch(`${auth.apiBase}/api/push/subscribe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Device-Token': auth.deviceToken
        },
        body: JSON.stringify({
          endpoint: newSub.endpoint,
          keys: {
            p256dh: newSub.toJSON().keys.p256dh,
            auth: newSub.toJSON().keys.auth
          },
          userAgent: 'sw-resubscribe'
        })
      });
    } catch (e) {}
  })());
});
