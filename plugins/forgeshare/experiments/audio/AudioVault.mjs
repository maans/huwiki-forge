// Optional development host. Inject as bridge.vault in startWiki. The released
// helper never imports this module. The browser cannot supply a model or URL.
import {Vault} from '../../helper/Vault.mjs';
import {dialog} from '../../helper/ForgeShare.mjs';
const requireValid=ok=>{if(!ok)throw Error('Audio request denied');};
const rate=16000;
function wav(input){
 const {startMs,endMs,pcm}=input;
 requireValid(Number.isSafeInteger(startMs)&&Number.isSafeInteger(endMs)&&startMs>=0&&endMs>startMs&&endMs-startMs<=10000);
 const bytes=(endMs-startMs)*32;
 requireValid(typeof pcm==='string'&&pcm.length===4*Math.ceil(bytes/3));
 const samples=Buffer.from(pcm,'base64');
 requireValid(samples.length===bytes&&samples.toString('base64')===pcm);
 const h=Buffer.alloc(44);
 h.write('RIFF');h.writeUInt32LE(bytes+36,4);h.write('WAVEfmt ',8);
 h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);
 h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*2,28);h.writeUInt16LE(2,32);
 h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(bytes,40);
 return new Blob([h,samples],{type:'audio/wav'});
}
async function approve({edit,startMs,endMs,length,da,connection,signal}){
 const tr=(d,e)=>da?d:e,action=edit?tr('Redigér tekst','Edit text'):tr('Transskriber lyd','Transcribe audio');
 const detail=edit?length+tr(' tegn',' characters'):(startMs/1000)+' – '+(endMs/1000)+' s';
 const send=tr('Send én gang','Send once');
 const question=action+' · OpenAI · '+connection+'\n'+detail+'\n'+tr('Dette kan koste penge.','This may incur a charge.');
 return await dialog('choice',question,[tr('Afvis','Deny'),send],signal)===send;
}
export class AudioVault extends Vault{
 constructor(options){
  super(options);
  this.approveOnce=options.approveOnce||approve;
  this.da=options.language==='da';
  this.audioAttempts=[];
 }
 async call(wikiId,token,operation,input={}){
  if(!['audio-transcribe','audio-edit'].includes(operation))return super.call(wikiId,token,operation,input);
  const edit=operation==='audio-edit';
  const allowed=edit?'connectionId,consent,text':'connectionId,consent,endMs,pcm,startMs';
  requireValid(input&&Object.keys(input).sort().join(',')===allowed&&input.consent===true);
  const connectionId=input.connectionId;
  const resolve=async()=>{
   const {d,g}=await this.grant(wikiId,token);
   const c=d.connections.find(x=>x.id===connectionId&&g.connectionIds.includes(x.id));
   requireValid(c?.provider==='openai'&&c.serverUrl==='https://api.openai.com'&&c.secret?.trim());
   return {g,c};
  };
  const {g,c}=await resolve();
  const {startMs,endMs,text}=input;
  if(edit)requireValid(typeof text==='string'&&text.trim()&&text.length<=4000);
  const file=edit?null:wav(input);
  this.audioAttempts=this.audioAttempts.filter(t=>this.now()-t<60000);
  requireValid(!this.audioBusy&&!this.inFlight.has(g.id)&&this.audioAttempts.length<3);
  this.audioAttempts.push(this.now());this.audioBusy=true;this.inFlight.add(g.id);
  try{
   const signal=AbortSignal.timeout(45000);
   const approved=await this.approveOnce({edit,startMs,endMs,length:text?.length,da:this.da,connection:c.name,signal});
   const current=await resolve();
   requireValid(approved===true&&!signal.aborted&&current.g.id===g.id&&current.c.secret===c.secret&&current.c.name===c.name&&current.c.model===c.model);
   if(edit){
    const reply=await this.request(c,'generate',{consent:true,messages:[
     {role:'system',content:'Correct punctuation only. Preserve words and language. Return only the corrected text.'},
     {role:'user',content:text}
    ]});
    requireValid(typeof reply.content==='string'&&reply.content.length<=8000);
    return {edited:reply.content};
   }
   const body=new FormData();
   body.set('model','gpt-transcribe');body.set('file',file,'clip.wav');
   const res=await this.fetcher('https://api.openai.com/v1/audio/transcriptions',{
    method:'POST',headers:{Authorization:'Bearer '+c.secret},body,redirect:'error',signal:AbortSignal.timeout(45000)
   });
   requireValid(res.ok);
   const chunks=[];let total=0;
   for await(const part of res.body){total+=part.byteLength;requireValid(total<=65536);chunks.push(part);}
   const raw=JSON.parse(Buffer.concat(chunks).toString('utf8')).text;
   requireValid(typeof raw==='string'&&raw.trim()&&raw.length<=4000&&!raw.includes(c.secret));
   return {raw,startMs,endMs};
  }catch{throw Error('Audio request denied or unavailable');}
  finally{this.inFlight.delete(g.id);this.audioBusy=false;}
 }
}
