import { z } from "zod";
import { catalog } from "./catalog.mjs";
import { LienzoSchema } from "./lienzo.mjs";

const ids = catalog.map((a) => a.id);
const AgentId = z.enum(ids);

export const PlanSchema = z.object({
  interpretacion: z.string().describe("Qué entendió el Contratista de la necesidad, en 1–2 frases dirigidas al usuario."),
  resultado_esperado: z.string().describe("El entregable final que recibirá el usuario."),
  presupuesto: z.number().nullable().describe("Presupuesto de la misión en la moneda del negocio, o null si no se indicó."),
  equipo: z.array(
    z.object({
      agente_id: AgentId,
      mision: z.string().describe("Objetivo concreto para este especialista."),
      entregable_esperado: z.string(),
      depende_de: z.array(AgentId).describe("Especialistas cuyo resultado necesita antes de empezar. Vacío si puede trabajar en paralelo."),
    }),
  ),
  no_contratados: z.array(z.object({ agente_id: AgentId, motivo: z.string() })),
  supuestos: z.array(z.string()).describe("Supuestos que el Contratista toma para no detener la misión."),
});

export const DeliverableSchema = z.object({
  resumen: z.string().describe("Una o dos frases con la conclusión principal. Incluye los límites o datos faltantes que condicionen su uso."),
  entregable: z.string().describe("El trabajo utilizable en Markdown. Prioriza 3–5 puntos, cifras decisivas y textos solicitados. Evita repetir el resumen."),
  datos_usados: z.array(z.string()),
  supuestos: z.array(z.string()),
  fuentes: z.array(z.object({ titulo: z.string(), url: z.string(), fecha: z.string() })).describe("Solo fuentes externas consultadas. Vacío si no hubo."),
  preguntas_pendientes: z.array(z.string()),
  decisiones_para_aprobar: z.array(z.string()),
  solicitar_especialista: z.object({
    agente_id: z.enum(["ninguno", ...ids]),
    motivo: z.string(),
    mision: z.string(),
  }).describe("Pide otro especialista SOLO si tu resultado no puede usarse sin él. Si no, agente_id = 'ninguno'."),
  lienzo: LienzoSchema.optional().describe("Vista visual opcional de tu resultado; sigue las reglas del lienzo."),
});

export const RevisionSchema = z.object({
  veredicto: z.enum(["aprueba", "pide_cambio"]),
  texto: z.string().describe("Máximo 200 caracteres. Concreto y dirigido al compañero: qué está bien o qué debe corregir y con qué dato."),
});

export const IntegrationSchema = z.object({
  titulo: z.string(),
  resultado_principal: z.string().describe("Propuesta integrada breve en Markdown con conclusión, cifras decisivas y límites. Las acciones van en su campo para evitar repeticiones."),
  acciones: z.array(z.object({ prioridad: z.number().int(), accion: z.string(), cuando: z.string(), responsable: z.string() })),
  decisiones_para_aprobar: z.array(z.string()),
  supuestos_y_faltantes: z.array(z.string()),
  ajustes_de_coherencia: z.array(z.string()).describe("Contradicciones encontradas entre especialistas y cómo se resolvieron."),
});
