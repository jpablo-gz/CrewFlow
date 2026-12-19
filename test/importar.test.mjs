import test from "node:test";
import assert from "node:assert/strict";
import { analizar, armarVentas, aTexto, calcularImportacion, compararProductos, faltan, leerCsv, leerProductos, leerVentas, metodoDe, numero, ordenFechas, porArticulo } from "../src/importar.mjs";

const ahora = new Date(2026, 11, 18, 14, 0);
const catalogo = {
  productos: [
    { id: "gorra", nombre: "Gorra Clásica", tipo: "variantes", categoria: "", variantes: [
      { id: "g-n", talla: "Ajustable", color: "Negro", codigo: "750100", precio: 34900, costo: 13800, existencia: 5000, minimo: 0 },
      { id: "g-a", talla: "Ajustable", color: "Arena", codigo: "", precio: 34900, costo: 13800, existencia: 5000, minimo: 0 },
    ] },
    { id: "taco", nombre: "Taco", tipo: "receta", categoria: "", variantes: [{ id: "taco-u", talla: "", color: "", codigo: "", precio: 2500, costo: 0, existencia: 0, minimo: 0, receta: [{ insumo: "carne", cantidad: 80 }] }] },
  ],
  insumos: [{ id: "carne", nombre: "Carne", unidad: "kg", costo: 18000, existencia: 1000, minimo: 0 }],
};
const abrir = (csv) => analizar([{ nombre: "", filas: leerCsv(csv) }]);
const ventasDe = (csv, opciones) => leerVentas(abrir(csv), catalogo, { ahora, ...opciones });
let n = 0;
const idDe = () => `id-${++n}`;

