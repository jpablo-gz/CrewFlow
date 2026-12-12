import { test } from "node:test";
import assert from "node:assert/strict";
import { fileDisplayName } from "../web/src/lib/fileNames.js";

test("los archivos usan etiquetas legibles y omiten el negocio repetido", () => {
  assert.equal(fileDisplayName("orden-compra-cooperativa-del-sur.pdf"), "Orden de compra cooperativa del sur");
  assert.equal(fileDisplayName("escenarios-de-precio-cafe-y-miel-la-esquina-a-granel.xlsx", "La Esquina a Granel"), "Escenarios de precio cafe y miel");
  assert.equal(fileDisplayName("combo-granola-cafe-de-olla-la-esquina-a-granel.xlsx", "La Esquina a Granel"), "Combo granola cafe de olla");
  assert.equal(fileDisplayName("La_Esquina_a_Granel.pdf", "La Esquina a Granel"), "La Esquina a Granel");
});

test("etiquetas largas conservan palabras y un límite uniforme", () => {
  const title = fileDisplayName("reporte-de-ventas-por-producto-por-canal-y-por-semana-para-la-campana-de-navidad.pdf");
  assert.ok(title.length <= 46);
  assert.ok(title.endsWith("…"));
  assert.match(title, /^Reporte de ventas/);
  assert.equal(fileDisplayName(""), "Archivo");
});
