// Lo que el equipo sabe de la tienda, calculado por código y sin IA. Lo usan el servidor y la tienda de ejemplo.
import { costoVariante, indice, nombreVariante } from "./comercio.mjs";

const DIA = 86400000;
export const AGENTES = ["valeria", "bruno", "sofia", "mateo"];
export const pesos = (c) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(c / 100);
const numero = (n) => n.toLocaleString("es-MX", { maximumFractionDigits: 2 });
const sinAcentos = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/* ---------- Periodos: cada quien cuenta el día con su hora local ---------- */
const formatos = new Map();
/** "2026-12-18" en la zona de la tienda. */
export function diaLocal(fecha, zona) {
  const f = formatos.get(zona) ?? new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" });
  formatos.set(zona, f);
  return f.format(new Date(fecha));
}
const restarDias = (dia, n) => new Date(Date.parse(`${dia}T12:00:00Z`) - n * DIA).toISOString().slice(0, 10);
const dias = new WeakMap();
function diaDe(venta, zona) {
  const previo = dias.get(venta);
  if (previo && previo.zona === zona) return previo.dia;
  const dia = diaLocal(venta.fecha, zona);
  dias.set(venta, { zona, dia });
  return dia;
}
/** Ventas válidas entre dos días, con su utilidad. `desde` y `hasta` cuentan hacia atrás: 0 es hoy. */
export function periodo(estado, desde, hasta, { zona, ahora = Date.now() } = {}) {
  const hoy = diaLocal(ahora, zona);
  const [a, b] = [restarDias(hoy, desde), restarDias(hoy, hasta)];
  const ventas = estado.ventas.filter((v) => {
    if (v.devuelta) return false;
    const d = diaDe(v, zona);
    return d >= a && d <= b;
  });
  const total = ventas.reduce((s, v) => s + v.total, 0);
  return { ventas, n: ventas.length, total, ganancia: total - ventas.reduce((s, v) => s + v.costo, 0), sinCosto: ventas.some((v) => v.lineas.some((l) => !l.costo)) };
}
export function vendidoPorProducto(estado, ventas) {
  const { variantes } = indice(estado.catalogo);
  const suma = new Map(estado.catalogo.productos.map((p) => [p.id, { producto: p, unidades: 0, total: 0, ganancia: 0 }]));
  for (const v of ventas)
    for (const l of v.lineas) {
      const s = suma.get(variantes.get(l.variante)?.producto.id);
      if (!s) continue;
      s.unidades += l.cantidad / 1000;
      s.total += l.importe;
      s.ganancia += l.importe - Math.round((l.costo * l.cantidad) / 1000);
    }
  return [...suma.values()].sort((a, b) => b.unidades - a.unidades);
}
const resumenProductos = (estado, opciones) => {
  const { insumos } = indice(estado.catalogo);
  return vendidoPorProducto(estado, periodo(estado, 27, 0, opciones).ventas).map((s) => {
    const precios = s.producto.variantes.map((v) => v.precio);
    const costo = Math.max(0, ...s.producto.variantes.map((v) => costoVariante(v, insumos)));
    const precio = precios[0] ?? 0;
    return { ...s, precio, costo, unico: new Set(precios).size === 1, margen: precio ? 1 - costo / precio : 0, existencia: s.producto.tipo === "receta" ? null : s.producto.variantes.reduce((a, y) => a + y.existencia, 0) / 1000 };
  });
};

