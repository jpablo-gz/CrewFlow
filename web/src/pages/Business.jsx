import { useState } from "react";
import { Page, PageHeader } from "../components/ui.jsx";
import { emptyBusiness } from "../lib/profile.js";
import { inventoryMovement } from "../../../src/finance.mjs";

const lines = (value) => value.split("\n");
const numeric = (value) => (value === "" ? null : Number(value));
function Field({ label, value, onChange, type = "text" }) {
  return (
    <label className="formField">
      <span>{label}</span>
      <input
        type={type}
        min={type === "number" ? 0 : undefined}
        step={type === "number" ? "any" : undefined}
        value={value ?? ""}
        onChange={(e) =>
          onChange(type === "number" ? numeric(e.target.value) : e.target.value)
        }
      />
    </label>
  );
}
function SelectField({ label, value, options, onChange }) {
  const [custom, setCustom] = useState(
    Boolean(value) && !options.includes(value),
  );
  return (
    <div className="selectField">
      <label className="formField">
        <span>{label}</span>
        <select
          value={custom ? "__custom__" : value || ""}
          onChange={(event) => {
            const next = event.target.value;
            setCustom(next === "__custom__");
            if (next !== "__custom__") onChange(next);
          }}
        >
          <option value="">Sin definir</option>
          {options.map((option) => (
            <option value={option} key={option}>
              {option}
            </option>
          ))}
          <option value="__custom__">Especificar otro</option>
        </select>
      </label>
      {custom && (
        <Field
          label={`${label} personalizado`}
          value={value}
          onChange={onChange}
        />
      )}
    </div>
  );
}
const PROFILE_OPTIONS = {
  tipo: [
    "Comercio",
    "Servicios profesionales",
    "Alimentos y bebidas",
    "Salud y bienestar",
    "Educación",
    "Tecnología",
    "Manufactura",
    "Construcción",
    "Turismo y hospitalidad",
    "Servicios creativos",
  ],
  etapa: [
    "Idea",
    "Validación",
    "Inicio de operaciones",
    "En crecimiento",
    "Consolidado",
  ],
  moneda: [
    "MXN",
    "USD",
    "EUR",
    "COP",
    "ARS",
    "CLP",
    "PEN",
    "BRL",
    "GBP",
    "CAD",
  ],
};

