// Fuente de datos real: /api/tienda. Cobrar funciona sin internet; lo demás necesita conexión.
import { aplicar, calcularVenta, indice } from "../../../src/comercio.mjs";
import * as cola from "./cola.js";

const clave = "crewflow.tienda.negocio";
const guardado = () => { try { return localStorage.getItem(clave); } catch { return null; } };
const REVISAR_CADA = 15000;

export function crearServidor() {
  let negocio = guardado();
  let base = null; // Último estado que respondió el servidor.
  let pendientes = [];
  let enLinea = true;
  let enviando = false;
  let sesion = true;
  let oyente = null;
  const leida = cola.leerVentas().then((v) => { pendientes = v.sort((a, b) => (a.guardada < b.guardada ? -1 : 1)); }).catch(() => {});

  const pedir = async (method, ruta = "", body, filtros = {}, espera = 30000) => {
    const query = new URLSearchParams({ ...(negocio && { negocio }), ...filtros }).toString();
    let r;
    try {
      r = await fetch(`/api/tienda${ruta && `/${ruta}`}${query && `?${query}`}`, { method, headers: { "content-type": "application/json", ...(base && { "x-crew-account": base.usuario.id }) }, body: body && JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(espera) });
    } catch {
      throw Object.assign(new Error(navigator.onLine ? "No hay conexión con CrewFlow. Nada se guardó; intenta de nuevo." : "Necesitas internet para esto. Cobrar sí funciona sin conexión."), { red: true });
    }
    const datos = await r.json().catch(() => ({}));
    sesion = r.status !== 401;
    if (!r.ok) throw Object.assign(new Error(datos.message || "Algo falló en el servidor. Intenta de nuevo."), { status: r.status });
    return datos;
  };
  const elegir = (id) => {
    negocio = id;
    try { id ? localStorage.setItem(clave, id) : localStorage.removeItem(clave); } catch { /* Solo se pierde el negocio recordado. */ }
  };
  // Conviene reintentar: no llegó, el servidor falló o la sesión venció. Un rechazo con motivo no se arregla solo.
  const temporal = (e) => e.red || e.status >= 500 || e.status === 401;
  const mias = () => pendientes.filter((p) => p.negocio === base?.actual?.id && p.cuenta === base.usuario.id && !base.ventas.some((v) => v.id === p.id));

  /** Estado del servidor más las ventas que esperan: las existencias y los totales ya las cuentan. */
  function vista() {
    if (!base?.actual) return base;
    let { catalogo } = base;
    const ventas = [];
    const suyas = mias();
    for (const p of suyas) {
      try {
        const r = calcularVenta(catalogo, p.venta, { cobrado: true });
        catalogo = aplicar(catalogo, r.movimientos);
        ventas.unshift({ ...r.venta, fecha: p.venta.fecha, origen: "caja", cajero: base.usuario.name, devuelta: null, motivo: null, lineas: r.lineas, pendiente: true, error: p.error });
      } catch { /* El producto ya no está en el catálogo: la venta sigue en la cola y se envía igual. */ }
    }
    return { ...base, catalogo, ventas: ventas.length ? [...ventas, ...base.ventas] : base.ventas, enLinea, sesion, pendientes: suyas.length, atoradas: suyas.filter((p) => p.error).map((p) => ({ id: p.id, error: p.error, fecha: p.venta.fecha })) };
  }
  const avisar = (enviadas = 0) => oyente?.(vista(), enviadas);

  async function leer() {
    try {
      base = await pedir("GET", "", undefined, {}, enLinea ? 15000 : 5000);
    } catch (e) {
      // Con la tienda ya abierta se avisa en pantalla; las ventas pendientes siguen guardadas.
      if (e.status === 401 && base) { enLinea = true; return; }
      // El negocio recordado ya no es accesible: se abre el primero disponible.
      if (e.status === 403 && negocio) {
        elegir(null);
        base = await pedir("GET");
      } else {
        if (!e.red && !(e.status >= 500)) throw e;
        base ??= await cola.leerCopia().catch(() => null);
        if (!base?.actual) throw e;
        enLinea = false;
        return;
      }
    }
    enLinea = true;
    if (base.actual) cola.guardarCopia(base).catch(() => {});
  }
  async function sincronizar() {
    if (enviando || !base?.actual) return;
    enviando = true;
    const antes = `${enLinea}${sesion}`;
    let n = 0;
    try {
      for (const p of pendientes.filter((x) => x.cuenta === base.usuario.id)) {
        try {
          await pedir("POST", "ventas", { ...p.venta, sinConexion: true, enviada: new Date().toISOString() }, { negocio: p.negocio });
          await cola.quitarVenta(p.id);
          pendientes = pendientes.filter((x) => x !== p);
          n++;
        } catch (e) {
          if (temporal(e)) break;
          if (p.error !== e.message) { p.error = e.message; await cola.guardarVenta(p).catch(() => {}); }
        }
      }
      await leer();
      if (n || antes !== `${enLinea}${sesion}`) avisar(n);
    } catch { /* Se vuelve a intentar en el siguiente turno. */ } finally {
      enviando = false;
    }
  }
  const revisar = () => { if (document.visibilityState === "visible" && (pendientes.some((p) => !p.error) || !enLinea)) void sincronizar(); };

  return {
    /** Avisa cuando vuelve o se va la conexión, o cuando se envían ventas guardadas. */
    escuchar(fn) {
      oyente = fn;
      const seFue = () => { enLinea = false; avisar(); };
      const reloj = setInterval(revisar, REVISAR_CADA);
      addEventListener("online", sincronizar);
      addEventListener("offline", seFue);
      document.addEventListener("visibilitychange", revisar);
      revisar();
      return () => { oyente = null; clearInterval(reloj); removeEventListener("online", sincronizar); removeEventListener("offline", seFue); document.removeEventListener("visibilitychange", revisar); };
    },
    async cargar() {
      await leida;
      await leer();
      return vista();
    },
    elegir,
    async vender(v) {
      await leida;
      const { variantes } = indice(vista().catalogo);
      const venta = { ...v, items: v.items.map((i) => ({ ...i, precio: variantes.get(i.variante).precio / 100 })) };
      const local = calcularVenta(vista().catalogo, venta, { cobrado: true });
      const registro = { id: v.id, cuenta: base.usuario.id, negocio: base.actual.id, venta, guardada: new Date().toISOString() };
      // Se guarda antes de enviar: cerrar la pestaña a medio cobro no pierde la venta.
      const segura = await cola.guardarVenta(registro).then(() => true, () => false);
      try {
        const r = await pedir("POST", "ventas", v, {}, enLinea ? 10000 : 3000);
        if (segura) await cola.quitarVenta(v.id);
        return r;
      } catch (e) {
        if (!temporal(e) || !segura) {
          if (segura) await cola.quitarVenta(v.id);
          throw e;
        }
        if (e.red) enLinea = false;
        pendientes.push(registro);
        return { venta: { ...local.venta, fecha: venta.fecha, lineas: local.lineas, pendiente: true }, faltantes: local.faltantes };
      }
    },
    async descartar(id) {
      await cola.quitarVenta(id);
      pendientes = pendientes.filter((p) => p.id !== id);
    },
    async reintentar() { pendientes.forEach((p) => delete p.error); await sincronizar(); },
    devolver: (id, motivo) => pedir("POST", `ventas/${id}/devolver`, { motivo }),
    revisada: (id) => pedir("POST", `ventas/${id}/revisada`),
    ajustar: (a) => pedir("POST", "ajustes", a),
    guardarProducto: (p, id) => (id ? pedir("PUT", `productos/${id}`, p) : pedir("POST", "productos", p)),
    borrarProducto: (id) => pedir("DELETE", `productos/${id}`),
    guardarInsumo: (i, id) => (id ? pedir("PUT", `insumos/${id}`, i) : pedir("POST", "insumos", i)),
    abrirCaja: (x) => pedir("POST", "turnos", x),
    moverEfectivo: (turno, x) => pedir("POST", `turnos/${turno}/efectivo`, x),
    async cerrarCaja(turno, x) {
      if (pendientes.length) await sincronizar();
      if (mias().length) throw new Error("Hay ventas por sincronizar. Espera a que vuelva internet para que el corte salga completo.");
      return (await pedir("POST", `turnos/${turno}/cerrar`, x)).turno;
    },
    cortes: async () => (await pedir("GET", "turnos")).turnos,
    precios: (cambios) => pedir("POST", "precios", { cambios }),
    decidir: (clave_, decision) => pedir("POST", "decisiones", { clave: clave_, decision }),
    pedirCompra: (x) => pedir("POST", "pedidos", x),
    recibirCompra: (id, lineas) => pedir("POST", `pedidos/${id}/recibir`, { lineas }),
    cancelarCompra: (id) => pedir("POST", `pedidos/${id}/cancelar`),
    preguntar: (pregunta, previas) => pedir("POST", "preguntar", { pregunta, previas, zona: Intl.DateTimeFormat().resolvedOptions().timeZone }, {}, 60000),
    leerNotas: (x) => pedir("POST", "leer", x, {}, 90000),
    publicar: (x) => pedir("PUT", "publico", x),
    enlacePublico: (codigo) => `${location.origin}/pedido.html?t=${codigo}`,
    suscribir: (x) => pedir("POST", "cobro", x),
    cancelarPlan: () => pedir("POST", "cobro/cancelar"),
    actualizarPlan: () => pedir("POST", "cobro/actualizar"),
    revisar: (claves, desde, hasta) => pedir("POST", "importar/revisar", { claves, desde, hasta }),
    importarVentas: (x) => pedir("POST", "importar/ventas", x, {}, 60000),
    importarProductos: (x) => pedir("POST", "importar/productos", x, {}, 60000),
    deshacer: (id) => pedir("POST", `importar/${id}/deshacer`, undefined, {}, 60000),
    ventas: (desde, hasta) => pedir("GET", "ventas", undefined, { desde, hasta }),
    movimientos: () => pedir("GET", "movimientos"),
    cuenta: () => pedir("GET", "ajustes-cuenta"),
    invitar: async () => `${location.origin}/tienda.html#unirse-${(await pedir("POST", "invitaciones")).codigo}`,
    quitar: (id) => pedir("DELETE", `equipo/${id}`),
    async salir() {
      if (pendientes.length) await sincronizar();
      if (mias().length) throw new Error("Hay ventas por sincronizar en este dispositivo. Cierra sesión cuando se hayan enviado.");
      const r = await fetch("/api/account/logout", { method: "POST" }).catch(() => null);
      if (!r?.ok) throw new Error("No se pudo cerrar la sesión. Revisa tu conexión.");
      await cola.borrarCopia().catch(() => {});
      try { localStorage.setItem("crewflow.session-change", crypto.randomUUID()); } catch { /* Solo avisa a otras pestañas. */ }
      location.replace("./?vista=acceso");
    },
    invitacion: () => /^#unirse-([\w-]+)$/.exec(location.hash)?.[1],
    async unirse(codigo) {
      elegir((await pedir("POST", "unirse", { codigo })).negocio);
      history.replaceState(null, "", location.pathname);
    },
    crear: async (nombre) => elegir((await pedir("POST", "crear", { nombre })).negocio),
    copiar: async () => elegir((await pedir("POST", "copiar")).negocio),
  };
}
