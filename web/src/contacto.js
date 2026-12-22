// Único lugar del contacto: usuario de Instagram sin @. Para usar WhatsApp, pon en WHATSAPP 52 y los 10 dígitos.
export const INSTAGRAM = "thecrewflowteam";
const WHATSAPP = "";

export const contactoListo = (instagram = INSTAGRAM, whatsapp = WHATSAPP) =>
  /^(?!USUARIO_PENDIENTE$)[\w.]{1,30}$/.test(instagram) && /^(\d{11,15})?$/.test(whatsapp);
/** WhatsApp abre con el mensaje escrito. Los enlaces de Instagram no lo permiten: ahí se copia. */
export const enlace = (mensaje, instagram = INSTAGRAM, whatsapp = WHATSAPP) =>
  whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(mensaje)}` : `https://ig.me/m/${instagram}`;
export const PERFIL = `https://www.instagram.com/${INSTAGRAM}/`;
export const ES_INSTAGRAM = !WHATSAPP;

export const SALUDO = "Hola, quiero mi CAJA.";
export const PROBLEMAS = [
  { retrato: "analista_financiero", nombre: "Valeria", texto: "No sé cuánto gano", respuesta: "Siéntate. Primero vemos tus números." },
  { retrato: "planificador_operaciones", nombre: "Bruno", texto: "Se me acaba lo que más vendo", respuesta: "¡Yo te aviso antes! Vivo preocupado por eso." },
  { retrato: "ventas_conversion", nombre: "Sofía", texto: "Tengo mercancía que no se mueve", respuesta: "Dime cuál es y vemos cómo sacarla." },
  { retrato: "planificador_campanas", nombre: "Mateo", texto: "No sé qué publicar", respuesta: "¡Por fin alguien pregunta! Yo te preparo las publicaciones." },
];
export const GIROS = { Ropa: "Vendo ropa", Comida: "Vendo comida", Abarrotes: "Vendo abarrotes", Belleza: "Vendo productos de belleza", Otro: "Tengo un negocio" };
export const mensajeCaja = (giro, { texto }) =>
  `${SALUDO} ${GIROS[giro]} y ${texto[0].toLowerCase()}${texto.slice(1)}.`.replace("Tengo un negocio y tengo", "Tengo un negocio y");
export const mensajePlan = ({ nombre, precio }) => `${SALUDO} Me interesa el plan "${nombre}" de $${precio} al mes.`;

/** Copia en el mismo clic: navigator.clipboard es asíncrono y falla cuando el chat ya tomó el foco. */
export function copiar(texto) {
  const foco = document.activeElement;
  const campo = document.createElement("textarea");
  campo.value = texto;
  campo.style.cssText = "position:fixed;top:0;opacity:0";
  document.body.append(campo);
  campo.select();
  try { return document.execCommand("copy"); } catch { return false; } finally { campo.remove(); foco?.focus({ preventScroll: true }); }
}
