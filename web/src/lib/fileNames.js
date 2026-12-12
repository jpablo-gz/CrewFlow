const plain = (s) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// Solo la etiqueta de presentación: el nombre de descarga permanece intacto.
export function fileDisplayName(name = "", business = "", limit = 46) {
  const base = name.replace(/\.[a-z0-9]{1,8}$/i, "");
  const words = base.replace(/[_-]+/g, " ").trim().split(/\s+/);
  const company = business.replace(/[_-]+/g, " ").trim().split(/\s+/).filter(Boolean);
  if (company.length && words.length > company.length &&
      plain(words.slice(-company.length).join(" ")) === plain(company.join(" "))) {
    words.splice(-company.length);
  }
  let title = words.join(" ").replace(/^orden compra\b/i, "Orden de compra").trim();
  if (!title) title = "Archivo";
  title = title.charAt(0).toUpperCase() + title.slice(1);
  if (title.length <= limit) return title;
  const cut = title.slice(0, limit - 1);
  const space = cut.lastIndexOf(" ");
  return (space > limit / 2 ? cut.slice(0, space) : cut).trimEnd() + "…";
}
