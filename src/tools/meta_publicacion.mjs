import { z } from "zod";

export default {
  name: "meta_publicacion",
  agentes: ["planificador_campanas", "creador_contenido", "disenador_oferta"],
  descripcion:
    "Prepara una publicación para Facebook o Instagram lista para programar en Meta Business Suite. " +
    "No publica nada: el dueño copia el texto, revisa y publica.",
  input: z.object({
    red: z.enum(["facebook", "instagram"]).describe("Red social"),
    texto: z.string().min(1).max(2200).describe("Copy de la publicación, en español"),
    hashtags: z.string().max(500).default("").describe("Hashtags separados por espacio, p. ej. #granel #zerowaste"),
    fecha_sugerida: z.string().max(60).default("").describe("Día y hora sugeridos, p. ej. 2026-12-18 19:00"),
    imagen_url: z.string().url().optional().describe("URL de una imagen ya generada (opcional)"),
  }),
  disponible: () => true,
  async run({ red, texto, hashtags = "", fecha_sugerida = "", imagen_url }) {
    const nombre = red === "instagram" ? "Instagram" : "Facebook";
    const copy = hashtags ? `${texto}\n\n${hashtags}` : texto;
    const extra = [fecha_sugerida && `Publicar: ${fecha_sugerida}`, imagen_url && `Imagen: ${imagen_url}`].filter(Boolean).join("\n");
    return {
      resumen: `Publicación para ${nombre} lista para programar en Meta Business Suite${fecha_sugerida ? ` (${fecha_sugerida})` : ""}.`,
      accion: {
        servicio: "Meta Business Suite",
        titulo: `Publicar en ${nombre}`,
        detalle: extra ? `${copy}\n\n${extra}` : copy,
        url: "https://business.facebook.com/latest/composer",
        estado: "pendiente",
      },
    };
  },
};
