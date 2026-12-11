import { useState } from "react";
import { LayoutGroup, motion } from "motion/react";
import { ArrowRight, CalendarDays, MessageCircle, Plus, Store, Truck, Undo2 } from "lucide-react";
import { Empty } from "../ui.jsx";
import { abierto, atrasado, CANALES, crearPedido, dia, dinero, enlaceWhatsApp, ESTADOS, faltantes, FLUJO, leerFecha, listaItems, marcarPagado, moverPedido, totales } from "../../lib/sales.js";
import { CAMPO_NUMERO, ConfirmButton, Lineas, Modal, ProductGrid, useLineas, VentaLibre } from "./common.jsx";

const AVANZAR = { nuevo: "Preparar", preparando: "Marcar listo", listo: "Entregar" };

function cuando(prometido, now) {
  const fecha = leerFecha(prometido);
  const dias = Math.round((fecha - leerFecha(dia(now))) / 864e5);
  if (dias < 0) return dias === -1 ? "Atrasado 1 día" : `Atrasado ${-dias} días`;
  if (dias < 2) return ["Hoy", "Mañana"][dias];
  return fecha.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
}

function Pedido({ p, profile, now, apply }) {
  const mover = (estado) => apply((s, perfil) => moverPedido(s, perfil, p.id, estado), () => ({ agente_id: "planificador_operaciones", texto: `Pedido #${p.folio}: ${ESTADOS[estado].toLowerCase()}` }));
  const paso = FLUJO.indexOf(p.estado);
  const tarde = atrasado(p, now);
  const wa = enlaceWhatsApp(p, profile);
  const quien = p.cliente || `Pedido #${p.folio}`;
  return (
    <motion.article layout="position" layoutId={p.id} className={`svPedido ${tarde ? "tarde" : ""}`} aria-label={`Pedido ${p.folio}${p.cliente ? ` de ${p.cliente}` : ""}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
      <header>
        <b>{quien}</b>
        <span className="muted">{p.cliente && `#${p.folio} · `}Canal: {p.canal}</span>
      </header>
      <ul className="svItems">{p.items.map((i, n) => <li key={n}><b>{i.cantidad}×</b> {i.nombre}</li>)}</ul>
      <p className="svDatos">
        {p.prometido && abierto(p) && <span className={tarde ? "malo" : ""}><CalendarDays size={14} aria-hidden="true" />{cuando(p.prometido, now)}</span>}
        {p.entrega === "envio" ? <span><Truck size={14} aria-hidden="true" />{p.direccion || "Envío"}</span> : <span><Store size={14} aria-hidden="true" />Recoge en el negocio</span>}
      </p>
      {p.notas && <p className="svNotas">{p.notas}</p>}
      <div className="svPago">
        <b>{dinero(p.total, profile.moneda)}</b>
        {p.estado !== "cancelado" && (
          <button type="button" className={`svPagado ${p.pagado ? "on" : ""}`} onClick={() => apply((s, perfil) => marcarPagado(s, perfil, p.id, !p.pagado), () => ({ agente_id: "planificador_operaciones", texto: `Pedido #${p.folio}: ${p.pagado ? "por cobrar" : "pagado"}` }))} aria-label={`${p.pagado ? "Pagado. Marcar por cobrar" : "Por cobrar. Marcar pagado"}: ${quien}`}>
            {p.pagado ? "Pagado" : "Por cobrar"}
          </button>
        )}
      </div>
      <footer>
        {AVANZAR[p.estado] && <button type="button" className="btn primary" onClick={() => mover(FLUJO[paso + 1])} aria-label={`${AVANZAR[p.estado]}: ${quien}`}>{AVANZAR[p.estado]} <ArrowRight size={15} /></button>}
        {wa && <a className="btn ghost" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Avisar a ${quien} por WhatsApp`}><MessageCircle size={15} /> Avisar</a>}
        {paso > 0 && <button type="button" className="svIcon" onClick={() => mover(FLUJO[paso - 1])} aria-label={`Regresar a ${ESTADOS[FLUJO[paso - 1]]}: ${quien}`} title={`Regresar a ${ESTADOS[FLUJO[paso - 1]]}`}><Undo2 size={16} /></button>}
        {abierto(p) && <ConfirmButton question="¿Cancelar?" onConfirm={() => mover("cancelado")} aria-label={`Cancelar pedido de ${quien}`}>Cancelar</ConfirmButton>}
      </footer>
    </motion.article>
  );
}

export default function Orders({ profile, sales, now, apply, onEdit, onSaveProduct }) {
  const [tab, setTab] = useState("nuevo");
  const [alta, setAlta] = useState(false);
  const deEstado = (estado) => sales.pedidos.filter((p) => p.estado === estado);
  // Lo abierto, por urgencia; de lo cerrado, solo lo más reciente.
  const ordenar = (estado, lista) =>
    abierto({ estado })
      ? lista.sort((a, b) => (a.prometido || "9999").localeCompare(b.prometido || "9999") || a.folio - b.folio)
      : lista.reverse().slice(0, 12);
  const columnas = Object.keys(ESTADOS)
    .map((estado) => ({ estado, lista: deEstado(estado) }))
    .filter(({ estado, lista }) => estado !== "cancelado" || lista.length);
  return (
    <>
      <div className="svHerramientas">
        <button type="button" className="btn primary" onClick={() => setAlta(true)}><Plus size={16} /> Nuevo pedido</button>
      </div>
      {!sales.pedidos.length ? (
        <Empty title="Aún no hay pedidos" agent="planificador_operaciones">
          Registra el primero que te llegue por WhatsApp, Instagram o tu tienda. Solo necesitas qué te pidieron.
        </Empty>
      ) : (
        <>
          <div className="svTabs" role="group" aria-label="Estado de los pedidos">
            {columnas.map(({ estado, lista }) => <button type="button" key={estado} className={tab === estado ? "on" : ""} aria-pressed={tab === estado} onClick={() => setTab(estado)}>{ESTADOS[estado]} <b>{lista.length}</b></button>)}
          </div>
          <LayoutGroup>
            <div className="svTablero">
              {columnas.filter(({ estado }) => estado === tab).map(({ estado, lista }) => (
                <section key={estado} className={`svColumna ${estado} ${tab === estado ? "ver" : ""}`} aria-label={ESTADOS[estado]}>
                  <h2>{ESTADOS[estado]} <span>{lista.length}</span></h2>
                  {lista.length ? ordenar(estado, [...lista]).map((p) => <Pedido key={p.id} p={p} profile={profile} now={now} apply={apply} />) : <p className="svVacia">{estado === "nuevo" ? "Todo atendido" : "Sin pedidos"}</p>}
                </section>
              ))}
            </div>
          </LayoutGroup>
        </>
      )}
      {alta && (
        <AltaPedido profile={profile} canal={sales.pedidos.at(-1)?.canal || CANALES[0]} onEdit={onEdit} onSaveProduct={onSaveProduct} onClose={() => setAlta(false)}
          onCreate={(datos) => {
            const r = apply((s, p) => crearPedido(s, p, datos), ({ pedido }) => ({ agente_id: "planificador_operaciones", texto: `Pedido nuevo #${pedido.folio}: ${listaItems(pedido.items)} por ${dinero(pedido.total, profile.moneda)}` }));
            if (!r) return false;
            setTab("nuevo");
            setAlta(false);
            return true;
          }} />
      )}
    </>
  );
}

