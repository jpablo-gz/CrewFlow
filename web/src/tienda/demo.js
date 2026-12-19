// Tienda de ejemplo en memoria. Usa las mismas reglas que el servidor (src/comercio.mjs).
import {
  AjusteSchema, aCentavos, aMilesimas, aplicar, calcularAjuste, calcularVenta, armarPedido, indice, InsumoSchema, PedidoSchema, ProductoSchema, RecibirSchema, recibirPedido, ReglaError, sinCostos, sugerirCompras, VentaSchema,
} from "../../../src/comercio.mjs";
import { calcularImportacion, compararProductos, ImportarVentasSchema, porArticulo } from "../../../src/importar.mjs";
import { AbrirSchema, CerrarSchema, EfectivoSchema, resumirTurno, turnoDe } from "../../../src/caja.mjs";

const DIA = 86400000;
const uid = () => crypto.randomUUID();
// Azar con semilla: la demo muestra lo mismo cada vez.
function azar(semilla) {
  let s = semilla;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const variantes = (tallas, colores, precio, costo, existencias, prefijo) =>
  colores.flatMap((color, c) => tallas.map((talla, t) => ({ talla, color, precio, costo, minimo: 3, existencia: existencias[(c * tallas.length + t) % existencias.length], codigo: `${prefijo}${c}${t}` })));

const GIROS = {
  ropa: {
    nombre: "Gorras Norte", semilla: 41, porDia: 13,
    productos: [
      { nombre: "Gorra Clásica", categoria: "Gorras", tipo: "variantes", peso: 9, variantes: variantes(["Ajustable", "Cerrada"], ["Negro", "Azul marino", "Arena", "Verde olivo"], 349, 138, [2, 9, 14, 6, 11, 7, 18, 12], "75010010") },
      { nombre: "Gorra Trucker", categoria: "Gorras", tipo: "variantes", peso: 5, variantes: variantes(["Ajustable"], ["Negro", "Blanco", "Rojo"], 299, 121, [8, 4, 15], "75010020") },
      { nombre: "Playera Básica", categoria: "Ropa", tipo: "variantes", peso: 6, variantes: variantes(["S", "M", "L", "XL"], ["Blanco", "Negro"], 259, 96, [12, 5, 9, 7, 10, 3, 13, 8], "75010030") },
      { nombre: "Sudadera Norte", categoria: "Ropa", tipo: "variantes", peso: 1, variantes: variantes(["S", "M", "L"], ["Gris", "Vino"], 689, 342, [11, 13, 12, 9, 14, 10], "75010040") },
      { nombre: "Chamarra ligera", categoria: "Ropa", tipo: "variantes", peso: 1, variantes: variantes(["M", "L"], ["Negro"], 899, 560, [6, 5], "75010050") },
      { nombre: "Calcetas, 3 pares", categoria: "Accesorios", tipo: "simple", peso: 3, variantes: [{ precio: 129, costo: 52, existencia: 26, minimo: 8, codigo: "7501006001" }] },
      { nombre: "Llavero bordado", categoria: "Accesorios", tipo: "simple", peso: 2, variantes: [{ precio: 69, costo: 22, existencia: 31, minimo: 10, codigo: "7501006002" }] },
    ],
    insumos: [],
  },
  comida: {
    nombre: "Antojitos Luna", semilla: 77, porDia: 34,
    insumos: [
      ["Carne asada", "kg", 189, 3.4, 4], ["Tortilla de maíz", "pieza", 1.1, 620, 300], ["Queso Oaxaca", "kg", 148, 5.2, 2], ["Bolillo", "pieza", 4, 46, 20],
      ["Aguacate", "kg", 72, 1.8, 2], ["Jamaica", "kg", 160, 1.6, 0.4], ["Vaso con tapa", "pieza", 2.4, 190, 60], ["Tortilla de harina", "pieza", 2.6, 180, 60],
    ].map(([nombre, unidad, costo, existencia, minimo]) => ({ nombre, unidad, costo, existencia, minimo })),
    productos: [
      { nombre: "Taco de asada", categoria: "Tacos", tipo: "receta", peso: 10, veces: 3, variantes: [{ precio: 28, receta: { "Carne asada": 0.07, "Tortilla de maíz": 2, Aguacate: 0.01 } }] },
      { nombre: "Gringa", categoria: "Tacos", tipo: "receta", peso: 5, variantes: [{ precio: 62, receta: { "Carne asada": 0.09, "Queso Oaxaca": 0.06, "Tortilla de harina": 2 } }] },
      { nombre: "Quesadilla", categoria: "Tacos", tipo: "receta", peso: 5, variantes: [{ precio: 38, receta: { "Queso Oaxaca": 0.08, "Tortilla de maíz": 1 } }] },
      { nombre: "Torta de asada", categoria: "Tortas", tipo: "receta", peso: 4, variantes: [{ precio: 79, receta: { "Carne asada": 0.15, Bolillo: 1, "Queso Oaxaca": 0.04, Aguacate: 0.05 } }] },
      { nombre: "Agua de jamaica", categoria: "Bebidas", tipo: "receta", peso: 6, variantes: [{ talla: "Chica", precio: 22, receta: { Jamaica: 0.012, "Vaso con tapa": 1 } }, { talla: "Grande", precio: 32, receta: { Jamaica: 0.02, "Vaso con tapa": 1 } }] },
      { nombre: "Refresco", categoria: "Bebidas", tipo: "simple", peso: 5, variantes: [{ precio: 25, costo: 14.5, existencia: 64, minimo: 24, codigo: "7502001" }] },
    ],
  },
};
const CAJEROS = ["Mariana Solís", "Diego Luna"];

function sembrar(giro) {
  const g = GIROS[giro];
  const r = azar(g.semilla);
  const insumos = g.insumos.map((i) => ({ id: uid(), nombre: i.nombre, unidad: i.unidad, costo: aCentavos(i.costo), existencia: aMilesimas(i.existencia), minimo: aMilesimas(i.minimo) }));
  const idInsumo = Object.fromEntries(insumos.map((i) => [i.nombre, i.id]));
  const productos = g.productos.map((p) => ({
    id: uid(), nombre: p.nombre, categoria: p.categoria, tipo: p.tipo,
    variantes: p.variantes.map((v) => ({
      id: uid(), talla: v.talla ?? "", color: v.color ?? "", codigo: v.codigo ?? "", precio: aCentavos(v.precio), costo: aCentavos(v.costo), existencia: aMilesimas(v.existencia), minimo: aMilesimas(v.minimo),
      ...(v.receta && { receta: Object.entries(v.receta).map(([n, c]) => ({ insumo: idInsumo[n], cantidad: aMilesimas(c) })) }),
    })),
  }));
  const catalogo = { productos, insumos };
  const bolsa = productos.flatMap((p, n) => Array(g.productos[n].peso).fill([p, g.productos[n]]));
  const ventas = [];
  const movimientos = [];
  const ahora = new Date();
  for (let d = 27; d >= 0; d--) {
    const dia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - d);
    const finde = [0, 5, 6].includes(dia.getDay()) ? 1.45 : 1;
    // Hoy lleva solo la parte del horario (10 a 20:30) que ya pasó.
    const parte = d ? 1 : Math.min(1, Math.max(0.2, (ahora - dia) / 3600000 / 10.5 - 10 / 10.5));
    const n = Math.round(g.porDia * finde * (0.8 + r() * 0.4) * (1 + (27 - d) * 0.006) * parte);
    for (let k = 0; k < n; k++) {
      const fecha = new Date(+dia + (10 + r() * 10.5) * 3600000);
      // Si la demo se abre temprano, las ventas de hoy se reparten en las últimas tres horas.
      const abre = ahora - dia > 11 * 3600000 ? 10 * 3600000 : Math.max(0, ahora - dia - 3 * 3600000);
      const t = d === 0 ? new Date(+dia + abre + r() * Math.max(1, ahora - dia - abre)) : fecha;
      const items = Array.from({ length: r() < 0.3 ? 2 : 1 }, () => {
        const [p, base] = bolsa[Math.floor(r() * bolsa.length)];
        return { variante: p.variantes[Math.floor(r() ** 1.5 * p.variantes.length)].id, cantidad: base.veces && r() < 0.8 ? 2 + Math.floor(r() * base.veces) : 1 };
      });
      const x = r();
      const c = calcularVenta(catalogo, { id: uid(), items, descuento: 0, metodo: x < 0.52 ? "efectivo" : x < 0.86 ? "tarjeta" : "transferencia", recibido: null });
      const f = (t > ahora ? ahora : t).toISOString();
      ventas.push({ ...c.venta, fecha: f, origen: "caja", cajero: CAJEROS[r() < 0.6 ? 0 : 1], devuelta: null, motivo: null, lineas: c.lineas });
      movimientos.push(...c.movimientos.map((m) => ({ ...m, id: uid(), fecha: f, venta: c.venta.id, motivo: "", quien: ventas.at(-1).cajero })));
    }
  }
  const porFecha = (a, b) => (a.fecha < b.fecha ? 1 : -1);
  return { catalogo, ventas: ventas.sort(porFecha), movimientos: movimientos.sort(porFecha) };
}

