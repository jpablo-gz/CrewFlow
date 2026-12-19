import { useEffect, useState } from "react";
import { Wallet } from "lucide-react";
import { CAMPO_NUMERO, Modal } from "../components/sales/common.jsx";
import { dinero, diaCorto, hora, plural } from "./comun.jsx";

const aPesos = (form, campo) => Number(new FormData(form).get(campo)) || 0;
const Fila = ({ t, n, signo = "", clase }) => <div className={clase}><dt>{t}</dt><dd>{n < 0 ? "−" : signo}{dinero(Math.abs(n))}</dd></div>;
const desde = (t) => `${diaCorto(t.abierta)}, ${hora(t.abierta)}`;

/** Botón y ventanas de la caja: abrir, anotar entradas o salidas y hacer el corte. */
export function BotonCaja({ estado, fuente, hacer, dueno }) {
  // Se fija al abrir: al cerrar la caja el turno desaparece del estado y aún falta mostrar el resultado.
  const [abierto, setAbierto] = useState("");
  const { turnos, turnoAjeno } = estado;
  const mio = turnos.find((t) => t.cuenta === estado.usuario.id);
  const hay = dueno ? turnos.length > 0 : !!mio;
  return (
    <>
      <button type="button" className={`btn ${hay ? "primary" : "ghost"}`} onClick={() => setAbierto(hay ? "corte" : "abrir")}><Wallet size={16} />{hay ? "Hacer corte" : "Abrir caja"}</button>
      {abierto && (abierto === "corte" ? <Corte turnos={turnos} mio={mio} estado={estado} fuente={fuente} hacer={hacer} dueno={dueno} onClose={() => setAbierto("")} />
        : <Abrir ajeno={turnoAjeno} fuente={fuente} hacer={hacer} onClose={() => setAbierto("")} />)}
    </>
  );
}

function Abrir({ ajeno, fuente, hacer, onClose }) {
  const [id] = useState(() => crypto.randomUUID());
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e) => {
    e.preventDefault();
    const fondo = aPesos(e.currentTarget, "fondo");
    setOcupado(true);
    if (await hacer(() => fuente.abrirCaja({ id, fondo }), "Caja abierta.")) return onClose();
    setOcupado(false);
  };
  return (
    <Modal title="Abrir caja" onClose={onClose}>
      <form className="svForm" onSubmit={enviar}>
        <p className="muted tdSinMargen">{ajeno ? `${ajeno} ya tiene una caja abierta y tus cobros cuentan ahí. Abre la tuya solo si usas otro cajón.` : "Cuenta el dinero con el que empiezas. Al final del día sabrás si la caja cuadra."}</p>
        <label className="formField"><span>Dinero para dar cambio</span><input {...CAMPO_NUMERO} name="fondo" required autoFocus placeholder="500" /></label>
        <div className="svPie"><button className="btn primary lg" disabled={ocupado}>Abrir caja</button></div>
      </form>
    </Modal>
  );
}

function Corte({ turnos, mio, estado, fuente, hacer, dueno, onClose }) {
  const [elegido, setElegido] = useState(() => (mio ?? turnos[0]).id);
  const [anotar, setAnotar] = useState("");
  const [contado, setContado] = useState("");
  const [cerrado, setCerrado] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const t = turnos.find((x) => x.id === elegido);
  if (cerrado) return <Resultado t={cerrado} onClose={onClose} />;
  if (!t) return null;
  const cerrar = async (e) => {
    e.preventDefault();
    const nota = String(new FormData(e.currentTarget).get("nota") ?? "");
    setOcupado(true);
    const r = await hacer(async () => setCerrado(await fuente.cerrarCaja(t.id, { contado: Number(contado), nota })));
    if (!r) setOcupado(false);
  };
  const diferencia = dueno && contado !== "" ? Math.round(Number(contado) * 100) - t.resumen.esperado : null;
  if (anotar) return <Anotar tipo={anotar} turno={t} fuente={fuente} hacer={hacer} onClose={() => setAnotar("")} />;
  return (
    <Modal title="Corte de caja" onClose={onClose}>
      <form className="svForm" onSubmit={cerrar}>
        {turnos.length > 1 && <label className="formField"><span>Caja de</span><select value={elegido} onChange={(e) => { setElegido(e.target.value); setContado(""); }}>{turnos.map((x) => <option key={x.id} value={x.id}>{x.cajero}</option>)}</select></label>}
        <p className="muted tdSinMargen">{turnos.length === 1 && dueno ? `Caja de ${t.cajero}, a` : "A"}bierta {desde(t).replace(/^Hoy, /, "hoy a las ")}, con {plural(dueno ? t.resumen.ventas : t.ventas, "venta", "ventas")}.</p>
        {estado.pendientes > 0 && <p className="svAlerta">{plural(estado.pendientes, "venta espera", "ventas esperan")} internet. El corte se puede cerrar cuando se envíen.</p>}
        {dueno && (
          <dl className="svTotales">
            <Fila t="Fondo inicial" n={t.fondo} /><Fila t="Ventas en efectivo" n={t.resumen.efectivo} signo="+" />
            {t.resumen.devuelto > 0 && <Fila t="Devoluciones en efectivo" n={-t.resumen.devuelto} />}
            {t.resumen.entradas > 0 && <Fila t="Entradas" n={t.resumen.entradas} signo="+" />}
            {t.resumen.salidas > 0 && <Fila t="Salidas" n={-t.resumen.salidas} />}
            <Fila t="Debe haber" n={t.resumen.esperado} clase="total" />
          </dl>
        )}
        {t.efectivo.length > 0 && <details className="svOpcional"><summary>{plural(t.efectivo.length, "movimiento", "movimientos")} de efectivo</summary><ul className="tdLista">{t.efectivo.map((m, i) => <li key={i}><div><b>{m.motivo}</b><span>{hora(m.fecha)}</span></div><strong className={m.tipo === "entrada" ? "entra" : ""}>{m.tipo === "entrada" ? "+" : "−"}{dinero(m.monto)}</strong></li>)}</ul></details>}
        <div className="svChips"><button type="button" onClick={() => setAnotar("salida")}>Anotar una salida</button><button type="button" onClick={() => setAnotar("entrada")}>Anotar una entrada</button></div>
        <label className="formField"><span>¿Cuánto efectivo contaste?</span><input {...CAMPO_NUMERO} required value={contado} onChange={(e) => setContado(e.target.value)} /></label>
        {diferencia != null && <dl className="svTotales"><div className={diferencia ? "falta" : "vuelto"}><dt>{diferencia ? (diferencia > 0 ? "Sobran" : "Faltan") : "La caja cuadra"}</dt><dd>{dinero(Math.abs(diferencia))}</dd></div></dl>}
        <label className="formField"><span>Nota (opcional)</span><input name="nota" maxLength="200" /></label>
        <div className="svPie"><button className="btn primary lg" disabled={ocupado || estado.pendientes > 0}>{ocupado ? "Cerrando…" : "Cerrar caja"}</button></div>
      </form>
    </Modal>
  );
}

