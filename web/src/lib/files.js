import { accountFetch } from "./accountStorage.js";
// Archivos del negocio: subida, lectura y borrado en el servidor.
import { useEffect, useRef, useState } from "react";
import { logActivity } from "./crew.js";
import { fileKind, fileProblem, LECTORES, MAX_ARCHIVOS, MAX_BYTES } from "./intake.js";

const SIN_CONEXION = "No se pudo conectar con el servidor de CrewFlow. Inténtalo de nuevo.";

async function request(path, businessId, options) {
  let res;
  try {
    res = await accountFetch(`${path}?businessId=${encodeURIComponent(businessId)}`, options);
  } catch (error) {
    if (options?.signal?.aborted) throw error;
    throw new Error(SIN_CONEXION);
  }
  // Vercel rechaza cuerpos de más de 4.5 MB con su propia respuesta, en inglés.
  if (res.status === 413 && res.headers.has("x-vercel-error"))
    throw new Error("El archivo pesa más de 4 MB, el máximo en este servidor.");
  if (!res.ok) throw new Error((await res.text()) || SIN_CONEXION);
  return res;
}

export const listFiles = async (businessId, signal) =>
  (await (await request("api/files", businessId, { signal })).json()).files;

export const deleteFile = (businessId, id) =>
  request(`api/files/${encodeURIComponent(id)}`, businessId, { method: "DELETE", keepalive: true });

const MAX_LADO = 2000;
// Reduce fotos antes de subirlas. Si el navegador no sabe abrirlas, van tal cual.
async function shrinkImage(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_LADO / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 2 * 1024 * 1024 && /^image\/(jpeg|png|webp)$/.test(file.type))
      return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    // JPEG no tiene transparencia: sin esto quedaría fondo negro.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob
      ? new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" })
      : file;
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}

async function readFile(businessId, original, signal) {
  const file = fileKind(original).tipo === "imagen" ? await shrinkImage(original) : original;
  signal.throwIfAborted();
  if (file.size > MAX_BYTES) throw new Error(`"${original.name}" pesa más de 10 MB.`);
  const res = await request("api/files", businessId, {
    method: "POST",
    headers: {
      "content-type": fileKind(file).mime,
      "x-file-name": encodeURIComponent(file.name),
    },
    body: file,
    signal,
  });
  return res.json();
}

const toItem = (file, estado) => ({
  key: crypto.randomUUID(),
  file,
  nombre: file.name,
  tipo: fileKind(file).tipo,
  estado,
});

/**
 * Cola de lectura: hasta 3 archivos a la vez; si uno falla, los demás siguen.
 * estado: nuevo (elegido, sin enviar) → espera → leyendo → listo | error.
 * Si la pantalla se cierra sin llamar a keep(), los archivos leídos se borran del servidor.
 */
export function useFileReader(businessId, initialFiles = []) {
  const [items, setItems] = useState(() =>
    initialFiles.filter((f) => !fileProblem(f)).slice(0, MAX_ARCHIVOS).map((f) => toItem(f, "espera")),
  );
  const [problems, setProblems] = useState(() => problemsOf(initialFiles, 0));
  const active = useRef(new Map());
  const kept = useRef(false);
  const latest = useRef(items);
  latest.current = items;

  const patch = (key, data) =>
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...data } : i)));

  const drop = (item) => {
    active.current.get(item.key)?.abort();
    active.current.delete(item.key);
    if (item.resultado) deleteFile(businessId, item.resultado.file.id).catch(() => {});
  };

  useEffect(
    () => () => {
      for (const item of latest.current) {
        if (!kept.current) drop(item);
      }
      active.current.forEach((c) => c.abort());
      active.current.clear();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    for (const item of items.filter((i) => i.estado === "espera")) {
      if (active.current.size >= 3) break;
      if (active.current.has(item.key)) continue;
      const controller = new AbortController();
      active.current.set(item.key, controller);
      patch(item.key, { estado: "leyendo", error: "" });
      const agente_id = LECTORES[item.tipo];
      logActivity({ agente_id, texto: `Leyendo ${item.nombre}`, tipo: "trabajando" });
      readFile(businessId, item.file, controller.signal)
        .then((resultado) => ({ estado: "listo", resultado }))
        .catch((error) => ({ estado: "error", error: error.message }))
        .then((data) => {
          if (controller.signal.aborted) {
            logActivity({ agente_id });
            // El servidor alcanzó a guardar un archivo que ya se quitó.
            if (data.resultado) deleteFile(businessId, data.resultado.file.id).catch(() => {});
            return;
          }
          active.current.delete(item.key);
          patch(item.key, data);
          if (data.error) {
            logActivity({ agente_id, texto: `No pude leer ${item.nombre}: ${data.error}`, tipo: "error" });
            return;
          }
          logActivity({ agente_id, texto: `Leí ${item.nombre}` });
          for (const h of data.resultado.hallazgos || [])
            logActivity({ agente_id: h.agente_id, texto: `Recibí de ${item.nombre}: ${h.texto}`, tipo: "nota" });
        });
    }
  }, [items, businessId]);

  return {
    items,
    problems,
    pending: items.filter((i) => i.estado === "espera" || i.estado === "leyendo").length,
    done: items.filter((i) => i.estado === "listo"),
    add(files, estado = "espera") {
      const free = MAX_ARCHIVOS - items.length;
      const good = files.filter((f) => !fileProblem(f)).slice(0, Math.max(0, free));
      setProblems(problemsOf(files, items.length));
      setItems((list) => [...list, ...good.map((f) => toItem(f, estado))]);
    },
    // Envía lo elegido. El texto libre viaja como un archivo más.
    start(text = "") {
      const old = items.find((i) => i.texto != null);
      const clean = text.trim();
      const changed = (old?.texto ?? "") !== clean;
      if (old && changed) drop(old);
      setItems((list) => {
        const next = list
          .filter((i) => !(changed && i.texto != null))
          .map((i) => (i.estado === "nuevo" ? { ...i, estado: "espera" } : i));
        if (changed && clean)
          next.push({
            ...toItem(new File([clean], "Descripción.txt", { type: "text/plain" }), "espera"),
            texto: clean,
          });
        return next;
      });
    },
    retry: (key) => patch(key, { estado: "espera" }),
    remove(key) {
      const item = items.find((i) => i.key === key);
      if (item) drop(item);
      setItems((list) => list.filter((i) => i.key !== key));
    },
    keep() {
      kept.current = true;
    },
  };
}

function problemsOf(files, taken) {
  const problems = files.map(fileProblem).filter(Boolean);
  if (files.length - problems.length > MAX_ARCHIVOS - taken)
    problems.push(`Puedes agregar hasta ${MAX_ARCHIVOS} archivos a la vez.`);
  return problems;
}
