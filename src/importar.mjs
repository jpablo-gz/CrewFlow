// Importación de ventas y productos desde Excel o CSV. Puro: lo usan la pantalla, la tienda de ejemplo y el servidor.
// No usa IA: las columnas se reconocen por su nombre y el dueño confirma antes de guardar.
import { z } from "zod";
import { aCentavos, aMilesimas, costoVariante, indice, METODOS, nombreVariante, ReglaError } from "./comercio.mjs";

export const MAX_FILAS = 5000;
export const normal = (t) => String(t ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/* ---------- Columnas ---------- */
export const CAMPOS = {
  ventas: {
    fecha: ["Fecha", true, "fecha,dia,date,fecha y hora,fecha hora,fecha de venta,fecha venta,fecha de emision,created at"],
    hora: ["Hora", false, "hora,time,hora de venta"],
    producto: ["Producto", true, "producto,articulo,item,descripcion,nombre,concepto,nombre del producto,nombre del articulo,item name,product,product name,lineitem name"],
    talla: ["Talla o tamaño", false, "talla,tamano,size,variante,variant,presentacion"],
    color: ["Color", false, "color"],
    codigo: ["Código", false, "codigo,sku,codigo de barras,barcode,clave,ref,referencia,upc,ean,codigo del producto"],
    cantidad: ["Cantidad", false, "cantidad,cant,qty,quantity,unidades,piezas,pzas,pza,articulos vendidos,cantidad vendida"],
    precio: ["Precio unitario", false, "precio,precio unitario,p unitario,price,unit price,precio de venta,precio venta,valor unitario"],
    total: ["Total", false, "total,importe,monto,venta neta,ventas netas,net sales,subtotal,amount,total venta,importe total,ventas brutas,gross sales"],
    folio: ["Folio o ticket", false, "folio,ticket,recibo,no de venta,numero de venta,numero de recibo,numero de ticket,no ticket,receipt number,receipt,id venta,venta,orden,order,nota,transaccion,id"],
    metodo: ["Forma de pago", false, "metodo de pago,forma de pago,pago,payment,payment type,payment method,metodo,tipo de pago,medio de pago"],
    estado: ["Estado", false, "estado,status,estatus,tipo de recibo,receipt type"],
  },
  productos: {
    nombre: ["Producto", true, "producto,articulo,item,descripcion,nombre,nombre del producto,nombre del articulo,item name,product,product name,title,titulo"],
    precio: ["Precio de venta", true, "precio,precio de venta,precio venta,price,precio publico,precio al publico,precio menudeo,pvp"],
    costo: ["Costo", false, "costo,cost,precio de compra,precio compra,precio costo,precio de costo,costo unitario,purchase cost,cost per item"],
    existencia: ["Existencias", false, "existencia,existencias,stock,inventario,in stock,cantidad,cant,disponible,unidades,cantidad en existencia,qty,quantity,piezas"],
    codigo: ["Código", false, "codigo,sku,codigo de barras,barcode,clave,ref,referencia,upc,ean,codigo del producto"],
    categoria: ["Categoría", false, "categoria,departamento,familia,linea,category,tipo,grupo"],
    talla: ["Talla o tamaño", false, "talla,tamano,size,variante,variant,presentacion"],
    color: ["Color", false, "color"],
    minimo: ["Mínimo", false, "minimo,stock minimo,inventario minimo,inv minimo,existencia minima,low stock,punto de reorden,min"],
  },
};
const SINONIMOS = Object.fromEntries(Object.entries(CAMPOS).map(([tipo, campos]) => [tipo, Object.entries(campos).flatMap(([campo, [, , lista]]) => lista.split(",").map((s, i) => [campo, s, i]))]));

// "Nombre del cliente" o "Costo de venta" contienen palabras útiles, pero no son lo que buscamos.
const AJENAS = /\b(cliente|customer|vendedor|cajero|empleado|employee|usuario|sucursal|tienda|telefono|correo|email|rfc|iva|impuestos?|tax|descuentos?|discounts?|propina|utilidad|ganancia|margen|profit|proveedor|vendor)\b/;
/** { campo: columna }. Primero nombres exactos; después, los que contienen la palabra. */
export function reconocer(encabezado, tipo) {
  const pares = encabezado.flatMap((titulo, col) => {
    const t = normal(titulo);
    if (!t || AJENAS.test(t) || (tipo === "ventas" && /\b(costo|cost)\b/.test(t))) return [];
    return SINONIMOS[tipo].flatMap(([campo, s, orden]) => (t === s ? [[1000 - orden, campo, col]] : s.length > 2 && ` ${t} `.includes(` ${s} `) ? [[s.length, campo, col]] : []));
  });
  const mapa = {};
  const usadas = new Set();
  for (const [, campo, col] of pares.sort((a, b) => b[0] - a[0] || a[2] - b[2])) {
    if (campo in mapa || usadas.has(col)) continue;
    mapa[campo] = col;
    usadas.add(col);
  }
  return mapa;
}
const obligatorias = (tipo) => Object.entries(CAMPOS[tipo]).filter(([, c]) => c[1]).map(([k]) => k);
export const faltan = (tipo, mapa) => [...obligatorias(tipo).filter((c) => mapa[c] == null), ...(tipo === "ventas" && mapa.precio == null && mapa.total == null ? ["total"] : [])];

/** Encuentra el encabezado aunque el archivo empiece con el nombre del negocio o un título. */
export function analizar(tablas, tipoDeseado) {
  let mejor = null;
  for (const tabla of tablas)
    for (const [n, fila] of tabla.filas.slice(0, 20).entries()) {
      if (fila.filter((c) => c != null && c !== "").length < 2) continue;
      for (const tipo of tipoDeseado ? [tipoDeseado] : ["ventas", "productos"]) {
        const mapa = reconocer(fila, tipo);
        // Completar lo obligatorio pesa más que reconocer muchas columnas sueltas.
        const puntos = Object.keys(mapa).length - faltan(tipo, mapa).length * 3;
        if (!mejor || puntos > mejor.puntos) mejor = { puntos, tipo, mapa, encabezado: fila.map((c) => texto(c)), filas: tabla.filas.slice(n + 1), primera: n + 2, hoja: tabla.nombre };
      }
    }
  if (!mejor) throw new ReglaError("El archivo no tiene una tabla con datos.");
  mejor.filas = mejor.filas.map((f, i) => ({ n: mejor.primera + i, c: f })).filter(({ c }) => c.some((x) => x != null && x !== ""));
  return mejor;
}

/* ---------- Valores ---------- */
const texto = (v) => (v == null ? "" : v instanceof Date ? v.toISOString() : String(v)).trim();
/** "$1,234.50", "1.234,50", "(80)" y números de Excel. null si no es un número. */
export function numero(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let t = texto(v).replace(/\b(mxn|mn|usd|pesos?|pzas?|pz|kg|uds?)\b\.?/gi, "").replace(/[$€\s\u00a0']/g, "");
  if (!t) return null;
  const negativo = /^\(.*\)$/.test(t) || t.startsWith("-") || t.endsWith("-");
  t = t.replace(/[()+-]/g, "");
  const coma = t.lastIndexOf(",");
  const punto = t.lastIndexOf(".");
  if (coma >= 0 && punto >= 0) t = coma > punto ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (coma >= 0) t = /^\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, "") : t.replace(",", ".");
  else if (/^\d{1,3}(\.\d{3}){2,}$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) return null;
  return negativo ? -Number(t) : Number(t);
}
const MESES = { ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12 };
function horaDe(t) {
  const m = /(\d{1,2}):(\d{2})(?::\d{2})?(?:\.\d+)?\s*([ap])?\.?\s*m?/i.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === "p" ? 12 : 0);
  return h < 24 && m[2] < 60 ? [h, Number(m[2])] : null;
}
/** { a, m, d, hora } con la hora de pared del archivo; `orden` es "dma" o "mda". */
function partesFecha(v, orden) {
  if (v instanceof Date) {
    // Excel guarda hora de pared: la biblioteca la entrega como si fuera UTC.
    const [h, min] = [v.getUTCHours(), v.getUTCMinutes()];
    return Number.isNaN(+v) ? null : { a: v.getUTCFullYear(), m: v.getUTCMonth() + 1, d: v.getUTCDate(), hora: h || min ? [h, min] : null };
  }
  if (typeof v === "number" && v > 20000 && v < 80000) return partesFecha(new Date(Math.round((v - 25569) * 86400) * 1000), orden);
  const t = texto(v);
  const largo = (a) => (a < 100 ? 2000 + a : a);
  let m = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t);
  if (m) return { a: +m[1], m: +m[2], d: +m[3], hora: horaDe(t.slice(m.index + m[0].length)) };
  m = /(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/.exec(t);
  if (m) return { a: largo(+m[3]), m: orden === "mda" ? +m[1] : +m[2], d: orden === "mda" ? +m[2] : +m[1], hora: horaDe(t.slice(m.index + m[0].length)) };
  // "18 de dic. de 2026", "18-dic-26", "Dec 18, 2026"
  const n = normal(t);
  m = /\b(\d{1,2}) (?:de )?([a-z]{3})[a-z]* (?:de |del )?(\d{4}|\d{2})\b/.exec(n);
  if (m && MESES[m[2]]) return { a: largo(+m[3]), m: MESES[m[2]], d: +m[1], hora: horaDe(t) };
  m = /\b([a-z]{3})[a-z]* (\d{1,2}) (\d{4})\b/.exec(n);
  if (m && MESES[m[1]]) return { a: +m[3], m: MESES[m[1]], d: +m[2], hora: horaDe(t) };
  return null;
}
function aFecha(p, hora) {
  if (!p) return null;
  const [h, min] = hora ?? p.hora ?? [12, 0];
  const f = new Date(p.a, p.m - 1, p.d, h, min);
  return f.getFullYear() === p.a && f.getMonth() === p.m - 1 && f.getDate() === p.d ? f : null;
}
/** Día/mes es lo normal en México; cambia solo si la columna lo contradice. `duda` pide confirmarlo en pantalla. */
export function ordenFechas(valores, ahora = new Date()) {
  const pares = valores.filter((v) => typeof v === "string").map((v) => /^\s*(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(v)).filter(Boolean);
  if (!pares.length) return { orden: "dma", duda: false };
  if (pares.some((p) => p[1] > 12)) return { orden: "dma", duda: false };
  if (pares.some((p) => p[2] > 12)) return { orden: "mda", duda: false };
  const futuras = (orden) => valores.filter((v) => aFecha(partesFecha(v, orden)) > ahora).length;
  return { orden: futuras("dma") > futuras("mda") ? "mda" : "dma", duda: true };
}
export function metodoDe(v) {
  const t = normal(v);
  if (/efectivo|cash|contado/.test(t)) return "efectivo";
  if (/tarjeta|card|debito|credito|visa|master|amex|terminal|tpv/.test(t)) return "tarjeta";
  if (/transfer|spei|deposito|banc|wire/.test(t)) return "transferencia";
  return "otro";
}

/* ---------- Coincidencias con el catálogo ---------- */
const piezas = (t) => normal(t).split(" ").filter(Boolean).sort();
export function buscador(catalogo) {
  const todas = [...indice(catalogo).variantes.values()];
  const porCodigo = new Map(todas.filter((v) => v.codigo).map((v) => [v.codigo.trim().toLowerCase(), v]));
  const porNombre = new Map();
  for (const v of todas) {
    const clave = piezas(nombreVariante(v.producto, v)).join(" ");
    // Dos variantes indistinguibles por nombre no se adivinan.
    porNombre.set(clave, porNombre.has(clave) ? null : v);
  }
  const listas = todas.map((v) => [v, new Set(piezas(nombreVariante(v.producto, v)))]);
  return {
    exacta: ({ codigo, producto, talla, color }) => (codigo && porCodigo.get(codigo.toLowerCase())) || porNombre.get(piezas([producto, talla, color].join(" ")).join(" ")) || null,
    parecida(nombre) {
      const b = piezas(nombre);
      let mejor = null;
      for (const [v, a] of listas) {
        const comunes = b.filter((p) => a.has(p)).length;
        const puntos = comunes / (a.size + b.length - comunes);
        if (puntos >= 0.5 && (!mejor || puntos > mejor.puntos)) mejor = { puntos, v };
      }
      return mejor?.v ?? null;
    },
  };
}

// "Total", "Subtotal", "Gran total", "Totales del día", "Total general".
const esTotal = (t) => /^(gran |sub ?)?total(es)?( general| ventas?| mxn| del? .*)?$/.test(normal(t));

/* ---------- Ventas ---------- */
/**
 * Convierte las filas en ventas. Las filas con el mismo folio y día forman un ticket.
 * `clave` identifica la venta entre archivos: dos filas idénticas en el mismo archivo son dos ventas (llevan contador),
 * pero volver a subirlas produce las mismas claves.
 */
export function leerVentas({ filas, mapa }, catalogo, { orden = "dma", ahora = new Date() } = {}) {
  const de = (f, campo) => (mapa[campo] == null ? null : f.c[mapa[campo]]);
  const { exacta, parecida } = buscador(catalogo);
  const omitidas = [];
  const tickets = new Map();
  const desconocidos = new Map();
  let previa = null;
  for (const f of filas) {
    const fuera = (motivo) => omitidas.push({ n: f.n, texto: [de(f, "fecha"), de(f, "producto"), de(f, "total")].map(texto).filter(Boolean).join(" · ").slice(0, 120), motivo });
    const producto = texto(de(f, "producto")).slice(0, 120);
    let folio = texto(de(f, "folio")).slice(0, 60);
    let fecha = aFecha(partesFecha(de(f, "fecha"), orden), horaDe(de(f, "hora") instanceof Date ? de(f, "hora").toISOString().slice(11, 16) : texto(de(f, "hora"))));
    if (esTotal(producto)) { fuera("Fila de totales o vacía"); continue; }
    // Algunos sistemas escriben fecha y folio solo en la primera línea del ticket.
    if (!texto(de(f, "fecha")) && !folio && producto && previa?.folio) ({ fecha, folio } = previa);
    if (!producto && !texto(de(f, "codigo"))) { fuera(texto(de(f, "fecha")) ? "Sin producto" : "Fila de totales o vacía"); continue; }
    if (!fecha) { fuera("No se entiende la fecha"); continue; }
    if (fecha > +ahora + 86400000) { fuera("Fecha futura"); continue; }
    if (fecha.getFullYear() < 2000) { fuera("No se entiende la fecha"); continue; }
    if (/cancel|anulad|devol|reembols|refund|void/.test(normal(de(f, "estado")))) { fuera("Cancelada o devuelta"); continue; }
    const cant = mapa.cantidad == null || texto(de(f, "cantidad")) === "" ? 1 : numero(de(f, "cantidad"));
    const precio = numero(de(f, "precio"));
    const total = numero(de(f, "total"));
    if (cant == null || cant === 0) { fuera("No se entiende la cantidad"); continue; }
    if (precio == null && total == null) { fuera("Sin precio ni total"); continue; }
    if (cant < 0 || total < 0 || precio < 0) { fuera("Cancelada o devuelta"); continue; }
    previa = { fecha, folio };
    const l = { producto: producto || texto(de(f, "codigo")), talla: texto(de(f, "talla")).slice(0, 40), color: texto(de(f, "color")).slice(0, 40), codigo: texto(de(f, "codigo")).slice(0, 64), cantidad: aMilesimas(cant), precio: precio == null ? null : aCentavos(precio), total: total == null ? null : aCentavos(total) };
    const dia = `${fecha.getFullYear()}-${fecha.getMonth() + 1}-${fecha.getDate()}`;
    const clave = folio ? `${folio}|${dia}` : `fila ${f.n}`;
    const t = tickets.get(clave) ?? { folio, fecha, metodo: mapa.metodo == null ? "otro" : metodoDe(de(f, "metodo")), lineas: [] };
    t.lineas.push(l);
    tickets.set(clave, t);
  }
  const veces = new Map();
  const ventas = [...tickets.values()].map((t) => {
    // Si el total se repite en todas las líneas y no cuadra con precio × cantidad, es el total del ticket.
    const delTicket = t.lineas.length > 1 && t.lineas.every((l) => l.total === t.lineas[0].total && l.precio != null) && t.lineas.some((l) => Math.abs((l.precio * l.cantidad) / 1000 - l.total) > 100);
    const lineas = t.lineas.map((l) => {
      const importe = l.total == null || delTicket ? Math.round((l.precio * l.cantidad) / 1000) : l.total;
      const v = exacta(l);
      const nombre = v ? nombreVariante(v.producto, v) : nombreVariante({ nombre: l.producto }, l).slice(0, 200);
      const id = normal(`${l.codigo} ${nombre}`);
      if (!v) {
        const d = desconocidos.get(id) ?? { id, nombre, codigo: l.codigo, precio: l.precio ?? Math.round((importe * 1000) / l.cantidad), veces: 0, parecida: parecida(nombre)?.id ?? null };
        d.veces++;
        desconocidos.set(id, d);
      }
      return { id, nombre, variante: v?.id ?? null, cantidad: l.cantidad, importe };
    });
    const total = lineas.reduce((a, l) => a + l.importe, 0);
    const base = t.folio ? `f|${normal(t.folio)}|${t.fecha.toISOString()}|${total}` : `s|${t.fecha.toISOString()}|${normal(`${t.lineas[0].codigo} ${t.lineas[0].producto} ${t.lineas[0].talla} ${t.lineas[0].color}`)}|${t.lineas[0].cantidad}|${total}`;
    const vez = (veces.get(base) ?? 0) + 1;
    veces.set(base, vez);
    return { clave: `${base}|${vez}`.slice(0, 300), folio: t.folio, fecha: t.fecha.toISOString(), metodo: t.metodo, total, lineas };
  });
  return { ventas: ventas.sort((a, b) => (a.fecha < b.fecha ? 1 : -1)), omitidas, desconocidos: [...desconocidos.values()].sort((a, b) => b.veces - a.veces) };
}

/** Aplica lo que el dueño decidió para cada producto desconocido: id de variante, "crear" o "registrar" (sin inventario). */
export function armarVentas({ ventas, desconocidos }, decisiones, repetidas = new Set()) {
  const crear = desconocidos.filter((d) => decisiones[d.id] === "crear");
  const nuevos = crear.map((d) => ({ nombre: d.nombre.slice(0, 120), codigo: d.codigo, precio: d.precio }));
  const destino = new Map(desconocidos.map((d) => [d.id, crear.includes(d) ? { nuevo: crear.indexOf(d) } : ["crear", "registrar", undefined].includes(decisiones[d.id]) ? {} : { variante: decisiones[d.id] }]));
  return {
    nuevos,
    ventas: ventas.filter((v) => !repetidas.has(v.clave)).map(({ clave, fecha, metodo, lineas }) => ({ clave, fecha, metodo, lineas: lineas.map((l) => ({ nombre: l.nombre, cantidad: l.cantidad, importe: l.importe, ...(l.variante ? { variante: l.variante } : destino.get(l.id)) })) })),
  };
}

const entero = z.number().int().min(0).max(1e12);
const idTexto = z.string().regex(/^[\w-]{1,64}$/);
export const METODOS_TODOS = { ...METODOS, otro: "Sin dato" };
export const ImportarVentasSchema = z.object({
  id: z.uuid(),
  archivo: z.string().trim().max(200).default(""),
  descontar: z.boolean(),
  nuevos: z.array(z.object({ nombre: z.string().trim().min(1).max(120), codigo: z.string().trim().max(64).default(""), precio: entero })).max(1000),
  ventas: z.array(z.object({
    clave: z.string().min(1).max(300),
    fecha: z.iso.datetime(),
    metodo: z.enum(Object.keys(METODOS_TODOS)),
    lineas: z.array(z.object({ nombre: z.string().min(1).max(200), cantidad: entero.min(1), importe: entero, variante: idTexto.optional(), nuevo: z.number().int().min(0).optional() })).min(1).max(500),
  })).min(1).max(MAX_FILAS),
});

/**
 * Ventas importadas: el importe es el del archivo y el costo, el actual del catálogo.
 * Sin descontar, cada salida lleva su contraparte "historial": el ritmo de venta se conoce y las existencias no cambian.
 * Un producto recién creado nunca descuenta, porque todavía no se sabe cuánto hay.
 */
export function calcularImportacion(catalogo, entrada, idDe) {
  const { variantes, insumos } = indice(catalogo);
  const nuevos = entrada.nuevos.map((n) => ({ ...n, producto: idDe(), variante: idDe() }));
  const usados = new Set([...variantes.values()].map((v) => v.codigo).filter(Boolean));
  for (const n of nuevos) {
    if (usados.has(n.codigo)) n.codigo = "";
    if (n.codigo) usados.add(n.codigo);
  }
  const ventas = entrada.ventas.map((v) => {
    const salidas = new Map();
    const sale = (clase, articulo, n, real) => {
      const s = salidas.get(`${clase}:${articulo}`) ?? { clase, articulo, n: 0, real };
      s.n += n;
      salidas.set(`${clase}:${articulo}`, s);
    };
    const lineas = v.lineas.map((l) => {
      const nuevo = l.nuevo == null ? null : nuevos[l.nuevo];
      const x = l.variante && variantes.get(l.variante);
      if (l.variante && !x) throw new ReglaError("Un producto elegido ya no existe. Revisa el archivo de nuevo.", 409);
      if (x?.receta?.length) for (const r of x.receta) sale("insumo", r.insumo, Math.round((r.cantidad * l.cantidad) / 1000), true);
      else if (x) sale("variante", x.id, l.cantidad, true);
      else if (nuevo) sale("variante", nuevo.variante, l.cantidad, false);
      return { variante: x?.id ?? nuevo?.variante ?? null, nombre: l.nombre, precio: Math.round((l.importe * 1000) / l.cantidad), costo: x ? costoVariante(x, insumos) : 0, cantidad: l.cantidad, importe: l.importe };
    });
    const total = lineas.reduce((a, l) => a + l.importe, 0);
    const movimientos = [...salidas.values()].filter((s) => s.n).flatMap(({ clase, articulo, n, real }) => [
      { tipo: "venta", clase, articulo, cantidad: -n },
      ...(entrada.descontar && real ? [] : [{ tipo: "historial", clase, articulo, cantidad: n }]),
    ]);
    return { id: idDe(), clave: v.clave, fecha: v.fecha, metodo: v.metodo, subtotal: total, descuento: 0, total, recibido: null, costo: lineas.reduce((a, l) => a + Math.round((l.costo * l.cantidad) / 1000), 0), lineas, movimientos };
  });
  return { nuevos, ventas };
}
/** Suma de movimientos por artículo: lo que de verdad cambian las existencias. */
export function porArticulo(movimientos) {
  const m = new Map();
  for (const x of movimientos) {
    const k = `${x.clase}:${x.articulo}`;
    m.set(k, { clase: x.clase, articulo: x.articulo, cantidad: (m.get(k)?.cantidad ?? 0) + x.cantidad });
  }
  return [...m.values()].filter((x) => x.cantidad);
}

/* ---------- Productos ---------- */
const opcional = entero.nullable();
export const ImportarProductosSchema = z.object({
  id: z.uuid(),
  archivo: z.string().trim().max(200).default(""),
  filas: z.array(z.object({
    n: z.number().int(), nombre: z.string().trim().min(1).max(120), categoria: z.string().trim().max(60), talla: z.string().trim().max(40), color: z.string().trim().max(40), codigo: z.string().trim().max(64),
    precio: opcional, costo: opcional, existencia: opcional, minimo: opcional,
  })).min(1).max(MAX_FILAS),
});
export function leerProductos({ filas, mapa }) {
  const de = (f, campo) => (mapa[campo] == null ? null : f.c[mapa[campo]]);
  const omitidas = [];
  const buenas = [];
  for (const f of filas) {
    const nombre = texto(de(f, "nombre"));
    const fuera = (motivo) => omitidas.push({ n: f.n, texto: nombre.slice(0, 120) || f.c.map(texto).filter(Boolean).join(" · ").slice(0, 120), motivo });
    if (!nombre || esTotal(nombre)) { fuera("Fila de totales o vacía"); continue; }
    const dato = (campo, convertir) => {
      const v = numero(de(f, campo));
      // Otros sistemas exportan existencias negativas; aquí se entra en cero.
      return v == null ? null : convertir(Math.max(0, v));
    };
    buenas.push({
      n: f.n, nombre: nombre.slice(0, 120), categoria: texto(de(f, "categoria")).slice(0, 60), talla: texto(de(f, "talla")).slice(0, 40), color: texto(de(f, "color")).slice(0, 40), codigo: texto(de(f, "codigo")).slice(0, 64),
      precio: dato("precio", aCentavos), costo: dato("costo", aCentavos), existencia: dato("existencia", aMilesimas), minimo: dato("minimo", aMilesimas),
    });
  }
  return { filas: buenas, omitidas };
}
/** Compara con el catálogo: qué se crea, qué cambia, qué queda igual y qué no se puede usar. */
export function compararProductos(filas, catalogo) {
  const { variantes } = indice(catalogo);
  const codigos = new Map([...variantes.values()].filter((v) => v.codigo).map((v) => [v.codigo.toLowerCase(), v]));
  const porNombre = new Map(catalogo.productos.map((p) => [normal(p.nombre), p]));
  const nuevos = new Map();
  const r = { nuevos: [], agregadas: [], cambios: [], iguales: 0, omitidas: [] };
  const tocadas = new Set();
  const enArchivo = new Set();
  for (const f of filas) {
    const fuera = (motivo) => r.omitidas.push({ n: f.n, texto: nombreVariante(f, f), motivo });
    const cod = f.codigo.toLowerCase();
    const opcion = normal(`${f.talla} ${f.color}`);
    const producto = porNombre.get(normal(f.nombre));
    const v = (cod && codigos.get(cod)) || producto?.variantes.find((x) => normal(`${x.talla} ${x.color}`) === opcion);
    if (v) {
      if (tocadas.has(v.id)) { fuera("Repetido en el archivo"); continue; }
      tocadas.add(v.id);
      const completa = variantes.get(v.id);
      const receta = completa.producto.tipo === "receta";
      const despues = {};
      for (const k of receta ? ["precio"] : ["precio", "costo", "minimo", "existencia"]) if (f[k] != null && f[k] !== v[k]) despues[k] = f[k];
      if (cod && !v.codigo && !codigos.has(cod) && !enArchivo.has(cod)) { despues.codigo = f.codigo; enArchivo.add(cod); }
      if (Object.keys(despues).length) r.cambios.push({ n: f.n, variante: v.id, nombre: nombreVariante(completa.producto, completa), antes: Object.fromEntries(Object.keys(despues).map((k) => [k, v[k]])), despues });
      else r.iguales++;
      continue;
    }
    if (f.precio == null) { fuera("Falta el precio"); continue; }
    const variante = { talla: f.talla, color: f.color, codigo: cod && !enArchivo.has(cod) ? f.codigo : "", precio: f.precio, costo: f.costo ?? 0, existencia: f.existencia ?? 0, minimo: f.minimo ?? 0 };
    if (producto) {
      if (producto.tipo !== "variantes") { fuera("Ya existe sin tallas ni colores"); continue; }
      const clave = `${producto.id}|${opcion}`;
      if (tocadas.has(clave)) { fuera("Repetido en el archivo"); continue; }
      tocadas.add(clave);
      r.agregadas.push({ n: f.n, producto: producto.id, nombre: nombreVariante(producto, f), variante });
    } else {
      const nombre = normal(f.nombre);
      const p = nuevos.get(nombre) ?? { nombre: f.nombre, categoria: f.categoria, variantes: [], opciones: new Set() };
      if (p.opciones.has(opcion)) { fuera(opcion ? "Repetido en el archivo" : "Mismo nombre: agrega talla o color"); continue; }
      p.opciones.add(opcion);
      p.variantes.push(variante);
      nuevos.set(nombre, p);
    }
    if (cod) enArchivo.add(cod);
  }
  r.nuevos = [...nuevos.values()].map(({ opciones, ...p }) => ({ ...p, tipo: p.variantes.length > 1 || p.variantes[0].talla || p.variantes[0].color ? "variantes" : "simple" }));
  return r;
}

/* ---------- CSV ---------- */
export function leerCsv(t) {
  t = t.replace(/^\ufeff/, "");
  const primeras = t.split(/\r?\n/, 12).join("\n");
  const separador = [",", ";", "\t", "|"].map((s) => [s, primeras.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const filas = [[]];
  let celda = "";
  let dentro = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (dentro) {
      if (c !== '"') celda += c;
      else if (t[i + 1] === '"') { celda += '"'; i++; } else dentro = false;
    } else if (c === '"' && !celda.trim()) { celda = ""; dentro = true; } else if (c === separador) { filas.at(-1).push(celda); celda = ""; } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      filas.at(-1).push(celda);
      celda = "";
      filas.push([]);
    } else celda += c;
  }
  filas.at(-1).push(celda);
  return filas;
}
/** Los archivos viejos de Excel en español vienen en Windows-1252, no en UTF-8. */
export function aTexto(buffer) {
  const b = new Uint8Array(buffer);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("windows-1252").decode(b);
  }
}
