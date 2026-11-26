/**
 * SATRIA Service Worker
 * Progressive Web App - Offline Support
 */
const CACHE_NAME = 'satria-v2.4.5';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.json',
  '/css/variables.css',
  '/css/base.css',
  '/css/components.css',
  '/css/auth.css',
  '/css/dashboard.css',
  '/js/config.js',
'/js/icons.js',
  '/js/utils.js',
  '/js/supabase-client.js',
  '/js/branding.js',
  '/js/webauthn.js',
  '/js/auth.js',
  '/js/geofencing.js',
  '/js/map.js',
  '/js/camera.js',
  '/js/offline-punch.js',
  '/js/holiday.js',
  '/js/punch.js',
'/js/leave.js',
  '/js/teacher-dashboard.js',
  '/js/notifications.js',
  '/js/device.js',
'/js/location-tracker.js',
'/js/teacher-shell.js',
  '/js/reports.js',
  '/js/admin.js',
  '/vendor/supabase.js',
'/vendor/leaflet.js',
'/vendor/leaflet.css',
'/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/pages/teacher/dashboard.html',
  '/pages/teacher/profile.html',
'/pages/teacher/notifications.html',
'/pages/teacher/history.html',
  '/pages/admin/dashboard.html'
];

const NETWORK_TIMEOUT_MS = 4000;

// Rangkaian yang tersangkut (Wi-Fi tanpa internet) tidak boleh menahan aplikasi daripada dimuat dari cache.
function fetchWithTimeout(request, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Network timeout')), ms);
    fetch(request).then(
      (response) => { clearTimeout(timer); resolve(response); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
      STATIC_ASSETS.map((asset) =>
        cache.add(asset).catch((err) => {
          console.warn('Cache asset failed:', asset, err);
          return null;
        })
      )
    ))
      .then(() => self.skipWaiting())
      .catch((err) => console.warn('Cache install partial fail:', err))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and external API calls
  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin && !url.hostname.includes('tile.openstreetmap.org')) {
    return;
  }

  // Network-first for dynamic manifest
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request)
        .then((response) => response)
        .catch(() => caches.match('/manifest.json'))
    );
    return;
  }

  // Network-first for API/Supabase
  if (url.hostname.includes('supabase')) return;

  const isAppCode = /\.(js|css|html)$/.test(url.pathname) || url.pathname === '/';

  // Network-first for app code so updates reach users quickly
  if (isAppCode) {
    event.respondWith(
      fetchWithTimeout(request, NETWORK_TIMEOUT_MS)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('/offline.html')))
    );
    return;
  }

  // Cache-first for icons and other static assets
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached || caches.match('/offline.html'));

      return cached || fetchPromise;
    })
  );
});

self.addEventListener('push', (event) => {
  const data = event.data?.json() || {};
  event.waitUntil(
    self.registration.showNotification(data.title || 'SATRIA', {
      body: data.body || 'Notifikasi baru',
      icon: '/assets/icons/icon-192.png',
      badge: '/assets/icons/icon-192.png',
      vibrate: [200, 100, 200]
    })
  );
});
