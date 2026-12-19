// Lo que vive en el dispositivo: ventas por enviar y la última copia de la tienda para abrir sin internet.
const abrir = () => new Promise((ok, mal) => {
  const r = indexedDB.open("crewflow-tienda", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("ventas", { keyPath: "id" }); r.result.createObjectStore("copia"); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => mal(r.error);
});
let base;
async function usar(almacen, modo, accion) {
  const db = await (base ??= abrir().catch((e) => { base = null; throw e; }));
  return new Promise((ok, mal) => {
    // "strict" espera a que quede escrito en disco: un apagón no debe perder una venta.
    const t = db.transaction(almacen, modo, modo === "readwrite" && almacen === "ventas" ? { durability: "strict" } : undefined);
    const r = accion(t.objectStore(almacen));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => mal(t.error);
  });
}
export const guardarVenta = (v) => usar("ventas", "readwrite", (s) => s.put(v));
export const quitarVenta = (id) => usar("ventas", "readwrite", (s) => s.delete(id));
export const leerVentas = () => usar("ventas", "readonly", (s) => s.getAll());
export const guardarCopia = (estado) => usar("copia", "readwrite", (s) => s.put(estado, "estado"));
export const leerCopia = () => usar("copia", "readonly", (s) => s.get("estado"));
export const borrarCopia = () => usar("copia", "readwrite", (s) => s.delete("estado"));
