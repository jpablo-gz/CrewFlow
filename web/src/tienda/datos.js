// Descargas en CSV. Un texto que empieza como fórmula se neutraliza para que Excel no lo ejecute.
const celda = (x) => (typeof x === "number" ? String(x) : `"${String(x ?? "").replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`);
export const aCsv = (filas) => `\ufeff${filas.map((f) => f.map(celda).join(",")).join("\r\n")}`;
export function descargar(nombre, filas) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([aCsv(filas)], { type: "text/csv;charset=utf-8" })), download: nombre });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
export const filasProductos = ({ productos, insumos }) => [
  ["Producto", "Categoría", "Talla", "Color", "Código", "Precio", "Costo", "Existencias", "Mínimo"],
  ...productos.flatMap((p) => p.variantes.map((v) => [p.nombre, p.categoria, v.talla, v.color, v.codigo, v.precio / 100, v.costo / 100, v.receta ? "" : v.existencia / 1000, v.minimo / 1000])),
  ...insumos.map((i) => [i.nombre, "Insumo", "", "", "", "", i.costo / 100, i.existencia / 1000, i.minimo / 1000]),
];
export const filasVentas = (ventas, metodos) => [
  ["Fecha", "Folio", "Producto", "Cantidad", "Precio", "Total", "Forma de pago", "Estado", "Cobró"],
  ...ventas.flatMap((v) => v.lineas.map((l) => [new Date(v.fecha).toLocaleString("sv-SE"), v.id.slice(0, 8), l.nombre, l.cantidad / 1000, l.precio / 100, l.importe / 100, metodos[v.metodo], v.devuelta ? "Devuelta" : "Pagada", v.cajero ?? ""])),
];
/** Foto a JPEG de 1600 px: se lee igual y pesa y cuesta mucho menos. */
export async function reducirFoto(archivo) {
  const foto = await createImageBitmap(archivo).catch(() => { throw new Error("No pudimos abrir esa foto. Usa JPG o PNG."); });
  const k = Math.min(1, 1600 / Math.max(foto.width, foto.height));
  const lienzo = Object.assign(document.createElement("canvas"), { width: Math.round(foto.width * k), height: Math.round(foto.height * k) });
  lienzo.getContext("2d").drawImage(foto, 0, 0, lienzo.width, lienzo.height);
  return lienzo.toDataURL("image/jpeg", 0.82).split(",")[1];
}
