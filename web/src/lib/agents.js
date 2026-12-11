import { Telescope, Users, Gift, Calculator, Wallet, Megaphone, PenLine, Package, Compass, Sparkles, TrendingUp, Funnel, HeartHandshake, FlaskConical, Truck, Workflow, ChartColumn } from "lucide-react";
import { publicCatalog } from "../../../src/catalog.mjs";

export function portraitUrl(id) {
  return `${import.meta.env.BASE_URL}agentes/${id}.webp`;
}

export const CATALOG = publicCatalog();
export const byId = Object.fromEntries(CATALOG.map((a) => [a.id, a]));

export const ICONS = {
  investigador_mercado: Telescope,
  investigador_clientes: Users,
  disenador_oferta: Gift,
  analista_financiero: Calculator,
  planificador_presupuesto: Wallet,
  planificador_campanas: Megaphone,
  creador_contenido: PenLine,
  planificador_operaciones: Package,
  prediccion_demanda: TrendingUp,
  ventas_conversion: Funnel,
  fidelizacion: HeartHandshake,
  desarrollo_producto: FlaskConical,
  proveedores_compras: Truck,
  procesos_calidad: Workflow,
  metricas_negocio: ChartColumn,
  contratista: Compass,
  resultado: Sparkles,
};

// Acento de identidad de cada agente (siempre acompañado de nombre o ícono).
export const COLORS = {
  investigador_mercado: "#5946C7",
  investigador_clientes: "#087F8C",
  disenador_oferta: "#B85C16",
  analista_financiero: "#287A4B",
  planificador_presupuesto: "#2864A8",
  planificador_campanas: "#C74643",
  creador_contenido: "#9B3977",
  planificador_operaciones: "#526276",
  prediccion_demanda: "#7B3FA8",
  ventas_conversion: "#8A6508",
  fidelizacion: "#B0365F",
  desarrollo_producto: "#5B7A12",
  proveedores_compras: "#85583A",
  procesos_calidad: "#5E5A8F",
  metricas_negocio: "#0D7490",
  contratista: "#2864DC",
  resultado: "#1D2939",
};

// Nombre corto para el diagrama.
export const SHORT = {
  investigador_mercado: "Mercado",
  investigador_clientes: "Clientes",
  disenador_oferta: "Oferta",
  analista_financiero: "Finanzas",
  planificador_presupuesto: "Presupuesto",
  planificador_campanas: "Campañas",
  creador_contenido: "Contenido",
  planificador_operaciones: "Operaciones",
  prediccion_demanda: "Demanda",
  ventas_conversion: "Conversión",
  fidelizacion: "Fidelización",
  desarrollo_producto: "Producto",
  proveedores_compras: "Compras",
  procesos_calidad: "Procesos",
  metricas_negocio: "Métricas",
};

// Estado del backend → clave visual.
export const statusKey = (estado) =>
  ({ Activo: "active", "Esperando información": "waiting", Completado: "done", "En pausa": "paused", "Con error": "error", Interrumpido: "interrupted", "Esperando aprobación": "approval" })[estado] || "idle";

export const STATUS_LABEL = { approval: "Esperando aprobación", active: "Trabajando", waiting: "En espera", done: "Listo", paused: "En pausa", error: "Error", interrupted: "Interrumpido", idle: "Disponible" };
