// API de la tienda: /api/tienda/*. Cada consulta filtra por negocio y cada ruta comprueba el rol.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { q, lote, insertar, esRepetido } from "./db.mjs";
import { conUso, TopeError, usoDelMes } from "./uso.mjs";
import { AbrirSchema, CerrarSchema, EfectivoSchema, resumirTurno, turnoDe } from "./caja.mjs";
import { accesoDe, actualizar, cancelar, suscribir } from "./cobro.mjs";
import { LeerSchema, leerVentas as leerNotas, PreguntaSchema, preguntar } from "./equipo.mjs";
import { PLANES } from "./planes.mjs";
import {
  AjusteSchema, InsumoSchema, PedidoSchema, PreciosSchema, ProductoSchema, RecibirSchema, ReglaError, VentaSchema,
  aCentavos, aMilesimas, armarPedido, calcularAjuste, calcularVenta, disponible, indice, recibirPedido, sinCostos, sugerirCompras,
} from "./comercio.mjs";
import {
  calcularImportacion, compararProductos, ImportarProductosSchema, ImportarVentasSchema, porArticulo,
} from "./importar.mjs";

const DIA = 86400000;
// shortcut: los periodos con más ventas muestran solo las más recientes; sumar en la base si un negocio llega a esto.
const MAX_VENTAS = 3000;
const huella = (v) => createHash("sha256").update(v).digest("hex");
const num = (filas, ...campos) => filas.map((f) => ({ ...f, ...Object.fromEntries(campos.map((c) => [c, f[c] == null ? null : Number(f[c])])) }));
const CrearSchema = z.object({ nombre: z.string().trim().min(1).max(120), moneda: z.string().regex(/^[A-Z]{3}$/).default("MXN") });

/* ---------- Lecturas ---------- */
export const negociosDe = async (cuenta) =>
  (await q("SELECT n.id,n.nombre,n.moneda,n.plan,n.prueba_hasta,m.rol FROM miembros m JOIN negocios n ON n.id=m.negocio WHERE m.cuenta=? ORDER BY n.creado", cuenta)).rows.map((r) => ({ ...r }));

/** `todos` incluye lo retirado del catálogo: una venta sin internet pudo llevarlo. */
export async function leerCatalogo(negocio, todos = false) {
  const activo = todos ? "" : " AND activo=1";
  const [p, v, r, i] = await Promise.all([
    q(`SELECT id,nombre,categoria,tipo FROM productos WHERE negocio=?${activo} ORDER BY nombre`, negocio),
    q(`SELECT id,producto,talla,color,codigo,precio,costo,existencia,minimo FROM variantes WHERE negocio=?${activo} ORDER BY producto,orden`, negocio),
    q("SELECT variante,insumo,cantidad FROM recetas WHERE negocio=?", negocio),
    q(`SELECT id,nombre,unidad,costo,existencia,minimo FROM insumos WHERE negocio=?${activo} ORDER BY nombre`, negocio),
  ]);
  const recetas = Map.groupBy(num(r.rows, "cantidad"), (x) => x.variante);
  const variantes = Map.groupBy(num(v.rows, "precio", "costo", "existencia", "minimo"), (x) => x.producto);
  return {
    productos: p.rows.map((x) => ({
      ...x,
      variantes: (variantes.get(x.id) ?? []).map(({ producto, codigo, ...y }) => ({
        ...y,
        codigo: codigo ?? "",
        ...(recetas.has(y.id) && { receta: recetas.get(y.id).map(({ insumo, cantidad }) => ({ insumo, cantidad })) }),
      })),
    })),
    insumos: num(i.rows, "costo", "existencia", "minimo"),
  };
}

async function leerVentas(negocio, { desde = "", hasta, cuenta, id }) {
  const filtro = (cuenta ? " AND v.cuenta=?" : "") + (id ? " AND v.id=?" : "") + (hasta ? " AND v.fecha<?" : "");
  const extra = [cuenta, id, hasta].filter(Boolean);
  const [v, l] = await Promise.all([
    q(`SELECT v.id,v.fecha,v.origen,v.metodo,v.subtotal,v.descuento,v.total,v.recibido,v.costo,a.name AS cajero,d.fecha AS devuelta,d.motivo FROM ventas v LEFT JOIN accounts a ON a.id=v.cuenta LEFT JOIN devoluciones d ON d.negocio=v.negocio AND d.venta=v.id WHERE v.negocio=? AND v.fecha>=?${filtro} ORDER BY v.fecha DESC LIMIT ${MAX_VENTAS}`, negocio, desde, ...extra),
    q(`SELECT l.venta,l.variante,l.nombre,l.precio,l.costo,l.cantidad,l.importe FROM venta_lineas l JOIN ventas v ON v.negocio=l.negocio AND v.id=l.venta WHERE v.negocio=? AND v.fecha>=?${filtro} ORDER BY l.venta,l.n`, negocio, desde, ...extra),
  ]);
  const lineas = Map.groupBy(num(l.rows, "precio", "costo", "cantidad", "importe"), (x) => x.venta);
  return num(v.rows, "subtotal", "descuento", "total", "recibido", "costo").map((x) => ({ ...x, lineas: (lineas.get(x.id) ?? []).map(({ venta, ...y }) => y) }));
}
const ventaSinCosto = ({ costo, ...v }) => ({ ...v, lineas: v.lineas.map(({ costo: _, ...l }) => l) });

/* ---------- Escrituras ---------- */
const movimiento = (negocio, id, fecha, cuenta, m, venta = null) => ["INSERT INTO movimientos VALUES(?,?,?,?,?,?,?,?,?,?)", negocio, id, fecha, cuenta, m.tipo, m.clase, m.articulo, m.cantidad, venta, m.motivo ?? ""];
const existencia = (negocio, m) => [`UPDATE ${m.clase === "insumo" ? "insumos" : "variantes"} SET existencia=existencia+? WHERE negocio=? AND id=?`, m.cantidad, negocio, m.articulo];

