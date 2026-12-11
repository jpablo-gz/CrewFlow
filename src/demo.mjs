// Modo demo sin conexión: respuestas de ejemplo con la misma forma que las del
// modelo, para ensayar la interfaz sin credenciales. Las cifras financieras sí
// salen de los cálculos deterministas.
import { catalog, byId } from "./catalog.mjs";
import { PlanSchema, DeliverableSchema, IntegrationSchema } from "./schemas.mjs";
import { breakEven, productEconomics, paybackUnits, cashFlowProjection } from "./finance.mjs";

const has = (txt, re) => re.test(txt.toLowerCase());

function showProgress(signal) {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, 220);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

function demoPlan({ need }) {
  const amount = need.match(/(?:\$\s*|MXN\s+)(\d+(?:,\d{3})*(?:\.\d{1,2})?)|\b(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:pesos|MXN)\b/i);
  const cents = amount ? Math.round(Number((amount[1] ?? amount[2]).replaceAll(",", "")) * 100) : null;
  const presupuesto = Number.isSafeInteger(cents) ? cents / 100 : null;
  const equipo = [];
  const add = (agente_id, mision, depende_de = []) => equipo.push({ agente_id, mision, entregable_esperado: byId[agente_id].formato_resultado, depende_de });

  const quiereContenido = has(need, /public|post|contenido|instagram|redes|anuncio|guion|whatsapp/);
  const precios = has(need, /precio|costo|margen|cubre/);
  const ventas = has(need, /venta|vender|campa|promo|clientes/);
  const investigar = has(need, /competen|mercado|tendencia|oportunidad/);
  const caja = has(need, /caja|flujo de efectivo|liquidez|presupuesto/);

  if (precios || ventas) add("analista_financiero", "Calcular la contribución por producto y el límite para cualquier oferta sin bajar el precio.");
  if (ventas) {
    add("planificador_operaciones", "Verificar cuántos brownies se pueden producir esta semana y qué insumos faltan.");
    add("disenador_oferta", "Diseñar una oferta atractiva que no reduzca el precio del brownie.", ["analista_financiero"]);
    add("planificador_campanas", "Planear una campaña de una semana dentro del presupuesto.", ["disenador_oferta", "planificador_operaciones"]);
  }
  if (quiereContenido) add("creador_contenido", "Redactar las piezas de la campaña listas para revisar.", ventas ? ["planificador_campanas"] : []);
  if (investigar) add("investigador_mercado", "Revisar competidores cercanos y tendencias relevantes.");
  if (caja && !ventas) add("planificador_presupuesto", "Proyectar caja a cuatro semanas y revisar el impacto del presupuesto.");
  if (!equipo.length) add("investigador_clientes", "Identificar qué necesitan los clientes en relación con esta petición.");

  const ids = new Set(equipo.map((m) => m.agente_id));
  return {
    interpretacion: ventas
      ? "Quieres impulsar ventas. Primero validaremos números y capacidad, luego diseñaremos la oferta y la campaña."
      : `Voy a revisar tu solicitud con ${equipo.map(({ agente_id }) => byId[agente_id].nombre).join(", ")}.`,
    resultado_esperado: ventas
      ? "Campaña de una semana con oferta, calendario, presupuesto y próximos pasos."
      : equipo.map(({ entregable_esperado }) => entregable_esperado).join(" "),
    presupuesto,
    equipo,
    no_contratados: catalog.filter((a) => !ids.has(a.id)).map((a) => ({ agente_id: a.id, motivo: a.id === "creador_contenido" ? "No pediste piezas listas; queda disponible si la campaña las requiere." : "Su especialidad no es necesaria para esta misión." })),
    supuestos: ["Se usan los datos del perfil de prueba de Café Brújula.", ...(ventas ? ["La campaña de ejemplo usa el brownie como producto de prueba."] : [])],
  };
}

