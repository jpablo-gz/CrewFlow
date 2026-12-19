// Reglas del comercio, sin base de datos ni red: las usan el servidor y la tienda de ejemplo.
// Dinero en centavos enteros; cantidades en milésimas enteras (1 pieza = 1000, 0.25 kg = 250).
import { z } from "zod";

export const METODOS = { efectivo: "Efectivo", tarjeta: "Tarjeta", transferencia: "Transferencia" };
export const TIPOS = { simple: "Un solo producto", variantes: "Con tallas o colores", receta: "Preparado con insumos" };
export const UNIDADES = ["pieza", "kg", "g", "l", "ml", "paquete"];
export const ROLES = { dueno: "Dueño", cajero: "Cajero" };

export class ReglaError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// "1.005e2" redondea bien donde 1.005 * 100 no.
export const aCentavos = (n) => Math.round(Number(`${Number(n) || 0}e2`)) || 0;
export const dePesos = (c) => c / 100;
export const aMilesimas = (n) => Math.round(Number(`${Number(n) || 0}e3`)) || 0;
export const deMilesimas = (m) => m / 1000;
const porCantidad = (centavos, milesimas) => Math.round((centavos * milesimas) / 1000);

/* ---------- Entradas ---------- */
const id = z.string().regex(/^[\w-]{1,64}$/);
const nombre = z.string().trim().min(1).max(120);
const pesos = z.number().finite().min(0).max(10_000_000);
const cantidad = z.number().finite().min(0).max(1_000_000);
const Receta = z.array(z.object({ insumo: id, cantidad: cantidad.positive() })).min(1).max(40);
export const VarianteSchema = z.object({
  id: id.optional(),
  talla: z.string().trim().max(40).default(""),
  color: z.string().trim().max(40).default(""),
  codigo: z.string().trim().max(64).default(""),
  precio: pesos,
  costo: pesos.default(0),
  minimo: cantidad.default(0),
  existencia: cantidad.default(0),
  receta: Receta.optional(),
});
export const ProductoSchema = z
  .object({
    id: id.optional(),
    nombre,
    categoria: z.string().trim().max(60).default(""),
    tipo: z.enum(Object.keys(TIPOS)),
    variantes: z.array(VarianteSchema).min(1).max(200),
  })
  .superRefine((p, ctx) => {
    const falla = (message) => ctx.addIssue({ code: "custom", message });
    if (p.tipo === "simple" && p.variantes.length !== 1) falla("Un producto simple tiene una sola presentación.");
    if (p.tipo === "receta" && p.variantes.some((v) => !v.receta)) falla("Agrega los insumos de la receta.");
    if (p.tipo !== "receta" && p.variantes.some((v) => v.receta)) falla("Solo los productos preparados llevan receta.");
    const vistos = p.variantes.map((v) => `${v.talla}|${v.color}`.toLowerCase());
    if (new Set(vistos).size !== vistos.length) falla("Hay dos variantes con la misma talla y color.");
    const codigos = p.variantes.map((v) => v.codigo).filter(Boolean);
    if (new Set(codigos).size !== codigos.length) falla("Hay dos variantes con el mismo código de barras.");
  });
export const InsumoSchema = z.object({
  id: id.optional(),
  nombre,
  unidad: z.enum(UNIDADES),
  costo: pesos.default(0),
  minimo: cantidad.default(0),
  existencia: cantidad.default(0),
});
export const VentaSchema = z.object({
  // Lo crea el dispositivo: reenviar la misma venta no la duplica.
  id: z.uuid(),
  fecha: z.iso.datetime().optional(),
  // Solo cuenta en ventas hechas sin internet: es lo que el cliente ya pagó.
  items: z.array(z.object({ variante: id, cantidad: cantidad.positive(), precio: pesos.optional() })).min(1).max(200),
  sinConexion: z.boolean().default(false),
  // Hora del dispositivo al enviar: corrige relojes adelantados o atrasados.
  enviada: z.iso.datetime().optional(),
  descuento: pesos.default(0),
  metodo: z.enum(Object.keys(METODOS)),
  recibido: pesos.nullable().default(null),
});
export const AjusteSchema = z.object({
  id: z.uuid(),
  tipo: z.enum(["compra", "conteo", "merma"]),
  clase: z.enum(["variante", "insumo"]),
  articulo: id,
  cantidad,
  motivo: z.string().trim().max(200).default(""),
});

/* ---------- Catálogo ---------- */
/** catalogo: { productos: [{ id, nombre, tipo, categoria, variantes: [...] }], insumos: [...] } en centavos y milésimas. */
export function indice(catalogo) {
  const variantes = new Map();
  for (const p of catalogo.productos) for (const v of p.variantes) variantes.set(v.id, { ...v, producto: p });
  return { variantes, insumos: new Map(catalogo.insumos.map((i) => [i.id, i])) };
}
export const nombreVariante = (p, v) => {
  const detalle = [v.talla, v.color].filter(Boolean).join(", ");
  return detalle ? `${p.nombre} (${detalle})` : p.nombre;
};
export const costoVariante = (v, insumos) =>
  v.receta?.length ? v.receta.reduce((a, r) => a + porCantidad(insumos.get(r.insumo)?.costo ?? 0, r.cantidad), 0) : v.costo;