const vencido = (rol) => new ReglaError(rol === "dueno" ? "Tu prueba terminó. Elige un plan en Negocio para seguir registrando; tus datos siguen aquí." : "La tienda está en pausa. Avisa al dueño.", 402);
async function venderServidor(negocio, usuario, rol, acceso, cuerpo) {
  const entrada = VentaSchema.parse(cuerpo);
  if (rol !== "dueno" && entrada.descuento > 0) throw new ReglaError("Solo el dueño puede aplicar descuentos.", 403);
  const previa = async () => (await leerVentas(negocio, { id: entrada.id }))[0];
  const ahora = Date.now();
  // Una venta hecha sin internet conserva su hora, corregida por el reloj del servidor. Las demás llevan la hora actual.
  const { sinConexion } = entrada;
  const desfase = entrada.enviada ? ahora - Date.parse(entrada.enviada) : 0;
  const t = sinConexion && entrada.fecha ? Math.min(ahora, Date.parse(entrada.fecha) + desfase) : ahora;
  const fecha = new Date(t < ahora - 30 * DIA ? ahora : t).toISOString();
  if (!acceso.activo && !(sinConexion && fecha <= acceso.limite)) throw vencido(rol);
  const r = calcularVenta(await leerCatalogo(negocio, sinConexion), entrada, { cobrado: sinConexion });
  const motivos = sinConexion ? [
    ...r.cambiaron.map((c) => `${c.nombre} se cobró a $${(c.cobrado / 100).toFixed(2)} y el catálogo dice $${(c.catalogo / 100).toFixed(2)}.`),
    ...(r.faltantes.length ? ["Se vendió más de lo que había. Haz un conteo."] : []),
  ] : [];
  const { venta: v } = r;
  try {
    await lote([
      ["INSERT INTO ventas VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", negocio, v.id, usuario.id, fecha, new Date(ahora).toISOString(), "caja", v.metodo, v.subtotal, v.descuento, v.total, v.recibido, v.costo],
      ...r.lineas.map((l, n) => ["INSERT INTO venta_lineas VALUES(?,?,?,?,?,?,?,?,?)", negocio, v.id, n, l.variante, l.nombre, l.precio, l.costo, l.cantidad, l.importe]),
      ...r.movimientos.flatMap((m, n) => [movimiento(negocio, `${v.id}:${n}`, fecha, usuario.id, m, v.id), existencia(negocio, m)]),
      ...(motivos.length ? [["INSERT INTO por_revisar VALUES(?,?,?,NULL)", negocio, v.id, motivos.join(" ").slice(0, 500)]] : []),
    ]);
  } catch (err) {
    if (!esRepetido(err)) throw err;
    // El dispositivo reenvió una venta que ya había llegado.
    const ya = await previa();
    if (ya) return { venta: ya, faltantes: [], repetida: true };
    throw err;
  }
  return { venta: { ...v, fecha, origen: "caja", cajero: usuario.name, devuelta: null, motivo: null, lineas: r.lineas }, faltantes: r.faltantes };
}

async function devolver(negocio, usuario, venta, cuerpo) {
  const { motivo } = z.object({ motivo: z.string().trim().max(200).default("") }).parse(cuerpo);
  const salidas = num((await q("SELECT clase,articulo,SUM(cantidad) AS cantidad FROM movimientos WHERE negocio=? AND venta=? AND tipo IN ('venta','historial') GROUP BY clase,articulo", negocio, venta)).rows, "cantidad").filter((m) => m.cantidad);
  if (!(await q("SELECT id FROM ventas WHERE negocio=? AND id=?", negocio, venta)).rows.length) throw new ReglaError("No encontramos esa venta.", 404);
  const fecha = new Date().toISOString();
  const vuelven = salidas.map((m) => ({ ...m, tipo: "devolucion", cantidad: -m.cantidad, motivo }));
  try {
    await lote([
      ["INSERT INTO devoluciones VALUES(?,?,?,?,?)", negocio, venta, usuario.id, motivo, fecha],
      ...vuelven.flatMap((m, n) => [movimiento(negocio, `${venta}:d${n}`, fecha, usuario.id, m, venta), existencia(negocio, m)]),
    ]);
  } catch (err) {
    if (esRepetido(err)) throw new ReglaError("Esta venta ya se había devuelto.", 409);
    throw err;
  }
}

async function ajustar(negocio, usuario, cuerpo) {
  const entrada = AjusteSchema.parse(cuerpo);
  const m = calcularAjuste(await leerCatalogo(negocio), entrada);
  try {
    await lote([movimiento(negocio, entrada.id, new Date().toISOString(), usuario.id, m), existencia(negocio, m)]);
  } catch (err) {
    if (!esRepetido(err)) throw err;
  }
}

function escribirVariante(negocio, producto, v, orden, nueva) {
  const datos = [v.talla, v.color, v.codigo || null, aCentavos(v.precio), aCentavos(v.costo), aMilesimas(v.minimo)];
  return [
    nueva
      ? ["INSERT INTO variantes(negocio,id,producto,orden,talla,color,codigo,precio,costo,minimo,existencia) VALUES(?,?,?,?,?,?,?,?,?,?,?)", negocio, v.id, producto, orden, ...datos, 0]
      : ["UPDATE variantes SET orden=?,talla=?,color=?,codigo=?,precio=?,costo=?,minimo=?,activo=1 WHERE negocio=? AND id=? AND producto=?", orden, ...datos, negocio, v.id, producto],
    ...(nueva ? [] : [["DELETE FROM recetas WHERE negocio=? AND variante=?", negocio, v.id]]),
    ...(v.receta ?? []).map((r) => ["INSERT INTO recetas VALUES(?,?,?,?)", negocio, v.id, r.insumo, aMilesimas(r.cantidad)]),
  ];
}
// La existencia inicial también es un movimiento: el historial siempre explica lo que hay.
const inicial = (negocio, usuario, clase, articulo, n) => {
  const m = { tipo: "inicial", clase, articulo, cantidad: aMilesimas(n) };
  return m.cantidad ? [movimiento(negocio, randomUUID(), new Date().toISOString(), usuario.id, m), existencia(negocio, m)] : [];
};

async function guardarProducto(negocio, usuario, cuerpo, idProducto) {
  const p = ProductoSchema.parse(cuerpo);
  const antes = idProducto && (await leerCatalogo(negocio)).productos.find((x) => x.id === idProducto);
  if (idProducto && !antes) throw new ReglaError("Ese producto ya no existe.", 404);
  if (antes && antes.tipo !== p.tipo) throw new ReglaError("El tipo de producto no se puede cambiar. Crea uno nuevo.");
  const clave = idProducto ?? randomUUID();
  const propias = new Set(antes?.variantes.map((v) => v.id));
  const variantes = p.variantes.map((v) => ({ ...v, nueva: !propias.has(v.id), id: propias.has(v.id) ? v.id : randomUUID() }));
  const siguen = new Set(variantes.map((v) => v.id));
  try {
    await lote([
      antes
        ? ["UPDATE productos SET nombre=?,categoria=? WHERE negocio=? AND id=?", p.nombre, p.categoria, negocio, clave]
        : ["INSERT INTO productos(negocio,id,nombre,categoria,tipo) VALUES(?,?,?,?,?)", negocio, clave, p.nombre, p.categoria, p.tipo],
      // Se ocultan, no se borran: las ventas anteriores las mencionan. Sueltan su código para poder reutilizarlo.
      ...[...propias].filter((v) => !siguen.has(v)).map((v) => ["UPDATE variantes SET activo=0,codigo=NULL WHERE negocio=? AND id=?", negocio, v]),
      ...variantes.flatMap((v, n) => [...escribirVariante(negocio, clave, v, n, v.nueva), ...(v.nueva && p.tipo !== "receta" ? inicial(negocio, usuario, "variante", v.id, v.existencia) : [])]),
    ]);
  } catch (err) {
    if (esRepetido(err)) throw new ReglaError("Otro producto ya usa ese código de barras.", 409);
    if (/FOREIGN KEY|foreign key/.test(err.message) || err.code === "23503") throw new ReglaError("La receta usa un insumo que no existe.");
    throw err;
  }
  return clave;
}
async function borrarProducto(negocio, idProducto) {
  const [n] = await lote([
    ["UPDATE productos SET activo=0 WHERE negocio=? AND id=? AND activo=1", negocio, idProducto],
    ["UPDATE variantes SET activo=0,codigo=NULL WHERE negocio=? AND producto=?", negocio, idProducto],
  ]);
  if (!n) throw new ReglaError("Ese producto ya no existe.", 404);
}
async function guardarInsumo(negocio, usuario, cuerpo, idInsumo) {
  const i = InsumoSchema.parse(cuerpo);
  const clave = idInsumo ?? randomUUID();
  if (idInsumo) {
    const { changes } = await q("UPDATE insumos SET nombre=?,unidad=?,costo=?,minimo=? WHERE negocio=? AND id=? AND activo=1", i.nombre, i.unidad, aCentavos(i.costo), aMilesimas(i.minimo), negocio, clave);
    if (!changes) throw new ReglaError("Ese insumo ya no existe.", 404);
  } else
    await lote([
      ["INSERT INTO insumos(negocio,id,nombre,unidad,costo,existencia,minimo) VALUES(?,?,?,?,?,0,?)", negocio, clave, i.nombre, i.unidad, aCentavos(i.costo), aMilesimas(i.minimo)],
      ...inicial(negocio, usuario, "insumo", clave, i.existencia),
    ]);
  return clave;
}

