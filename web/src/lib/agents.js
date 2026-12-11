import { Telescope, Users, Gift, Calculator, Wallet, Megaphone, PenLine, Package, Compass, Sparkles } from "lucide-react";
import { publicCatalog } from "../../../src/catalog.mjs";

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
};

// Estado del backend → clave visual.
export const statusKey = (estado) =>
  ({ Activo: "active", "Esperando información": "waiting", Completado: "done", "En pausa": "paused", "Con error": "error", Interrumpido: "interrupted" })[estado] || "idle";

export const STATUS_LABEL = { active: "Trabajando", waiting: "En espera", done: "Listo", paused: "En pausa", error: "Error", interrupted: "Interrumpido", idle: "Disponible" };
