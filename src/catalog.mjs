// Catálogo de especialistas. Las áreas solo clasifican; cada agente es un
// especialista con propósito, entregable y límites propios.
// `contexto(profile, mision)` devuelve SOLO la parte del expediente que necesita.
import { paybackUnits, productEconomics, cashFlowProjection, breakEven } from "./finance.mjs";

const basico = (p) => ({ nombre: p.nombre, tipo: p.tipo, etapa: p.etapa, ubicacion: p.ubicacion, moneda: p.moneda });

export const AREAS = ["Investigación", "Estrategia", "Finanzas", "Marketing", "Operaciones"];

export const catalog = [
  {
    id: "investigador_mercado",
    nombre: "Investigador de mercado",
    area: "Investigación",
    icono: "🔎",
    proposito: "Analiza competidores, tendencias y oportunidades del mercado local.",
    capacidades: ["Comparar competidores cercanos", "Detectar tendencias de consumo", "Señalar oportunidades y riesgos"],
    herramientas: ["Búsqueda web (con fuentes y fechas)"],
    formato_resultado: "Tabla breve de competidores, 3–5 tendencias y oportunidades priorizadas, con fuentes.",
    limites: ["Cita fuente y fecha de cada dato externo", "Marca como supuesto lo que no pueda verificar"],
    usaWeb: true,
    contexto: (p) => ({ ...basico(p), productos: p.productos.map(({ nombre, precio }) => ({ nombre, precio })), competidores_conocidos: p.competidores_conocidos }),
  },
  {
    id: "investigador_clientes",
    nombre: "Investigador de clientes",
    area: "Investigación",
    icono: "🧑‍🤝‍🧑",
    proposito: "Identifica necesidades, preferencias y problemas del público.",
    capacidades: ["Segmentar clientes", "Extraer problemas y motivaciones", "Proponer preguntas o pruebas rápidas con clientes"],
    herramientas: ["Datos de clientes del perfil", "Comentarios recibidos"],
    formato_resultado: "Segmentos con necesidades, momentos de compra y problemas; 3 hallazgos accionables.",
    limites: ["No inventa datos de encuestas", "No contacta clientes"],
    contexto: (p) => ({ ...basico(p), clientes: p.clientes, horario: p.operaciones.horario }),
  },
  {
    id: "disenador_oferta",
    nombre: "Diseñador de oferta",
    area: "Estrategia",
    icono: "🎁",
    proposito: "Define qué vende el negocio, para quién y qué lo hace atractivo.",
    capacidades: ["Diseñar combos y paquetes", "Definir propuesta de valor", "Respetar límites de precio y margen"],
    herramientas: ["Catálogo de productos y precios"],
    formato_resultado: "1–3 ofertas con: qué incluye, para quién, precio, por qué es atractiva y condición de margen.",
    limites: ["No baja precios si el usuario lo prohíbe", "Toda oferta debe respetar el margen indicado por Finanzas"],
    contexto: (p) => ({ ...basico(p), productos: p.productos.map(({ nombre, precio }) => ({ nombre, precio })), perfil_clientes: p.clientes.perfil, restricciones: p.restricciones }),
  },
  {
    id: "analista_financiero",
    nombre: "Analista financiero",
    area: "Finanzas",
    icono: "🧮",
    proposito: "Calcula costos, precios y márgenes.",
    capacidades: ["Costo variable y contribución por producto", "Punto de equilibrio", "Unidades para recuperar una inversión"],
    herramientas: ["Calculadora financiera determinista de CrewFlow"],
    formato_resultado: "Tabla de márgenes, límites para ofertas y conclusión clara. Cifras tomadas solo de los cálculos entregados.",
    limites: ["No recalcula a mano: usa las cifras calculadas", "No es asesoría contable o fiscal certificada"],
    contexto: (p, m) => ({ ...basico(p), calculos: { economia_por_producto: productEconomics(p), punto_de_equilibrio: breakEven(p), recuperacion_inversion_brownie: m.presupuesto ? paybackUnits(p, "brownie", m.presupuesto) : null } }),
  },
  {
    id: "planificador_presupuesto",
    nombre: "Planificador de presupuesto",
    area: "Finanzas",
    icono: "💸",
    proposito: "Organiza gastos y proyecta el flujo de efectivo.",
    capacidades: ["Repartir un presupuesto limitado", "Proyectar caja a 4 semanas", "Señalar riesgos de liquidez"],
    herramientas: ["Proyección de caja determinista de CrewFlow"],
    formato_resultado: "Distribución del presupuesto por partida (suma exacta), proyección de caja y alertas.",
    limites: ["La suma de partidas no puede exceder el presupuesto", "No mueve dinero ni compra"],
    contexto: (p, m) => ({ ...basico(p), presupuesto_mision: m.presupuesto ?? null, caja_disponible: p.finanzas.caja_disponible, gastos_fijos_mes: p.finanzas.gastos_fijos_mes, proyeccion_caja_4_semanas: cashFlowProjection(p, m.presupuesto ? { 1: m.presupuesto } : {}) }),
  },
  {
    id: "planificador_campanas",
    nombre: "Planificador de campañas",
    area: "Marketing",
    icono: "🗓️",
    proposito: "Diseña campañas con objetivo, audiencia, canal y calendario.",
    capacidades: ["Definir objetivo medible", "Elegir canales disponibles", "Calendario día por día", "Métricas de seguimiento"],
    herramientas: ["Canales actuales del negocio"],
    formato_resultado: "Ficha de campaña: objetivo, audiencia, oferta, canales, calendario, presupuesto y métricas.",
    limites: ["No publica ni compra anuncios", "Se ajusta al presupuesto de la misión"],
    contexto: (p, m) => ({ ...basico(p), presupuesto_mision: m.presupuesto ?? null, clientes: { perfil: p.clientes.perfil, canales_actuales: p.clientes.canales_actuales, clientes_dia: p.clientes.clientes_dia }, horario: p.operaciones.horario }),
  },
  {
    id: "creador_contenido",
    nombre: "Creador de contenido",
    area: "Marketing",
    icono: "✍️",
    proposito: "Produce publicaciones, anuncios y guiones listos para revisar.",
    capacidades: ["Posts para Instagram", "Mensajes de WhatsApp", "Guiones cortos de video", "Textos de mostrador"],
    herramientas: ["Tono y canales del negocio"],
    formato_resultado: "Piezas numeradas por canal y fecha, con texto final listo para copiar y nota visual.",
    limites: ["Todo queda como borrador sujeto a aprobación", "No promete lo que la oferta no incluye"],
    contexto: (p) => ({ ...basico(p), canales_actuales: p.clientes.canales_actuales, perfil_clientes: p.clientes.perfil }),
  },
  {
    id: "planificador_operaciones",
    nombre: "Planificador de operaciones",
    area: "Operaciones",
    icono: "📦",
    proposito: "Revisa inventario, capacidad y recursos necesarios para cumplir el plan.",
    capacidades: ["Comparar demanda esperada vs. capacidad", "Detectar faltantes de insumos", "Proponer ajustes de producción"],
    herramientas: ["Inventario y capacidad del perfil"],
    formato_resultado: "Capacidad vs. demanda, insumos a reponer (cantidad y fecha) y riesgos operativos.",
    limites: ["No hace pedidos a proveedores", "Señala cuando la demanda supera la capacidad"],
    contexto: (p) => ({ ...basico(p), operaciones: p.operaciones, ventas_semana: p.productos.map(({ nombre, ventas_semana }) => ({ nombre, ventas_semana })) }),
  },
];

export const byId = Object.fromEntries(catalog.map((a) => [a.id, a]));

// Ficha pública (sin funciones) para la interfaz y para el Contratista.
export const publicCatalog = () =>
  catalog.map(({ contexto, usaWeb, ...rest }) => rest);
