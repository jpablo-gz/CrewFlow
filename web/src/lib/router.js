// Enrutador por hash: funciona igual en el servidor local y en la versión publicada estática.
import { useEffect, useState } from "react";

const read = () => {
  const raw = decodeURIComponent((window.location.hash || "#/").replace(/^#/, "")) || "/";
  return raw.split("/").filter(Boolean);
};

export function useRoute() {
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const on = () => { setParts(read()); window.scrollTo?.(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return parts;
}

export const href = (path) => "#" + (path.startsWith("/") ? path : "/" + path);
export const navigate = (path) => { window.location.hash = href(path).slice(1); };