export function crearDemo(giro) {
  let { catalogo, ventas, movimientos } = sembrar(giro);
  let rol = "dueno";
  let enLinea = true;
  let equipo = [
    { id: "ana", nombre: "Ana Torres", correo: "ana@ejemplo.mx", rol: "dueno" },
    { id: "mariana", nombre: CAJEROS[0], correo: "mariana@ejemplo.mx", rol: "cajero" },
    { id: "diego", nombre: CAJEROS[1], correo: "diego@ejemplo.mx", rol: "cajero" },
  ];
  const importaciones = [];
  const claves = new Map();
  const decisiones = [];
  let pedidos = [];
  let publico = null;
  const manana = new Date(new Date().setHours(0, 0, 0, 0));
  const aLas = (dias, h) => new Date(+manana - dias * DIA + h * 3600000).toISOString();
  // Mariana abrió hoy; ayer y anteayer ya tienen su corte.
  const turnos = [{ id: uid(), cuenta: CAJEROS[0], abierta: [aLas(0, 9.5), ...ventas.filter((v) => Date.parse(v.fecha) >= +manana).map((v) => v.fecha), new Date().toISOString()].sort()[0], cerrada: null, fondo: 50000, contado: null, esperado: null, nota: "" }, ...[1, 2].map((d) => ({ id: uid(), cuenta: CAJEROS[0], abierta: aLas(d, 9.5), cerrada: aLas(d, 21), fondo: 50000, nota: "" }))];
  const efectivo = [{ turno: turnos[0].id, tipo: "salida", monto: 8500, motivo: "Garrafones", fecha: new Date(Math.max(+manana, Date.now() - 2 * 3600000)).toISOString() }];
  const resumir = (t) => {
    const datos = { ventas: ventas.filter((v) => v.origen === "caja").map((v) => ({ ...v, cuenta: v.cajero })), devoluciones: ventas.filter((v) => v.devuelta).map((v) => ({ cuenta: v.devolvio ?? "Ana Torres", fecha: v.devuelta, metodo: v.metodo, total: v.total })), efectivo };
    return { ...t, cajero: t.cuenta, efectivo: efectivo.filter((m) => m.turno === t.id), resumen: resumirTurno(t, turnos, datos) };
  };
  turnos.slice(1).forEach((t, i) => { t.esperado = resumir(t).resumen.esperado; t.contado = t.esperado - [0, 2000][i]; });
  const quien = () => (rol === "dueno" ? "Ana Torres" : CAJEROS[0]);
  const anotar = (ms, venta = null, fecha = new Date().toISOString()) => {
    catalogo = aplicar(catalogo, ms);
    movimientos = [...ms.map((m) => ({ motivo: "", ...m, id: uid(), fecha, venta, quien: quien() })), ...movimientos];
  };
  const revisar = (esquema, valor) => {
    const r = esquema.safeParse(valor);
    if (!r.success) throw new ReglaError(r.error.issues[0].code === "custom" ? r.error.issues[0].message : "Revisa los datos e intenta de nuevo.");
    return r.data;
  };
  const consumo = () => {
    const mapa = new Map();
    for (const m of movimientos) {
      if (!["venta", "devolucion", "merma"].includes(m.tipo)) continue;
      const k = `${m.clase}:${m.articulo}`;
      mapa.set(k, { clase: m.clase, articulo: m.articulo, cantidad: (mapa.get(k)?.cantidad ?? 0) - m.cantidad });
    }
    return [...mapa.values()];
  };
  const registrar = (v, extra = {}) => {
    const r = calcularVenta(catalogo, v);
    const fecha = extra.fecha ?? new Date().toISOString();
    const venta = { ...r.venta, fecha, origen: "caja", cajero: quien(), devuelta: null, motivo: null, lineas: r.lineas, ...extra };
    ventas = [venta, ...ventas].sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    anotar(r.movimientos, venta.id, fecha);
    return { venta, faltantes: r.faltantes };
  };
  const demo = {
    giro,
    estado() {
      const dueno = rol === "dueno";
      const abiertos = turnos.filter((t) => !t.cerrada).map(resumir);
      const mio = abiertos.find((t) => t.cuenta === quien());
      const enCamino = new Set(pedidos.flatMap((p) => p.lineas.map((l) => l.articulo)));
      return {
        usuario: { id: quien(), name: quien(), email: "ana@ejemplo.mx" }, negocios: [], actual: { id: giro, nombre: GIROS[giro].nombre, rol, plan: "prueba", moneda: "MXN" },
        catalogo: dueno ? catalogo : sinCostos(catalogo),
        ventas: dueno ? ventas : ventas.filter((v) => v.cajero === quien() && Date.now() - Date.parse(v.fecha) < DIA),
        avisos: dueno ? { compras: sugerirCompras(catalogo, consumo(), 28, enCamino), dias: 28 } : null,
        enLinea, pendientes: ventas.filter((v) => v.pendiente).length, importaciones: [...importaciones],
        turnos: dueno ? abiertos : mio ? [{ ...mio, ventas: mio.resumen.ventas, resumen: undefined }] : [], turnoAjeno: mio ? null : turnoDe(abiertos, quien(), new Date().toISOString())?.cajero ?? null,
        decisiones: [...decisiones], pedidos: dueno ? pedidos : [], porRevisar: [], publico,
        acceso: { estado: "prueba", plan: "prueba", activo: true, cobro: false, dias: 14, hasta: new Date(Date.now() + 14 * DIA).toISOString() }, ia: { activa: false, lectura: false },
      };
    },
    cargar: async () => demo.estado(),
    elegir() {},
    cambiarRol(r) { rol = r; },
    conexion(v) {
      enLinea = v;
      if (v) ventas = ventas.map(({ pendiente, ...x }) => x);
    },
    async vender(v) {
      const entrada = revisar(VentaSchema, v);
      if (rol !== "dueno" && entrada.descuento) throw new ReglaError("Solo el dueño puede aplicar descuentos.");
      return registrar(entrada, enLinea ? {} : { pendiente: true });
    },
    async devolver(id, motivo) {
      const v = ventas.find((x) => x.id === id);
      if (v.devuelta) throw new ReglaError("Esta venta ya se había devuelto.");
      const salidas = movimientos.filter((m) => m.venta === id && m.tipo === "venta");
      ventas = ventas.map((x) => (x === v ? { ...x, devuelta: new Date().toISOString(), devolvio: quien(), motivo } : x));
      anotar(salidas.map(({ clase, articulo, cantidad }) => ({ tipo: "devolucion", clase, articulo, cantidad: -cantidad, motivo })), id);
    },
    async ajustar(a) { anotar([calcularAjuste(catalogo, revisar(AjusteSchema, a))]); },
    async guardarProducto(p, id) {
      const d = revisar(ProductoSchema, p);
      const antes = catalogo.productos.find((x) => x.id === id);
      const usados = new Set(catalogo.productos.filter((x) => x.id !== id).flatMap((x) => x.variantes.map((v) => v.codigo)).filter(Boolean));
      if (d.variantes.some((v) => usados.has(v.codigo))) throw new ReglaError("Otro producto ya usa ese código de barras.");
      const nuevo = {
        id: id ?? uid(), nombre: d.nombre, categoria: d.categoria, tipo: d.tipo,
        variantes: d.variantes.map((v) => {
          const previa = antes?.variantes.find((x) => x.id === v.id);
          return { id: previa?.id ?? uid(), talla: v.talla, color: v.color, codigo: v.codigo, precio: aCentavos(v.precio), costo: aCentavos(v.costo), minimo: aMilesimas(v.minimo), existencia: previa?.existencia ?? aMilesimas(v.existencia), ...(v.receta && { receta: v.receta.map((r) => ({ insumo: r.insumo, cantidad: aMilesimas(r.cantidad) })) }) };
        }),
      };
      catalogo = { ...catalogo, productos: antes ? catalogo.productos.map((x) => (x === antes ? nuevo : x)) : [...catalogo.productos, nuevo] };
    },
    async borrarProducto(id) { catalogo = { ...catalogo, productos: catalogo.productos.filter((p) => p.id !== id) }; },
    async guardarInsumo(i, id) {
      const d = revisar(InsumoSchema, i);
      const antes = catalogo.insumos.find((x) => x.id === id);
      const nuevo = { id: id ?? uid(), nombre: d.nombre, unidad: d.unidad, costo: aCentavos(d.costo), minimo: aMilesimas(d.minimo), existencia: antes?.existencia ?? aMilesimas(d.existencia) };
      catalogo = { ...catalogo, insumos: antes ? catalogo.insumos.map((x) => (x === antes ? nuevo : x)) : [...catalogo.insumos, nuevo] };
    },
    async precios(cambios) {
      const nuevo = new Map(cambios.map((c) => [c.variante, aCentavos(c.precio)]));
      catalogo = { ...catalogo, productos: catalogo.productos.map((p) => ({ ...p, variantes: p.variantes.map((v) => (nuevo.has(v.id) ? { ...v, precio: nuevo.get(v.id) } : v)) })) };
    },
    async decidir(clave, decision) { decisiones.push({ clave, decision, fecha: new Date().toISOString() }); },
    async abrirCaja(x) {
      const { id, fondo } = revisar(AbrirSchema, x);
      turnos.unshift({ id, cuenta: quien(), abierta: new Date().toISOString(), cerrada: null, fondo: aCentavos(fondo), contado: null, esperado: null, nota: "" });
    },
    async moverEfectivo(turno, x) { const m = revisar(EfectivoSchema, x); efectivo.unshift({ turno, tipo: m.tipo, monto: aCentavos(m.monto), motivo: m.motivo, fecha: new Date().toISOString() }); },
    async cerrarCaja(id, x) {
      const { contado, nota } = revisar(CerrarSchema, x);
      if (!enLinea && ventas.some((v) => v.pendiente)) throw new ReglaError("Hay ventas por sincronizar. Espera a que vuelva internet para que el corte salga completo.");
      const t = turnos.find((y) => y.id === id);
      t.cerrada = new Date().toISOString();
      Object.assign(t, { esperado: resumir(t).resumen.esperado, contado: aCentavos(contado), nota });
      return resumir(t);
    },
    cortes: async () => turnos.filter((t) => t.cerrada).sort((a, b) => (a.cerrada < b.cerrada ? 1 : -1)).map(resumir),
    async pedirCompra(x) { const e = revisar(PedidoSchema, x); pedidos = [{ id: e.id, fecha: new Date().toISOString(), estado: "camino", ...armarPedido(catalogo, e) }, ...pedidos]; },
    async recibirCompra(id, lineas) { const p = pedidos.find((y) => y.id === id); anotar(recibirPedido(p.lineas, revisar(RecibirSchema, { lineas }))); pedidos = pedidos.filter((y) => y !== p); },
    async cancelarCompra(id) { pedidos = pedidos.filter((p) => p.id !== id); },
    preguntar: async () => ({ agente: "bruno", texto: "En esta demo contestamos lo más vendido, la ganancia, las ventas, las compras y lo que no se mueve. Con la IA conectada puedes preguntar con tus palabras.", filas: [] }),
    async publicar({ telefono, activo }) {
      const t = String(telefono).replace(/\D/g, "").replace(/^52(?=\d{10}$)/, "");
      if (!/^\d{10}$/.test(t)) throw new ReglaError("Escribe los 10 dígitos de tu WhatsApp.");
      publico = { codigo: "ejemplo", telefono: t, activo };
    },
    enlacePublico: (codigo) => `https://crewflow.ejemplo/pedido?t=${codigo}`,
    movimientos: async () => ({ movimientos: movimientos.filter((m) => m.tipo !== "historial" && !movimientos.some((h) => h.tipo === "historial" && h.venta === m.venta && h.articulo === m.articulo)).slice(0, 200) }),
    cuenta: async () => ({ equipo, ia: { usado: 0.34, llamadas: 212, plan: "prueba" } }),
    invitar: async () => "https://crewflow.ejemplo/tienda#unirse-ejemplo",
    async quitar(id) { equipo = equipo.filter((p) => p.id !== id); },
    async revisar(lista, desde, hasta) {
      return { repetidas: lista.filter((c) => claves.has(c)), enCaja: ventas.filter((v) => v.origen === "caja" && v.fecha >= desde && v.fecha <= hasta).length };
    },
    ventas: async (desde, hasta) => ({ ventas: ventas.filter((v) => v.fecha >= desde && v.fecha < hasta) }),
    async importarVentas(x) {
      const antes = catalogo;
      const r = calcularImportacion(catalogo, revisar(ImportarVentasSchema, x), uid);
      catalogo = { ...catalogo, productos: [...catalogo.productos, ...r.nuevos.map((n) => ({ id: n.producto, nombre: n.nombre, categoria: "", tipo: "simple", variantes: [{ id: n.variante, talla: "", color: "", codigo: n.codigo, precio: n.precio, costo: 0, existencia: 0, minimo: 0 }] }))] };
      for (const { movimientos: ms, clave, ...v } of r.ventas) {
        claves.set(clave, x.id);
        ventas.push({ ...v, origen: "archivo", lote: x.id, cajero: "Archivo importado", devuelta: null, motivo: null });
        movimientos.push(...ms.map((m) => ({ ...m, id: uid(), fecha: v.fecha, venta: v.id, motivo: "", quien: quien() })));
      }
      catalogo = aplicar(catalogo, porArticulo(r.ventas.flatMap((v) => v.movimientos)));
      const reciente = (p, q) => (p.fecha < q.fecha ? 1 : -1);
      ventas = [...ventas].sort(reciente);
      movimientos = [...movimientos].sort(reciente);
      const orden = r.ventas.map((v) => v.fecha).sort();
      importaciones.unshift({ id: x.id, tipo: "ventas", archivo: x.archivo, fecha: new Date().toISOString(), cuantos: r.ventas.length, total: r.ventas.reduce((s, v) => s + v.total, 0), desde: orden[0], hasta: orden.at(-1), deshecha: null, antes });
    },
    async importarProductos(x) {
      const antes = catalogo;
      const r = compararProductos(x.filas, catalogo);
      const conId = (v) => ({ ...v, id: uid() });
      const cambios = new Map(r.cambios.map((c) => [c.variante, c.despues]));
      catalogo = { ...catalogo, productos: [
        ...catalogo.productos.map((p) => ({ ...p, variantes: [...p.variantes.map((v) => ({ ...v, ...cambios.get(v.id) })), ...r.agregadas.filter((g) => g.producto === p.id).map((g) => conId(g.variante))] })),
        ...r.nuevos.map((p) => ({ ...p, id: uid(), variantes: p.variantes.map(conId) })),
      ] };
      importaciones.unshift({ id: x.id, tipo: "productos", archivo: x.archivo, fecha: new Date().toISOString(), cuantos: r.nuevos.length + r.agregadas.length + r.cambios.length, total: 0, deshecha: null, antes });
    },
    async deshacer(id) {
      const i = importaciones.find((x) => x.id === id);
      const suyas = new Set(ventas.filter((v) => v.lote === id).map((v) => v.id));
      if (i.tipo === "ventas") {
        catalogo = aplicar(catalogo, movimientos.filter((m) => suyas.has(m.venta)).map((m) => ({ ...m, cantidad: -m.cantidad })));
        ventas = ventas.filter((v) => !suyas.has(v.id));
        movimientos = movimientos.filter((m) => !suyas.has(m.venta));
        for (const [c, de] of claves) if (de === id) claves.delete(c);
        const previos = new Set(i.antes.productos.map((p) => p.id));
        catalogo = { ...catalogo, productos: catalogo.productos.filter((p) => previos.has(p.id) || movimientos.some((m) => p.variantes.some((v) => v.id === m.articulo))) };
      } else catalogo = i.antes;
      i.deshecha = new Date().toISOString();
    },
  };
  return demo;
}

