import GesturePortrait from "./GesturePortrait.jsx";
import { byId } from "../lib/agents.js";
import { href } from "../lib/router.js";

const cast = [
  { id: "disenador_oferta", label: "Oferta", position: "offer" },
  { id: "creador_contenido", label: "Contenido", position: "creative" },
  { id: "investigador_mercado", label: "Investigación", position: "research" },
];

export default function CrewCover({ children, interactive = true, estados = {} }) {
  return (
    <section className="crewCover">
      <div className="coverCopy">{children}</div>
      <div className="crewSet">
        <span aria-hidden="true" className="crewInitials">Cf</span>
        <span aria-hidden="true" className="crewOrbit" />
        <span aria-hidden="true" className="crewPodium" />
        {cast.map(({ id, label, position }) => interactive ? (
          <a key={id} className={`castMate ${position}`} href={href(`/equipo/${id}`)} aria-label={`Conocer a ${byId[id].nombre}`}>
            <GesturePortrait id={id} size={384} working={estados[id] === "Activo"} alt="" replay={!interactive} />
            <span className="castLabel">{label} ↗</span>
          </a>
        ) : (
          <div key={id} className={`castMate ${position}`}>
            <GesturePortrait id={id} size={384} working={estados[id] === "Activo"} alt="" replay={!interactive} />
          </div>
        ))}
      </div>
    </section>
  );
}
