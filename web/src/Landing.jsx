import { useState } from "react";
import { ArrowRight, ArrowUpRight, ArrowUp, MousePointer2, ShoppingBag, Store, UserRound, Play, Monitor } from "lucide-react";
import "./landing.css";

const mascot = "/crewflow-mascot.webp";
const portrait = id => "/agentes/" + id + ".webp";
const stores = [
  { name: "Pliegue Estudio", type: "Tienda online", href: "/?demo=online#/ventas/pedidos", icon: ShoppingBag, image: "disenador_oferta", desc: "Una papelería de Guadalajara con 52 pedidos. Explora qué se vende y qué falta por entregar." },
  { name: "La Esquina a Granel", type: "Tienda física", href: "/?demo=fisica#/ventas/pos", icon: Store, image: "ventas_conversion", desc: "Un comercio de Puebla con 168 ventas de mostrador. Arma un ticket y revisa su historial." }
];
const stages = [
  { label: "Investigar", role: "Predicción de demanda", title: "¿Qué se vende junto?", text: "Reviso los pedidos para identificar productos que suelen salir juntos.", result: "Combinación candidata: libreta + pluma." },
  { label: "Diseñar", role: "Diseño de oferta", title: "Un kit para regalar.", text: "Tomo la combinación y preparo una oferta para quienes buscan un regalo.", result: "Propuesta: libreta, pluma y envoltura." },
  { label: "Revisar", role: "Análisis financiero", title: "¿Qué margen deja?", text: "Comparo el precio propuesto con el costo total antes de lanzar el kit.", result: "$250 de precio − $150 de costo = $100 de margen." }
];
function Mascot({className = "", alt = ""}) {
  return <span className={"cfMascot " + className}><img src={mascot} alt={alt}/></span>;
}
function Brand() {
  return <a href="#inicio" className="cfBrand" aria-label="CrewFlow, inicio"><Mascot/>CrewFlow</a>;
}
function Handles() {
  return <span className="cfHandles" aria-hidden="true"><i/><i/><i/><i/></span>;
}
function Agent({id, className}) {
  return <img className={"cfFloat " + className} src={portrait(id)} alt="" draggable="false"/>;
}
function Hero() {
  return <section className="cfPoster" id="inicio" aria-labelledby="cfTitle">
    <div className="cfHeroBrand"><Brand/></div>
    <div className="cfHeadline"><h1 id="cfTitle"><sup aria-hidden="true">✦</sup>TU EQUIPO<br/> DE IA.</h1><p>15 AGENTES DE IA PARA TU NEGOCIO</p></div>
    <div className="cfSky" aria-hidden="true">
      <div className="cfWindow"><i/><i/><i/></div>
      <div className="cfTile"><Handles/><b>∿</b></div>
      <div className="cfWord">CrewFlow</div><div className="cfFloorShadow"/>
      <Agent id="investigador_mercado" className="cfScout"/><Agent id="disenador_oferta" className="cfGift"/>
      <Mascot className="cfStar"/>
      <Agent id="planificador_campanas" className="cfHorn"/><Agent id="analista_financiero" className="cfCalc"/>
    </div>
    <div className="cfHeroFoot"><div><p>Explora las demos · Sin registro</p><div className="cfButtons">{stores.map(({type,href,icon:Icon})=><a href={href} key={type}><Icon size={17}/>{type}<ArrowUpRight size={16}/></a>)}</div></div><a className="cfDiscover" href="#mision">Conoce al equipo ↓</a></div>
  </section>;
}
function Mission() {
  const [active,setActive]=useState(0);
  const stage=stages[active];
  return <section id="mision" className="cfMission">
    <header className="cfStrip"><Brand/><span>CrewFlow / Misión interactiva</span><nav aria-label="Explorar CrewFlow"><a href="#panel" aria-label="Explorar la misión"><Play/></a><a href="#demos" aria-label="Ver las demos"><Monitor/></a><a href="/?vista=acceso" aria-label="Entrar a mi espacio"><UserRound/></a></nav></header>
    <div className="cfSpread"><div className="cfDisk"/><div className="cfOrbit"/><div className="cfDust" aria-hidden="true"><b>✦</b><b>✦</b></div>
      <div className="cfGreeting"><h2>Hola <span>→</span><br/>tu <em>equipo<Handles/><MousePointer2 aria-hidden="true"/></em><br/>ya llegó.</h2><p>Dale una pregunta a tu equipo. Tus agentes analizan los datos, diseñan una propuesta y revisan las cuentas contigo.</p></div>
      <div className="cfLab"><Agent id="creador_contenido" className="cfCamera"/><Agent id="procesos_calidad" className="cfClipboard"/><Mascot className="cfHost"/>
        <div className="cfGlass" id="panel"><p>Misión de ejemplo · Pliegue Estudio</p><h3>¿Qué paquete lanzamos?</h3><div className="cfSteps" role="group" aria-label="Etapas de la misión">{stages.map(({label},i)=><button key={label} aria-pressed={active===i} onClick={()=>setActive(i)}>{label}</button>)}</div>
          <div className="cfStage" aria-live="polite"><small>{stage.role}</small><h4>{stage.title}</h4><p>{stage.text}</p><strong>{stage.result}</strong></div></div>
      </div>
    </div>
  </section>;
}
export default function Landing() {
  return <main className="cfLanding"><Hero/><Mission/>
    <section className="cfDemos" id="demos"><p>Demos de acceso libre</p><h2>Entra a la tienda.</h2><div className="cfStores">{stores.map(({type,name,href,desc,image})=><a key={name} href={href}><span>{type}</span><img loading="lazy" src={portrait(image)} alt=""/><h3>{name}</h3><p>{desc}</p><strong>Abrir demo <ArrowRight/></strong></a>)}</div></section>
    <footer className="cfFooter"><Brand/><a href="#inicio">Volver arriba <ArrowUp size={15}/></a></footer></main>;
}
