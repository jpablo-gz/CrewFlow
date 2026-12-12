import { z } from "zod";
import { catalog } from "./catalog.mjs";

const ids = catalog.map((a) => a.id);
const AgentId = z.enum(ids);

export const PlanSchema = z.object({
  interpretacion: z.string().describe("Qué entendió el Contratista de la necesidad, en una frase de ≤ 20 palabras dirigida al usuario."),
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

const decisiones = (max) => z.array(z.string()).describe(`Máximo ${max}, de ≤ 12 palabras. SOLO lo que gasta dinero, cambia un precio, publica o envía algo fuera, o compromete al negocio con un tercero. Cada una es una recomendación concreta a la que se responde sí, p. ej. "Vender el combo a $175"; no empieza con "Aprobar", "Confirmar" ni "Decidir si". Los pasos operativos internos van en el plan, no aquí. Vacío si nada califica.`);

export const DeliverableSchema = z.object({
  resumen: z.string().describe("≤ 25 palabras. Empieza por el resultado: cifra, decisión o acción. Sin preámbulos ni disculpas."),
  entregable: z.string().describe("El trabajo utilizable en Markdown, resultado primero: ≤ 5 puntos de ≤ 12 palabras o una sola tabla, o la pieza completa si se pidió un texto. Incluye toda cifra que otro especialista o el Contratista vaya a necesitar; si son varias, usa la tabla. Sin narrar el método, sin repetir el resumen ni la petición, sin párrafos de limitaciones."),
  datos_usados: z.array(z.string()).describe("Máximo 5 puntos de ≤ 15 palabras."),
  supuestos: z.array(z.string()).describe("Límites y supuestos: máximo 5, una línea de ≤ 15 palabras cada uno."),
  fuentes: z.array(z.object({ titulo: z.string(), url: z.string(), fecha: z.string() })).describe("Solo fuentes externas consultadas. Vacío si no hubo."),
  preguntas_pendientes: z.array(z.string()).describe("Máximo 5 puntos de ≤ 15 palabras."),
  decisiones_para_aprobar: decisiones(2),
  solicitar_especialista: z.object({
    agente_id: z.enum(["ninguno", ...ids]),
    motivo: z.string().describe("≤ 15 palabras."),
    mision: z.string(),
  }).describe("Pide otro especialista SOLO si tu resultado no puede usarse sin él. Si no, agente_id = 'ninguno'."),
});

export const RevisionSchema = z.object({
  veredicto: z.enum(["aprueba", "pide_cambio"]),
  texto: z.string().describe("≤ 15 palabras. Concreto y dirigido al compañero: qué está bien o qué debe corregir y con qué cifra."),
});

export const IntegrationSchema = z.object({
  titulo: z.string().describe("≤ 10 palabras que dicen la conclusión, p. ej. \"Sube el café a $105 y ganas $1,200 más\". No un tema como \"Plan de precios\"."),
  cifras: z.array(z.object({
    valor: z.string().describe("Corto: \"$175\" o \"43 %\"."),
    etiqueta: z.string().describe("≤ 4 palabras, sin siglas: \"Caja en la semana 4\", no \"Caja S4\"."),
  })).describe("Máximo 3 cifras decisivas, las que el usuario verá en grande. Solo cifras que aparezcan en los resultados de los especialistas. Vacío si no hay."),
  resultado_principal: z.string().describe("≤ 50 palabras en Markdown (salvo una pieza solicitada, como un texto para publicar, que va completa). Empieza por el resultado: cifra, decisión o acción. Sin repetir el título, preámbulos, método ni párrafos de limitaciones."),
  es_pieza: z.boolean().describe("true solo si el usuario pidió un texto listo para usar (publicación, mensaje, guion) y resultado_principal es ese texto."),
  acciones: z.array(z.object({
    prioridad: z.number().int(),
    accion: z.string().describe("≤ 10 palabras, empieza con un verbo."),
    cuando: z.string().describe("≤ 3 palabras: \"Hoy\", \"Viernes 8:00\"."),
    responsable: z.string(),
  })).describe("Máximo 3 pasos concretos para el dueño, en orden."),
  decisiones_para_aprobar: decisiones(3),
  supuestos_y_faltantes: z.array(z.string()).describe("Máximo 5 puntos de ≤ 15 palabras."),
  ajustes_de_coherencia: z.array(z.string()).describe("Contradicciones encontradas entre especialistas y cómo se resolvieron."),
});
