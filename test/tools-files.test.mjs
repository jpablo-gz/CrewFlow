import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { PDFDocument } from "pdf-lib";
import { buildStoreDemo } from "../web/src/lib/storeDemos.js";
import { breakEven } from "../src/finance.mjs";
import { BusinessSchema } from "../src/business.mjs";
import hojaCalculo from "../src/tools/hoja_calculo.mjs";
import flujoCaja from "../src/tools/flujo_caja.mjs";
import ordenCompra from "../src/tools/orden_compra.mjs";
import checklistPdf from "../src/tools/checklist_pdf.mjs";
import calendarioIcs, { plegar } from "../src/tools/calendario_ics.mjs";
import tablaCsv from "../src/tools/tabla_csv.mjs";
import { catalog } from "../src/catalog.mjs";

const profile = buildStoreDemo("fisica").profile;
const ctx = { profile, agentId: "test" };
const bytes = (r) => Buffer.from(r.archivo.base64, "base64");
const libro = async (r) => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(bytes(r)); return wb; };
const formulas = (ws) => { const f = []; ws.eachRow((row) => row.eachCell((c) => c.formula && f.push(c.formula))); return f; };
const tools = [hojaCalculo, flujoCaja, ordenCompra, checklistPdf, calendarioIcs, tablaCsv];

test("las herramientas de archivos cumplen el contrato", () => {
  const ids = new Set(catalog.map((a) => a.id));
  for (const t of tools) {
    assert.match(t.name, /^[a-z_]+$/);
    assert.ok(t.agentes.length && t.agentes.every((a) => ids.has(a)), t.name);
    assert.ok(t.descripcion && t.disponible() && typeof t.run === "function");
  }
});

test("hoja_calculo arma un Excel con fórmulas vivas y cifras de finance.mjs", async () => {
  const r = await hojaCalculo.run({ combo: { nombre: "Desayuno", productos: ["Granola con cacao", "Miel de azahar"], precio: 190 } }, ctx);
  assert.ok(r.resumen.length <= 300 && r.resumen.includes("$29,818"), r.resumen); // = breakEven()
  assert.equal(breakEven(BusinessSchema.parse(profile)).ventas_equilibrio_mes, 29818);
  assert.ok(r.archivo.base64.length < 400_000);
  const wb = await libro(r);
  assert.deepEqual(wb.worksheets.map((w) => w.name), ["Productos", "Escenarios", "Equilibrio", "Combo"]);
  const p = wb.getWorksheet("Productos");
  assert.equal(p.getCell("A6").value, profile.productos[0].nombre);
  assert.equal(p.getCell("G6").formula, "B6-F6");
  assert.equal(p.getCell("F6").formula, "C6+D6+E6");
  assert.equal(p.getCell("H6").numFmt, "0.0%");
  assert.equal(p.getCell("B3").value, 0.034);
  assert.equal(p.views[0].state, "frozen");
  assert.ok(formulas(wb.getWorksheet("Escenarios")).some((f) => f.startsWith("SUMIF(")));
  assert.equal(wb.getWorksheet("Escenarios").getCell("B4").value, 0.05);
  assert.ok(formulas(wb.getWorksheet("Equilibrio")).some((f) => f.includes("ROUNDUP")));
  assert.ok(formulas(wb.getWorksheet("Combo")).includes("SUM(B4:B5)"));
  assert.equal(r.archivo.vista.tipo, "tabla");
  assert.ok(r.archivo.vista.filas.length <= 12);
});

test("hoja_calculo valida su entrada y exige productos", async () => {
  assert.equal(hojaCalculo.input.safeParse({ escenarios: [{ nombre: "x", cambio_precio_pct: "5" }] }).success, false);
  assert.equal(hojaCalculo.input.parse({}).escenarios.length, 2);
  await assert.rejects(hojaCalculo.run({}, { profile: {} }), /productos/);
  const r = await hojaCalculo.run({ productos_extra: [{ nombre: "Pan", precio: 20, costo_variable: 8, ventas_semana: 10 }] }, { profile: {} });
  assert.match(r.resumen, /\$120/);
});

test("flujo_caja proyecta 4 semanas con saldo acumulado sin referencias circulares", async () => {
  const r = await flujoCaja.run({ inicio: "2026-12-14", movimientos: [{ concepto: "Compra de café", tipo: "egreso", semana: 2, monto: 1760 }] }, ctx);
  const ws = (await libro(r)).getWorksheet("Flujo de caja");
  assert.equal(ws.getCell("B3").value, "Semana 1 (14 dic)");
  assert.equal(ws.getCell("C4").formula, "B15"); // caja inicial = saldo anterior
  assert.equal(ws.getCell("B6").formula, "SUM(B5:B5)");
  assert.equal(ws.getCell("B13").formula, "SUM(B7:B12)");
  assert.equal(ws.getCell("E15").formula, "E4+E14");
  assert.equal(ws.getCell("C12").value, 1760);
  const filas = r.archivo.vista.filas;
  assert.equal(filas.length, 4);
  assert.equal(filas[1][2] - filas[0][2], 1760);
  assert.match(r.resumen, /caja inicial \$4,850/);
  assert.equal(flujoCaja.input.safeParse({ movimientos: [{ concepto: "x", tipo: "egreso", semana: 5, monto: 1 }] }).success, false);
});

