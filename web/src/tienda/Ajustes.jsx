import { useEffect, useState } from "react";
import { METODOS_TODOS } from "../../../src/importar.mjs";
import { PLANES } from "../../../src/planes.mjs";
import BotonMensaje from "../components/BotonMensaje.jsx";
import { ConfirmButton } from "../components/sales/common.jsx";
import { descargar, filasProductos, filasVentas } from "./datos.js";
import { diaLargo, dinero, Pagina, plural } from "./comun.jsx";

export default function Ajustes({ estado, fuente, hacer, avisar, demo }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [enlace, setEnlace] = useState("");
  const cargar = () => fuente.cuenta().then((d) => { setDatos(d); setError(""); }).catch((e) => setError(e.message));
  useEffect(() => void cargar(), []);
  const intentar = async (fn) => { try { await fn(); } catch (e) { avisar(e.message, "mal"); } };
  const copiar = (t) => intentar(async () => { await navigator.clipboard.writeText(t); avisar("Enlace copiado."); });
  const pct = datos && Math.round(datos.ia.usado * 100);
  return (
    <Pagina titulo="Tu negocio" sub={estado.actual.nombre}>
      {error && <p className="configNotice" role="alert">{error}</p>}
      {!datos && !error && <p className="muted" role="status">Cargando…</p>}
      {datos && (
        <>
          <section className="card">
            <div className="secHead"><h2>Quién usa la tienda</h2>{!enlace && <button type="button" className="btn ghost" onClick={() => intentar(async () => setEnlace(await fuente.invitar()))}>Invitar a un cajero</button>}</div>
            {enlace && <div className="tdInvitacion"><p>Envía este enlace a una sola persona. Vence en 7 días y sirve una vez.</p><code>{enlace}</code><button type="button" className="btn primary" onClick={() => copiar(enlace)}>Copiar enlace</button></div>}
            <ul className="tdLista">{datos.equipo.map((p) => (
              <li key={p.id}><div><b>{p.nombre}</b><span>{p.correo}</span></div><span className="status">{p.rol === "dueno" ? "Dueño" : "Cajero"}</span>{p.rol !== "dueno" && <ConfirmButton question="¿Quitar acceso?" onConfirm={() => intentar(async () => { await fuente.quitar(p.id); await cargar(); })}>Quitar</ConfirmButton>}</li>
            ))}</ul>
            <p className="svNota tdArriba">Un cajero cobra, hace su corte y ve sus ventas del día. No ve costos ni ganancias, y no cambia precios, aplica descuentos ni hace devoluciones.</p>
          </section>
          <Catalogo estado={estado} fuente={fuente} hacer={hacer} copiar={copiar} demo={demo} />
          <Plan estado={estado} fuente={fuente} hacer={hacer} intentar={intentar} demo={demo} />
          <div className="infoGrid">
            <section className="card">
              <div className="secHead"><h2>Uso de IA este mes</h2><b>{pct}%</b></div>
              <div className="bar active" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct} aria-label="Uso de IA"><span style={{ width: `${Math.max(3, pct)}%` }} /></div>
              <p className="tdArriba">{plural(datos.ia.llamadas, "consulta", "consultas")}. Al llegar al límite la IA se detiene y la caja sigue igual. No hay cargos extra.</p>
            </section>
            <Datos estado={estado} fuente={fuente} intentar={intentar} />
          </div>
        </>
      )}
      {!demo && <div className="tdCuenta"><button type="button" className="btn ghost" onClick={() => intentar(fuente.salir)}>Cerrar sesión</button><a className="inlineLink" href="./?vista=cuenta">Cambiar contraseña</a></div>}
    </Pagina>
  );
}

function Catalogo({ estado, fuente, hacer, copiar, demo }) {
  const p = estado.publico;
  const url = p && fuente.enlacePublico(p.codigo);
  const guardar = (telefono, activo, mensaje) => hacer(() => fuente.publicar({ telefono, activo }), mensaje);
  return (
    <section className="card">
      <div className="secHead"><h2>Pedidos por WhatsApp</h2>{p && <span className={`status ${p.activo ? "done" : ""}`}>{p.activo ? "Activo" : "Apagado"}</span>}</div>
      <p className="tdSinMargen">Comparte un enlace con tus productos. Tu cliente elige, te manda el pedido por WhatsApp y tú lo abres en la caja con un toque.</p>
      {p?.activo && <div className="tdInvitacion tdArriba"><code>{url}</code><div className="svChips"><button type="button" className="btn primary" onClick={() => copiar(url)}>Copiar enlace</button>{!demo && <a className="btn ghost" href={url} target="_blank" rel="noreferrer">Ver como cliente</a>}</div></div>}
      <form className="tdTelefono" onSubmit={(e) => { e.preventDefault(); void guardar(new FormData(e.currentTarget).get("telefono"), true, "Catálogo activo."); }}>
        <label className="formField"><span>WhatsApp que recibe los pedidos</span><input name="telefono" type="tel" inputMode="tel" required placeholder="10 dígitos" defaultValue={p?.telefono} /></label>
        <button className={`btn ${p?.activo ? "ghost" : "primary"}`}>{p?.activo ? "Cambiar número" : "Activar"}</button>
        {p?.activo && <button type="button" className="btn ghost" onClick={() => guardar(p.telefono, false, "Catálogo apagado.")}>Apagar</button>}
      </form>
      <p className="svNota tdArriba">Cualquiera con el enlace ve nombres, precios y si hay existencias. Nunca cantidades ni costos.</p>
    </section>
  );
}

