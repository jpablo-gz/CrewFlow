import { href } from "../lib/router.js";
import { useState } from "react";
import { CATALOG } from "../lib/agents.js";
import { AgentTag } from "./ui.jsx";
export default function Preparation({
  m,
  onPrepare,
  onExecute,
  onRevise,
  ready,
}) {
  const [answers, setAnswers] = useState({});
  const [selected, setSelected] = useState(
    m.plan?.equipo.map((t) => t.agente_id) || [],
  );
  const [adjusting, setAdjusting] = useState(false);
  const [revision, setRevision] = useState("");
  if (m.phase === "information")
    return (
      <section className="card">
        <h2>El Contratista necesita estos datos</h2>
        <p>{m.interpretacion}</p>
        <p className="muted">
          Los cálculos usan las cifras del perfil. Si necesitas agregar precios,
          costos o ventas, <a href={href("/negocio")}>actualiza Negocio</a> y
          vuelve a esta misión antes de continuar.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onPrepare(m, [
              ...(m.answers || []),
              ...m.preguntas.map((q) => ({
                pregunta: q.pregunta,
                respuesta:
                  answers[q.id]?.trim() ||
                  "No conozco este dato. Limita el alcance a lo verificable.",
              })),
            ]);
          }}
        >
          {m.preguntas.map((q) => (
            <label className="formField" key={q.id}>
              {q.pregunta}
              <textarea
                maxLength={2000}
                value={answers[q.id] || ""}
                onChange={(e) =>
                  setAnswers({ ...answers, [q.id]: e.target.value })
                }
                placeholder="Responde o deja vacío si todavía no lo sabes"
              />
            </label>
          ))}
          <button className="btn primary" disabled={!ready}>
            Continuar
          </button>
        </form>
      </section>
    );
  if (m.phase === "approval")
    return (
      <section className="card">
        <h2>Confirma el equipo</h2>
        <p>{m.plan.interpretacion}</p>
        <p>{m.plan.resultado_esperado}</p>
        <p className="muted">
          Puedes ajustar los especialistas. El Contratista ejecutará únicamente
          los que confirmes.
        </p>
        <div className="teamSelection">
          {CATALOG.filter(
            (a) =>
              (!m.agentId || a.id === m.agentId) &&
              (adjusting || selected.includes(a.id)),
          ).map((a) => (
            <label key={a.id}>
              <input
                type="checkbox"
                checked={selected.includes(a.id)}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, a.id]
                      : selected.filter((id) => id !== a.id),
                  )
                }
              />
              <AgentTag id={a.id} small />
              <span className="muted">
                {m.plan.equipo.find((t) => t.agente_id === a.id)?.mision ||
                  a.proposito}
              </span>
            </label>
          ))}
        </div>
        {!m.agentId && (
          <button
            className="btn ghost"
            onClick={() => setAdjusting(!adjusting)}
          >
            {adjusting ? "Ver equipo seleccionado" : "Ajustar equipo"}
          </button>
        )}
        <button
          className="btn primary"
          disabled={
            !ready || !selected.length || selected.length >= CATALOG.length
          }
          onClick={() => onExecute(m, selected)}
        >
          Confirmar y ejecutar {selected.length} especialista
          {selected.length === 1 ? "" : "s"}
        </button>
      </section>
    );
  if (m.phase === "error" || m.phase === "canceled")
    return (
      <section className="card">
        <button
          className="btn primary"
          disabled={!ready}
          onClick={() => onPrepare(m)}
        >
          Preparar de nuevo
        </button>
      </section>
    );
  if (m.phase === "done")
    return (
      <section className="card">
        <h2>Solicitar una revisión</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (revision.trim()) onRevise(revision.trim());
          }}
        >
          <label className="formField">
            ¿Qué quieres cambiar?
            <textarea
              maxLength={2000}
              value={revision}
              onChange={(e) => setRevision(e.target.value)}
            />
          </label>
          <button className="btn primary" disabled={!ready || !revision.trim()}>
            Crear revisión con el Contratista
          </button>
        </form>
      </section>
    );
  return null;
}
