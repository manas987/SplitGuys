// Offline app shell. Data never comes from here: it lives in the persisted query cache, and /api is never cached.
// Hashed build assets: cache-first (immutable). Everything else same-origin: network-first, last good copy offline.
const CACHE = "splitguys-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())),
);

const keep = (req, res) => {
  if (res.ok && res.type === "basic") {
    const copy = res.clone();
    void caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
};

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.match(req).then((hit) => hit ?? fetch(req).then((r) => keep(req, r))));
    return;
  }
  e.respondWith(
    fetch(req)
      .then((r) => keep(req, r))
      .catch(async () => (await caches.match(req)) ?? (req.mode === "navigate" && (await caches.match("/dashboard"))) ?? Response.error()),
  );
});