test("orden_compra genera un PDF con proveedor y precios del perfil", async () => {
  const r = await ordenCompra.run({ proveedor: "cooperativa del sur", items: [{ insumo: "Café tostado para olla", cantidad: 4 }, { insumo: "Canela ¿en raja? ¡sí! 🌿", cantidad: 1, unidad: "kg", precio_unitario: 210 }], fecha_entrega: "2026-12-18", notas: "Pago contra entrega. Recepción de 8 a 10 a. m." }, ctx);
  const buf = bytes(r);
  assert.equal(buf.subarray(0, 5).toString(), "%PDF-");
  const doc = await PDFDocument.load(buf);
  assert.equal(doc.getPageCount(), 1);
  assert.match(r.resumen, /Cooperativa del Sur/);
  assert.match(r.resumen, /\$914\.00/); // 4 × 176 + 210
  assert.match(r.resumen, /mínimo 5/);
  assert.deepEqual(r.archivo.vista.filas[0], ["Café tostado para olla", "4 kg", 176, 704]);
  assert.equal(ordenCompra.input.safeParse({ proveedor: "x", items: [] }).success, false);
});

test("checklist_pdf genera páginas con casillas y salta de página", async () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ tarea: `Revisar báscula y limpieza del área ${i + 1}`, frecuencia: "Diario", responsable: "Encargado" }));
  const r = await checklistPdf.run({ titulo: "Apertura de tienda", secciones: [{ nombre: "Antes de abrir", items }, { nombre: "Caja", items: items.slice(0, 5) }] }, ctx);
  const buf = bytes(r);
  assert.equal(buf.subarray(0, 5).toString(), "%PDF-");
  assert.ok((await PDFDocument.load(buf)).getPageCount() >= 2);
  assert.equal(r.archivo.vista.tipo, "lista");
  assert.match(r.resumen, /35 tareas/);
  assert.equal(checklistPdf.input.safeParse({ titulo: "x", secciones: [] }).success, false);
});

test("calendario_ics cumple RFC 5545: CRLF, escapes, UID y recurrencia", async () => {
  const r = await calendarioIcs.run({ nombre: "Campaña", eventos: [
    { titulo: "Post: 2x1, granola; café", inicio: "2026-12-15T09:00", descripcion: "Línea 1\nLínea 2 con \\ barra", repetir_semanas: 4 },
    { titulo: "Inventario", inicio: "2026-12-20" },
  ] });
  const ics = bytes(r).toString("utf8");
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(ics), "solo CRLF");
  assert.match(ics, /SUMMARY:Post: 2x1\\, granola\\; café/);
  assert.match(ics, /DESCRIPTION:Línea 1\\nLínea 2 con \\\\ barra/);
  assert.match(ics, /DTSTART;TZID=America\/Mexico_City:20261215T090000\r\nDTEND;TZID=America\/Mexico_City:20261215T100000/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261220\r\nDTEND;VALUE=DATE:20261221/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;COUNT=4/);
  assert.equal(ics.match(/^UID:/gm).length, 2);
  assert.match(ics, /DTSTAMP:\d{8}T\d{6}Z/);
  for (const l of plegar("DESCRIPTION:" + "ñ".repeat(100)).split("\r\n")) assert.ok(Buffer.byteLength(l) <= 75);
  assert.equal(r.archivo.vista.items.length, 2);
  assert.equal(calendarioIcs.input.safeParse({ nombre: "x", eventos: [{ titulo: "a", inicio: "2026-12-15T09:00Z" }] }).success, false);
});

test("tabla_csv escribe BOM, comillas y neutraliza fórmulas", async () => {
  const r = await tablaCsv.run({ nombre: "Métricas", columnas: ["Segmento", "Nota", "Valor"], filas: [["Mamás, oficina", 'dice "hola"', 12.5], ["=HYPERLINK(1)", null, -3], ["Solo uno"]] });
  const csv = bytes(r).toString("utf8");
  assert.ok(csv.startsWith("﻿Segmento,Nota,Valor\r\n"));
  assert.match(csv, /"Mamás, oficina","dice ""hola""",12.5\r\n/);
  assert.match(csv, /'=HYPERLINK\(1\),,-3\r\n/);
  assert.match(csv, /Solo uno,,\r\n$/);
  assert.equal(r.archivo.vista.filas.length, 3);
  assert.equal(tablaCsv.input.safeParse({ nombre: "x", columnas: [], filas: [[1]] }).success, false);
});
