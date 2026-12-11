import { useEffect, useState } from "react";
import App from "./App.jsx";
import { accountFetch, flushWorkspace, loadWorkspace } from "./lib/accountStorage.js";
import "./account.css";

const titles = {login:"Entra a tu espacio",register:"Crea tu cuenta",recover:"Recupera tu cuenta",password:"Cambiar contraseña"};
async function request(action, fields) {
  const response = await fetch("/api/account/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(fields)});
  const result=await response.json();
  if(!response.ok) throw Error(result.message || "No se pudo completar la solicitud.");
  return result;
}
function sessionChanged() {
  localStorage.setItem("crewflow.session-change",crypto.randomUUID());
}
export default function Account() {
  const [user,setUser]=useState(null), [view,setView]=useState("loading"), [code,setCode]=useState("");
  const [error,setError]=useState(""), [busy,setBusy]=useState(false), [saveError,setSaveError]=useState("");
  async function enter(account) {
    await loadWorkspace(account);
    setUser(account); setView("app");
  }
  useEffect(()=>{
    const refresh=()=>location.reload();
    const storage=e=>{if(e.key==="crewflow.session-change") refresh();};
    const saved=e=>setSaveError(e.detail);
    window.addEventListener("crew-session-ended",refresh);
    window.addEventListener("storage",storage);
    window.addEventListener("crew-save-error",saved);
    let live=true;
    fetch("/api/account",{cache:"no-store"}).then(r=>r.json()).then(async data=>{
      if(!live) return;
      if(data.user) await enter(data.user);
      else setView("login");
    }).catch(()=>{if(live){setError("No se pudo conectar con CrewFlow.");setView("login");}});
    return ()=>{live=false;window.removeEventListener("storage",storage);window.removeEventListener("crew-session-ended",refresh);window.removeEventListener("crew-save-error",saved);};
  },[]);
  function go(next){setError("");setView(next);}
  async function submit(e) {
    e.preventDefault();setBusy(true);setError("");
    const fields=Object.fromEntries(new FormData(e.currentTarget));
    try {
      if(view==="password") await flushWorkspace();
      const result=await request(view,fields);
      sessionChanged();
      if(result.code){setCode(result.code);setUser(result.user);setView("code");}
      else await enter(result.user);
    } catch(err){setError(err.message);} finally{setBusy(false);}
  }
  async function logout(){
    setBusy(true);
    try {await flushWorkspace();const r=await accountFetch("/api/account/logout",{method:"POST"});if(!r.ok)throw Error("No se pudo cerrar la sesión.");sessionChanged();location.replace(location.pathname);}
    catch(err){setError(err.message);setBusy(false);}
  }
  if(view==="loading") return <main className="authPage" role="status">Abriendo CrewFlow…</main>;
  const workspace = user && view!=="code" && <div hidden={view!=="app"}>
    {saveError && <div className="accountNotice" role="alert">{saveError} <button onClick={()=>flushWorkspace().catch(()=>{})}>Reintentar guardado</button></div>}
    <App accountAction={<button className="accountTrigger" onClick={()=>go("settings")}>Mi cuenta</button>} />
  </div>;
  if(view==="app") return <>{workspace}</>;
  return <>{workspace}<main className="authPage"><section className="authCard">
    <div className="authBrand"><img src="./crewflow-mascot.webp" alt="" />CrewFlow</div>
    <h1>{view==="settings"?"Mi cuenta":view==="code"?"Guarda tu código de recuperación":titles[view]}</h1>
    {error && <p role="alert">{error}</p>}
    {view==="settings" ? <>
      <p><strong>{user.name}</strong><br/>{user.email}</p>
      <button className="btn primary" onClick={()=>go("app")}>Volver al negocio</button>
      <button onClick={()=>go("password")}>Cambiar contraseña</button><button disabled={busy} onClick={logout}>Cerrar sesión</button>
    </> : view==="code" ? <>
      <p>Guárdalo en tu gestor de contraseñas. Lo necesitarás si pierdes el acceso a tu cuenta.</p>
      <code>{code}</code><button className="btn primary" onClick={async()=>{try{await enter(user);setCode("");}catch(err){setError(err.message);}}}>Ya lo guardé, continuar</button>
    </> : <form key={view} onSubmit={submit}>
      {view==="register" && <label>Nombre<input name="name" autoComplete="name" maxLength="80" required /></label>}
      {view!=="password" && <label>Correo electrónico<input type="email" name="email" autoComplete="username" required /></label>}
      {view==="recover" && <label>Código de recuperación<input name="code" required autoComplete="off" /></label>}
      <label>{view==="recover"?"Nueva contraseña":view==="password"?"Contraseña actual":"Contraseña"}<input name="password" type="password" minLength={["register","recover"].includes(view)?12:1} maxLength="256" autoComplete={["register","recover"].includes(view)?"new-password":"current-password"} required /></label>
      {view==="password" && <label>Nueva contraseña<input name="newPassword" type="password" minLength="12" maxLength="256" autoComplete="new-password" required /></label>}
      {view!=="login" && <small>La nueva contraseña debe tener al menos 12 caracteres.</small>}
      <button className="btn primary" disabled={busy}>{busy?"Un momento…":({login:"Entrar",register:"Crear cuenta",recover:"Restablecer contraseña",password:"Guardar contraseña"})[view]}</button>
      {view==="login" ? <><button type="button" onClick={()=>go("register")}>Crear cuenta</button><button type="button" onClick={()=>go("recover")}>Olvidé mi contraseña</button></> : <button type="button" onClick={()=>go(view==="password"?"settings":"login")}>Volver</button>}
    </form>}
    {(view==="login" || view==="settings") && <nav className="storeDemoLinks" aria-label="Tiendas de demostración">
      <small>Explora con datos de ejemplo</small>
      <a href="/?demo=online#/ventas/pedidos">Tienda online ↗</a>
      <a href="/?demo=fisica#/ventas/pos">Tienda física ↗</a>
    </nav>}
  </section></main></>;
}
