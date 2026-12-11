// Entrada de datos: soltar archivos → el equipo lee → confirmar lo esencial.
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Paperclip, X } from "lucide-react";
import { Field, Notes, PROFILE_OPTIONS, SelectField } from "./Business.jsx";
import SellMode from "../components/SellMode.jsx";
import { Conflicts, DropZone, FileCards, NO_FILES, ReadingStage } from "../components/FileReading.jsx";
import { AgentIcon, Page } from "../components/ui.jsx";
import { useFileReader } from "../lib/files.js";
import { leer, mergeAll, poner, resolveConflict, TABLAS } from "../lib/intake.js";
import { emptyBusiness } from "../lib/profile.js";
import { href } from "../lib/router.js";
import { hasBusinessBasics } from "../../../src/business.mjs";

const PASOS = ["Suelta lo que tengas", "El equipo lee", "Confirma"];
const NUMERO = { suelta: 0, lee: 1, datos: 2 };
const TRIO = ["metricas_negocio", "contratista", "creador_contenido"];

function Origin({ from }) {
  return from ? <small className="originTag">de {from}</small> : null;
}

function EditableTable({ ruta, rows, origenes, onChange }) {
  const { titulo, columnas } = TABLAS[ruta];
  const fuentes = [...new Set(Object.keys(origenes).filter((id) => id.startsWith(`${ruta}|`)).map((id) => origenes[id]))];
  return (
    <section className="card confirmTable">
      <div className="secHead">
        <h3>{titulo} <span className="muted">{rows.length}</span></h3>
        <Origin from={fuentes.join(", ")} />
      </div>
      <div className="tableWrap">
        <table className="table">
          <thead>
            <tr>
              {columnas.map(([campo, label]) => <th key={campo} scope="col">{label}</th>)}
              <th><span className="srOnly">Quitar</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {columnas.map(([campo, label, type]) => (
                  <td key={campo}>
                    <input
                      aria-label={`${label}, fila ${index + 1}`}
                      type={type || "text"}
                      min={type ? 0 : undefined}
                      step={type ? "any" : undefined}
                      value={row[campo] ?? ""}
                      onChange={(e) => {
                        const valor = type ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value;
                        onChange(rows.map((r, i) => (i === index ? { ...r, [campo]: valor } : r)));
                      }}
                    />
                  </td>
                ))}
                <td>
                  <button type="button" className="iconButton" aria-label={`Quitar fila ${index + 1}`} onClick={() => onChange(rows.filter((_, i) => i !== index))}>
                    <X size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function Intake({ profile, mode, onSave, replaces }) {
  // Los archivos pertenecen al negocio por id, así que el id existe desde el inicio.
  const [base] = useState(() => ({ ...emptyBusiness(), ...profile, id: profile?.id || crypto.randomUUID() }));
  const reader = useFileReader(base.id);
  const [step, setStep] = useState("suelta");
  const [text, setText] = useState("");
  const [over, setOver] = useState(false);
  const [draft, setDraft] = useState({ profile: base, origenes: {}, conflictos: [] });
  const [choices, setChoices] = useState({});
  const [edited, setEdited] = useState(false);
  const [failure, setFailure] = useState("");
  const [tried, setTried] = useState(false);
  const merged = useRef(new Set());
  const heading = useRef(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step]);

  const canRead = !!mode?.archivos;
  const form = draft.profile;
  const set = (ruta, valor) => {
    setEdited(true);
    setDraft((d) => {
      const { [ruta]: _, ...origenes } = d.origenes;
      return { ...d, profile: poner(d.profile, ruta, valor), origenes };
    });
  };

  const confirmData = () => {
    // Sin ediciones se rehace todo; con ediciones solo se suma lo nuevo para no perderlas.
    const fresh = reader.done.filter((i) => !edited || !merged.current.has(i.key));
    const start = edited ? draft : { profile: base, origenes: {}, conflictos: [] };
    const next = mergeAll(start.profile, fresh.map((i) => ({ nombre: i.nombre, detectado: i.resultado.detectado })), start.origenes);
    reader.done.forEach((i) => merged.current.add(i.key));
    setDraft({ ...next, conflictos: [...start.conflictos, ...next.conflictos] });
    if (!edited) setChoices({});
    setStep("datos");
  };

  const choose = (group, i) => {
    setChoices((c) => ({ ...c, [group.id]: i }));
    setEdited(true);
    const { valor, fuente } = group.opciones[i];
    setDraft((d) => ({ ...d, profile: resolveConflict(d.profile, group, valor), origenes: fuente ? { ...d.origenes, [group.id]: fuente } : d.origenes }));
  };

  const submit = (event) => {
    event.preventDefault();
    if (!hasBusinessBasics(form) || !form.modalidad) {
      setFailure("Completa nombre, sector, etapa y cómo vendes.");
      return;
    }
    try {
      onSave(form);
      reader.keep();
    } catch {
      setFailure("No se pudo guardar. Revisa los datos y el almacenamiento del navegador.");
    }
  };

  const field = (ruta, node, required) => {
    // Antes de intentar continuar solo se señala lo que la lectura no encontró.
    const missing = required && !leer(form, ruta)?.trim() &&
      (tried || (ruta !== "modalidad" && Object.keys(draft.origenes).length > 0));
    return (
      <div className={`essential ${missing ? "missing" : ""}`}>
        {node}
        {missing ? <small className="missingTag">Falta este dato</small> : <Origin from={draft.origenes[ruta]} />}
      </div>
    );
  };
  const tablas = Object.keys(TABLAS).filter((ruta) => leer(form, ruta).length);
  const hayAlgo = text.trim() || reader.items.some((i) => i.texto == null);

  return (
    <Page className="intake">
      <ol className="intakeSteps" aria-label="Pasos">
        {PASOS.map((label, i) => (
          <li key={label} className={i === NUMERO[step] ? "on" : i < NUMERO[step] ? "past" : ""} aria-current={i === NUMERO[step] ? "step" : undefined}>
            <i>{i + 1}</i> <span>{label}</span>
          </li>
        ))}
      </ol>

      {step === "suelta" && (
        <>
          <header className="intakeHero">
            <div className="introCrew" aria-hidden="true">
              {TRIO.map((id) => <AgentIcon key={id} id={id} size={id === "contratista" ? 104 : 76} alt="" introduce={over || reader.items.length > 0} hover />)}
            </div>
            <h1 ref={heading} tabIndex={-1}>Suelta lo que tengas</h1>
            <p>CrewFlow es un equipo de 15 especialistas con IA que conoce tu negocio y trabaja por ti. Dales lo que ya tengas; todo aquí es opcional.</p>
            {replaces && <p className="muted">Al terminar, este negocio reemplazará a {replaces} en este navegador.</p>}
          </header>
          <form
            className="card intakeDrop"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canRead || !hayAlgo) return;
              reader.start(text);
              setStep("lee");
            }}
          >
            <label className="formField">
              <span>Cuéntanos de tu negocio</span>
              <textarea rows={3} maxLength={8000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Vendemos pan artesanal en la colonia Roma, sobre todo a oficinas…" />
            </label>
            <DropZone disabled={!canRead} onHover={setOver} onFiles={(files) => reader.add(files, "nuevo")}>
              <Paperclip size={22} aria-hidden="true" />
              <b>Arrastra tus archivos o elígelos</b>
              <small>Fotos, Excel, CSV, PDF, Word o texto. Hasta 10 archivos de 10 MB.</small>
            </DropZone>
            <FileCards reader={reader} />
            {mode && !canRead
              ? <p className="configNotice" role="status">{NO_FILES}. Puedes llenar los datos a mano.</p>
              : <p className="muted intakeNote">Tus archivos se procesan con Anthropic para leerlos.</p>}
            <div className="formActions">
              {canRead || !mode ? (
                <button className="btn primary lg" disabled={!canRead || !hayAlgo}>Leer con mi equipo <ArrowRight size={16} /></button>
              ) : (
                <button type="button" className="btn primary lg" onClick={confirmData}>Llenar a mano <ArrowRight size={16} /></button>
              )}
              {(canRead || !mode) && <button type="button" className="linkButton" onClick={confirmData}>Prefiero llenarlo a mano</button>}
              {replaces && <a className="linkButton" href={href("/negocio")}>Cancelar</a>}
            </div>
          </form>
        </>
      )}

      {step === "lee" && (
        <>
          <header className="intakeHero">
            <h1 ref={heading} tabIndex={-1}>Tu equipo está leyendo</h1>
            <p>Cada especialista toma lo que le sirve. Puede tardar un minuto por archivo.</p>
          </header>
          {reader.items.length > 0 && <div className="readingRoom"><ReadingStage reader={reader} /></div>}
          <FileCards reader={reader} />
          <div className="formActions">
            <button type="button" className="btn ghost" onClick={() => setStep("suelta")}><ArrowLeft size={16} /> Volver</button>
            <button type="button" className="btn primary" disabled={reader.pending > 0} onClick={confirmData}>
              {reader.pending ? "Leyendo…" : "Continuar"} <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}

      {step === "datos" && (
        <form className="intakeForm" onSubmit={submit}>
          <header className="intakeHero">
            <div className="introCrew" aria-hidden="true"><AgentIcon id="contratista" size={84} introduce alt="" /></div>
            <h1 ref={heading} tabIndex={-1}>Revisa lo esencial</h1>
            <p>{Object.keys(draft.origenes).length ? "Ya llenamos lo que encontramos. Corrige lo que haga falta." : "Con esto tu equipo ya puede empezar."}</p>
          </header>
          <Conflicts conflictos={draft.conflictos} choices={choices} onChoose={choose} />
          <section className="card">
            <h2>Datos esenciales</h2>
            <div className="formGrid">
              {field("nombre", <Field label="Nombre *" required value={form.nombre} onChange={(v) => set("nombre", v)} />, true)}
              {field("tipo", <SelectField key={`tipo-${choices.tipo}`} label="Sector *" required value={form.tipo} options={PROFILE_OPTIONS.tipo} onChange={(v) => set("tipo", v)} />, true)}
              {field("etapa", <SelectField key={`etapa-${choices.etapa}`} label="Etapa *" required value={form.etapa} options={PROFILE_OPTIONS.etapa} onChange={(v) => set("etapa", v)} />, true)}
            </div>
            {field("modalidad", <SellMode required value={form.modalidad} onChange={(v) => set("modalidad", v)} />, true)}
            {field("oferta", <Notes label="¿Qué vendes?" value={form.oferta} onChange={(v) => set("oferta", v)} />)}
            {field("clientes.perfil", <Notes label="¿Quiénes son tus clientes?" value={form.clientes.perfil} onChange={(v) => set("clientes.perfil", v)} />)}
            {field("objetivos", <Notes label="¿Qué quieres mejorar?" value={form.objetivos.join("\n")} onChange={(v) => set("objetivos", v.split("\n"))} />)}
          </section>
          {tablas.length > 0 && (
            <>
              <h2 className="missionSectionTitle">Esto encontramos</h2>
              {tablas.map((ruta) => (
                <EditableTable key={ruta} ruta={ruta} rows={leer(form, ruta)} origenes={draft.origenes} onChange={(rows) => set(ruta, rows)} />
              ))}
            </>
          )}
          {failure && <p className="fieldError" role="alert">{failure}</p>}
          <div className="formActions">
            <button type="button" className="btn ghost" onClick={() => setStep(reader.done.length ? "lee" : "suelta")}><ArrowLeft size={16} /> Volver</button>
            <button className="btn primary lg" onClick={() => setTried(true)}>Todo bien, empezar</button>
          </div>
        </form>
      )}
    </Page>
  );
}
