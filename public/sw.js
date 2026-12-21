// Service worker de Hábitos: notificaciones y, en producción, modo sin conexión.
//
// El modo sin conexión se activa solo si se registra como /sw.js?cache=1
// (en desarrollo no, para no servir código viejo mientras programás).
// Guarda:
//   - El código de la app (/_next/static): primero la copia guardada.
//   - Íconos y manifest: la copia guardada y se actualiza por detrás.
//   - /hoy y /proyectos: primero la red; sin señal, la última copia.
//   - Cualquier otra página sin señal: un aviso de que necesita conexión.
// Nunca guarda redirecciones (por ejemplo, al login) ni nada de otros dominios.

const CACHE_ENABLED = new URL(self.location.href).searchParams.get("cache") === "1";
const VERSION = "v1";
const STATIC = `static-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const PAGES = `pages-${VERSION}`;
const CURRENT = [STATIC, ASSETS, PAGES];
const OFFLINE_URL = "/offline.html";
const OFFLINE_PAGES = ["/hoy", "/proyectos"];
const MAX_STATIC = 400;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (CACHE_ENABLED ? caches.open(ASSETS).then((c) => c.add(OFFLINE_URL)).catch(() => {}) : Promise.resolve()).then(
      () => self.skipWaiting(),
    ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !CACHE_ENABLED || !CURRENT.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Respuesta propia, completa y sin redirección: la única que vale la pena guardar. */
function cacheable(res) {
  return res && res.ok && res.status === 200 && res.type === "basic" && !res.redirected;
}

function pageKey(url) {
  const u = new URL(url, self.location.origin);
  return u.pathname === "/" ? "/hoy" : u.pathname;
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (cacheable(res)) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(event.request);
  const update = fetch(event.request)
    .then((res) => {
      if (cacheable(res)) cache.put(event.request, res.clone());
      return res;
    })
    .catch(() => hit);
  if (hit) {
    event.waitUntil(update);
    return hit;
  }
  return update;
}

async function offlinePage() {
  return (await caches.match(OFFLINE_URL)) ?? new Response("Sin conexión", { status: 503 });
}

async function navigate(request) {
  const key = pageKey(request.url);
  const keep = OFFLINE_PAGES.includes(key);
  try {
    const res = await fetch(request);
    if (keep && cacheable(res)) {
      const copy = res.clone();
      caches.open(PAGES).then((c) => c.put(key, copy));
    }
    return res;
  } catch {
    if (keep) {
      const hit = await caches.match(key, { cacheName: PAGES });
      if (hit) return hit;
    }
    return offlinePage();
  }
}

self.addEventListener("fetch", (event) => {
  if (!CACHE_ENABLED) return;
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase y demás: siempre a la red
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(navigate(request));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request));
  } else if (
    url.pathname.startsWith("/icons/") ||
    ["/manifest.webmanifest", "/favicon.ico", "/apple-icon.png"].includes(url.pathname)
  ) {
    event.respondWith(staleWhileRevalidate(event));
  }
});

/**
 * Actualiza la copia de /hoy y /proyectos (y el código que usan) por detrás.
 * La app lo pide al abrir y después de sincronizar, así la copia sin señal
 * es la más reciente.
 */
async function refreshPages() {
  const pages = await caches.open(PAGES);
  const statics = await caches.open(STATIC);
  const referenced = new Set();
  for (const path of OFFLINE_PAGES) {
    try {
      const res = await fetch(path, { credentials: "same-origin", cache: "no-store" });
      if (!cacheable(res)) {
        // Sesión vencida (redirige al login): no guardar nada de esa respuesta.
        if (res.redirected) await pages.delete(path);
        continue;
      }
      const html = await res.clone().text();
      await pages.put(path, res);
      for (const m of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) referenced.add(m[0]);
    } catch {
      return; // sin conexión: queda la copia anterior
    }
  }
  await Promise.all(
    [...referenced].map(async (u) => {
      if (!(await statics.match(u))) {
        const res = await fetch(u).catch(() => null);
        if (cacheable(res)) await statics.put(u, res);
      }
    }),
  );
  // Que no crezca para siempre con versiones viejas del código.
  const keys = await statics.keys();
  if (keys.length > MAX_STATIC && referenced.size) {
    await Promise.all(keys.filter((k) => !referenced.has(new URL(k.url).pathname)).map((k) => statics.delete(k)));
  }
}

self.addEventListener("message", (event) => {
  if (event.origin && event.origin !== self.location.origin) return;
  const type = event.data?.type;
  if (type === "refresh-pages" && CACHE_ENABLED) event.waitUntil(refreshPages());
  // Al cerrar sesión: se borran tus datos guardados en el dispositivo.
  if (type === "clear") event.waitUntil(caches.delete(PAGES));
});

self.addEventListener("push", (event) => {
  let data = { title: "Hábitos", body: "", url: "/hoy" };
  try {
    data = { ...data, ...event.data.json() };
  } catch {}
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: "recordatorio-diario",
      data: { url: data.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "/hoy", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.location.origin)) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
