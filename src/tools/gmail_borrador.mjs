import { z } from "zod";

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export default {
  name: "gmail_borrador",
  agentes: ["proveedores_compras", "ventas_conversion"],
  descripcion:
    "Prepara un borrador de correo en Gmail (p. ej. pedido o cotización a un proveedor). No lo envía: el dueño lo revisa y lo manda. " +
    "Si das el nombre de un proveedor del perfil, se usa su correo si lo tiene registrado.",
  input: z.object({
    proveedor: z.string().max(200).optional().describe("Nombre del proveedor tal como aparece en el perfil (opcional)"),
    asunto: z.string().min(1).max(200).describe("Asunto del correo"),
    cuerpo: z.string().min(1).max(5000).describe("Texto completo del correo, en español"),
  }),
  disponible: () => true,
  async run({ proveedor, asunto, cuerpo }, ctx = {}) {
    const p = proveedor && (ctx.profile?.proveedores ?? []).find((x) => x.proveedor && norm(x.proveedor) === norm(proveedor));
    const to = (p && JSON.stringify(p).match(EMAIL)?.[0]) || "";
    const q = { view: "cm", fs: "1", to, su: asunto, body: cuerpo };
    const url = "https://mail.google.com/mail/?" + Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
    return {
      resumen: `Borrador de Gmail listo${to ? ` para ${p.proveedor}` : " (el dueño elige el destinatario)"}: "${asunto}".`.slice(0, 300),
      accion: {
        servicio: "Gmail",
        titulo: `Correo: ${asunto}`,
        detalle: `${to ? `Para: ${to}\n` : ""}Asunto: ${asunto}\n\n${cuerpo}\n\n(Si hay orden de compra en PDF, descárgala de Archivos y adjúntala antes de enviar.)`,
        url,
        estado: "pendiente",
      },
    };
  },
};
