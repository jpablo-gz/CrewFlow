// Capa mínima sobre la API de Claude: una llamada con salida estructurada (Zod).
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";

export const MODEL = process.env.CREWFLOW_MODEL || "claude-opus-5-5";

let client;
const getClient = () => (client ??= new Anthropic());

export class RefusalError extends Error {}

/**
 * Llama a Claude y devuelve el objeto validado contra `schema`.
 * - Fallback de rechazo en el servidor activado (fallbacks: "default").
 * - `webSearch`: añade la herramienta de búsqueda web del servidor.
 */
export async function structuredCall({ system, user, schema, effort = "medium", webSearch = false, signal }) {
  const tools = webSearch ? [{ type: "web_search_20260318", name: "web_search", max_uses: 3 }] : undefined;
  const messages = [{ role: "user", content: user }];

  for (let turn = 0; turn < 4; turn++) {
    const response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages,
      ...(tools ? { tools } : {}),
      output_config: { effort, format: betaZodOutputFormat(schema) },
    }, { signal });

    if (response.stop_reason === "refusal") {
      throw new RefusalError(response.stop_details?.explanation || "El modelo declinó esta tarea.");
    }
    // Las herramientas del servidor (búsqueda web) pueden pausar el turno: se reanuda.
    if (response.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: response.content });
      continue;
    }
    if (response.stop_reason === "max_tokens") {
      throw new Error("La respuesta excedió el límite de tokens.");
    }
    if (!response.parsed_output) throw new Error("La respuesta no cumplió el formato esperado.");
    return response.parsed_output;
  }
  throw new Error("La búsqueda web no terminó a tiempo.");
}

export { Anthropic };
