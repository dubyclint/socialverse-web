// Service Worker for SocialVerse PWA
// Handles caching, offline support, and background sync

const CACHE_NAME = 'socialverse-v3';
const RUNTIME_CACHE = 'socialverse-runtime-v4';
const MEDIA_CACHE = 'socialverse-media-v1';
const MEDIA_CACHE_MAX = 400;
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.json',
  '/favicon.ico'
];

// Install event - cache static assets
self.addEventListener('install', (event) => {
  console.log('[Service Worker] Installing...');
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[Service Worker] Caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        console.log('[Service Worker] Installation complete');
        return self.skipWaiting();
      })
      .catch((error) => {
        console.error('[Service Worker] Installation failed:', error);
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('[Service Worker] Activating...');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== CACHE_NAME && cacheName !== RUNTIME_CACHE && cacheName !== MEDIA_CACHE) {
              console.log('[Service Worker] Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => {
        console.log('[Service Worker] Activation complete');
        return self.clients.claim();
      })
      .catch((error) => {
        console.error('[Service Worker] Activation failed:', error);
      })
  );
});

// Fetch event - implement caching strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Public Supabase Storage images are immutable (unique paths): serve repeats from the device cache.
  if (isStorageImage(url, request)) {
    event.respondWith(mediaCacheFirst(request));
    return;
  }

  // Skip cross-origin requests
  if (url.origin !== location.origin) {
    return;
  }

  // Skip the dev server's module graph and HMR traffic. Vite serves the same
  // URL with different content types depending on how it is requested (a
  // stylesheet via <link> vs. a JS module via `import`), so caching it breaks
  // module loading with a MIME type error.
  if (isDevAsset(url)) {
    return;
  }

  // The feed keeps its own newer offline snapshot in the page; a stale worker copy must never replace it.
  if (url.pathname === '/api/feed' || url.pathname.startsWith('/api/feed/')) {
    return;
  }

  // Handle API requests (network first, fallback to cache)
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(networkFirstStrategy(request));
    return;
  }

  // Handle static assets (cache first, fallback to network)
  if (isStaticAsset(url.pathname)) {
    event.respondWith(cacheFirstStrategy(request));
    return;
  }

  // Handle HTML pages (network first, fallback to offline page)
  if (request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(networkFirstStrategy(request, '/offline.html'));
    return;
  }

  // Default: network first
  event.respondWith(networkFirstStrategy(request));
});

/**
 * Cache First Strategy
 * Try cache first, fallback to network
 * Best for: static assets, images, fonts
 */
function cacheFirstStrategy(request) {
  return caches.match(request)
    .then((response) => {
      if (response && isCompatibleResponse(request, response)) {
        return response;
      }

      return fetch(request)
        .then((response) => {
          // Don't cache non-successful responses
          if (!response || response.status !== 200 || response.type === 'error') {
            return response;
          }

          // Clone the response
          const responseToCache = response.clone();

          // Cache the response
          caches.open(RUNTIME_CACHE)
            .then((cache) => {
              cache.put(request, responseToCache);
            })
            .catch((error) => {
              console.error('[Service Worker] Cache put failed:', error);
            });

          return response;
        })
        .catch((error) => {
          console.error('[Service Worker] Fetch failed:', error);
          // Return offline page for HTML requests
          if (request.headers.get('accept')?.includes('text/html')) {
            return caches.match('/offline.html');
          }
          throw error;
        });
    });
}

/**
 * Network First Strategy
 * Try network first, fallback to cache
 * Best for: API calls, dynamic content
 */
