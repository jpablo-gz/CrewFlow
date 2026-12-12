// Contenido de muestra: propuestas breves, sin describir el funcionamiento del demo.
// La condición de simulación se conserva en los metadatos y en la navegación.
import { productEconomics } from "./finance.mjs";

const normalized = (value = "") => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function simulationResult({ need = "", profile = {} }) {
  const text = normalized(need);
  // El producto que más deja por unidad sostiene el título, las cifras y la propuesta.
  const rows = profile.productos?.length && profile.finanzas
    ? productEconomics(profile).filter((p) => p.contribucion_unitaria != null).sort((a, b) => b.contribucion_unitaria - a.contribucion_unitaria).slice(0, 5) : [];
  const number = (n) => new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 }).format(n);
  const money = (n) => `${number(n)}${profile.moneda ? ` ${profile.moneda}` : ""}`;
  const top = rows[0];
  const nombre = top?.producto.split(" · ")[0];
  const delTop = top ? [
    { valor: `$${number(Math.round(top.contribucion_unitaria))}`, etiqueta: "Te deja cada unidad" },
    { valor: `${Math.round(top.margen_contribucion_pct)} %`, etiqueta: "Margen" },
    { valor: `$${number(top.precio)}`, etiqueta: "Precio de hoy" },
  ] : [];
  let acciones = [["Elige las tres tareas que más pesan", "Hoy"], ["Asigna responsable y fecha a cada una", "Mañana"], ["Revisa lo terminado", "Viernes"]];
  let cifras = [];
  let decisiones = [];
  let es_pieza = false;
  let titulo = "Plan de trabajo";
  let content = [
    "- **Prioriza:** reúne las tareas pendientes y elige las tres que más afectan al negocio.",
    "- **Asigna:** define una persona responsable y una fecha para cada tarea.",
    "- **Da seguimiento:** revisa lo terminado y resuelve los bloqueos antes de sumar trabajo.",
  ].join("\n");

  if (/precio|costo|margen|rentab|ganancia|gasolina|gasto/.test(text)) {
    titulo = top ? `${nombre} es lo que más te deja` : "Faltan datos para calcular tu ganancia";
    acciones = top
      ? [[`Pon ${nombre} en primer lugar`, "Hoy"], [`Revisa el precio de ${rows.at(-1).producto.split(" · ")[0]}`, "Esta semana"]]
      : [["Captura precio y costo de cada producto", "Hoy"]];
    cifras = delTop;
    if (top) decisiones = [`Anunciar ${nombre} como recomendado de la semana`];
    content = rows.length
      ? rows.map((p) => `- **${p.producto}:** ${money(p.contribucion_unitaria)} de contribución por unidad, antes de gastos fijos.`).join("\n")
      : "**Ganancia neta = ingresos − costos de venta − gastos de operación.**\n\nFaltan cantidades, precios, costos completos y gastos para obtener un importe con los datos del negocio.";
    if (/gasolina|envio/.test(text)) content += "\n\nEl envío y el combustible necesitan un costo por entrega; no se consultaron precios actuales.";
  } else if (/public|post|contenido|instagram|redes|anuncio|guion/.test(text)) {
    titulo = "Texto para publicar";
    es_pieza = true;
    acciones = [];
    content = `**${profile.nombre || "Tu negocio"}**\n\n${profile.oferta || "Conoce nuestra propuesta y encuentra una opción para ti."}\n\nEscríbenos para conocer disponibilidad y resolver tus dudas.`;
  } else if (/venta|campana|promo|cliente|conversion|oferta/.test(text)) {
    titulo = top ? `Vende más ${nombre}: es lo que más te deja` : "Plan para conseguir clientes";
    acciones = [[top ? `Pon ${nombre} en primer lugar` : "Elige un producto para promover", "Hoy"], ["Avisa a tus clientes de la promoción", "Mañana"], ["Compara las ventas con la semana pasada", "En 7 días"]];
    cifras = delTop;
    if (top) decisiones = [`Anunciar ${nombre} como recomendado de la semana`];
    content = [
      profile.clientes?.perfil ? `- **Público:** enfoca el mensaje en ${profile.clientes.perfil}.` : "- **Público:** elige un tipo de cliente y el problema concreto que puedes resolverle.",
      profile.oferta ? `- **Oferta:** presenta ${profile.oferta} con un beneficio claro y una forma de compra.` : "- **Oferta:** presenta un solo producto o servicio con un beneficio y una forma de compra clara.",
      `- **Seguimiento:** registra consultas y compras${profile.clientes?.canales_actuales?.[0] ? ` de ${profile.clientes.canales_actuales[0]}` : " del canal que uses"} para identificar dónde se pierden oportunidades.`,
    ].join("\n");
  } else if (/inventario|proveedor|comprar|insumo/.test(text)) {
    titulo = "Plan de abastecimiento";
    acciones = [["Cuenta lo que tienes", "Hoy"], ["Pide lo que no llega a la semana", "Mañana"], ["Compara dos proveedores", "Esta semana"]];
    content = "- Revisa existencias y consumo antes de comprar.\n- Prioriza los insumos que pueden detener la operación.\n- Compara costo total, plazo de entrega y pedido mínimo entre proveedores.";
  } else if (/idea|validar|lanzar|producto nuevo|servicio nuevo/.test(text)) {
    titulo = "Plan de validación";
    acciones = [["Escribe qué problema resuelves", "Hoy"], ["Enséñala a cinco posibles clientes", "Esta semana"], ["Decide si la produces", "En 7 días"]];
    content = "- Define a quién ayudas y qué problema resuelves.\n- Presenta una versión sencilla de la oferta a posibles clientes.\n- Registra objeciones e interés de compra antes de invertir en ampliar la propuesta.";
  } else if (/pronostic|predic|demanda|metrica|indicador/.test(text)) {
    titulo = "Seguimiento del negocio";
    acciones = [["Registra ventas, costos y unidades", "Cada semana"], ["Compara con la semana anterior", "Lunes"], ["Ajusta tus compras", "Martes"]];
    content = "- Registra ventas, costos y unidades por semana.\n- Compara periodos equivalentes para detectar cambios.\n- Ajusta compras y capacidad con esa información; sin historial no se puede estimar una demanda fiable.";
  }
  return {
    titulo,
    cifras,
    resultado_principal: content,
    es_pieza,
    acciones: acciones.map(([accion, cuando], i) => ({ prioridad: i + 1, accion, cuando, responsable: "Tú" })),
    decisiones_para_aprobar: decisiones,
    supuestos_y_faltantes: [],
    ajustes_de_coherencia: [],
  };
}

