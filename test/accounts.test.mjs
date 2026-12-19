import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {createServer} from "node:http";
import {randomUUID} from "node:crypto";

test("acceso, aislamiento por cuenta, concurrencia y recuperación con revocación", async t=>{
  const reservation=createServer().listen(0,"127.0.0.1");
  await once(reservation,"listening");
  const port=reservation.address().port;
  await new Promise(done=>reservation.close(done));
  const proc=spawn(process.execPath,["server.mjs"],{env:{...process.env,PORT:String(port),CREWFLOW_AUTH_DB:":memory:",CREWFLOW_DB:":memory:",CREWFLOW_DEMO:"1",CREWFLOW_ANTERIOR:"1"},stdio:["ignore","pipe","pipe"]});
  t.after(()=>proc.kill());
  await once(proc.stdout,"data");
  const base="http://127.0.0.1:"+port;
  const call=(path,method="GET",body,cookie="",headers={})=>fetch(base+"/api/"+path,{
    method,headers:{cookie,"content-type":"application/json",...headers},body:JSON.stringify(body),
  });
  const register=async email=>{
    const password=randomUUID();
    const res=await call("account/register","POST",{email,password,name:"Demo"});
    assert.equal(res.status,200);
    assert.match(res.headers.get("set-cookie"),/HttpOnly/);
    return {...await res.json(),cookie:res.headers.get("set-cookie").split(";")[0],password};
  };
  const a=await register("a@example.test"), b=await register("b@example.test");
  assert.equal((await call("mission","POST",{})).status,400);
  assert.equal((await call("workspace")).status,401);
  const item={key:"crewflow.business.v1",value:"private",version:0};
  const write=()=>call("workspace","PUT",item,a.cookie,{"x-crew-account":a.user.id});
  assert.equal((await write()).status,200);
  assert.equal((await write()).status,409);
  assert.deepEqual(await (await call("workspace","GET",undefined,b.cookie)).json(),[]);
  assert.equal((await call("workspace","PUT",item,b.cookie,{"x-crew-account":a.user.id})).status,401);
  assert.equal((await call("account/logout","POST",{},a.cookie,{origin:"https://outside.example"})).status,403);
  const recover={email:a.user.email,code:a.code,password:randomUUID()};
  assert.equal((await call("account/recover","POST",recover)).status,200);
  assert.equal((await call("account/recover","POST",recover)).status,401);
  assert.equal((await call("workspace","GET",undefined,a.cookie)).status,401);
  assert.equal((await call("account/login","POST",{email:a.user.email,password:a.password})).status,401);
  const login=await call("account/login","POST",recover);
  assert.equal(login.status,200);
  const cookie=login.headers.get("set-cookie").split(";")[0];
  assert.equal((await (await call("workspace","GET",undefined,cookie)).json())[0].value,"private");
  const change=await call("account/password","POST",{password:recover.password,newPassword:randomUUID()},cookie);
  assert.equal(change.status,200);
  assert.equal((await call("workspace","GET",undefined,cookie)).status,401);
  const changed=change.headers.get("set-cookie").split(";")[0];
  assert.equal((await call("account/logout","POST",{},changed)).status,200);
  assert.equal((await call("workspace","GET",undefined,changed)).status,401);
});