function Plan({ estado, fuente, hacer, intentar, demo }) {
  const { acceso } = estado;
  const [elige, setElige] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  // Al volver de Mercado Pago se confirma el pago sin esperar el aviso.
  useEffect(() => { if (acceso.cobro && !["pagado", "cortesia"].includes(acceso.estado)) void intentar(async () => { await fuente.actualizarPlan(); if ((await fuente.cargar()).acceso.estado === "pagado") await hacer(async () => {}, "Pago confirmado. Gracias."); }); }, []);
  const pagar = async (plan, correo) => {
    setOcupado(true);
    await intentar(async () => {
      const r = await fuente.suscribir({ plan, correo });
      if (r.pagar) location.assign(r.pagar);
      else if (r.cambiado) await hacer(async () => {}, "Plan actualizado.");
    });
    setOcupado(false);
  };
  const activo = acceso.estado === "pagado";
  // Sin cobro en línea el plan se acuerda por mensaje: aquí no se sabe si ya pagó.
  const etiqueta = !acceso.cobro ? "Activo" : { prueba: "Prueba gratis", gracia: "Prueba terminada", vencido: "Prueba terminada", cortesia: "Cortesía", pagado: PLANES[acceso.plan]?.nombre, cancelado: "Cancelado" }[acceso.estado];
  return (
    <section className="card">
      <div className="secHead"><h2>Tu plan</h2><span className={`status ${activo || !acceso.cobro ? "done" : "active"}`}>{etiqueta}</span></div>
      <p className="tdSinMargen">{!acceso.cobro ? "Tu plan se ve directo con nosotros, por mensaje." : { prueba: `Durante la prueba no se cobra nada. Termina el ${diaLargo(acceso.hasta)}.`, gracia: `Puedes seguir cobrando hasta el ${diaLargo(acceso.limite)}.`, vencido: "Tus datos siguen aquí. Elige un plan para volver a cobrar.", cortesia: "Tienes acceso completo sin costo.", pagado: `Próximo cobro: ${diaLargo(acceso.hasta)}.`, cancelado: `Sigue activo hasta el ${diaLargo(acceso.hasta)}. No habrá más cobros.` }[acceso.estado]}</p>
      {acceso.estado !== "cortesia" && (
        <div className="tdPlanes">{Object.entries(PLANES).map(([id, p]) => {
          const suyo = activo && acceso.plan === id;
          return (
            <article key={id} className={suyo ? "on" : ""}>
              <b>{p.nombre}</b><strong>{dinero(p.precio * 100)}<small> al mes</small></strong><span>{p.incluye}</span>
              {acceso.cobro && !suyo && <button type="button" className="btn primary" disabled={ocupado} onClick={() => (activo ? void pagar(id, estado.usuario.email) : setElige(id))}>{activo ? "Cambiar a este" : "Elegir"}</button>}
            </article>
          );
        })}</div>
      )}
      {elige && (
        <form className="tdTelefono" onSubmit={(e) => { e.preventDefault(); void pagar(elige, new FormData(e.currentTarget).get("correo")); }}>
          <label className="formField"><span>Correo de tu cuenta de Mercado Pago</span><input name="correo" type="email" required autoFocus defaultValue={estado.usuario.email} /></label>
          <button className="btn primary" disabled={ocupado}>{ocupado ? "Abriendo…" : "Ir a pagar"}</button>
        </form>
      )}
      {!acceso.cobro && <div className="tdArriba"><BotonMensaje className="btn primary" mensaje={demo ? undefined : "Hola, tengo una duda sobre mi plan de CrewFlow."} /></div>}
      {acceso.cobro && activo && <div className="tdArriba"><ConfirmButton question="¿Cancelar tu plan?" onConfirm={() => hacer(() => fuente.cancelarPlan(), "Plan cancelado. No habrá más cobros.")}>Cancelar plan</ConfirmButton></div>}
    </section>
  );
}

function Datos({ estado, fuente, intentar }) {
  const [ocupado, setOcupado] = useState(false);
  const ventas = () => intentar(async () => {
    setOcupado(true);
    try {
      const todas = [];
      const hoy = new Date();
      // Por quincenas: cada consulta trae hasta 3,000 ventas.
      for (let i = 0; i < 24; i++) {
        const hasta = new Date(hoy - i * 15 * 86400000 + (i ? 0 : 60000));
        todas.push(...(await fuente.ventas(new Date(hoy - (i + 1) * 15 * 86400000).toISOString(), hasta.toISOString())).ventas);
      }
      descargar("ventas.csv", filasVentas(todas, METODOS_TODOS));
    } finally {
      setOcupado(false);
    }
  });
  return (
    <section className="card">
      <h2>Tus datos</h2>
      <p>Son tuyos. Descárgalos cuando quieras y ábrelos en Excel.</p>
      <div className="svChips tdArriba"><button type="button" className="btn ghost" onClick={() => descargar("productos.csv", filasProductos(estado.catalogo))}>Productos</button><button type="button" className="btn ghost" disabled={ocupado} onClick={ventas}>{ocupado ? "Preparando…" : "Ventas de 12 meses"}</button></div>
    </section>
  );
}
