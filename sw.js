// Service Worker - Offline support, push notifications, background sync
const CACHE_NAME = 'chatterx-v1';
const urlsToCache = [
    '/',
    '/index.html',
    '/css/main.css',
    '/css/animations.css',
    '/css/responsive.css',
    '/js/crypto.js',
    '/js/firebase-config.js',
    '/js/storage.js',
    '/js/ui.js',
    '/js/chat.js',
    '/js/media.js',
    '/js/notifications.js'
];

// Install event
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(urlsToCache).catch(err => {
                console.log('Cache addAll error:', err);
            });
        })
    );
    self.skipWaiting();
});

// Activate event
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
    self.clients.claim();
});

// Fetch event - Network first, fallback to cache
self.addEventListener('fetch', (event) => {
    const { request } = event;

    // Skip cross-origin requests
    if (!request.url.startsWith(self.location.origin)) {
        return;
    }

    event.respondWith(
        fetch(request)
            .then((response) => {
                // Cache successful responses
                if (response.status === 200) {
                    const responseClone = response.clone();
                    caches.open(CACHE_NAME).then((cache) => {
                        cache.put(request, responseClone);
                    });
                }
                return response;
            })
            .catch(() => {
                // Fallback to cache
                return caches.match(request)
                    .then((response) => response || new Response('Offline', { status: 503 }));
            })
    );
});

// Push event
self.addEventListener('push', (event) => {
    const data = event.data ? event.data.json() : {};
    const options = {
        body: data.body || 'New message',
        icon: '💬',
        badge: '💬',
        data: data
    };

    event.waitUntil(
        self.registration.showNotification('ChatterX', options)
    );
});

// Notification click
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            // Find if ChatterX window is already open
            for (let client of clientList) {
                if (client.url.includes('index.html')) {
                    client.focus();
                    client.postMessage({
                        type: 'NOTIFICATION_CLICK',
                        action: event.action,
                        data: event.notification.data
                    });
                    return;
                }
            }

            // Open new window if none found
            if (clients.openWindow) {
                return clients.openWindow('/');
            }
        })
    );
});

// Background sync for offline messages
self.addEventListener('sync', (event) => {
    if (event.tag === 'sync-messages') {
        event.waitUntil(
            // Trigger message sync
            clients.matchAll().then((clients) => {
                clients.forEach((client) => {
                    client.postMessage({
                        type: 'SYNC_MESSAGES'
                    });
                });
            })
        );
    }
});

// Message handling from app
self.addEventListener('message', (event) => {
    if (event.data.type === 'SHOW_NOTIFICATION') {
        const { title, options } = event.data;
        self.registration.showNotification(title, options);
    }

    if (event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});
