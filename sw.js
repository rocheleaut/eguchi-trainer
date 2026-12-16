const CACHE_NAME = "eguchi-pitch-v5";
const SHELL_ASSETS = ["./", "./index.html", "./manifest.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(SHELL_ASSETS);
      try {
        const mfResp = await fetch("./samples/manifest.json");
        if (mfResp.status === 200) {
          await cache.put("./samples/manifest.json", mfResp.clone());
          const mf = await mfResp.json();
          const sampleUrls = [];
          for (const info of Object.values(mf.timbres || {})) {
            for (const m of info.available_midis || []) {
              sampleUrls.push(`./samples/${info.dir}/${m}.m4a`);
            }
          }
          // Pre-cache in batches of 12 to avoid saturating iOS Safari connections
          for (let i = 0; i < sampleUrls.length; i += 12) {
            const batch = sampleUrls.slice(i, i + 12);
            await Promise.allSettled(
              batch.map((url) =>
                fetch(url).then((resp) => {
                  if (resp.status === 200) return cache.put(url, resp);
                })
              )
            );
          }
        }
      } catch (_) {}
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