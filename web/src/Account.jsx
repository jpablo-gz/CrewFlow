// Acceso: entrar, crear cuenta, recuperar y cambiar contraseña. Al terminar se abre la tienda.
// El registro no está enlazado: ./?vista=acceso&crear se manda por mensaje a quien contrata.
import { useEffect, useState } from "react";
import BotonMensaje from "./components/BotonMensaje.jsx";
import "./account.css";

const TITULOS = { login: "Entra a tu tienda", register: "Crea tu cuenta", recover: "Recupera tu cuenta", password: "Cambia tu contraseña", forgot: "Recupera tu cuenta", reset: "Elige una contraseña nueva" };
const BOTONES = { login: "Entrar", register: "Crear cuenta", recover: "Restablecer contraseña", password: "Guardar contraseña", forgot: "Enviarme un enlace", reset: "Guardar contraseña" };
async function enviar(accion, campos) {
  const r = await fetch(`/api/account/${accion}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(campos) });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(datos.message || "No se pudo completar la solicitud. Intenta de nuevo.");
  return datos;
}
const enlaceCorreo = () => /^#\/restablecer\/([\w-]{20,100})$/.exec(location.hash)?.[1];
const abrirTienda = () => location.replace("./tienda.html");

export default function Account() {
  const consulta = new URLSearchParams(location.search);
  const [vista, setVista] = useState("cargando");
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    // El enlace del correo manda sobre una sesión abierta.
    if (enlaceCorreo()) return setVista("reset");
    fetch("/api/account", { cache: "no-store" }).then((r) => r.json()).then(({ user }) => {
      if (user) return consulta.get("vista") === "cuenta" ? setVista("password") : abrirTienda();
      setVista(consulta.has("crear") ? "register" : "login");
    }).catch(() => { setError("No se pudo conectar con CrewFlow."); setVista("login"); });
  }, []);
  const ir = (v) => { setError(""); setVista(v); };
  const alEnviar = async (e) => {
    e.preventDefault();
    const campos = Object.fromEntries(new FormData(e.currentTarget));
    if (vista === "reset") campos.token = enlaceCorreo();
    setOcupado(true);
    setError("");
    try {
      const r = await enviar(vista, campos);
      if (vista === "forgot") return setVista("enviado");
      if (vista === "reset") history.replaceState(null, "", `${location.pathname}?vista=acceso`);
      if (!r.code) return abrirTienda();
      setCodigo(r.code);
      setVista("codigo");
    } catch (err) {
      setError(err.message);
    } finally {
      setOcupado(false);
    }
  };
  if (vista === "cargando") return <main className="authPage" role="status">Abriendo CrewFlow…</main>;
  const nueva = ["register", "recover", "reset"].includes(vista);
  return (
    <main className="authPage">
      <section className="authCard">
        <a className="authBrand" href="./"><img src="./crewflow-mascot.webp" alt="" />CrewFlow</a>
        <h1>{vista === "codigo" ? "Guarda tu código de recuperación" : vista === "enviado" ? "Revisa tu correo" : TITULOS[vista]}</h1>
        {error && <p role="alert">{error}</p>}
        {vista === "codigo" ? (
          <>
            <p>Guárdalo en un lugar seguro. Lo necesitarás si pierdes el acceso a tu cuenta.</p>
            <code>{codigo}</code>
            <button className="btn primary" onClick={abrirTienda}>Ya lo guardé, continuar</button>
          </>
        ) : vista === "enviado" ? (
          <>
            <p>Si ese correo tiene una cuenta, te llegará un enlace para elegir una contraseña nueva. Vence en 30 minutos.</p>
            <button className="btn primary" onClick={() => ir("login")}>Volver a entrar</button>
          </>
        ) : (
          <form key={vista} onSubmit={alEnviar}>
            {vista === "register" && <label>Nombre<input name="name" autoComplete="name" maxLength="80" required /></label>}
            {!["password", "reset"].includes(vista) && <label>Correo electrónico<input type="email" name="email" autoComplete="username" required /></label>}
            {vista === "recover" && <label>Código de recuperación<input name="code" required autoComplete="off" /></label>}
            {vista !== "forgot" && <label>{vista === "password" ? "Contraseña actual" : ["recover", "reset"].includes(vista) ? "Nueva contraseña" : "Contraseña"}<input name="password" type="password" minLength={nueva ? 12 : 1} maxLength="256" autoComplete={nueva ? "new-password" : "current-password"} required /></label>}
            {vista === "password" && <label>Nueva contraseña<input name="newPassword" type="password" minLength="12" maxLength="256" autoComplete="new-password" required /></label>}
            {(nueva || vista === "password") && <small>Usa al menos 12 caracteres.{vista === "password" && " Al cambiarla se cierran tus otras sesiones."}</small>}
            <button className="btn primary" disabled={ocupado}>{ocupado ? "Un momento…" : BOTONES[vista]}</button>
            {vista === "login" ? <><button type="button" onClick={() => ir("forgot")}>Olvidé mi contraseña</button><p className="authMensaje">¿Aún no tienes cuenta? <BotonMensaje className="inlineLink" /></p></> : vista === "password" ? <a className="btn" href="./tienda.html#negocio">Volver a mi tienda</a> : <>{vista === "forgot" && <button type="button" onClick={() => ir("recover")}>Usar mi código de recuperación</button>}<button type="button" onClick={() => ir("login")}>Volver</button></>}
          </form>
        )}
        {vista === "login" && <nav className="storeDemoLinks" aria-label="Tiendas de ejemplo"><small>Prueba con datos de ejemplo</small><a href="./tienda.html?demo=ropa">Tienda de ropa</a><a href="./tienda.html?demo=comida">Negocio de comida</a></nav>}
      </section>
    </main>
  );
}
