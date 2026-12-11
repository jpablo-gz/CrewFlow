import { TrendingUp } from "lucide-react";
import { AgentTag, Page, PageHeader } from "../components/ui.jsx";
import { breakEven, productEconomics, cashFlowProjection } from "../../../src/finance.mjs";
import { href } from "../lib/router.js";

const money = (n, d = 0) => "$" + Number(n).toLocaleString("es-MX", { minimumFractionDigits: d, maximumFractionDigits: d });
const label = (k) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export default function Business({ profile, missions }) {
  const be = breakEven(profile);
  const econ = productEconomics(profile);
  const cash = cashFlowProjection(profile);
  const brownie = econ.find((e) => e.producto.startsWith("Brownie"));
  const holgura = ((be.ventas_mes_promedio - be.ventas_equilibrio_mes) / be.ventas_mes_promedio) * 100;
  const budgets = missions.filter((m) => m.plan?.presupuesto != null);

  return (
    <Page>
      <PageHeader
        title={<span className="titleWithIcon"><span className="bizIcon lg">☕</span>{profile.nombre}</span>}
        sub={<><span>{profile.tipo}</span><span className="sep">·</span><span>{profile.etapa}</span><span className="sep">·</span><span>{profile.ubicacion}</span></>}
      />
      <p className="note">Perfil de prueba. El Contratista comparte con cada especialista solo la parte que necesita.</p>

      <div className="infoGrid two">
        <section className="card">
          <h2>Objetivos</h2>
          <ul className="checks">{profile.objetivos.map((o) => <li key={o}>{o}</li>)}</ul>
          <h3 className="sub">Restricciones</h3>
          <ul className="checks warn">{profile.restricciones.map((o) => <li key={o}>{o}</li>)}</ul>
        </section>

        <section className="card">
          <h2>Presupuesto y caja</h2>
          <div className="kpis">
            <div><span className="muted">Caja disponible</span><b>{money(profile.finanzas.caja_disponible)}</b></div>
            <div><span className="muted">Ventas del mes</span><b>{money(be.ventas_mes_promedio)}</b></div>
            <div><span className="muted">Punto de equilibrio</span><b>{money(be.ventas_equilibrio_mes)}</b></div>
            <div><span className="muted">Utilidad estimada</span><b>{money(be.utilidad_operativa_estimada_mes)}</b></div>
          </div>
          <div className="meter" role="img" aria-label={`Ventas ${Math.round(holgura)}% por encima del punto de equilibrio`}>
            <span style={{ width: `${(be.ventas_equilibrio_mes / be.ventas_mes_promedio) * 100}%` }} />
          </div>
          <p className="foot"><TrendingUp size={13} /> {Math.round(holgura)}% por encima del punto de equilibrio · margen de contribución {be.margen_contribucion_ponderado_pct}%</p>
        </section>
      </div>

      <div className="infoGrid two">
        <section className="card">
          <h2>Gastos fijos mensuales</h2>
          <table className="table">
            <tbody>
              {Object.entries(profile.finanzas.gastos_fijos_mes).map(([k, v]) => <tr key={k}><td>{label(k)}</td><td className="num">{money(v)}</td></tr>)}
              <tr className="total"><td>Total</td><td className="num">{money(be.gastos_fijos_mes)}</td></tr>
            </tbody>
          </table>
        </section>
        <section className="card">
          <h2>Caja proyectada · 4 semanas</h2>
          <table className="table">
            <thead><tr><th>Semana</th><th className="num">Flujo neto</th><th className="num">Caja final</th></tr></thead>
            <tbody>{cash.map((c) => <tr key={c.semana}><td>{c.semana}</td><td className="num">{money(c.flujo_neto)}</td><td className="num">{money(c.caja_final)}</td></tr>)}</tbody>
          </table>
          {budgets.length > 0 && (
            <>
              <h3 className="sub">Presupuestos de misiones</h3>
              <ul className="plain">
                {budgets.map((m) => <li key={m.id}><a href={href(`/misiones/${m.id}`)}>{m.need}</a><b>{money(m.plan.presupuesto, 2)}</b></li>)}
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="card">
        <div className="secHead"><h2>Productos y márgenes</h2><AgentTag id="analista_financiero" small name="Calculado por Finanzas" /></div>
        <div className="tableWrap">
          <table className="table">
            <thead><tr><th>Producto</th><th className="num">Precio</th><th className="num">Costo variable</th><th className="num">Contribución</th><th className="num">Margen</th><th className="num">Ventas/sem</th></tr></thead>
            <tbody>{econ.map((e) => <tr key={e.producto}><td>{e.producto}</td><td className="num">{money(e.precio)}</td><td className="num">{money(e.costo_variable, 2)}</td><td className="num">{money(e.contribucion_unitaria, 2)}</td><td className="num">{e.margen_contribucion_pct}%</td><td className="num">{e.ventas_semana}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="foot">Ejemplo: el brownie deja {money(brownie.contribucion_unitaria, 2)} por pieza ({brownie.margen_contribucion_pct}%).</p>
      </section>

      <div className="infoGrid two">
        <section className="card">
          <h2>Clientes</h2>
          <p>{profile.clientes.perfil}</p>
          <div className="kpis three">
            <div><span className="muted">Ticket promedio</span><b>{money(profile.clientes.ticket_promedio)}</b></div>
            <div><span className="muted">Clientes por día</span><b>{profile.clientes.clientes_dia}</b></div>
            <div><span className="muted">Comisión tarjeta</span><b>{profile.finanzas.comision_tarjeta_pct}%</b></div>
          </div>
          <h3 className="sub">Canales</h3>
          <ul className="checks">{profile.clientes.canales_actuales.map((c) => <li key={c}>{c}</li>)}</ul>
          <h3 className="sub">Lo que dicen</h3>
          <ul className="quotes">{profile.clientes.comentarios_frecuentes.map((c) => <li key={c}>“{c}”</li>)}</ul>
        </section>
        <section className="card">
          <h2>Operación</h2>
          <p>{profile.operaciones.horario} · horneado de hasta {profile.operaciones.capacidad_horneado_brownies_dia} brownies al día</p>
          <table className="table">
            <thead><tr><th>Insumo</th><th>Existencia</th><th>Consumo/sem</th></tr></thead>
            <tbody>{profile.operaciones.inventario.map((i) => <tr key={i.insumo}><td>{i.insumo}</td><td>{i.existencia}</td><td>{i.consumo_semana}</td></tr>)}</tbody>
          </table>
          <h3 className="sub">Personal</h3>
          <ul className="checks">{profile.operaciones.personal.map((p) => <li key={p.rol}>{p.rol} · {p.turnos}</li>)}</ul>
          <h3 className="sub">Competencia</h3>
          <ul className="checks">{profile.competidores_conocidos.map((c) => <li key={c}>{c}</li>)}</ul>
        </section>
      </div>
    </Page>
  );
}
