import { accountStorage } from "./accountStorage.js";
// Ventas de mostrador y pedidos en línea. Todo es puro salvo loadSales/saveSales.
import { z } from "zod";
import { BusinessSchema } from "../../../src/business.mjs";

export const METODOS = { efectivo: "Efectivo", tarjeta: "Tarjeta", transferencia: "Transferencia" };
export const ESTADOS = { nuevo: "Nuevo", preparando: "Preparando", listo: "Listo", entregado: "Entregado", cancelado: "Cancelado" };
export const FLUJO = ["nuevo", "preparando", "listo", "entregado"];
export const CANALES = ["WhatsApp", "Instagram", "Facebook", "Tienda en línea", "Otro"];
// shortcut: umbral fijo para todos los productos; pasar a un mínimo por producto cuando alguien lo pida.
export const POCAS = 5;

/* ---------- Dinero: se suma en unidades mínimas enteras ---------- */
const formatos = new Map();
function formato(moneda) {
  if (!formatos.has(moneda)) {
    let f;
    try {
      f = new Intl.NumberFormat("es-MX", { style: "currency", currency: moneda });
    } catch {
      f = new Intl.NumberFormat("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    formatos.set(moneda, f);
  }
  return formatos.get(moneda);
}
const decimales = (moneda) => formato(moneda).resolvedOptions().maximumFractionDigits;
// La notación "1.005e2" redondea bien donde 1.005 * 100 no.
const aMinimas = (n, moneda) => Math.round(Number(`${Number(n) || 0}e${decimales(moneda)}`)) || 0;
const deMinimas = (n, moneda) => n / 10 ** decimales(moneda);
export const dinero = (n, moneda) => formato(moneda).format(n);
export const sumar = (montos, moneda) => deMinimas(montos.reduce((a, n) => a + aMinimas(n, moneda), 0), moneda);

/** `pct: true` interpreta el descuento como porcentaje. El descuento nunca excede el subtotal. */
export function totales(items, moneda, { descuento = 0, pct = false, envio = 0 } = {}) {
  const sub = items.reduce((a, i) => a + aMinimas(i.precio, moneda) * i.cantidad, 0);
  const pedido = pct ? Math.round((sub * (Number(descuento) || 0)) / 100) : aMinimas(descuento, moneda);
  const desc = Math.min(Math.max(0, pedido), sub);
  return {
    subtotal: deMinimas(sub, moneda),
    descuento: deMinimas(desc, moneda),
    total: deMinimas(sub - desc + aMinimas(envio, moneda), moneda),
  };
}
/** Negativo = falta dinero. */
export const cambio = (total, recibido, moneda) => sumar([recibido, -total], moneda);
/** Importes redondos con los que suele pagarse un total. */
export function billetes(total) {
  if (!(total > 0)) return [];
  const base = 10 ** Math.floor(Math.log10(total));
  return [...new Set([0.5, 1, 5].map((k) => Math.ceil(total / (base * k)) * base * k))].filter((n) => n > total && Number.isInteger(n));
}

/* ---------- Fechas en hora local ---------- */
export function dia(fecha) {
  const d = new Date(fecha);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const haceDias = (now, n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
function lunes(fecha) {
  const d = new Date(fecha);
  return dia(haceDias(d, (d.getDay() + 6) % 7));
}
export function leerFecha(texto) {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(texto);
  if (iso) return new Date(iso[1], iso[2] - 1, iso[3]);
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto);
  return dmy ? new Date(dmy[3], dmy[2] - 1, dmy[1]) : null;
}

/* ---------- Almacenamiento ---------- */
const monto = z.number().finite().nonnegative();
const fecha = z.iso.datetime();
const texto = z.string().max(2000).default("");
const Items = z
  .array(z.object({ id: z.string(), nombre: z.string(), precio: monto, cantidad: z.number().int().positive(), descontado: monto.default(0) }))
  .min(1);
const Venta = z.object({
  id: z.string().min(1),
  fecha,
  items: Items,
  descuento: monto.default(0),
  total: monto,
  metodo: z.enum(Object.keys(METODOS)),
  recibido: monto.nullable().default(null),
  anulada: fecha.nullable().default(null),
});
const Pedido = z.object({
  id: z.string().min(1),
  folio: z.number().int().positive(),
  creado: fecha,
  entregado: fecha.nullable().default(null),
  estado: z.enum(Object.keys(ESTADOS)),
  items: Items,
  cliente: texto,
  telefono: texto,
  canal: z.enum(CANALES).catch("Otro"),
  entrega: z.enum(["recoger", "envio"]),
  direccion: texto,
  envio: monto.default(0),
  prometido: texto,
  notas: texto,
  pagado: z.boolean().default(false),
  total: monto,
});

export const salesKey = (id) => `crewflow.sales.v1.${id}`;

export function loadSales(id) {
  let raw = null;
  try {
    raw = accountStorage.getItem(salesKey(id));
  } catch {
    /* Sin almacenamiento: al guardar se avisa. */
  }
  if (!raw) return { ventas: [], pedidos: [], danados: 0 };
  let datos = null;
  try {
    datos = JSON.parse(raw);
  } catch {
    /* Se cuenta como dañado abajo. */
  }
  let danados = Array.isArray(datos?.ventas) && Array.isArray(datos?.pedidos) ? 0 : 1;
  const leer = (esquema, filas) =>
    (Array.isArray(filas) ? filas : []).flatMap((fila) => {
      const r = esquema.safeParse(fila);
      if (!r.success) danados++;
      return r.success ? [r.data] : [];
    });
  const ventas = leer(Venta, datos?.ventas);
  const pedidos = leer(Pedido, datos?.pedidos);
  if (danados)
    try {
      // El siguiente guardado solo escribe lo legible: conserva el original.
      accountStorage.setItem(`${salesKey(id)}.respaldo`, raw);
    } catch {
      /* Sin espacio para la copia. */
    }
  return { ventas, pedidos, danados };
}
// shortcut: localStorage guarda unos miles de ventas (~5 MB); migrar a IndexedDB o servidor si se llena.
export function saveSales(id, { ventas, pedidos }) {
  accountStorage.setItem(salesKey(id), JSON.stringify({ ventas, pedidos }));
}

/* ---------- Existencias ---------- */
// Los productos importados pueden no traer id.
export const idProducto = (p) => p.id || p.nombre;
export const faltantes = (items, productos) =>
  items.filter((i) => {
    const hay = productos.find((p) => idProducto(p) === i.id)?.existencias;
    return hay != null && hay < i.cantidad;
  });
// Cada partida recuerda cuánto se descontó: al anular se devuelve exactamente eso.
function apartar(profile, items) {
  const productos = profile.productos.map((p) => ({ ...p }));
  const partidas = items.map(({ id, nombre, precio, cantidad }) => {
    const p = productos.find((x) => idProducto(x) === id);
    const descontado = p?.existencias == null ? 0 : Math.min(p.existencias, cantidad);
    if (descontado) p.existencias -= descontado;
    return { id, nombre, precio, cantidad, descontado };
  });
  return { partidas, profile: partidas.some((i) => i.descontado) ? { ...profile, productos } : profile };
}
function devolver(profile, items) {
  const productos = profile.productos.map((p) => {
    const n = items.reduce((a, i) => a + (i.id === idProducto(p) ? i.descontado : 0), 0);
    return n && p.existencias != null ? { ...p, existencias: p.existencias + n } : p;
  });
  return productos.some((p, i) => p !== profile.productos[i]) ? { ...profile, productos } : profile;
}

/* ---------- Operaciones: reciben y devuelven { sales, profile } ---------- */
export function cobrarVenta(sales, profile, { items, descuento = 0, metodo, recibido = null }, now = new Date()) {
  const t = totales(items, profile.moneda, { descuento });
  const { partidas, profile: perfil } = apartar(profile, items);
  const venta = {
    id: crypto.randomUUID(),
    fecha: now.toISOString(),
    items: partidas,
    descuento: t.descuento,
    total: t.total,
    metodo,
    recibido: metodo === "efectivo" ? recibido : null,
    anulada: null,
  };
  return { sales: { ...sales, ventas: [...sales.ventas, venta] }, profile: perfil, venta };
}
export function anularVenta(sales, profile, id, now = new Date()) {
  const venta = sales.ventas.find((v) => v.id === id);
  if (!venta || venta.anulada) return { sales, profile };
  return {
    sales: { ...sales, ventas: sales.ventas.map((v) => (v === venta ? { ...v, anulada: now.toISOString() } : v)) },
    profile: devolver(profile, venta.items),
  };
}
export function crearPedido(sales, profile, { items, ...datos }, now = new Date()) {
  const { partidas, profile: perfil } = apartar(profile, items);
  const envio = datos.entrega === "envio" ? sumar([datos.envio], profile.moneda) : 0;
  const pedido = {
    ...datos,
    id: crypto.randomUUID(),
    folio: Math.max(0, ...sales.pedidos.map((p) => p.folio)) + 1,
    creado: now.toISOString(),
    entregado: null,
    estado: "nuevo",
    items: partidas,
    envio,
    total: totales(items, profile.moneda, { envio }).total,
  };
  return { sales: { ...sales, pedidos: [...sales.pedidos, pedido] }, profile: perfil, pedido };
}
const cambiarPedido = (sales, pedido, cambios) => ({ ...sales, pedidos: sales.pedidos.map((p) => (p === pedido ? { ...p, ...cambios } : p)) });
export function moverPedido(sales, profile, id, estado, now = new Date()) {
  const pedido = sales.pedidos.find((p) => p.id === id);
  // Cancelado es final; para cancelar algo entregado primero se regresa a Listo.
  if (!pedido || pedido.estado === estado || pedido.estado === "cancelado" || (estado === "cancelado" && pedido.estado === "entregado"))
    return { sales, profile };
  return {
    sales: cambiarPedido(sales, pedido, { estado, entregado: estado === "entregado" ? now.toISOString() : null }),
    profile: estado === "cancelado" ? devolver(profile, pedido.items) : profile,
  };
}
export function marcarPagado(sales, profile, id, pagado) {
  const pedido = sales.pedidos.find((p) => p.id === id);
  return { sales: pedido ? cambiarPedido(sales, pedido, { pagado }) : sales, profile };
}

export const abierto = (p) => ["nuevo", "preparando", "listo"].includes(p.estado);
export const atrasado = (p, now = new Date()) => abierto(p) && Boolean(p.prometido) && p.prometido < dia(now);
export const listaItems = (items) => items.map((i) => `${i.cantidad}× ${i.nombre}`).join(", ");

// shortcut: prefijo deducido de la moneda si el número no trae "+"; pedir país si se vende a varios.
const LADAS = { MXN: "52", USD: "1", CAD: "1", COP: "57", PEN: "51", CLP: "56" };
export function enlaceWhatsApp(pedido, profile) {
  const digitos = pedido.telefono.replace(/\D/g, "");
  if (digitos.length < 7) return null;
  const lada = !pedido.telefono.trim().startsWith("+") && digitos.length <= 10 ? LADAS[profile.moneda] || "" : "";
  const cuando = leerFecha(pedido.prometido)?.toLocaleDateString("es-MX", { day: "numeric", month: "long" });
  const mensaje = {
    nuevo: `recibimos tu pedido #${pedido.folio}: ${listaItems(pedido.items)}. Total: ${dinero(pedido.total, profile.moneda)}.${cuando ? ` Fecha prometida: ${cuando}.` : ""}`,
    preparando: `ya estamos preparando tu pedido #${pedido.folio}.`,
    listo: pedido.entrega === "envio" ? `tu pedido #${pedido.folio} está listo y sale a entrega.` : `tu pedido #${pedido.folio} está listo. Ya puedes pasar por él.`,
    entregado: `gracias por tu compra. Esperamos que disfrutes tu pedido #${pedido.folio}.`,
    cancelado: `tu pedido #${pedido.folio} quedó cancelado. Si tienes dudas, responde este mensaje.`,
  }[pedido.estado];
  const cobro = !pedido.pagado && pedido.estado !== "cancelado" && pedido.estado !== "nuevo" ? ` Queda pendiente el pago de ${dinero(pedido.total, profile.moneda)}.` : "";
  const saludo = `Hola${pedido.cliente ? ` ${pedido.cliente}` : ""}, te escribimos de ${profile.nombre}: `;
  return `https://wa.me/${lada}${digitos}?text=${encodeURIComponent(saludo + mensaje + cobro)}`;
}

/* ---------- Resúmenes ---------- */
// Lo que cuenta como venta: tickets no anulados y pedidos entregados.
const registros = ({ ventas, pedidos }) => [
  ...ventas.filter((v) => !v.anulada).map((v) => ({ fecha: new Date(v.fecha), items: v.items, total: v.total, canal: "Sucursal", metodo: METODOS[v.metodo] })),
  ...pedidos
    .filter((p) => p.estado === "entregado" && p.entregado)
    .map((p) => ({ fecha: new Date(p.entregado), items: p.items, total: p.total, canal: p.canal })),
];
const desde = (lista, inicio) => lista.filter((r) => r.fecha >= inicio);
const unidades = (lista) => lista.reduce((a, r) => a + r.items.reduce((b, i) => b + i.cantidad, 0), 0);

export function resumen(lista, moneda) {
  const total = sumar(lista.map((r) => r.total), moneda);
  return { total, ventas: lista.length, ticket_promedio: lista.length ? deMinimas(Math.round(aMinimas(total, moneda) / lista.length), moneda) : 0 };
}
export function agrupar(lista, clave, moneda) {
  return [...Map.groupBy(lista.filter((r) => r[clave]), (r) => r[clave])]
    .map(([nombre, filas]) => ({ nombre, total: sumar(filas.map((r) => r.total), moneda), ventas: filas.length }))
    .sort((a, b) => b.total - a.total);
}
export function masVendidos(lista, moneda) {
  return [...Map.groupBy(lista.flatMap((r) => r.items), (i) => i.id)]
    .map(([id, items]) => ({ id, producto: items.at(-1).nombre, unidades: items.reduce((a, i) => a + i.cantidad, 0), total: totales(items, moneda).total }))
    .sort((a, b) => b.unidades - a.unidades || b.total - a.total);
}
export function corteDelDia(sales, moneda, now = new Date()) {
  const deHoy = sales.ventas.filter((v) => dia(v.fecha) === dia(now));
  const validas = deHoy.filter((v) => !v.anulada);
  return {
    ...resumen(validas, moneda),
    metodos: agrupar(validas, "metodo", moneda),
    top: masVendidos(validas, moneda).slice(0, 5),
    lista: deHoy.toReversed(),
  };
}
const porAgotarse = (profile) =>
  profile.productos.filter((p) => p.existencias != null && p.existencias <= POCAS).sort((a, b) => a.existencias - b.existencias);
const sieteDias = (lista, now) => {
  const primero = lista.reduce((a, r) => (r.fecha < a ? r.fecha : a), now);
  return lista.length > 0 && dia(primero) <= dia(haceDias(now, 7));
};

/** Semanas completas (lunes a domingo). La primera cuenta solo si el registro empezó en lunes. */
function semanasCompletas(lista, moneda, now) {
  const actual = lunes(now);
  const inicio = lista.reduce((a, r) => (dia(r.fecha) < a ? dia(r.fecha) : a), dia(now));
  return [...Map.groupBy(lista, (r) => lunes(r.fecha))]
    .filter(([semana]) => semana >= inicio && semana < actual)
    .map(([semana, filas]) => ({ semana, ventas: sumar(filas.map((r) => r.total), moneda), unidades: unidades(filas) }))
    .sort((a, b) => a.semana.localeCompare(b.semana));
}
function unirSemanas(propias, nuevas) {
  // shortcut: solo reconoce AAAA-MM-DD y DD/MM/AAAA; una semana con otro texto ("S1") no se detecta como repetida.
  const fechas = propias.map((s) => leerFecha(s.semana));
  // "Misma semana" = inicio a menos de 3.5 días, para aceptar semanas que empiezan en domingo.
  const libres = nuevas.filter((n) => !fechas.some((f) => f && Math.abs(f - leerFecha(n.semana)) < 3.5 * 864e5));
  const todas = [...propias, ...libres];
  return (fechas.every(Boolean) ? todas.sort((a, b) => leerFecha(a.semana) - leerFecha(b.semana)) : todas).slice(-520);
}

/** Copia del perfil enriquecida con ventas reales, para lanzar misiones. Sin datos personales de clientes. */
export function withSales(profile, sales = loadSales(profile?.id), now = new Date()) {
  const copia = BusinessSchema.parse(profile ?? {});
  const { moneda } = copia;
  const lista = registros(sales);
  const abiertos = sales.pedidos.filter(abierto);
  copia.ventas_recientes = null;
  if (!lista.length && !abiertos.length) return copia;

  const semana = desde(lista, haceDias(now, 6));
  const top = masVendidos(semana, moneda);
  copia.historial_semanal = unirSemanas(copia.historial_semanal, semanasCompletas(lista, moneda, now));
  if (semana.length && sieteDias(lista, now))
    copia.productos = copia.productos.map((p) => ({ ...p, ventas_semana: top.find((t) => t.id === idProducto(p))?.unidades ?? 0 }));
  copia.ventas_recientes = {
    fecha: dia(now),
    hoy: resumen(desde(lista, haceDias(now, 0)), moneda),
    ultimos_7_dias: resumen(semana, moneda),
    mas_vendidos: top.slice(0, 10).map((t) => ({ producto: t.producto.slice(0, 200), unidades: t.unidades, total: t.total })),
    por_metodo: agrupar(semana, "metodo", moneda),
    por_canal: agrupar(semana, "canal", moneda),
    pedidos_abiertos: abiertos.length,
    pedidos_atrasados: abiertos.filter((p) => atrasado(p, now)).length,
    por_agotarse: porAgotarse(copia).slice(0, 20).map((p) => ({ producto: p.nombre.slice(0, 200), existencias: p.existencias })),
  };
  return BusinessSchema.parse(copia);
}

/** Resumen del corte para la junta de cierre. Sin datos de clientes. */
export function textoCorte(c, moneda) {
  const partes = [`Corte del día: ${c.ventas} ${c.ventas === 1 ? "venta" : "ventas"} por ${dinero(c.total, moneda)}; ticket promedio ${dinero(c.ticket_promedio, moneda)}`];
  if (c.metodos.length) partes.push(`Por método: ${c.metodos.map((m) => `${METODOS[m.nombre]} ${dinero(m.total, moneda)}`).join(", ")}`);
  if (c.top.length) partes.push(`Más vendidos: ${c.top.map((p) => `${p.producto} (${p.unidades})`).join(", ")}`);
  return `${partes.join(". ")}.`;
}

/* ---------- Alertas ya comentadas hoy con el equipo ---------- */
const claveAlertas = (id) => `crewflow.alertas.v1.${id}`;
export function alertasDeHoy(id, now = new Date()) {
  try {
    const datos = JSON.parse(accountStorage.getItem(claveAlertas(id)));
    return datos?.fecha === dia(now) && Array.isArray(datos.claves) ? datos.claves : [];
  } catch {
    return [];
  }
}
export function guardarAlertas(id, claves, now = new Date()) {
  try {
    accountStorage.setItem(claveAlertas(id), JSON.stringify({ fecha: dia(now), claves }));
  } catch {
    /* Sin espacio: la alerta podría repetirse hoy; el tope diario de juntas lo limita. */
  }
}

/** Hechos reales que comenta el equipo. Sin datos, sin mensaje. Las peticiones no llevan datos de clientes. */
export function avisos(profile, sales, now = new Date()) {
  const { moneda } = profile;
  const lista = registros(sales);
  const salida = [];
  const n = (x, uno, varios) => `${x} ${x === 1 ? uno : varios}`;

  const abiertos = sales.pedidos.filter(abierto);
  const tarde = abiertos.filter((p) => atrasado(p, now));
  const paraHoy = abiertos.filter((p) => p.prometido === dia(now));
  const describir = (pedidos) => pedidos.slice(0, 8).map((p) => `#${p.folio} (${listaItems(p.items)}, para el ${p.prometido}, ${ESTADOS[p.estado].toLowerCase()})`).join("; ");
  if (tarde.length)
    salida.push({
      agente: "planificador_operaciones",
      urgentes: tarde.map((p) => `pedido ${p.id}`),
      texto: `${n(tarde.length, "pedido atrasado", "pedidos atrasados")}`,
      peticion: `Tengo ${n(tarde.length, "pedido atrasado", "pedidos atrasados")} de ${n(abiertos.length, "abierto", "abiertos")}: ${describir(tarde)}. Ayúdame a decidir en qué orden sacarlos y cómo evitar que se repita.`,
    });
  else if (paraHoy.length)
    salida.push({
      agente: "planificador_operaciones",
      texto: `${n(paraHoy.length, "pedido se entrega", "pedidos se entregan")} hoy`,
      peticion: `Hoy debo entregar ${n(paraHoy.length, "pedido", "pedidos")}: ${describir(paraHoy)}. Organiza el día para cumplir con todos.`,
    });

  const bajos = porAgotarse(profile);
  if (bajos.length) {
    const ritmo = sieteDias(lista, now) ? masVendidos(desde(lista, haceDias(now, 6)), moneda) : [];
    const vendidas = (p) => ritmo.find((t) => t.id === idProducto(p))?.unidades;
    const [p] = bajos;
    const dias = p.existencias && vendidas(p) ? Math.floor(p.existencias / (vendidas(p) / 7)) : null;
    const queda = p.existencias === 0 ? `Se agotó ${p.nombre}` : `${p.existencias === 1 ? "Queda" : "Quedan"} ${p.existencias} de ${p.nombre}`;
    const dura = dias == null ? "" : `. A tu ritmo alcanza para ${dias < 1 ? "menos de un día" : n(dias, "día", "días")}`;
    salida.push({
      agente: "prediccion_demanda",
      urgentes: bajos.map((b) => `existencias ${idProducto(b)}`),
      texto: `${queda}${dura}${bajos.length > 1 ? `. ${n(bajos.length - 1, "producto más está", "productos más están")} por agotarse` : ""}`,
      peticion: `Tengo productos por agotarse: ${bajos.slice(0, 10).map((b) => `${b.nombre} (quedan ${b.existencias}${vendidas(b) ? `, vendí ${vendidas(b)} en los últimos 7 días` : ""})`).join("; ")}. ¿Cuánto debo reponer de cada uno para la próxima semana?`,
    });
  }

  const hoy = resumen(desde(lista, haceDias(now, 0)), moneda);
  const ayerAhora = new Date(now);
  ayerAhora.setDate(ayerAhora.getDate() - 1);
  const ayer = resumen(desde(lista, haceDias(now, 1)).filter((r) => r.fecha <= ayerAhora), moneda);
  if (hoy.ventas || ayer.ventas) {
    const pct = ayer.total > 0 ? Math.round(((hoy.total - ayer.total) / ayer.total) * 100) : null;
    const top = masVendidos(desde(lista, haceDias(now, 6)), moneda).slice(0, 3);
    salida.push({
      agente: "ventas_conversion",
      texto: !hoy.ventas
        ? `Ayer a esta hora ya llevabas ${dinero(ayer.total, moneda)}. Hoy aún no hay ventas`
        : pct == null
          ? `Hoy llevas ${n(hoy.ventas, "venta", "ventas")} por ${dinero(hoy.total, moneda)}`
          : pct === 0
            ? "Hoy vas igual que ayer a esta hora"
            : `Hoy vas ${Math.abs(pct)}% ${pct > 0 ? "arriba" : "abajo"} de ayer a esta hora`,
      peticion: `Hoy llevo ${dinero(hoy.total, moneda)} en ${n(hoy.ventas, "venta", "ventas")}${ayer.total > 0 ? `; ayer a esta hora llevaba ${dinero(ayer.total, moneda)} en ${n(ayer.ventas, "venta", "ventas")}` : ""}.${top.length ? ` Lo más vendido en 7 días: ${top.map((t) => `${t.producto} (${t.unidades})`).join(", ")}.` : ""} Dame acciones concretas para vender más hoy.`,
    });
  }

  const porCobrar = sales.pedidos.filter((p) => p.estado === "entregado" && !p.pagado);
  if (porCobrar.length) {
    const deuda = dinero(sumar(porCobrar.map((p) => p.total), moneda), moneda);
    salida.push({
      agente: "analista_financiero",
      texto: `${deuda} por cobrar de ${n(porCobrar.length, "pedido entregado", "pedidos entregados")}`,
      peticion: `Tengo ${deuda} por cobrar de ${n(porCobrar.length, "pedido ya entregado", "pedidos ya entregados")}. ¿Cómo afecta mi caja y cómo cobro sin molestar a mis clientes?`,
    });
  }
  return salida.slice(0, 3);
}

/** Qué sabe ya el equipo por lo registrado, y qué productos conviene completar. */
export function loQueSabe(profile, sales, now = new Date()) {
  const lista = registros(sales);
  const semanas = semanasCompletas(lista, profile.moneda, now).length;
  const sinCosto = profile.productos.filter((p) => p.costo_ingredientes == null);
  const n = (x, uno, varios) => (x ? [`${x} ${x === 1 ? uno : varios}`] : []);
  return {
    hechos: [
      ...n(lista.length, "venta registrada", "ventas registradas"),
      ...n(profile.productos.length, "producto", "productos"),
      ...n(semanas, "semana completa para pronosticar", "semanas completas para pronosticar"),
      ...n(sinCosto.length, "producto sin costo", "productos sin costo"),
    ],
    sinCosto,
  };
}
