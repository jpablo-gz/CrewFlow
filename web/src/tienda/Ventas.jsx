import { useEffect, useState } from "react";
import { ClipboardList, FileUp, Store } from "lucide-react";
import { METODOS_TODOS } from "../../../src/importar.mjs";
import { ConfirmButton, Modal } from "../components/sales/common.jsx";
import { BotonCaja, Cortes } from "./Corte.jsx";
import { Ticket } from "./Ticket.jsx";
import { cantidad, dinero, diaCorto, esHoy, hora, Pagina, plural, Segmentos } from "./comun.jsx";

export const Vistas = ({ vista }) => <Segmentos nombre="Vista de ventas" valor={vista} opciones={[["ventas", "Punto de venta", Store], ["historial", "Historial", ClipboardList]]} onChange={(v) => { location.hash = v; }} />;

const fechaCampo = (f) => { const d = new Date(f); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export default function Ventas({ estado, fuente, hacer, avisar, dueno, demo, vista, ir, periodo }) {
  // dias = 0: fechas elegidas, que se piden aparte porque la tienda solo carga 28 días.
  const [dias, setDias] = useState(periodo ? 0 : 1);
  const [rango, setRango] = useState(() => (periodo ? { desde: fechaCampo(periodo.desde), hasta: fechaCampo(periodo.hasta) } : { desde: fechaCampo(Date.now() - 30 * 86400000), hasta: fechaCampo(Date.now()) }));
  const [pedidas, setPedidas] = useState(null);
  useEffect(() => {
    if (dias || !rango.desde || !rango.hasta || rango.desde > rango.hasta) return;
    let vivo = true;
    const fin = new Date(`${rango.hasta}T00:00`);
    fin.setDate(fin.getDate() + 1);
    setPedidas(null);
    fuente.ventas(new Date(`${rango.desde}T00:00`).toISOString(), fin.toISOString()).then((r) => vivo && setPedidas(r)).catch((e) => { if (vivo) { setPedidas({ ventas: [] }); avisar(e.message, "mal"); } });
    return () => { vivo = false; };
  }, [dias, rango, estado]);
  const ventas = dias ? estado.ventas : pedidas?.ventas ?? [];
  const recortadas = dias ? dias === 28 && estado.recortadas : pedidas?.recortadas;
  const [ver, setVer] = useState(null);
  const [cuantas, setCuantas] = useState(30);
  const desde = dias ? new Date(new Date().setHours(0, 0, 0, 0) - (dias - 1) * 86400000).toISOString() : "";
  const lista = ventas.filter((v) => v.fecha >= desde);
  const validas = lista.filter((v) => !v.devuelta);
  const total = validas.reduce((a, v) => a + v.total, 0);
  const top = Object.values(validas.flatMap((v) => v.lineas).reduce((m, l) => { (m[l.nombre] ??= { nombre: l.nombre, n: 0 }).n += l.cantidad; return m; }, {})).sort((a, b) => b.n - a.n).slice(0, 4);
  return (
    <Pagina titulo={dueno ? "Ventas" : "Mis ventas"} acciones={<>{dueno && <button type="button" className="btn ghost" onClick={() => ir("importar")}><FileUp size={16} />Importar ventas</button>}<BotonCaja estado={estado} fuente={fuente} hacer={hacer} dueno={dueno} /></>}>
      {dueno && <Vistas vista={vista} />}
      {estado.atoradas?.length > 0 && (
        <section className="card tdDuda">
          <div><h2>{plural(estado.atoradas.length, "venta no se pudo enviar", "ventas no se pudieron enviar")}</h2><ul className="tdLista">{estado.atoradas.map((a) => <li key={a.id}><div><b>{a.error}</b><span>{diaCorto(a.fecha)}, {hora(a.fecha)}. Sigue guardada en este dispositivo.</span></div><ConfirmButton question="¿Borrar esta venta?" onConfirm={() => hacer(() => fuente.descartar(a.id), "Venta borrada de este dispositivo.")}>Borrar</ConfirmButton></li>)}</ul></div>
          <button type="button" className="btn primary" onClick={() => hacer(() => fuente.reintentar())}>Intentar de nuevo</button>
        </section>
      )}
      {estado.porRevisar?.length > 0 && (
        <section className="card">
          <h2>Revisa estas ventas sin internet</h2>
          <ul className="tdLista">{estado.porRevisar.map((r) => <li key={r.venta}><div><b>{r.motivo}</b><span>{diaCorto(r.fecha)}, {hora(r.fecha)}, {dinero(r.total)}</span></div><button type="button" className="svLink" onClick={() => hacer(() => fuente.revisada(r.venta))}>Entendido</button></li>)}</ul>
        </section>
      )}
      <section className="card">
        <div className="secHead"><h2>{dias === 1 ? "Ventas de hoy" : dias ? `Últimos ${dias} días` : "Ventas por fechas"}</h2>{dueno && <Segmentos nombre="Periodo" valor={dias} opciones={[[1, "Hoy"], [7, "7 días"], [28, "28 días"], [0, "Fechas"]]} onChange={(n) => { setDias(n); setCuantas(30); }} />}</div>
        {!dias && <div className="tdFechas"><label>Del<input type="date" value={rango.desde} max={rango.hasta} onChange={(e) => setRango({ ...rango, desde: e.target.value })} /></label><label>Al<input type="date" value={rango.hasta} min={rango.desde} onChange={(e) => setRango({ ...rango, hasta: e.target.value })} /></label></div>}
        {recortadas && <p className="svAlerta tdAviso">Hay más de 3,000 ventas en este periodo. Los totales muestran solo las más recientes: elige menos días.</p>}
        <div className="svKpis">
          <div><span>Total</span><b>{dinero(Math.round(total / 100) * 100)}</b></div>
          <div><span>Ventas</span><b>{validas.length.toLocaleString("es-MX")}</b></div>
          <div><span>Ticket promedio</span><b>{dinero(validas.length ? Math.round(total / validas.length / 100) * 100 : 0)}</b></div>
        </div>
        {validas.length > 0 && (
          <div className="svDos">
            <div><h3 className="sub">Por método</h3><ul className="svBarras">{Object.entries(METODOS_TODOS).filter(([k]) => k !== "otro" || validas.some((v) => v.metodo === k)).map(([k, t]) => { const s = validas.filter((v) => v.metodo === k).reduce((a, v) => a + v.total, 0); return <li key={k}><span>{t}</span><b>{dinero(s)}</b><i style={{ transform: `scaleX(${total ? s / total : 0})` }} /></li>; })}</ul></div>
            <div><h3 className="sub">Más vendidos</h3><ol className="svTop">{top.map((p) => <li key={p.nombre}><span>{p.nombre}</span><b>{cantidad(p.n)}</b></li>)}</ol></div>
          </div>
        )}
      </section>
      <section className="card">
        <h2>Detalle</h2>
        {lista.length ? (
          <ul className="tdLista tdVentas">{lista.slice(0, cuantas).map((v) => (
            <li key={v.id} className={v.devuelta ? "devuelta" : ""}><button type="button" onClick={() => setVer(v)}><div><b>{v.lineas.map((l) => `${cantidad(l.cantidad)}× ${l.nombre}`).join(", ")}</b><span>{esHoy(v.fecha) ? hora(v.fecha) : `${diaCorto(v.fecha)}, ${hora(v.fecha)}`}, {METODOS_TODOS[v.metodo].toLowerCase()}{dueno && v.cajero ? `, ${v.cajero}` : ""}</span></div>{v.origen === "archivo" && <span className="status">Archivo</span>}{v.pendiente && <span className="status waiting"><i />Por sincronizar</span>}{v.devuelta && <span className="status error">Devuelta</span>}<strong>{dinero(v.total)}</strong></button></li>
          ))}</ul>
        ) : <p className="svNota">{dias === 1 ? "Aún no hay ventas hoy." : !dias && !pedidas ? "Buscando ventas…" : "No hay ventas en estos días."}</p>}
        {lista.length > cuantas && <button type="button" className="btn ghost tdArriba" onClick={() => setCuantas(cuantas + 60)}>Ver más ventas</button>}
      </section>
      {dueno && <Cortes fuente={fuente} estado={estado} />}
      {ver && <Detalle v={ver} dueno={dueno} negocio={estado.actual.nombre} demo={demo} onClose={() => setVer(null)} onDevolver={async (motivo) => { if (await hacer(() => fuente.devolver(ver.id, motivo), "Devolución registrada. Las existencias ya regresaron.")) setVer(null); }} />}
    </Pagina>
  );
}

function Detalle({ v, dueno, negocio, demo, onDevolver, onClose }) {
  const [devolviendo, setDevolviendo] = useState(false);
  return (
    <Modal title={`Venta de ${dinero(v.total)}`} onClose={onClose}>
      <form className="svForm" onSubmit={(e) => { e.preventDefault(); devolviendo ? void onDevolver(new FormData(e.currentTarget).get("motivo")) : setDevolviendo(true); }}>
        <p className="muted tdSinMargen">{diaCorto(v.fecha)}, {hora(v.fecha)}, {METODOS_TODOS[v.metodo].toLowerCase()}{v.cajero && `, ${v.cajero}`}</p>
        <ul className="tdLista">{v.lineas.map((l, i) => <li key={i}><div><b>{cantidad(l.cantidad)}× {l.nombre}</b></div><strong>{dinero(l.importe)}</strong></li>)}{v.descuento > 0 && <li><div><b>Descuento</b></div><strong>−{dinero(v.descuento)}</strong></li>}</ul>
        {!devolviendo && !v.devuelta && <Ticket venta={v} negocio={negocio} demo={demo} />}
        {v.pendiente && <p className="svNota">Espera internet para enviarse. Después podrás devolverla.</p>}
        {dueno && v.costo > 0 && <p className="svNota">Ganancia antes de gastos: {dinero(v.total - v.costo)}</p>}
        {v.devuelta ? <p className="svAlerta">Devuelta {esHoy(v.devuelta) ? "hoy" : `el ${diaCorto(v.devuelta)}`}{v.motivo && `: ${v.motivo}`}</p> : !dueno ? <p className="svNota">Solo el dueño puede hacer devoluciones.</p> : devolviendo && <><label className="formField"><span>Motivo (opcional)</span><input name="motivo" maxLength="200" autoFocus /></label><p className="svNota">Todo el ticket vuelve al inventario. Si el producto ya no sirve, regístralo después como pérdida.</p></>}
        <div className="svPie">{dueno && !v.devuelta && !v.pendiente ? <button className={devolviendo ? "btn primary lg" : "btn ghost lg"}>{devolviendo ? `Devolver ${dinero(v.total)}` : "Hacer devolución"}</button> : <button type="button" className="btn ghost lg" onClick={onClose}>Cerrar</button>}</div>
      </form>
    </Modal>
  );
}
