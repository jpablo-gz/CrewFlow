import { z } from "zod";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { normalizedIdentity as norm } from "../business.mjs";
import { slug, perfil } from "./hoja_calculo.mjs";

const moneda = (n) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

// Helpers PDF compartidos con checklist_pdf.mjs.
export const AZUL = rgb(0x2f / 255, 0x5b / 255, 0xe3 / 255);
export const GRIS = rgb(0.4, 0.4, 0.4);
export const BLANCO = rgb(1, 1, 1);
export const CARTA = [612, 792];
// Las fuentes estándar usan WinAnsi: quita lo que no cabe (emojis, flechas) para que pdf-lib no truene.
export const limpio = (s = "") => String(s).replace(/[‐-–]/g, "-").replace(/[^\x20-\x7e\xa0-\xff€‘’“”•…—]/g, "").trim();
export const envolver = (texto, font, size, ancho) => {
  const lineas = [];
  let linea = "";
  for (const palabra of limpio(texto).split(/\s+/)) {
    const prueba = linea ? `${linea} ${palabra}` : palabra;
    if (linea && font.widthOfTextAtSize(prueba, size) > ancho) { lineas.push(linea); linea = palabra; } else linea = prueba;
  }
  return linea ? [...lineas, linea] : lineas;
};
export const fechaLarga = (iso) =>
  (iso ? new Date(`${iso}T12:00:00Z`) : new Date()).toLocaleDateString("es-MX", { timeZone: iso ? "UTC" : "America/Mexico_City", day: "numeric", month: "long", year: "numeric" });
export const pdf = async (doc, nombre, vista) => ({ nombre, tipo: "application/pdf", base64: Buffer.from(await doc.save()).toString("base64"), vista });

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Usa AAAA-MM-DD");
const input = z.object({
  proveedor: z.string().min(1).max(80).describe("Nombre del proveedor tal como está en el perfil"),
  items: z
    .array(
      z.object({
        insumo: z.string().min(1).max(100).describe("Qué se pide, p. ej. 'Café tostado para olla'"),
        cantidad: z.number().positive(),
        unidad: z.string().max(20).optional().describe("kg, pza, caja… Si falta, se toma del perfil"),
        precio_unitario: z.number().nonnegative().optional().describe("Solo si no está en el perfil o cambió"),
      }),
    )
    .min(1)
    .max(30),
  fecha_entrega: fecha.optional().describe("Fecha de entrega requerida (AAAA-MM-DD)"),
  iva_pct: z.number().min(0).max(30).default(0).describe("IVA a desglosar en %; 0 para alimentos básicos"),
  notas: z.string().max(600).optional().describe("Condiciones, forma de pago, horario de recepción…"),
});

const parecido = (a, b) => { const x = norm(a), y = norm(b); return Boolean(x && y) && (x.includes(y) || y.includes(x) || x.split(" ")[0] === y.split(" ")[0]); };

