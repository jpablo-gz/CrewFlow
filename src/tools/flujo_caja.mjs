import { z } from "zod";
import { MXN, PCT, SEMANAS_MES, encabezado, entrada, total, titulo, slug, perfil, xlsx, $, bonito } from "./hoja_calculo.mjs";

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Usa AAAA-MM-DD");
const input = z.object({
  inicio: fecha.optional().describe("Lunes en que empieza la semana 1 (AAAA-MM-DD). Por omisión, el próximo lunes"),
  crecimiento_semanal_pct: z.number().min(-50).max(100).default(0).describe("Cambio esperado de ventas cada semana en %, p. ej. 3"),
  movimientos: z
    .array(
      z.object({
        concepto: z.string().max(60).describe("p. ej. 'Compra de café', 'Pago de aguinaldo'"),
        tipo: z.enum(["ingreso", "egreso"]),
        semana: z.number().int().min(1).max(4),
        monto: z.number().positive(),
      }),
    )
    .max(20)
    .default([])
    .describe("Ingresos o gastos puntuales además de las ventas y gastos fijos del perfil"),
});

const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export default {
  name: "flujo_caja",
  agentes: ["planificador_presupuesto", "analista_financiero"],
  descripcion:
    "Genera un Excel (.xlsx) de flujo de caja a 4 semanas con fórmulas: ventas estimadas del historial del perfil, costo variable, comisión, gastos fijos, movimientos puntuales y saldo acumulado. Úsala para ver si alcanza la caja o planear un gasto.",
  input,
  disponible: () => true,
  async run(raw, ctx = {}) {
    const inp = input.parse(raw ?? {});
    const p = perfil(ctx.profile);
    const prods = p.productos.filter((x) => x.precio && x.ventas_semana);
    const ventaProd = prods.reduce((a, x) => a + x.precio * x.ventas_semana, 0);
    const hist = p.historial_semanal.filter((h) => h.ventas).slice(-4);
    const base = hist.length ? hist.reduce((a, h) => a + h.ventas, 0) / hist.length : ventaProd || (p.finanzas.ventas_mes_promedio ?? 0) / SEMANAS_MES;
    const costoPct = ventaProd ? prods.reduce((a, x) => a + ((x.costo_ingredientes ?? 0) + (x.empaque ?? 0)) * x.ventas_semana, 0) / ventaProd : 0;
    const fee = (p.finanzas.comision_tarjeta_pct ?? 0) / 100;
    const caja = p.finanzas.caja_disponible ?? 0;
    const gastos = Object.entries(p.finanzas.gastos_fijos_mes ?? {});

    let inicio = inp.inicio ? new Date(`${inp.inicio}T12:00:00Z`) : new Date();
    if (!inp.inicio) inicio.setUTCDate(inicio.getUTCDate() + ((8 - inicio.getUTCDay()) % 7 || 7));
    const semanas = [0, 1, 2, 3].map((i) => { const d = new Date(inicio); d.setUTCDate(d.getUTCDate() + 7 * i); return `Semana ${i + 1} (${d.getUTCDate()} ${meses[d.getUTCMonth()]})`; });

    const agrupar = (tipo) => {
      const m = new Map();
      for (const x of inp.movimientos.filter((x) => x.tipo === tipo)) {
        const v = m.get(x.concepto) ?? [0, 0, 0, 0];
        v[x.semana - 1] += x.monto;
        m.set(x.concepto, v);
      }
      return [...m];
    };
    const ingresos = agrupar("ingreso"), egresos = agrupar("egreso");

    // Filas de la tabla; los supuestos van debajo y se conocen de antemano.
    const nTabla = 8 + ingresos.length + gastos.length + egresos.length;
    const s0 = 3 + nTabla + 3; // primera fila de supuestos
    const S = { caja: s0, base: s0 + 1, crec: s0 + 2, costo: s0 + 3, fee: s0 + 4 };
    const gastoFila = (i) => s0 + 5 + i;

    const { default: ExcelJS } = await import("exceljs"); // tarda ~1 s en cargar: solo cuando se usa
    const wb = new ExcelJS.Workbook();
    wb.creator = "CrewFlow";
    const ws = wb.addWorksheet("Flujo de caja", { views: [{ state: "frozen", ySplit: 3, xSplit: 1 }] });
    titulo(ws, `Flujo de caja 4 semanas · ${p.nombre || "Mi negocio"}`, "Cambia los supuestos amarillos (abajo) y todo se recalcula.");
    ws.columns = [{ width: 34 }, ...Array(5).fill({ width: 18 })];
    ws.getRow(3).values = ["Concepto", ...semanas, "Total"];
    encabezado(ws.getRow(3));

    let r = 4;
    const cols = ["B", "C", "D", "E"];
    const fila = (nombre, f, tot = (rr) => ({ formula: `SUM(B${rr}:E${rr})` })) => {
      const rr = r++;
      ws.getRow(rr).values = [nombre, ...cols.map((c, i) => f(c, i, rr)), tot(rr)];
      return rr;
    };
    const rCaja = r++; // se llena al final (depende del saldo)
    const rVentas = fila("Ventas estimadas", (c, i) => ({ formula: `$B$${S.base}*(1+$B$${S.crec})^${i}` }));
    const rIng = ingresos.map(([n, v]) => fila(n, (c, i) => v[i]));
    rIng.forEach((rr) => cols.forEach((c) => entrada(ws.getCell(`${c}${rr}`))));
    const finIng = r - 1;
    const rTI = fila("Total ingresos", (c) => ({ formula: `SUM(${c}${rVentas}:${c}${finIng})` }));
    const rCosto = fila("Costo de mercancía y empaque", (c) => ({ formula: `${c}${rVentas}*$B$${S.costo}` }));
    fila("Comisión por cobro con tarjeta", (c) => ({ formula: `${c}${rVentas}*$B$${S.fee}` }));
    gastos.forEach(([n], i) => fila(`${bonito(n)} (fijo)`, () => ({ formula: `$B$${gastoFila(i)}/${SEMANAS_MES}` })));
    const rEgr = egresos.map(([n, v]) => fila(n, (c, i) => v[i]));
    rEgr.forEach((rr) => cols.forEach((c) => entrada(ws.getCell(`${c}${rr}`))));
    const finEgr = r - 1;
    const rTE = fila("Total egresos", (c) => ({ formula: `SUM(${c}${rCosto}:${c}${finEgr})` }));
    const rNeto = fila("Flujo neto", (c) => ({ formula: `${c}${rTI}-${c}${rTE}` }));
    const rSaldo = fila("Saldo final", (c) => ({ formula: `${c}${rCaja}+${c}${rNeto}` }), (rr) => ({ formula: `E${rr}` }));
    ws.getRow(rCaja).values = ["Caja al inicio", ...cols.map((c, i) => ({ formula: i ? `${cols[i - 1]}${rSaldo}` : `$B$${S.caja}` })), { formula: `B${rCaja}` }];
    [rTI, rTE].forEach((rr) => total(ws.getRow(rr)));
    ws.getRow(rSaldo).font = { bold: true, color: { argb: "FF2F5BE3" } };

    ws.getRow(s0 - 1).values = ["Supuestos", "Valor"];
    encabezado(ws.getRow(s0 - 1));
    const sup = [
      ["Caja disponible hoy", caja, MXN],
      [hist.length ? `Venta semanal base (promedio de ${hist.length} semanas)` : "Venta semanal base", Math.round(base), MXN],
      ["Crecimiento semanal de ventas", inp.crecimiento_semanal_pct / 100, PCT],
      ["Costo de mercancía y empaque (% de ventas)", Math.round(costoPct * 1000) / 1000, PCT],
      ["Comisión por cobro con tarjeta (% de ventas)", fee, PCT],
      ...gastos.map(([n, v]) => [`${bonito(n)} (mensual)`, v, MXN]),
    ];
    sup.forEach(([n, v, fmt], i) => { const row = ws.getRow(s0 + i); row.values = [n, v]; row.getCell(2).numFmt = fmt; entrada(row.getCell(2)); });
    for (let rr = 4; rr <= rSaldo; rr++) for (const c of "BCDEF") ws.getCell(`${c}${rr}`).numFmt = MXN;

    // Misma proyección en JS para el resumen y la vista.
    const fijosSem = gastos.reduce((a, [, v]) => a + v, 0) / SEMANAS_MES;
    let saldo = caja;
    const filas = [0, 1, 2, 3].map((i) => {
      const ventas = base * (1 + inp.crecimiento_semanal_pct / 100) ** i;
      const ing = ventas + ingresos.reduce((a, [, v]) => a + v[i], 0);
      const egr = ventas * (costoPct + fee) + fijosSem + egresos.reduce((a, [, v]) => a + v[i], 0);
      saldo += ing - egr;
      return [semanas[i], Math.round(ing), Math.round(egr), Math.round(saldo)];
    });
    const minimo = Math.min(...filas.map((f) => f[3]));
    const resumen = `Flujo de caja 4 semanas con fórmulas: caja inicial ${$(caja)}, venta base ${$(base)}/sem, gastos fijos ${$(fijosSem)}/sem. Saldo final ${$(saldo)}; punto más bajo ${$(minimo)}${minimo < 0 ? " (¡caja negativa!)" : ""}.`;
    return {
      resumen: resumen.slice(0, 300),
      archivo: await xlsx(wb, `flujo-de-caja-${slug(p.nombre)}.xlsx`, { tipo: "tabla", columnas: ["Semana", "Ingresos", "Egresos", "Saldo final"], filas }),
    };
  },
};