/** Porciones que alcanzan con los insumos que hay, o la existencia de la variante. En milésimas. */
export const disponible = (v, insumos) =>
  v.receta?.length
    ? Math.min(...v.receta.map((r) => Math.floor(Math.max(0, insumos.get(r.insumo)?.existencia ?? 0) / r.cantidad))) * 1000
    : v.existencia;

/* ---------- Ventas ---------- */
/**
 * Calcula una venta con los precios del catálogo; nunca usa un precio enviado por el cliente,
 * salvo `cobrado`: una venta hecha sin internet ya se pagó y se registra como ocurrió, con aviso si el precio cambió.
 * Devuelve la venta, sus líneas, los movimientos de inventario y lo que quedó en negativo.
 * Una venta sin existencias se registra y se marca: el producto ya salió de la tienda.
 */
export function calcularVenta(catalogo, entrada, { cobrado = false } = {}) {
  const { variantes, insumos } = indice(catalogo);
  const juntas = new Map();
  const pagados = new Map(cobrado ? entrada.items.filter((i) => i.precio != null).map((i) => [i.variante, aCentavos(i.precio)]) : []);
  for (const i of entrada.items) juntas.set(i.variante, (juntas.get(i.variante) ?? 0) + aMilesimas(i.cantidad));
  const lineas = [...juntas].map(([idVariante, n]) => {
    const v = variantes.get(idVariante);
    if (!v) throw new ReglaError("Un producto del ticket ya no existe. Actualiza la caja.", 409);
    const precio = pagados.get(v.id) ?? v.precio;
    if (n % 1000 && !v.receta?.length && v.producto.tipo !== "simple") throw new ReglaError("Esta variante se vende por pieza.");
    return {
      variante: v.id,
      nombre: nombreVariante(v.producto, v),
      precio,
      costo: costoVariante(v, insumos) || 0,
      cantidad: n,
      importe: porCantidad(precio, n),
    };
  });
  const subtotal = lineas.reduce((a, l) => a + l.importe, 0);
  const descuento = aCentavos(entrada.descuento);
  if (descuento > subtotal) throw new ReglaError("El descuento es mayor que el total.");
  const total = subtotal - descuento;
  const recibido = entrada.metodo === "efectivo" && entrada.recibido != null ? aCentavos(entrada.recibido) : null;
  if (recibido != null && recibido < total) throw new ReglaError("El efectivo recibido no alcanza para el total.");

  const salidas = new Map();
  const salida = (clase, articulo, n) => {
    const clave = `${clase}:${articulo}`;
    const m = salidas.get(clave) ?? { tipo: "venta", clase, articulo, cantidad: 0 };
    m.cantidad -= n;
    salidas.set(clave, m);
  };
  for (const l of lineas) {
    const v = variantes.get(l.variante);
    if (v.receta?.length) for (const r of v.receta) salida("insumo", r.insumo, Math.round((r.cantidad * l.cantidad) / 1000));
    else salida("variante", v.id, l.cantidad);
  }
  const movimientos = [...salidas.values()].filter((m) => m.cantidad);
  const actual = (m) => (m.clase === "insumo" ? insumos.get(m.articulo) : variantes.get(m.articulo))?.existencia ?? 0;
  return {
    venta: { id: entrada.id, metodo: entrada.metodo, subtotal, descuento, total, recibido, costo: lineas.reduce((a, l) => a + porCantidad(l.costo, l.cantidad), 0) },
    lineas,
    movimientos,
    cambiaron: lineas.filter((l) => l.precio !== variantes.get(l.variante).precio).map((l) => ({ nombre: l.nombre, cobrado: l.precio, catalogo: variantes.get(l.variante).precio })),
    faltantes: movimientos.filter((m) => actual(m) + m.cantidad < 0).map(({ clase, articulo }) => ({ clase, articulo })),
  };
}

