// Transporte de misiones: usa el servidor (Claude o demo) si está disponible;
// si no (p. ej. versión publicada estática), ejecuta el motor local en modo demo.
import { businessProfile } from "../../../src/profile.mjs";

export async function detectMode() {
  try {
    const r = await fetch("api/catalog", { signal: AbortSignal.timeout(2500) });
    if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) throw new Error();
    const j = await r.json();
    return { transport: "server", modo: j.modo, modelo: j.modelo };
  } catch {
    return { transport: "local", modo: "demo", modelo: null };
  }
}

export async function startMission(need, onEvent, transport, signal) {
  if (transport === "local") {
    const [{ runMission }, { demoCall }] = await Promise.all([
      import("../../../src/contractor.mjs"),
      import("../../../src/demo.mjs"),
    ]);
    await runMission({ need, profile: businessProfile, llm: demoCall, emit: onEvent, signal });
    return;
  }
  const res = await fetch("api/mission", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ need }), signal });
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

export { businessProfile };
