import { z } from "zod";
import { randomUUID } from "node:crypto";
import { slug } from "./hoja_calculo.mjs";

const local = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/, "Usa AAAA-MM-DD o AAAA-MM-DDTHH:MM en hora de la Ciudad de México, sin zona");
const input = z.object({
  nombre: z.string().min(1).max(60).describe("Nombre del calendario, p. ej. 'Campaña de diciembre'"),
  eventos: z
    .array(
      z.object({
        titulo: z.string().min(1).max(120),
        inicio: local.describe("AAAA-MM-DDTHH:MM (hora de CDMX) o AAAA-MM-DD para todo el día"),
        fin: local.optional().describe("Si falta: 1 hora después, o el mismo día si es de día completo"),
        descripcion: z.string().max(1000).optional(),
        lugar: z.string().max(120).optional(),
        repetir_semanas: z.number().int().min(2).max(52).optional().describe("Repetir cada semana N veces en total"),
      }),
    )
    .min(1)
    .max(60),
});

const TZ = "America/Mexico_City";
// shortcut: CDMX sin horario de verano desde 2022; si se usa otra zona, cambia el VTIMEZONE.
const VTIMEZONE = ["BEGIN:VTIMEZONE", `TZID:${TZ}`, "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:-0600", "TZOFFSETTO:-0600", "TZNAME:CST", "END:STANDARD", "END:VTIMEZONE"];
export const escapar = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
// RFC 5545 §3.1: líneas de máximo 75 octetos, la continuación empieza con espacio.
export const plegar = (linea) => {
  let out = "", bytes = 0;
  for (const ch of linea) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > 75) { out += "\r\n "; bytes = 1; }
    out += ch;
    bytes += b;
  }
  return out;
};
const partes = (s) => s.split(/[-T:]/).map(Number);
const ical = (d) => d.toISOString().replace(/[-:]/g, "").slice(0, 15); // fecha "naive" guardada en UTC
const naive = (s) => { const [y, m, d, h = 0, mi = 0, se = 0] = partes(s); return new Date(Date.UTC(y, m - 1, d, h, mi, se)); };

export default {
  name: "calendario_ics",
  agentes: ["planificador_operaciones", "planificador_campanas", "prediccion_demanda", "creador_contenido"],
  descripcion:
    "Genera un archivo de calendario (.ics) con eventos (título, inicio/fin en hora de CDMX, descripción, lugar y repetición semanal opcional) que el dueño importa en Google Calendar, Outlook o iPhone. Úsala para calendarios de publicaciones, campañas, turnos o pedidos.",
  input,
  disponible: () => true,
  async run(raw) {
    const inp = input.parse(raw ?? {});
    const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
    const lineas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CrewFlow//Herramientas//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${escapar(inp.nombre)}`, `X-WR-TIMEZONE:${TZ}`, ...VTIMEZONE];
    const items = [];
    for (const e of inp.eventos) {
      const diaCompleto = !e.inicio.includes("T");
      const ini = naive(e.inicio);
      let fin = e.fin ? naive(e.fin) : new Date(ini.getTime() + (diaCompleto ? 864e5 : 36e5));
      if (fin <= ini) fin = new Date(ini.getTime() + (diaCompleto ? 864e5 : 36e5));
      const fmt = (d) => (diaCompleto ? `;VALUE=DATE:${ical(d).slice(0, 8)}` : `;TZID=${TZ}:${ical(d)}`);
      lineas.push("BEGIN:VEVENT", `UID:${randomUUID()}@crewflow`, `DTSTAMP:${stamp}`, `DTSTART${fmt(ini)}`, `DTEND${fmt(fin)}`, `SUMMARY:${escapar(e.titulo)}`);
      if (e.descripcion) lineas.push(`DESCRIPTION:${escapar(e.descripcion)}`);
      if (e.lugar) lineas.push(`LOCATION:${escapar(e.lugar)}`);
      if (e.repetir_semanas) lineas.push(`RRULE:FREQ=WEEKLY;COUNT=${e.repetir_semanas}`);
      lineas.push("END:VEVENT");
      const cuando = ini.toLocaleString("es-MX", { timeZone: "UTC", day: "numeric", month: "short", ...(diaCompleto ? {} : { hour: "2-digit", minute: "2-digit", hour12: false }) });
      items.push(`${cuando} · ${e.titulo}${e.repetir_semanas ? ` (semanal ×${e.repetir_semanas})` : ""}`);
    }
    lineas.push("END:VCALENDAR");
    const ics = lineas.map(plegar).join("\r\n") + "\r\n";
    return {
      resumen: `Calendario "${inp.nombre}" (.ics) con ${inp.eventos.length} eventos, del ${items[0].split(" · ")[0]}. Se importa en Google Calendar, Outlook o iPhone.`.slice(0, 300),
      archivo: { nombre: `${slug(inp.nombre)}.ics`, tipo: "text/calendar", base64: Buffer.from(ics, "utf8").toString("base64"), vista: { tipo: "lista", items: items.slice(0, 12) } },
    };
  },
};
