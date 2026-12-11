// En el navegador solo corre el modo demo: los esquemas sirven como
// identificadores, no se valida nada. Este sustituto evita incluir zod (~85 KB).
const make = () => {
  const p = new Proxy(function () {}, { get: (_, k) => (k === "then" ? undefined : make()), apply: () => make() });
  return p;
};
export const z = make();
export default z;