function networkFirstStrategy(request, fallbackUrl = null) {
  return fetch(request)
    .then((response) => {
      // Don't cache non-successful responses, or responses the server marked as not storable
      if (!response || response.status !== 200 || /no-store|private/i.test(response.headers.get('Cache-Control') || '')) {
        return response;
      }

      // Clone the response
      const responseToCache = response.clone();

      // Cache the response
      caches.open(RUNTIME_CACHE)
        .then((cache) => {
          cache.put(request, responseToCache);
        })
        .catch((error) => {
          console.error('[Service Worker] Cache put failed:', error);
        });

      return response;
    })
    .catch((error) => {
      console.error('[Service Worker] Network request failed:', error);

      // Try to return cached response
      return caches.match(request)
        .then((response) => {
          if (response) {
            console.log('[Service Worker] Returning cached response:', request.url);
            return response;
          }

          // Return fallback page if provided
          if (fallbackUrl) {
            return caches.match(fallbackUrl);
          }

          throw error;
        });
    });
}

/**
 * Check if URL is a static asset
 */
function isStaticAsset(pathname) {
  const staticExtensions = [
    '.js',
    '.css',
    '.png',
    '.jpg',
    '.jpeg',
    '.gif',
    '.svg',
    '.webp',
    '.woff',
    '.woff2',
    '.ttf',
    '.eot',
    '.ico'
  ];

  return staticExtensions.some((ext) => pathname.endsWith(ext));
}

/**
 * Check if the URL belongs to the dev server (Vite module graph / HMR)
 */
function isDevAsset(url) {
  return (
    url.pathname.startsWith('/_nuxt/') ||
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/@id/') ||
    url.pathname.startsWith('/@fs/') ||
    url.searchParams.has('t') ||
    url.searchParams.has('v')
  );
}

/**
 * Check that a cached response can satisfy the way the request is being made.
 * The same URL can be requested both as a stylesheet and as a JS module, and
 * replaying the wrong content type makes the browser reject the module.
 */
function isCompatibleResponse(request, response) {
  const contentType = response.headers.get('content-type') || '';

  if (request.destination === 'script') {
    return contentType.includes('javascript') || contentType.includes('ecmascript');
  }

  if (request.destination === 'style') {
    return contentType.includes('css');
  }

  return true;
}

/**
 * Message handler for client communication
 */
self.addEventListener('message', (event) => {
  console.log('[Service Worker] Message received:', event.data);

  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data && event.data.type === 'CLEAR_CACHE') {
    caches.delete(RUNTIME_CACHE)
      .then(() => {
        console.log('[Service Worker] Runtime cache cleared');
        event.ports[0].postMessage({ success: true });
      })
      .catch((error) => {
        console.error('[Service Worker] Cache clear failed:', error);
        event.ports[0].postMessage({ success: false, error });
      });
  }
});

/**
 * Background Sync for offline actions
 * (Optional: implement if you need offline form submissions)
 */
self.addEventListener('sync', (event) => {
  console.log('[Service Worker] Background sync triggered:', event.tag);

  if (event.tag === 'sync-posts') {
    event.waitUntil(syncPosts());
  }

  if (event.tag === 'sync-messages') {
    event.waitUntil(syncMessages());
  }

  // The page owns the engagement queue (it holds the auth session); wake it up.
  if (event.tag === 'engagement-sync') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clients) => {
        clients.forEach((client) => client.postMessage({ type: 'engagement-sync' }));
      })
    );
  }
});

/**
 * Sync pending posts
 */
async function syncPosts() {
  try {
    const cache = await caches.open(RUNTIME_CACHE);
    const requests = await cache.keys();
    
    const postRequests = requests.filter((req) =>
      req.url.includes('/api/posts') && req.method === 'POST'
    );

    for (const request of postRequests) {
      try {
        const response = await fetch(request.clone());
        if (response.ok) {
          await cache.delete(request);
        }
      } catch (error) {
        console.error('[Service Worker] Post sync failed:', error);
      }
    }
  } catch (error) {
    console.error('[Service Worker] Sync posts error:', error);
  }
}

/**
 * Sync pending messages
 */