function Anotar({ tipo, turno, fuente, hacer, onClose }) {
  const [id] = useState(() => crypto.randomUUID());
  const [ocupado, setOcupado] = useState(false);
  const sale = tipo === "salida";
  const enviar = async (e) => {
    e.preventDefault();
    const datos = { id, tipo, monto: aPesos(e.currentTarget, "monto"), motivo: String(new FormData(e.currentTarget).get("motivo")) };
    setOcupado(true);
    if (await hacer(() => fuente.moverEfectivo(turno.id, datos), sale ? "Salida anotada." : "Entrada anotada.")) return onClose();
    setOcupado(false);
  };
  return (
    <Modal title={sale ? "Salida de efectivo" : "Entrada de efectivo"} onClose={onClose}>
      <form className="svForm" onSubmit={enviar}>
        <label className="formField"><span>¿Cuánto?</span><input {...CAMPO_NUMERO} name="monto" min="0.01" required autoFocus /></label>
        <label className="formField"><span>¿Para qué?</span><input name="motivo" required maxLength="120" placeholder={sale ? "Pago de garrafones" : "Cambio del banco"} /></label>
        <div className="svPie"><button className="btn primary lg" disabled={ocupado}>Guardar</button></div>
      </form>
    </Modal>
  );
}

function Resultado({ t, onClose }) {
  const d = t.contado - t.esperado;
  return (
    <Modal title="Caja cerrada" onClose={onClose}>
      <div className="svForm">
        <dl className="svTotales"><Fila t="Debía haber" n={t.esperado} /><Fila t="Contaste" n={t.contado} /><div className={d ? "falta" : "vuelto"}><dt>{d ? (d > 0 ? "Sobraron" : "Faltaron") : "La caja cuadra"}</dt><dd>{dinero(Math.abs(d))}</dd></div></dl>
        {(t.resumen.tarjeta > 0 || t.resumen.transferencia > 0) && <p className="svNota">Compara también con tu terminal y tu banco: {dinero(t.resumen.tarjeta)} con tarjeta y {dinero(t.resumen.transferencia)} por transferencia.</p>}
        <div className="svPie"><button type="button" className="btn primary lg" onClick={onClose}>Listo</button></div>
      </div>
    </Modal>
  );
}

/** Cortes anteriores, solo para el dueño. */
export function Cortes({ fuente, estado }) {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { fuente.cortes().then((l) => { setLista(l); setError(""); }).catch((e) => setError(e.message)); }, [estado.turnos]);
  return (
    <section className="card">
      <h2>Cortes de caja</h2>
      {error ? <p className="svNota">{error}</p> : !lista ? <p className="svNota">Cargando…</p> : lista.length ? (
        <ul className="tdLista">{lista.map((t) => {
          const d = t.contado - t.esperado;
          const tarde = t.resumen.esperado - t.esperado;
          return <li key={t.id}><div><b>{t.cajero}</b><span>{diaCorto(t.cerrada)}, {hora(t.abierta)} a {hora(t.cerrada)}, contó {dinero(t.contado)}{t.nota && `, ${t.nota}`}</span>{tarde !== 0 && <span>Después del corte llegaron {dinero(Math.abs(tarde))} {tarde > 0 ? "en ventas hechas sin internet" : "en devoluciones"}.</span>}</div><span className={`status ${d ? (d < 0 ? "error" : "waiting") : "done"}`}>{d ? `${d > 0 ? "Sobraron" : "Faltaron"} ${dinero(Math.abs(d))}` : "Cuadró"}</span></li>;
        })}</ul>
      ) : <p className="svNota">Aquí verás cada corte y si la caja cuadró.</p>}
    </section>
  );
}
