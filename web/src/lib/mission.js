import { accountFetch } from "./accountStorage.js";
// Transporte de misiones mediante la API del servidor.
const demoMode = (transport) => ({ transport, modo: "demo", modelo: null,
  message: "Modo demo · Resultados simulados para probar el flujo, sin IA ni consultas externas." });

export async function detectMode() {
  try {
    const r = await accountFetch("api/catalog", { signal: AbortSignal.timeout(2500) });
    // Una publicación estática puede probar el mismo flujo desde sus propios archivos.
    if (r.status === 404 || (r.ok && !(r.headers.get("content-type") || "").includes("json"))) return demoMode("demo");
    if (!r.ok) throw new Error();
    const j = await r.json();
    if (j.missionProtocol !== "direct-v1" || !["claude", "demo", "pending"].includes(j.modo)) {
      return { transport: "server", modo: "pending", modelo: null,
        message: "El servidor está desactualizado. Reinicia CrewFlow para cargar el flujo actual de trabajo." };
    }
    if (j.modo === "pending") {
      return { transport: "server", modo: "pending", modelo: null,
        message: "Falta conectar la IA. Configura ANTHROPIC_API_KEY en el archivo .env del servidor y reinicia CrewFlow." };
    }
    if (j.modo === "demo") {
      return demoMode("server");
    }
    return { transport: "server", modo: j.modo, modelo: j.modelo, archivos: j.archivos === true };
  } catch {
    return { transport: "server", modo: "pending", modelo: null,
      message: "No se pudo conectar con el servidor de CrewFlow. Comprueba que esté iniciado y recarga la página." };
  }
}

export async function startMission(need, onEvent, transport, signal, input) {
  if (transport === "demo") {
    const { runBrowserDemo } = await import("./demo.js");
    return runBrowserDemo(input ?? { need }, onEvent, signal);
  }
  const res = await accountFetch("api/mission", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input ?? {need}), signal });
  if (!res.ok) throw new Error(await res.text());
  if (!res.body || !res.headers.get("content-type")?.includes("text/event-stream")) {
    throw new Error("El servidor no envió el progreso de la misión.");
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let terminal = false;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let separator;
      while ((separator = /\r?\n\r?\n/.exec(buf))) {
        const chunk = buf.slice(0, separator.index);
        buf = buf.slice(separator.index + separator[0].length);
        const type = chunk.match(/^event: ?(.*)$/m)?.[1];
        const data = [...chunk.matchAll(/^data: ?(.*)$/gm)].map((line) => line[1]).join("\n");
        if (!type || !data) continue;
        onEvent(type, JSON.parse(data));
        terminal ||= type === "final" || type === "error";
      }
    }
    if (!terminal) throw new Error("La conexión se cerró antes de completar la misión. Puedes intentarlo de nuevo.");
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
