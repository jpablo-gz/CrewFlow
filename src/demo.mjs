// Modo demo sin conexión: respuestas de ejemplo con la misma forma que las del
// modelo, para ensayar la interfaz sin credenciales. Las cifras financieras sí
// salen de los cálculos deterministas.
import { catalog, byId } from "./catalog.mjs";
import { PlanSchema, DeliverableSchema, IntegrationSchema } from "./schemas.mjs";
import { breakEven, productEconomics, paybackUnits, cashFlowProjection } from "./finance.mjs";
import { demandForecast, metricsSnapshot } from "./analytics.mjs";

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

  const quiereContenido = has(need, /public|post|contenido|instagram|redes|anuncio|guion/);
  const precios = has(need, /precio|costo|margen|cubre/);
  const investigar = has(need, /competen|mercado|tendencia|oportunidad/);
  const caja = has(need, /caja|flujo de efectivo|liquidez|presupuesto/);
  const pronostico = has(need, /pron[oó]stic|predic|demanda|cu[aá]nto (voy a |vamos a )?vender|pr[oó]xim[oa]s? (semanas?|mes|meses)|temporada/);
  const conversion = has(need, /convers|embudo|recorrido|primer contacto|consultas?|mensajes? sin respuesta|cerrar (m[aá]s )?ventas/);
  const fidelizar = has(need, /fideli|lealtad|recompra|vuelvan|regresen|repet|recuperar clientes|clientes frecuentes/);
  const producto = has(need, /nuevo producto|producto nuevo|lanzar|men[uú]|receta|servicio nuevo|probar (un|una) /);
  const compras = has(need, /proveedor|insumo|abastec|surtir|qu[eé] comprar|cu[aá]nto comprar/);
  const procesos = has(need, /proceso|cuello de botella|calidad|esperan|fila|consisten|cierre de caja|desorden/);
  const metricas = has(need, /m[eé]trica|indicador|kpi|qu[eé] cambi[oó]|bajaron|cayeron|n[uú]meros de la semana/);
  const especifico = pronostico || conversion || fidelizar || producto || compras || procesos || metricas;
  // Una petición de campaña dispara el equipo de ventas completo; las peticiones específicas usan su especialista.
  const ventas = has(need, /vender m[aá]s|aumentar (las )?ventas|subir (las )?ventas|campa|promo/) || (!especifico && has(need, /venta|vender|clientes/));

  if (precios || ventas) add("analista_financiero", "Calcular la contribución por producto y el límite para cualquier oferta sin bajar el precio.");
  if (ventas) {
    add("planificador_operaciones", "Verificar cuántos brownies se pueden producir esta semana y qué insumos faltan.");
    add("disenador_oferta", "Diseñar una oferta atractiva que no reduzca el precio del brownie.", ["analista_financiero"]);
    add("planificador_campanas", "Planear una campaña de una semana dentro del presupuesto.", ["disenador_oferta", "planificador_operaciones"]);
  }
  if (pronostico) add("prediccion_demanda", "Pronosticar ventas y demanda de brownie para las próximas 4 semanas, con supuestos y confianza.");
  if (metricas) add("metricas_negocio", "Comparar los indicadores de la última semana con su promedio y señalar qué investigar.");
  if (conversion) add("ventas_conversion", "Revisar el recorrido desde la primera consulta hasta la compra y proponer mejoras.");
  if (fidelizar) add("fidelizacion", "Proponer acciones para que los clientes vuelvan y recuperar a los que dejaron de venir.", precios || ventas ? ["analista_financiero"] : []);
  if (producto) add("desarrollo_producto", "Diseñar una prueba pequeña de producto basada en los comentarios de los clientes.");
  if (compras) add("proveedores_compras", "Comparar proveedores y recomendar qué, cuándo y cuánto comprar.", pronostico ? ["prediccion_demanda"] : []);
  if (procesos) add("procesos_calidad", "Encontrar el cuello de botella principal y proponer un procedimiento más claro.");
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
    case "prediccion_demanda": {
      const f = demandForecast(p);
      const rows = f.semanas.map((w) => `| ${w.semana} | $${w.ventas_esperadas.toLocaleString("es-MX")} | $${w.ventas_rango[0].toLocaleString("es-MX")}–$${w.ventas_rango[1].toLocaleString("es-MX")} | ${w.demanda_brownies} (${w.demanda_brownies_rango[0]}–${w.demanda_brownies_rango[1]}) | ${w.chocolate_necesario_kg} kg |`).join("\n");
      const last = f.semanas.at(-1);
      return { ...base, resumen: `En ${f.horizonte_semanas} semanas las ventas llegarían a unos $${last.ventas_esperadas.toLocaleString("es-MX")} por semana y la demanda de brownie a ${last.demanda_brownies}, dentro de la capacidad de ${f.capacidad_brownies_semana}. Confianza ${f.confianza}.`,
        entregable: `**Horizonte:** ${f.horizonte_semanas} semanas · **Confianza:** ${f.confianza} (${f.semanas_historial} semanas de historial)\n\n| Semana | Ventas esperadas | Rango | Demanda de brownie | Chocolate |\n|---|---:|---|---|---:|\n${rows}\n\n**Lectura:** las ventas crecen unos $${f.tendencia_ventas_semana} por semana. La demanda real de brownie es mayor que lo vendido: se agotó ${f.dias_agotado_promedio} días por semana en promedio. Hornear al menos ${f.semanas[0].demanda_brownies} brownies la próxima semana evita perder esas ventas.\n\n**Temporada:** ${p.temporada} El pronóstico no la incluye; si baja la afluencia, usa el extremo bajo del rango.`,
        supuestos: f.supuestos, datos_usados: ["Pronóstico determinista de CrewFlow", "Historial semanal del perfil"] };
    }
    case "metricas_negocio": {
      const m = metricsSnapshot(p);
      const rows = m.indicadores.map((i) => `| ${i.nombre} | ${i.actual.toLocaleString("es-MX")} | ${i.promedio_4_semanas.toLocaleString("es-MX")} | ${i.cambio_pct > 0 ? "+" : ""}${i.cambio_pct}% | ${i.direccion} |`).join("\n");
      const relevantes = m.indicadores.filter((i) => i.relevante);
      return { ...base, resumen: relevantes.length ? `Cambio a investigar: ${relevantes.map((i) => i.nombre.toLowerCase()).join(", ")}. Las ventas siguen ${m.margen_sobre_equilibrio_pct}% arriba del punto de equilibrio semanal.` : "Sin cambios relevantes esta semana.",
        entregable: `**Semana ${m.semana} contra el promedio de las 4 anteriores** (umbral: ±${m.umbral_pct}%)\n\n| Indicador | Semana | Promedio | Cambio | Lectura |\n|---|---:|---:|---:|---|\n${rows}\n\n**Qué investigar**\n- Los días con brownie agotado suben mientras las ventas de brownie también suben: ¿la producción ya va detrás de la demanda?\n- Ventas estables (+${m.indicadores[0].cambio_pct}%): ¿qué parte viene de la tarde? Hoy no se registra por horario.\n\n**Punto de equilibrio semanal:** $${m.ventas_equilibrio_semana.toLocaleString("es-MX")} MXN.`,
        supuestos: ["La relación entre agotados y ventas de brownie es una hipótesis, no una causa probada."], datos_usados: ["Indicadores deterministas de CrewFlow", "Historial semanal del perfil"] };
    }
    case "ventas_conversion":
      return { ...base, resumen: "El mayor punto de fuga es la respuesta lenta: unas 35 consultas por semana esperan ~3 horas y solo 15 terminan en pedido.",
        entregable: "**Recorrido actual**\n1. Descubre (Instagram / calle) → 2. Pregunta (DM o WhatsApp, ~35/semana) → 3. Pide (≈15 por WhatsApp) → 4. Paga en mostrador.\n\n**Mejoras**\n1. **Respuestas rápidas en WhatsApp Business** con menú, precios y horario. Texto: *\"¡Hola! Hoy tenemos brownie recién horneado. ¿Te lo apartamos para recoger?\"*\n2. **Apartado con hora de recogida** para que la consulta termine en pedido.\n3. **Enlace al menú en la biografía de Instagram.**\n\n**Métrica:** pedidos ÷ consultas por semana (hoy ≈ 43%). Meta: 55%.",
        supuestos: ["Tasa de conversión estimada con los datos aproximados del perfil."],
        decisiones_para_aprobar: ["Aprobar los textos de respuesta rápida"] };
    case "fidelizacion": {
      const brownie = productEconomics(p).find((e) => e.producto.toLowerCase().includes("brownie"));
      return { ...base, resumen: "Tarjeta de sellos: al sexto café, brownie de regalo. Cuesta menos que la contribución de las 5 visitas previas.",
        entregable: `### 1 · Tarjeta de sellos\n- **Mecánica:** 5 cafés sellados → el 6.º viene con brownie gratis.\n- **Costo por canje:** $${brownie.costo_variable} (costo variable del brownie), frente a $${brownie.contribucion_unitaria} que deja venderlo.\n- **Métrica:** tarjetas canjeadas y visitas por semana de clientes con tarjeta.\n\n### 2 · Recuperar clientes por WhatsApp\n- Mensaje a la lista de 410 contactos solo para quienes no han venido en 30 días (hoy no se registra: empezar a anotarlo).\n> *Te extrañamos en Café Brújula ☕ Esta semana tu americano viene con galleta de avena.*\n\n**Primero:** pedir nombre o teléfono en caja para medir recompra.`,
        supuestos: ["El 45 % de ventas de clientes frecuentes es una estimación del personal."],
        decisiones_para_aprobar: ["Aprobar el beneficio de la tarjeta de sellos", "Aprobar el mensaje a la lista de WhatsApp"] };
    }
    case "desarrollo_producto":
      return { ...base, resumen: "Prueba de una semana: caja para llevar de 2 brownies + 2 galletas, respondiendo a \"faltan opciones para llevar\".",
        entregable: "**Hipótesis:** los clientes de la tarde comprarían un snack para llevar y compartir.\n\n**Prueba (1 semana)**\n- **Producto:** caja con 2 brownies y 2 galletas de avena a $170 (precio regular sumado: $180).\n- **Cantidad:** 6 cajas al día, de 15:00 a 19:00.\n- **Costo variable:** ≈ $52 por caja más $8 de caja de cartón.\n- **Capacidad:** usa 12 de los 24 brownies diarios; reduce la vitrina de la tarde.\n\n**Criterio:** si se venden 4+ cajas al día, se queda en el menú; si no, se descarta.",
        supuestos: ["Costo de la caja de cartón estimado en $8."],
        decisiones_para_aprobar: ["Aprobar la prueba de una semana"] };
    case "proveedores_compras":
      return { ...base, resumen: "Pedir 5 kg de chocolate a Mayorista Repostería Roma ($1,075) y vasos esta semana; fijar puntos de reorden.",
        entregable: "| Insumo | Proveedor | Cantidad | Cuándo | Costo |\n|---|---|---:|---|---:|\n| Chocolate | Mayorista Repostería Roma ($215/kg) | 5 kg | Lunes (llega jueves) | $1,075 |\n| Vasos para llevar | Empaques MX | 1,000 pzas | Lunes | $1,100 |\n| Café en grano | Tostador local | 6 kg | Martes | $2,520 |\n| **Total** | | | | **$4,695** |\n\n**Comparativa de chocolate:** el mayorista ahorra $25/kg pero tarda 4 días; usa Cacao Centro solo para emergencias.\n\n**Puntos de reorden:** chocolate 1.5 kg · vasos 300 pzas · café 8 kg.",
        supuestos: ["Consumo semanal del perfil sin cambios."],
        decisiones_para_aprobar: ["Aprobar compras por $4,695 MXN"] };
    case "procesos_calidad":
      return { ...base, resumen: "Cuello de botella: el brownie se hornea solo en la mañana y la vitrina se repone sin horario, por eso se agota después de las 16:00.",
        entregable: "**Causa:** todo el horneado ocurre de 7:00 a 11:00 y no hay reserva para la tarde.\n\n**Procedimiento de vitrina (lista de verificación)**\n- [ ] 11:00 · Separar 10 brownies en contenedor rotulado \"Tarde\".\n- [ ] 15:00 · Pasar la reserva a la vitrina.\n- [ ] 17:00 · Si quedan menos de 3, avisar en el grupo del equipo.\n- [ ] Cierre · Anotar la hora en que se agotó.\n\n**Indicador:** días con brownie agotado antes de las 18:00 (hoy ≈ 3 por semana; meta: 1).\n\n**Segundo cuello:** el cierre de caja manual toma 25 min; un formato fijo en hoja de cálculo lo bajaría a unos 10.",
        decisiones_para_aprobar: ["Aprobar el procedimiento de reserva para la tarde"] };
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
      prediccion_demanda: "Pronóstico de demanda",
      metricas_negocio: "Indicadores de la semana",
      ventas_conversion: "Recorrido de venta",
      fidelizacion: "Plan de fidelización",
      desarrollo_producto: "Prueba de producto",
      proveedores_compras: "Plan de compras",
      procesos_calidad: "Proceso de vitrina",
      planificador_operaciones: "Capacidad y operación",
      disenador_oferta: "Oferta",
    };
    const nextSteps = {
      analista_financiero: "Actualiza los costos unitarios y compara las ventas del mes con el punto de equilibrio.",
      investigador_mercado: "Compara precios, horarios y ofertas de dos cafeterías cercanas antes de probar una oferta.",
      investigador_clientes: "Registra durante una semana cuántas personas preguntan por productos agotados.",
      planificador_presupuesto: "Compara cada viernes la caja real con la proyección.",
      creador_contenido: "Revisa los textos y confirma horarios y disponibilidad antes de publicarlos.",
      prediccion_demanda: "Ajusta el horneado de la próxima semana al pronóstico y compáralo cada viernes con lo vendido.",
      metricas_negocio: "Empieza a registrar a qué hora se agota el brownie para confirmar la hipótesis.",
      ventas_conversion: "Configura las respuestas rápidas y cuenta consultas y pedidos durante una semana.",
      fidelizacion: "Imprime las tarjetas de sellos y empieza a pedir contacto en caja.",
      desarrollo_producto: "Prepara las cajas de prueba y registra ventas diarias durante una semana.",
      proveedores_compras: "Aprueba el pedido del lunes y anota los puntos de reorden junto al inventario.",
      procesos_calidad: "Pega la lista de verificación junto al horno y revísala al cierre.",
      planificador_operaciones: "Revisa el inventario antes de ampliar la producción.",
      disenador_oferta: "Prueba la oferta una semana y mide cuántas veces se pide.",
    };
    const ids = Object.keys(resultados);
    return {
      titulo: ids.map((id) => titles[id] || byId[id].nombre).join(" · "),
      resultado_principal: ids.map((id) => `### ${titles[id]}\n\n${resultados[id].resumen}\n\n${resultados[id].entregable}`).join("\n\n"),
      acciones: ids.map((id, index) => ({ prioridad: index + 1, accion: nextSteps[id] || resultados[id].resumen, cuando: "Esta semana", responsable: "Dueña" })),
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
