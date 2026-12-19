import { randomUUID } from "node:crypto";
// Estas pruebas cubren la API de la versión 2.0, apagada por defecto.
process.env.CREWFLOW_ANTERIOR = "1";
const cookies = new Map();
// Each test server gets an ordinary account, using the same API as the browser.
export async function memberFetch(url, options = {}) {
  const {origin} = new URL(url);
  if (!cookies.has(origin)) {
    const registration=await fetch(origin+"/api/account/register",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({name:"Prueba",email:randomUUID()+"@example.test",password:randomUUID()}),
    });
    if(!registration.ok) throw Error("No se pudo crear el usuario de prueba.");
    cookies.set(origin,registration.headers.get("set-cookie").split(";")[0]);
  }
  return fetch(url,{...options,headers:{...options.headers,cookie:cookies.get(origin)}});
}
