// Loaded only with the separate speech trial and an explicit speech=yes attribute.
(function(){
'use strict';
async function call(op,body){
 const res=await fetch('/_forgeshare/bridge/'+op,{
  method:'POST',mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store',
  headers:{'Content-Type':'application/json','X-ForgeShare':'1'},body:JSON.stringify(body)
 });
 if(!res.ok)throw Error('Vault');
 return res.json();
}
// Crop before resampling. The resampler never sees neighbouring samples.
exports.clip=async function(buffer,startMs,endMs){
 if(!buffer||!Number.isSafeInteger(startMs)||!Number.isSafeInteger(endMs)||startMs<0||
  endMs<=startMs||endMs-startMs>10000||endMs>buffer.duration*1000)throw Error('Invalid clip');
 const first=Math.ceil(startMs*buffer.sampleRate/1000),last=Math.floor(endMs*buffer.sampleRate/1000);
 if(last<=first)throw Error('Empty clip');
 const frames=(endMs-startMs)*16;
 const ctx=new OfflineAudioContext(1,frames,16000);
 const cut=ctx.createBuffer(1,last-first,buffer.sampleRate),mono=cut.getChannelData(0);
 for(let c=0;c<buffer.numberOfChannels;c++){
  const channel=buffer.getChannelData(c);
  for(let i=0;i<mono.length;i++)mono[i]+=channel[first+i]/buffer.numberOfChannels;
 }
 const source=ctx.createBufferSource();source.buffer=cut;source.connect(ctx.destination);source.start();
 const data=(await ctx.startRendering()).getChannelData(0),bytes=new Uint8Array(frames*2);
 const view=new DataView(bytes.buffer);
 for(let i=0;i<frames;i++)view.setInt16(i*2,Math.round(32767*Math.max(-1,Math.min(1,data[i]))),true);
 let binary='';
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return {startMs,endMs,pcm:btoa(binary)};
};
exports.install=function({box,child,wiki,title,tr}){
 if(!/^https?:$/.test(location.protocol)||!['127.0.0.1','localhost','[::1]'].includes(location.hostname))return;
 const label=document.createElement('label'),select=document.createElement('select'),status=document.createElement('p');
 status.setAttribute('role','status');
 label.textContent=tr('Tale via ForgeShare · ','Speech via ForgeShare · ');label.append(select);box.append(label,status);
 function action(text,fn){
  const button=document.createElement('button');button.textContent=text;button.type='button';
  box.append(button);
  button.onclick=async()=>{
   button.disabled=true;status.textContent='';
   try{await fn();}catch{status.textContent=tr('Afbrudt. Kontrollér ForgeShare og det valgte udsnit.','Stopped. Check ForgeShare and your selection.');}
   finally{button.disabled=false;}
  };
  return button;
 }
 const connect=action(tr('Hent forbindelser','Load connections'),async()=>{
  const {connections}=await call('connections',{});
  select.replaceChildren();
  for(const c of connections)if(c.provider==='openai'&&c.hasKey)select.add(new Option(c.name,c.id));
  if(!select.value)throw Error('No approved connection');
  send.disabled=false;connect.hidden=true;
 });
 const send=action(tr('Transskriber udsnit (højst 10 s)','Transcribe selection (up to 10 s)'),async()=>{
  const startMs=Math.round(child.attrStartTime*1000),endMs=Math.round(child.attrEndTime*1000);
  const clip=await exports.clip(child._audioBuffer,startMs,endMs);
  const connectionId=select.value;
  if(!box.isConnected||!connectionId||!confirm(tr('Send kun lydudsnittet','Send only this audio clip')+
   ' '+startMs/1000+' – '+endMs/1000+' s → OpenAI ('+select.selectedOptions[0].text+'). '+tr('Det kan koste penge.','Charges may apply.')))return;
  const {raw}=await call('audio-transcribe',{...clip,connectionId,consent:true});
  if(typeof raw!=='string'||!raw.trim()||raw.length>4000)throw Error('No result');
  const name=wiki.generateNewTitle(title+' · '+tr('Tale','Speech')+' '+startMs);
  const fields={title:name,type:'text/plain',text:raw,'parent-tiddler':title,'start-seconds':String(startMs/1000),'end-seconds':String(endMs/1000)};
  wiki.addTiddler(new $tw.Tiddler(fields));
  status.textContent=name;
  const preview=document.createElement('pre');preview.textContent=raw;box.append(preview);
  const edit=action(tr('Ret tegnsætning','Edit punctuation'),async()=>{
   if(!confirm(tr('Send kun denne tekst til OpenAI? Det kan koste penge.','Send only this text to OpenAI? Charges may apply.')+'\n\n'+raw))return;
   const {edited}=await call('audio-edit',{text:raw,connectionId,consent:true});
   if(typeof edited!=='string'||!edited.trim())throw Error('No edit');
   const editedName=wiki.generateNewTitle(name+' · '+tr('Redigeret','Edited'));
   wiki.addTiddler(new $tw.Tiddler({...fields,title:editedName,text:edited,'raw-transcript':name}));
   edit.hidden=true;status.textContent=editedName;
  });
 });
 send.disabled=true;
};
})();
