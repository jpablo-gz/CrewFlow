import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { flushWorkspace } from "../lib/accountStorage.js";
import { Page, PageHeader } from "../components/ui.jsx";
import BusinessFiles from "../components/BusinessFiles.jsx";
import SellMode from "../components/SellMode.jsx";
import { href } from "../lib/router.js";
import { businessQuestions } from "../../../src/business.mjs";
import { emptyBusiness } from "../lib/profile.js";
import { inventoryMovement } from "../../../src/finance.mjs";

const lines = (value) => value.split("\n");
const numeric = (value) => (value === "" ? null : Number(value));
export function Field({ label, value, onChange, type = "text", required = false }) {
  return (
    <label className="formField">
      <span>{label}</span>
      <input
        type={type}
        required={required}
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
export function SelectField({ label, value, options, onChange, required = false }) {
  const [custom, setCustom] = useState(
    Boolean(value) && !options.includes(value),
  );
  return (
    <div className="selectField">
      <label className="formField">
        <span>{label}</span>
        <select
          required={required}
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
          required={required}
          value={value}
          onChange={onChange}
        />
      )}
    </div>
  );
}
export const PROFILE_OPTIONS = {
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

export function Notes({ label, value, onChange }) {
  return (
    <label className="formField">
      <span>{label}</span>
      <textarea
        rows={2}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export default function Business({ profile, mode, onSave, onFiles }) {
  const [form, setForm] = useState(() => {
    const value = structuredClone(profile || emptyBusiness());
    return {
      ...value,
      oferta: value.oferta || value.productos.map((p) => p.nombre).join("\n"),
    };
  });
  const [feedback, setFeedback] = useState("");
  const [saveStatus, setSaveStatus] = useState("idle");
  const saveTimer = useRef(null);
  useEffect(() => () => clearTimeout(saveTimer.current), []);
  const markSaved = () => {
    clearTimeout(saveTimer.current);
    setFeedback("");
    setSaveStatus("saved");
    saveTimer.current = setTimeout(() => setSaveStatus("idle"), 2000);
  };
  const [version, setVersion] = useState(0);
  const questions = businessQuestions(form);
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
  const save = async (event) => {
    event.preventDefault();
    try {
      if (!questions.ready) {
        setFeedback("Completa nombre, sector y etapa.");
        return;
      }
      clearTimeout(saveTimer.current);
      setSaveStatus("saving");
      setFeedback("");
      await onSave(form);
      await flushWorkspace();
      markSaved();
    } catch (error) {
      setSaveStatus("idle");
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
        title="Tu negocio"
        sub="Empieza con nombre, sector y etapa. El resto se adapta a tu negocio."
        actions={
          <a className="btn ghost" href={href("/negocio/nuevo")}>
            Nuevo negocio
          </a>
        }
      />
      <form className="businessForm" onSubmit={save} key={version}>
        <section className="card businessEssentials">
          <h2>Lo esencial</h2>
          <div className="formGrid">
            {[
              ["nombre", "Nombre"],
              ["tipo", "Sector o actividad"],
              ["etapa", "Etapa del negocio"],
            ].map(([key, label]) =>
              PROFILE_OPTIONS[key] ? (
                <SelectField
                  key={`${form.id || "new"}-${key}`}
                  required
                  label={label}
                  value={form[key]}
                  options={PROFILE_OPTIONS[key]}
                  onChange={(value) => set(key, value)}
                />
              ) : (
                <Field
                  key={`${form.id || "new"}-${key}`}
                  required
                  label={label}
                  value={form[key]}
                  onChange={(value) => set(key, value)}
                />
              ),
            )}
          </div>
          {questions.ready && !questions.idea && <SellMode
            value={form.modalidad}
            onChange={(value) => set("modalidad", value)}
          />}
          {questions.ready && (
            <>
              <Notes
                label={
                  questions.idea
                    ? questions.services
                      ? "¿Qué servicio quieres ofrecer?"
                      : "¿Qué producto quieres ofrecer?"
                    : questions.services
                      ? "¿Qué servicios ofreces?"
                      : "¿Qué productos vendes?"
                }
                value={form.oferta}
                onChange={(value) => set("oferta", value)}
              />
            </>
          )}
        </section>
        {questions.ready && (
          <details className="disclosure">
            <summary>Contexto adicional (opcional)</summary>
            <Notes label="¿Quiénes son tus clientes?" value={form.clientes.perfil}
              onChange={(value) => nested("clientes", "perfil", value)} />
            <Notes
              label="Recursos disponibles"
              value={form.recursos}
              onChange={(value) => set("recursos", value)}
            />
            <Notes
              label="Restricciones"
              value={form.restricciones.join("\n")}
              onChange={(value) => set("restricciones", lines(value))}
            />
          </details>
        )}
        {questions.ready && !questions.idea && (
          <details className="disclosure">
            <summary>Agregar datos de operación si los conoces</summary>
            <div className="formGrid">
              <Field
                label="Ubicación o mercado"
                value={form.ubicacion}
                onChange={(value) => set("ubicacion", value)}
              />
              <SelectField
                label="Moneda"
                value={form.moneda}
                options={PROFILE_OPTIONS.moneda}
                onChange={(value) => set("moneda", value)}
              />
            </div>
            <Notes
              label="Canales de venta"
              value={form.clientes.canales_actuales.join("\n")}
              onChange={(value) =>
                nested("clientes", "canales_actuales", lines(value))
              }
            />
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
            {!questions.services && (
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
                  onChange={(v) =>
                    nested("operaciones", "capacidad_semanal", v)
                  }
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
                          form.operaciones.inventario.filter(
                            (_, i) => i !== index,
                          ),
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
            )}
            {!questions.services &&
              rows(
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
          </details>
        )}
        <div className="formActions profileSaveActions">
          <button className={`btn primary profileSave ${saveStatus}`} type="submit" disabled={saveStatus === "saving"} aria-live="polite">
            {saveStatus === "saved" && <Check size={17} aria-hidden="true" />}
            {saveStatus === "saved" ? "Guardado" : saveStatus === "saving" ? "Guardando…" : "Guardar perfil"}
          </button>
          {feedback && <p className="profileFeedback" role="alert">{feedback}</p>}
        </div>
        <p className="muted">
          Tu información se guarda en tu cuenta. Puedes exportar una copia
          desde Misiones.
        </p>
      </form>
      <BusinessFiles
        mode={mode}
        profile={questions.ready ? form : profile}
        onSave={async (next, hallazgos) => {
          await onFiles(next, hallazgos);
          await flushWorkspace();
          setForm(next);
          // Los selectores recuerdan su opción; se reinician con los datos nuevos.
          setVersion((v) => v + 1);
          markSaved();
        }}
      />
    </Page>
  );
}
