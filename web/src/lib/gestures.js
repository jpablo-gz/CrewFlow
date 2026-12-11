// Poses relative to the resting illustration. Percentages scale with the portrait.
export const GESTURES = {
  investigador_mercado: {
    cue: "⌖", duration: 980, origin: "50% 85%",
    poses: ["rotate(-10deg) translateX(-4%)", "rotate(-10deg) scale(1.06)", "rotate(12deg) translateX(5%)", "rotate(9deg)"],
  },
  investigador_clientes: {
    cue: "♪", duration: 840, origin: "45% 87%",
    poses: ["rotate(14deg) translateY(-2%)", "rotate(14deg)", "rotate(6deg)", "rotate(13deg)"],
  },
  disenador_oferta: {
    cue: "✦", duration: 850, origin: "50% 92%",
    poses: ["scale(1.09,.9)", "translateY(-14%) rotate(-9deg) scale(.96,1.06)", "translateY(-8%) rotate(7deg)", "scale(1.06,.95)"],
  },
  analista_financiero: {
    cue: "±", duration: 740, origin: "50% 90%",
    poses: ["rotate(-5deg) scaleY(.92)", "scaleY(1.02)", "rotate(5deg) scaleY(.9)", "scaleY(1.02)", "scaleY(.95)"],
  },
  planificador_presupuesto: {
    cue: "$", duration: 850, origin: "30% 83%",
    poses: ["rotate(-12deg)", "rotate(6deg) scaleX(.93)", "rotate(-3deg) scaleX(1.06)", "rotate(2deg)"],
  },
  planificador_campanas: {
    cue: ")))", duration: 800, origin: "28% 80%",
    poses: ["rotate(-9deg) scale(.96)", "translateX(6%) rotate(4deg) scale(1.09)", "translateX(-2%)", "translateX(4%) scale(1.04)"],
  },
  creador_contenido: {
    cue: "REC", duration: 1050, origin: "50% 78%",
    poses: ["translateX(-7%) rotate(-6deg)", "translateX(-7%) scale(1.04)", "translateX(8%) rotate(5deg) scale(1.09)", "translateX(8%) scale(1.09)"],
  },
  planificador_operaciones: {
    cue: "→", duration: 940, origin: "70% 88%",
    poses: ["rotate(-12deg)", "translateX(8%) rotate(-12deg)", "translateX(10%) rotate(2deg)", "translateX(5%)"],
  },
  prediccion_demanda: {
    cue: "↗", duration: 920, origin: "50% 86%",
    poses: ["translate(-5%,3%)", "translate(-1%,-3%)", "translate(2%,-1%)", "translate(7%,-11%) rotate(-4deg)"],
  },
  ventas_conversion: {
    cue: "✓", duration: 690, origin: "60% 85%",
    poses: ["rotate(-7deg)", "translate(5%,4%) rotate(8deg) scale(.95)", "translate(5%,4%) rotate(8deg)", "translateY(-4%)"],
  },
  fidelizacion: {
    cue: "♥", duration: 900, origin: "50% 65%",
    poses: ["scale(1.1) rotate(-4deg)", "scale(.99)", "scale(1.08) rotate(4deg)", "scale(1.01)"],
  },
  desarrollo_producto: {
    cue: "+", duration: 850, origin: "48% 82%",
    poses: ["translate(-5%,-7%) rotate(-14deg)", "translate(5%,-7%) rotate(8deg)", "translate(5%,1%) scaleY(.93)", "translateX(3%)"],
  },
  proveedores_compras: {
    cue: "→", duration: 1040, origin: "52% 86%",
    poses: ["translateX(-7%) rotate(-4deg)", "translate(2%,-4%) rotate(2deg)", "translateX(10%) rotate(-3deg)", "translateX(12%) rotate(5deg)"],
  },
  procesos_calidad: {
    cue: "✓", duration: 780, origin: "50% 70%",
    poses: ["translate(-5%,-3%) rotate(-4deg)", "translate(0,5%) rotate(3deg)", "translate(8%,-9%) rotate(-5deg)", "translate(8%,-9%)"],
  },
  metricas_negocio: {
    cue: "%", duration: 960, origin: "49% 79%",
    poses: ["rotate(-16deg)", "rotate(16deg)", "rotate(-7deg)", "rotate(5deg)", "rotate(-2deg)"],
  },
  contratista: {
    cue: "✦", duration: 920, origin: "50% 88%",
    poses: ["rotate(-6deg)", "translateY(-6%) scale(1.05)", "rotate(6deg)", "translateY(-2%)"],
  },
};
