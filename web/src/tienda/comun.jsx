import { useEffect, useRef } from "react";
import { Page, PageHeader } from "../components/ui.jsx";

const formato = (d) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: d, maximumFractionDigits: d });
const [entero, exacto] = [formato(0), formato(2)];
export const dinero = (c) => (c % 100 ? exacto : entero).format(c / 100);
export const cantidad = (m, unidad) => `${(m / 1000).toLocaleString("es-MX", { maximumFractionDigits: 2 })}${unidad && unidad !== "pieza" ? ` ${unidad}` : ""}`;
export const hora = (f) => new Date(f).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
export const esHoy = (f) => new Date(f).toDateString() === new Date().toDateString();
export const diaCorto = (f) => (esHoy(f) ? "Hoy" : new Date(f).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" }));
export const diaLargo = (f) => new Date(f).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
export const plural = (n, uno, varios) => `${n.toLocaleString("es-MX")} ${n === 1 ? uno : varios}`;

// `retrato` es el nombre del archivo en public/agentes y la llave de COLORS.
export const EQUIPO = {
  valeria: { nombre: "Valeria", area: "Finanzas", retrato: "analista_financiero", hace: "Cuida tus márgenes, tu caja y tus precios." },
  bruno: { nombre: "Bruno", area: "Inventario y compras", retrato: "planificador_operaciones", hace: "Te dice qué comprar, cuánto y cuándo." },
  sofia: { nombre: "Sofía", area: "Ventas y clientes", retrato: "ventas_conversion", hace: "Encuentra qué se vende, qué no y cómo moverlo." },
  mateo: { nombre: "Mateo", area: "Marketing", retrato: "planificador_campanas", hace: "Prepara publicaciones y campañas para tu tienda." },
};

export function Pagina({ titulo, sub, acciones, children, className = "" }) {
  return (
    <Page className={`sales ${className}`}>
      <PageHeader title={titulo} sub={sub} actions={acciones} />
      {children}
    </Page>
  );
}
export const Segmentos = ({ nombre, valor, opciones, onChange }) => (
  <div className="segmented" role="group" aria-label={nombre}>
    {opciones.map(([id, texto, Icono]) => <button type="button" key={id} className={valor === id ? "on" : ""} aria-pressed={valor === id} onClick={() => valor !== id && onChange(id)}>{Icono && <Icono size={16} aria-hidden="true" />}{texto}</button>)}
  </div>
);
/** Pregunta con la misma barra de la pantalla principal. */
export function Pregunta({ onEnviar, placeholder }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.style.height = "auto"; }, []);
  const enviar = (e) => {
    e?.preventDefault();
    const t = ref.current.value.trim();
    if (!t) return ref.current.focus();
    ref.current.value = "";
    onEnviar(t);
  };
  return (
    <form className="missionForm" onSubmit={enviar}>
      <textarea ref={ref} rows={1} maxLength={500} placeholder={placeholder} aria-label={placeholder} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) enviar(e); }} />
      <button className="btn primary missionSend" type="submit">enviar</button>
    </form>
  );
}
