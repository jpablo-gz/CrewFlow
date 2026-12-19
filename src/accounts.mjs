import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db, pg, q } from "./db.mjs";
import { correoListo, enviarCorreo } from "./correo.mjs";

const derive = promisify(scrypt);
const digest = value => createHash("sha256").update(value).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
const week = 7 * 24 * 3600;
function respond(res,status,value) {
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
  res.end(JSON.stringify(value));
}
const publicUser = ({id,email,name}) => ({id,email,name});
const tokenOf = req => /(?:^|;\s*)crewflow_session=([\w-]{43})(?:;|$)/.exec(req.headers.cookie || "")?.[1];
export async function currentUser(req) {
  const token=tokenOf(req);
  return token && (await q("SELECT a.id,a.name,a.email FROM sessions s JOIN accounts a ON s.account=a.id WHERE s.token=? AND s.expires>?",digest(token),Date.now())).rows[0];
}
function cookie(res,token,age) {
  res.setHeader("Set-Cookie",`crewflow_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${process.env.CREWFLOW_HTTPS==="1" || process.env.VERCEL?"; Secure":""}`);
}
// Sin `user` solo limpia: Postgres crea la sesión junto con la cuenta.
function session(req,res,user,token=secret()) {
  const writes=[q("DELETE FROM sessions WHERE expires<=? OR token=?",Date.now(),digest(tokenOf(req)||"")),
    user && q("INSERT INTO sessions VALUES(?,?,?)",digest(token),user.id,Date.now()+week*1000)];
  cookie(res,token,week);
  return Promise.all(writes);
}
// Ventana fija por clave; vive en la memoria de cada instancia.
export function limiter(max,ms) {
  const attempts=new Map();
  return key=>{
    const now=Date.now();
    for(const [k,v] of attempts) if(v.until<=now) attempts.delete(k);
    const entry=attempts.get(key) || {count:0,until:now+ms};
    attempts.set(key,entry);
    return ++entry.count<=max;
  };
}
// El enlace usa CREWFLOW_URL, nunca el Host de la petición: así nadie puede desviar el correo a otro sitio.
async function sendReset(email) {
  const row=(await q("SELECT id,email,name FROM accounts WHERE email=?",email)).rows[0];
  if(!row) return;
  const token=secret();
  await q("DELETE FROM restablecer WHERE account=? OR expira<=?",row.id,Date.now());
  await q("INSERT INTO restablecer VALUES(?,?,?)",digest(token),row.id,Date.now()+30*60000);
  const url=new URL("/?vista=acceso#/restablecer/"+token,process.env.CREWFLOW_URL).href;
  await enviarCorreo({para:row.email,asunto:"Cambia tu contraseña de CrewFlow",
    texto:`Hola, ${row.name}:\n\nAbre este enlace para elegir una contraseña nueva. Sirve una sola vez y vence en 30 minutos.\n\n${url}\n\nSi no lo pediste, ignora este correo: tu contraseña no cambia.`});
}
const allowed=limiter(40,600000);
// En Vercel todas las peticiones llegan por su proxy, que pone la IP real del cliente.
export const clientIp=req=>process.env.VERCEL ? String(req.headers["x-forwarded-for"]).split(",")[0] : req.socket.remoteAddress;
export async function accountRoute(req,res,path,readBody,user) {
  const fail=(status,message)=>respond(res,status,{message});
  if(path==="/api/account" && req.method==="GET") return respond(res,200,{user:user||null});
  if(path==="/api/workspace" && req.method==="GET" && user) {
    return respond(res,200,(await q("SELECT key,value,version FROM workspace WHERE account=?",user.id)).rows);
  }
  if(path==="/api/workspace" && req.method==="PUT" && user) {
    if(req.headers["x-crew-account"]!==user.id) return fail(409,"Cambió la cuenta activa.");
    let item;
    try {item=JSON.parse(await readBody(req,12*1024*1024));} catch {}
    if(!item || typeof item.key!=="string" || !/^crewflow\.[\w.-]{1,180}$/.test(item.key) || typeof item.value!=="string" || !Number.isSafeInteger(item.version) || item.version<0) return fail(400,"Datos de guardado inválidos.");
    const {key,value,version}=item;
    const result=await (version===0
      ? q("INSERT INTO workspace VALUES(?,?,?,1) ON CONFLICT DO NOTHING",user.id,key,value)
      : q("UPDATE workspace SET value=?,version=version+1 WHERE account=? AND key=? AND version=?",value,user.id,key,version));
    return result.changes ? respond(res,200,{version:version+1}) : fail(409,"Hay cambios de otra pestaña. Recarga antes de continuar.");
  }
  if(req.method!=="POST") return fail(405,"Método no disponible.");
  const action=path.slice("/api/account/".length);
  if(action==="logout") {
    await q("DELETE FROM sessions WHERE token=?",digest(tokenOf(req)||""));
    cookie(res,"",0);
    return respond(res,200,{ok:true});
  }
  if(!["register","login","recover","password","forgot","reset"].includes(action)) return fail(404,"No encontrado.");
  if(!allowed(clientIp(req))) return fail(429,"Demasiados intentos. Vuelve a probar en diez minutos.");
  let body;
  try {body=JSON.parse(await readBody(req,8192));} catch {}
  if(action==="forgot") {
    if(!correoListo()) return fail(503,"La recuperación por correo todavía no está activa. Usa tu código de recuperación.");
    // Misma respuesta y misma espera exista o no la cuenta.
    await Promise.all([sendReset(String(body?.email||"").trim().toLowerCase()).catch(err=>console.error(err)),new Promise(done=>setTimeout(done,1500))]);
    return respond(res,200,{ok:true});
  }
  if(!body || typeof body.password!=="string" || body.password.length>256) return fail(400,"Revisa la contraseña.");
  const email=String(body.email||"").trim().toLowerCase();
  const password=body.password;
  const row=(await (action==="reset"
    ? q("SELECT a.* FROM restablecer r JOIN accounts a ON r.account=a.id WHERE r.token=? AND r.expira>?",digest(String(body.token||"")),Date.now())
    : q("SELECT * FROM accounts WHERE email=?",action==="password" ? user?.email||"" : email))).rows[0];
  const invalid=()=>fail(401,"Los datos de acceso no son válidos.");
  if(action==="login" || action==="password") {
    const candidate=await derive(password,row?.salt||"crewflow-nonexistent",64);
    if(!row || !timingSafeEqual(candidate,Buffer.from(row.hash,"hex"))) return invalid();
    if(action==="login") {
      if(!(await q("SELECT 1 FROM accounts WHERE id=? AND hash=?",row.id,row.hash)).rows.length) return invalid();
      await session(req,res,row);
      return respond(res,200,{user:publicUser(row)});
    }
  }
  const next=action==="password"?body.newPassword:password;
  if(typeof next!=="string" || next.length<12 || next.length>256) return fail(400,"Usa una contraseña de 12 a 256 caracteres.");
  const name=String(body.name||"").trim();
  if(action==="register" && (!name || name.length>80 || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return fail(400,"Revisa tu nombre y correo.");
  if(action==="reset" && !row) return fail(401,"El enlace venció o ya se usó. Pide uno nuevo.");
  if(action==="recover" && (!row || typeof body.code!=="string" || digest(body.code.trim())!==row.recovery)) return invalid();
  const salt=secret(),hash=(await derive(next,salt,64)).toString("hex"),code=secret();
  let account=row;
  if(pg) {
    // Neon por HTTP no tiene transacciones interactivas: cuenta y sesión van en una sola sentencia atómica.
    const token=secret(),expires=Date.now()+week*1000;
    if(action==="register") account={id:randomUUID(),email,name};
    const {changes}=await (action==="register"
      ? q("WITH a AS (INSERT INTO accounts VALUES(?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING RETURNING id) INSERT INTO sessions SELECT ?,id,?::bigint FROM a",account.id,email,name,salt,hash,digest(code),digest(token),expires)
      : q("WITH a AS (UPDATE accounts SET salt=?,hash=?,recovery=? WHERE id=? AND hash=? AND recovery=? RETURNING id), d AS (DELETE FROM sessions WHERE account IN (SELECT id FROM a)) INSERT INTO sessions SELECT ?,id,?::bigint FROM a",salt,hash,digest(code),row.id,row.hash,row.recovery,digest(token),expires));
    if(changes && action!=="register") await q("DELETE FROM restablecer WHERE account=?",row.id);
    if(!changes) return action==="register" ? fail(409,"No se pudo registrar ese correo.") : invalid();
    await session(req,res,null,token);
    return respond(res,200,{user:publicUser(account),code});
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    if(action==="register") {
      account={id:randomUUID(),email,name};
      const inserted=db.prepare("INSERT INTO accounts VALUES(?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING").run(account.id,email,name,salt,hash,digest(code));
      if(!inserted.changes) {db.exec("ROLLBACK"); return fail(409,"No se pudo registrar ese correo.");}
    } else {
      const updated=db.prepare("UPDATE accounts SET salt=?,hash=?,recovery=? WHERE id=? AND hash=? AND recovery=?").run(salt,hash,digest(code),row.id,row.hash,row.recovery);
      if(!updated.changes) {db.exec("ROLLBACK");return invalid();}
      db.prepare("DELETE FROM sessions WHERE account=?").run(row.id);
      db.prepare("DELETE FROM restablecer WHERE account=?").run(row.id);
    }
    session(req,res,account);
    db.exec("COMMIT");
  } catch(err) { db.exec("ROLLBACK"); throw err; }
  respond(res,200,{user:publicUser(account),code});
}
