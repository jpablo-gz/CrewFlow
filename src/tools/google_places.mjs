import { z } from "zod";

const CAMPOS = ["displayName", "rating", "userRatingCount", "formattedAddress", "priceLevel", "googleMapsUri", "location"];
const PRECIO = { PRICE_LEVEL_FREE: "Gratis", PRICE_LEVEL_INEXPENSIVE: "$", PRICE_LEVEL_MODERATE: "$$", PRICE_LEVEL_EXPENSIVE: "$$$", PRICE_LEVEL_VERY_EXPENSIVE: "$$$$" };
const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

export default {
  name: "google_places",
  agentes: ["investigador_mercado", "investigador_clientes"],
  descripcion:
    "Busca negocios reales en Google Maps (competidores o referentes) cerca de la zona del negocio: nombre, calificación, " +
    "número de reseñas, nivel de precio y dirección. Úsala para mapear la competencia con datos reales.",
  input: z.object({
    consulta: z.string().min(2).max(200).describe('Qué buscar, p. ej. "tienda a granel" o "cafetería de especialidad"'),
    zona: z.string().max(200).optional().describe("Ciudad o colonia; si se omite se usa la ubicación del perfil"),
  }),
  disponible: () => !!process.env.GOOGLE_MAPS_API_KEY,
  async run({ consulta, zona }, ctx = {}) {
    const donde = zona || ctx.profile?.ubicacion || "";
    const textQuery = donde ? `${consulta} en ${donde}` : consulta;
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      signal: AbortSignal.any([AbortSignal.timeout(20_000), ...(ctx.signal ? [ctx.signal] : [])]),
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API_KEY,
        "X-Goog-FieldMask": CAMPOS.map((c) => `places.${c}`).join(","),
      },
      body: JSON.stringify({ textQuery, languageCode: "es", regionCode: "MX" }),
    });
    if (!res.ok) return { resumen: `Google Places respondió con error (HTTP ${res.status}).` };
    const places = (await res.json()).places ?? [];
    if (!places.length) return { resumen: `Sin resultados en Google Maps para "${textQuery}".`.slice(0, 300) };
    const columnas = ["Nombre", "Calificación", "Reseñas", "Precio", "Dirección", "Mapa"];
    const filas = places.map((p) => [
      p.displayName?.text ?? "", p.rating ?? "", p.userRatingCount ?? 0, PRECIO[p.priceLevel] ?? "", p.formattedAddress ?? "", p.googleMapsUri ?? "",
    ]);
    const csv = [columnas, ...filas].map((f) => f.map(csvCell).join(",")).join("\n");
    const top = filas.slice(0, 3).map((f) => `${f[0]} (${f[1] || "s/c"}★, ${f[2]} reseñas)`).join("; ");
    return {
      resumen: `${places.length} lugares para "${textQuery}". Destacan: ${top}.`.slice(0, 300),
      archivo: {
        nombre: `competidores-${consulta.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.csv`,
        tipo: "text/csv",
        base64: Buffer.from("\ufeff" + csv).toString("base64"),
        vista: { tipo: "tabla", columnas, filas },
      },
    };
  },
};
