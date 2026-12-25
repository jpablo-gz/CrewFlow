import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Check, Coins, FileSpreadsheet, MessageCircle, MousePointer2, RotateCcw, ShoppingBag, Store, WifiOff } from "lucide-react";
import BotonMensaje from "./components/BotonMensaje.jsx";
import { ES_INSTAGRAM, GIROS, INSTAGRAM, mensajeCaja, mensajePlan, PERFIL, PROBLEMAS } from "./contacto.js";
import { PLANES } from "../../src/planes.mjs";
import "./landing.css";

const mascot = "/crewflow-mascot.webp";
const portrait = id => "/agentes/" + id + ".webp";
const stores = [
  { name: "Gorras Norte", type: "Tienda de ropa", href: "./tienda.html?demo=ropa", icon: ShoppingBag, image: "ventas_conversion", desc: "Gorras, playeras y sudaderas con tallas y colores. Cobra, haz un corte e importa un archivo de ventas." },
  { name: "Antojitos Luna", type: "Negocio de comida", href: "./tienda.html?demo=comida", icon: Store, image: "planificador_operaciones", desc: "Tacos, tortas y bebidas con recetas. Vende un platillo y mira cómo se descuentan sus insumos." }
];
// Ejemplos del tipo de propuesta que calcula src/consejo.mjs; no son datos de un cliente.
const propuestas = [
  { id: "planificador_operaciones", name: "Bruno, inventario", text: "La gorra negra alcanza para un día. Compra 30." },
  { id: "analista_financiero", name: "Valeria, finanzas", text: "La chamarra te deja 38%. Súbela de $899 a $949." },
  { id: "ventas_conversion", name: "Sofía, ventas", text: "Tienes 69 sudaderas sin moverse. Rebájalas a $579." },
  { id: "planificador_campanas", name: "Mateo, marketing", text: "La gorra clásica es la más pedida. Publícala hoy." }
];
const equipo = [
  { id: "analista_financiero", name: "Valeria", role: "Finanzas", desc: "Cuida tus márgenes, tu caja y tus precios. Te avisa qué producto te deja menos." },
  { id: "planificador_operaciones", name: "Bruno", role: "Inventario y compras", desc: "Ve qué se está acabando y te dice qué comprar, cuánto y cuándo." },
  { id: "ventas_conversion", name: "Sofía", role: "Ventas y clientes", desc: "Encuentra qué se vende, qué no se mueve y a qué precio rebajarlo." },
  { id: "planificador_campanas", name: "Mateo", role: "Marketing", desc: "Elige qué producto anunciar y te deja el texto listo para publicar." }
];
// Recorrido por el producto. Las capturas son recortes de docs/readme, de la tienda de ejemplo.
const escenas = [
  { id: "importar", w: 1000, h: 533, title: "Trae lo que ya tienes.", word: "Excel", desc: "Importa ventas y productos de Excel, CSV u otro punto de venta. CrewFlow reconoce las columnas y detecta las ventas repetidas.", points: ["Revisas todo antes de guardar", "Puedes deshacer la importación"], agent: "planificador_operaciones", chips: [[FileSpreadsheet, "10 columnas reconocidas"]], alt: "Revisión de un archivo de ventas con 10 columnas reconocidas" },
  { id: "caja", w: 1475, h: 830, title: "Cobra sin internet.", word: "Cobra", desc: "Si se cae la red, sigues vendiendo. Cada venta se guarda en tu dispositivo y se envía sola al volver la conexión, sin duplicarse.", points: ["Efectivo, tarjeta y transferencia", "Lector de código de barras"], agent: "ventas_conversion", chips: [[WifiOff, "Sin internet"], [Check, "Venta guardada"]], alt: "Caja con productos, un ticket de $418 y botones de efectivo, tarjeta y transferencia" },
  { id: "equipo", w: 1412, h: 562, title: "Pregunta y te responde.", word: "Datos", desc: "Escribe con tus palabras: cuánto ganaste, qué te conviene comprar o qué no se vende. Tu equipo contesta con tus ventas y tu inventario.", points: ["Si una cifra no está en tus datos, no se muestra"], agent: "analista_financiero", chips: [[MessageCircle, "¿Cuánto gané esta semana?"]], alt: "Valeria responde cuánto se ganó esta semana, con los productos que más dejaron" },
  { id: "corte", w: 926, h: 660, title: "Cierra con cuentas claras.", word: "Corte", desc: "Anota el fondo, las entradas y las salidas de cada turno. Al cerrar cuentas el efectivo y sabes al momento si sobra o falta.", points: ["El cajero cuenta sin ver cuánto debería haber"], agent: "planificador_campanas", chips: [[Coins, "Sobran $258"]], alt: "Corte de caja: debe haber $1,242, se contaron $1,500 y sobran $258" }
];
const lineas = [["Inventario al día.", "planificador_operaciones"], ["Pedidos por WhatsApp.", "ventas_conversion"], ["Cajeros con permisos.", "analista_financiero"]];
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
  return <div className="cfGlass cfRoom" data-r="" style={{"--y": "120px", "--d": ".35s"}} ref={ref}>
    <h3><i className="cfLive" aria-hidden="true"/>Tu equipo propone</h3>
    <ol aria-live="polite" aria-label="Propuestas del equipo">{propuestas.map(({id,name,text},i)=>
      <li key={id} aria-atomic="true" className={step === 2*i+1 ? "typing" : step >= 2*i+2 ? "shown" : ""}>
        <img src={portrait(id)} alt=""/><b>{name}</b><i className="cfDots" aria-hidden="true"><i/><i/><i/></i><Shown show={step >= 2*i+2}>{text}</Shown>
      </li>)}
    </ol>
    <div className={"cfDeal" + (done ? " shown" : "")} aria-live="polite" aria-atomic="true"><Check aria-hidden="true"/><Shown show={done}><b>Tú decides:</b> nada cambia hasta que lo apruebas.</Shown></div>
    <footer><small>Ejemplo con una tienda de ropa</small><button type="button" style={{visibility: done ? "visible" : "hidden"}} onClick={() => { setStep(0); setRun(r => r + 1); }}><RotateCcw aria-hidden="true"/>Ver otra vez</button></footer>
  </div>;
}
// Gorro de temporada: del 1 de diciembre al 6 de enero.
const hoy = new Date();
const conGorro = hoy.getMonth() === 11 || (hoy.getMonth() === 0 && hoy.getDate() <= 6);
function Gorro() {
  // El viewBox es el recorte de la mascota dentro de su imagen, así el dibujo usa las mismas coordenadas.
  return <svg className="cfGorro" viewBox="405 143 725 692" aria-hidden="true">
    <path fill="#e0263b" d="M604 306C634 166 756 62 900 62c132 2 232 80 254 206l-48 8c-14-44-30-66-54-78 12 46 12 92-2 138Q815 214 604 306Z"/>
    <path fill="#b3162b" d="M1052 198c12 46 12 92-2 138l-52-28c30-36 46-70 54-110Zm0 0c-22-14-48-18-80-12 62-40 128 0 152 88l-18 2c-14-44-30-66-54-78Z"/>
    <g fill="none" strokeLinecap="round"><path stroke="#c3d2f6" strokeWidth="88" d="M600 322Q815 204 1042 340"/><path stroke="#fff" strokeWidth="74" d="M600 319Q815 201 1042 337"/></g>
    <circle cx="1142" cy="286" r="50" fill="#c3d2f6"/><circle cx="1141" cy="283" r="43" fill="#fff"/>
  </svg>;
}
function Mascot({className = "", alt = "", ...rest}) {
  return <span className={"cfMascot " + className} {...rest}><img src={mascot} alt={alt}/>{conGorro && <Gorro/>}</span>;
}
function Brand() {
  return <a href="#inicio" className="cfBrand" aria-label="CrewFlow, inicio"><Mascot/>CrewFlow</a>;
}
function Handles() {
  return <span className="cfHandles" aria-hidden="true"><i/><i/><i/><i/></span>;
}
function Agent({id, className, ...rest}) {
  return <img {...rest} className={"cfFloat " + className} src={portrait(id)} alt="" draggable="false"/>;
}
function Hero() {
  return <section className="cfPoster" id="inicio" aria-labelledby="cfTitle">
    <div className="cfHeroBrand"><Brand/><nav className="cfAcceso" aria-label="Tu cuenta"><a href="./?vista=acceso">Entrar</a></nav></div>
    <div className="cfHeadline"><h1 id="cfTitle"><sup aria-hidden="true">✦</sup>TU EQUIPO<br/> DE IA.</h1><p>Un punto de venta con cuatro especialistas que revisan tu tienda y te dicen qué hacer.</p></div>
    <div className="cfSky" aria-hidden="true">
      <div className="cfWord">CrewFlow</div><div className="cfFloorShadow"/>
      <div className="cfWindow"><div><i/><i/><i/></div><p><Check/><span><b>Venta guardada, $418</b>Sin internet. Se envía sola al volver.</span></p></div>
      <Agent id="ventas_conversion" className="cfScout"/><Agent id="planificador_operaciones" className="cfGift"/>
      <Mascot className="cfStar"/>
      <Agent id="planificador_campanas" className="cfHorn"/><Agent id="analista_financiero" className="cfCalc"/>
    </div>
    <div className="cfHeroFoot">
      <div className="cfStart"><a className="cfCta" href="#dinamica">Mándanos mensaje<ArrowRight size={19}/></a><p>Con la palabra CAJA</p></div>
      <div className="cfTry"><p>Prueba sin registro</p><div className="cfButtons">{stores.map(({type,href,icon:Icon})=><a href={href} key={type}><Icon size={17}/>{type}<ArrowUpRight size={16}/></a>)}</div></div>
    </div>
  </section>;
}
function Strip() {
  return <header className="cfStrip"><Brand/>
    <nav className="cfLinks" aria-label="Explorar CrewFlow"><a href="#equipo">El equipo</a><a href="#funciones">Qué hace</a><a href="#demos">Pruébala</a><a href="#dinamica">Cuéntanos</a><a href="#precios">Precios</a></nav>
    <nav className="cfStripAccount" aria-label="Acceso"><a href="./?vista=acceso">Entrar</a><a href="#dinamica">Mándanos mensaje</a></nav>
  </header>;
}
/**
 * Movimiento al bajar. Todo es adorno: con movimiento reducido no se activa y el contenido se ve completo.
 * [data-r] entra una vez al asomarse; el cartel, el recorrido y las líneas siguen la posición del scroll.
 */
