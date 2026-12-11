import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const derive = promisify(scrypt);
const digest = value => createHash("sha256").update(value).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
const week = 7 * 24 * 3600;
let db;
function database() {
  if (db) return db;
  const path = process.env.CREWFLOW_AUTH_DB || fileURLToPath(new URL("../data/accounts.sqlite", import.meta.url));
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL,recovery TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,account TEXT NOT NULL REFERENCES accounts(id),expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS workspace(account TEXT NOT NULL REFERENCES accounts(id),key TEXT NOT NULL,value TEXT NOT NULL,version INTEGER NOT NULL,PRIMARY KEY(account,key));`);
  return db;
}

function respond(res,status,value) {
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
  res.end(JSON.stringify(value));
}
const publicUser = ({id,email,name}) => ({id,email,name});
const tokenOf = req => /(?:^|;\s*)crewflow_session=([\w-]{43})(?:;|$)/.exec(req.headers.cookie || "")?.[1];
export function currentUser(req) {
  const token=tokenOf(req);
  return token && database().prepare("SELECT a.id,a.name,a.email FROM sessions s JOIN accounts a ON s.account=a.id WHERE s.token=? AND s.expires>?").get(digest(token),Date.now());
}
function cookie(res,token,age) {
  res.setHeader("Set-Cookie",`crewflow_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${process.env.CREWFLOW_HTTPS==="1"?"; Secure":""}`);
}
function session(req,res,user) {
  const token=secret();
  db.prepare("DELETE FROM sessions WHERE expires<=? OR token=?").run(Date.now(),digest(tokenOf(req)||""));
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(digest(token),user.id,Date.now()+week*1000);
  cookie(res,token,week);
}
const attempts=new Map();
function allowed(ip) {
  const now=Date.now();
  for(const [k,v] of attempts) if(v.until<=now) attempts.delete(k);
  const entry=attempts.get(ip) || {count:0,until:now+600000};
  attempts.set(ip,entry);
  return ++entry.count<=40;
}
export async function accountRoute(req,res,path,readBody,user) {
  const fail=(status,message)=>respond(res,status,{message});
  if(path==="/api/account" && req.method==="GET") return respond(res,200,{user:user||null});
  if(path==="/api/workspace" && req.method==="GET" && user) {
    return respond(res,200,database().prepare("SELECT key,value,version FROM workspace WHERE account=?").all(user.id));
  }
  if(path==="/api/workspace" && req.method==="PUT" && user) {
    if(req.headers["x-crew-account"]!==user.id) return fail(409,"Cambió la cuenta activa.");
    let item;
    try {item=JSON.parse(await readBody(req,12*1024*1024));} catch {}
    if(!item || typeof item.key!=="string" || !/^crewflow\.[\w.-]{1,180}$/.test(item.key) || typeof item.value!=="string" || !Number.isSafeInteger(item.version) || item.version<0) return fail(400,"Datos de guardado inválidos.");
    const {key,value,version}=item;
    const result= version===0
      ? db.prepare("INSERT INTO workspace VALUES(?,?,?,1) ON CONFLICT DO NOTHING").run(user.id,key,value)
      : db.prepare("UPDATE workspace SET value=?,version=version+1 WHERE account=? AND key=? AND version=?").run(value,user.id,key,version);
    return result.changes ? respond(res,200,{version:version+1}) : fail(409,"Hay cambios de otra pestaña. Recarga antes de continuar.");
  }
  if(req.method!=="POST") return fail(405,"Método no disponible.");
  const action=path.slice("/api/account/".length);
  if(action==="logout") {
    database().prepare("DELETE FROM sessions WHERE token=?").run(digest(tokenOf(req)||""));
    cookie(res,"",0);
    return respond(res,200,{ok:true});
  }
  if(!["register","login","recover","password"].includes(action)) return fail(404,"No encontrado.");
  if(!allowed(req.socket.remoteAddress)) return fail(429,"Demasiados intentos. Vuelve a probar en diez minutos.");
  let body;
  try {body=JSON.parse(await readBody(req,8192));} catch {}
  if(!body || typeof body.password!=="string" || body.password.length>256) return fail(400,"Revisa la contraseña.");
  const email=String(body.email||"").trim().toLowerCase();
  const password=body.password;
  const base=database();
  const row=base.prepare("SELECT * FROM accounts WHERE email=?").get(action==="password" ? user?.email||"" : email);
  const invalid=()=>fail(401,"Los datos de acceso no son válidos.");
  if(action==="login" || action==="password") {
    const candidate=await derive(password,row?.salt||"crewflow-nonexistent",64);
    if(!row || !timingSafeEqual(candidate,Buffer.from(row.hash,"hex"))) return invalid();
    if(action==="login") {
      if(!db.prepare("SELECT 1 FROM accounts WHERE id=? AND hash=?").get(row.id,row.hash)) return invalid();
      session(req,res,row);
      return respond(res,200,{user:publicUser(row)});
    }
  }
  const next=action==="password"?body.newPassword:password;
  if(typeof next!=="string" || next.length<12 || next.length>256) return fail(400,"Usa una contraseña de 12 a 256 caracteres.");
  const name=String(body.name||"").trim();
  if(action==="register" && (!name || name.length>80 || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return fail(400,"Revisa tu nombre y correo.");
  if(action==="recover" && (!row || typeof body.code!=="string" || digest(body.code.trim())!==row.recovery)) return invalid();
  const salt=secret(),hash=(await derive(next,salt,64)).toString("hex"),code=secret();
  let account=row;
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
    }
    session(req,res,account);
    db.exec("COMMIT");
  } catch(err) { db.exec("ROLLBACK"); throw err; }
  respond(res,200,{user:publicUser(account),code});
}
