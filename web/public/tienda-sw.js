// Guarda la caja en el dispositivo para abrirla sin internet. Los datos y las ventas no pasan por aquí.
const CAJON = "crewflow-caja-1";
const PAGINA = new URL("./tienda.html", self.location).href;
const SIEMPRE = ["./crewflow-mascot.webp", "./favicon.svg?v=2", "./tienda.webmanifest", ...["analista_financiero", "planificador_operaciones", "ventas_conversion", "planificador_campanas"].map((a) => `./agentes/${a}.webp`)];
const propios = (html) => [...html.matchAll(/(?:src|href)="(\.?\/?assets\/[^"]+)"/g)].map((m) => new URL(m[1], PAGINA).href);

async function guardarPagina(respuesta) {
  const cajon = await caches.open(CAJON);
  const usados = propios(await respuesta.clone().text());
  // Primero los archivos: una página guardada sin ellos abriría en blanco.
  await Promise.all(usados.map(async (u) => (await cajon.match(u)) || cajon.add(u)));
  await cajon.put(PAGINA, respuesta);
  for (const k of await cajon.keys()) if (k.url.includes("/assets/") && !usados.includes(k.url)) await cajon.delete(k);
}
self.addEventListener("install", (e) => e.waitUntil((async () => {
  await guardarPagina(await fetch(PAGINA, { cache: "no-store" }));
  const cajon = await caches.open(CAJON);
  await Promise.allSettled(SIEMPRE.map((u) => cajon.add(u)));
  await self.skipWaiting();
})()));
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

async function pagina(e) {
  const red = fetch(e.request).then((r) => {
    if (r.ok) e.waitUntil(guardarPagina(r.clone()).catch(() => {}));
    return r;
  });
  const guardada = await caches.match(PAGINA);
  if (!guardada) return red;
  // Con internet muy lento se abre la copia en lugar de esperar.
  const espera = new Promise((ok) => setTimeout(() => ok(guardada), 4000));
  return Promise.race([red.then((r) => (r.ok ? r : guardada)), espera]).catch(() => guardada);
}
async function archivo(e) {
  const hay = await caches.match(e.request);
  if (hay) return hay;
  const r = await fetch(e.request);
  if (r.ok || r.type === "opaque") { const copia = r.clone(); e.waitUntil(caches.open(CAJON).then((c) => c.put(e.request, copia)).catch(() => {})); }
  return r;
}
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate") { if (url.pathname === new URL(PAGINA).pathname) e.respondWith(pagina(e)); return; }
  if (url.origin === self.location.origin || /^fonts\.(googleapis|gstatic)\.com$/.test(url.host)) e.respondWith(archivo(e));
});