export const PreciosSchema = z.object({ cambios: z.array(z.object({ variante: id, precio: pesos.positive() })).min(1).max(200) });
export const PedidoSchema = z.object({ id: z.uuid(), lineas: z.array(z.object({ clase: z.enum(["variante", "insumo"]), articulo: id, cantidad: cantidad.positive() })).min(1).max(200) });
export const RecibirSchema = z.object({ lineas: z.array(z.object({ articulo: id, cantidad })).max(200) });
/** Convierte una lista de compra en un pedido con nombres y costos de hoy. */
export function armarPedido(catalogo, entrada) {
  const { variantes, insumos } = indice(catalogo);
  const lineas = entrada.lineas.map(({ clase, articulo, cantidad: n }) => {
    const x = (clase === "insumo" ? insumos : variantes).get(articulo);
    if (!x || x.receta?.length) throw new ReglaError("Un artículo de la lista ya no existe. Actualiza la página.", 409);
    const m = aMilesimas(n);
    return { clase, articulo, nombre: clase === "insumo" ? x.nombre : nombreVariante(x.producto, x), unidad: x.unidad ?? "pieza", cantidad: m, importe: porCantidad(x.costo ?? 0, m) };
  });
  return { lineas, total: lineas.reduce((a, l) => a + l.importe, 0) };
}
/** Lo que llegó de un pedido, como entradas de inventario. Una línea en cero no llegó. */
export const recibirPedido = (lineas, { lineas: llegaron }) => {
  const n = new Map(llegaron.map((l) => [l.articulo, aMilesimas(l.cantidad)]));
  return lineas.map((l) => ({ tipo: "compra", clase: l.clase, articulo: l.articulo, cantidad: n.get(l.articulo) ?? l.cantidad, motivo: "Pedido recibido" })).filter((m) => m.cantidad);
};

/** Compra y merma suman o restan; el conteo deja la existencia en lo contado. */
export function calcularAjuste(catalogo, a) {
  const { variantes, insumos } = indice(catalogo);
  const x = (a.clase === "insumo" ? insumos : variantes).get(a.articulo);
  if (!x) throw new ReglaError("Ese artículo ya no existe.", 404);
  if (x.receta?.length) throw new ReglaError("Los productos preparados se surten desde sus insumos.");
  const n = aMilesimas(a.cantidad);
  if (a.tipo !== "conteo" && !n) throw new ReglaError("Escribe una cantidad mayor que cero.");
  const delta = a.tipo === "conteo" ? n - x.existencia : a.tipo === "merma" ? -n : n;
  return { tipo: a.tipo, clase: a.clase, articulo: a.articulo, cantidad: delta, motivo: a.motivo };
}

/** Aplica movimientos a un catálogo en memoria (tienda de ejemplo). */
export function aplicar(catalogo, movimientos) {
  const suma = (clase, idArticulo) => movimientos.filter((m) => m.clase === clase && m.articulo === idArticulo).reduce((a, m) => a + m.cantidad, 0);
  return {
    productos: catalogo.productos.map((p) => ({ ...p, variantes: p.variantes.map((v) => ({ ...v, existencia: v.existencia + suma("variante", v.id) })) })),
    insumos: catalogo.insumos.map((i) => ({ ...i, existencia: i.existencia + suma("insumo", i.id) })),
  };
}

/** Lo que el cajero no debe ver: costos y márgenes. */
export const sinCostos = (catalogo) => ({
  productos: catalogo.productos.map((p) => ({ ...p, variantes: p.variantes.map(({ costo, ...v }) => v) })),
  insumos: catalogo.insumos.map(({ costo, ...i }) => i),
});

/* ---------- Avisos: los calcula el código, sin IA ---------- */
/**
 * Qué comprar: con al menos 7 días de registro usa el ritmo de salida; si no, el mínimo fijado.
 * `consumo`: [{ clase, articulo, cantidad }] total de los últimos `dias` días (positivo).
 */
export function sugerirCompras(catalogo, consumo, dias, enCamino = new Set(), cubrir = 14) {
  const articulos = [
    ...catalogo.insumos.map((i) => ({ clase: "insumo", id: i.id, nombre: i.nombre, unidad: i.unidad, existencia: i.existencia, minimo: i.minimo, costo: i.costo })),
    ...catalogo.productos.flatMap((p) =>
      p.tipo === "receta" ? [] : p.variantes.map((v) => ({ clase: "variante", id: v.id, nombre: nombreVariante(p, v), unidad: "pieza", existencia: v.existencia, minimo: v.minimo, costo: v.costo })),
    ),
  ];
  return articulos
    .map((a) => {
      const usado = consumo.find((c) => c.clase === a.clase && c.articulo === a.id)?.cantidad ?? 0;
      const diario = dias >= 7 ? usado / dias : 0;
      const alcanza = diario > 0 ? Math.max(0, a.existencia) / diario : null;
      const meta = Math.max(a.minimo * 2, diario * cubrir);
      const entero = a.unidad === "pieza" || a.unidad === "paquete" ? 1000 : 500;
      const comprar = Math.ceil(Math.max(0, meta - a.existencia) / entero) * entero;
      return { ...a, alcanza, comprar, importe: porCantidad(a.costo ?? 0, comprar) };
    })
    .filter((a) => a.comprar > 0 && !enCamino.has(a.id) && (a.existencia <= a.minimo || (a.alcanza != null && a.alcanza < 4)))
    .sort((a, b) => (a.alcanza ?? (a.existencia <= 0 ? 0 : 99)) - (b.alcanza ?? (b.existencia <= 0 ? 0 : 99)));
}
