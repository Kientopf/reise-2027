/* Service Worker — Privater Reiseplaner (Offline-First PWA) */
const CACHE_APP = "reise2027-enc-app-v3";
const CACHE_TILES = "reise2027-tiles-v2";
const APP_SHELL = [
  "./",
  "./index.html",
  "./app.enc.json",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_APP)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_APP && k !== CACHE_TILES)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.endsWith("/tiles.js")) {
    event.respondWith(
      caches.open(CACHE_TILES).then(async (cache) => {
        const cached = (await cache.match(req)) || (await cache.match("./tiles.js"));
        if (cached) return cached;
        const resp = await fetch(req);
        if (resp && resp.ok) cache.put(req, resp.clone());
        return resp;
      })
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_APP).then((c) => c.put("./index.html", copy));
          }
          return resp;
        })
        .catch(() => caches.match("./index.html").then((r) => r || caches.match("./")))
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE_APP).then((c) => c.put(req, copy));
        }
        return resp;
      })
      .catch(() => caches.match(req))
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "CACHE_TILES") return;
  const reply = (msg) => {
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage(msg);
    } else if (event.source) {
      event.source.postMessage(msg);
    }
  };
  event.waitUntil(
    caches.open(CACHE_TILES).then(async (cache) => {
      try {
        const existing = await cache.match("./tiles.js");
        if (existing) {
          reply({ ok: true, status: "cached" });
          return;
        }
        const resp = await fetch("./tiles.js", { cache: "no-cache" });
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        await cache.put("./tiles.js", resp.clone());
        reply({ ok: true, status: "downloaded" });
      } catch (err) {
        reply({ ok: false, error: String(err) });
      }
    })
  );
});
