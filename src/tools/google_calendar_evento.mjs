import { z } from "zod";

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, "Formato AAAA-MM-DDTHH:MM");
// "2026-12-15T09:00" → "20261215T090000" (hora local; la zona va en ctz).
export const gcalDate = (s) => s.replace(/[-:]/g, "").padEnd(15, "0");

export default {
  name: "google_calendar_evento",
  agentes: ["planificador_operaciones", "planificador_campanas", "prediccion_demanda"],
  descripcion:
    "Prepara UN evento de Google Calendar (tarea, entrega, publicación, pedido) para que el dueño lo agregue con un clic. " +
    "Para varios eventos, llama la herramienta una vez por evento.",
  input: z.object({
    titulo: z.string().min(1).max(200).describe("Título corto del evento"),
    inicio: fecha.describe("Inicio en hora local de México, AAAA-MM-DDTHH:MM"),
    fin: fecha.describe("Fin en hora local de México, AAAA-MM-DDTHH:MM"),
    detalles: z.string().max(2000).default("").describe("Qué hacer y por qué"),
    semanal: z.boolean().default(false).describe("true si se repite cada semana"),
  }),
  disponible: () => true,
  async run({ titulo, inicio, fin, detalles = "", semanal = false }) {
    const q = { action: "TEMPLATE", text: titulo, dates: `${gcalDate(inicio)}/${gcalDate(fin)}`, details: detalles, ctz: "America/Mexico_City" };
    if (semanal) q.recur = "RRULE:FREQ=WEEKLY";
    const url = "https://calendar.google.com/calendar/render?" + Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
    const cuando = `${inicio.replace("T", " ")} a ${fin.slice(11, 16)}${semanal ? ", cada semana" : ""}`;
    return {
      resumen: `Evento listo para agregar a Google Calendar: "${titulo}" (${cuando}).`.slice(0, 300),
      accion: { servicio: "Google Calendar", titulo, detalle: `${cuando}\n\n${detalles}`.trim(), url, estado: "pendiente" },
    };
  },
};
