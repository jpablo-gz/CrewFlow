// Portada y acceso. La tienda vive en tienda.html y el catálogo público en pedido.html.
import { createRoot } from "react-dom/client";
import Account from "./Account.jsx";
import Landing from "./Landing.jsx";
import "./styles.css";

const consulta = new URLSearchParams(location.search);
const abrir = (raiz) => createRoot(document.getElementById("root")).render(raiz);

if (consulta.has("demo")) location.replace("./tienda.html?demo"); // Enlaces de las demos anteriores.
else if (location.hash.startsWith("#/restablecer/") || ["acceso", "cuenta"].includes(consulta.get("vista"))) abrir(<Account />);
else
  // Quien ya tiene sesión va directo a su tienda. Sin respuesta del servidor se muestra la portada.
  fetch("/api/account", { cache: "no-store" }).then((r) => r.json()).then(({ user }) => (user ? location.replace("./tienda.html") : abrir(<Landing />)), () => abrir(<Landing />));
