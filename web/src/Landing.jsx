import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, MousePointer2, ShoppingBag, Store, UserRound, Play, Monitor, Check, RotateCcw } from "lucide-react";
import BotonMensaje from "./components/BotonMensaje.jsx";
import { ES_INSTAGRAM, GIROS, INSTAGRAM, mensajeCaja, mensajePlan, PERFIL, PROBLEMAS } from "./contacto.js";
import { PLANES } from "../../src/planes.mjs";
import "./landing.css";

const mascot = "/crewflow-mascot.webp";
const portrait = id => "/agentes/" + id + ".webp";
const stores = [
  { name: "Gorras Norte", type: "Tienda de ropa", href: "./tienda.html?demo=ropa", icon: ShoppingBag, image: "ventas_conversion", desc: "Gorras y playeras con tallas y colores. Cobra, haz un corte e importa un archivo de ventas." },
  { name: "Antojitos Luna", type: "Negocio de comida", href: "./tienda.html?demo=comida", icon: Store, image: "planificador_operaciones", desc: "Tacos, tortas y bebidas con recetas. Cada venta descuenta sus insumos." }
];
// Ejemplos del tipo de propuesta que calcula src/consejo.mjs; no son datos de un cliente.
const propuestas = [
  { id: "planificador_operaciones", name: "Bruno, inventario", text: "La gorra negra alcanza para un día. Compra 30." },
  { id: "analista_financiero", name: "Valeria, finanzas", text: "La chamarra te deja 38%. Súbela de $899 a $949." },
  { id: "ventas_conversion", name: "Sofía, ventas", text: "Tienes 69 sudaderas sin moverse. Rebájalas a $579." },
  { id: "planificador_campanas", name: "Mateo, marketing", text: "La gorra clásica es la más pedida. Publícala hoy." }
];
const lastStep = propuestas.length * 2 + 1;
// paso 2i+1 = escribiendo, 2i+2 = mensaje i visible, lastStep = cierre (~9 s en total)
const stepAt = s => 400 + Math.floor((s - 1) / 2) * 2100 + (s % 2 ? 0 : 900);
function Shown({show, children}) {
  // el fantasma reserva el alto para que el panel no brinque; solo el texto real entra al aria-live
  return <span className="cfSlot"><span aria-hidden="true">{children}</span>{show && <span>{children}</span>}</span>;
}
function Propuestas() {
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
    <p><i className="cfLive" aria-hidden="true"/>Por aprobar hoy</p>
    <h3>Tu equipo propone</h3>
    <ol aria-live="polite" aria-label="Propuestas del equipo">{propuestas.map(({id,name,text},i)=>
      <li key={id} aria-atomic="true" className={step === 2*i+1 ? "typing" : step >= 2*i+2 ? "shown" : ""}>
        <img src={portrait(id)} alt=""/><b>{name}</b><i className="cfDots" aria-hidden="true"><i/><i/><i/></i><Shown show={step >= 2*i+2}>{text}</Shown>
      </li>)}
    </ol>
    <div className={"cfDeal" + (done ? " shown" : "")} aria-live="polite" aria-atomic="true"><Check aria-hidden="true"/><Shown show={done}><b>Tú decides:</b> nada cambia hasta que lo apruebas.</Shown></div>
    <footer><small>Ejemplo con una tienda de ropa</small><button type="button" style={{visibility: done ? "visible" : "hidden"}} onClick={() => { setStep(0); setRun(r => r + 1); }}><RotateCcw aria-hidden="true"/>Ver otra vez</button></footer>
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
    <div className="cfHeroBrand"><Brand/><nav className="cfAcceso" aria-label="Tu cuenta"><a href="./?vista=acceso">Entrar</a></nav></div>
    <div className="cfHeadline"><h1 id="cfTitle"><sup aria-hidden="true">✦</sup>TU EQUIPO<br/> DE IA.</h1><p>Caja, inventario y cuatro especialistas para tu negocio</p><a className="cfBoton" href="#dinamica">Mándanos mensaje</a></div>
    <div className="cfSky" aria-hidden="true">
      <div className="cfWindow"><i/><i/><i/></div>
      <div className="cfWord">CrewFlow</div><div className="cfFloorShadow"/>
      <Agent id="ventas_conversion" className="cfScout"/><Agent id="planificador_operaciones" className="cfGift"/>
      <Mascot className="cfStar"/>
      <Agent id="planificador_campanas" className="cfHorn"/><Agent id="analista_financiero" className="cfCalc"/>
    </div>
    <div className="cfHeroFoot">
      <div><p>Prueba un negocio de ejemplo, sin registro</p><div className="cfButtons">{stores.map(({type,href,icon:Icon})=><a href={href} key={type}><Icon size={17}/>{type}<ArrowUpRight size={16}/></a>)}</div></div>
    </div>
  </section>;
}
function Mission() {
  return <section id="mision" className="cfMission">
    <header className="cfStrip"><Brand/><span>Punto de venta con IA</span><nav aria-label="Explorar CrewFlow"><a href="#panel" aria-label="Ver qué propone el equipo"><Play/></a><a href="#demos" aria-label="Ver las demos"><Monitor/></a><a href="./?vista=acceso" aria-label="Entrar a mi tienda"><UserRound/></a></nav></header>
    <div className="cfSpread"><div className="cfDisk"/><div className="cfOrbit"/><div className="cfDust" aria-hidden="true"><b>✦</b><b>✦</b></div>
      <div className="cfGreeting"><h2>Hola <span>→</span><br/>tu <em>equipo<Handles/><MousePointer2 aria-hidden="true"/></em><br/>ya llegó.</h2><p>Cobra, aunque se vaya el internet. Tu equipo revisa las ventas y el inventario, y te dice qué comprar, qué precio ajustar y qué publicar.</p></div>
      <div className="cfLab"><Agent id="planificador_campanas" className="cfCamera"/><Agent id="analista_financiero" className="cfClipboard"/><Mascot className="cfHost"/>
        <Propuestas/>
      </div>
    </div>
  </section>;
}
// lucide ya no incluye logotipos de marcas.
function LogoInstagram() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/></svg>;
}
function Dinamica() {
  const [problema, setProblema] = useState(null);
  const [giro, setGiro] = useState(null);
  const mensaje = problema && giro && mensajeCaja(giro, problema);
  return <section className="cfSueno" id="dinamica" aria-labelledby="cfSuenoTitulo">
    <p className="cfEtiqueta">Tres toques y listo</p><h2 id="cfSuenoTitulo">¿Qué te quita el sueño?</h2>
    <fieldset className="cfProblemas"><legend>1. Elige tu problema</legend><div>{PROBLEMAS.map(p=>
      <label key={p.nombre}><input type="radio" name="problema" checked={problema === p} onChange={()=>setProblema(p)}/><img src={portrait(p.retrato)} alt=""/><b>{p.texto}</b></label>)}</div>
    </fieldset>
    <div className="cfPlatica">
      <div>
        <div className="cfResponde" aria-live="polite">{problema
          ? <><img key={problema.nombre} src={portrait(problema.retrato)} alt=""/><p><b>{problema.nombre}</b>{problema.respuesta}</p></>
          : <p>Elige uno y te contesta quien lo resuelve.</p>}</div>
        <fieldset className="cfGiros"><legend>2. ¿Qué vendes?</legend><div>{Object.keys(GIROS).map(g=>
          <label key={g}><input type="radio" name="giro" checked={giro === g} onChange={()=>setGiro(g)}/>{g}</label>)}</div>
        </fieldset>
      </div>
      <div className="cfEnviar"><h3>3. Manda tu mensaje</h3>
        <p className={mensaje ? "cfMio" : "cfMio vacio"} aria-live="polite">{mensaje || "Aquí aparece tu mensaje, ya escrito."}</p>
        {mensaje && <>
          {ES_INSTAGRAM && <small>Copiamos tu mensaje: solo pégalo en el chat.</small>}
          <BotonMensaje className={ES_INSTAGRAM ? "cfBoton insta" : "cfBoton"} mensaje={mensaje}>{ES_INSTAGRAM && <LogoInstagram/>}Mandar mensaje</BotonMensaje>
          <a className="cfPerfil" href={PERFIL} target="_blank" rel="noreferrer">@{INSTAGRAM}</a>
        </>}
      </div>
    </div>
  </section>;
}
function Precios() {
  return <section className="cfPrecios" id="precios" aria-labelledby="cfPreciosTitulo">
    <p className="cfEtiqueta">Precios</p><h2 id="cfPreciosTitulo">Elige tu plan.</h2>
    <div className="cfPlanes">{Object.values(PLANES).map(p=><article key={p.nombre}>
      <h3>{p.nombre}</h3><p className="cfPrecio"><strong>${p.precio}</strong> al mes, IVA incluido</p><p>{p.incluye}</p>
      <div><BotonMensaje className="cfBoton" mensaje={mensajePlan(p)}/></div>
    </article>)}</div>
    <h3 className="cfAsi">Así empiezas</h3>
    <ol className="cfPasos"><li>Mándanos mensaje con la palabra <b>CAJA</b>.</li><li>Nos pasas tu lista de productos.</li><li>Te dejamos tu negocio configurado.</li></ol>
  </section>;
}
export default function Landing() {
  return <main className="cfLanding"><Hero/><Mission/>
    <section className="cfDemos" id="demos"><p>Tiendas de ejemplo</p><h2>Entra a la tienda.</h2><div className="cfStores">{stores.map(({type,name,href,desc,image})=><a key={name} href={href}><span>{type}</span><img loading="lazy" src={portrait(image)} alt=""/><h3>{name}</h3><p>{desc}</p><strong>Abrir demo <ArrowRight/></strong></a>)}</div></section>
    <Dinamica/><Precios/>
    <section className="cfCierre"><h2>¿Lo vemos con tu negocio?</h2><BotonMensaje className="cfBoton"/></section>
    <footer className="cfFooter"><Brand/><a href="./?vista=acceso">Entrar a mi tienda</a></footer></main>;
}
