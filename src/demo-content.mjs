// Contenido de muestra: propuestas breves, sin describir el funcionamiento del demo.
// La condición de simulación se conserva en los metadatos y en la navegación.
import { productEconomics } from "./finance.mjs";

const normalized = (value = "") => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function simulationResult({ need = "", profile = {} }) {
  const text = normalized(need);
  let titulo = "Plan de trabajo";
  let content = [
    "- **Prioriza:** reúne las tareas pendientes y elige las tres que más afectan al negocio.",
    "- **Asigna:** define una persona responsable y una fecha para cada tarea.",
    "- **Da seguimiento:** revisa lo terminado y resuelve los bloqueos antes de sumar trabajo.",
  ].join("\n");

  if (/precio|costo|margen|rentab|ganancia|gasolina|gasto/.test(text)) {
    titulo = "Cálculo de rentabilidad";
    const rows = profile.productos?.length && profile.finanzas
      ? productEconomics(profile).filter((p) => p.contribucion_unitaria != null).slice(0, 5) : [];
    const money = (n) => `${new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 }).format(n)}${profile.moneda ? ` ${profile.moneda}` : ""}`;
    content = rows.length
      ? rows.map((p) => `- **${p.producto}:** ${money(p.contribucion_unitaria)} de contribución por unidad, antes de gastos fijos.`).join("\n")
      : "**Ganancia neta = ingresos − costos de venta − gastos de operación.**\n\nFaltan cantidades, precios, costos completos y gastos para obtener un importe con los datos del negocio.";
    if (/gasolina|envio/.test(text)) content += "\n\nEl envío y el combustible necesitan un costo por entrega; no se consultaron precios actuales.";
  } else if (/public|post|contenido|instagram|redes|anuncio|guion/.test(text)) {
    titulo = "Texto para publicar";
    content = `**${profile.nombre || "Tu negocio"}**\n\n${profile.oferta || "Conoce nuestra propuesta y encuentra una opción para ti."}\n\nEscríbenos para conocer disponibilidad y resolver tus dudas.`;
  } else if (/venta|campana|promo|cliente|conversion|oferta/.test(text)) {
    titulo = "Plan para conseguir clientes";
    content = [
      profile.clientes?.perfil ? `- **Público:** enfoca el mensaje en ${profile.clientes.perfil}.` : "- **Público:** elige un tipo de cliente y el problema concreto que puedes resolverle.",
      profile.oferta ? `- **Oferta:** presenta ${profile.oferta} con un beneficio claro y una forma de compra.` : "- **Oferta:** presenta un solo producto o servicio con un beneficio y una forma de compra clara.",
      `- **Seguimiento:** registra consultas y compras${profile.clientes?.canales_actuales?.[0] ? ` de ${profile.clientes.canales_actuales[0]}` : " del canal que uses"} para identificar dónde se pierden oportunidades.`,
    ].join("\n");
  } else if (/inventario|proveedor|comprar|insumo/.test(text)) {
    titulo = "Plan de abastecimiento";
    content = "- Revisa existencias y consumo antes de comprar.\n- Prioriza los insumos que pueden detener la operación.\n- Compara costo total, plazo de entrega y pedido mínimo entre proveedores.";
  } else if (/idea|validar|lanzar|producto nuevo|servicio nuevo/.test(text)) {
    titulo = "Plan de validación";
    content = "- Define a quién ayudas y qué problema resuelves.\n- Presenta una versión sencilla de la oferta a posibles clientes.\n- Registra objeciones e interés de compra antes de invertir en ampliar la propuesta.";
  } else if (/pronostic|predic|demanda|metrica|indicador/.test(text)) {
    titulo = "Seguimiento del negocio";
    content = "- Registra ventas, costos y unidades por semana.\n- Compara periodos equivalentes para detectar cambios.\n- Ajusta compras y capacidad con esa información; sin historial no se puede estimar una demanda fiable.";
  }
  return {
    titulo,
    resultado_principal: content,
    acciones: [],
    decisiones_para_aprobar: [],
    supuestos_y_faltantes: [],
    ajustes_de_coherencia: [],
  };
}

const contributions = {
  investigador_clientes: "Define un público concreto y el problema que necesita resolver.",
  disenador_oferta: "Presenta una oferta con un beneficio y una forma de compra claros.",
  planificador_operaciones: "Ordena tareas por prioridad, responsable y fecha.",
  analista_financiero: "Separa ingresos, costos de venta y gastos para revisar el margen.",
  planificador_presupuesto: "Prioriza gastos esenciales antes de comprometer recursos.",
  planificador_campanas: "Prueba una oferta en un canal y registra consultas y compras.",
  creador_contenido: "Prepara un mensaje breve con una llamada a la acción.",
  investigador_mercado: "Compara ofertas y precios de alternativas para el mismo público.",
  prediccion_demanda: "Usa el historial semanal para anticipar compras y capacidad.",
  ventas_conversion: "Registra el paso de consulta a compra para detectar oportunidades perdidas.",
  fidelizacion: "Da seguimiento a la experiencia de compra y facilita la recompra.",
  desarrollo_producto: "Valida una versión sencilla antes de ampliar la oferta.",
  proveedores_compras: "Compara costo total, entrega y pedido mínimo antes de comprar.",
  procesos_calidad: "Define los pasos del proceso y revisa dónde se repiten errores.",
  metricas_negocio: "Compara ventas y costos de periodos equivalentes.",
};

export function simulationDeliverable({ agentId, need, profile }) {
  const resumen = contributions[agentId] || "Prioriza el trabajo que resuelve la petición.";
  return {
    resumen,
    entregable: agentId === "creador_contenido" || agentId === "analista_financiero"
      ? simulationResult({ need, profile }).resultado_principal : resumen,
    datos_usados: [], supuestos: [], fuentes: [], preguntas_pendientes: [],
    decisiones_para_aprobar: [],
    solicitar_especialista: { agente_id: "ninguno", motivo: "", mision: "" },
  };
}

// Actualiza únicamente los placeholders del demo anterior, conservando el historial.
export function refreshSimulation(mission) {
  if (mission.modo !== "demo" || !mission.simulationVersion || mission.simulationVersion >= 2) return mission;
  const context = { need: mission.need, profile: mission.profile };
  const entregables = Object.fromEntries(Object.entries(mission.entregables || {}).map(([id, output]) => [id,
    output.error ? output : { ...output, ...simulationDeliverable({ ...context, agentId: id }) },
  ]));
  return { ...mission, simulationVersion: 2, entregables,
    final: mission.final ? simulationResult(context) : null,
    plan: mission.plan ? { ...mission.plan, interpretacion: "Organizando el trabajo de la petición." } : null,
  };
}
