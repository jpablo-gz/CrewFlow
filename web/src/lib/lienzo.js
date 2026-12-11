// Documento aislado de cada bloque del lienzo: se carga en un iframe con
// sandbox="allow-scripts" (sin mismo origen), CSP estricta y el runtime `cf`.
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:";

// JSON dentro de <script>: sin "<" literal (cierra el bloque) ni separadores de línea.
export const safeJson = (value) => JSON.stringify(value ?? null)
  .replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

// DATA = el propio resultado del agente + el contexto con cifras que recibió.
export function lienzoData(d) {
  const { lienzo, solicitar_especialista, ...resultado } = d;
  return { resultado, contexto: lienzo?.contexto ?? null };
}

const STYLE = `:root{--cf-ink:#1d2939;--cf-muted:#667085;--cf-line:#e4e7ec;--cf-soft:#eef4ff;--cf-accent:#2864dc;--cf-ok:#287a4b;--cf-bad:#b42318;color-scheme:light}
*{box-sizing:border-box}body{margin:0;padding:2px;font:14px/1.5 Inter,ui-sans-serif,system-ui,sans-serif;color:var(--cf-ink);background:transparent;overflow-wrap:anywhere}
input[type=range]{width:100%;accent-color:var(--cf-accent)}table{width:100%;border-collapse:collapse}th,td{padding:6px 8px;border-bottom:1px solid var(--cf-line);text-align:left}
.cf-bar{display:grid;grid-template-columns:minmax(0,9em) 1fr 5.5em;gap:8px;align-items:center;margin:6px 0}.cf-bar i{height:10px;background:var(--cf-line);border-radius:5px;overflow:hidden}
.cf-bar b{display:block;height:100%;background:var(--cf-accent);border-radius:5px}.cf-bar em{font-style:normal;text-align:right;font-variant-numeric:tabular-nums}
.cf-line{display:block;width:100%;max-width:520px;height:auto}.cf-line polyline{fill:none;stroke:var(--cf-accent);stroke-width:2.5}.cf-line circle{fill:var(--cf-accent)}.cf-line text{font-size:11px;fill:var(--cf-muted)}`;

// Se inyecta como texto: solo usa globales del iframe.
function runtime() {
  const post = (message) => parent.postMessage(message, "*");
  const report = (message) => post({ type: "error", message: String(message).slice(0, 500) });
  addEventListener("error", (e) => report(e.message || "Error al ejecutar la vista"));
  addEventListener("unhandledrejection", (e) => report(e.reason?.message || e.reason));
  addEventListener("securitypolicyviolation", (e) => report("Bloqueado por seguridad: " + e.violatedDirective));
  const ok = (n) => n != null && n !== "" && Number.isFinite(+n);
  const num = (n) => ok(n) ? (+n).toLocaleString("es-MX", { maximumFractionDigits: 1 }) : "Sin dato";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  window.cf = {
    num, esc,
    pct: (n) => ok(n) ? num(n) + " %" : "Sin dato",
    money(n, moneda = "MXN") {
      if (!ok(n)) return "Sin dato";
      const digits = Math.abs(n) < 100 ? 2 : 0;
      try { return (+n).toLocaleString("es-MX", { style: "currency", currency: moneda, minimumFractionDigits: digits, maximumFractionDigits: digits }); }
      catch { return num(n) + " " + moneda; }
    },
    bars(el, items, fmt = num) {
      const max = Math.max(1e-9, ...items.map((i) => Math.abs(+i.value || 0)));
      el.innerHTML = items.map((i) => `<div class="cf-bar"><span>${esc(i.label)}</span><i><b style="width:${Math.abs(+i.value || 0) / max * 100}%${+i.value < 0 ? ";background:var(--cf-bad)" : ""}"></b></i><em>${esc(fmt(i.value))}</em></div>`).join("");
    },
    line(el, points, fmt = num) {
      const W = 320, H = 150, P = 24, v = points.map((p) => +p.value || 0);
      const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
      const xy = v.map((y, i) => [P + (W - 2 * P) * (v.length > 1 ? i / (v.length - 1) : 0.5), H - P - (H - 2 * P) * (y - lo) / span].map((n) => n.toFixed(1)));
      el.innerHTML = `<svg class="cf-line" viewBox="0 0 ${W} ${H}" role="img"><polyline points="${xy.map((p) => p.join(",")).join(" ")}"/>` +
        xy.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="3"><title>${esc(points[i].label)}: ${esc(fmt(points[i].value))}</title></circle>`).join("") +
        `<text x="${P}" y="14">${esc(fmt(hi))}</text><text x="${P}" y="${H - 4}">${esc(points[0]?.label)}</text><text x="${W - P}" y="${H - 4}" text-anchor="end">${esc(points.at(-1)?.label)}</text></svg>`;
    },
  };
  addEventListener("DOMContentLoaded", () => {
    const send = () => post({ type: "alto", h: Math.ceil(document.body.getBoundingClientRect().height) });
    new ResizeObserver(send).observe(document.body);
  });
}

export const lienzoDoc = (html, data) => `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${STYLE}</style><script>(${runtime})()</script><script>window.DATA=${safeJson(data)}</script></head><body>${html}</body></html>`;
