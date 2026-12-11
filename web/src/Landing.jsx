import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, ArrowUp, MousePointer2, ShoppingBag, Store, UserRound, Play, Monitor, Check, RotateCcw } from "lucide-react";
import "./landing.css";

const mascot = "/crewflow-mascot.webp";
const portrait = id => "/agentes/" + id + ".webp";
const stores = [
  { name: "Pliegue Estudio", type: "Tienda online", href: "/?demo=online#/ventas/pedidos", icon: ShoppingBag, image: "disenador_oferta", desc: "Una papelería de Guadalajara con 52 pedidos. Explora qué se vende y qué falta por entregar." },
  { name: "La Esquina a Granel", type: "Tienda física", href: "/?demo=fisica#/ventas/pos", icon: Store, image: "ventas_conversion", desc: "Un comercio de Puebla con 168 ventas de mostrador. Arma un ticket y revisa su historial." }
];
// Datos del demo Pliegue Estudio (storeDemos.js): Cuaderno Horizonte $245 (82+16), Set de postales $120 (34+8).
const meeting = [
  { id: "prediccion_demanda", name: "Demanda", text: "El Cuaderno Horizonte y el Set de postales se piden juntos." },
  { id: "disenador_oferta", name: "Oferta", text: "Hagamos un kit de regalo: $329 en vez de $365 por separado." },
  { id: "analista_financiero", name: "Finanzas", text: "Con empaque cuesta $140. Deja $189 por kit, sí conviene." },
  { id: "planificador_operaciones", name: "Operaciones", text: "@Finanzas va. Dejo kits armados para enviar el mismo día." }
];
const lastStep = meeting.length * 2 + 1;
// paso 2i+1 = escribiendo, 2i+2 = mensaje i visible, lastStep = acuerdo (~9 s en total)
const stepAt = s => 400 + Math.floor((s - 1) / 2) * 2100 + (s % 2 ? 0 : 900);
function Shown({show, children}) {
  // el fantasma reserva el alto para que el panel no brinque; solo el texto real entra al aria-live
  return <span className="cfSlot"><span aria-hidden="true">{children}</span>{show && <span>{children}</span>}</span>;
}
function TeamRoom() {
  const ref = useRef(null);
  const [step, setStep] = useState(0);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setStep(lastStep); return; }
    const timers = [];
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      for (let s = 1; s <= lastStep; s++) timers.push(setTimeout(() => setStep(s), stepAt(s)));
    }, {threshold: .4});
    io.observe(ref.current);
    return () => { io.disconnect(); timers.forEach(clearTimeout); };
  }, [run]);
  const done = step >= lastStep;
  return <div className="cfGlass cfRoom" id="panel" ref={ref}>
    <p><i className="cfLive" aria-hidden="true"/>Sala del equipo · en vivo</p>
    <h3>¿Qué paquete lanzamos?</h3>
    <ol aria-live="polite" aria-label="Conversación de los agentes">{meeting.map(({id,name,text},i)=>
      <li key={id} aria-atomic="true" className={step === 2*i+1 ? "typing" : step >= 2*i+2 ? "shown" : ""}>
        <img src={portrait(id)} alt=""/><b>{name}</b><i className="cfDots" aria-hidden="true"><i/><i/><i/></i><Shown show={step >= 2*i+2}>{text}</Shown>
      </li>)}
    </ol>
    <div className={"cfDeal" + (done ? " shown" : "")} aria-live="polite" aria-atomic="true"><Check aria-hidden="true"/><Shown show={done}><b>Acuerdo:</b> kit Horizonte a $329, armado y listo para envío.</Shown></div>
    <footer><small>Junta de ejemplo · Pliegue Estudio<br/>4 agentes · 1 acuerdo</small><button type="button" style={{visibility: done ? "visible" : "hidden"}} onClick={() => { setStep(0); setRun(r => r + 1); }}><RotateCcw aria-hidden="true"/>Ver otra vez</button></footer>
  </div>;
}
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
      <div className="cfWord">CrewFlow</div><div className="cfFloorShadow"/>
      <Agent id="investigador_mercado" className="cfScout"/><Agent id="disenador_oferta" className="cfGift"/>
      <Mascot className="cfStar"/>
      <Agent id="planificador_campanas" className="cfHorn"/><Agent id="analista_financiero" className="cfCalc"/>
    </div>
    <div className="cfHeroFoot"><div><p>Explora las demos · Sin registro</p><div className="cfButtons">{stores.map(({type,href,icon:Icon})=><a href={href} key={type}><Icon size={17}/>{type}<ArrowUpRight size={16}/></a>)}</div></div><a className="cfDiscover" href="#mision" style={{display:"none"}}>Conoce al equipo ↓</a></div>
  </section>;
}
function Mission() {
  return <section id="mision" className="cfMission">
    <header className="cfStrip"><Brand/><span>CrewFlow / Sala del equipo</span><nav aria-label="Explorar CrewFlow"><a href="#panel" aria-label="Ver la sala del equipo"><Play/></a><a href="#demos" aria-label="Ver las demos"><Monitor/></a><a href="/?vista=acceso" aria-label="Entrar a mi espacio"><UserRound/></a></nav></header>
    <div className="cfSpread"><div className="cfDisk"/><div className="cfOrbit"/><div className="cfDust" aria-hidden="true"><b>✦</b><b>✦</b></div>
      <div className="cfGreeting"><h2>Hola <span>→</span><br/>tu <em>equipo<Handles/><MousePointer2 aria-hidden="true"/></em><br/>ya llegó.</h2><p>Dale una pregunta a tu equipo. Tus agentes analizan los datos, diseñan una propuesta y revisan las cuentas contigo.</p></div>
      <div className="cfLab"><Agent id="creador_contenido" className="cfCamera"/><Agent id="procesos_calidad" className="cfClipboard"/><Mascot className="cfHost"/>
        <TeamRoom/>
      </div>
    </div>
  </section>;
}
export default function Landing() {
  return <main className="cfLanding"><Hero/><Mission/>
    <section className="cfDemos" id="demos"><p>Demos de acceso libre</p><h2>Entra a la tienda.</h2><div className="cfStores">{stores.map(({type,name,href,desc,image})=><a key={name} href={href}><span>{type}</span><img loading="lazy" src={portrait(image)} alt=""/><h3>{name}</h3><p>{desc}</p><strong>Abrir demo <ArrowRight/></strong></a>)}</div></section>
    <footer className="cfFooter"><Brand/><a href="#inicio" style={{display:"none"}}>Volver arriba <ArrowUp size={15}/></a></footer></main>;
}
