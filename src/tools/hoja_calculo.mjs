import { z } from "zod";
import { BusinessSchema, normalizedIdentity as norm } from "../business.mjs";

// Estilo compartido con flujo_caja.mjs.
export const MXN = '"$"#,##0.00';
export const PCT = "0.0%";
export const SEMANAS_MES = 4.33; // misma convención que src/finance.mjs
const solido = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
export const encabezado = (row) =>
  row.eachCell((c) => {
    c.fill = solido("FF2F5BE3");
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.alignment = { vertical: "middle", wrapText: true };
  });
export const entrada = (c) => {
  c.fill = solido("FFFFF4C2");
  c.font = { bold: true, color: { argb: "FF1F3A93" } };
};
export const total = (row) => row.eachCell((c) => { c.font = { bold: true }; c.border = { top: { style: "thin" } }; });
export const titulo = (ws, texto, nota) => {
  ws.getCell("A1").value = texto;
  ws.getCell("A1").font = { bold: true, size: 14, color: { argb: "FF2F5BE3" } };
  if (nota) ws.getCell("A2").value = nota;
  ws.getCell("A2").font = { italic: true, color: { argb: "FF666666" } };
};
export const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "negocio";
export const perfil = (profile) => BusinessSchema.parse(profile ?? {});
export const xlsx = async (wb, nombre, vista) => {
  wb.calcProperties.fullCalcOnLoad = true; // Excel/Sheets recalculan al abrir
  const base64 = Buffer.from(await wb.xlsx.writeBuffer()).toString("base64");
  return { nombre, tipo: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", base64, vista };
};
export const $ = (n) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString("es-MX")}`;
export const bonito = (s) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const r2 = (n) => Math.round(n * 100) / 100;

const input = z.object({
  titulo: z.string().max(80).optional().describe("Título corto del análisis, p. ej. 'Precios de diciembre'"),
  escenarios: z
    .array(
      z.object({
        nombre: z.string().max(60).describe("p. ej. 'Subir 5%'"),
        cambio_precio_pct: z.number().min(-90).max(300).describe("Cambio de precio en %: 5 = +5%, -10 = -10%"),
        cambio_ventas_pct: z.number().min(-100).max(500).default(0).describe("Efecto esperado en unidades vendidas en %, p. ej. -3"),
      }),
    )
    .max(6)
    .default([
      { nombre: "Subir 5%", cambio_precio_pct: 5, cambio_ventas_pct: 0 },
      { nombre: "Subir 10%", cambio_precio_pct: 10, cambio_ventas_pct: 0 },
    ])
    .describe("Escenarios de precio a comparar contra el actual"),
  productos_extra: z
    .array(
      z.object({
        nombre: z.string().max(80),
        precio: z.number().nonnegative(),
        costo_variable: z.number().nonnegative().describe("Insumos + empaque por unidad"),
        ventas_semana: z.number().nonnegative().default(0),
      }),
    )
    .max(20)
    .default([])
    .describe("Solo productos nuevos que aún no están en el perfil"),
  combo: z
    .object({
      nombre: z.string().max(80),
      productos: z.array(z.string().max(80)).min(2).max(8).describe("Nombres de productos del perfil que incluye"),
      precio: z.number().positive().describe("Precio de venta del combo"),
    })
    .optional()
    .describe("Combo a evaluar (agrega la hoja 'Combo')"),
});

export default {
  name: "hoja_calculo",
  agentes: ["analista_financiero", "disenador_oferta", "desarrollo_producto"],
  descripcion:
    "Genera un Excel (.xlsx) con fórmulas vivas a partir de los productos, costos y gastos fijos reales del perfil: márgenes por producto, escenarios de cambio de precio, punto de equilibrio y, opcionalmente, la rentabilidad de un combo. Úsala cuando el dueño necesite revisar o ajustar números por su cuenta.",
  input,
  disponible: () => true,
  async run(raw, ctx = {}) {
    const inp = input.parse(raw ?? {});
    const p = perfil(ctx.profile);
    const fee = (p.finanzas.comision_tarjeta_pct ?? 0) / 100;
    const prods = [
      ...p.productos.filter((x) => x.nombre),
      ...inp.productos_extra.map((x) => ({ ...x, costo_ingredientes: x.costo_variable, empaque: 0 })),
    ].map((x) => ({ nombre: x.nombre, precio: x.precio ?? 0, insumos: x.costo_ingredientes ?? 0, empaque: x.empaque ?? 0, ventas: x.ventas_semana ?? 0 }));
    if (!prods.length) throw new Error("El perfil no tiene productos; pásalos en productos_extra.");

    const { default: ExcelJS } = await import("exceljs"); // tarda ~1 s en cargar: solo cuando se usa
    const wb = new ExcelJS.Workbook();
    wb.creator = "CrewFlow";

    // --- Productos
    const ws = wb.addWorksheet("Productos", { views: [{ state: "frozen", ySplit: 5 }] });
    titulo(ws, `${inp.titulo || "Precios y márgenes"} · ${p.nombre || "Mi negocio"}`, "Celdas amarillas: cámbialas y todo se recalcula.");
    ws.getCell("A3").value = "Comisión por cobro con tarjeta";
    ws.getCell("B3").value = fee;
    entrada(ws.getCell("B3"));
    ws.columns = [{ width: 32 }, ...Array(10).fill({ width: 14 })];
    ws.getRow(5).values = ["Producto", "Precio", "Costo insumos", "Empaque", "Comisión", "Costo variable", "Margen $", "Margen %", "Ventas/semana", "Venta semanal $", "Contribución semanal"];
    encabezado(ws.getRow(5));
    const r0 = 6, rN = r0 + prods.length - 1, rT = rN + 1;
    prods.forEach((x, i) => {
      const r = r0 + i;
      ws.getRow(r).values = [x.nombre, x.precio, x.insumos, x.empaque,
        { formula: `B${r}*$B$3` }, { formula: `C${r}+D${r}+E${r}` }, { formula: `B${r}-F${r}` },
        { formula: `IF(B${r}=0,0,G${r}/B${r})` }, x.ventas, { formula: `B${r}*I${r}` }, { formula: `G${r}*I${r}` }];
      ["B", "C", "D", "I"].forEach((c) => entrada(ws.getCell(`${c}${r}`)));
    });
    ws.getRow(rT).values = ["Total", null, null, null, null, null, null, { formula: `IF(J${rT}=0,0,K${rT}/J${rT})` },
      { formula: `SUM(I${r0}:I${rN})` }, { formula: `SUM(J${r0}:J${rN})` }, { formula: `SUM(K${r0}:K${rN})` }];
    total(ws.getRow(rT));
    for (const c of "BCDEFGJK") ws.getColumn(c).numFmt = MXN;
    ws.getColumn("H").numFmt = PCT;
    ws.getCell("B3").numFmt = PCT;

    // Mismos cálculos en JS para el resumen y la vista.
    const econ = prods.map((x) => {
      const cv = x.insumos + x.empaque + x.precio * fee;
      return { ...x, cv, margen: x.precio - cv, pct: x.precio ? (x.precio - cv) / x.precio : 0 };
    });
    const ventaSem = econ.reduce((a, x) => a + x.precio * x.ventas, 0);
    const contribSem = econ.reduce((a, x) => a + x.margen * x.ventas, 0);
    const P = (c, r) => `Productos!$${c}$${r}`;

    // --- Escenarios
    const we = wb.addWorksheet("Escenarios", { views: [{ state: "frozen", ySplit: 3 }] });
    titulo(we, "Escenarios de precio", "Cambia los % amarillos; la comisión y los costos vienen de 'Productos'.");
    we.columns = [{ width: 22 }, { width: 30 }, ...Array(8).fill({ width: 14 })];
    we.getRow(3).values = ["Escenario", "Cambio de precio %", "Cambio en ventas %", "Contribución semanal", "Diferencia semanal", "Diferencia mensual"];
    encabezado(we.getRow(3));
    const k = inp.escenarios.length, d0 = 3 + k + 3, dN = d0 + k * prods.length - 1;
    we.getRow(d0 - 1).values = ["Escenario", "Producto", "Precio actual", "Precio nuevo", "Costo variable", "Margen $", "Margen %", "Ventas/semana", "Contribución semanal", "Vs. actual"];
    encabezado(we.getRow(d0 - 1));
    const escenarios = inp.escenarios.map((e, j) => {
      const s = 4 + j;
      we.getRow(s).values = [e.nombre, e.cambio_precio_pct / 100, e.cambio_ventas_pct / 100,
        { formula: `SUMIF($A$${d0}:$A$${dN},A${s},$I$${d0}:$I$${dN})` }, { formula: `D${s}-${P("K", rT)}` }, { formula: `E${s}*${SEMANAS_MES}` }];
      ["B", "C"].forEach((c) => { entrada(we.getCell(`${c}${s}`)); we.getCell(`${c}${s}`).numFmt = PCT; });
      prods.forEach((_, i) => {
        const r = d0 + j * prods.length + i, pr = r0 + i;
        we.getRow(r).values = [{ formula: `$A$${s}` }, { formula: `Productos!A${pr}` }, { formula: `Productos!B${pr}` },
          { formula: `C${r}*(1+$B$${s})` }, { formula: `Productos!C${pr}+Productos!D${pr}+D${r}*Productos!$B$3` },
          { formula: `D${r}-E${r}` }, { formula: `IF(D${r}=0,0,F${r}/D${r})` },
          { formula: `Productos!I${pr}*(1+$C$${s})` }, { formula: `F${r}*H${r}` }, { formula: `I${r}-Productos!K${pr}` }];
      });
      const c = econ.reduce((a, x) => {
        const precio = x.precio * (1 + e.cambio_precio_pct / 100);
        return a + (precio - x.insumos - x.empaque - precio * fee) * x.ventas * (1 + e.cambio_ventas_pct / 100);
      }, 0);
      return { nombre: e.nombre, contrib: c };
    });
    for (const c of "DEF") we.getColumn(c).numFmt = MXN;
    for (let r = d0; r <= dN; r++) {
      for (const c of "CDEFIJ") we.getCell(`${c}${r}`).numFmt = MXN;
      we.getCell(`G${r}`).numFmt = PCT;
    }

    // --- Equilibrio
    const wq = wb.addWorksheet("Equilibrio", { views: [{ state: "frozen", ySplit: 3 }] });
    titulo(wq, "Punto de equilibrio mensual", `Mes = ${SEMANAS_MES} semanas. Usa la mezcla de ventas de 'Productos'.`);
    wq.columns = [{ width: 40 }, { width: 18 }];
    wq.getRow(3).values = ["Gasto fijo mensual", "Monto"];
    encabezado(wq.getRow(3));
    const gastos = Object.entries(p.finanzas.gastos_fijos_mes ?? {});
    if (!gastos.length) gastos.push(["Gastos fijos (captúralos)", 0]);
    gastos.forEach(([n, v], i) => { wq.getRow(4 + i).values = [bonito(n), v]; entrada(wq.getCell(`B${4 + i}`)); });
    const gT = 4 + gastos.length;
    const filas = [
      ["Total gastos fijos al mes", { formula: `SUM(B4:B${gT - 1})` }, MXN],
      ["Margen de contribución ponderado", { formula: P("H", rT) }, PCT],
      ["Ventas de equilibrio al mes", { formula: `IF(B${gT + 1}<=0,"Sin margen",B${gT}/B${gT + 1})` }, MXN],
      ["Ventas de equilibrio a la semana", { formula: `IF(ISNUMBER(B${gT + 2}),B${gT + 2}/${SEMANAS_MES},"Sin margen")` }, MXN],
      ["Ventas actuales a la semana", { formula: P("J", rT) }, MXN],
      ["Unidades de equilibrio a la semana (mezcla actual)", { formula: `IF(ISNUMBER(B${gT + 3}),ROUNDUP(B${gT + 3}/(${P("J", rT)}/${P("I", rT)}),0),"Sin margen")` }, "0"],
      ["Unidades actuales a la semana", { formula: P("I", rT) }, "0"],
      ["Utilidad operativa estimada al mes", { formula: `${P("K", rT)}*${SEMANAS_MES}-B${gT}` }, MXN],
    ];
    filas.forEach(([n, f, fmt], i) => { const row = wq.getRow(gT + i); row.values = [n, f]; row.getCell(2).numFmt = fmt; });
    total(wq.getRow(gT));
    gastos.forEach((_, i) => (wq.getCell(`B${4 + i}`).numFmt = MXN));
    const fijos = gastos.reduce((a, [, v]) => a + v, 0);
    const mp = ventaSem ? contribSem / ventaSem : 0;

    // --- Combo (opcional)
    let comboTxt = "";
    if (inp.combo) {
      const wc = wb.addWorksheet("Combo", { views: [{ state: "frozen", ySplit: 3 }] });
      titulo(wc, `Combo: ${inp.combo.nombre}`, "Precios y costos vienen de 'Productos'; el precio del combo es editable.");
      wc.columns = [{ width: 36 }, { width: 16 }, { width: 16 }];
      wc.getRow(3).values = ["Producto", "Precio individual", "Costo insumos + empaque"];
      encabezado(wc.getRow(3));
      const faltan = [];
      let suma = 0, costo = 0;
      inp.combo.productos.forEach((n, i) => {
        const r = 4 + i, q = norm(n);
        const idx = prods.findIndex((x) => norm(x.nombre).includes(q) || q.includes(norm(x.nombre).split(" · ")[0]));
        if (idx < 0) { faltan.push(n); wc.getRow(r).values = [`${n} (no está en Productos)`, 0, 0]; entrada(wc.getCell(`B${r}`)); entrada(wc.getCell(`C${r}`)); return; }
        wc.getRow(r).values = [{ formula: `Productos!A${r0 + idx}` }, { formula: `Productos!B${r0 + idx}` }, { formula: `Productos!C${r0 + idx}+Productos!D${r0 + idx}` }];
        suma += prods[idx].precio; costo += prods[idx].insumos + prods[idx].empaque;
      });
      const b = 4 + inp.combo.productos.length;
      [
        ["Suma de precios individuales", { formula: `SUM(B4:B${b - 1})` }, MXN],
        ["Precio del combo", inp.combo.precio, MXN],
        ["Descuento para el cliente", { formula: `IF(B${b}=0,0,1-B${b + 1}/B${b})` }, PCT],
        ["Costo variable del combo (con comisión)", { formula: `SUM(C4:C${b - 1})+B${b + 1}*Productos!$B$3` }, MXN],
        ["Margen $ del combo", { formula: `B${b + 1}-B${b + 3}` }, MXN],
        ["Margen % del combo", { formula: `IF(B${b + 1}=0,0,B${b + 4}/B${b + 1})` }, PCT],
      ].forEach(([n, f, fmt], i) => { const row = wc.getRow(b + i); row.values = [n, f]; row.getCell(2).numFmt = fmt; });
      entrada(wc.getCell(`B${b + 1}`));
      for (let r = 4; r < b; r++) for (const c of "BC") wc.getCell(`${c}${r}`).numFmt = MXN;
      const mc = inp.combo.precio - costo - inp.combo.precio * fee;
      comboTxt = ` Combo ${$(inp.combo.precio)}: margen ${$(mc)} (${Math.round((mc / inp.combo.precio) * 100)}%)${suma ? `, ${Math.round((1 - inp.combo.precio / suma) * 100)}% de descuento` : ""}.${faltan.length ? ` Sin datos: ${faltan.join(", ")}.` : ""}`;
    }

    const nombre = `${slug(inp.titulo || "precios y margenes")}-${slug(p.nombre)}.xlsx`;
    const resumen = (`Excel con fórmulas: ${prods.length} productos, contribución semanal ${$(contribSem)} (margen ${Math.round(mp * 100)}%). ` +
      escenarios.map((e) => `${e.nombre}: ${$(e.contrib)}/sem`).join("; ") +
      `. Gastos fijos ${$(fijos)}/mes; equilibrio ${mp > 0 ? `${$(fijos / mp)}/mes` : "sin margen"}.` + comboTxt).slice(0, 300);
    return {
      resumen,
      archivo: await xlsx(wb, nombre, {
        tipo: "tabla",
        columnas: ["Producto", "Precio", "Margen %", "Contribución semanal"],
        filas: econ.slice(0, 12).map((x) => [x.nombre, r2(x.precio), `${Math.round(x.pct * 100)}%`, r2(x.margen * x.ventas)]),
      }),
    };
  },
};
