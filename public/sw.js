const CACHE_NAME = "hostelhub-static-v1";
const PRECACHE_URLS = [
  "/manifest.json",
  "/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

const OFFLINE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Offline — HostelHub</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0A0C12; color: #F4F1EC; font-family: system-ui, -apple-system, sans-serif; padding: 24px; text-align: center; }
    main { max-width: 400px; }
    h1 { font-size: 28px; margin: 0 0 8px; }
    p { color: #A6A9B3; line-height: 1.5; margin: 0 0 20px; }
    a, button { display: inline-block; padding: 12px 20px; border-radius: 8px; background: #F2B872; color: #1A1208; font-weight: 600; text-decoration: none; border: 0; font-size: 16px; cursor: pointer; }
  </style>
</head>
<body>
  <main>
    <h1>You are offline</h1>
    <p>HostelHub needs an internet connection for live hostel data, outpass QR scans, and SOS alerts. In an emergency, call 112 directly.</p>
    <button onclick="location.reload()">Try again</button>
  </main>
</body>
</html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API responses or Next.js dev HMR / dynamic RSC payloads
  if (url.pathname.startsWith("/api/")) return;

  // Safe static assets only (icons, manifest, landing media)
  const isCacheableStatic =
    url.pathname === "/manifest.json" ||
    url.pathname === "/icon.svg" ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/landing/");

  if (isCacheableStatic) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const fetched = fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || fetched;
      })
    );
    return;
  }

  // Navigation requests: network-first (never serve stale authenticated HTML),
  // offline fallback page only if network fails completely.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response(OFFLINE_HTML, {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          })
      )
    );
  }
});

self.addEventListener("push", (event) => {
  let data = { title: "HostelHub", body: "You have a new notification", link: "/" };
  try {
    if (event.data) {
      data = { ...data, ...event.data.json() };
    }
  } catch {
    if (event.data) data.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { link: data.link || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.link || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
