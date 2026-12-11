const requestedDemo = typeof window !== "undefined" && new URLSearchParams(window.location?.search).get("demo");
export const storeDemo = ["online","fisica"].includes(requestedDemo) ? requestedDemo : null;
const localKey = key => storeDemo ? `crewflow.demo.${storeDemo}.${key}` : key;
let owner = null;
const values = new Map();
const versions = new Map();
const dirty = new Set();
let writer = null;
let failure = "";

export async function accountFetch(url, options = {}) {
  if (storeDemo) return new Response("Demo local", {status:404});
  const headers = new Headers(options.headers);
  if (owner) headers.set("X-Crew-Account", owner);
  const response = await fetch(url, { ...options, headers });
  if (owner && response.status === 401) window.dispatchEvent(new Event("crew-session-ended"));
  return response;
}
export async function loadWorkspace(user) {
  owner = user.id;
  const response = await accountFetch("/api/workspace");
  if (!response.ok) throw Error("No se pudo abrir tu espacio.");
  const rows = await response.json();
  values.clear();
  versions.clear();
  for (const {key,value,version} of rows) { values.set(key,value); versions.set(key,version); }
}
function savingNotice(message) {
  failure = message;
  window.dispatchEvent(new CustomEvent("crew-save-error",{detail:message}));
}
async function drain() {
  while (dirty.size) {
    const key = dirty.values().next().value;
    const value = values.get(key);
    const response = await accountFetch("/api/workspace",{
      method:"PUT",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({key,value,version:versions.get(key)||0}),
    });
    if (!response.ok) throw Error((await response.json().catch(()=>({}))).message || "No se pudieron guardar tus cambios.");
    versions.set(key,(await response.json()).version);
    if (values.get(key)===value) dirty.delete(key);
  }
}
export async function flushWorkspace() {
  if (!writer) writer = drain().then(()=>savingNotice("")).catch(error=>savingNotice(error.message)).finally(()=>{writer=null;});
  await writer;
  if (failure) throw Error(failure);
}
export const accountStorage = {
  getItem(key) { return owner ? values.get(key) ?? null : localStorage.getItem(localKey(key)); },
  setItem(key,value) {
    if (!owner) return localStorage.setItem(localKey(key),value);
    if (values.get(key)===value) return;
    values.set(key,value);
    dirty.add(key);
    void flushWorkspace().catch(()=>{});
  },
};
if(typeof window !== "undefined") window.addEventListener("beforeunload", event=>{
  if(dirty.size) { event.preventDefault(); event.returnValue=""; }
});
