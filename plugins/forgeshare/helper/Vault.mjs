// Private helper service. No secret-returning browser operation exists.
import {execFile} from 'node:child_process';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,rm,readdir,stat} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const hash=s=>createHash('sha256').update(s).digest('hex');
const empty=()=>({version:1,connections:[],passwords:[],grants:[],wikiLogins:{}});
const limited=(s,n=120)=>typeof s==='string' && s.length<=n && !/[\x00-\x1f]/.test(s);

// Image bytes belong to the ForgeShare host, never in the saved wiki or Vault secrets.
// Accepted formats are intentionally narrow; an extension or claimed MIME is not enough.
const MAX_IMAGE_BYTES=3*1024*1024;
const MAX_IMAGE_BATCH_BYTES=4*1024*1024;
const MAX_IMAGE_REQUESTS=2;
// Questions a minute for one approval, and the room for an answer. Models that
// think before they answer use the same room for both.
const RATE=30,ANSWER_TOKENS=16000,LOCAL_TOKENS=8192;
const HOSTS={openai:'https://api.openai.com',gemini:'https://generativelanguage.googleapis.com',claude:'https://api.anthropic.com'};
const LABELS={openai:'OpenAI',gemini:'Google Gemini',claude:'Claude',lmstudio:'LM Studio',ollama:'Ollama'};
const imageFormats=new Set(['image/png','image/jpeg','image/webp']);
export function decodeImageAttachment(image){
  if(!image || typeof image!=='object' || !imageFormats.has(image.mimeType) ||
      typeof image.data!=='string' || !image.data.length ||
      image.data.length>Math.ceil(MAX_IMAGE_BYTES/3)*4+4 ||
      image.data.length%4!==0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image.data))
    throw Error('Invalid PNG, JPEG or WebP image / Ugyldigt PNG-, JPEG- eller WebP-billede');
  const bytes=Buffer.from(image.data,'base64');
  if(!bytes.length || bytes.length>MAX_IMAGE_BYTES || bytes.toString('base64')!==image.data)
    throw Error('Invalid image payload / Ugyldige billeddata');
  const png=bytes.length>=8 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpg=bytes.length>=3 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
  const webp=bytes.length>=12 && bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP';
  if(!(image.mimeType==='image/png'&&png || image.mimeType==='image/jpeg'&&jpg || image.mimeType==='image/webp'&&webp))
    throw Error('Image content does not match format / Billedet passer ikke til filformatet');
  return {mimeType:image.mimeType,data:image.data,bytes};
}
function validatedImages(value){
  if(value===undefined || value===null)return [];
  if(!Array.isArray(value) || value.length>MAX_IMAGE_REQUESTS)throw Error('At most two images / Højst to billeder');
  const result=value.map(decodeImageAttachment);
  if(result.reduce((total,image)=>total+image.bytes.length,0)>MAX_IMAGE_BATCH_BYTES)
    throw Error('Images exceed the size limit / Billederne er for store');
  return result;
}
const mediaIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function privateCommand(command,args,input='',missingOK=false,timeout=30000) {
  return new Promise((resolve,reject)=>{
    const child=execFile(command,args,{windowsHide:true,maxBuffer:1048576,timeout},(error,stdout,stderr)=>error && !(missingOK && error.code===1 && !stdout && !stderr)?reject(Error('The system password store is unavailable. / Styresystemets nøgleboks er ikke tilgængelig.')):resolve(stdout));
    child.stdin.on('error',()=>{});child.stdin.end(input);
  });
}
// On a Mac the keychain remembers which program it allowed. The app itself is
// new in every version, so a small program that never changes opens it.
export function keychainProgram(native,platform=process.platform,exists=existsSync) {
  if(platform!=='darwin'||!native||!path.isAbsolute(native))return native;
  const helper=path.join(path.dirname(native),'../Helpers/ForgeShareVault');return exists(helper)?helper:native;
}
export function systemStore({platform=process.platform,native=keychainProgram(process.env.FORGESHARE_NATIVE),run=privateCommand}={}) {
  const perform=async(action,input)=>{
    if(platform==='linux')return run('secret-tool',action==='read'?['lookup','application','org.huwiki.ForgeShare','account','vault-v1']:['store','--label=ForgeShare','application','org.huwiki.ForgeShare','account','vault-v1'],input,action==='read');
    if(platform==='win32' && (!native || !path.isAbsolute(native))) {
      // Node-only Windows package reuses the identical CurrentUser DPAPI file.
      // PowerShell receives only a fixed script path and read/write operation; secrets use stdin.
      const script=path.join(path.dirname(fileURLToPath(import.meta.url)),'VaultWindows.ps1');
      return run('powershell.exe',['-NoProfile','-NonInteractive','-File',script,action],input);
    }
    if(!native || !path.isAbsolute(native))throw Error('Open the ForgeShare app to use the vault. / Åbn ForgeShare-appen for at bruge nøgleboksen.');
    // The Mac may ask for the password of the keychain first. Somebody has to
    // find it and type it, so the question is not taken away after half a minute.
    return platform==='darwin'?run(native,['--vault',action],input,false,900000):run(native,['--vault',action],input);
  };
  return {async read(){const text=await perform('read');return text.trim()?JSON.parse(text):{};},async write(data){await perform('write',JSON.stringify(data));}};
}
export function publicConnection(c) {return {id:c.id,name:c.name,provider:c.provider,serverUrl:c.serverUrl,model:c.model,hasKey:!!c.secret};}
export function validateConnection(input) {
  if(!limited(input.name)||!input.name.trim()||!['lmstudio','ollama','openai','gemini','claude','compatible'].includes(input.provider)||!limited(input.model,200))throw Error('Invalid connection');
  let url=new URL(HOSTS[input.provider]||input.serverUrl);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw Error('Use a server address without an API path. / Brug serveradressen uden en API-sti.');
  if(typeof input.secret!=='string'||input.secret.length>8192||/[\r\n]/.test(input.secret))throw Error('Invalid credential');
  if(input.provider==='gemini'&&!input.secret.trim())throw Error('Gemini needs an API key from Google AI Studio / Gemini kræver en API-nøgle fra Google AI Studio.');
  if(input.provider==='claude'&&!input.secret.trim())throw Error('Claude needs an API key from the Claude Console / Claude kræver en API-nøgle fra Claude Console.');
  return {id:input.id||randomUUID(),name:input.name.trim(),provider:input.provider,serverUrl:url.origin,model:input.model,secret:input.secret.trim()};
}
const LOCKED='The Mac asks whether ForgeShare may open the keychain. Write the password you log in with, and choose Always Allow. / Mac’en spørger, om ForgeShare må åbne nøgleringen. Skriv den kode, du logger ind på Mac’en med, og vælg Tillad altid.';
const lockedError=()=>Object.assign(Error(LOCKED),{locked:true});
export class Vault {
  // remember: keep what was read until some ForgeShare process changes the vault.
  // patience: how long a wiki waits while the system asks the owner for permission.
  constructor({root,lock,store=systemStore(),library,now=Date.now,fetcher=fetch,remember=false,patience=0}) {Object.assign(this,{root,lock,store,library,now,fetcher,remember,patience});this.kept=null;this.reading=null;this.refused=0;this.inFlight=new Set();this.attempts=[];this.asking=false;this.quietUntil=0;}
  async stamp(){try{return await readFile(path.join(this.root,'vault-changed'),'utf8');}catch{return '';}}
  // Wikis ask again and again. All of them wait for the same answer, a no is
  // respected for two minutes, and nothing is asked twice without a reason.
  async read(){
    if(!this.remember)return this.open();
    const stamp=await this.stamp();if(this.kept?.stamp===stamp)return structuredClone(this.kept.data);
    if(!this.reading){
      if(this.refused>this.now())throw lockedError();
      this.reading=this.open().then(data=>{this.kept={stamp,data};return data;},error=>{this.refused=this.now()+120000;throw error;}).finally(()=>{this.reading=null;});
      this.reading.catch(()=>{});
    }
    let timer;const wait=this.patience?[new Promise((done,fail)=>{timer=setTimeout(()=>fail(lockedError()),this.patience);})]:[];
    try{return structuredClone(await Promise.race([this.reading,...wait]));}finally{clearTimeout(timer);}
  }
  async open(){const data=await this.store.read();if(Object.keys(data).length===0)return empty();if(data.version!==1||!Array.isArray(data.connections)||!Array.isArray(data.grants))throw Error('Unknown vault format');return data;}
  async change(fn){const release=await this.lock(this.root,'vault');try{const data=await this.open(),result=await fn(data);await this.store.write(data);await writeFile(path.join(this.root,'vault-changed'),randomUUID(),{mode:0o600});return result;}finally{await release();}}
  async saveConnection(input){const c=validateConnection(input);return this.change(d=>{d.connections=d.connections.filter(e=>e.id!==c.id);d.connections.push(c);return publicConnection(c);});}
  async pending(){try {return JSON.parse(await readFile(path.join(this.root,'access-requests.json'),'utf8')).filter(p=>p.expires>this.now());}catch(e){if(e.code==='ENOENT')return [];throw e;}}
  async changePending(fn){const release=await this.lock(this.root,'requests');try {const p=await this.pending(),result=await fn(p);const file=path.join(this.root,'access-requests.json'),tmp=file+'.'+randomUUID();await writeFile(tmp,JSON.stringify(p),{mode:0o600,flag:'wx'});await rename(tmp,file);return result;}finally{await release();}}
  // The owner's own devices need no approval. For another person that Tailscale
  // knows, one approval is for one wiki on all of that person's devices, and for
  // anybody else for one wiki in one browser. It covers every AI connection in
  // the vault, also those added later, until it is removed there.
  async pair(wikiId,label,existingToken,{library=false,who={}}={}){
    if(!limited(label,80)||!label.trim())throw Error('Name this device / Navngiv denne enhed');
    const entries=(await this.library()).entries;if(!entries.some(e=>e.id===wikiId))throw Error('Unknown wiki');
    const data=await this.read();
    if(who.owner){if(data.closed?.includes(wikiId))throw Error('Closed for AI in ForgeShare / Lukket for AI i ForgeShare');return {approved:true};}
    const person=who.login?hash('tailscale:'+who.login):'',mine=person||hash(existingToken||''),known=person||/^[a-f0-9]{64}$/.test(existingToken||'')?data.grants.find(g=>g.wikiId===wikiId&&g.hash===mine&&g.expires>this.now()):null;
    if(known?.allConnections&&!(library&&!known.wikiIds.length))return {...(person?{}:{token:existingToken}),approved:true};
    return this.changePending(p=>{
      const old=p.find(e=>e.wikiId===wikiId && e.hash===mine);
      if(old){old.library=old.library||library;return {...(person?{}:{token:existingToken}),code:old.code,id:old.id};}
      if(p.length>=20)throw Error('Too many requests. / For mange anmodninger.');
      // Asking for more never takes away the access somebody already has.
      const token=person?undefined:known?existingToken:randomBytes(32).toString('hex'),code=randomBytes(4).toString('hex').toUpperCase(),id=randomUUID();
      p.push({id,wikiId,label:((who.login?who.login+' · ':'')+label.trim()).slice(0,200),hash:person||hash(token),code,library,expires:this.now()+600000});return {...(token?{token}:{}),code,id};
    });
  }
  async approve(id,connectionIds,wikiIds){
    // Requests never grant anything until this native-only method is called.
    const all=connectionIds==='all';
    return this.changePending(async p=>{
      const item=p.find(e=>e.id===id);if(!item)throw Error('Request expired / Anmodningen er udløbet');
      const entries=(await this.library()).entries;
      await this.change(d=>{
        if(!all&&!connectionIds.every(id=>d.connections.some(c=>c.id===id))||!wikiIds.every(id=>entries.some(e=>e.id===id)))throw Error('Invalid selection');
        const before=d.grants.find(g=>g.wikiId===item.wikiId&&g.hash===item.hash);
        d.grants=d.grants.filter(g=>g!==before&&g.expires>this.now());
        const {library:asked,...rest}=item;
        d.grants.push({...rest,...(all?{allConnections:true}:{}),connectionIds:all?[]:[...new Set(connectionIds)],wikiIds:[...new Set([...(before?.wikiIds||[]),...wikiIds])],expires:this.now()+365*86400000});
      });p.splice(p.indexOf(item),1);
    });
  }
  async refuse(id){return this.changePending(p=>{const i=p.findIndex(e=>e.id===id);if(i>=0)p.splice(i,1);});}
  // The question on the owner's own screen. One at a time, and quiet for a
  // minute after a no, so that nobody can fill the screen with questions.
  async askOwner(id,ask,t){
    if(this.asking||this.quietUntil>this.now())return false;this.asking=true;
    try{
      const item=(await this.pending()).find(e=>e.id===id);if(!item)return false;
      const library=await this.library(),wiki=library.entries.find(e=>e.id===item.wikiId)?.name||'?';
      const yes=t('Allow','Tillad'),more=t('Allow, and show my wiki overview','Tillad, og vis min wikioversigt');
      // Windows shows choices as a list, where Allow would first have to be marked.
      // With one possible answer, OK and Cancel are plainer.
      const windows=(this.platform||process.platform)==='win32',put=async(text,choices)=>{if(!windows||choices.length>1)return ask('choice',text,choices);await ask('confirm',(text+'\n\n'+t('OK = Allow','OK = Tillad')).replace(/\n/g,'\r\n'));return choices[0];};
      const picked=await put(t(`“${wiki}” in ${item.label} wants to use your AI connections.\n\nThe keys stay in ForgeShare. Use may cost API credit. You only need to answer once.\n\nCode: ${item.code}`,`“${wiki}” i ${item.label} vil bruge dine AI-forbindelser.\n\nNøglerne bliver i ForgeShare. Brugen kan koste af din API-saldo. Du skal kun svare én gang.\n\nKode: ${item.code}`),item.library?[more,yes]:[yes]);
      if(picked!==yes&&picked!==more){this.quietUntil=this.now()+60000;await this.refuse(id);return false;}
      await this.approve(id,'all',picked===more?library.entries.map(e=>e.id):[]);return true;
    }catch(e){this.quietUntil=this.now()+60000;if(e.cancelled){await this.refuse(id);return false;}throw e;}
    finally{this.asking=false;}
  }
  async revoke(id){await this.change(d=>{d.grants=d.grants.filter(g=>g.id!==id);});}

