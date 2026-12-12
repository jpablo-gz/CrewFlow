// Documento aislado de cada bloque del lienzo: se carga en un iframe con
// sandbox="allow-scripts" (sin mismo origen), CSP estricta y el runtime `cf`.
import { datosLienzo } from "../../../src/lienzo.mjs";

const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:";

// JSON dentro de <script>: sin "<" literal (cierra el bloque) ni separadores de línea.
export const safeJson = (value) => JSON.stringify(value ?? null)
  .replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

// DATA = el propio resultado del agente + el contexto con cifras que recibió + kpis y series listas.
export function lienzoData(d) {
  const { lienzo, solicitar_especialista, ...resultado } = d;
  return datosLienzo(resultado, lienzo?.contexto);
}

// Kit visual: tablero claro, tarjetas blancas redondeadas, un acento azul.
const STYLE = `:root{--cf-ink:#1b2559;--cf-muted:#8a94ab;--cf-line:#e8edf6;--cf-soft:#eef3ff;--cf-accent:#2f6bff;--cf-accent-2:#7aa2ff;--cf-ok:#12a150;--cf-bad:#e5484d;--cf-card:#fff;color-scheme:light}
*{box-sizing:border-box}body{margin:0;padding:2px;font:14px/1.45 Inter,ui-sans-serif,system-ui,sans-serif;color:var(--cf-ink);background:transparent;overflow-wrap:anywhere}
h1,h2,h3,h4{margin:0 0 8px;font-weight:650;letter-spacing:-.01em}h3{font-size:15px}p{margin:0 0 8px;color:var(--cf-muted);font-size:13px}small,label{color:var(--cf-muted);font-size:12.5px}label{display:block;margin:8px 0 6px}
.cf-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));grid-auto-flow:row dense;gap:14px;align-items:stretch}
.cf-card{background:var(--cf-card);border-radius:20px;padding:16px 18px;box-shadow:0 1px 2px rgba(27,37,89,.04),0 10px 28px rgba(27,37,89,.07);min-width:0;display:flex;flex-direction:column;gap:8px}
.cf-card .cf-card{box-shadow:none;padding:0;background:none;border-radius:0}.cf-stack{display:flex;flex-direction:column;gap:14px;min-width:0}.cf-stack>.cf-card{flex:1}.cf-wide{grid-column:1/-1}@media(min-width:720px){.cf-wide{grid-column:span 2}}
.cf-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}.cf-head h3{margin:0;flex:1 1 90px}
.cf-pill{display:inline-block;border:1px solid #cddcff;color:var(--cf-accent);background:#fff;border-radius:999px;padding:3px 11px;font-size:12px;font-weight:500;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;box-sizing:border-box}
.cf-big{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.cf-big b{font-size:30px;font-weight:700;letter-spacing:-.02em;line-height:1.1;font-variant-numeric:tabular-nums}
.cf-chip{display:inline-block;border-radius:999px;padding:2px 8px;font-size:11.5px;font-weight:600;background:#e6f7ed;color:var(--cf-ok);white-space:nowrap}.cf-chip.bad{background:#fdeced;color:var(--cf-bad)}.cf-chip.flat{background:var(--cf-soft);color:var(--cf-accent)}
.cf-hero{background:linear-gradient(150deg,#5b8cff 0%,#2f6bff 55%,#2356e0 100%);color:#fff;box-shadow:0 14px 30px rgba(47,107,255,.32)}.cf-hero{position:relative;overflow:hidden;background-image:radial-gradient(circle at 100% 0,rgba(255,255,255,.2) 0 22%,transparent 23%),radial-gradient(circle at 0 110%,rgba(255,255,255,.12) 0 30%,transparent 31%),linear-gradient(150deg,#5b8cff 0%,#2f6bff 55%,#2356e0 100%)}.cf-hero p{margin-top:auto}.cf-hero p,.cf-hero small{color:rgba(255,255,255,.88)}.cf-hero h3{color:#fff}
.cf-hero .cf-pill{background:#fff;border-color:#fff}.cf-hero .cf-big b{font-size:34px}.cf-hero .cf-bar-t{background:rgba(255,255,255,.25)}.cf-hero .cf-bar-t b{background:#fff}
table{width:100%;border-collapse:collapse;font-size:13px}th{color:var(--cf-muted);font-weight:500;font-size:12px}th,td{padding:8px 6px;border-bottom:1px solid var(--cf-line);text-align:left}tr:last-child td{border-bottom:0}
input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:6px;border-radius:6px;margin:10px 0;background:linear-gradient(90deg,var(--cf-accent-2),var(--cf-accent)) 0/var(--p,50%) 100% no-repeat,#e3eaf9;cursor:pointer}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;border-radius:50%;background:#fff;border:5px solid var(--cf-accent);box-shadow:0 2px 8px rgba(47,107,255,.4)}
input[type=range]::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:#fff;border:5px solid var(--cf-accent)}
select,button{font:inherit;color:var(--cf-ink);border:1px solid var(--cf-line);background:#f6f8fd;border-radius:999px;padding:7px 14px}button{background:var(--cf-accent);border-color:var(--cf-accent);color:#fff;cursor:pointer}select{width:100%}
.cf-area{position:relative;display:grid;grid-template-columns:auto 1fr;grid-template-rows:1fr auto;gap:4px 8px;flex:1}.cf-y{display:flex;flex-direction:column;justify-content:space-between;font-size:11px;color:var(--cf-muted);text-align:right;padding:2px 0}
.cf-plot{position:relative;min-height:150px}.cf-area.mini{display:flex;flex-direction:column;padding-top:6px}.cf-plot.mini{flex:1;min-height:64px}.cf-plot.mini .cf-tip{display:none}.cf-plot svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}.cf-x{grid-column:2;display:flex;justify-content:space-between;font-size:11px;color:var(--cf-muted);gap:4px}.cf-x span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.cf-dot{position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#fff;border:3px solid var(--cf-accent);pointer-events:none}
.cf-tip{position:absolute;transform:translate(-50%,-130%);background:#1b2559;color:#fff;font-size:11.5px;font-weight:600;padding:3px 9px;border-radius:8px;white-space:nowrap;pointer-events:none}
.cf-cols{display:flex;align-items:stretch;gap:10px;flex:1;min-height:170px;padding-top:26px}.cf-col{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:6px}
.cf-col>div{flex:1;width:100%;display:flex;align-items:flex-end;justify-content:center}.cf-col i{position:relative;display:block;width:100%;max-width:52px;border-radius:12px;background:#f1f5ff;border:1px solid #dfe8fd}.cf-col.on i{background:linear-gradient(180deg,#2f6bff,#8fb2ff);border:0}.cf-col.neg i{background:#fdeced;border-color:#f8cfd1}
.cf-col>span{font-size:11px;color:var(--cf-muted);max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.cf-col .cf-tip{left:50%;top:0;display:none}.cf-col.on .cf-tip,.cf-col:hover .cf-tip{display:block}
.cf-bar{display:grid;grid-template-columns:minmax(0,8em) 1fr auto;gap:10px;align-items:center;margin:7px 0;font-size:13px}.cf-bar span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.cf-bar em{font-style:normal;font-weight:600;font-variant-numeric:tabular-nums}
.cf-bar-t{display:block;height:8px;background:#edf2fc;border-radius:8px;overflow:hidden}.cf-bar-t b{display:block;height:100%;border-radius:8px;background:linear-gradient(90deg,var(--cf-accent-2),var(--cf-accent))}.cf-bar-t b.neg{background:var(--cf-bad)}
.cf-prog{margin:4px 0}.cf-prog div{display:flex;justify-content:space-between;gap:8px;font-size:13px;margin-bottom:6px}.cf-prog em{font-style:normal;font-weight:600}
.cf-donut{display:flex;align-items:center;gap:16px;flex-wrap:wrap}.cf-donut svg{width:120px;height:120px;flex:none}.cf-donut ul{list-style:none;margin:0;padding:0;flex:1;min-width:120px;font-size:12.5px}.cf-donut li{display:flex;align-items:center;gap:8px;margin:5px 0}.cf-donut li i{width:9px;height:9px;border-radius:50%;flex:none}.cf-donut li em{margin-left:auto;font-style:normal;font-weight:600}
.cf-list{list-style:none;margin:0;padding:0}.cf-list li{display:flex;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid var(--cf-line)}.cf-list li:last-child{border:0}.cf-list i{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--cf-soft);color:var(--cf-accent);font-style:normal;font-weight:700;flex:none}
.cf-list b{display:block;font-weight:600;font-size:13.5px}.cf-list small{display:block}.cf-list em{margin-left:auto;font-style:normal;font-weight:650;white-space:nowrap}
.cf-line{display:block;width:100%;height:auto}`;