function demoDeliverable({ agentId, need, profile: p, plan }) {
  const campaign = plan.equipo.some((m) => m.agente_id === "planificador_campanas");
  const presupuesto = plan.presupuesto ?? (campaign ? 500 : 0);
  const campaignAssumptions = plan.presupuesto == null ? ["Se usa un presupuesto de ejemplo de $500 MXN."] : [];
  const base = { datos_usados: ["Perfil de prueba de Café Brújula"], supuestos: [], fuentes: [], preguntas_pendientes: [], decisiones_para_aprobar: [], solicitar_especialista: { agente_id: "ninguno", motivo: "", mision: "" } };
  switch (agentId) {
    case "analista_financiero": {
      const economics = productEconomics(p);
      const equilibrium = breakEven(p);
      const covered = economics.every((product) => product.contribucion_unitaria > 0);
      const summary = `${covered ? "Todos los productos cubren su costo variable." : "Algunos productos no cubren su costo variable."} El punto de equilibrio estimado es $${equilibrium.ventas_equilibrio_mes} MXN en ventas al mes.`;
      const pb = campaign && presupuesto > 0 ? paybackUnits(p, "brownie", presupuesto) : null;
      return { ...base, resumen: summary,
        entregable: `| Producto | Precio | Costo variable | Contribución | Margen |\n|---|---|---|---|---|\n${economics.map((e) => `| ${e.producto} | $${e.precio} | $${e.costo_variable} | $${e.contribucion_unitaria} | ${e.margen_contribucion_pct}% |`).join("\n")}\n\n**Gastos fijos mensuales:** $${equilibrium.gastos_fijos_mes} MXN. **Ventas mensuales promedio:** $${equilibrium.ventas_mes_promedio} MXN. **Resultado operativo estimado:** $${equilibrium.utilidad_operativa_estimada_mes} MXN.${pb ? `\n\nAntes de incentivos, se requieren ${pb.unidades_para_recuperar} brownies adicionales para recuperar $${presupuesto} MXN.` : ""}`,
        supuestos: campaign ? campaignAssumptions : [],
        datos_usados: ["Calculadora financiera determinista de CrewFlow", "Precios y costos del perfil"] };
    }
    case "planificador_operaciones":
      return { ...base, resumen: "La capacidad semanal es de 144 brownies. El chocolate disponible alcanza para 120, por encima de la meta de 110.",
        entregable: "**Capacidad vs. demanda**\n- Producción posible: 24/día × 6 días = **144 brownies**.\n- Ventas actuales: 70/semana.\n- Chocolate: 3 kg × 40 brownies/kg = **120 brownies**. Revisa el inventario antes de ampliar la meta.\n\n**Operación:** el horneado termina a las 11:00. Reserva 10 brownies al día para la tarde." };
    case "disenador_oferta":
      return { ...base, resumen: "Combo de la tarde: latte o americano + brownie, sin rebajar el brownie.",
        entregable: "### Pausa de la tarde\n- **Incluye:** americano o latte + brownie.\n- **Para:** freelancers y estudiantes de 15:00 a 19:00.\n- **Precio:** $100 con americano o $120 con latte, según precios regulares del perfil.\n- **Cómo destacarlo:** exhibe el combo en el mostrador y reserva brownies para el turno de la tarde." };
    case "planificador_campanas": {
      // Pide refuerzo solo si el usuario quiere materiales listos y nadie los tiene asignados.
      const needsContent = /materiales|piezas|list[oa]s? para usar/i.test(need) && !plan.equipo.some((m) => m.agente_id === "creador_contenido");
      const cents = Math.round(presupuesto * 100);
      const anuncio = Math.floor(cents * 0.6);
      const mostrador = Math.floor(cents * 0.3);
      const total = presupuesto.toFixed(2);
      const budget = presupuesto > 0
        ? `| Partida | Monto (MXN) |\n|---|---:|\n| Anuncio local | $${(anuncio / 100).toFixed(2)} |\n| Material de mostrador | $${(mostrador / 100).toFixed(2)} |\n| Degustación | $${((cents - anuncio - mostrador) / 100).toFixed(2)} |\n| **Total** | **$${total}** |`
        : "Usa solo canales orgánicos y el material de mostrador disponible.";
      return { ...base, resumen: `Campaña "Pausa de la tarde" de 6 días, con presupuesto promocional de $${total} MXN.`,
        entregable: `**Objetivo:** +40 brownies vendidos en la semana (de 70 a 110).\n**Audiencia:** oficinistas y freelancers, 15:00–19:00.\n**Oferta:** combo café + brownie a precio regular.\n\n${budget}\n\n**Calendario**\n- Lun: mostrador y estado de WhatsApp.\n- Mié: ${anuncio > 0 ? "anuncio local en Instagram" : "publicación orgánica en Instagram"}.\n- Vie: recordatorio por WhatsApp.\n\n**Métrica diaria:** combos vendidos y brownies agotados.`,
        solicitar_especialista: needsContent ? { agente_id: "creador_contenido", motivo: "La campaña necesita textos listos para el anuncio y WhatsApp.", mision: "Redactar el anuncio de Instagram, el mensaje de WhatsApp y el cartel del mostrador." } : base.solicitar_especialista,
        supuestos: campaignAssumptions,
        decisiones_para_aprobar: presupuesto > 0 ? [`Aprobar gasto promocional de $${total} MXN`] : [] };
    }
    case "creador_contenido":
      return { ...base, resumen: "Tres piezas listas para revisar: anuncio, WhatsApp y cartel.",
        entregable: "**1 · Instagram (miércoles)**\n> ¿Bajón de las 4? ☕🍫 Haz una pausa con tu café de siempre y un brownie recién horneado en Café Brújula.\n\n**2 · WhatsApp (viernes)**\n> ¡Hola! Esta semana te esperamos para la *Pausa de la tarde*: café y brownie, de 3 a 7 pm. ¿Te apartamos uno? 🧭\n\n**3 · Cartel de mostrador**\n> PAUSA DE LA TARDE · Café + brownie · 15:00–19:00",
        decisiones_para_aprobar: ["Aprobar textos antes de publicar"] };
    case "planificador_presupuesto": {
      const cf = cashFlowProjection(p, { 1: presupuesto });
      const saldo = cf[0].caja_final;
      return { ...base, resumen: `Con un gasto adicional de $${presupuesto} MXN, la caja proyectada al cierre de la primera semana es de $${saldo} MXN.`, entregable: `| Semana | Flujo neto | Caja final |\n|---|---|---|\n${cf.map((c) => `| ${c.semana} | $${c.flujo_neto} | $${c.caja_final} |`).join("\n")}`, supuestos: ["Proyección con las ventas y los costos promedio del perfil."] };
    }
    case "investigador_mercado":
      return { ...base, resumen: "En modo demo no se consulta la web; se listan hipótesis a verificar.", entregable: "- La cafetería de cadena compite en precio, no en producto artesanal.\n- Tendencia: combos de media tarde para trabajo remoto.", supuestos: ["Sin búsqueda web en modo demo."] };
    default:
      return { ...base, resumen: "Los clientes piden disponibilidad de brownie y opciones para llevar en la tarde.", entregable: "- **Freelancers (tarde):** buscan quedarse a trabajar; valoran recargas y snack.\n- **Oficinistas (para llevar):** compran rápido; valoran cajas para compartir.\n- Problema recurrente: *\"no siempre hay brownie\"*." };
  }
}

