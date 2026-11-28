/* Service worker di Giornata: rende l'app installabile, la fa funzionare offline e riceve le notifiche push */

// Tocco su una notifica mostrata dall'app (prova o notifica ad app aperta): apre/porta in primo piano Giornata.
// Le notifiche push arrivate ad app chiusa le gestisce Firebase (campo FCM_MSG), quindi qui le salto.
self.addEventListener("notificationclick", (event) => {
  const data = event.notification.data || {};
  if (data.FCM_MSG) return;
  event.notification.close();
  const url = data.url || self.registration.scope;
  event.waitUntil((async () => {
    const all = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.registration.scope) && "focus" in c) return c.focus();
    }
    return clients.openWindow(url);
  })());
});

/* ---- Offline: l'app si apre anche senza rete ----
   Pagina: prima la rete (così prendi sempre l'ultima versione), se manca uso la copia salvata.
   Librerie e font esterni: copia salvata, scaricata una volta sola. */
const CACHE = "giornata-offline-v1";
const LIBS = [
  ["https://unpkg.com/react@18/umd/react.production.min.js", "cors"],
  ["https://unpkg.com/react-dom@18/umd/react-dom.production.min.js", "cors"],
  ["https://unpkg.com/@babel/standalone@7.26.4/babel.min.js", "no-cors"],
  ["https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js", "no-cors"],
  ["https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js", "no-cors"],
  ["https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js", "no-cors"],
  ["https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js", "no-cors"],
];
const EXT_HOSTS = ["unpkg.com", "www.gstatic.com", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    const page = new URL("./index.html", self.registration.scope).href;
    await Promise.all([
      fetch(page, { cache: "no-store" }).then((r) => r.ok && c.put(page, r)).catch(() => {}),
      ...LIBS.map(([u, mode]) => fetch(new Request(u, { mode })).then((r) => (r.ok || r.type === "opaque") && c.put(u, r)).catch(() => {})),
    ]);
  })());
});
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("giornata-offline-") && k !== CACHE) await caches.delete(k);
  await clients.claim();
})()));

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  // la pagina dell'app (anche con ?v=... o ?nocache=...)
  if (url.origin === scope.origin && (req.mode === "navigate" || url.pathname === scope.pathname || url.pathname === scope.pathname + "index.html")) {
    const key = new URL("./index.html", scope).href;
    event.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok) { const c = await caches.open(CACHE); c.put(key, r.clone()); }
        return r;
      } catch (e) {
        const hit = await caches.match(key);
        if (hit) return hit;
        throw e;
      }
    })());
    return;
  }
  // icone, manifest e altri file dell'app: copia salvata subito, aggiornata in sottofondo
  if (url.origin === scope.origin && url.pathname.startsWith(scope.pathname) && !url.pathname.endsWith("/sw.js")) {
    event.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req, { ignoreSearch: true });
      const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
      return hit || (await net) || Response.error();
    })());
    return;
  }
  // librerie e font: copia salvata se c'è, altrimenti scarico e salvo
  if (EXT_HOSTS.includes(url.hostname)) {
    event.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok || r.type === "opaque") c.put(req, r.clone());
      return r;
    })());
  }
  // tutto il resto (database, accesso, notifiche) passa direttamente dalla rete
});

importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyDN8_KV1QQnNQK4hQ-7i9882Z_3hHx9rbg",
  authDomain: "calendar-4e472.firebaseapp.com",
  projectId: "calendar-4e472",
  storageBucket: "calendar-4e472.firebasestorage.app",
  messagingSenderId: "267721830851",
  appId: "1:267721830851:web:f213d24d00f6e50af90d76",
});

// Ad app chiusa Firebase mostra da solo la notifica (titolo, testo, icona) inviata dal controllo automatico.
firebase.messaging();