function useRecorrido(raiz) {
  const [paso, setPaso] = useState(0);
  useEffect(() => {
    const el = raiz.current;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(entradas => entradas.forEach(({target, isIntersecting}) => {
      if (isIntersecting) { target.dataset.in = ""; io.unobserve(target); }
    }), {rootMargin: "0px 0px -10% 0px", threshold: .05});
    el.querySelectorAll("[data-r]").forEach(x => io.observe(x));
    const cartel = el.querySelector(".cfPoster"), historia = el.querySelector(".cfStory"), renglones = el.querySelectorAll(".cfLines li, .cfCreed");
    const entre01 = n => Math.min(1, Math.max(0, n));
    // Cada valor persigue su meta en vez de saltar a ella: así la rueda del ratón no se nota a tirones.
    const valores = new Map();
    let cuadro = 0, antes = 0;
    const metas = () => {
      const alto = innerHeight, caja = historia.getBoundingClientRect();
      return [
        [cartel, "--p", entre01(scrollY / cartel.offsetHeight)],
        [historia, "--p", entre01(-caja.top / Math.max(1, caja.height - alto))],
        ...[...renglones].map(x => [x, "--f", entre01((alto * .92 - x.getBoundingClientRect().top) / (alto * .45))])
      ];
    };
    const mover = ahora => {
      // La hora del cuadro puede ser anterior a la del evento: sin este límite el avance saldría negativo.
      const paso = antes ? 1 - Math.exp(-Math.min(64, Math.max(0, ahora - antes)) / 110) : 1;
      let falta = false;
      antes = ahora;
      for (const [x, nombre, meta] of metas()) {
        const previo = valores.get(x) ?? meta;
        const valor = Math.abs(meta - previo) < .0006 ? meta : previo + (meta - previo) * paso;
        if (valor !== meta) falta = true;
        if (valor !== valores.get(x)) { valores.set(x, valor); x.style.setProperty(nombre, valor.toFixed(4)); }
      }
      setPaso(Math.min(escenas.length - 1, Math.max(0, Math.floor(valores.get(historia) * escenas.length))));
      cuadro = falta ? requestAnimationFrame(mover) : 0;
    };
    const pedir = () => { if (!cuadro) { antes = performance.now() - 16; cuadro = requestAnimationFrame(mover); } };
    mover(0);
    addEventListener("scroll", pedir, {passive: true});
    addEventListener("resize", pedir);
    return () => { io.disconnect(); cancelAnimationFrame(cuadro); removeEventListener("scroll", pedir); removeEventListener("resize", pedir); };
  }, [raiz]);
  return paso;
}
function Mission() {
  return <section id="mision" className="cfMission">
    <div className="cfSpread"><div className="cfDisk" data-r=""/><div className="cfOrbit"/>
      <div className="cfGreeting"><h2><span data-r="">Hola <i aria-hidden="true">→</i></span> <span data-r="" style={{"--d": ".18s"}}>tu <em>equipo<Handles/><MousePointer2 aria-hidden="true"/></em></span> <span data-r="" style={{"--d": ".36s"}}>ya llegó.</span></h2><p data-r="" style={{"--d": ".55s"}}>Revisa tus ventas y tu inventario, y te propone qué comprar, qué precio ajustar y qué publicar. Nada cambia hasta que lo apruebas.</p></div>
      <div className="cfLab"><Agent id="planificador_campanas" className="cfCamera" data-r="" style={{"--x": "-70px", "--d": ".8s"}}/><Agent id="analista_financiero" className="cfClipboard" data-r="" style={{"--x": "70px", "--d": "1s"}}/><Mascot className="cfHost"/>
        <Propuestas/>
      </div>
    </div>
  </section>;
}
function Equipo() {
  return <section className="cfTeam" id="equipo" aria-labelledby="cfTeamTitle">
    <h2 id="cfTeamTitle" data-r="">Un negocio pide saber de todo.</h2>
    <p className="cfCreed"><span>Compras, precios, ventas, marketing. Contratar a alguien para cada cosa cuesta demasiado, y las herramientas sueltas no se hablan entre sí. CrewFlow pone a cuatro especialistas dentro de tu punto de venta.</span></p>
    <ul className="cfCast">{equipo.map(({id,name,role,desc},i)=><li key={id} data-r="" style={{"--y": "90px", "--d": i * .14 + "s"}}><div className="cfPodium"><Agent id={id} className="cfActor" loading="lazy"/></div><h3>{name}</h3><b>{role}</b><p>{desc}</p></li>)}</ul>
    <p className="cfPromise" data-r=""><Check aria-hidden="true"/><span>Te entregan trabajo listo para usar. No compran, publican ni le escriben a nadie sin tu permiso.</span></p>
  </section>;
}
function Recorrido({paso}) {
  return <section className="cfStory" id="funciones" aria-label="Qué hace CrewFlow">
    <div className="cfStage" data-step={escenas[paso].id}>
      {escenas.map(({id,word},i)=><div key={id} className={"cfBack cfBack-" + id} data-on={i <= paso ? "" : undefined} style={{"--i": i}} aria-hidden="true"><span>{word}</span></div>)}
      {escenas.map(({id,w,h,title,desc,points,agent,chips,alt},i)=><article key={id} className={"cfScene cfScene-" + id} data-state={i < paso ? "past" : i > paso ? "next" : "now"} style={{"--i": i}}>
        <div className="cfSay"><h2>{title}</h2><p>{desc}</p><ul>{points.map(t=><li key={t}><Check aria-hidden="true"/>{t}</li>)}</ul></div>
        <div className="cfShow"><figure><div className="cfBar" aria-hidden="true"><i/><i/><i/></div><img src={"/portada/" + id + ".webp"} width={w} height={h} alt={alt}/></figure>
          <Agent id={agent} className="cfGuide"/>
          {chips.map(([Icon,text],n)=><span className="cfChip" key={text} style={{"--n": n}} aria-hidden="true"><Icon/>{text}</span>)}
        </div>
      </article>)}
    </div>
  </section>;
}
function Lineas() {
  return <section className="cfLines" aria-label="También incluye"><ul>{lineas.map(([text,id])=><li key={text}><h2><span>{text}</span><Agent id={id} className="cfLineCrew" data-r="" style={{"--x": "60px", "--y": "0px"}} loading="lazy"/></h2></li>)}</ul></section>;
}
function Demos() {
  return <section className="cfDemos" id="demos"><h2 data-r="">Entra a la tienda.</h2><p className="cfLead" data-r="" style={{"--d": ".15s"}}>Dos negocios de ejemplo con productos, ventas e inventario. Úsalos sin cuenta: nada se guarda.</p>
    <div className="cfStores">{stores.map(({type,name,href,image,desc},i)=><div key={name} data-r="" style={{"--y": "110px", "--d": i * .18 + "s"}}><a href={href}><span>{type}</span><img loading="lazy" src={portrait(image)} alt=""/><h3>{name}</h3><p>{desc}</p><strong>Abrir demo <ArrowRight/></strong></a></div>)}</div></section>;
}
function Dinamica() {
  const [problema, setProblema] = useState(null);
  const [giro, setGiro] = useState(null);
  const mensaje = problema && giro && mensajeCaja(giro, problema);
  return <section className="cfSueno" id="dinamica" aria-labelledby="cfSuenoTitulo"><h2 id="cfSuenoTitulo" data-r="">¿Qué te quita el sueño?</h2><p className="cfLead" data-r="" style={{"--d": ".15s"}}>Elige tu problema, dinos qué vendes y te dejamos el mensaje escrito.</p>
    <fieldset className="cfProblemas"><legend>1. Elige tu problema</legend><div>{PROBLEMAS.map((p,i)=><div key={p.nombre} data-r="" style={{"--y": "90px", "--d": i * .14 + "s"}}>
      <label><input type="radio" name="problema" checked={problema === p} onChange={()=>setProblema(p)}/><img src={portrait(p.retrato)} alt=""/><b>{p.texto}</b></label></div>)}</div>
    </fieldset>
    <div className="cfPlatica">
      <div data-r="">
        <div className="cfResponde" aria-live="polite">{problema
          ? <><img key={problema.nombre} src={portrait(problema.retrato)} alt=""/><p><b>{problema.nombre}</b>{problema.respuesta}</p></>
          : <p>Elige uno y te contesta quien lo resuelve.</p>}</div>
        <fieldset className="cfGiros"><legend>2. ¿Qué vendes?</legend><div>{Object.keys(GIROS).map(g=>
          <label key={g}><input type="radio" name="giro" checked={giro === g} onChange={()=>setGiro(g)}/>{g}</label>)}</div>
        </fieldset>
      </div>
      <div className="cfEnviar" data-r="" style={{"--d": ".18s"}}><h3>3. Manda tu mensaje</h3>
        <p className={mensaje ? "cfMio" : "cfMio vacio"} aria-live="polite">{mensaje || "Aquí aparece tu mensaje, ya escrito."}</p>
        {mensaje && <>
          {ES_INSTAGRAM && <small>Copiamos tu mensaje: solo pégalo en el chat.</small>}
          <BotonMensaje className="cfCta" mensaje={mensaje}>Mandar mensaje<ArrowRight size={19}/></BotonMensaje>
          <a className="cfPerfil" href={PERFIL} target="_blank" rel="noreferrer">@{INSTAGRAM}</a>
        </>}
      </div>
    </div>
  </section>;
}
const retratoPlan = { basico: "ventas_conversion", plus: "analista_financiero" };
const paraQuien = { basico: "Para cobrar, llevar tu inventario y recibir propuestas de tu equipo.", plus: "Para quien le pregunta seguido a su equipo y quiere registrar ventas con una foto o dictándolas." };
function Precios() {
  return <section className="cfPrices" id="precios"><h2 data-r="">Elige tu plan.</h2><p className="cfLead" data-r="" style={{"--d": ".15s"}}>Los dos incluyen la caja, el inventario y tu equipo.</p>
    <div className="cfPlans">{Object.entries(PLANES).map(([id,plan],i)=><article key={id} className={"cfPlan cfPlan-" + id} data-r="" style={{"--y": "110px", "--d": i * .18 + "s"}}>
      <Agent id={retratoPlan[id]} className="cfPlanCrew" data-r="" style={{"--y": "50px", "--d": .6 + i * .18 + "s"}} loading="lazy"/>
      <h3>{plan.nombre}</h3><p className="cfFor">{paraQuien[id]}</p><p className="cfPrice"><b>${plan.precio}</b> al mes, IVA incluido</p>
      <ul>{plan.puntos.map((t,n)=><li key={t} data-r="" style={{"--y": "18px", "--d": .45 + i * .18 + n * .09 + "s"}}><Check aria-hidden="true"/>{t}</li>)}</ul>
      <BotonMensaje className="cfCta" mensaje={mensajePlan(plan)}>Mándanos mensaje<ArrowRight size={19} role="img" aria-label={", plan " + plan.nombre}/></BotonMensaje>
    </article>)}</div>
  </section>;
}
function Cierre() {
  return <section className="cfClose" aria-labelledby="cfCloseTitle">
    <div><h2 id="cfCloseTitle" data-r="">Abre tu caja hoy.</h2><p data-r="" style={{"--d": ".1s"}}>CrewFlow está hecho para negocios pequeños, con poco tiempo y recursos. Mándanos la palabra CAJA, nos pasas tu lista de productos y te dejamos tu negocio configurado.</p><div className="cfStart" data-r="" style={{"--d": ".2s"}}><BotonMensaje className="cfCta">Mándanos mensaje<ArrowRight size={19}/></BotonMensaje></div></div>
    <div className="cfWord cfCloseWord" aria-hidden="true">CrewFlow</div>
    <div className="cfCloseCrew" aria-hidden="true"><Mascot data-r="" style={{"--y": "140px", "--d": ".2s"}}/><Agent id="ventas_conversion" className="cfCloseA" data-r="" style={{"--x": "-60px", "--d": ".7s"}}/><Agent id="planificador_operaciones" className="cfCloseB" data-r="" style={{"--x": "60px", "--d": ".9s"}}/></div>
  </section>;
}
export default function Landing() {
  const raiz = useRef(null);
  const paso = useRecorrido(raiz);
  return <main className="cfLanding" ref={raiz}><Hero/><Strip/><Mission/><Equipo/><Recorrido paso={paso}/><Lineas/><Demos/><Dinamica/><Precios/><Cierre/>
    <footer className="cfFooter"><Brand/><a href="./?vista=acceso">Entrar</a></footer></main>;
}
