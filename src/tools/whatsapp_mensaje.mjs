import { z } from "zod";

export default {
  name: "whatsapp_mensaje",
  agentes: ["ventas_conversion", "fidelizacion"],
  descripcion:
    "Prepara un mensaje de WhatsApp (promoción, seguimiento o recordatorio) listo para que el dueño lo envíe. " +
    "No envía nada: el dueño abre el enlace y elige el contacto. No incluyas nombres ni teléfonos de clientes.",
  input: z.object({
    texto: z.string().min(1).max(1500).describe("Mensaje completo, cálido y corto, en español"),
    cupon: z.string().max(40).optional().describe("Código de cupón opcional que se agrega al final"),
  }),
  disponible: () => true,
  async run({ texto, cupon }) {
    const mensaje = cupon ? `${texto}\n\nCupón: ${cupon}` : texto;
    return {
      resumen: `Mensaje de WhatsApp listo para que el dueño lo envíe (${mensaje.length} caracteres).`,
      accion: {
        servicio: "WhatsApp",
        titulo: "Enviar mensaje por WhatsApp",
        detalle: mensaje,
        url: `https://wa.me/?text=${encodeURIComponent(mensaje)}`,
        estado: "pendiente",
      },
    };
  },
};