function AltaPedido({ profile, canal, onCreate, onClose, onEdit, onSaveProduct }) {
  const { moneda, productos } = profile;
  const { items, agregar, cambiar } = useLineas(productos);
  const [f, setF] = useState({ cliente: "", telefono: "", canal, entrega: "recoger", direccion: "", envio: "", prometido: "", notas: "", pagado: false });
  const [error, setError] = useState("");
  const poner = (key) => (e) => setF({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const t = totales(items, moneda, { envio: f.entrega === "envio" ? f.envio : 0 });
  const crear = (e) => {
    e.preventDefault();
    if (items.length && !onCreate({ ...f, envio: Number(f.envio) || 0, items })) setError("No se pudo guardar el pedido. Revisa el espacio del navegador.");
  };
  return (
    <Modal title="Nuevo pedido" onClose={onClose}>
      <form className="svForm" onSubmit={crear}>
        <h3 className="sub">¿Qué te pidieron?</h3>
        <ProductGrid productos={productos} moneda={moneda} items={items} onPick={agregar} onEdit={onEdit} />
        <VentaLibre onAdd={agregar} onSaveProduct={onSaveProduct} />
        {items.length > 0 && <Lineas items={items} cambiar={cambiar} moneda={moneda} />}
        <h3 className="sub">¿Quién?</h3>
        <div className="svDos">
          <label className="formField"><span>Cliente</span><input value={f.cliente} onChange={poner("cliente")} maxLength={200} autoComplete="off" placeholder="Opcional" /></label>
          <label className="formField"><span>Teléfono</span><input type="tel" value={f.telefono} onChange={poner("telefono")} maxLength={40} autoComplete="off" placeholder="Para avisarle por WhatsApp" /></label>
        </div>
        <div className="svChips" role="radiogroup" aria-label="Canal">
          {CANALES.map((c) => <label key={c} className={f.canal === c ? "on" : ""}><input type="radio" name="sv-canal" value={c} checked={f.canal === c} onChange={poner("canal")} />{c}</label>)}
        </div>
        <label className="svCheck"><input type="checkbox" checked={f.pagado} onChange={poner("pagado")} /> Ya está pagado</label>
        <details className="svOpcional">
          <summary>Entrega, fecha y notas</summary>
          <div className="svChips" role="radiogroup" aria-label="Entrega">
            {[["recoger", "Recoge"], ["envio", "Envío"]].map(([id, label]) => <label key={id} className={f.entrega === id ? "on" : ""}><input type="radio" name="sv-entrega" value={id} checked={f.entrega === id} onChange={poner("entrega")} />{label}</label>)}
          </div>
          {f.entrega === "envio" && (
            <div className="svDos">
              <label className="formField"><span>Dirección</span><input value={f.direccion} onChange={poner("direccion")} maxLength={500} autoComplete="off" /></label>
              <label className="formField"><span>Costo de envío</span><input {...CAMPO_NUMERO} value={f.envio} onChange={poner("envio")} /></label>
            </div>
          )}
          <div className="svDos">
            <label className="formField"><span>Fecha prometida</span><input type="date" value={f.prometido} onChange={poner("prometido")} /></label>
            <label className="formField"><span>Notas</span><input value={f.notas} onChange={poner("notas")} maxLength={1000} /></label>
          </div>
        </details>
        {faltantes(items, productos).length > 0 && <p className="svAlerta" role="status">No alcanzan las existencias. Puedes crear el pedido de todos modos.</p>}
        {error && <p className="svAlerta" role="alert">{error}</p>}
        <div className="svPie">
          <button className="btn primary lg" type="submit" disabled={!items.length}>Crear pedido{items.length ? ` · ${dinero(t.total, moneda)}` : ""}</button>
        </div>
      </form>
    </Modal>
  );
}