/* ---------- Propuestas: reglas fijas con los datos de la tienda, cero tokens ---------- */
// Desde $100 se redondea a precios terminados en 9; abajo, al peso.
const redondo = (c) => (c >= 10000 ? Math.ceil((c + 100) / 1000) * 1000 - 100 : Math.ceil(c / 100) * 100);
const MARGEN_BAJO = 0.4;
export function propuestas(estado, opciones) {
  const { compras, dias } = estado.avisos;
  const ahora = opciones?.ahora ?? Date.now();
  const decidida = (clave, espera) => (estado.decisiones ?? []).some((d) => d.clave === clave && Date.parse(d.fecha) > ahora - espera * DIA);
  const salida = [];
  if (compras.length && !decidida("compra", 1)) {
    const total = compras.reduce((a, c) => a + c.importe, 0);
    const [x] = compras;
    const n = x.alcanza == null ? null : Math.round(x.alcanza);
    const dura = n == null ? "está por agotarse" : n < 1 ? "se acaba hoy" : `alcanza para ${n} ${n === 1 ? "día" : "días"}`;
    salida.push({ id: "compra", agente: "bruno", titulo: `Compra ${compras.length === 1 ? x.nombre : `${compras.length} artículos`}${total ? ` por ${pesos(total)}` : ""}`, porque: `${x.nombre} ${dura}. Con esto cubres unas dos semanas.`, boton: "Aprobar compra", compras, total });
  }
  const productos = resumenProductos(estado, opciones);
  // Con menos de dos semanas de ventas, un precio o una rebaja serían adivinanza.
  if (dias >= 14) {
    const bajo = productos.filter((s) => s.unidades && s.unico && s.costo > 0 && s.margen < MARGEN_BAJO && !decidida(`precio:${s.producto.id}`, 30)).sort((a, b) => a.margen - b.margen)[0];
    if (bajo) {
      const nuevo = redondo(Math.round(Math.max(bajo.precio * 1.05, Math.min(bajo.precio * 1.1, bajo.costo / (1 - MARGEN_BAJO)))));
      salida.push({ id: `precio:${bajo.producto.id}`, agente: "valeria", titulo: `Sube ${bajo.producto.nombre} de ${pesos(bajo.precio)} a ${pesos(nuevo)}`, porque: `Es tu margen más bajo: te deja ${Math.round(bajo.margen * 100)}%. Con el cambio sube a ${Math.round((1 - bajo.costo / nuevo) * 100)}%.`, boton: "Cambiar precio", producto: bajo.producto, nuevo });
    }
    // Lento: lo que hay tarda más de tres meses en salir al ritmo actual.
    const lento = productos.filter((s) => s.existencia >= 10 && s.unico && s.costo > 0 && s.unidades * (90 / 28) < s.existencia && !decidida(`promo:${s.producto.id}`, 30)).map((s) => ({ ...s, nuevo: redondo(Math.round(s.precio * 0.85) - 900) })).filter((s) => s.nuevo > s.costo * 1.1 && s.nuevo < s.precio && s.producto !== bajo?.producto).sort((a, b) => a.unidades / a.existencia - b.unidades / b.existencia)[0];
    if (lento) salida.push({ id: `promo:${lento.producto.id}`, agente: "sofia", titulo: `Rebaja ${lento.producto.nombre} a ${pesos(lento.nuevo)}`, porque: `Tienes ${numero(lento.existencia)} y vendiste ${numero(lento.unidades)} en cuatro semanas. Aún ganas ${pesos(lento.nuevo - lento.costo)} por pieza.`, boton: "Aplicar rebaja", producto: lento.producto, nuevo: lento.nuevo });
  }
  const top = productos.find((s) => s.unidades && (s.existencia == null || s.existencia >= 5) && !compras.some((c) => s.producto.variantes.some((v) => v.id === c.id)));
  if (top && salida.length < 3 && !decidida("publicar", 3))
    salida.push({ id: "publicar", agente: "mateo", titulo: `Publica tu ${top.producto.nombre.toLowerCase()} hoy`, porque: `Es de lo que más se vende: ${numero(top.unidades)} en cuatro semanas.`, boton: "Ver texto", texto: `${top.producto.nombre}, de lo más pedido en ${estado.actual.nombre}. ${top.unico ? "" : "Desde "}${pesos(Math.min(...top.producto.variantes.map((v) => v.precio)))}. ¡Te esperamos!` });
  return salida;
}

