import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { aCentavos, aplicar, calcularAjuste, calcularVenta, disponible, indice, ProductoSchema, sinCostos, sugerirCompras } from "../src/comercio.mjs";

const catalogo = () => ({
  productos: [
    { id: "gorra", nombre: "Gorra", tipo: "variantes", categoria: "", variantes: [
      { id: "g-negra", talla: "M", color: "Negro", codigo: "750", precio: 34990, costo: 14000, existencia: 3000, minimo: 2000 },
      { id: "g-azul", talla: "M", color: "Azul", codigo: "", precio: 34990, costo: 14000, existencia: 10000, minimo: 2000 },
    ] },
    { id: "taco", nombre: "Taco", tipo: "receta", categoria: "", variantes: [
      { id: "taco-u", talla: "", color: "", codigo: "", precio: 2500, costo: 0, existencia: 0, minimo: 0, receta: [{ insumo: "carne", cantidad: 80 }, { insumo: "tortilla", cantidad: 2000 }] },
    ] },
  ],
  insumos: [
    { id: "carne", nombre: "Carne", unidad: "kg", costo: 18000, existencia: 1000, minimo: 500 },
    { id: "tortilla", nombre: "Tortilla", unidad: "pieza", costo: 100, existencia: 100000, minimo: 20000 },
  ],
});
const venta = (items, extra = {}) => ({ id: randomUUID(), items, descuento: 0, metodo: "efectivo", recibido: null, ...extra });

test("el precio sale del catálogo y las partidas repetidas se juntan", () => {
  const r = calcularVenta(catalogo(), venta([{ variante: "g-negra", cantidad: 1, precio: 1 }, { variante: "g-negra", cantidad: 1 }], { recibido: 700 }));
  assert.equal(r.venta.total, 69980);
  assert.equal(r.lineas.length, 1);
  assert.equal(r.lineas[0].nombre, "Gorra (M, Negro)");
  assert.deepEqual(r.movimientos, [{ tipo: "venta", clase: "variante", articulo: "g-negra", cantidad: -2000 }]);
});
test("una receta descuenta insumos y calcula su costo", () => {
  const c = catalogo();
  const r = calcularVenta(c, venta([{ variante: "taco-u", cantidad: 3 }]));
  assert.deepEqual(r.movimientos.map((m) => [m.articulo, m.cantidad]), [["carne", -240], ["tortilla", -6000]]);
  assert.equal(r.lineas[0].costo, 1640); // 80 g de carne a $180/kg + 2 tortillas a $1
  assert.equal(r.venta.costo, 4920);
  const { insumos, variantes } = indice(aplicar(c, r.movimientos));
  assert.equal(insumos.get("carne").existencia, 760);
  assert.equal(disponible(variantes.get("taco-u"), insumos), 9000);
});
test("vender de más se registra y se marca; descuentos y efectivo imposibles se rechazan", () => {
  assert.deepEqual(calcularVenta(catalogo(), venta([{ variante: "g-negra", cantidad: 5 }])).faltantes, [{ clase: "variante", articulo: "g-negra" }]);
  assert.throws(() => calcularVenta(catalogo(), venta([{ variante: "g-negra", cantidad: 1 }], { descuento: 400 })), /descuento/);
  assert.throws(() => calcularVenta(catalogo(), venta([{ variante: "g-negra", cantidad: 1 }], { recibido: 100 })), /no alcanza/);
  assert.throws(() => calcularVenta(catalogo(), venta([{ variante: "otra", cantidad: 1 }])), /ya no existe/);
});
test("compra, merma y conteo", () => {
  const a = (tipo, cantidad, articulo = "carne", clase = "insumo") => calcularAjuste(catalogo(), { tipo, clase, articulo, cantidad, motivo: "" }).cantidad;
  assert.deepEqual([a("compra", 2.5), a("merma", 0.2), a("conteo", 0.4)], [2500, -200, -600]);
  assert.throws(() => a("compra", 1, "taco-u", "variante"), /insumos/);
});
test("sugerencias: usa el ritmo con una semana de registro y el mínimo antes de eso", () => {
  const consumo = [{ clase: "variante", articulo: "g-negra", cantidad: 14000 }];
  const s = sugerirCompras(catalogo(), consumo, 14);
  assert.equal(s[0].id, "g-negra");
  assert.equal(s[0].alcanza, 3);
  assert.equal(s[0].comprar, 11000); // 14 días a 1 por día, menos 3 que hay
  assert.deepEqual(sugerirCompras(catalogo(), consumo, 3).map((x) => x.id), []);
});
test("el cajero no recibe costos y el dinero no arrastra errores de redondeo", () => {
  assert.doesNotMatch(JSON.stringify(sinCostos(catalogo())), /costo/);
  assert.equal(aCentavos(1.005), 101);
  assert.equal(ProductoSchema.safeParse({ nombre: "A", tipo: "receta", variantes: [{ precio: 1 }] }).success, false);
});
