// "¿Cómo vendes?": cuatro tarjetas con mascota en lugar de un select.
import { AgentIcon } from "./ui.jsx";
import { MODALIDADES } from "../lib/intake.js";

const MASCOTA = { sucursal: "ventas_conversion", linea: "planificador_operaciones", ambas: "disenador_oferta", ninguna: "investigador_mercado" };
const AYUDA = {
  sucursal: "Te activamos un punto de venta",
  linea: "Te activamos un gestor de pedidos",
  ambas: "Te activamos un punto de venta y un gestor de pedidos",
  ninguna: "Cuando empieces a vender, actívalo en Negocio",
};

export default function SellMode({ value, onChange, required = false }) {
  return (
    <fieldset className="sellMode" role="radiogroup" aria-required={required} aria-describedby="sell-mode-help">
      <legend>¿Cómo vendes?{required && " *"}</legend>
      <div className="sellOptions">
        {Object.entries(MODALIDADES).map(([id, label]) => (
          <label key={id} className={value === id ? "on" : ""}>
            <input type="radio" name="modalidad" value={id} required={required} checked={value === id} onChange={() => onChange(id)} />
            <AgentIcon id={MASCOTA[id]} size={76} alt="" introduce={value === id} />
            <b>{label}</b>
          </label>
        ))}
      </div>
      <p id="sell-mode-help" aria-live="polite">{AYUDA[value] || "Elige una opción."}</p>
    </fieldset>
  );
}