const escribirNegocio = (id, usuario, nombre, moneda) => {
  const ahora = new Date();
  return [
    ["INSERT INTO negocios VALUES(?,?,?,?,?,?,?)", id, usuario.id, nombre, moneda, "prueba", ahora.toISOString(), new Date(+ahora + 14 * DIA).toISOString()],
    ["INSERT INTO miembros VALUES(?,?,?,?)", id, usuario.id, "dueno", ahora.toISOString()],
  ];
};

/* ---------- Copia de los datos guardados por la versión anterior ---------- */
async function leerAnterior(cuenta) {
  const filas = (await q("SELECT key,value FROM workspace WHERE account=?", cuenta)).rows;
  if (!filas.length) return null;
  // Se carga solo aquí: arrastra las herramientas de la versión 2.0 (Excel, PDF) y alargaría cada arranque.
  const { BusinessSchema } = await import("./business.mjs");
  const leer = (key) => {
    try {
      return JSON.parse(filas.find((f) => f.key === key)?.value ?? "null");
    } catch {
      return null;
    }
  };
  const perfil = BusinessSchema.safeParse(leer("crewflow.business.v1"));
  if (!perfil.success || !perfil.data.id || !perfil.data.nombre.trim()) return null;
  const ventas = leer(`crewflow.sales.v1.${perfil.data.id}`)?.ventas;
  return { perfil: perfil.data, ventas: Array.isArray(ventas) ? ventas.filter((v) => v?.id && v.fecha && Array.isArray(v.items) && !v.anulada) : [] };
}
async function copiarAnterior(usuario) {
  const previo = await leerAnterior(usuario.id);
  if (!previo) throw new ReglaError("No hay un negocio anterior para copiar.", 404);
  const { perfil, ventas } = previo;
  const negocio = randomUUID();
  const ids = new Map(perfil.productos.map((p) => [p.id || p.nombre, randomUUID()]));
  const unidad = (u) => ({ pieza: "pieza", piezas: "pieza", pza: "pieza", kg: "kg", kilo: "kg", kilos: "kg", g: "g", gramos: "g", l: "l", litro: "l", litros: "l", ml: "ml" })[u.trim().toLowerCase()] ?? "pieza";
  const escrituras = [
    ...escribirNegocio(negocio, usuario, perfil.nombre.trim().slice(0, 120), /^[A-Z]{3}$/.test(perfil.moneda) ? perfil.moneda : "MXN"),
    ...perfil.productos.filter((p) => p.nombre.trim()).flatMap((p) => {
      const producto = randomUUID();
      const variante = ids.get(p.id || p.nombre);
      const v = { id: variante, talla: "", color: "", codigo: "", precio: p.precio ?? 0, costo: (p.costo_ingredientes ?? 0) + (p.empaque ?? 0), minimo: 0 };
      return [
        ["INSERT INTO productos(negocio,id,nombre,categoria,tipo) VALUES(?,?,?,?,?)", negocio, producto, p.nombre.trim().slice(0, 120), "", "simple"],
        ...escribirVariante(negocio, producto, v, 0, true),
        ...inicial(negocio, usuario, "variante", variante, p.existencias ?? 0),
      ];
    }),
    ...perfil.operaciones.inventario.filter((i) => i.insumo.trim()).flatMap((i) => {
      const insumo = randomUUID();
      return [
        ["INSERT INTO insumos(negocio,id,nombre,unidad,costo,existencia,minimo) VALUES(?,?,?,?,0,0,0)", negocio, insumo, i.insumo.trim().slice(0, 120), unidad(i.unidad)],
        ...inicial(negocio, usuario, "insumo", insumo, i.cantidad ?? 0),
      ];
    }),
    // Historial: no mueve existencias, porque la versión anterior ya las había descontado.
    ...ventas.flatMap((v) => {
      const total = aCentavos(v.total);
      const descuento = aCentavos(v.descuento);
      const fecha = new Date(v.fecha);
      if (Number.isNaN(+fecha)) return [];
      const id = randomUUID();
      return [
        ["INSERT INTO ventas VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", negocio, id, usuario.id, fecha.toISOString(), new Date().toISOString(), "version_anterior", v.metodo in { efectivo: 1, tarjeta: 1, transferencia: 1 } ? v.metodo : "efectivo", total + descuento, descuento, total, v.recibido == null ? null : aCentavos(v.recibido), 0],
        ...v.items.map((i, n) => ["INSERT INTO venta_lineas VALUES(?,?,?,?,?,?,?,?,?)", negocio, id, n, ids.get(i.id) ?? null, String(i.nombre ?? "Producto").slice(0, 200), aCentavos(i.precio), 0, aMilesimas(i.cantidad), Math.round(aCentavos(i.precio) * (Number(i.cantidad) || 0))]),
      ];
    }),
  ];
  await lote(escrituras);
  return negocio;
}

/* ---------- Importaciones ---------- */
const leerImportaciones = async (negocio) =>
  num((await q("SELECT id,tipo,archivo,fecha,cuantos,total,desde,hasta,deshecha FROM importaciones WHERE negocio=? ORDER BY fecha DESC LIMIT 20", negocio)).rows, "cuantos", "total");
const yaImportada = async (negocio, id) => (await q("SELECT id FROM importaciones WHERE negocio=? AND id=?", negocio, id)).rows.length > 0;

