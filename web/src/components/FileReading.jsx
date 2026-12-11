// Lectura de archivos en equipo: la usan la entrada, Principal y Negocio.
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Camera, RotateCcw, X } from "lucide-react";
import CrewStage from "./CrewStage.jsx";
import { AgentIcon } from "./ui.jsx";
import { byId, CATALOG } from "../lib/agents.js";
import { useFileReader } from "../lib/files.js";
import { ACEPTA, describeChanges, groupConflicts, LECTORES, mergeAll, mostrar, resolveConflict } from "../lib/intake.js";

export const NO_FILES = "La lectura de archivos necesita IA real";
const agentName = (id) => byId[id]?.nombre || "Contratista";
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function FileInput({ onFiles, disabled, camera = false, children, ...props }) {
  return (
    <input
      type="file"
      className="fileInput"
      multiple={!camera}
      accept={camera ? "image/*" : ACEPTA}
      capture={camera ? "environment" : undefined}
      disabled={disabled}
      onChange={(event) => {
        const files = [...event.target.files];
        // Permite volver a elegir el mismo archivo.
        event.target.value = "";
        if (files.length) onFiles(files);
      }}
      {...props}
    />
  );
}

export function DropZone({ onFiles, disabled, onHover, children }) {
  const [over, setOver] = useState(false);
  const hover = (value) => {
    setOver(value);
    onHover?.(value);
  };
  return (
    <div
      className={`dropZone ${over ? "over" : ""} ${disabled ? "off" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled && !over) hover(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) hover(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        hover(false);
        const files = [...event.dataTransfer.files];
        if (!disabled && files.length) onFiles(files);
      }}
    >
      <label className="dropMain">
        <FileInput onFiles={onFiles} disabled={disabled} />
        {children}
      </label>
      <label className="btn ghost sm cameraButton">
        <FileInput camera onFiles={onFiles} disabled={disabled} />
        <Camera size={16} /> Tomar foto
      </label>
    </div>
  );
}

const ESTADO = { nuevo: "Por leer", espera: "En fila", leyendo: "Leyendo…", listo: "Listo", error: "No se pudo leer" };

export function FileCards({ reader }) {
  return (
    <>
      {reader.problems.length > 0 && (
        <ul className="fileProblems" role="alert">
          {reader.problems.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
      {reader.items.length > 0 && (
        <ul className="fileCards">
          {reader.items.map((item) => (
            <li key={item.key} className={`fileCard ${item.estado}`}>
              <AgentIcon id={LECTORES[item.tipo]} size={44} alt="" working={item.estado === "leyendo"} introduce={item.estado === "listo"} />
              <span className="fileText">
                <b title={item.nombre}>{item.nombre}</b>
                <small role={item.estado === "error" ? "alert" : undefined}>
                  {item.estado === "error" ? item.error : ESTADO[item.estado]}
                </small>
              </span>
              {item.estado === "error" && (
                <button type="button" className="iconButton" onClick={() => reader.retry(item.key)} aria-label={`Reintentar ${item.nombre}`}>
                  <RotateCcw size={16} />
                </button>
              )}
              <button type="button" className="iconButton" onClick={() => reader.remove(item.key)} aria-label={`Quitar ${item.nombre}`}>
                <X size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function ReadingStage({ reader }) {
  const { items, done, pending } = reader;
  const findings = done.flatMap((item) =>
    (item.resultado.hallazgos || []).map((h, i) => ({
      id: `${item.key}-${i}`,
      from: LECTORES[item.tipo],
      to: byId[h.agente_id] ? h.agente_id : "contratista",
      texto: h.texto,
      delay: Math.min(i, 5) * 0.15,
    })),
  );
  const actor = (id) => {
    const mine = items.filter((i) => LECTORES[i.tipo] === id);
    const reading = mine.find((i) => i.estado === "leyendo");
    const failed = mine.find((i) => i.estado === "error");
    const received = findings.some((f) => f.to === id);
    return {
      id,
      state: reading ? "active"
        : failed ? "error"
        : received || mine.some((i) => i.estado === "listo") ? "done"
        : mine.length ? "waiting" : "idle",
      says: reading ? `Leyendo ${reading.nombre}`
        : failed ? `No pude leer ${failed.nombre}`
        : received ? `Recibí: ${findings.findLast((f) => f.to === id).texto}`
        : undefined,
    };
  };
  const status = pending ? `Leyendo: ${done.length} de ${count(items.length, "archivo listo", "archivos listos")}`
    : done.length ? `Terminamos: ${count(findings.length, "hallazgo repartido", "hallazgos repartidos")} en el equipo`
    : "No pudimos leer los archivos";
  return (
    <>
      <CrewStage
        label="El equipo lee tus archivos"
        lead={{ state: pending ? "active" : done.length ? "done" : "error", says: status }}
        cast={CATALOG.map(({ id }) => actor(id))}
        flights={findings.filter((f) => f.from !== f.to)}
      />
      <p className="srOnly" role="status">{status}</p>
      {findings.length > 0 && (
        <ul className="findings" aria-label="Lo que recibió cada especialista">
          {findings.map((f) => (
            <motion.li key={f.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.5 + f.delay }}>
              <AgentIcon id={f.to} size={32} alt="" />
              <span><b>{agentName(f.to)}</b> recibió: {f.texto}</span>
            </motion.li>
          ))}
        </ul>
      )}
    </>
  );
}

// Qué dato vale cuando un archivo contradice lo que ya había.
export function Conflicts({ conflictos, choices, onChoose }) {
  const groups = useMemo(() => groupConflicts(conflictos), [conflictos]);
  if (!groups.length) return null;
  return (
    <section className="conflicts">
      <h3>¿Cuál dato vale?</h3>
      {groups.map((group) => (
        <fieldset key={group.id}>
          <legend>{group.etiqueta}</legend>
          {group.opciones.map((option, i) => (
            <label key={i}>
              <input
                type="radio"
                name={`conflicto-${group.id}`}
                checked={(choices[group.id] ?? 0) === i}
                onChange={() => onChoose(group, i)}
              />
              <span>
                {mostrar(group.id, option.valor)}
                <small>{option.fuente ? `de ${option.fuente}` : "valor actual"}</small>
              </span>
            </label>
          ))}
        </fieldset>
      ))}
    </section>
  );
}

// Ventana de lectura y revisión. Cerrarla sin guardar descarta los archivos.
export default function FileDialog({ files, profile, onSave, onClose }) {
  const ref = useRef(null);
  const reader = useFileReader(profile.id, files);
  const [choices, setChoices] = useState({});
  const [failure, setFailure] = useState("");
  const finished = !reader.pending && reader.done.length > 0;
  const merged = useMemo(
    () => mergeAll(profile, reader.done.map((i) => ({ nombre: i.nombre, detectado: i.resultado.detectado }))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile, reader.done.map((i) => i.key).join()],
  );
  const changes = describeChanges(profile, merged);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  const save = () => {
    const final = groupConflicts(merged.conflictos).reduce(
      (value, group) => resolveConflict(value, group, group.opciones[choices[group.id] ?? 0]?.valor ?? group.actual),
      merged.profile,
    );
    try {
      const hallazgos = reader.done.flatMap((i) => (i.resultado.hallazgos || []).map((h) => `${agentName(h.agente_id)}: ${h.texto} (${i.nombre})`));
      onSave(final, hallazgos.join("; "));
      reader.keep();
      onClose(true);
    } catch {
      setFailure("No se pudo guardar. Revisa el almacenamiento del navegador.");
    }
  };

  return (
    <dialog
      ref={ref}
      className="fileDialog"
      aria-labelledby="file-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose(false);
      }}
      onClose={() => {
        // El navegador puede cerrarla aunque se cancele el primer Esc.
        if (ref.current && !ref.current.open) onClose(false);
      }}
    >
      <header>
        <h2 id="file-dialog-title">Tu equipo lee tus archivos</h2>
        <button type="button" className="iconButton" onClick={() => onClose(false)} aria-label="Descartar y cerrar"><X size={18} /></button>
      </header>
      {reader.items.length > 0 && <ReadingStage reader={reader} />}
      <FileCards reader={reader} />
      {finished && (
        <section className="fileReview">
          <h3>{changes.length ? "Esto es lo nuevo" : "No encontramos datos nuevos"}</h3>
          <dl>
            {changes.map((c) => (
              <div key={c.etiqueta}>
                <dt>{c.etiqueta}</dt>
                <dd>{c.texto} <small className="originTag">de {c.fuente}</small></dd>
              </div>
            ))}
          </dl>
          <Conflicts conflictos={merged.conflictos} choices={choices} onChoose={(group, i) => setChoices((c) => ({ ...c, [group.id]: i }))} />
        </section>
      )}
      {failure && <p role="alert" className="fieldError">{failure}</p>}
      <footer>
        <small className="muted">Tus archivos se procesan con Anthropic para leerlos. Nada se guarda en tu perfil hasta que lo confirmes.</small>
        <button type="button" className="btn ghost" onClick={() => onClose(false)}>{reader.items.length ? "Descartar" : "Cerrar"}</button>
        {finished && <button type="button" className="btn primary" onClick={save}>{changes.length || merged.conflictos.length ? "Guardar datos" : "Conservar archivos"}</button>}
      </footer>
    </dialog>
  );
}
