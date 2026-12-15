const CACHE_NAME = "eguchi-pitch-v3";

// Pre-cache core app shell + all 61 MIDI samples (C2=36 through C7=96)
const SAMPLE_ASSETS = Array.from({ length: 61 }, (_, i) => `./samples/${36 + i}.m4a`);
const CORE_ASSETS = ["./", "./index.html", "./manifest.json", ...SAMPLE_ASSETS];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Cache shell strictly; cache samples tolerantly in case only a subset was generated
      await cache.addAll(["./", "./index.html", "./manifest.json"]);
      await Promise.allSettled(
        SAMPLE_ASSETS.map((url) =>
          fetch(url).then((resp) => {
            if (resp.status === 200) return cache.put(url, resp);
          })
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;

      // Strip Range header when fetching audio so Safari gets a cacheable HTTP 200 response
      const fetchReq = event.request.headers.has("range")
        ? new Request(event.request.url, { method: "GET", mode: "same-origin" })
        : event.request;

      return fetch(fetchReq).then((resp) => {
        if (resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request.url, clone));
        }
        return resp;
      });
    })
  );
});