/** Qué ventas del archivo ya se habían importado, y cuántas cobró la caja en esas mismas fechas. */
async function revisarVentas(negocio, cuerpo) {
  const { claves, desde, hasta } = z.object({ claves: z.array(z.string().min(1).max(300)).max(5000), desde: z.iso.datetime(), hasta: z.iso.datetime() }).parse(cuerpo);
  const porHuella = new Map(claves.map((c) => [huella(c), c]));
  const todas = [...porHuella.keys()];
  const partes = await Promise.all(Array.from({ length: Math.ceil(todas.length / 1000) }, (_, i) => todas.slice(i * 1000, (i + 1) * 1000)).map((p) => q(`SELECT clave FROM importacion_ventas WHERE negocio=? AND clave IN (${p.map(() => "?").join(",")})`, negocio, ...p)));
  const caja = await q("SELECT COUNT(*) AS n FROM ventas WHERE negocio=? AND origen='caja' AND fecha>=? AND fecha<=?", negocio, desde, hasta);
  return { repetidas: partes.flatMap((p) => p.rows.map((r) => porHuella.get(r.clave))), enCaja: Number(caja.rows[0].n) };
}
async function importarVentas(negocio, usuario, cuerpo) {
  const entrada = ImportarVentasSchema.parse(cuerpo);
  if (entrada.ventas.some((v) => v.lineas.some((l) => l.nuevo != null && !entrada.nuevos[l.nuevo]))) throw new ReglaError("Solicitud inválida.");
  if (await yaImportada(negocio, entrada.id)) return { ok: true, repetida: true };
  const r = calcularImportacion(await leerCatalogo(negocio), entrada, randomUUID);
  const ahora = new Date().toISOString();
  const fechas = r.ventas.map((v) => v.fecha = new Date(v.fecha).toISOString()).sort();
  const previo = JSON.stringify({ productos: r.nuevos.map((n) => n.producto) });
  try {
    await lote([
      ...insertar("importaciones", [[negocio, entrada.id, "ventas", entrada.archivo, ahora, usuario.id, r.ventas.length, r.ventas.reduce((a, v) => a + v.total, 0), fechas[0], fechas.at(-1), previo, null]]),
      // Si otra importación guardó una de estas ventas mientras se revisaba, la llave repetida cancela todo.
      ...insertar("importacion_ventas", r.ventas.map((v) => [negocio, huella(v.clave), v.id, entrada.id])),
      ...insertar("productos", r.nuevos.map((n) => [negocio, n.producto, n.nombre, "", "simple", 1])),
      ...insertar("variantes", r.nuevos.map((n) => [negocio, n.variante, n.producto, 0, "", "", n.codigo || null, n.precio, 0, 0, 0, 1])),
      ...insertar("ventas", r.ventas.map((v) => [negocio, v.id, usuario.id, v.fecha, ahora, "archivo", v.metodo, v.subtotal, 0, v.total, null, v.costo])),
      ...insertar("venta_lineas", r.ventas.flatMap((v) => v.lineas.map((l, n) => [negocio, v.id, n, l.variante, l.nombre, l.precio, l.costo, l.cantidad, l.importe]))),
      ...insertar("movimientos", r.ventas.flatMap((v) => v.movimientos.map((m, n) => [negocio, `${v.id}:${n}`, v.fecha, usuario.id, m.tipo, m.clase, m.articulo, m.cantidad, v.id, ""]))),
      ...porArticulo(r.ventas.flatMap((v) => v.movimientos)).map((m) => existencia(negocio, m)),
    ]);
  } catch (err) {
    if (!esRepetido(err)) throw err;
    if (await yaImportada(negocio, entrada.id)) return { ok: true, repetida: true };
    throw new ReglaError("El catálogo o las ventas cambiaron mientras revisabas. Vuelve a elegir el archivo.", 409);
  }
  return { ok: true };
}
async function importarProductos(negocio, usuario, cuerpo) {
  const entrada = ImportarProductosSchema.parse(cuerpo);
  if (await yaImportada(negocio, entrada.id)) return { ok: true, repetida: true };
  const r = compararProductos(entrada.filas, await leerCatalogo(negocio));
  const nuevos = r.nuevos.map((p) => ({ ...p, id: randomUUID(), variantes: p.variantes.map((v) => ({ ...v, id: randomUUID() })) }));
  const agregadas = r.agregadas.map((a) => ({ producto: a.producto, ...a.variante, id: randomUUID() }));
  const cuantos = nuevos.length + agregadas.length + r.cambios.length;
  if (!cuantos) throw new ReglaError("El archivo no tiene productos nuevos ni cambios.");
  const ahora = new Date().toISOString();
  const deltas = [
    ...[...nuevos.flatMap((p) => p.variantes), ...agregadas].map((v) => ({ tipo: "inicial", clase: "variante", articulo: v.id, cantidad: v.existencia })),
    ...r.cambios.filter((c) => "existencia" in c.despues).map((c) => ({ tipo: "conteo", clase: "variante", articulo: c.variante, cantidad: c.despues.existencia - c.antes.existencia })),
  ].filter((m) => m.cantidad);
  const previo = JSON.stringify({ productos: nuevos.map((p) => p.id), variantes: agregadas.map((v) => v.id), cambios: r.cambios.map(({ variante, antes, despues }) => ({ variante, antes, despues })) });
  try {
    await lote([
      ...insertar("importaciones", [[negocio, entrada.id, "productos", entrada.archivo, ahora, usuario.id, cuantos, 0, null, null, previo, null]]),
      ...insertar("productos", nuevos.map((p) => [negocio, p.id, p.nombre, p.categoria, p.tipo, 1])),
      ...insertar("variantes", [...nuevos.flatMap((p) => p.variantes.map((v, n) => [p.id, n, v])), ...agregadas.map((v) => [v.producto, 500, v])].map(([producto, orden, v]) => [negocio, v.id, producto, orden, v.talla, v.color, v.codigo || null, v.precio, v.costo, 0, v.minimo, 1])),
      ...r.cambios.flatMap(({ variante, despues }) => Object.entries(despues).filter(([k]) => k !== "existencia").map(([k, valor]) => [`UPDATE variantes SET ${COLUMNAS[k]}=? WHERE negocio=? AND id=?`, valor, negocio, variante])),
      ...insertar("movimientos", deltas.map((m, n) => [negocio, `${entrada.id}:${n}`, ahora, usuario.id, m.tipo, m.clase, m.articulo, m.cantidad, null, "Importado de archivo"])),
      ...deltas.map((m) => existencia(negocio, m)),
    ]);
  } catch (err) {
    if (!esRepetido(err)) throw err;
    if (await yaImportada(negocio, entrada.id)) return { ok: true, repetida: true };
    throw new ReglaError("Un código de barras del archivo ya lo usa otro producto. Vuelve a elegir el archivo para revisarlo.", 409);
  }
  return { ok: true };
}
const COLUMNAS = { precio: "precio", costo: "costo", minimo: "minimo", codigo: "codigo" };

