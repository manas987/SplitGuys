// Offline app shell. Data never comes from here: it lives in the persisted query cache, and /api is never cached.
// Hashed build assets: cache-first (immutable). Everything else same-origin: network-first, last good copy offline.
const CACHE = "splitguys-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())),
);

// Hashed chunks pile up across deploys (the cache name never changes): keep the newest MAX entries (hunt #38).
const MAX = 200;
const keep = (req, res) => {
  if (res.ok && res.type === "basic") {
    const copy = res.clone();
    void caches.open(CACHE).then(async (c) => {
      await c.put(req, copy);
      const ks = await c.keys();
      await Promise.all(ks.slice(0, Math.max(0, ks.length - MAX)).map((k) => c.delete(k)));
    });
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
      // Offline on a page never cached: go to the dashboard (a redirect, so the URL matches the page; serving the
      // dashboard under another URL confused the client router, hunt #38).
      .catch(async () => {
        const hit = await caches.match(req);
        if (hit) return hit;
        const shell = req.mode === "navigate" && url.pathname !== "/dashboard" && (await caches.match("/dashboard"));
        return shell ? Response.redirect("/dashboard", 302) : Response.error();
      }),
  );
});
