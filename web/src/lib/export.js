export function download(name, text, type = "text/plain;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function deliverableText(m, key) {
  const result = key === "resultado" ? m.final : m.entregables[key];
  return `${m.modo === "demo" ? "DEMO · Datos ficticios\n\n" : ""}# ${result.titulo || key}\n\n${result.resultado_principal || result.entregable || result.resumen}\n\n## Datos y supuestos\n\n${(result.supuestos_y_faltantes || result.supuestos || []).map((s) => "- " + s).join("\n")}\n\n${(result.fuentes || []).map((f) => `${f.titulo} · ${f.url} · ${f.fecha}`).join("\n")}\n\n${(result.acciones || []).map((a) => `${a.prioridad}. ${a.accion} · ${a.cuando} · ${a.responsable}`).join("\n")}`;
}