const work = {
  investigador_clientes: "Definir el público y sus necesidades",
  disenador_oferta: "Preparar la oferta y sus condiciones",
  planificador_operaciones: "Organizar tareas, responsables y capacidad",
  analista_financiero: "Revisar precios, costos y margen",
  planificador_presupuesto: "Distribuir el presupuesto disponible",
  planificador_campanas: "Preparar la promoción y el canal de venta",
  creador_contenido: "Redactar el contenido solicitado",
  investigador_mercado: "Comparar alternativas del mercado",
  prediccion_demanda: "Estimar la demanda con el historial disponible",
  ventas_conversion: "Revisar los pasos de consulta a compra",
  fidelizacion: "Preparar el seguimiento de clientes",
  desarrollo_producto: "Definir la propuesta de producto",
  proveedores_compras: "Planear las compras y revisar proveedores",
  procesos_calidad: "Revisar los pasos y bloqueos del proceso",
  metricas_negocio: "Revisar los indicadores de la petición",
};

export function simulationTask(agentId, need = "") {
  return `${work[agentId] || "Preparar el resultado"} para «${need.slice(0, 180)}${need.length > 180 ? "…" : ""}».`;
}

// Vistas del lienzo de muestra: como las del modelo, toman toda cifra de window.DATA y usan el kit cf.
const INICIO = `<div id="v"></div><script>
var D=DATA,c=D.contexto||{},k=D.kpis||{},s=D.series||{},$=function(i){return document.getElementById(i)};`;
export const demoLienzos = {
  analista_financiero: { titulo: "¿Y si cambias el precio?", html: `${INICIO}
var rows=((c.calculos||{}).economia_por_producto||[]).filter(function(r){return r.contribucion_unitaria!=null});
$("v").innerHTML=cf.grid([
 cf.hero({title:"Margen ponderado",value:k.margen_ponderado&&cf.pct(k.margen_ponderado.value),pill:"Hoy",text:"De cada venta, después de costos variables."}),
 cf.stack([cf.kpi(k.equilibrio_mes),cf.kpi(k.ventas_7_dias)]),
 rows.length&&cf.card("Simulador de precio",'<label for="p">Producto</label><select id="p">'+rows.map(function(r,i){return'<option value="'+i+'">'+cf.esc(r.producto)+'</option>'}).join("")+'</select><label for="r">Cambio de precio <b id="rv"></b></label><input id="r" type="range" min="-30" max="30" step="5" value="0"><div id="o"></div>'),
 cf.card("Contribución por unidad",cf.bars(s.contribucion_por_producto,{fmt:cf.money}),{wide:true,pill:"Por producto"}),
 cf.card("Margen por producto",cf.hbars(s.margen_pct_por_producto,{fmt:cf.pct}),{wide:true}),
 cf.card("Cobros por método",cf.donut(s.ventas_por_metodo,{fmt:cf.money}),{pill:"7 días"})]);
if(rows.length){var draw=function(){var r=rows[$("p").value],x=+$("r").value,precio=r.precio*(1+x/100),cu=precio-r.costo_variable;
$("rv").textContent=(x>0?"+":"")+x+" %";
$("o").innerHTML=cf.kpi({label:"Contribución por unidad",value:cu,tipo:"dinero",delta:r.contribucion_unitaria?(cu-r.contribucion_unitaria)/Math.abs(r.contribucion_unitaria)*100:null})+cf.progress("Margen",Math.max(0,cu/precio*100),100,{fmt:cf.pct})};
$("p").oninput=draw;$("r").oninput=draw;draw()}
</script>` },
  planificador_operaciones: { titulo: "Ventas contra capacidad", html: `${INICIO}
var cap=k.capacidad_semanal&&k.capacidad_semanal.value,u=(s.unidades_por_producto||[]).reduce(function(a,p){return a+p.value},0),uso=cap&&u?u/cap*100:null;
$("v").innerHTML=cf.grid([
 cf.hero({title:"Uso de capacidad",value:uso==null?null:cf.pct(uso),pill:"Semana",text:uso>90?"Cerca del límite.":"Hay margen para crecer."}),
 cf.stack([cf.kpi({label:"Unidades por semana",value:u||null,tipo:"num"}),cf.kpi(k.capacidad_semanal)]),
 cap&&u?cf.card("¿Y si crecen las ventas?",'<label for="r">Crecimiento <b id="rv"></b></label><input id="r" type="range" min="0" max="100" step="5" value="20"><div id="o"></div>'):"",
 cf.card("Unidades por producto",cf.bars(s.unidades_por_producto),{wide:true,pill:"Más vendido"}),
 cf.card("Ventas por canal",cf.donut(s.ventas_por_canal,{fmt:cf.money}),{pill:"7 días"})]);
if(cap&&u){$("r").oninput=function(){var x=+$("r").value,n=u*(1+x/100);$("rv").textContent="+"+x+" %";
$("o").innerHTML=cf.progress("Unidades contra capacidad",Math.round(n),cap)+cf.kpi({label:n>cap?"Faltan":"Sobran",value:Math.abs(Math.round(cap-n)),tipo:"num",sub:"unidades por semana"})};$("r").oninput()}
</script>` },
  prediccion_demanda: { titulo: "Ventas y pronóstico semanal", html: `${INICIO}
var p=c.pronostico||{},f=s.pronostico_ventas||[],h=(s.ventas_por_semana||[]).slice(-8);
$("v").innerHTML=cf.grid([
 cf.hero({title:"Próxima semana",value:f[0]&&cf.money(f[0].value),pill:"Confianza "+(p.confianza||"baja"),text:"Ventas esperadas según tu historial."}),
 k.ventas_ultima_semana&&cf.kpi(Object.assign({serie:h},k.ventas_ultima_semana)),k.unidades_ultima_semana&&cf.kpi(Object.assign({serie:s.unidades_por_semana},k.unidades_ultima_semana)),
 cf.card("Ventas y pronóstico",cf.area(h.concat(f),{fmt:cf.money}),{wide:true,pill:h.length+" + "+f.length+" semanas"}),
 cf.card("Unidades por semana",cf.bars((s.unidades_por_semana||[]).slice(-8))),
 f.length?cf.card("Suma del pronóstico",'<label for="r">Semanas: <b id="rv"></b></label><input id="r" type="range" min="1" max="'+f.length+'" value="'+f.length+'"><div id="o"></div>'):""]);
if(f.length){$("r").oninput=function(){var n=+$("r").value,t=f.slice(0,n).reduce(function(a,w){return a+w.value},0);$("rv").textContent=n;
$("o").innerHTML=cf.kpi({label:"Ventas esperadas",value:t,tipo:"dinero"})+(k.promedio_ventas_semana?cf.progress("Contra tu promedio",t,k.promedio_ventas_semana.value*n,{fmt:cf.money}):"")};$("r").oninput()}
</script>` },
};

export function simulationDeliverable({ agentId, need, profile }) {
  const resumen = simulationTask(agentId, need);
  return {
    resumen,
    entregable: agentId === "creador_contenido" || agentId === "analista_financiero"
      ? simulationResult({ need, profile }).resultado_principal : resumen,
    datos_usados: [], supuestos: [], fuentes: [], preguntas_pendientes: [],
    decisiones_para_aprobar: [],
    solicitar_especialista: { agente_id: "ninguno", motivo: "", mision: "" },
  };
}

// Acción externa de muestra para quien prepara la campaña: un mensaje que solo se abre al aprobarlo.
export function demoAccion({ agentId, profile = {} }) {
  if (agentId !== "planificador_campanas") return null;
  const texto = `¡Hola! Esta semana en ${profile.nombre || "nuestro negocio"} tenemos una promoción para ti. Escríbenos para apartar la tuya.`;
  return { servicio: "WhatsApp", titulo: "Aviso de la promoción", detalle: texto, url: `https://wa.me/?text=${encodeURIComponent(texto)}`, estado: "pendiente" };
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