// Se inyecta como texto: solo usa globales del iframe.
function runtime() {
  const post = (message) => parent.postMessage(message, "*");
  const report = (message) => post({ type: "error", message: String(message).slice(0, 500) });
  addEventListener("error", (e) => report(e.message || "Error al ejecutar la vista"));
  addEventListener("unhandledrejection", (e) => report(e.reason?.message || e.reason));
  addEventListener("securitypolicyviolation", (e) => report("Bloqueado por seguridad: " + e.violatedDirective));
  const ok = (n) => n != null && n !== "" && Number.isFinite(+n);
  const num = (n) => ok(n) ? (+n).toLocaleString("es-MX", { maximumFractionDigits: 1 }) : "–";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const pct = (n) => ok(n) ? num(n) + " %" : "–";
  function money(n, moneda = window.DATA?.contexto?.moneda || "MXN") {
    if (!ok(n)) return "–";
    const digits = Math.abs(n) < 100 ? 2 : 0;
    try { return (+n).toLocaleString("es-MX", { style: "currency", currency: moneda, minimumFractionDigits: digits, maximumFractionDigits: digits }); }
    catch { return num(n) + " " + moneda; }
  }
  const fmtDe = (tipo) => (tipo === "dinero" || tipo === "money" ? money : tipo === "pct" ? pct : num);
  // Acepta [{label, value}] o números con opts.labels; descarta lo que no es cifra.
  const serie = (items, labels = []) => (Array.isArray(items) ? items : [])
    .map((p, i) => (p && typeof p === "object" ? p : { label: labels[i] ?? "", value: p }))
    .filter((p) => ok(p.value)).map((p) => ({ label: String(p.label ?? ""), value: +p.value }));
  const chip = (d) => ok(d) ? `<span class="cf-chip${+d < 0 ? " bad" : +d === 0 ? " flat" : ""}">${+d > 0 ? "+" : ""}${esc(pct(d))}</span>` : "";
  // El agente puede pasar un <span id="x"></span> para actualizarlo luego con su script.
  const valor = (v) => (/^<span id="[\w-]+"><\/span>$/.test(v) ? v : esc(v));
  const big = (value, delta) => (value == null || value === "" ? "" : `<div class="cf-big"><b>${valor(value)}</b>${chip(delta)}</div>`);
  const shown = (v, fmt) => (ok(v) ? fmt(v) : typeof v === "string" ? v : "");
  let uid = 0;
  const PALETA = ["#2f6bff", "#7aa2ff", "#b8cdff", "#1b2559", "#9aa6c2", "#dbe5ff"];

  function hbars(items, { fmt = num } = {}) {
    const s = serie(items);
    if (!s.length) return "";
    const max = Math.max(1e-9, ...s.map((i) => Math.abs(i.value)));
    return s.map((i) => `<div class="cf-bar"><span title="${esc(i.label)}">${esc(i.label)}</span><i class="cf-bar-t"><b class="${i.value < 0 ? "neg" : ""}" style="width:${Math.abs(i.value) / max * 100}%"></b></i><em>${esc(fmt(i.value))}</em></div>`).join("");
  }
  function area(items, { fmt = num, labels, compare, mini } = {}) {
    const s = serie(items, labels), c = serie(compare);
    if (s.length < 2) return "";
    const all = s.concat(c).map((p) => p.value);
    let lo = Math.min(...all), hi = Math.max(...all);
    // Margen generoso: variaciones chicas no deben verse como picos.
    const pad = Math.max((hi - lo) * 0.25, Math.abs(hi) * 0.08) || 1;
    lo = lo >= 0 && lo - pad < 0 ? 0 : lo - pad; hi += pad;
    const X = (i, n) => (n > 1 ? (i / (n - 1)) * 100 : 50), Y = (v) => 100 - ((v - lo) / (hi - lo)) * 100;
    const path = (p) => { // curva suave (Catmull-Rom a Bézier)
      const xy = p.map((q, i) => [X(i, p.length), Y(q.value)]);
      return xy.map(([x, y], i) => {
        if (!i) return `M${x},${y}`;
        const [a, b] = xy[i - 2] || xy[i - 1], [c1, d] = xy[i - 1], [e, f] = xy[i + 1] || [x, y];
        return `C${c1 + (x - a) / 6},${d + (y - b) / 6} ${x - (e - c1) / 6},${y - (f - d) / 6} ${x},${y}`;
      }).join("");
    };
    const id = "cfg" + ++uid, d = path(s), n = s.length;
    const step = Math.ceil(n / 6), last = s[n - 1];
    const pts = s.map((p, i) => [X(i, n), Y(p.value), p.label + ": " + fmt(p.value)]);
    return `<div class="cf-area${mini ? " mini" : ""}">${mini ? "" : `<div class="cf-y"><span>${esc(fmt(hi))}</span><span>${esc(fmt((hi + lo) / 2))}</span><span>${esc(fmt(lo))}</span></div>`}
<div class="cf-plot${mini ? " mini" : ""}" data-pts="${esc(JSON.stringify(pts))}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f6bff" stop-opacity=".28"/><stop offset="1" stop-color="#2f6bff" stop-opacity="0"/></linearGradient></defs>
${[0, 50, 100].map((y) => `<line x1="0" x2="100" y1="${y}" y2="${y}" stroke="#e8edf6" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`).join("")}
${c.length > 1 ? `<path d="${path(c)}" fill="none" stroke="#b8cdff" stroke-width="2" vector-effect="non-scaling-stroke"/>` : ""}
<path d="${d}L100,100L0,100Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="#2f6bff" stroke-width="2.5" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>
<i class="cf-dot" style="left:${pts[n - 1][0]}%;top:${pts[n - 1][1]}%"></i><span class="cf-tip" style="left:${Math.min(85, pts[n - 1][0])}%;top:${pts[n - 1][1]}%">${esc(fmt(last.value))}</span></div>
${mini ? "" : `<div class="cf-x">${s.map((p, i) => (i % step && i !== n - 1 ? "" : `<span>${esc(p.label)}</span>`)).join("")}</div>`}</div>`;
  }
  // Tooltip que sigue al puntero en las gráficas de área.
  addEventListener("pointermove", (e) => {
    const plot = e.target.closest?.(".cf-plot");
    if (!plot) return;
    const r = plot.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 100;
    const p = JSON.parse(plot.dataset.pts).reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
    Object.assign(plot.querySelector(".cf-dot").style, { left: p[0] + "%", top: p[1] + "%" });
    const tip = plot.querySelector(".cf-tip");
    Object.assign(tip.style, { left: Math.min(85, Math.max(15, p[0])) + "%", top: p[1] + "%" });
    tip.textContent = p[2];
  });

  window.cf = {
    num, esc, pct, money, hbars, area,
    kpi({ label, value, tipo, delta, fmt = fmtDe(tipo), sub, serie: sp } = {}) {
      const v = shown(value, fmt);
      return v ? `<section class="cf-card cf-kpi"><small>${esc(label)}</small>${big(v, delta)}${sub ? `<small>${esc(sub)}</small>` : ""}${sp ? area(sp, { fmt, mini: true }) : ""}</section>` : "";
    },
    stack: (cards) => ((cards = (cards || []).filter(Boolean)).length ? `<div class="cf-stack">${cards.join("")}</div>` : ""),
    hero({ title, value, text, pill, delta, fmt = num } = {}) {
      const v = shown(value, fmt);
      if (!v && !title) return "";
      return `<section class="cf-card cf-hero"><div class="cf-head"><h3>${esc(title)}</h3>${pill ? `<span class="cf-pill">${esc(pill)}</span>` : ""}</div>${big(v, delta)}${text ? `<p>${esc(text)}</p>` : ""}</section>`;
    },
    card(title, body, { pill, value, delta, wide } = {}) {
      if (!body && (value == null || value === "")) return "";
      return `<section class="cf-card${wide ? " cf-wide" : ""}"><div class="cf-head"><h3>${esc(title)}</h3>${pill ? `<span class="cf-pill">${esc(pill)}</span>` : ""}</div>${big(value, delta)}${body || ""}</section>`;
    },
    grid: (cards) => `<div class="cf-grid">${(cards || []).filter(Boolean).join("")}</div>`,
    bars(items, opts, legacyFmt) {
      // Firma anterior: bars(el, items, fmt) dibuja barras horizontales en el elemento.
      if (items?.nodeType) return void (items.innerHTML = hbars(opts, { fmt: legacyFmt }));
      const { fmt = num, highlight } = opts || {}, s = serie(items);
      if (!s.length) return "";
      const max = Math.max(1e-9, ...s.map((i) => Math.abs(i.value)));
      const on = ok(highlight) ? +highlight : s.reduce((a, p, i) => (p.value > s[a].value ? i : a), 0);
      return `<div class="cf-cols">${s.map((p, i) => `<div class="cf-col${i === on ? " on" : ""}${p.value < 0 ? " neg" : ""}" title="${esc(p.label)}: ${esc(fmt(p.value))}"><div><i style="height:${Math.max(4, (Math.abs(p.value) / max) * 100)}%"><span class="cf-tip">${esc(fmt(p.value))}</span></i></div><span>${esc(p.label)}</span></div>`).join("")}</div>`;
    },
    line(el, points, fmt = num) { el.innerHTML = area(points, { fmt }); },
    donut(items, { fmt = num } = {}) {
      const s = serie(items).filter((p) => p.value > 0), total = s.reduce((a, p) => a + p.value, 0);
      if (!total) return "";
      let acc = 0;
      const arcs = s.map((p, i) => { const len = (p.value / total) * 100, out = `<circle r="15.915" cx="21" cy="21" fill="none" stroke="${PALETA[i % PALETA.length]}" stroke-width="6" stroke-dasharray="${len} ${100 - len}" stroke-dashoffset="${25 - acc}"/>`; acc += len; return out; });
      return `<div class="cf-donut"><svg viewBox="0 0 42 42" role="img"><circle r="15.915" cx="21" cy="21" fill="none" stroke="#eef2fb" stroke-width="6"/>${arcs.join("")}<text x="21" y="22.5" text-anchor="middle" font-size="5" font-weight="700" fill="#1b2559">${esc(fmt(total))}</text></svg><ul>${s.map((p, i) => `<li><i style="background:${PALETA[i % PALETA.length]}"></i>${esc(p.label)}<em>${esc(pct(Math.round((p.value / total) * 100)))}</em></li>`).join("")}</ul></div>`;
    },
    progress(label, value, max, { fmt = num } = {}) {
      if (!ok(value) || !ok(max) || +max <= 0) return "";
      return `<div class="cf-prog"><div><span>${esc(label)}</span><em>${esc(fmt(value))} / ${esc(fmt(max))}</em></div><i class="cf-bar-t"><b style="width:${Math.min(100, Math.max(0, (value / max) * 100))}%"></b></i></div>`;
    },
    list(items) {
      const s = (items || []).filter((i) => i && i.label);
      return s.length ? `<ul class="cf-list">${s.map((i) => `<li><i>${esc(String(i.icon ?? i.label).trim().slice(0, i.icon ? 2 : 1).toUpperCase())}</i><div><b>${esc(i.label)}</b>${i.sub ? `<small>${esc(i.sub)}</small>` : ""}</div>${i.value != null && i.value !== "" ? `<em>${esc(i.value)}</em>` : ""}</li>`).join("")}</ul>` : "";
    },
  };
  // Pista llena de los deslizadores (--p), también al cambiar su valor por código.
  const fill = (r) => r.style.setProperty("--p", ((r.value - (r.min || 0)) / ((r.max || 100) - (r.min || 0))) * 100 + "%");
  addEventListener("input", (e) => e.target.type === "range" && fill(e.target));
  addEventListener("DOMContentLoaded", () => {
    const send = () => post({ type: "alto", h: Math.ceil(document.body.getBoundingClientRect().height) });
    new ResizeObserver(send).observe(document.body);
    new MutationObserver(() => document.querySelectorAll("input[type=range]").forEach(fill)).observe(document.body, { childList: true, subtree: true });
    document.querySelectorAll("input[type=range]").forEach(fill);
  });
}

export const lienzoDoc = (html, data) => `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${STYLE}</style><script>(${runtime})()</script><script>window.DATA=${safeJson(data)}</script></head><body>${html}</body></html>`;
