/*\
title: $:/plugins/huwiki/transcribeabc-ai/connection.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// Uses the connection already chosen in AI Forge: ForgeShare's vault, or a key
// for this session. This module never sees a key from the vault, and keeps none.
const LABELS={gemini:"Gemini",openai:"OpenAI",claude:"Claude",ollama:"Ollama",lmstudio:"LM Studio",compatible:"AI"};
const have=name=>$tw.modules.titles["$:/plugins/huwiki/ai/"+name]?require("$:/plugins/huwiki/ai/"+name):null;
const settings=()=>{try{return JSON.parse(window.localStorage.getItem("huwiki-ai-settings-v0.1")||"{}");}catch(e){return {};}};
// {name, provider, model, vault, ask(messages)} or null when nothing is chosen.
let perMinute=9;
exports.current=async function(){
 const manual=have("manual-connections.js"),bridge=have("forgeshare.js"),s=settings();if(!manual||!bridge)return null;
 const p=s.provider,model=p&&s[p+"Model"],ready=p&&manual.known(p)&&model&&!(manual.cloud(p)&&!manual.getKey(p));
 // ForgeShare comes first, unless a working connection was chosen by hand.
 if(!(s.connectionMode==="manual"&&ready)){
  let d=null;try{d=await bridge.call("connections");}catch(e){}
  const list=d&&d.connections||[],c=list.find(x=>x.id===s.vaultId)||list[0],own=c&&(s.vaultModels&&s.vaultModels[c.id]||c.model);if(d&&d.perMinute)perMinute=d.perMinute-2;
  if(c&&own)return {name:c.name,provider:c.provider,model:own,vault:true,ask:async messages=>{
   const r=await bridge.rpc("huPrivateVaultAiGenerate",{connectionId:c.id,model:own,mode:"chat",messages,consent:{approved:true}});if(!r||!String(r.content||"").trim())throw Error("empty");return r.content;
  }};
 }
 if(!ready)return null;
 const url=p==="lmstudio"?s.lmstudioUrl||"http://127.0.0.1:1234":p==="ollama"?s.ollamaUrl||"http://127.0.0.1:11434":"";
 return {name:LABELS[p]||p,provider:p,model,vault:false,ask:async messages=>(await manual.complete(p,url,model,messages,"chat")).text};
};
// "ask": opened through ForgeShare, but not allowed yet. "empty": allowed, but
// ForgeShare has no AI. "": not opened through ForgeShare.
exports.state=async function(){
 const bridge=have("forgeshare.js");if(!bridge)return "";
 try{await bridge.call("connections");return "empty";}catch(e){return await bridge.present()?"ask":"";}
};
exports.join=async function(say,alive){
 const bridge=have("forgeshare.js"),answer=await bridge.ask();if(!answer.approved)say(bridge.next(answer));return bridge.wait(alive);
};
const asked=[];
exports.turn=async function(c,wait){
 if(!c.vault)return;
 for(;;){const now=Date.now();while(asked.length&&asked[0]<now-61000)asked.shift();if(asked.length<perMinute)break;if(wait)wait(Math.ceil((asked[0]+61000-now)/1000));await new Promise(done=>setTimeout(done,1000));}
 asked.push(Date.now());
};
})();