/* ---------- Preguntas frecuentes: se contestan con una cuenta, sin IA ---------- */
export const PREGUNTAS = ["¿Qué se vendió más esta semana?", "¿Cuánto gané esta semana?", "¿Qué me conviene comprar?", "¿Qué no se está vendiendo?"];
const CUANDO = "( (?:hoy|ayer|esta semana|(?:en )?(?:los )?ultimos 7 dias|este mes|(?:en )?(?:los )?ultimos 28 dias))?";
const REGLAS = [
  ["vendido", `que(?: producto)?(?: fue lo que)? (?:se vendio mas|se vende mas|vendi mas|he vendido mas)${CUANDO}`],
  ["vendido", `cual(?:es)? (?:es|son|fue|fueron) (?:el|los|mi|mis) (?:producto|productos)? ?mas vendidos?${CUANDO}`],
  ["ganancia", `cuanto (?:gane|he ganado|fue mi ganancia)${CUANDO}`],
  ["ventas", `cuanto (?:vendi|he vendido|llevo vendido|se vendio)${CUANDO}`],
  ["comprar", "que (?:me conviene|debo|tengo que|necesito|hay que) (?:comprar|surtir|resurtir)(?: hoy)?"],
  ["comprar", "que (?:se esta acabando|esta por acabarse|esta por agotarse|me falta)"],
  ["lento", "que no se (?:esta vendiendo|vende|mueve|esta moviendo)"],
  ["lento", "que (?:es lo que )?se vende menos"],
].map(([tema, re]) => [tema, new RegExp(`^${re}$`)]);
const PERIODOS = { hoy: [0, 0, "Hoy"], ayer: [1, 1, "Ayer"], semana: [6, 0, "Últimos 7 días"], mes: [27, 0, "Últimos 28 días"] };
const cualPeriodo = (t = "") => PERIODOS[/hoy/.test(t) ? "hoy" : /ayer/.test(t) ? "ayer" : /mes|28/.test(t) ? "mes" : "semana"];

/** Respuesta calculada, o null si la pregunta necesita a la IA. */
export function responder(pregunta, estado, opciones) {
  const t = sinAcentos(pregunta).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  const [tema, cuando] = REGLAS.map(([nombre, re]) => [nombre, re.exec(t)]).filter(([, m]) => m).map(([nombre, m]) => [nombre, m[1]])[0] ?? [];
  if (!tema) return null;
  if (tema === "comprar") {
    const c = estado.avisos.compras;
    if (!c.length) return { agente: "bruno", texto: "Por ahora nada: no hay artículos bajo su mínimo ni por acabarse.", filas: [], fuente: "Existencias y ventas de 28 días" };
    const total = c.reduce((a, x) => a + x.importe, 0);
    return { agente: "bruno", texto: `${c.length === 1 ? "Un artículo necesita" : `${c.length} artículos necesitan`} compra.${total ? ` Suman ${pesos(total)}.` : ""}`, filas: c.slice(0, 6).map((x) => [x.nombre, `${numero(x.comprar / 1000)} ${x.unidad}`]), fuente: "Existencias y ventas de 28 días" };
  }
  if (tema === "lento") {
    const l = resumenProductos(estado, opciones).filter((s) => s.existencia == null || s.existencia > 0).slice(-4).reverse();
    if (!l.length) return { agente: "sofia", texto: "Todavía no hay productos con existencias para comparar.", filas: [] };
    return { agente: "sofia", texto: `Lo que menos se mueve es ${l[0].producto.nombre}: ${numero(l[0].unidades)} en cuatro semanas.`, filas: l.map((s) => [s.producto.nombre, `${numero(s.unidades)} vendidos${s.existencia == null ? "" : `, hay ${numero(s.existencia)}`}`]), fuente: "Últimos 28 días" };
  }
  const [a, b, fuente] = cualPeriodo(cuando);
  const p = periodo(estado, a, b, opciones);
  if (!p.n) return { agente: "valeria", texto: "No hay ventas registradas en ese periodo.", filas: [], fuente };
  const lista = vendidoPorProducto(estado, p.ventas).filter((s) => s.unidades);
  if (tema === "vendido") {
    if (!lista.length) return null;
    return { agente: "sofia", texto: `${lista[0].producto.nombre}: ${numero(lista[0].unidades)} vendidos por ${pesos(lista[0].total)}.`, filas: lista.slice(0, 5).map((s) => [s.producto.nombre, `${numero(s.unidades)}, ${pesos(s.total)}`]), fuente };
  }
  if (tema === "ventas") return { agente: "valeria", texto: `Vendiste ${pesos(p.total)} en ${p.n} ${p.n === 1 ? "venta" : "ventas"}.`, filas: lista.sort((x, y) => y.total - x.total).slice(0, 4).map((s) => [s.producto.nombre, pesos(s.total)]), fuente };
  return { agente: "valeria", texto: `Ganaste ${pesos(p.ganancia)} sobre ventas de ${pesos(p.total)}: ${Math.round((p.ganancia / Math.max(1, p.total)) * 100)}%. No incluye renta, sueldos ni comisiones.${p.sinCosto ? " Hay productos sin costo registrado: la ganancia real es menor." : ""}`, filas: lista.sort((x, y) => y.ganancia - x.ganancia).slice(0, 4).map((s) => [s.producto.nombre, pesos(s.ganancia)]), fuente };
}

