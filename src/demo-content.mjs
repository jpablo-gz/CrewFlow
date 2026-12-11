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

// Vistas del lienzo de muestra: como las del modelo, toman toda cifra de window.DATA.
const KPI = `<style>.k{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:12px 0}.k div{background:var(--cf-soft);border-radius:10px;padding:8px 10px}.k small{display:block;color:var(--cf-muted);font-size:12px}.k b{font-size:17px}.n{font-size:12px;color:var(--cf-muted);margin:8px 0}label{display:block;margin:10px 0 4px;color:var(--cf-muted);font-size:13px}select{width:100%;padding:6px;border:1px solid var(--cf-line);border-radius:8px;font:inherit;background:#fff}</style>`;
const demoLienzos = {
  analista_financiero: { titulo: "¿Y si cambias el precio?", html: `${KPI}
<label for="p">Producto</label><select id="p"></select>
<label for="s">Cambio de precio: <b id="sv"></b></label><input id="s" type="range" min="-30" max="30" step="5" value="0">
<div class="k"><div><small>Precio</small><b id="kp"></b></div><div><small>Contribución por unidad</small><b id="kc"></b></div><div><small>Margen</small><b id="km"></b></div><div><small>Contribución por semana</small><b id="ks"></b></div></div>
<p class="n">Supone el mismo costo variable y las mismas ventas por semana.</p><p class="n">Contribución por unidad hoy</p><div id="b"></div>
<script>
var c=DATA.contexto||{},m=c.moneda||"MXN",rows=((c.calculos||{}).economia_por_producto||[]).filter(function(r){return r.contribucion_unitaria!=null});
var $=function(id){return document.getElementById(id)},money=function(n){return cf.money(n,m)};
if(!rows.length){document.body.innerHTML='<p class="n">Sin dato: faltan precios o costos completos.</p>'}else{
rows.forEach(function(r,i){var o=document.createElement("option");o.value=i;o.textContent=r.producto;$("p").append(o)});
var draw=function(){var r=rows[$("p").value],x=+$("s").value,precio=r.precio*(1+x/100),cu=precio-r.costo_variable;
$("sv").textContent=(x>0?"+":"")+x+" %";$("kp").textContent=money(precio);$("kc").textContent=money(cu);
$("km").textContent=cf.pct(precio>0?cu/precio*100:null);$("ks").textContent=r.ventas_semana==null?"Sin dato":money(cu*r.ventas_semana);
$("kc").style.color=cu<0?"var(--cf-bad)":""};
$("p").oninput=draw;$("s").oninput=draw;draw();
cf.bars($("b"),rows.map(function(r){return{label:r.producto,value:r.contribucion_unitaria}}),money)}
</script>` },
  planificador_operaciones: { titulo: "Ventas contra capacidad", html: `${KPI}
<div class="k"><div><small>Unidades por semana</small><b id="u"></b></div><div><small>Capacidad semanal</small><b id="c"></b></div><div><small>Uso de capacidad</small><b id="p"></b></div></div>
<div id="m"></div><p class="n">Unidades vendidas por semana</p><div id="b"></div>
<script>
var c=DATA.contexto||{},v=(c.ventas_semana||[]).filter(function(r){return r.ventas_semana!=null}),cap=(c.operaciones||{}).capacidad_semanal;
var tot=v.reduce(function(a,r){return a+r.ventas_semana},0),uso=cap?tot/cap*100:null,$=function(id){return document.getElementById(id)};
$("u").textContent=v.length?cf.num(tot):"Sin dato";$("c").textContent=cf.num(cap);$("p").textContent=cf.pct(uso);
if(uso!=null)$("m").innerHTML='<div class="cf-bar"><span>Uso</span><i><b style="width:'+Math.min(uso,100)+'%"></b></i><em>'+cf.pct(uso)+'</em></div>';
if(uso>90)$("p").style.color="var(--cf-bad)";
v.length?cf.bars($("b"),v.map(function(r){return{label:r.nombre,value:r.ventas_semana}})):$("b").textContent="Sin dato";
</script>` },
  prediccion_demanda: { titulo: "Ventas y pronóstico semanal", html: `${KPI}
<div id="g"></div><p class="n" id="t"></p><table><thead><tr><th>Semana</th><th>Esperado</th><th>Rango</th></tr></thead><tbody id="r"></tbody></table>
<script>
var c=DATA.contexto||{},m=c.moneda||"MXN",h=(c.historial_semanal||[]).slice(-8),p=c.pronostico||{},s=p.semanas||[],money=function(n){return cf.money(n,m)};
if(!s.length){document.body.innerHTML='<p class="n">Sin dato: '+cf.esc((p.supuestos||[])[0]||"falta historial semanal.")+'</p>'}else{
cf.line(document.getElementById("g"),h.map(function(w){return{label:w.semana,value:w.ventas}}).concat(s.map(function(w){return{label:w.semana,value:w.ventas_esperadas}})),money);
document.getElementById("t").textContent="Últimas "+h.length+" semanas y las próximas "+s.length+". Confianza: "+p.confianza+".";
document.getElementById("r").innerHTML=s.map(function(w){return"<tr><td>"+cf.esc(w.semana)+"</td><td>"+money(w.ventas_esperadas)+"</td><td>"+money(w.ventas_rango[0])+" – "+money(w.ventas_rango[1])+"</td></tr>"}).join("")}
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
    ...(demoLienzos[agentId] && { lienzo: demoLienzos[agentId] }),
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
