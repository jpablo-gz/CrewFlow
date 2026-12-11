// "Archivos de tu negocio": lista, agregar y borrar.
import { useEffect, useState } from "react";
import { Paperclip, Trash2 } from "lucide-react";
import FileDialog, { DropZone, NO_FILES } from "./FileReading.jsx";
import { CrewLoading } from "./CrewStage.jsx";
import { AgentIcon, Empty } from "./ui.jsx";
import { deleteFile, listFiles } from "../lib/files.js";
import { LECTORES } from "../lib/intake.js";
import { timeAgo } from "../lib/store.js";

const weight = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

export default function BusinessFiles({ mode, profile, onSave }) {
  const [files, setFiles] = useState(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [picked, setPicked] = useState(null);
  const [asking, setAsking] = useState(null);
  const ready = !!mode?.archivos;
  const businessId = profile?.id;

  useEffect(() => {
    if (!ready || !businessId) return;
    const controller = new AbortController();
    listFiles(businessId, controller.signal).then(
      (list) => {
        setFiles(list);
        setError("");
      },
      (e) => !controller.signal.aborted && setError(e.message),
    );
    return () => controller.abort();
  }, [ready, businessId, version]);

  const erase = async (id) => {
    setAsking(null);
    try {
      await deleteFile(businessId, id);
      setFiles((list) => list.filter((f) => f.id !== id));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <section className="card businessFiles" aria-labelledby="files-title">
      <h2 id="files-title">Archivos de tu negocio</h2>
      {mode && !ready ? (
        <p className="configNotice">{NO_FILES}. Mientras tanto, llena los datos a mano en el formulario.</p>
      ) : (
        <>
          <DropZone disabled={!ready} onFiles={setPicked}>
            <Paperclip size={20} aria-hidden="true" />
            <b>Agregar archivos</b>
            <small>Tus archivos se procesan con Anthropic para leerlos.</small>
          </DropZone>
          {error && (
            <p className="fieldError" role="alert">
              {error} <button type="button" className="linkButton" onClick={() => setVersion((v) => v + 1)}>Reintentar</button>
            </p>
          )}
          {!files && !error && <CrewLoading id="metricas_negocio">Buscando tus archivos…</CrewLoading>}
          {files?.length === 0 && <Empty agent="metricas_negocio" title="Aún no hay archivos">Agrega tu menú, tus ventas o tu lista de precios y tu equipo los usará.</Empty>}
          {files?.length > 0 && (
            <ul className="fileCards">
              {files.map((f) => (
                <li key={f.id} className="fileCard">
                  <AgentIcon id={LECTORES[f.tipo] || "contratista"} size={40} alt="" />
                  <span className="fileText">
                    <b title={f.nombre}>{f.nombre}</b>
                    <small>{weight(f.tamano)} · {timeAgo(new Date(f.creado).getTime())}</small>
                  </span>
                  {asking === f.id ? (
                    <span className="askDelete">
                      <span>¿Borrar?</span>
                      <button type="button" className="btn ghost sm" autoFocus onClick={() => setAsking(null)}>No</button>
                      <button type="button" className="btn ghost sm danger" onClick={() => erase(f.id)}>Sí, borrar</button>
                    </span>
                  ) : (
                    <button type="button" className="iconButton" onClick={() => setAsking(f.id)} aria-label={`Borrar ${f.nombre}`}><Trash2 size={16} /></button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {picked && (
        <FileDialog
          files={picked}
          profile={profile}
          onSave={onSave}
          onClose={(saved) => {
            setPicked(null);
            if (saved) setVersion((v) => v + 1);
          }}
        />
      )}
    </section>
  );
}