function Notes({ label, value, onChange }) {
  return (
    <label className="formField">
      <span>{label}</span>
      <textarea
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export default function Business({ profile, onSave, onboarding = false }) {
  const [form, setForm] = useState(() =>
    structuredClone(profile || emptyBusiness()),
  );
  const [feedback, setFeedback] = useState("");
  const set = (key, value) => setForm((p) => ({ ...p, [key]: value }));
  const nested = (key, field, value) =>
    setForm((p) => ({ ...p, [key]: { ...p[key], [field]: value } }));
  const updateRow = (key, index, field, value) =>
    set(
      key,
      form[key].map((row, i) =>
        i === index ? { ...row, [field]: value } : row,
      ),
    );
  const save = (event) => {
    event.preventDefault();
    try {
      onSave(form);
      setFeedback("Perfil guardado.");
    } catch (error) {
      setFeedback(
        "No se pudo guardar. Revisa los campos y el almacenamiento del navegador.",
      );
    }
  };
  const rows = (key, fields, create, label) => (
    <section className="card">
      <div className="secHead">
        <h2>{label}</h2>
        <button
          className="btn ghost"
          type="button"
          onClick={() => set(key, [...form[key], create()])}
        >
          Agregar
        </button>
      </div>
      {form[key].map((row, index) => (
        <div className="formRows" key={index}>
          {fields.map(([field, label, type]) => (
            <Field
              key={field}
              label={label}
              type={type}
              value={row[field]}
              onChange={(value) => updateRow(key, index, field, value)}
            />
          ))}
          <button
            className="btn ghost"
            type="button"
            onClick={() =>
              set(
                key,
                form[key].filter((_, i) => i !== index),
              )
            }
          >
            Quitar
          </button>
        </div>
      ))}
    </section>
  );
  return (
    <Page>
      <PageHeader
        title={onboarding ? "Conozcamos tu negocio" : "Tu negocio"}
        sub="Completa lo que sepas. Puedes dejar campos vacíos y editarlos después."
      />
      <form className="businessForm" onSubmit={save}>
        <section className="card">
          <h2>Lo esencial</h2>
          <div className="formGrid">
            {[
              ["nombre", "Nombre"],
              ["tipo", "Sector o actividad"],
              ["etapa", "Etapa del negocio"],
              ["ubicacion", "Ubicación o mercado"],
              ["moneda", "Moneda (por ejemplo, MXN o EUR)"],
            ].map(([key, label]) =>
              PROFILE_OPTIONS[key] ? (
                <SelectField
                  key={key}
                  label={label}
                  value={form[key]}
                  options={PROFILE_OPTIONS[key]}
                  onChange={(value) => set(key, value)}
                />
              ) : (
                <Field
                  key={key}
                  label={label}
                  value={form[key]}
                  onChange={(value) => set(key, value)}
                />
              ),
            )}
          </div>
          <Notes
            label="Clientes y necesidades"
            value={form.clientes.perfil}
            onChange={(v) => nested("clientes", "perfil", v)}
          />
          <Notes
            label="Objetivos, uno por línea"
            value={form.objetivos.join("\n")}
            onChange={(v) => set("objetivos", lines(v))}
          />
          <Notes
            label="Recursos disponibles"
            value={form.recursos}
            onChange={(v) => set("recursos", v)}
          />
          <Notes
            label="Límites y restricciones, uno por línea"
            value={form.restricciones.join("\n")}
            onChange={(v) => set("restricciones", lines(v))}
          />
          <Notes
            label="Canales de venta, uno por línea"
            value={form.clientes.canales_actuales.join("\n")}
            onChange={(v) => nested("clientes", "canales_actuales", lines(v))}
          />
        </section>
        <details>
          <summary>Agregar datos para análisis y operaciones</summary>
          {rows(
            "productos",
            [
              ["nombre", "Producto o servicio"],
              ["precio", "Precio", "number"],
              ["costo_ingredientes", "Costo variable directo", "number"],
              ["empaque", "Empaque u otros costos unitarios", "number"],
              ["ventas_semana", "Unidades por semana", "number"],
            ],
            () => ({
              id: crypto.randomUUID(),
              nombre: "",
              precio: null,
              costo_ingredientes: null,
              empaque: null,
              ventas_semana: null,
            }),
            "Productos y servicios",
          )}
          <section className="card">
            <h2>Finanzas</h2>
            <div className="formGrid">
              {[
                ["caja_disponible", "Caja disponible"],
                ["ventas_mes_promedio", "Ventas mensuales promedio"],
                ["comision_tarjeta_pct", "Comisión de cobro (%)"],
              ].map(([key, label]) => (
                <Field
                  key={key}
                  label={label}
                  type="number"
                  value={form.finanzas[key]}
                  onChange={(v) => nested("finanzas", key, v)}
                />
              ))}
              <Field
                label="Gastos fijos mensuales totales"
                type="number"
                value={
                  form.finanzas.gastos_fijos_mes
                    ? Object.values(form.finanzas.gastos_fijos_mes).reduce(
                        (a, b) => a + b,
                        0,
                      )
                    : null
                }
                onChange={(v) =>
                  nested(
                    "finanzas",
                    "gastos_fijos_mes",
                    v == null ? null : { total: v },
                  )
                }
              />
            </div>
          </section>
          {rows(
            "historial_semanal",
            [
              ["semana", "Semana (fecha de inicio)"],
              ["ventas", "Ventas", "number"],
              ["unidades", "Unidades vendidas", "number"],
            ],
            () => ({ semana: "", ventas: null, unidades: null }),
            "Historial semanal en orden cronológico",
          )}
          <section className="card">
            <h2>Operación e inventario</h2>
            <Field
              label="Horario"
              value={form.operaciones.horario}
              onChange={(v) => nested("operaciones", "horario", v)}
            />
            <Field
              label="Capacidad semanal en unidades"
              type="number"
              value={form.operaciones.capacidad_semanal}
              onChange={(v) => nested("operaciones", "capacidad_semanal", v)}
            />
            {form.operaciones.inventario.map((item, index) => (
              <div className="formRows" key={index}>
                {[
                  ["insumo", "Insumo"],
                  ["cantidad", "Existencia", "number"],
                  ["unidad", "Unidad"],
                  ["consumo_semana", "Consumo semanal", "number"],
                ].map(([key, label, type]) => (
                  <Field
                    key={key}
                    label={label}
                    type={type}
                    value={item[key]}
                    onChange={(v) =>
                      nested(
                        "operaciones",
                        "inventario",
                        form.operaciones.inventario.map((row, i) =>
                          i === index ? { ...row, [key]: v } : row,
                        ),
                      )
                    }
                  />
                ))}
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    const input = prompt(
                      "Movimiento en unidades. Usa signo negativo para salida.",
                    );
                    if (input === null || !input.trim()) return;
                    try {
                      nested(
                        "operaciones",
                        "inventario",
                        inventoryMovement(
                          form.operaciones.inventario,
                          index,
                          Number(input),
                        ),
                      );
                    } catch (e) {
                      setFeedback(e.message);
                    }
                  }}
                >
                  Registrar entrada o salida
                </button>
                <button
                  className="btn ghost"
                  type="button"
                  onClick={() =>
                    nested(
                      "operaciones",
                      "inventario",
                      form.operaciones.inventario.filter((_, i) => i !== index),
                    )
                  }
                >
                  Quitar
                </button>
              </div>
            ))}
            <button
              className="btn ghost"
              type="button"
              onClick={() =>
                nested("operaciones", "inventario", [
                  ...form.operaciones.inventario,
                  {
                    insumo: "",
                    cantidad: null,
                    unidad: "",
                    consumo_semana: null,
                  },
                ])
              }
            >
              Agregar insumo
            </button>
          </section>
          {rows(
            "proveedores",
            [
              ["proveedor", "Proveedor"],
              ["insumo", "Producto"],
              ["precio", "Precio", "number"],
              ["entrega", "Plazo de entrega"],
              ["minimo", "Compra mínima", "number"],
            ],
            () => ({
              proveedor: "",
              insumo: "",
              precio: null,
              entrega: "",
              minimo: null,
            }),
            "Proveedores",
          )}
          <section className="card">
            <h2>Recorrido de ventas</h2>
            <p className="muted">
              Las cantidades deben pertenecer al mismo periodo y público para
              comparar etapas.
            </p>
            {form.ventas.recorrido.map((row, index) => (
              <div className="formRows" key={index}>
                {[
                  ["paso", "Etapa"],
                  ["canal", "Canal"],
                  ["cantidad", "Personas en esta etapa", "number"],
                  ["dato", "Periodo y fuente"],
                ].map(([key, label, type]) => (
                  <Field
                    key={key}
                    label={label}
                    type={type}
                    value={row[key]}
                    onChange={(v) =>
                      nested(
                        "ventas",
                        "recorrido",
                        form.ventas.recorrido.map((r, i) =>
                          i === index ? { ...r, [key]: v } : r,
                        ),
                      )
                    }
                  />
                ))}
                <button
                  className="btn ghost"
                  type="button"
                  onClick={() =>
                    nested(
                      "ventas",
                      "recorrido",
                      form.ventas.recorrido.filter((_, i) => i !== index),
                    )
                  }
                >
                  Quitar
                </button>
              </div>
            ))}
            <button
              className="btn ghost"
              type="button"
              onClick={() =>
                nested("ventas", "recorrido", [
                  ...form.ventas.recorrido,
                  { paso: "", canal: "", cantidad: null, dato: "" },
                ])
              }
            >
              Agregar etapa
            </button>
          </section>
          {rows(
            "procesos",
            [
              ["proceso", "Proceso"],
              ["detalle", "Descripción o problema"],
            ],
            () => ({ proceso: "", detalle: "" }),
            "Procesos",
          )}
          <Notes
            label="Competidores conocidos, uno por línea"
            value={form.competidores_conocidos.join("\n")}
            onChange={(v) => set("competidores_conocidos", lines(v))}
          />
        </details>
        <p role="status">{feedback}</p>
        <div className="formActions">
          <button className="btn primary" type="submit">
            {onboarding ? "Guardar y continuar" : "Guardar perfil"}
          </button>
          {onboarding && (
            <button
              className="btn ghost"
              type="button"
              onClick={() => {
                try {
                  onSave(emptyBusiness());
                } catch {
                  setFeedback("No se pudo guardar en este navegador.");
                }
              }}
            >
              Configurar después
            </button>
          )}
        </div>
        <p className="muted">
          Tu información se guarda en este navegador. Puedes exportar una copia
          desde Misiones.
        </p>
      </form>
    </Page>
  );
}
