// Capa mínima sobre la API de Claude: una llamada con salida estructurada (Zod).
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { runTool, toolSchema } from "./tools/index.mjs";
import { medidor } from "./uso.mjs";

try { process.loadEnvFile(); } catch(error) {if(error.code !== 'ENOENT') throw error;}

export const MODEL = process.env.CREWFLOW_MODEL || "claude-sonnet-5-5";
// Para tareas cortas, como revisar a un compañero. Debe admitir effort y salida estructurada.
export const FAST_MODEL = process.env.CREWFLOW_FAST_MODEL || "claude-haiku-5-5";
// Especialistas y lienzos. El Contratista (plan e integración) usa MODEL.
export const AGENT_MODEL = process.env.CREWFLOW_AGENT_MODEL || "claude-sonnet-5-5";

let client;
const getClient = () => (client ??= new Anthropic({apiKey:process.env.ANTHROPIC_API_KEY}));

export class RefusalError extends Error {}

// 2 rondas: cada una es otra llamada al modelo y la misión tiene 300 s en Vercel.
const MAX_TOOL_ROUNDS = 2;

/**
 * Llama a Claude y devuelve el objeto validado contra `schema`.
 * - Clave del proveedor configurada exclusivamente en el servidor.
 * - `webSearch`: añade la herramienta de búsqueda web del servidor.
 * - `tools`: herramientas propias (src/tools); se ejecutan aquí, hasta MAX_TOOL_ROUNDS rondas,
 *   y después se pide la respuesta final sin herramientas. `onTool` informa cada uso.
 */
export async function structuredCall({ system, user, schema, effort = "medium", webSearch = false, model = MODEL, signal, tools = [], onTool, context, maxTokens = 16000, client = getClient() }) {
  const defs = [...(webSearch ? [{ type: "web_search_20260318", name: "web_search", max_uses: 2 }] : []), ...tools.map(toolSchema)];
  const format = zodOutputFormat(schema);
  const ctx = { profile: context?.profile, agentId: context?.agentId };
  const messages = [{ role: "user", content: user }];
  let rounds = 0;
  const uso = medidor();

  for (let turn = 0; turn < 4 + MAX_TOOL_ROUNDS; turn++) {
    // create (no parse): un texto previo a una herramienta no es la respuesta final.
    await uso?.revisar();
    const response = await client.messages.create({
      model,
      max_tokens: maxTokens,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages,
      ...(defs.length ? { tools: defs } : {}),
      ...(rounds >= MAX_TOOL_ROUNDS ? { tool_choice: { type: "none" } } : {}),
      output_config: { effort, format },
    }, { signal }).catch(async (err) => {
      // Cancelar no evita el cobro del proveedor: se anota un estimado para que el tope siga valiendo.
      if (signal?.aborted) await uso?.registrar(model, { entrada: Math.ceil(JSON.stringify([system, messages, defs]).length / 3), salida: 1000 });
      throw err;
    });
    // Solo conteos, para conocer el costo real por misión.
    const u = response.usage;
    if (u) await uso?.registrar(model, { entrada: u.input_tokens, cache_w: u.cache_creation_input_tokens ?? 0, cache_r: u.cache_read_input_tokens ?? 0, salida: u.output_tokens, web: u.server_tool_use?.web_search_requests ?? 0 });
    if (u) console.log(`[uso] ${model} ${context?.agentId ?? "contratista"} entrada=${u.input_tokens} cache_w=${u.cache_creation_input_tokens ?? 0} cache_r=${u.cache_read_input_tokens ?? 0} salida=${u.output_tokens} web=${u.server_tool_use?.web_search_requests ?? 0}`);

    if (response.stop_reason === "refusal") {
      throw new RefusalError(response.stop_details?.explanation || "El modelo declinó esta tarea.");
    }
    // Las herramientas del servidor (búsqueda web) pueden pausar el turno: se reanuda.
    if (response.stop_reason === "pause_turn" || response.stop_reason === "tool_use") {
      messages.push({ role: "assistant", content: response.content });
      if (response.stop_reason === "tool_use") {
        rounds++;
        const calls = response.content.filter((b) => b.type === "tool_use");
        messages.push({ role: "user", content: await Promise.all(calls.map((b) => runTool(b, tools, ctx, onTool, signal))) });
      }
      continue;
    }
    if (response.stop_reason === "max_tokens") {
      throw new Error("La respuesta excedió el límite de tokens.");
    }
    const texts = response.content.filter((b) => b.type === "text").map((b) => b.text);
    for (const text of new Set([texts.join(""), texts.at(-1)])) {
      try { return format.parse(text ?? ""); } catch {}
    }
    throw new Error("La respuesta no cumplió el formato esperado.");
  }
  throw new Error("La respuesta no terminó a tiempo.");
}

export { Anthropic };
