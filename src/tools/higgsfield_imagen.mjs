import { z } from "zod";
import { setTimeout as sleep } from "node:timers/promises";

// Docs: https://docs.higgsfield.ai (Authorization: Key id:secret, cola de requests con /requests/{id}/status).
const BASE = "https://api.higgsfield.ai";
// shortcut: modelo y campos (aspect_ratio, resolution) tomados del README de higgsfield-client; si cambian, ajustar aquí.
const MODELO = "bytedance/seedream/v4/text-to-image";
const MAX_BYTES = 400 * 1024;
const FINALES = ["completed", "failed", "nsfw", "canceled"];

export default {
  name: "higgsfield_imagen",
  agentes: ["creador_contenido", "planificador_campanas", "disenador_oferta"],
  descripcion:
    "Genera una imagen con IA (Higgsfield) a partir de una descripción: foto de producto, post o historia. " +
    "Describe escena, producto, estilo y luz; sin texto dentro de la imagen. Tarda hasta 1 minuto.",
  input: z.object({
    prompt: z.string().min(5).max(2000).describe("Descripción detallada de la imagen (español o inglés)"),
    formato: z.enum(["1:1", "9:16"]).default("1:1").describe("1:1 para feed, 9:16 para historias o reels"),
  }),
  disponible: () => !!(process.env.HIGGSFIELD_API_KEY && process.env.HIGGSFIELD_API_SECRET),
  async run({ prompt, formato = "1:1" }, ctx = {}) {
    const signal = AbortSignal.any([AbortSignal.timeout(60_000), ...(ctx.signal ? [ctx.signal] : [])]);
    const headers = {
      Authorization: `Key ${process.env.HIGGSFIELD_API_KEY}:${process.env.HIGGSFIELD_API_SECRET}`,
      "Content-Type": "application/json",
    };
    try {
      let res = await fetch(`${BASE}/${MODELO}`, {
        method: "POST", headers, signal,
        body: JSON.stringify({ prompt, aspect_ratio: formato, resolution: "2K" }),
      });
      if (!res.ok) return { resumen: `Higgsfield rechazó la solicitud (HTTP ${res.status}).` };
      let job = await res.json();
      const statusUrl = job.status_url || `${BASE}/requests/${job.request_id}/status`;
      while (!FINALES.includes(job.status)) {
        await sleep(2000, null, { signal });
        res = await fetch(statusUrl, { headers, signal });
        if (!res.ok) return { resumen: `Higgsfield no respondió el estado (HTTP ${res.status}).` };
        job = await res.json();
      }
      const url = job.images?.[0]?.url;
      if (job.status !== "completed" || !url) return { resumen: `Higgsfield no generó la imagen (estado: ${job.status}).` };
      const img = await fetch(url, { signal });
      const bytes = img.ok ? Buffer.from(await img.arrayBuffer()) : null;
      const tipo = /jpe?g/.test(img.headers.get("content-type") ?? "") ? "image/jpeg" : "image/png";
      const nombre = `imagen-${formato.replace(":", "x")}-${Date.now()}.${tipo === "image/jpeg" ? "jpg" : "png"}`;
      const cabe = bytes && bytes.length <= MAX_BYTES;
      return {
        resumen: cabe
          ? `Imagen ${formato} generada y guardada en Archivos (${nombre}).`
          : `Imagen ${formato} generada; es pesada y solo queda el enlace de Higgsfield, que puede caducar: descárgala pronto.`,
        archivo: { nombre, tipo, ...(cabe && { base64: bytes.toString("base64") }), vista: { tipo: "imagen", url } },
      };
    } catch (e) {
      if (ctx.signal?.aborted) throw e;
      if (signal.aborted) return { resumen: "Higgsfield tardó más de 60 s; intenta de nuevo con una descripción más simple." };
      return { resumen: "No se pudo conectar con Higgsfield." };
    }
  },
};