/** Deja todo como antes del archivo, sin tocar lo que se hizo después. */
async function deshacerImportacion(negocio, usuario, id) {
  const fila = (await q("SELECT tipo,previo,deshecha FROM importaciones WHERE negocio=? AND id=?", negocio, id)).rows[0];
  if (!fila) throw new ReglaError("No encontramos esa importación.", 404);
  if (fila.deshecha) throw new ReglaError("Esa importación ya se había deshecho.", 409);
  const previo = JSON.parse(fila.previo);
  const ahora = new Date().toISOString();
  const suyas = "(SELECT venta FROM importacion_ventas WHERE negocio=? AND importacion=?)";
  // Un producto creado por el archivo se retira solo si nadie lo ha usado después.
  const retirar = (p) => [
    ["UPDATE productos SET activo=0 WHERE negocio=? AND id=? AND NOT EXISTS (SELECT 1 FROM movimientos m JOIN variantes v ON v.negocio=m.negocio AND v.id=m.articulo WHERE m.negocio=productos.negocio AND v.producto=productos.id AND m.clase='variante')", negocio, p],
    ["UPDATE variantes SET activo=0,codigo=NULL WHERE negocio=? AND producto=? AND EXISTS (SELECT 1 FROM productos p WHERE p.negocio=variantes.negocio AND p.id=variantes.producto AND p.activo=0)", negocio, p],
  ];
  if (fila.tipo === "ventas") {
    const resta = (tabla, clase) => [`UPDATE ${tabla} SET existencia=existencia-COALESCE((SELECT SUM(m.cantidad) FROM movimientos m WHERE m.negocio=${tabla}.negocio AND m.clase='${clase}' AND m.articulo=${tabla}.id AND m.venta IN ${suyas}),0) WHERE negocio=?`, negocio, id, negocio];
    await lote([
      resta("variantes", "variante"),
      resta("insumos", "insumo"),
      ...["movimientos", "venta_lineas", "devoluciones"].map((t) => [`DELETE FROM ${t} WHERE negocio=? AND venta IN ${suyas}`, negocio, negocio, id]),
      [`DELETE FROM ventas WHERE negocio=? AND id IN ${suyas}`, negocio, negocio, id],
      ["DELETE FROM importacion_ventas WHERE negocio=? AND importacion=?", negocio, id],
      ...previo.productos.flatMap(retirar),
      ["UPDATE importaciones SET deshecha=? WHERE negocio=? AND id=?", ahora, negocio, id],
    ]);
    return;
  }
  await lote([
    ["UPDATE variantes SET existencia=existencia-COALESCE((SELECT SUM(m.cantidad) FROM movimientos m WHERE m.negocio=variantes.negocio AND m.clase='variante' AND m.articulo=variantes.id AND m.id LIKE ?),0) WHERE negocio=?", `${id}:%`, negocio],
    ["DELETE FROM movimientos WHERE negocio=? AND id LIKE ?", negocio, `${id}:%`],
    // Un precio que el dueño volvió a cambiar después del archivo se respeta.
    ...previo.cambios.flatMap(({ variante, antes, despues }) => Object.keys(despues).filter((k) => k !== "existencia").map((k) => [`UPDATE variantes SET ${COLUMNAS[k]}=? WHERE negocio=? AND id=? AND ${COLUMNAS[k]}=?`, antes[k] || (k === "codigo" ? null : 0), negocio, variante, despues[k]])),
    ...previo.productos.flatMap(retirar),
    ...previo.variantes.map((v) => ["UPDATE variantes SET activo=0,codigo=NULL WHERE negocio=? AND id=? AND NOT EXISTS (SELECT 1 FROM movimientos m WHERE m.negocio=variantes.negocio AND m.clase='variante' AND m.articulo=variantes.id)", negocio, v]),
    ["UPDATE importaciones SET deshecha=? WHERE negocio=? AND id=?", ahora, negocio, id],
  ]);
}

/* ---------- Turnos de caja ---------- */
const COLUMNAS_TURNO = "t.id,t.cuenta,t.abierta,t.fondo,t.cerrada,t.contado,t.esperado,t.nota,a.name AS cajero";
/** Turnos con su resumen calculado ahora: una venta sin internet que llegó tarde ya cuenta. */
async function resumirTurnos(negocio, filas) {
  if (!filas.length) return [];
  const turnos = num(filas, "fondo", "contado", "esperado");
  const desde = turnos.map((t) => t.abierta).sort()[0];
  const [todos, v, d, e] = await Promise.all([
    q("SELECT id,cuenta,abierta,cerrada FROM turnos WHERE negocio=? AND (cerrada IS NULL OR cerrada>=?)", negocio, desde),
    q("SELECT cuenta,fecha,metodo,total FROM ventas WHERE negocio=? AND origen='caja' AND fecha>=?", negocio, desde),
    q("SELECT d.cuenta,d.fecha,v.metodo,v.total FROM devoluciones d JOIN ventas v ON v.negocio=d.negocio AND v.id=d.venta WHERE d.negocio=? AND d.fecha>=?", negocio, desde),
    q("SELECT turno,tipo,monto,motivo,fecha FROM turno_efectivo WHERE negocio=? AND fecha>=? ORDER BY fecha DESC", negocio, desde),
  ]);
  const efectivo = num(e.rows, "monto");
  const datos = { ventas: num(v.rows, "total"), devoluciones: num(d.rows, "total"), efectivo };
  return turnos.map((t) => ({ ...t, efectivo: efectivo.filter((m) => m.turno === t.id), resumen: resumirTurno(t, todos.rows, datos) }));
}
const turnosAbiertos = async (negocio) => (await q(`SELECT ${COLUMNAS_TURNO} FROM turnos t JOIN accounts a ON a.id=t.cuenta WHERE t.negocio=? AND t.cerrada IS NULL ORDER BY t.abierta`, negocio)).rows;
// El cajero cuenta a ciegas: no recibe cuánto debería haber hasta que cierra.
const sinEsperado = ({ resumen, ...t }) => ({ ...t, ventas: resumen.ventas });
async function abrirTurno(negocio, usuario, cuerpo) {
  const { id, fondo } = AbrirSchema.parse(cuerpo);
  try {
    await q("INSERT INTO turnos(negocio,id,cuenta,abierta,fondo) VALUES(?,?,?,?,?)", negocio, id, usuario.id, new Date().toISOString(), aCentavos(fondo));
  } catch (err) {
    if (!esRepetido(err)) throw err;
    if (!(await q("SELECT id FROM turnos WHERE negocio=? AND id=? AND cuenta=?", negocio, id, usuario.id)).rows.length) throw new ReglaError("Ya tienes una caja abierta. Ciérrala antes de abrir otra.", 409);
  }
}
async function turnoPropio(negocio, usuario, rol, id) {
  const t = (await q(`SELECT ${COLUMNAS_TURNO} FROM turnos t JOIN accounts a ON a.id=t.cuenta WHERE t.negocio=? AND t.id=?`, negocio, id)).rows[0];
  if (!t || (rol !== "dueno" && t.cuenta !== usuario.id)) throw new ReglaError("No encontramos esa caja.", 404);
  return t;
}
async function moverEfectivo(negocio, usuario, rol, turno, cuerpo) {
  const m = EfectivoSchema.parse(cuerpo);
  await turnoPropio(negocio, usuario, rol, turno);
  try {
    const { changes } = await q("INSERT INTO turno_efectivo SELECT negocio,CAST(? AS TEXT),id,CAST(? AS TEXT),CAST(? AS TEXT),CAST(? AS TEXT),CAST(? AS BIGINT),CAST(? AS TEXT) FROM turnos WHERE negocio=? AND id=? AND cerrada IS NULL", m.id, usuario.id, new Date().toISOString(), m.tipo, aCentavos(m.monto), m.motivo, negocio, turno);
    if (!changes) throw new ReglaError("Esa caja ya se cerró.", 409);
  } catch (err) {
    if (!esRepetido(err)) throw err;
  }
}
async function cerrarTurno(negocio, usuario, rol, id, cuerpo) {
  const { contado, nota } = CerrarSchema.parse(cuerpo);
  const t = await turnoPropio(negocio, usuario, rol, id);
  if (!t.cerrada) {
    const cerrada = new Date().toISOString();
    const [{ resumen }] = await resumirTurnos(negocio, [{ ...t, cerrada }]);
    await q("UPDATE turnos SET cerrada=?,contado=?,esperado=?,nota=? WHERE negocio=? AND id=? AND cerrada IS NULL", cerrada, aCentavos(contado), resumen.esperado, nota, negocio, id);
  }
  // Se relee: si dos personas cerraron a la vez, vale lo que quedó guardado.
  return (await resumirTurnos(negocio, [await turnoPropio(negocio, usuario, rol, id)]))[0];
}