test("números con formatos de México, Europa y contabilidad", () => {
  const casos = { "$1,234.50": 1234.5, "1.234,50": 1234.5, "1,234": 1234, "12,5": 12.5, "(80)": -80, "-3": -3, "$ 1 200 MXN": 1200, "2 pzas": 2, "1.234.567": 1234567, ".5": 0.5 };
  for (const [t, v] of Object.entries(casos)) assert.equal(numero(t), v, t);
  for (const t of ["", "abc", "12a", null]) assert.equal(numero(t), null);
  assert.equal(numero(0), 0);
});
test("fechas: día/mes por defecto, mes/día cuando la columna lo demuestra, hora y nombres de mes", () => {
  assert.deepEqual(ordenFechas(["03/12/2026", "14/12/2026"], ahora), { orden: "dma", duda: false });
  assert.deepEqual(ordenFechas(["12/14/2026", "12/03/2026"], ahora), { orden: "mda", duda: false });
  assert.deepEqual(ordenFechas(["12/01/2026", "12/02/2026"], ahora), { orden: "dma", duda: true });
  // 05/12 podría ser mayo o diciembre; 12/05 a futuro decide.
  assert.equal(ordenFechas(["11/12/2026", "12/11/2026"], new Date(2026, 10, 20)).duda, true);
  const f = (t, orden) => { const r = ventasDe(`Fecha,Producto,Total\n"${t}",Taco,25`, { orden }); return r.ventas[0] ? new Date(r.ventas[0].fecha) : r.omitidas[0].motivo; };
  assert.equal(+f("03/12/2026 5:30 p.m."), +new Date(2026, 11, 3, 17, 30));
  assert.equal(+f("12/03/2026 17:30", "mda"), +new Date(2026, 11, 3, 17, 30));
  assert.equal(+f("2026-12-03T09:05:00"), +new Date(2026, 11, 3, 9, 5));
  assert.equal(+f("3 de dic. de 2026"), +new Date(2026, 11, 3, 12));
  assert.equal(+f("12:15 a.m. 03/12/26"), +new Date(2026, 11, 3, 12, 0), "la hora antes de la fecha no se usa");
  assert.equal(f("31/02/2026"), "No se entiende la fecha");
  assert.equal(f("25/12/2026"), "Fecha futura");
});
test("reconoce columnas aunque haya títulos arriba, acentos y columnas engañosas", () => {
  const r = abrir("Reporte de diciembre\n\nFecha de venta;Nombre del cliente;Artículo;Cant.;P. unitario;Subtotal;Total;Forma de pago;Costo de venta\n03/12/2026;Luis;Taco;2;25;50;50;Efectivo;14");
  assert.equal(r.tipo, "ventas");
  assert.deepEqual(r.mapa, { fecha: 0, producto: 2, cantidad: 3, precio: 4, total: 6, metodo: 7 });
  assert.equal(r.filas[0].n, 4);
  const p = abrir("SKU,Descripción,Departamento,Precio costo,Precio venta,Inventario,Inv. Mínimo\n1,Gorra,Ropa,100,200,5,2");
  assert.equal(p.tipo, "productos");
  assert.deepEqual(p.mapa, { codigo: 0, nombre: 1, categoria: 2, costo: 3, precio: 4, existencia: 5, minimo: 6 });
  const resumen = abrir("Artículo,Artículos vendidos,Ventas netas\nTaco,30,750");
  assert.ok(faltan("ventas", resumen.mapa).includes("fecha") || resumen.tipo === "productos");
  assert.deepEqual(faltan("ventas", { fecha: 0, producto: 1 }), ["total"]);
});
test("las filas con el mismo folio forman un ticket, aun con la fecha solo en la primera", () => {
  const r = ventasDe("Folio,Fecha,Producto,Cantidad,Precio,Total\nA1,03/12/2026 10:00,Gorra Clásica Ajustable Negro,1,349,374\nA1,03/12/2026 10:00,Taco,1,25,374\n,,Taco,1,25,374\nA2,03/12/2026 11:00,Taco,2,25,50");
  assert.equal(r.ventas.length, 2);
  const a1 = r.ventas[1];
  assert.deepEqual(a1.lineas.map((l) => [l.variante, l.importe]), [["g-n", 34900], ["taco-u", 2500], ["taco-u", 2500]], "el total repetido es del ticket");
  assert.equal(r.ventas[0].total, 5000);
  const desc = ventasDe("Folio,Fecha,Producto,Cantidad,Precio,Total\nA1,03/12/2026,Taco,2,25,45");
  assert.equal(desc.ventas[0].total, 4500, "un total menor es un descuento");
});
test("una fila de totales no se suma como si fuera parte del último ticket", () => {
  for (const t of ["Total", "SUBTOTAL", "Gran total", "Totales del día", "Total general"]) {
    const r = ventasDe(`Folio,Fecha,Producto,Cantidad,Total\nA1,03/12/2026,Taco,1,25\n,,${t},1,25`);
    assert.deepEqual([r.ventas.length, r.ventas[0].total, r.omitidas.length], [1, 2500, 1], t);
  }
});
test("lo que no es una venta se omite con su motivo; un producto desconocido no se pierde", () => {
  const r = ventasDe("Fecha,Código,Producto,Cantidad,Total,Estado\n03/12/2026,750100,Cachucha negra,1,349,Pagada\n03/12/2026,,Taco,1,25,Cancelada\n03/12/2026,,Taco,-1,-25,\n,,TOTAL,,399,\n,,,,399,\n03/12/2026,,Gorra Clasica negra ajustable nueva,1,300,\n03/12/2026,,Pulsera,1,x,");
  assert.equal(r.ventas.length, 2);
  assert.ok(r.ventas.some((v) => v.lineas[0].variante === "g-n"), "el código manda sobre el nombre");
  assert.deepEqual(r.omitidas.map((o) => o.motivo), ["Cancelada o devuelta", "Cancelada o devuelta", "Fila de totales o vacía", "Fila de totales o vacía", "Sin precio ni total"]);
  assert.equal(r.desconocidos.length, 1);
  assert.equal(r.desconocidos[0].parecida, "g-n");
  const e = armarVentas(r, {});
  assert.equal(e.ventas.length, 2);
  assert.equal(e.ventas.flatMap((v) => v.lineas).filter((l) => !l.variante).length, 1);
});
test("las claves no cambian al subir otra vez, aunque el archivo traiga más días", () => {
  const dia = "03/12/2026,Taco,1,25\n03/12/2026,Taco,1,25\n";
  const a = ventasDe(`Fecha,Producto,Cantidad,Total\n${dia}`);
  assert.equal(new Set(a.ventas.map((v) => v.clave)).size, 2, "dos ventas iguales son dos ventas");
  const b = ventasDe(`Reporte\nFecha,Producto,Cantidad,Total\n02/12/2026,Taco,1,25\n${dia}03/12/2026,Taco,1,25`);
  assert.equal(b.ventas.filter((v) => !a.ventas.some((x) => x.clave === v.clave)).length, 2);
});
test("historial no mueve existencias; ventas nuevas sí; lo recién creado nunca", () => {
  const r = ventasDe("Fecha,Producto,Cantidad,Total\n03/12/2026,Taco,2,50\n03/12/2026,\"Gorra Clásica (Ajustable, Negro)\",1,349\n03/12/2026,Pulsera,1,90");
  const base = { id: "x", archivo: "", ...armarVentas(r, { pulsera: "crear" }) };
  const mov = (descontar) => porArticulo(calcularImportacion(catalogo, { ...base, descontar }, idDe).ventas.flatMap((v) => v.movimientos)).map((m) => [m.articulo, m.cantidad]);
  assert.deepEqual(mov(false), []);
  assert.deepEqual(mov(true).sort(), [["carne", -160], ["g-n", -1000]]);
  const c = calcularImportacion(catalogo, { ...base, descontar: true }, idDe);
  assert.equal(c.nuevos[0].nombre, "Pulsera");
  assert.equal(c.ventas.reduce((a, v) => a + v.total, 0), 48900);
  assert.equal(c.ventas.find((v) => v.total === 34900).costo, 13800);
});
test("productos: crea, agrupa tallas, cambia solo lo distinto y explica lo que omite", () => {
  const { filas, omitidas } = leerProductos(abrir("Producto,Talla,Color,Código,Precio,Costo,Existencia\nPlayera,S,Blanco,1,259,96,12\nPlayera,M,Blanco,2,259,96,-3\nPlayera,M,Blanco,3,259,96,1\nGorra Clásica,Ajustable,Negro,750100,369,138,5\nGorra Clásica,Ajustable,Arena,,349,138,5\nGorra Clásica,Cerrada,Vino,,349,138,4\nTaco,,,,30,9,50\nLlavero,,,,,10,5\nTotal,,,,,,90"));
  assert.equal(omitidas.length, 1);
  const r = compararProductos(filas, catalogo);
  assert.equal(r.nuevos.length, 1);
  assert.deepEqual([r.nuevos[0].tipo, r.nuevos[0].variantes.map((v) => v.existencia)], ["variantes", [12000, 0]]);
  assert.deepEqual(r.cambios.map((c) => [c.variante, c.despues]), [["g-n", { precio: 36900 }], ["taco-u", { precio: 3000 }]], "una receta no recibe costo ni existencias");
  assert.equal(r.agregadas[0].variante.color, "Vino");
  assert.equal(r.iguales, 1);
  assert.deepEqual(r.omitidas.map((o) => o.motivo), ["Repetido en el archivo", "Falta el precio"]);
});
test("CSV con comillas, punto y coma, saltos dentro de celdas y Windows-1252", () => {
  assert.deepEqual(leerCsv('a;b\r\n"x;1";"dice ""hola""\nsí"\r\n').slice(0, 2), [["a", "b"], ["x;1", 'dice "hola"\nsí']]);
  assert.equal(aTexto(Uint8Array.from([0x41, 0xf1, 0x6f]).buffer), "Año");
  assert.equal(aTexto(new TextEncoder().encode("\ufeffAño").buffer).replace("\ufeff", ""), "Año");
  assert.equal(metodoDe("Tarjeta de débito"), "tarjeta");
  assert.equal(metodoDe("Vales"), "otro");
});
