// Same-origin HTTP facade. Approval cookies never enter tiddlers or JS storage.
import {randomUUID} from 'node:crypto';
export const bridgePath='/_forgeshare/bridge/';
// Who is asking? Tailscale Serve writes the user's name on every request and
// removes a forged one. trust: {login: the owner's own Tailscale login, local:
// the address of the wiki on this computer}. It is only given when the server
// listens on this computer alone, never for a home network or Funnel.
export function visitor(headers,trust) {
  const login=headers['tailscale-user-login'],forwarded=Object.keys(headers).some(k=>k.startsWith('x-forwarded')||k.startsWith('tailscale-')||k==='forwarded'||k==='x-real-ip');
  if(!trust)return {};
  if(typeof login==='string'&&login&&headers['x-forwarded-for'])return trust.login&&login.toLowerCase()===trust.login.toLowerCase()?{owner:true}:{login:login.toLowerCase().slice(0,200)};
  return !forwarded&&trust.local&&headers.origin===trust.local&&headers.host===new URL(trust.local).host?{owner:true}:{};
}
export function installBridge(server,invoke,{origins=()=>[],name=()=>'',trust=()=>null,beat=10000}={}) {
  const previous=server.listeners('request');server.removeAllListeners('request');
  const attempts=[];
  server.on('request',async(req,res)=>{
    if(!req.url.startsWith(bridgePath)){for(const handler of previous)handler.call(server,req,res);return;}
    let beating;
    const send=(status,data,headers={})=>{clearInterval(beating);if(res.headersSent){res.end(JSON.stringify(data));return;}res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(data));};
    const origin=req.headers.origin,byPort='ForgeShareAccess-'+server.address().port+'=',cookieName=name()?'ForgeShareAccess-'+name()+'=':byPort;
    if(req.method!=='POST'||req.headers['x-forgeshare']!=='1'||req.headers['content-type']!=='application/json'||!origins().includes(origin)||req.headers['sec-fetch-site']==='cross-site')return send(403,{error:'Same-origin request required'});
    // The reader pressed Stop or left the page: nobody waits for the answer.
    const gone=new AbortController();res.on('close',()=>{clearInterval(beating);if(!res.writableEnded)gone.abort();});
    try {
      const operation=req.url.slice(bridgePath.length);
      const maxBytes=['generate','media-save'].includes(operation)?6*1024*1024:524288;
      let length=0;const chunks=[];
      for await(const chunk of req){
        length+=chunk.length;
        if(length>maxBytes)return send(413,{error:'Request too large / Billederne er for store'});
        chunks.push(chunk);
      }
      const input=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}'),who=visitor(req.headers,trust());
      // The name follows the wiki, for its address may be another next time.
      const cookies=(req.headers.cookie||'').split(';').map(s=>s.trim()),value=name=>cookies.find(s=>s.startsWith(name))?.slice(name.length),token=value(cookieName)||value(byPort);
      if(operation==='pair'){
        const now=Date.now();while(attempts.length&&attempts[0]<now-60000)attempts.shift();if(attempts.length>=10)return send(429,{error:'Please wait'});attempts.push(now);
        const result=await invoke('pair',token,input,who);
        // Someone Tailscale knows needs no cookie: the approval is for the person.
        if(!result.token)return send(200,{approved:!!result.approved,shown:!!result.shown,code:result.code});
        return send(200,{code:result.code,approved:!!result.approved,shown:!!result.shown},{'Set-Cookie':`${cookieName}${result.token}; Path=/_forgeshare/bridge/; HttpOnly; SameSite=Strict; Max-Age=31536000${origin.startsWith('https:')?'; Secure':''}`});
      }
      // An iPad hangs up when nothing is heard for a minute, and a model may think
      // for longer. Blank space before the JSON keeps the line open. From then on
      // an error can only be told in the text, so the page has to ask for this.
      if(operation==='generate'&&req.headers['x-forgeshare-wait']==='1')beating=setInterval(()=>{
        if(!res.headersSent)res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.write(' \n');
      },beat);
      const result=await invoke(operation,token,input,who,gone.signal);if(!gone.signal.aborted)send(200,result);
    }catch(error) {
      if(gone.signal.aborted)return;
      // Only the helper's own explanations go to the page, never raw answers.
      const known=error?.known===true?error.message:'';
      send(known?502:403,{error:known||'Open ForgeShare to approve access or check the connection. / Åbn ForgeShare for at godkende adgang eller kontrollere forbindelsen.'});
    }
  });
}
export function childBridge(server) {
  let allowed=[],wiki='',trusted=null;const calls=new Map();
  process.on('message',data=>{
    if(data?.type==='bridge-origins'){allowed=data.origins;if(/^[a-f0-9]{16}$/.test(data.name||''))wiki=data.name;trusted=data.trust||null;}
    if(data?.type==='bridge-result'){const call=calls.get(data.id);if(call){calls.delete(data.id);clearTimeout(call.timer);data.error?call.reject(Object.assign(Error(typeof data.error==='string'?data.error:'Denied'),{known:typeof data.error==='string'})):call.resolve(data.result);}}
  });
  installBridge(server,(operation,token,input,who,signal)=>new Promise((resolve,reject)=>{
    if(calls.size>=16)return reject(Error('Busy'));
    const id=randomUUID(),timer=setTimeout(()=>{calls.delete(id);reject(Error('Timeout'));},245000);timer.unref();calls.set(id,{resolve,reject,timer});
    process.send?.({type:'bridge',id,operation,token,input,who});
    signal?.addEventListener('abort',()=>{if(!calls.delete(id))return;clearTimeout(timer);process.send?.({type:'bridge-stop',id});reject(Error('Stopped'));},{once:true});
  }),{origins:()=>allowed,name:()=>wiki,trust:()=>trusted});
}
