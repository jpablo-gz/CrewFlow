import { useState } from "react";

// Primer ingreso: aceptar una invitación, copiar lo que ya había o empezar de cero.
export default function Inicio({ fuente, estado, onListo }) {
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const codigo = fuente.invitacion();
  const hacer = (accion) => async (e) => {
    e?.preventDefault();
    const datos = e?.currentTarget?.tagName === "FORM" ? Object.fromEntries(new FormData(e.currentTarget)) : {};
    setOcupado(true);
    setError("");
    try {
      await accion(datos);
      await onListo();
    } catch (err) {
      setError(err.message);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <main className="authPage">
      <section className="authCard">
        <div className="authBrand"><img src="./crewflow-mascot.webp" alt="" />CrewFlow</div>
        <h1>{codigo ? "Te invitaron a una tienda" : "Abre tu tienda"}</h1>
        {error && <p role="alert">{error}</p>}
        {codigo ? (
          <>
            <p>Vas a entrar como cajero con la cuenta {estado.usuario.email}. Podrás cobrar y ver tus ventas.</p>
            <button className="btn primary" disabled={ocupado} onClick={hacer(() => fuente.unirse(codigo))}>Entrar a la tienda</button>
          </>
        ) : (
          <>
            {estado.anterior && (
              <>
                <p>Ya tienes <b>{estado.anterior.nombre}</b> en CrewFlow, con {estado.anterior.productos} productos y {estado.anterior.ventas} ventas de mostrador.</p>
                <button className="btn primary" disabled={ocupado} onClick={hacer(() => fuente.copiar())}>Traer mis datos</button>
                <small>Copiamos tus productos, insumos y ventas de mostrador. Los pedidos en línea no se incluyen.</small>
              </>
            )}
            <form onSubmit={hacer(({ nombre }) => fuente.crear(nombre))}>
              <label>Nombre del negocio<input name="nombre" required maxLength="120" /></label>
              <button className={estado.anterior ? "btn" : "btn primary"} disabled={ocupado}>Empezar sin datos</button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