function demoIntegration({ plan, resultados }) {
  const campaign = resultados.planificador_campanas;
  const decisions = Object.values(resultados).flatMap((result) => result.decisiones_para_aprobar);
  const assumptions = [...new Set([...plan.supuestos, ...Object.values(resultados).flatMap((result) => result.supuestos)])];
  if (!campaign) {
    const titles = {
      analista_financiero: "Revisión de precios y costos",
      investigador_mercado: "Hipótesis sobre la competencia local",
      investigador_clientes: "Hallazgos sobre los clientes",
      planificador_presupuesto: "Proyección de caja",
      creador_contenido: "Piezas para revisar",
    };
    const nextSteps = {
      analista_financiero: "Actualiza los costos unitarios y compara las ventas del mes con el punto de equilibrio.",
      investigador_mercado: "Compara precios, horarios y ofertas de dos cafeterías cercanas antes de probar una oferta.",
      investigador_clientes: "Registra durante una semana cuántas personas preguntan por productos agotados.",
      planificador_presupuesto: "Compara cada viernes la caja real con la proyección.",
      creador_contenido: "Revisa los textos y confirma horarios y disponibilidad antes de publicarlos.",
    };
    const ids = Object.keys(resultados);
    return {
      titulo: ids.map((id) => titles[id]).join(" · "),
      resultado_principal: ids.map((id) => `### ${titles[id]}\n\n${resultados[id].resumen}\n\n${resultados[id].entregable}`).join("\n\n"),
      acciones: ids.map((id, index) => ({ prioridad: index + 1, accion: nextSteps[id], cuando: "Esta semana", responsable: "Dueña" })),
      decisiones_para_aprobar: [...new Set(decisions)],
      supuestos_y_faltantes: assumptions,
      ajustes_de_coherencia: [],
    };
  }
  return {
    titulo: "Campaña «Pausa de la tarde» — semana del brownie",
    resultado_principal: `${campaign.entregable}\n\n${resultados.planificador_operaciones.resumen}${resultados.creador_contenido ? "\n\nLas piezas para Instagram, WhatsApp y mostrador están listas para tu revisión." : ""}`,
    acciones: [
      { prioridad: 1, accion: "Confirmar existencias y reservar brownies para la tarde", cuando: "Lunes", responsable: "Dueña" },
      { prioridad: 2, accion: "Activar el combo en mostrador", cuando: "Lunes", responsable: "Barista" },
      { prioridad: 3, accion: "Revisar la publicación de Instagram y aprobar el gasto si corresponde", cuando: "Miércoles", responsable: "Dueña" },
      { prioridad: 4, accion: "Registrar combos vendidos y comparar con la meta", cuando: "Diario", responsable: "Barista" },
    ],
    decisiones_para_aprobar: [...new Set([...decisions, ...(resultados.creador_contenido ? [] : ["Revisar publicaciones antes de difundirlas"])])],
    supuestos_y_faltantes: assumptions,
    ajustes_de_coherencia: ["La meta de 110 brownies cabe en la capacidad semanal y en las existencias de chocolate. Se mantiene el precio regular."],
  };
}

export async function demoCall({ context, schema, signal }) {
  signal?.throwIfAborted();
  await showProgress(signal);
  if (schema === PlanSchema) return demoPlan(context);
  if (schema === IntegrationSchema) return demoIntegration(context);
  if (schema === DeliverableSchema) return demoDeliverable(context);
  throw new Error("Esquema desconocido en modo demo");
}