/* ---------- Lo que decide el dueño sobre las propuestas ---------- */
async function cambiarPrecios(negocio, cuerpo) {
  const { cambios } = PreciosSchema.parse(cuerpo);
  await lote(cambios.map((c) => ["UPDATE variantes SET precio=? WHERE negocio=? AND id=? AND activo=1", aCentavos(c.precio), negocio, c.variante]));
}
async function decidir(negocio, cuerpo) {
  const { clave, decision } = z.object({ clave: z.string().min(1).max(100), decision: z.enum(["aprobada", "descartada"]) }).parse(cuerpo);
  await q("INSERT INTO decisiones VALUES(?,?,?,?) ON CONFLICT(negocio,clave) DO UPDATE SET decision=excluded.decision,fecha=excluded.fecha", negocio, clave, decision, new Date().toISOString());
}
const leerPedidos = async (negocio) =>
  num((await q("SELECT id,fecha,estado,lineas,total FROM pedidos WHERE negocio=? AND estado='camino' ORDER BY fecha DESC LIMIT 50", negocio)).rows, "total").map((p) => ({ ...p, lineas: JSON.parse(p.lineas) }));
async function pedir(negocio, usuario, cuerpo) {
  const entrada = PedidoSchema.parse(cuerpo);
  const { lineas, total } = armarPedido(await leerCatalogo(negocio), entrada);
  try {
    await q("INSERT INTO pedidos VALUES(?,?,?,?,'camino',?,?,NULL)", negocio, entrada.id, usuario.id, new Date().toISOString(), JSON.stringify(lineas), total);
  } catch (err) {
    if (!esRepetido(err)) throw err;
  }
}
async function cerrarPedido(negocio, usuario, id, estado, cuerpo) {
  const p = (await q("SELECT estado,lineas FROM pedidos WHERE negocio=? AND id=?", negocio, id)).rows[0];
  if (!p) throw new ReglaError("No encontramos ese pedido.", 404);
  if (p.estado !== "camino") throw new ReglaError("Ese pedido ya se había cerrado.", 409);
  const ahora = new Date().toISOString();
  const entran = estado === "recibido" ? recibirPedido(JSON.parse(p.lineas), RecibirSchema.parse(cuerpo)) : [];
  try {
    // Un pedido se cierra una sola vez: si otra persona ya lo recibió o canceló, la llave repetida anula todo el lote.
    await lote([["INSERT INTO decisiones VALUES(?,?,?,?)", negocio, `pedido:${id}`, estado, ahora], ["UPDATE pedidos SET estado=?,cerrado=? WHERE negocio=? AND id=? AND estado='camino'", estado, ahora, negocio, id], ...entran.flatMap((m, n) => [movimiento(negocio, `${id}:${n}`, ahora, usuario.id, m), existencia(negocio, m)])]);
  } catch (err) {
    if (!esRepetido(err)) throw err;
    throw new ReglaError("Ese pedido ya se había cerrado.", 409);
  }
}

/* ---------- Catálogo para que los clientes pidan por WhatsApp ---------- */
const leerPublico = async (negocio) => {
  const c = (await q("SELECT codigo,telefono,activo FROM catalogos WHERE negocio=?", negocio)).rows[0];
  return c ? { ...c, activo: Boolean(Number(c.activo)) } : null;
};
async function publicar(negocio, cuerpo) {
  const { telefono, activo } = z.object({ telefono: z.string().transform((t) => t.replace(/\D/g, "").replace(/^52(?=\d{10}$)/, "")).pipe(z.string().regex(/^\d{10}$/)), activo: z.boolean() }).parse(cuerpo);
  await q("INSERT INTO catalogos VALUES(?,?,?,?) ON CONFLICT(negocio) DO UPDATE SET telefono=excluded.telefono,activo=excluded.activo", negocio, randomBytes(9).toString("base64url"), telefono, Number(activo));
  return leerPublico(negocio);
}
/** Público y sin cuenta: solo nombre, precios y si hay existencias. Nunca cantidades ni costos. */
export async function catalogoPublico(codigo) {
  const c = (await q("SELECT c.negocio,c.telefono,n.nombre,n.prueba_hasta FROM catalogos c JOIN negocios n ON n.id=c.negocio WHERE c.codigo=? AND c.activo=1", codigo)).rows[0];
  if (!c || !(await accesoDe({ id: c.negocio, prueba_hasta: c.prueba_hasta })).activo) return null;
  const catalogo = await leerCatalogo(c.negocio);
  const { insumos } = indice(catalogo);
  return { nombre: c.nombre, telefono: `52${c.telefono}`, productos: catalogo.productos.filter((p) => p.variantes.length).map((p) => ({ nombre: p.nombre, categoria: p.categoria, variantes: p.variantes.map((v) => ({ id: v.id.slice(0, 8), talla: v.talla, color: v.color, precio: v.precio, hay: disponible(v, insumos) >= 1000 })) })) };
}

