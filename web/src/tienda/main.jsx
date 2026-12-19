import { createRoot } from "react-dom/client";
import { Component, useEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import Tienda from "./Tienda.jsx";
import Inicio from "./Inicio.jsx";
import { crearServidor } from "./servidor.js";
import { crearDemo } from "./demo.js";
// Los estilos de CrewFlow van primero; tienda.css solo agrega lo que no existía.
import "../styles.css";
import "../portraits.css";
import "../account.css";
import "../crewroom.css";
import "../sales.css";
import "./tienda.css";

// La demo publicada no tiene servidor: se compila con VITE_DEMO=1 y abre directo en el ejemplo.
const demo = import.meta.env.VITE_DEMO === "1" || new URLSearchParams(location.search).has("demo");

/** Una falla en una pantalla no deja la caja en blanco. Las ventas sin enviar siguen guardadas en el dispositivo. */
class Red extends Component {
  state = { fallo: false };
  static getDerivedStateFromError() { return { fallo: true }; }
  render() {
    if (!this.state.fallo) return this.props.children;
    return <main className="authPage"><section className="authCard"><h1>Algo falló en esta pantalla</h1><p>Tus ventas están guardadas. Vuelve a abrir la tienda para continuar.</p><button className="btn primary" onClick={() => location.reload()}>Abrir de nuevo</button></section></main>;
  }
}
// Una invitación o un pedido abiertos sin sesión se retoman después de entrar.
const PENDIENTE = "crewflow.enlace";
function entrar() {
  try { if (/^#(unirse-|pedido=)/.test(location.hash)) sessionStorage.setItem(PENDIENTE, location.hash); } catch { /* Se puede volver a abrir el enlace. */ }
  location.replace("./?vista=acceso");
}
try {
  const hash = sessionStorage.getItem(PENDIENTE);
  if (hash && !location.hash) history.replaceState(null, "", hash);
} catch { /* Sin almacenamiento no hay nada que retomar. */ }

function Cuenta() {
  const [fuente] = useState(crearServidor);
  const [estado, setEstado] = useState(null);
  const [error, setError] = useState("");
  const cargar = () => fuente.cargar().then((e) => { try { sessionStorage.removeItem(PENDIENTE); } catch { /* Nada que limpiar. */ } setEstado(e); }).catch((e) => (e.status === 401 ? entrar() : setError(e.message)));
  useEffect(() => void cargar(), []);
  if (error) return <main className="authPage"><section className="authCard"><p role="alert">{error}</p><button className="btn primary" onClick={() => location.reload()}>Reintentar</button></section></main>;
  if (!estado) return <main className="authPage" role="status">Abriendo tu tienda…</main>;
  if (!estado.actual || fuente.invitacion()) return <Inicio fuente={fuente} estado={estado} onListo={cargar} />;
  return <Tienda fuente={fuente} inicial={estado} />;
}
function Demo() {
  const [giro, setGiro] = useState(() => (new URLSearchParams(location.search).get("demo") === "comida" ? "comida" : "ropa"));
  const [fuente, setFuente] = useState(() => crearDemo(giro));
  // La demo de un solo archivo no tiene portada a donde volver.
  const salida = import.meta.env.VITE_DEMO === "1" ? null : "./";
  const cambiar = (g) => { setGiro(g); setFuente(crearDemo(g)); };
  return <Tienda key={giro} fuente={fuente} inicial={fuente.estado()} demo={{ giro, cambiar, salida }} />;
}
// La caja queda guardada en el dispositivo para abrirla sin internet. Solo en la tienda real ya compilada.
if (!demo && import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("./tienda-sw.js", { scope: "./tienda.html" }).catch((e) => console.warn("Sin copia para abrir sin internet:", e.message));
createRoot(document.getElementById("root")).render(<MotionConfig reducedMotion="user"><Red>{demo ? <Demo /> : <Cuenta />}</Red></MotionConfig>);