/** Archivos CSV de ejemplo hechos con el catálogo de la tienda: se leen igual que uno propio. */
export function archivosEjemplo(estado) {
  const vs = [...indice(estado.catalogo).variantes.values()];
  const dos = (n) => String(n).padStart(2, "0");
  const campo = (x) => `"${String(x).replaceAll('"', '""')}"`;
  const ayer = new Date(Date.now() - DIA);
  const dia = `${dos(ayer.getDate())}/${dos(ayer.getMonth() + 1)}/${ayer.getFullYear()}`;
  const fila = (folio, h, n, cant, pago, status = "Pagada") => { const v = vs[n % vs.length]; return [folio, `${dia} ${h}`, v.producto.nombre, v.talla, v.color, cant, v.precio / 100, (v.precio * cant) / 100, pago, status]; };
  const filas = [
    fila(1041, "10:12", 1, 1, "Efectivo"), fila(1041, "10:12", 8, 1, "Efectivo"), fila(1042, "11:05", 4, 2, "Tarjeta de débito"), fila(1043, "12:40", 0, 1, "Efectivo"),
    [1044, `${dia} 13:22`, "Bolsa de regalo", "", "", 2, 25, 50, "Efectivo", "Pagada"], fila(1045, "15:02", 6, 1, "Tarjeta de crédito"), fila(1046, "16:08", 3, 1, "Efectivo", "Cancelada"), fila(1047, "18:31", 5, 1, "SPEI"),
  ];
  const suma = filas.reduce((a, f) => a + f[7], 0);
  const ventas = [["Reporte de ventas"], [], ["No. de ticket", "Fecha y hora", "Artículo", "Talla", "Color", "Cant.", "P. unitario", "Importe", "Forma de pago", "Estatus"], ...filas, ["", "", "", "", "", "", "Total", suma]];
  const simples = estado.catalogo.productos.filter((p) => p.tipo !== "receta").slice(0, 3);
  const productos = [["Producto", "Talla", "Color", "Código", "Precio venta", "Costo", "Existencia", "Inv. mínimo"],
    ...simples.map((p, i) => { const v = p.variantes[0]; return [p.nombre, v.talla, v.color, v.codigo, v.precio / 100 + (i === 0 ? 20 : 0), v.costo / 100, v.existencia / 1000 + (i === 1 ? 12 : 0), v.minimo / 1000]; }),
    ["Bolsa de regalo", "", "", "", 25, 9, 40, 10], ["Termo", "500 ml", "Negro", "", 289, 130, 12, 3], ["Termo", "500 ml", "Blanco", "", 289, 130, 9, 3], ["Tarjeta de regalo", "", "", "", "", "", 15, ""]];
  const csv = (t) => `\ufeff${t.map((f) => f.map(campo).join(",")).join("\r\n")}`;
  return [new File([csv(ventas)], "ventas-de-ayer.csv"), new File([csv(productos)], "productos.csv")];
}
