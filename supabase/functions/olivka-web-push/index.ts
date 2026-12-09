import webpush from "npm:web-push@3.6.7";

type Device = { id:string; endpoint:string; keys:{p256dh:string;auth:string} };
type Claim = { public_key:string; private_key:string; test:boolean; subscriptions:Device[] };
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const result=(status:number,result:Record<string,unknown>)=>Response.json(result,{status,headers:{"Cache-Control":"no-store"}});
function supportedEndpoint(input:string) {
  try {
    const u=new URL(input);
    return u.protocol==="https:"&&!u.port&&!u.username&&!u.password&&!u.hash&&
      (u.hostname.endsWith(".push.apple.com")||u.hostname==="fcm.googleapis.com"||
       u.hostname==="updates.push.services.mozilla.com");
  } catch {return false}
}
async function rpc(name:string,body:unknown) {
  const origin=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!origin||!key)throw Error("DB credentials unavailable");
  const r=await fetch(origin+"/rest/v1/rpc/"+name,{
    method:"POST",redirect:"error",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify(body),signal:AbortSignal.timeout(5000)
  });
  if (!r.ok) throw Error("DB request failed");
  return r.status===204?null:await r.json();
}
Deno.serve(async req=>{
  if(req.method!=="POST")return result(405,{ok:false});
  const proof=req.headers.get("x-olivka-proof")||"";
  if(!/^[a-f0-9]{64}$/.test(proof))return result(403,{ok:false});
  if(!req.headers.get("content-type")?.startsWith("application/json"))return result(400,{ok:false});
  let id="";
  try{
    if(Number(req.headers.get("content-length"))>200||!req.body)return result(400,{ok:false});
    const rd=req.body.getReader(),dec=new TextDecoder();let n=0,input="";
    while(true){const {done,value}=await rd.read();if(done)break;n+=value.length;if(n>200){await rd.cancel();return result(400,{ok:false})}input+=dec.decode(value,{stream:true})}
    id=JSON.parse(input+dec.decode()).id;
  }catch{return result(400,{ok:false})}
  if(typeof id!=="string"||!uuid.test(id))return result(400,{ok:false});
  try {
    const data:Claim|null=await rpc("olivka_push_claim",{p_id:id,p_proof:proof});
    if(!data)return result(403,{ok:false});
    if(!data.subscriptions?.length)return result(200,{ok:true,sent:0});
    const message=JSON.stringify({tag:id,kind:data.test?"test":"inquiry"});
    const delivery=await Promise.all(data.subscriptions.map(async d=>{
      if(!supportedEndpoint(d.endpoint))return false;
      try{
        const details=webpush.generateRequestDetails({endpoint:d.endpoint,keys:d.keys},message,{
          TTL:600,urgency:"normal",vapidDetails:{subject:"https://maksimisup.github.io/olivka-crm/",publicKey:data.public_key,privateKey:data.private_key}
        });
        const headers=new Headers(details.headers as Record<string,string>);
        headers.delete("content-length");
        const r=await fetch(d.endpoint,{method:"POST",headers,body:Uint8Array.from(details.body),redirect:"error",signal:AbortSignal.timeout(6000)});
        if(r.status===404||r.status===410)await rpc("olivka_push_remove_expired",{p_id:d.id,p_endpoint:d.endpoint});
        await r.body?.cancel();
        return r.ok;
      }catch{return false}
    }));
    const sent=delivery.filter(Boolean).length;
    return result(200,{ok:true,sent,failed:delivery.length-sent});
  }catch{
    // Do not log endpoints, keys, or user details.
    console.error("CRM push dispatch failed");
    return result(502,{ok:false});
  }
});
