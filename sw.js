// Network first with pre-cached app shell so the app opens reliably offline.
const C = "ll-ledger-v5";
const SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./cloud.js",
  "./sync-logic.js",
  "./icon.svg",
  "./manifest.webmanifest"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(SHELL).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== C).map(k => caches.delete(k))))
      .then(() => clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || !/^https?:$/.test(u.protocol)) return;
  if (u.hostname.endsWith("googleapis.com") || u.hostname.endsWith("firebaseapp.com")) return;
  e.respondWith(
    fetch(r).then(res => {
      if (res.ok || res.type === "opaque") {
        const c = res.clone();
        caches.open(C).then(x => x.put(r, c));
      }
      return res;
    }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match("./index.html")))
  );
});
