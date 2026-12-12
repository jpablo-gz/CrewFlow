// Registro de herramientas de los especialistas (contrato en cada módulo: name, agentes,
// descripcion, input zod, disponible(), run(input, ctx) → { resumen, archivo?, accion? }).
import { z } from "zod";

// ── Herramientas registradas: imports estáticos para que Vercel las empaquete. Añade aquí cada módulo nuevo.
import consultar_ventas from "./consultar_ventas.mjs";
import calendario_ics from "./calendario_ics.mjs";
import checklist_pdf from "./checklist_pdf.mjs";
import flujo_caja from "./flujo_caja.mjs";
import gmail_borrador from "./gmail_borrador.mjs";
import google_calendar_evento from "./google_calendar_evento.mjs";
import google_places from "./google_places.mjs";
import higgsfield_imagen from "./higgsfield_imagen.mjs";
import hoja_calculo from "./hoja_calculo.mjs";
import meta_publicacion from "./meta_publicacion.mjs";
import orden_compra from "./orden_compra.mjs";
import tabla_csv from "./tabla_csv.mjs";
import whatsapp_mensaje from "./whatsapp_mensaje.mjs";

export const TOOLS = [consultar_ventas, calendario_ics, checklist_pdf, flujo_caja, gmail_borrador, google_calendar_evento, google_places, higgsfield_imagen, hoja_calculo, meta_publicacion, orden_compra, tabla_csv, whatsapp_mensaje];
// ── Fin del registro.

const TOOL_MS = 20000;
export const MAX_B64 = 400 * 1024;

/** Herramientas que un especialista puede usar ahora (las no disponibles no se ofrecen). */
export const toolsFor = (agentId) => TOOLS.filter((t) => t.agentes.includes(agentId) && t.disponible());

/** Definición para la API de Claude. */
export function toolSchema(t) {
  const { $schema, ...input_schema } = z.toJSONSchema(t.input, { io: "input" });
  return { name: t.name, description: t.descripcion, input_schema };
}

/**
 * Ejecuta un bloque tool_use y devuelve su tool_result. Un fallo se devuelve como is_error
 * (la misión sigue); solo la cancelación de la misión se propaga.
 * onTool recibe { nombre, estado: "usando"|"lista"|"error", resumen, archivo?, accion? }.
 */
export async function runTool(block, tools, ctx, onTool, signal) {
  const nombre = block.name;
  onTool?.({ nombre, estado: "usando" });
  try {
    const tool = tools.find((t) => t.name === nombre);
    if (!tool) throw new Error(`No existe la herramienta ${nombre}.`);
    const input = tool.input.safeParse(block.input);
    if (!input.success) throw new Error(`Entrada inválida: ${input.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
    const tope = AbortSignal.any([AbortSignal.timeout(TOOL_MS), ...(signal ? [signal] : [])]);
    const out = await Promise.race([
      tool.run(input.data, { ...ctx, signal: tope }),
      new Promise((_, reject) => tope.addEventListener("abort", () => reject(new Error("La herramienta tardó demasiado.")), { once: true })),
    ]);
    if (out?.archivo && !(out.archivo.base64?.length <= MAX_B64)) throw new Error("El archivo generado pesa más de 400 KB.");
    const resumen = String(out?.resumen || "Listo.").slice(0, 300);
    onTool?.({ nombre, estado: "lista", resumen, archivo: out?.archivo, accion: out?.accion });
    // Al modelo solo vuelve el resumen (y el nombre del archivo), nunca su contenido.
    return { type: "tool_result", tool_use_id: block.id, content: out?.archivo ? `${resumen}\nArchivo: ${out.archivo.nombre}` : resumen };
  } catch (err) {
    signal?.throwIfAborted();
    const resumen = String(err?.message || err).slice(0, 300);
    onTool?.({ nombre, estado: "error", resumen });
    return { type: "tool_result", tool_use_id: block.id, content: resumen, is_error: true };
  }
}