export default {
  name: "orden_compra",
  agentes: ["proveedores_compras"],
  descripcion:
    "Genera una orden de compra en PDF lista para enviar al proveedor: datos del negocio y del proveedor (del perfil), insumos, cantidades, precio unitario (del perfil si no se da), totales, fecha de entrega y notas. Avisa si una cantidad queda bajo el mínimo del proveedor.",
  input,
  disponible: () => true,
  async run(raw, ctx = {}) {
    const inp = input.parse(raw ?? {});
    const p = perfil(ctx.profile);
    const filas = p.proveedores.filter((x) => x.proveedor && parecido(x.proveedor, inp.proveedor));
    const proveedor = filas[0]?.proveedor || inp.proveedor;
    const avisos = filas.length ? [] : [`${inp.proveedor} no está en el perfil`];
    const items = inp.items.map((it) => {
      const ref = filas.find((x) => parecido(x.insumo, it.insumo));
      const precio = it.precio_unitario ?? ref?.precio ?? 0;
      if (!precio) avisos.push(`sin precio para ${it.insumo}`);
      if (ref?.minimo && it.cantidad < ref.minimo) avisos.push(`${it.insumo}: mínimo ${ref.minimo}`);
      const unidad = it.unidad || ref?.insumo.match(/\(([^)]+)\)\s*$/)?.[1] || "pza";
      return { ...it, unidad, precio, importe: it.cantidad * precio };
    });
    const subtotal = items.reduce((a, x) => a + x.importe, 0);
    const iva = subtotal * (inp.iva_pct / 100);
    const folio = `OC-${new Date().toLocaleDateString("sv-SE", { timeZone: "America/Mexico_City" }).replace(/-/g, "")}-${slug(proveedor).slice(0, 6).toUpperCase()}`;

    const doc = await PDFDocument.create();
    doc.setTitle(`Orden de compra ${folio}`);
    doc.setCreator("CrewFlow");
    const f = await doc.embedFont(StandardFonts.Helvetica);
    const fb = await doc.embedFont(StandardFonts.HelveticaBold);
    const [W, H] = CARTA, M = 48;
    let page = doc.addPage(CARTA);
    const txt = (s, x, y, { size = 10, font = f, color = rgb(0.1, 0.1, 0.1), derecha = false } = {}) => {
      const t = limpio(s);
      page.drawText(t, { x: derecha ? x - font.widthOfTextAtSize(t, size) : x, y, size, font, color });
    };

    page.drawRectangle({ x: 0, y: H - 90, width: W, height: 90, color: AZUL });
    txt(p.nombre || "Mi negocio", M, H - 45, { size: 18, font: fb, color: BLANCO });
    txt(p.ubicacion, M, H - 65, { size: 9, color: BLANCO });
    txt("ORDEN DE COMPRA", W - M, H - 45, { size: 14, font: fb, color: BLANCO, derecha: true });
    txt(`Folio ${folio}`, W - M, H - 65, { size: 9, color: BLANCO, derecha: true });

    let y = H - 125;
    txt("PROVEEDOR", M, y, { size: 8, font: fb, color: AZUL });
    txt("DATOS DE LA ORDEN", W / 2 + 10, y, { size: 8, font: fb, color: AZUL });
    y -= 16;
    txt(proveedor, M, y, { size: 12, font: fb });
    txt(`Fecha: ${fechaLarga()}`, W / 2 + 10, y);
    y -= 15;
    if (filas[0]?.entrega) txt(`Días de entrega: ${filas[0].entrega}`, M, y, { size: 9, color: GRIS });
    txt(`Entrega requerida: ${inp.fecha_entrega ? fechaLarga(inp.fecha_entrega) : "a convenir"}`, W / 2 + 10, y);

    // Tabla
    const cols = [[M, "#"], [M + 22, "Descripción"], [W - M - 230, "Cantidad", true], [W - M - 170, "Unidad"], [W - M - 80, "Precio unit.", true], [W - M, "Importe", true]];
    const cabecera = () => {
      page.drawRectangle({ x: M - 6, y: y - 6, width: W - 2 * M + 12, height: 20, color: AZUL });
      cols.forEach(([x, t, d]) => txt(t, d ? x - 4 : x, y, { size: 9, font: fb, color: BLANCO, derecha: d }));
      y -= 22;
    };
    y -= 40;
    cabecera();
    items.forEach((it, i) => {
      const desc = envolver(it.insumo, f, 9, W - M - 230 - (M + 22) - 50);
      const alto = 14 * desc.length + 6;
      if (y - alto < 170) { page = doc.addPage(CARTA); y = H - M; cabecera(); }
      if (i % 2) page.drawRectangle({ x: M - 6, y: y - alto + 12, width: W - 2 * M + 12, height: alto, color: rgb(0.95, 0.96, 0.99) });
      txt(String(i + 1), M, y, { size: 9 });
      desc.forEach((l, j) => txt(l, M + 22, y - 14 * j, { size: 9 }));
      txt(it.cantidad.toLocaleString("es-MX"), W - M - 234, y, { size: 9, derecha: true });
      txt(it.unidad, W - M - 170, y, { size: 9 });
      txt(it.precio ? moneda(it.precio) : "Por confirmar", W - M - 84, y, { size: 9, derecha: true });
      txt(it.precio ? moneda(it.importe) : "-", W - M - 4, y, { size: 9, derecha: true });
      y -= alto;
    });

    // Totales
    if (y < 120 + (inp.notas ? 120 : 60)) { page = doc.addPage(CARTA); y = H - M; }
    y -= 10;
    page.drawLine({ start: { x: W - M - 200, y: y + 14 }, end: { x: W - M, y: y + 14 }, thickness: 0.5, color: GRIS });
    const linea = (t, v, bold) => { txt(t, W - M - 200, y, { size: bold ? 12 : 10, font: bold ? fb : f }); txt(moneda(v), W - M - 4, y, { size: bold ? 12 : 10, font: bold ? fb : f, derecha: true }); y -= 18; };
    linea("Subtotal", subtotal);
    if (inp.iva_pct) linea(`IVA ${inp.iva_pct}%`, iva);
    linea("Total", subtotal + iva, true);

    if (inp.notas) {
      y -= 10;
      txt("NOTAS", M, y, { size: 8, font: fb, color: AZUL });
      for (const l of envolver(inp.notas, f, 9, W - 2 * M)) { y -= 13; txt(l, M, y, { size: 9 }); }
    }
    page.drawLine({ start: { x: M, y: 90 }, end: { x: M + 200, y: 90 }, thickness: 0.5, color: GRIS });
    txt("Autoriza", M, 76, { size: 9, color: GRIS });
    page.drawLine({ start: { x: W - M - 200, y: 90 }, end: { x: W - M, y: 90 }, thickness: 0.5, color: GRIS });
    txt("Recibe (proveedor)", W - M - 200, 76, { size: 9, color: GRIS });
    txt("Generado con CrewFlow", W - M, 40, { size: 7, color: GRIS, derecha: true });

    const resumen = `Orden de compra ${folio} a ${proveedor}: ${items.length} insumos, total ${moneda(subtotal + iva)}${inp.fecha_entrega ? `, entrega ${inp.fecha_entrega}` : ""}.${avisos.length ? ` Avisos: ${avisos.join("; ")}.` : ""}`;
    return {
      resumen: resumen.slice(0, 300),
      archivo: await pdf(doc, `orden-compra-${slug(proveedor)}.pdf`, {
        tipo: "tabla",
        columnas: ["Insumo", "Cantidad", "Precio unit.", "Importe"],
        filas: items.slice(0, 12).map((x) => [x.insumo, `${x.cantidad} ${x.unidad}`, x.precio, Math.round(x.importe * 100) / 100]),
      }),
    };
  },
};