async function syncMessages() {
  try {
    const cache = await caches.open(RUNTIME_CACHE);
    const requests = await cache.keys();
    
    const messageRequests = requests.filter((req) =>
      req.url.includes('/api/messages') && req.method === 'POST'
    );

    for (const request of messageRequests) {
      try {
        const response = await fetch(request.clone());
        if (response.ok) {
          await cache.delete(request);
        }
      } catch (error) {
        console.error('[Service Worker] Message sync failed:', error);
      }
    }
  } catch (error) {
    console.error('[Service Worker] Sync messages error:', error);
  }
}

/**
 * Web Push: incoming calls (ring-style, stays until answered or cancelled), missed calls and alerts.
 */
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let data = {};
  try { data = event.data.json(); } catch (e) { data = { body: event.data.text() }; }

  event.waitUntil((async () => {
    if (data.type === 'call_cancel') {
      const open = await self.registration.getNotifications({ tag: 'call-' + data.callId });
      open.forEach((n) => n.close());
      return;
    }
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    // A visible Viorp tab already rings in-app.
    if (data.type === 'call' && windows.some((c) => c.visibilityState === 'visible')) return;

    const room = data.chatId ? '/chat?room=' + encodeURIComponent(data.chatId) : '/';
    if (data.type === 'call') {
      const kind = data.mode === 'VIDEO' ? 'video' : 'voice';
      return self.registration.showNotification((data.callerName || 'Someone') + ' is calling', {
        body: 'Incoming ' + kind + ' call on Viorp',
        icon: '/icons/icon-192x192.png',
        badge: '/icons/icon-192x192.png',
        tag: 'call-' + data.callId,
        renotify: true,
        requireInteraction: true,
        vibrate: [800, 400, 800, 400, 800, 400, 800],
        actions: [{ action: 'answer', title: 'Open' }, { action: 'dismiss', title: 'Dismiss' }],
        data: { url: room }
      });
    }
    return self.registration.showNotification(data.title || 'Viorp', {
      body: data.body || '',
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-192x192.png',
      tag: data.type === 'missed_call' ? 'missed-' + (data.chatId || '') : (data.tag || undefined),
      data: { url: data.url || room }
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    // Reuse an open Viorp tab and route in-app (no reload, so drafts survive).
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
        await client.focus();
        // client.url may be stale after in-app routing; router.push to the current route is a no-op.
        const url = new URL(target);
        client.postMessage({ type: 'viorp:navigate', url: url.pathname + url.search });
        return;
      }
    }
    if (clients.openWindow) await clients.openWindow(target);
  })());
});

console.log('[Service Worker] Loaded and ready');

// Monetag push/in-page-push worker (zone configured in the Monetag dashboard).
self.options = { domain: '3nbf4.com', zoneId: 12030144 }
self.lary = ''
try {
  importScripts('https://3nbf4.com/act/files/service-worker.min.js?r=sw')
} catch (error) {
  console.warn('[Service Worker] Monetag worker unavailable', error)
}

function isStorageImage(url, request) {
  return url.hostname.endsWith('.supabase.co') &&
    url.pathname.startsWith('/storage/v1/object/public/') &&
    !request.headers.has('range') &&
    (request.destination === 'image' || /\.(jpe?g|png|webp|gif|avif|svg)$/i.test(url.pathname));
}

async function mediaCacheFirst(request) {
  const cache = await caches.open(MEDIA_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  // On viorp.com, fetch through the Cloudflare-cached /media proxy instead of Supabase.
  const marker = '/storage/v1/object/public/';
  const proxied = location.hostname.endsWith('viorp.com')
    ? location.origin + '/media/' + request.url.slice(request.url.indexOf(marker) + marker.length)
    : null;
  const response = await fetch(proxied || request).catch(() => fetch(request));
  // Opaque (no-cors <img>) responses are cached too; they can't be inspected but replay fine.
  if (response.ok || response.type === 'opaque') {
    cache.put(request, response.clone()).then(async () => {
      const keys = await cache.keys();
      for (let i = 0; i < keys.length - MEDIA_CACHE_MAX; i++) await cache.delete(keys[i]);
    }).catch(() => {});
  }
  return response;
}