  imageDirectory(wikiId){return path.join(this.root,'ai-media',hash(String(wikiId)));}
  async saveMedia(wikiId,input){
    const image=decodeImageAttachment(input),dir=this.imageDirectory(wikiId);
    await mkdir(dir,{recursive:true,mode:0o700});
    // A shared/approved device must not be able to fill the host disk indefinitely.
    const names=(await readdir(dir)).filter(name=>mediaIdPattern.test(name.replace(/\.bin$/,''))&&name.endsWith('.bin'));
    if(names.length>=500)throw Error('Local media library is full / Det lokale billedbibliotek er fyldt');
    let total=0;for(const name of names)total+=(await stat(path.join(dir,name))).size;
    if(total+image.bytes.length>128*1024*1024)throw Error('Local media quota exceeded / Grænse for lokale billeder nået');
    const id=randomUUID(),dataPath=path.join(dir,id+'.bin'),metaPath=path.join(dir,id+'.json');
    const name=limited(input.name,120)?input.name.trim():'';
    await writeFile(dataPath,image.bytes,{flag:'wx',mode:0o600});
    try{await writeFile(metaPath,JSON.stringify({id,mimeType:image.mimeType,name,bytes:image.bytes.length}),{flag:'wx',mode:0o600});}
    catch(e){await rm(dataPath,{force:true});throw e;}
    return {ok:true,id,mimeType:image.mimeType,name,bytes:image.bytes.length};
  }
  async loadMedia(wikiId,input){
    if(!mediaIdPattern.test(input?.id||''))throw Error('Invalid local image reference / Ugyldig lokal billedreference');
    const dir=this.imageDirectory(wikiId),id=input.id;
    const meta=JSON.parse(await readFile(path.join(dir,id+'.json'),'utf8'));
    if(meta.id!==id || !imageFormats.has(meta.mimeType) || !Number.isSafeInteger(meta.bytes) || meta.bytes>MAX_IMAGE_BYTES)
      throw Error('Invalid local media metadata / Ugyldige billedoplysninger');
    const bytes=await readFile(path.join(dir,id+'.bin'));
    if(bytes.length!==meta.bytes)throw Error('Invalid stored media / Ugyldigt gemt billede');
    const image=decodeImageAttachment({mimeType:meta.mimeType,data:bytes.toString('base64')});
    return {ok:true,id,mimeType:meta.mimeType,data:image.data,bytes:bytes.length};
  }
  async grant(wikiId,token,who={}){
    const d=await this.read();
    if(who.owner){
      // A wiki in the owner's own library, on one of the owner's own devices.
      const entries=(await this.library()).entries;
      if(entries.some(e=>e.id===wikiId)&&!d.closed?.includes(wikiId))return {d,g:{id:'owner-'+wikiId,wikiId,owner:true,allConnections:true,connectionIds:[],wikiIds:entries.map(e=>e.id)}};
      throw Error('Approval required / Godkendelse kræves');
    }
    const keys=[...(who.login?[hash('tailscale:'+who.login)]:[]),...(/^[a-f0-9]{64}$/.test(token||'')?[hash(token)]:[])];
    const g=d.grants.find(g=>g.wikiId===wikiId&&keys.includes(g.hash)&&g.expires>this.now());
    if(!g)throw Error('Approval required / Godkendelse kræves');return {d,g};
  }
  async call(wikiId,token,operation,input={},who={},signal) {
    const {d,g}=await this.grant(wikiId,token,who);
    const allowed=d.connections.filter(c=>g.allConnections||g.connectionIds.includes(c.id));
    if(operation==='connections')return {connections:allowed.map(publicConnection),all:!!g.allConnections,owner:!!g.owner,perMinute:RATE};
    if(operation==='library')return {entries:(await this.library()).entries.filter(e=>g.wikiIds.includes(e.id)).map(e=>({id:e.id,name:e.name,description:e.description,kind:e.kind,url:e.shareUrl||'',addressIsLastKnown:true,hasLogin:!!d.wikiLogins[e.id]}))};
    if(operation==='media-get')return this.loadMedia(wikiId,input);
    if(operation==='media-save'){
      if(!allowed.length)throw Error('AI access approval required / Godkend AI-adgang først');
      this.attempts=this.attempts.filter(a=>a.time>this.now()-60000);
      if(this.attempts.filter(a=>a.id===g.id&&a.media).length>=10)throw Error('Please wait before saving more images / Vent før du gemmer flere billeder');
      this.attempts.push({id:g.id,time:this.now(),media:true});
      return this.saveMedia(wikiId,input);
    }
    if(!['models','generate'].includes(operation))throw Error('Unknown operation');
    const c=allowed.find(c=>c.id===input.connectionId);if(!c)throw Error('Connection not approved / Forbindelsen er ikke godkendt');
    // One question at a time to each AI, so a slow one does not hold up the others.
    const line=[g.id,c.id,operation].join(' ');
    if(this.inFlight.has(line))throw Error('Wait for the previous answer / Vent på det forrige svar');
    this.attempts=this.attempts.filter(a=>a.time>this.now()-60000);if(this.attempts.filter(a=>a.id===g.id).length>=RATE)throw Error('Please wait a minute / Vent et minut');
    this.attempts.push({id:g.id,time:this.now()});this.inFlight.add(line);
    try{return await this.request(c,operation,input,signal);}finally{this.inFlight.delete(line);}
  }
  async request(c,operation,input,signal){
    const ollama=c.provider==='ollama',gemini=c.provider==='gemini',claude=c.provider==='claude';let body,modelId='';
    if(operation==='generate'){
      if(input.consent!==true||!Array.isArray(input.messages)||input.messages.length>100||!input.messages.length)throw Error('Confirm before sending / Bekræft før afsendelse');
      const messages=input.messages.map(m=>{if(!['user','assistant','system'].includes(m.role)||typeof m.content!=='string'||m.content.length>100000)throw Error('Invalid message');return {role:m.role,content:m.content};});
      const images=validatedImages(input.images);
      if(images.length && !messages.some(m=>m.role==='user'))throw Error('Image requires a user message / Billedet kræver en brugerbesked');
      const model=input.model||c.model,short=input.effort==='low';
      if(!limited(model,200)||!model)throw Error('Choose a model / Vælg en model');
      if(gemini){
        modelId=String(model).replace(/^models\//,'');
        if(!/^[A-Za-z0-9._-]+$/.test(modelId))throw Error('Invalid Gemini model / Ugyldigt Gemini-modelnavn');
        const system=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n\n');
        const contents=messages.filter(m=>m.role!=='system').map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]}));
        if(!contents.length)throw Error('No user or assistant messages / Ingen beskeder at sende');
        if(images.length){
          const last=contents.findLastIndex(m=>m.role==='user');
          contents[last].parts.push(...images.map(im=>({inline_data:{mime_type:im.mimeType,data:im.data}})));
        }
        body={contents,generationConfig:{maxOutputTokens:ANSWER_TOKENS}};
        // Gemini 3 and later take a level, 2.5 a number of tokens.
        const version=Number(/^gemini-(\d+(?:\.\d+)?)/.exec(modelId)?.[1]);if(short&&version>=2.5)body.generationConfig.thinkingConfig=version>=3?{thinkingLevel:'low'}:{thinkingBudget:1024};
        if(system)body.systemInstruction={parts:[{text:system}]};
      }else if(claude){
        const system=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n\n'),rest=messages.filter(m=>m.role!=='system');
        if(!rest.length)throw Error('No user or assistant messages / Ingen beskeder at sende');
        if(images.length){const last=rest.findLastIndex(m=>m.role==='user');rest[last].content=[...images.map(im=>({type:'image',source:{type:'base64',media_type:im.mimeType,data:im.data}})),{type:'text',text:rest[last].content}];}
        body={model,max_tokens:ANSWER_TOKENS,messages:rest,...(system?{system}:{})};
      }else{
        body={model,messages,stream:false,...(!ollama?{...(c.provider==='openai'?{max_completion_tokens:ANSWER_TOKENS,...(short&&/^(?:gpt-[5-9]|o\d)/.test(model)?{reasoning_effort:'low'}:{})}:{max_tokens:LOCAL_TOKENS})}:{options:{num_predict:LOCAL_TOKENS}})};
        if(images.length){
          const last=body.messages.findLastIndex(m=>m.role==='user');
          if(ollama)body.messages[last].images=images.map(im=>im.data);
          else body.messages[last].content=[
            {type:'text',text:body.messages[last].content},
            ...images.map(im=>({type:'image_url',image_url:{url:'data:'+im.mimeType+';base64,'+im.data}}))
          ];
        }
      }
    }
    // Cloud destinations are fixed even if a stored connection is damaged.
    const server=HOSTS[c.provider]||c.serverUrl;
    const headers={'Content-Type':'application/json'};
    if(gemini)headers['x-goog-api-key']=c.secret;
    else if(claude){headers['x-api-key']=c.secret;headers['anthropic-version']='2023-06-01';}
    else if(c.secret)headers.Authorization='Bearer '+c.secret;
    const fetchJson=async(endpoint,payload)=>{
      const response=await this.fetcher(server+endpoint,{method:payload?'POST':'GET',headers,body:payload?JSON.stringify(payload):undefined,redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(240000)]):AbortSignal.timeout(240000)});
      if(!response.ok)throw Error('upstream:'+response.status);
      let chunks=[],size=0;
      for await(const chunk of response.body){chunks.push(Buffer.from(chunk));size+=chunk.length;if(size>2097152)throw Error('large response');}
      let raw=Buffer.concat(chunks).toString('utf8');
      // Upstream errors/echoes cannot leak credentials into a wiki.
      if(c.secret)raw=raw.split(c.secret).join('[private]');
      return JSON.parse(raw);
    };
    try{
      if(gemini&&operation==='models'){
        const models=[],seen=new Set();let nextPage='';
        // Gemini may paginate its catalog. Bound the number of pages and results.
        for(let page=0;page<5;page++){
          const endpoint='/v1beta/models?pageSize=100'+(nextPage?'&pageToken='+encodeURIComponent(nextPage):'');
          const data=await fetchJson(endpoint);
          if(!Array.isArray(data.models))throw Error('invalid model response');
          for(const item of data.models){
            if(item.supportedGenerationMethods&&(!Array.isArray(item.supportedGenerationMethods)||!item.supportedGenerationMethods.includes('generateContent')))continue;
            const name=String(item.name||'').replace(/^models\//,'');
            if(!/^[A-Za-z0-9._-]+$/.test(name)||seen.has(name))continue;
            seen.add(name);models.push(name);
            if(models.length>=500)break;
          }
          if(models.length>=500)break;
          nextPage=typeof data.nextPageToken==='string'&&data.nextPageToken.length<=2048?data.nextPageToken:'';
          if(!nextPage)break;
        }
        return {ok:true,models};
      }
      const endpoint=gemini?'/v1beta/models/'+encodeURIComponent(modelId)+':generateContent':
        operation==='models'?(ollama?'/api/tags':claude?'/v1/models?limit=100':'/v1/models'):(ollama?'/api/chat':claude?'/v1/messages':'/v1/chat/completions');
      let data;try{data=await fetchJson(endpoint,body);}
      catch(error){
        // A model that does not know the wish about thinking is asked without it.
        if(error.message!=='upstream:400'||!(body?.reasoning_effort||body?.generationConfig?.thinkingConfig))throw error;
        delete body.reasoning_effort;delete body.generationConfig?.thinkingConfig;data=await fetchJson(endpoint,body);
      }
      if(operation==='models')return {ok:true,models:(ollama?data.models:data.data||[]).map(m=>String(ollama?m.name:m.id).split(c.secret||'\u0000').join('[private]')).slice(0,500)};
      const content=gemini?(data.candidates?.[0]?.content?.parts||[]).filter(p=>typeof p.text==='string').map(p=>p.text).join('\n'):
        claude?(data.content||[]).filter(p=>p.type==='text').map(p=>p.text).join('\n'):ollama?data.message?.content:data.choices?.[0]?.message?.content;
      if(typeof content!=='string'||!content.trim())throw Error('missing content');
      return {ok:true,content:c.secret?content.split(c.secret).join('[private]'):content};
    }catch(error){
      if(signal?.aborted)throw Error('Stopped / Stoppet');
      if(gemini&&/^upstream:(401|403)$/.test(error.message||''))throw Error('Gemini rejected the API key or access (HTTP '+error.message.split(':')[1]+') / Gemini afviste API-nøgle eller adgang.');
      if(gemini&&error.message==='upstream:429')throw Error('Gemini quota or rate limit (HTTP 429) / Grænse for Gemini-kald eller kvote.');
      if(gemini&&error.message==='upstream:404')throw Error('Gemini model not found (HTTP 404) / Gemini-modellen findes ikke.');
      const who=LABELS[c.provider]||c.name;
      if(/^upstream:(401|403)$/.test(error.message||''))throw Error(`${who} rejected the API key (HTTP ${error.message.split(':')[1]}) / ${who} afviste API-nøglen.`);
      if(error.message==='upstream:429')throw Error(`${who}: no credit left, or too many questions (HTTP 429) / ${who}: Saldoen er brugt, eller der er spurgt for mange gange.`);
      if(error.message==='upstream:404')throw Error(`${who}: the model was not found (HTTP 404) / ${who}: Modellen findes ikke.`);
      if(error.message==='missing content')throw Error(`${who} gave no text. Try another model. / ${who} gav intet svar. Prøv en anden model.`);
      if(error.name==='TimeoutError')throw Error(`${who} did not answer in four minutes / ${who} svarede ikke inden for fire minutter.`);
      throw Error('The AI connection did not answer. Check it in ForgeShare. / AI-forbindelsen svarede ikke. Kontrollér den i ForgeShare.');
    }
  }
}
// The newest small, quick model. Another can be chosen in the wiki at any time.
export function bestModel(provider,models){
  const newest=pattern=>models.map(m=>({m,v:pattern.exec(m)})).filter(x=>x.v).sort((a,b)=>Number(b.v[1])-Number(a.v[1]))[0]?.m;
  if(provider==='gemini')return newest(/^gemini-(\d+(?:\.\d+)?)-flash$/)||models.find(m=>/flash/.test(m)&&!/image|tts|live|audio/.test(m))||'';
  if(provider==='openai')return newest(/^gpt-(\d+(?:\.\d+)?)-(?:mini|luna)$/)||'';
  if(provider==='claude')return models.find(m=>/sonnet/.test(m))||models[0]||'';
  return models.find(m=>!/embed/i.test(m))||'';
}
export async function vaultDialog(vault,ask,t){
  const add=t('Add an AI','Tilføj en AI'),password=t('Save another password','Gem en anden adgangskode'),approve=t('Answer a wiki that asks for access','Svar en wiki, der beder om adgang'),manage=t('Remove an AI or an access','Fjern en AI eller en adgang'),which=t('Choose which wikis may use AI','Vælg, hvilke wikier der må bruge AI');
  const waiting=await vault.pending(),saved=await vault.read(),names=saved.connections.map(c=>c.name+(c.model?' ('+c.model+')':''));
  const action=await ask('choice',t('Your AIs: ','Dine AI’er: ')+(names.join(', ')||t('none yet','ingen endnu'))+'\n\n'+t('The wikis in your library can use them on all your own devices. Others must ask. The keys stay on this computer.','Wikierne i dit bibliotek kan bruge dem på alle dine egne enheder. Andre skal spørge. Nøglerne bliver på denne computer.'),[...(waiting.length?[approve]:[]),add,which,manage,password]);
  if(action===add){
    const providers=['Google Gemini','OpenAI','Claude','LM Studio','Ollama',t('Another AI server','En anden AI-server')];
    const picked=await ask('choice',t('Which AI?','Hvilken AI?'),providers),index=providers.indexOf(picked);if(index<0)return;
    const provider=['gemini','openai','claude','lmstudio','ollama','compatible'][index],cloud=!!HOSTS[provider];
    const serverUrl=HOSTS[provider]||await ask('text',t('Server address','Serveradresse'),provider==='lmstudio'?'http://127.0.0.1:1234':provider==='ollama'?'http://127.0.0.1:11434':'https://');
    let secret='';
    if(cloud||provider==='compatible'&&await ask('choice',t('Does this AI need a key?','Kræver denne AI en nøgle?'),[t('No','Nej'),t('Yes','Ja')])===t('Yes','Ja'))
      secret=(await ask('password',t(`Paste the API key for ${picked}. It is kept in this computer's own password store.`,`Indsæt API-nøglen til ${picked}. Den gemmes i computerens egen nøglering.`))).trim();
    if(cloud&&!secret)return;
    // A new key for the same service takes the place of the old one.
    const same=saved.connections.find(c=>c.provider===provider&&c.serverUrl===new URL(serverUrl).origin);
    const c=validateConnection({id:same?.id,name:same?.name||picked,provider,serverUrl,secret,model:same?.model||''});
    let models=[];
    try{models=(await vault.request(c,'models',{})).models;}
    catch(e){if(/rejected|afviste/.test(e.message))throw Error(t(`${picked} did not accept the key. Nothing was saved.`,`${picked} godtog ikke nøglen. Intet er gemt.`));}
    const model=(models.includes(c.model)?c.model:'')||bestModel(provider,models)||await ask('text',t('Which model? Write its name.','Hvilken model? Skriv dens navn.'),c.model);
    await vault.saveConnection({...c,model});
    await ask('info',t(`${c.name} is ready with ${model}. Wikis you have allowed can use it at once.`,`${c.name} er klar med ${model}. De wikier, du har givet adgang, kan bruge den med det samme.`));
  }else if(action===password){
    const name=await ask('text',t('Name this password','Navngiv adgangskoden')),secret=await ask('password',t('Password','Adgangskode'));
    if(!limited(name)||!name.trim()||typeof secret!=='string'||!secret||secret.length>8192)throw Error(t('Enter a name and password','Indtast navn og adgangskode'));
    await vault.change(d=>{d.passwords.push({id:randomUUID(),name:name.trim(),secret});});
    await ask('info',t('Stored privately. Passwords are never returned to a wiki.','Gemt privat. Adgangskoder udleveres aldrig til en wiki.'));
  }else if(action===which){
    const entries=(await vault.library()).entries.filter(e=>e.kind!=='site'),closed=saved.closed||[],mark=e=>(closed.includes(e.id)?t('✕ closed for AI: ','✕ lukket for AI: '):t('✓ may use AI: ','✓ må bruge AI: '))+e.name,labels=entries.map((e,i)=>mark(e)+(entries.some((x,j)=>j!==i&&x.name===e.name)?' · '+e.id.slice(0,8):''));
    if(!entries.length)return ask('info',t('Your library is empty.','Dit bibliotek er tomt.'));
    const e=entries[labels.indexOf(await ask('choice',t('Choose a wiki to change it','Vælg en wiki for at ændre den'),labels))];if(!e)return;
    await vault.change(d=>{const now=new Set(d.closed||[]);if(now.has(e.id))now.delete(e.id);else now.add(e.id);d.closed=[...now];});
    await ask('info',closed.includes(e.id)?t(`“${e.name}” may use your AIs again.`,`“${e.name}” må bruge dine AI’er igen.`):t(`“${e.name}” is closed for AI on your devices. Access you have given others is removed separately.`,`“${e.name}” er lukket for AI på dine enheder. Adgang, du har givet andre, fjernes for sig.`));
  }else if(action===approve){
    const library=await vault.library(),labels=waiting.map(p=>(library.entries.find(e=>e.id===p.wikiId)?.name||'?')+' · '+p.label+' · '+p.code);
    const p=waiting.length===1?waiting[0]:waiting[labels.indexOf(await ask('choice',t('Which one?','Hvilken?'),labels))];if(!p)return;
    vault.quietUntil=0;await vault.askOwner(p.id,ask,t);
  }else if(action===manage){
    const d=await vault.read(),entries=(await vault.library()).entries,items=[...d.grants.map(g=>({label:t('Remove access: ','Fjern adgang: ')+(entries.find(e=>e.id===g.wikiId)?.name||'?')+' · '+g.label,id:g.id,kind:'grant'})),...d.connections.map(c=>({label:t('Delete AI: ','Slet AI: ')+c.name,id:c.id,kind:'connection'})),...d.passwords.map(c=>({label:t('Delete password: ','Slet adgangskode: ')+c.name,id:c.id,kind:'password'})),...Object.keys(d.wikiLogins).map(id=>({label:t('Forget sharing codes: ','Glem delingskoder: ')+(entries.find(e=>e.id===id)?.name||id),id,kind:'wiki'}))];
    for(const item of items)if(items.filter(i=>i.label===item.label).length>1)item.label+=' · '+item.id.slice(0,8);
    if(!items.length)return ask('info',t('The vault is empty','Nøgleboksen er tom'));
    const label=await ask('choice',t('Choose what to remove','Vælg, hvad der skal fjernes'),items.map(i=>i.label)),chosen=items.find(i=>i.label===label);if(!chosen)return;
    await ask('confirm',label+'?');await vault.change(d=>{if(chosen.kind==='grant')d.grants=d.grants.filter(g=>g.id!==chosen.id);else if(chosen.kind==='connection')d.connections=d.connections.filter(c=>c.id!==chosen.id);else if(chosen.kind==='wiki')delete d.wikiLogins[chosen.id];else d.passwords=d.passwords.filter(c=>c.id!==chosen.id);});
  }
}
export function invitation({name,url,comment='',code,role,username,language='en'}) {
  const u=new URL(url);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('Invalid shared address');
  const da=language==='da',lines=[da?'Jeg har delt “'+name+'” med dig.':'I have shared “'+name+'” with you.',url];
  if(comment)lines.push('',comment);
  if(code)lines.push('',(da?'Adgangskode':'Access code')+(role?' ('+role+')':'')+': '+code,...(username?[(da?'Brugernavn: ':'Username: ')+username]:[]));
  lines.push('',da?'Computeren med delingen skal være tændt.':'The sharing computer must be on.');
  return 'mailto:?subject='+encodeURIComponent((da?'Invitation: ':'Invitation: ')+name)+'&body='+encodeURIComponent(lines.join('\n'));
}
