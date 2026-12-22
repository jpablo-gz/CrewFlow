import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { contactoListo } from "./web/src/contacto.js";

// Sin el contacto real no se publica: todos los botones llevarían a un enlace roto.
const contacto = { name: "contacto", apply: "build", config() { if (!contactoListo()) throw new Error("Falta el usuario real de Instagram en web/src/contacto.js."); } };

export default defineConfig({
  root: "web",
  base: "./",
  plugins: [react(), contacto],
  build: { outDir: "dist", emptyOutDir: true, assetsInlineLimit: 0, rollupOptions: { input: ["web/index.html", "web/tienda.html", "web/pedido.html"] } },
  server: {
    port: 5173,
    fs: { allow: [".."] },
    proxy: { "/api": "http://localhost:3000" },
  },
});
