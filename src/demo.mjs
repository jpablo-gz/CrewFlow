// Modo demo (CREWFLOW_DEMO=1): respuestas de ejemplo con la misma forma que las
// del modelo, para probar CrewFlow sin clave de API. Funciona con el perfil que
// configure el usuario. La simulación se identifica en la navegación y metadatos.
import { catalog, byId } from "./catalog.mjs";
import { PlanSchema, DeliverableSchema, IntegrationSchema } from "./schemas.mjs";
import { simulationResult, simulationDeliverable, simulationTask, demoLienzos, demoAccion } from "./demo-content.mjs";
import { runTool } from "./tools/index.mjs";
import { LienzoSchema } from "./lienzo.mjs";

const lower = (s) => (s || "").toLowerCase();

function pause(signal, ms = 450) {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(signal.reason || new DOMException("Cancelado", "AbortError")); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", abort); resolve(); }, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

// Palabras clave → especialistas (y de quién dependen).
const RULES = [
  [/pron[oó]stic|predic|demanda|cu[aá]nto (voy a |vamos a )?vender|pr[oó]xim[oa]s? (semanas?|mes|meses)|temporada/, "prediccion_demanda"],
  [/m[eé]trica|indicador|kpi|qu[eé] cambi[oó]|bajaron|cayeron/, "metricas_negocio"],
  [/precio|costo|margen|cubre|rentab|gana[nr]|ganancia|gasto|gasolina/, "analista_financiero"],
  [/caja|flujo de efectivo|liquidez|presupuesto/, "planificador_presupuesto"],
  [/competen|mercado|tendencia|oportunidad/, "investigador_mercado"],
  [/convers|embudo|recorrido|primer contacto|consultas?|cerrar (m[aá]s )?ventas/, "ventas_conversion"],
  [/fideli|lealtad|recompra|vuelvan|regresen|repet|recuperar clientes/, "fidelizacion"],
  [/nuevo producto|producto nuevo|lanzar|men[uú]|servicio nuevo|probar (un|una) /, "desarrollo_producto"],
  [/proveedor|insumo|abastec|surtir|qu[eé] comprar|cu[aá]nto comprar/, "proveedores_compras", ["prediccion_demanda"]],
  [/proceso|cuello de botella|calidad|esperan|fila|consisten|desorden/, "procesos_calidad"],
  [/public|post|contenido|instagram|redes|anuncio|guion|materiales/, "creador_contenido", ["planificador_campanas"]],
];
const SALES = /vender m[aá]s|aumentar (las )?ventas|subir (las )?ventas|campa|promo/;

function demoPlan({ need }) {
  const text = lower(need);
  const equipo = [];
  const add = (id, deps = []) => {
    if (equipo.length >= 5 || equipo.some((m) => m.agente_id === id)) return;
    equipo.push({ agente_id: id, mision: simulationTask(id, need), entregable_esperado: byId[id].formato_resultado, depende_de: deps });
  };
  if (SALES.test(text)) {
    add("analista_financiero");
    add("planificador_operaciones");
    add("disenador_oferta", ["analista_financiero"]);
    add("planificador_campanas", ["disenador_oferta", "planificador_operaciones"]);
  }
  for (const [re, id, deps = []] of RULES) if (re.test(text)) add(id, deps);
  if (!equipo.length) {
    add("investigador_clientes");
    add("disenador_oferta", ["investigador_clientes"]);
    add("planificador_operaciones", ["disenador_oferta"]);
  } else if (equipo.length === 1) {
    add("planificador_operaciones", [equipo[0].agente_id]);
  }
  const ids = new Set(equipo.map((m) => m.agente_id));
  for (const m of equipo) m.depende_de = m.depende_de.filter((d) => ids.has(d));
  return {
    interpretacion: "Organizando el trabajo de la petición.",
    resultado_esperado: "Una respuesta breve y utilizable.",
    presupuesto: null,
    equipo,
    no_contratados: catalog.filter((a) => !ids.has(a.id)).map((a) => ({ agente_id: a.id, motivo: "Su especialidad no es necesaria para esta misión." })),
    supuestos: [],
  };
}

const DEMO_CONSULTA = { analista_financiero: "por_producto", planificador_operaciones: "por_semana", prediccion_demanda: "por_semana", ventas_conversion: "por_canal", proveedores_compras: "por_producto" };

export function createDemoCall({ delay = 900 } = {}) {
  return async ({ schema, context, signal, tools = [], onTool }) => {
    await pause(signal, schema === DeliverableSchema ? delay * 1.8 : delay);
    if (schema === PlanSchema) return schema.parse(demoPlan(context));
    if (schema === DeliverableSchema) {
      // Herramientas de muestra: la consulta de ventas es real; la acción externa es un borrador.
      if (tools.some((t) => t.name === "consultar_ventas"))
        await runTool({ id: "demo", name: "consultar_ventas", input: { consulta: DEMO_CONSULTA[context.agentId] || "resumen", exportar: true } }, tools, { profile: context.profile, agentId: context.agentId }, onTool, signal);
      const accion = demoAccion(context);
      if (accion) {
        onTool?.({ nombre: "whatsapp_mensaje", estado: "usando" });
        await pause(signal, delay / 2);
        onTool?.({ nombre: "whatsapp_mensaje", estado: "lista", resumen: "Mensaje listo para enviar cuando lo apruebes.", accion });
      }
      return schema.parse(simulationDeliverable(context));
    }
    // Solo algunos agentes tienen vista de muestra; html vacío = sin vista.
    if (schema === LienzoSchema) return demoLienzos[context.agentId] ?? { titulo: "", html: "" };
    if (schema === IntegrationSchema) return schema.parse(simulationResult(context));
    throw new Error("Esquema desconocido en modo demo");
  };
}

export const demoCall = createDemoCall();