/* ---------- Equipo ---------- */
async function invitar(negocio) {
  const codigo = randomBytes(24).toString("base64url");
  await q("INSERT INTO invitaciones VALUES(?,?,?,?,NULL)", huella(codigo), negocio, "cajero", Date.now() + 7 * DIA);
  return codigo;
}
async function unirse(usuario, cuerpo) {
  const clave = huella(z.object({ codigo: z.string().min(1).max(100) }).parse(cuerpo).codigo);
  const inv = (await q("SELECT negocio,usada_por,expira FROM invitaciones WHERE codigo=?", clave)).rows[0];
  if (!inv || inv.usada_por || Number(inv.expira) <= Date.now()) throw new ReglaError("La invitación venció o ya se usó. Pide otra al dueño.", 410);
  await lote([
    ["UPDATE invitaciones SET usada_por=? WHERE codigo=? AND usada_por IS NULL", usuario.id, clave],
    // Si dos personas abren el enlace a la vez, solo entra quien quedó anotado.
    ["INSERT INTO miembros SELECT negocio,usada_por,rol,CAST(? AS TEXT) FROM invitaciones WHERE codigo=? AND usada_por=? ON CONFLICT DO NOTHING", new Date().toISOString(), clave, usuario.id],
  ]);
  return inv.negocio;
}

/* ---------- Rutas ---------- */
// Vercel acepta cuerpos de hasta 4.5 MB.
const IMPORTACION = 4_000_000;
async function resumen(negocio, catalogo, pedidos = []) {
  const desde = new Date(Date.now() - 28 * DIA).toISOString();
  const [c, primera] = await Promise.all([
    q("SELECT clase,articulo,SUM(cantidad) AS cantidad FROM movimientos WHERE negocio=? AND fecha>=? AND tipo IN ('venta','devolucion','merma') GROUP BY clase,articulo", negocio, desde),
    q("SELECT MIN(fecha) AS fecha FROM movimientos WHERE negocio=? AND tipo='venta'", negocio),
  ]);
  const inicio = primera.rows[0]?.fecha;
  const dias = inicio ? Math.min(28, Math.max(1, (Date.now() - Date.parse(inicio)) / DIA)) : 0;
  return { compras: sugerirCompras(catalogo, num(c.rows, "cantidad").map((x) => ({ ...x, cantidad: -x.cantidad })), dias, new Set(pedidos.flatMap((p) => p.lineas.map((l) => l.articulo)))), dias: Math.floor(dias) };
}