/** Resumen de ayer para leerlo o compartirlo. Null si no hubo ventas. */
export function resumenAyer(estado, opciones) {
  const p = periodo(estado, 1, 1, opciones);
  if (!p.n) return null;
  const antes = periodo(estado, 8, 8, opciones);
  const top = vendidoPorProducto(estado, p.ventas)[0];
  const cambio = antes.total ? Math.round((p.total / antes.total - 1) * 100) : null;
  return [
    `Ayer vendiste ${pesos(p.total)} en ${p.n} ${p.n === 1 ? "venta" : "ventas"}${cambio == null ? "" : cambio === 0 ? ", igual que hace una semana" : `, ${Math.abs(cambio)}% ${cambio > 0 ? "más" : "menos"} que el mismo día de la semana pasada`}.`,
    top?.unidades ? `Lo más vendido: ${top.producto.nombre} (${numero(top.unidades)}).` : "",
    estado.avisos.compras.length ? `Por comprar: ${estado.avisos.compras.slice(0, 3).map((c) => c.nombre).join(", ")}${estado.avisos.compras.length > 3 ? ` y ${estado.avisos.compras.length - 3} más` : ""}.` : "",
  ].filter(Boolean).join(" ");
}

/* ---------- Lo que recibe la IA: tablas cortas ya calculadas, sin datos de clientes ---------- */
const VACIAS = new Set("que cual cuales cuanto cuantos cuanta cuantas como cuando donde para por con sin los las del una uno mis the mas menos vende vendi vendio vendido venta ventas producto productos precio precios semana mes hoy ayer dia dias tienda negocio quiero puedo debo hacer este esta esto son fue hay".split(" "));
export function hechos(estado, pregunta, { zona, ahora = Date.now() } = {}) {
  const op = { zona, ahora };
  const hoy = diaLocal(ahora, zona);
  const nombreDia = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("es-MX", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
  const fila = (nombre, p) => `${nombre}|${pesos(p.total)}|${p.n}|${pesos(p.ganancia)}|${p.n ? pesos(Math.round(p.total / p.n)) : "-"}`;
  const mes = periodo(estado, 27, 0, op);
  const semana = new Map(vendidoPorProducto(estado, periodo(estado, 6, 0, op).ventas).map((s) => [s.producto.id, s.unidades]));
  const productos = resumenProductos(estado, op);
  const palabras = sinAcentos(pregunta).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !VACIAS.has(w)).map((w) => w.replace(/e?s$/, ""));
  const mencionado = (texto) => palabras.some((w) => w.length > 2 && sinAcentos(texto).includes(w));
  const citados = productos.filter((s) => mencionado(s.producto.nombre) || s.producto.variantes.some((v) => mencionado(`${v.color} ${v.talla}`))).slice(0, 8);
  // Los que más venden, los que menos y los mencionados: alcanza para casi todo sin enviar el catálogo completo.
  const elegidos = [...new Set([...citados, ...productos.slice(0, 15), ...productos.slice(-8)])];
  const semanaDias = Map.groupBy(mes.ventas, (v) => new Date(`${diaDe(v, zona)}T12:00:00Z`).getUTCDay());
  const horas = Map.groupBy(mes.ventas, (v) => Number(new Date(v.fecha).toLocaleString("en-US", { timeZone: zona, hour: "numeric", hourCycle: "h23" })));
  const metodos = Map.groupBy(mes.ventas, (v) => v.metodo);
  const suma = (l) => l.reduce((a, v) => a + v.total, 0);
  const primera = estado.ventas.at(-1)?.fecha;
  const porVariante = new Map();
  for (const v of mes.ventas) for (const l of v.lineas) porVariante.set(l.variante, (porVariante.get(l.variante) ?? 0) + l.cantidad / 1000);
  return [
    `Tienda: ${estado.actual.nombre}. Hoy es ${nombreDia(hoy)} de ${hoy.slice(0, 4)}. ${primera ? `Ventas registradas desde ${nombreDia(diaLocal(primera, zona))} (se guardan aquí hasta 28 días).` : "Aún no hay ventas."}`,
    "VENTAS periodo|total|tickets|ganancia sin gastos fijos|ticket promedio",
    fila("hoy", periodo(estado, 0, 0, op)), fila("ayer", periodo(estado, 1, 1, op)), fila("últimos 7 días", periodo(estado, 6, 0, op)), fila("7 días anteriores", periodo(estado, 13, 7, op)), fila("últimos 28 días", mes),
    "DÍA total|tickets", ...Array.from({ length: 14 }, (_, i) => { const p = periodo(estado, i, i, op); return `${nombreDia(restarDias(hoy, i))}|${pesos(p.total)}|${p.n}`; }),
    "DÍA DE LA SEMANA total 28 días", ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"].map((d, i) => `${d} ${pesos(suma(semanaDias.get(i) ?? []))}`).join(", "),
    "HORA tickets 28 días", [...horas].sort((a, b) => a[0] - b[0]).map(([h, l]) => `${h}h ${l.length}`).join(", "),
    "MÉTODO total 28 días", [...metodos].map(([m, l]) => `${m} ${pesos(suma(l))}`).join(", "),
    "PRODUCTO precio|costo|margen|vendidos 7 días|vendidos 28 días|total 28 días|ganancia 28 días|existencia",
    ...elegidos.map((s) => `${s.producto.nombre}|${s.unico ? "" : "desde "}${pesos(Math.min(...s.producto.variantes.map((v) => v.precio)))}|${s.costo ? pesos(s.costo) : "sin costo"}|${s.costo ? `${Math.round(s.margen * 100)}%` : "-"}|${numero(semana.get(s.producto.id) ?? 0)}|${numero(s.unidades)}|${pesos(s.total)}|${s.costo ? pesos(s.ganancia) : "-"}|${s.existencia == null ? "se prepara" : numero(s.existencia)}`),
    ...(citados.some((s) => s.producto.variantes.length > 1) ? ["OPCIÓN precio|vendidos 28 días|existencia", ...citados.flatMap((s) => s.producto.variantes.map((v) => `${nombreVariante(s.producto, v)}|${pesos(v.precio)}|${numero(porVariante.get(v.id) ?? 0)}|${v.receta ? "se prepara" : numero(v.existencia / 1000)}`)).slice(0, 40)] : []),
    "POR COMPRAR artículo|comprar|hay|importe", ...(estado.avisos.compras.slice(0, 12).map((c) => `${c.nombre}|${numero(c.comprar / 1000)} ${c.unidad}|${numero(c.existencia / 1000)}|${pesos(c.importe)}`)), ...(estado.avisos.compras.length ? [] : ["nada"]),
  ].join("\n");
}

/** Cifras de la respuesta que no aparecen en los datos. Los números pequeños sin $ ni % se permiten (días, piezas, pasos). */
export function cifrasSinRespaldo(texto, ...fuentes) {
  const leer = (t) => [...t.matchAll(/(\$ ?)?(\d[\d,]*(?:\.\d+)?)( ?%)?/g)].map(([crudo, peso, n, pct]) => ({ crudo: crudo.trim(), marcado: !!(peso || pct), valor: Number(n.replaceAll(",", "")) }));
  const validas = new Set(fuentes.flatMap(leer).flatMap((x) => [x.valor, Math.round(x.valor)]));
  return leer(texto).filter((x) => !validas.has(x.valor) && (x.marcado || x.valor > 31)).map((x) => x.crudo);
}