async function ruta(req, url, usuario, leer, ia) {
  const [seccion = "", idRuta, accion] = url.pathname.slice("/api/tienda".length).split("/").filter(Boolean);
  const pedido = `${req.method} ${seccion}${idRuta ? "/:id" : ""}${accion ? `/${accion}` : ""}`;
  const negocios = await negociosDe(usuario.id);
  // Rutas que no necesitan un negocio todavía.
  if (pedido === "POST crear") {
    const id = randomUUID();
    const { nombre, moneda } = CrearSchema.parse(await leer());
    if (negocios.filter((n) => n.rol === "dueno").length >= 5) throw new ReglaError("Puedes tener hasta 5 negocios.", 409);
    await lote(escribirNegocio(id, usuario, nombre, moneda));
    return { negocio: id };
  }
  if (pedido === "POST copiar") {
    if (negocios.some((n) => n.rol === "dueno")) throw new ReglaError("Tus datos ya se copiaron.", 409);
    return { negocio: await copiarAnterior(usuario) };
  }
  if (pedido === "POST unirse") return { negocio: await unirse(usuario, await leer()) };

  const pedidoId = url.searchParams.get("negocio");
  const actual = pedidoId ? negocios.find((n) => n.id === pedidoId) : negocios[0];
  if (pedidoId && !actual) throw new ReglaError("No tienes acceso a ese negocio.", 403);
  if (pedido === "GET ") {
    if (!actual) {
      const previo = await leerAnterior(usuario.id);
      return { usuario, negocios, anterior: previo && { nombre: previo.perfil.nombre, productos: previo.perfil.productos.length, ventas: previo.ventas.length } };
    }
    const dueno = actual.rol === "dueno";
    const catalogo = await leerCatalogo(actual.id);
    const pedidos = dueno ? await leerPedidos(actual.id) : [];
    const [ventas, avisos, importaciones, acceso, abiertos, decisiones, revisar, publico] = await Promise.all([
      leerVentas(actual.id, dueno ? { desde: new Date(Date.now() - 28 * DIA).toISOString() } : { desde: new Date(Date.now() - DIA).toISOString(), cuenta: usuario.id }),
      dueno ? resumen(actual.id, catalogo, pedidos) : null,
      dueno ? leerImportaciones(actual.id) : [],
      accesoDe(actual),
      turnosAbiertos(actual.id).then((t) => resumirTurnos(actual.id, t)),
      dueno ? q("SELECT clave,decision,fecha FROM decisiones WHERE negocio=? AND fecha>=? AND clave NOT LIKE 'pedido:%'", actual.id, new Date(Date.now() - 30 * DIA).toISOString()) : { rows: [] },
      dueno ? q("SELECT r.venta,r.motivo,v.fecha,v.total FROM por_revisar r JOIN ventas v ON v.negocio=r.negocio AND v.id=r.venta WHERE r.negocio=? AND r.revisada IS NULL ORDER BY v.fecha DESC LIMIT 50", actual.id) : { rows: [] },
      dueno ? leerPublico(actual.id) : null,
    ]);
    const mio = abiertos.find((t) => t.cuenta === usuario.id);
    const compartido = turnoDe(abiertos, usuario.id, new Date().toISOString());
    const extra = {
      acceso, pedidos, publico, decisiones: decisiones.rows.map((x) => ({ ...x })), porRevisar: num(revisar.rows, "total"),
      turnos: dueno ? abiertos : mio ? [sinEsperado(mio)] : [], turnoAjeno: !mio && compartido ? compartido.cajero : null,
      ia: { activa: ia.activa, lectura: ia.activa && acceso.plan !== "basico" },
    };
    return { usuario, negocios, actual, catalogo: dueno ? catalogo : sinCostos(catalogo), ventas: dueno ? ventas : ventas.map(ventaSinCosto), recortadas: ventas.length === MAX_VENTAS, avisos, importaciones, ...extra };
  }
  if (!actual) throw new ReglaError("Primero crea tu negocio.", 409);
  const n = actual.id;
  const acceso = req.method === "GET" ? null : await accesoDe(actual);

  // Lo que hace un cajero: cobrar y llevar su propia caja.
  if (pedido === "POST ventas") {
    const r = await venderServidor(n, usuario, actual.rol, acceso, await leer());
    return actual.rol === "dueno" ? r : { ...r, venta: ventaSinCosto(r.venta) };
  }
  const cobro = ["cobro", "cobro/:id"].includes(pedido.split(" ")[1]);
  if (acceso && !acceso.activo && !cobro && pedido !== "POST turnos/:id/cerrar") throw vencido(actual.rol);
  if (pedido === "POST turnos") { await abrirTurno(n, usuario, await leer()); return { ok: true }; }
  if (pedido === "POST turnos/:id/efectivo") { await moverEfectivo(n, usuario, actual.rol, idRuta, await leer()); return { ok: true }; }
  if (pedido === "POST turnos/:id/cerrar") return { turno: await cerrarTurno(n, usuario, actual.rol, idRuta, await leer()) };
  if (actual.rol !== "dueno") throw new ReglaError("Solo el dueño puede hacer esto.", 403);
  switch (pedido) {
    case "POST ventas/:id/devolver": await devolver(n, usuario, idRuta, await leer()); return { ok: true };
    case "POST ventas/:id/revisada": await q("UPDATE por_revisar SET revisada=? WHERE negocio=? AND venta=?", new Date().toISOString(), n, idRuta); return { ok: true };
    case "GET turnos": return { turnos: await resumirTurnos(n, (await q(`SELECT ${COLUMNAS_TURNO} FROM turnos t JOIN accounts a ON a.id=t.cuenta WHERE t.negocio=? AND t.cerrada IS NOT NULL ORDER BY t.cerrada DESC LIMIT 30`, n)).rows) };
    case "POST precios": await cambiarPrecios(n, await leer()); return { ok: true };
    case "POST decisiones": await decidir(n, await leer()); return { ok: true };
    case "POST pedidos": await pedir(n, usuario, await leer()); return { ok: true };
    case "POST pedidos/:id/recibir": await cerrarPedido(n, usuario, idRuta, "recibido", await leer()); return { ok: true };
    case "POST pedidos/:id/cancelar": await cerrarPedido(n, usuario, idRuta, "cancelado"); return { ok: true };
    case "PUT publico": return publicar(n, await leer());
    case "POST cobro": return suscribir(actual, await leer());
    case "POST cobro/:id":
      if (idRuta === "actualizar") { await actualizar(actual); return { ok: true }; }
      if (idRuta === "cancelar") { await cancelar(actual); return { ok: true }; }
      break;
    case "POST preguntar": {
      if (!ia.activa) throw new ReglaError("Las preguntas abiertas se activan al conectar la IA en el servidor.", 503);
      const entrada = PreguntaSchema.parse(await leer());
      const catalogo = await leerCatalogo(n);
      const [ventas, avisos] = await Promise.all([leerVentas(n, { desde: new Date(Date.now() - 28 * DIA).toISOString() }), leerPedidos(n).then((p) => resumen(n, catalogo, p))]);
      return conUso(usuario.id, "pregunta", () => preguntar({ actual, catalogo, ventas, avisos }, entrada, { llm: ia.llm }));
    }
    case "POST leer": {
      if (!ia.activa) throw new ReglaError("La lectura de fotos y dictado se activa al conectar la IA en el servidor.", 503);
      if (acceso.plan === "basico") throw new ReglaError("La lectura de fotos y dictado es del plan con más IA.", 403);
      const entrada = LeerSchema.parse(await leer(IMPORTACION));
      const catalogo = await leerCatalogo(n);
      return conUso(usuario.id, "lectura", () => leerNotas(catalogo, entrada, { llm: ia.llm }));
    }
    case "GET ventas": {
      const rango = z.object({ desde: z.iso.datetime(), hasta: z.iso.datetime() }).parse(Object.fromEntries(url.searchParams));
      const ventas = await leerVentas(n, rango);
      return { ventas, recortadas: ventas.length === MAX_VENTAS };
    }
    case "POST importar/:id":
      if (idRuta === "revisar") return revisarVentas(n, await leer(IMPORTACION));
      if (idRuta === "ventas") return importarVentas(n, usuario, await leer(IMPORTACION));
      if (idRuta === "productos") return importarProductos(n, usuario, await leer(IMPORTACION));
      break;
    case "POST importar/:id/deshacer": await deshacerImportacion(n, usuario, idRuta); return { ok: true };
    case "POST ajustes": await ajustar(n, usuario, await leer()); return { ok: true };
    case "POST productos": return { id: await guardarProducto(n, usuario, await leer()) };
    case "PUT productos/:id": return { id: await guardarProducto(n, usuario, await leer(), idRuta) };
    case "DELETE productos/:id": await borrarProducto(n, idRuta); return { ok: true };
    case "POST insumos": return { id: await guardarInsumo(n, usuario, await leer()) };
    case "PUT insumos/:id": return { id: await guardarInsumo(n, usuario, await leer(), idRuta) };
    case "GET movimientos":
      return { movimientos: num((await q("SELECT m.id,m.fecha,m.tipo,m.clase,m.articulo,m.cantidad,m.motivo,a.name AS quien FROM movimientos m LEFT JOIN accounts a ON a.id=m.cuenta WHERE m.negocio=? AND m.tipo<>'historial' AND NOT EXISTS (SELECT 1 FROM movimientos h WHERE h.negocio=m.negocio AND h.venta=m.venta AND h.tipo='historial' AND h.articulo=m.articulo) ORDER BY m.fecha DESC LIMIT 200", n)).rows, "cantidad") };
    case "GET ajustes-cuenta": {
      const [equipo, uso] = await Promise.all([
        q("SELECT a.id,a.name AS nombre,a.email AS correo,m.rol FROM miembros m JOIN accounts a ON a.id=m.cuenta WHERE m.negocio=? ORDER BY m.creado", n),
        usoDelMes(usuario.id),
      ]);
      // El dueño ve qué parte usó, no el costo en dólares del proveedor.
      return { equipo: equipo.rows.map((x) => ({ ...x })), planes: PLANES, ia: { usado: uso.tope ? Math.min(1, uso.gastado / uso.tope) : 1, llamadas: uso.llamadas, plan: uso.plan } };
    }
    case "POST invitaciones": return { codigo: await invitar(n) };
    case "DELETE equipo/:id": {
      const { changes } = await q("DELETE FROM miembros WHERE negocio=? AND cuenta=? AND rol<>'dueno'", n, idRuta);
      if (!changes) throw new ReglaError("Esa persona ya no está en el equipo.", 404);
      return { ok: true };
    }
  }
  throw new ReglaError("No encontrado.", 404);
}

export async function tiendaRoute(req, res, url, readBody, usuario, ia = { activa: false }) {
  const responder = (status, valor) => {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify(valor));
  };
  if (!usuario) {
    req.resume();
    return responder(401, { message: "Inicia sesión." });
  }
  const leer = async (max = 500000) => {
    const cuerpo = await readBody(req, max);
    if (cuerpo === null) throw new ReglaError("La solicitud es demasiado grande.", 413);
    try {
      return JSON.parse(cuerpo.toString("utf8") || "{}");
    } catch {
      throw new ReglaError("Solicitud inválida.");
    }
  };
  try {
    responder(200, await ruta(req, url, { id: usuario.id, name: usuario.name, email: usuario.email }, leer, ia));
  } catch (err) {
    req.resume();
    if (err instanceof z.ZodError) return responder(400, { message: err.issues[0]?.code === "custom" ? err.issues[0].message : "Revisa los datos e intenta de nuevo." });
    if (err instanceof ReglaError || err instanceof TopeError) return responder(err.status, { message: err.message });
    // Fallas del proveedor de IA: se explican sin tumbar la tienda.
    if (/\/(preguntar|leer)$/.test(url.pathname)) {
      console.error(err);
      return responder(502, { message: ia.explicar?.(err) ?? "La IA no respondió. Intenta de nuevo en un momento." });
    }
    throw err;
  }
}
