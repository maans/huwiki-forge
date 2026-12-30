import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile,symlink,readFile} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import {createServer} from 'node:http';
import {Vault,systemStore,invitation,decodeImageAttachment,vaultDialog,bestModel,keychainProgram,privateCommand} from '../plugins/forgeshare/helper/Vault.mjs';
import {installBridge,visitor} from '../plugins/forgeshare/helper/Bridge.mjs';
import {startSite} from '../plugins/forgeshare/helper/Site.mjs';
import {configureLogin,loginFile} from '../plugins/forgeshare/helper/Startup.mjs';
import {acquireLock,addLibraryEntry,listLibrary,registerWiki,startWiki,stopChild} from '../plugins/forgeshare/helper/ForgeShare.mjs';
async function fixture(t){const root=await mkdtemp(path.join(os.tmpdir(),'forgeshare-vault-'));t.after(()=>rm(root,{recursive:true,force:true}));let value={};const calls=[];const vault=new Vault({root,lock:acquireLock,store:{read:async()=>structuredClone(value),write:async v=>{value=structuredClone(v);}},library:async()=>({entries:[{id:'wiki-one',name:'Notes',description:'Shared notes',shareUrl:'https://notes.test.ts.net',location:'/private/path',kind:'folder'},{id:'wiki-two',name:'Private',description:'',kind:'folder'}]}),fetcher:async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify(url.endsWith('models')?{data:[{id:'test-model'}]}:{choices:[{message:{content:'Hello secret-example'}}]}));}});return {root,vault,calls,get:()=>value};}
test('vault requires explicit scoped approval; secrets never appear in metadata, completions or library',async t=>{
 const {vault,calls,get}=await fixture(t);const c=await vault.saveConnection({name:'LM',provider:'lmstudio',serverUrl:'http://127.0.0.1:1234',model:'test-model',secret:'secret-example'});
 assert.equal(c.hasKey,true);assert.equal(JSON.stringify(c).includes('secret-example'),false);
 const p=await vault.pair('wiki-one','Tablet');await assert.rejects(vault.call('wiki-one',p.token,'connections'));
 await vault.approve((await vault.pending())[0].id,[c.id],['wiki-one']);
 await assert.rejects(vault.call('wiki-two',p.token,'connections'));await assert.rejects(vault.call('wiki-one','x','connections'));
 assert.equal((await vault.call('wiki-one',p.token,'connections')).connections.length,1);
 const library=await vault.call('wiki-one',p.token,'library');assert.deepEqual(library.entries.map(e=>e.name),['Notes']);assert.equal(JSON.stringify(library).includes('/private'),false);
 await assert.rejects(vault.call('wiki-one',p.token,'generate',{connectionId:c.id,messages:[{role:'user',content:'Hi'}]}));
 const reply=await vault.call('wiki-one',p.token,'generate',{connectionId:c.id,messages:[{role:'user',content:'Hi'}],consent:true});assert.equal(reply.content,'Hello [private]');
 assert.equal(calls[0].options.headers.Authorization,'Bearer secret-example');assert.equal(calls[0].options.redirect,'error');
 await vault.revoke(get().grants[0].id);await assert.rejects(vault.call('wiki-one',p.token,'models',{connectionId:c.id}));
});
test('vault does not allow browser-chosen URLs or arbitrary secret retrieval; approval expires',async t=>{
 const {vault,calls}=await fixture(t);const c=await vault.saveConnection({name:'Cloud',provider:'openai',serverUrl:'https://attacker.invalid',model:'test',secret:'key'});
 const pair=await vault.pair('wiki-one','Phone');await vault.approve((await vault.pending())[0].id,[c.id],[]);
 await assert.rejects(vault.call('wiki-one',pair.token,'password'));
 await vault.call('wiki-one',pair.token,'models',{connectionId:c.id,url:'http://attacker.invalid'});assert.equal(calls[0].url,'https://api.openai.com/v1/models');
 vault.now=()=>Date.now()+366*86400000;await assert.rejects(vault.call('wiki-one',pair.token,'connections'));
});
test('same-origin bridge blocks cross-origin requests and keeps approval token in HttpOnly cookie',async t=>{
 const {vault}=await fixture(t),server=createServer((req,res)=>res.end('wiki'));await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>{server.close(r);server.closeAllConnections();}));
 const origin='http://127.0.0.1:'+server.address().port;installBridge(server,(op,token,input)=>op==='pair'?vault.pair('wiki-one',input.label,token):vault.call('wiki-one',token,op,input),{origins:()=>[origin]});
 const headers={'Content-Type':'application/json','X-ForgeShare':'1',Origin:origin};
 let r=await fetch(origin+'/_forgeshare/bridge/pair',{method:'POST',headers:{...headers,Origin:'https://evil.invalid'},body:'{"label":"Phone"}'});assert.equal(r.status,403);
 r=await fetch(origin+'/_forgeshare/bridge/pair',{method:'POST',headers,body:'{"label":"Phone"}'});assert.equal(r.status,200);const cookie=r.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Strict/);assert.equal((await r.json()).token,undefined);
 const request=(await vault.pending())[0];await vault.approve(request.id,[],['wiki-one']);
 r=await fetch(origin+'/_forgeshare/bridge/library',{method:'POST',headers:{...headers,Cookie:cookie.split(';')[0]},body:'{}'});assert.equal(r.status,200);assert.equal((await r.json()).entries[0].name,'Notes');
});
test('sites serve selected files read-only and block traversal, dotfiles, symlinks and unrelated files',async t=>{
 const {root}=await fixture(t),site=path.join(root,'site');await mkdir(site);await writeFile(path.join(site,'index.html'),'<h1>Site</h1>');await writeFile(path.join(site,'.secret'),'secret');await writeFile(path.join(root,'outside.txt'),'outside');await symlink(path.join(root,'outside.txt'),path.join(site,'outside.txt'));
 const s=await startSite({wiki:site,port:0,allowAnonymous:true});t.after(()=>new Promise(r=>{s.close(r);s.closeAllConnections();}));const base='http://127.0.0.1:'+s.address().port;
 assert.equal(await (await fetch(base)).text(),'<h1>Site</h1>');for(const file of ['/.secret','/outside.txt','/%2e%2e%2foutside.txt','/nope.csv'])assert.equal((await fetch(base+file)).status,404);
 assert.equal((await fetch(base,{method:'PUT',body:'changed'})).status,405);assert.equal(await readFile(path.join(site,'index.html'),'utf8'),'<h1>Site</h1>');
 const e=await addLibraryEntry({root,location:site,name:'Site',kind:'site'});assert.equal((await listLibrary(root)).entries[0].id,e.id);
 const profile=await registerWiki({root,wiki:site,name:'Site',kind:'site',localOnly:true});const child=startWiki({...profile,allowAnonymous:true});t.after(()=>stopChild(child.child));await child.ready;assert.equal(await(await fetch('http://127.0.0.1:'+profile.port)).text(),'<h1>Site</h1>');
});
test('login startup is opt-in, reversible and escapes paths without modifying another entry',async t=>{
 const {root}=await fixture(t),options={platform:'darwin',home:root};await configureLogin(true,'/Applications/Notes & Sites.app',options);assert.match(await readFile(loginFile(options),'utf8'),/Notes &amp; Sites/);await configureLogin(false,'',options);await assert.rejects(readFile(loginFile(options)));await writeFile(loginFile(options),'someone else');await assert.rejects(configureLogin(true,'/app',options));assert.equal(await readFile(loginFile(options),'utf8'),'someone else');
});
test('mail invitation defaults to link only; explicit code option is encoded as body data',()=>{
 const uri=invitation({name:'Notes',url:'https://notes.test.ts.net',comment:'Hello & hi\nsecond line'});const u=new URL(uri);assert.equal(u.searchParams.has('cc'),false);assert.match(u.searchParams.get('body'),/Hello & hi\nsecond line/);assert.doesNotMatch(uri,/Access%20code/);
 const withCode=new URL(invitation({name:'Notes',url:'https://notes.test.ts.net',code:'a&bcc=evil',role:'Reader'}));assert.equal(withCode.searchParams.has('bcc'),false);assert.match(withCode.searchParams.get('body'),/a&bcc=evil/);
});
test('system vault sends secrets through stdin and never through command arguments',async()=>{
 const calls=[],store=systemStore({platform:'darwin',native:'/app/ForgeShare',run:async(...args)=>{calls.push(args);return '{}';}});await store.write({secret:'private-value'});await store.read();assert.deepEqual(calls[0].slice(0,2),['/app/ForgeShare',['--vault','write']]);assert.equal(calls[0][2],'{"secret":"private-value"}');
});
test('sharing an HTML site needs no TiddlyWiki installation and Funnel asks only a visitor code',async t=>{
 const {guiMain,saveSharing}=await import('../plugins/forgeshare/helper/ForgeShare.mjs');
 const {root}=await fixture(t),site=path.join(root,'Website');await mkdir(site);await writeFile(path.join(site,'index.html'),'<h1>Public page</h1>');
 const entry=await addLibraryEntry({root,location:site,name:'Website',kind:'site'});let requested=0,started=false;
 await saveSharing(root,{mode:'funnel',allowAnonymous:false},entry.id);
 await guiMain({root,libraryId:entry.id,quick:true,appMode:false,findTailscale:async()=>'/mock/tailscale',readJSON:async()=>({}),checkAddressPort:async()=>{},findTiddlyWiki:async()=>assert.fail('Sites do not need TW'),
  dialog:async(kind,message,initial)=>{if(kind==='password'){requested++;return 'visitor';}if(kind==='choice')return initial[0];if(kind==='text'||kind==='optional')return '';assert.fail(message);},
  startSession:async options=>{started=true;assert.equal(options.kind,'site');assert.equal(options.codeAccess.readerCode,'visitor');assert.notEqual(options.codeAccess.editorCode,'visitor');return {url:'https://example.test.ts.net:10000',finished:new Promise(()=>{}),stop:async()=>{}};}
 });assert.equal(requested,1);assert.equal(started,true);
});


test('Gemini uses Google AI Studio API key via the native vault, without OAuth or browser secrets',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'forgeshare-gemini-'));t.after(()=>rm(root,{recursive:true,force:true}));
 let saved={},calls=[];
 const response=(data,status=200)=>new Response(JSON.stringify(data),{status});
 const vault=new Vault({root,lock:async()=>()=>{},store:{read:async()=>structuredClone(saved),write:async x=>{saved=structuredClone(x);}},
   library:async()=>({entries:[{id:'wiki-one',name:'AI Edition'}]}),
   fetcher:async(url,options)=>{
     calls.push({url,options});
     if(url.includes('/v1beta/models?pageSize=100&pageToken=second'))return response({models:[{name:'models/gemini-3.5-flash',supportedGenerationMethods:['generateContent']}]});
     if(url.includes('/v1beta/models?pageSize=100'))return response({models:[
       {name:'models/gemini-2.5-flash',supportedGenerationMethods:['generateContent']},
       {name:'models/text-embedding',supportedGenerationMethods:['embedContent']}
     ],nextPageToken:'second'});
     return response({candidates:[{content:{parts:[{text:'Klar'}]}}]});
   }});
 await assert.rejects(vault.saveConnection({name:'Gemini',provider:'gemini',serverUrl:'https://wrong.example',model:'gemini-2.5-flash',secret:''}),/Gemini/);
 const publicConnection=await vault.saveConnection({name:'Gemini',provider:'gemini',serverUrl:'https://wrong.example',model:'gemini-2.5-flash',secret:'gemini-private-key'});
 assert.equal(publicConnection.serverUrl,'https://generativelanguage.googleapis.com');
 assert.equal(publicConnection.provider,'gemini');
 assert.equal(JSON.stringify(publicConnection).includes('gemini-private-key'),false);
 const pair=await vault.pair('wiki-one','iPad');
 await vault.approve((await vault.pending())[0].id,[publicConnection.id],[]);
 const list=await vault.call('wiki-one',pair.token,'models',{connectionId:publicConnection.id});
 assert.deepEqual(list.models,['gemini-2.5-flash','gemini-3.5-flash']);
 assert.equal(calls.length,2);
 assert.ok(calls.every(x=>x.url.startsWith('https://generativelanguage.googleapis.com/v1beta/models')));
 assert.ok(calls.every(x=>x.options.headers['x-goog-api-key']==='gemini-private-key'));
 assert.ok(calls.every(x=>!x.url.includes('gemini-private-key')&&!('Authorization' in x.options.headers)));
 await assert.rejects(vault.call('wiki-one',pair.token,'generate',{connectionId:publicConnection.id,model:'gemini-2.5-flash',messages:[{role:'user',content:'Hej'}]}),/Bekræft/);
 const answer=await vault.call('wiki-one',pair.token,'generate',{connectionId:publicConnection.id,model:'gemini-2.5-flash',messages:[{role:'system',content:'Be brief'},{role:'user',content:'Hej'},{role:'assistant',content:'Hej'},{role:'user',content:'Sig klar'}],consent:true});
 assert.equal(answer.content,'Klar');
 const call=calls.at(-1);assert.equal(call.url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
 const body=JSON.parse(call.options.body);
 assert.equal(body.systemInstruction.parts[0].text,'Be brief');
 assert.deepEqual(body.contents.map(c=>c.role),['user','model','user']);
 assert.equal(JSON.stringify(answer).includes('gemini-private-key'),false);
 await assert.rejects(vault.call('wiki-one',pair.token,'generate',{connectionId:publicConnection.id,model:'https://evil.example',messages:[{role:'user',content:'x'}],consent:true}),/Gemini-modelnavn/);
});
test('Gemini errors do not expose its API key, user data or raw upstream response',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'forgeshare-gemini-error-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const vault=new Vault({root,lock:async()=>()=>{},store:{read:async()=>structuredClone(vault._db||{}),write:async x=>{vault._db=structuredClone(x);}},
 library:async()=>({entries:[{id:'wiki-one'}]}),fetcher:async()=>new Response('secret-google-key', {status:403})});
 const c=await vault.saveConnection({name:'Gemini',provider:'gemini',serverUrl:'https://generativelanguage.googleapis.com',model:'gemini-2.5-flash',secret:'secret-google-key'});
 const pair=await vault.pair('wiki-one','iPad');await vault.approve((await vault.pending())[0].id,[c.id],[]);
 await assert.rejects(vault.call('wiki-one',pair.token,'models',{connectionId:c.id}),e=>/403/.test(e.message)&&!e.message.includes('secret-google-key'));
});


test('approved LM Studio vision request carries real image bytes; text chat stays unchanged',async t=>{
 const {vault,calls}=await fixture(t);
 const c=await vault.saveConnection({name:'Gemma 4',provider:'lmstudio',serverUrl:'http://127.0.0.1:1234',model:'google/gemma-4-e4b',secret:''});
 const pair=await vault.pair('wiki-one','iPad');await vault.approve((await vault.pending())[0].id,[c.id],[]);
 const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(640000,0)]).toString('base64');
 const result=await vault.call('wiki-one',pair.token,'generate',{connectionId:c.id,model:'google/gemma-4-e4b',
   consent:true,messages:[{role:'system',content:'Answer in Danish'},{role:'user',content:'Beskriv billedet'}],
   images:[{mimeType:'image/png',data:png}]});
 assert.equal(result.ok,true);
 const request=JSON.parse(calls.at(-1).options.body);
 assert.equal(request.messages.at(-1).content[0].text,'Beskriv billedet');
 assert.equal(request.messages.at(-1).content[1].type,'image_url');
 assert.equal(request.messages.at(-1).content[1].image_url.url,'data:image/png;base64,'+png);
 assert.equal(JSON.stringify(result).includes(png),false);
 const reply=await vault.call('wiki-one',pair.token,'generate',{connectionId:c.id,consent:true,messages:[{role:'user',content:'Hej'}]});
 assert.equal(reply.ok,true);
 assert.equal(typeof JSON.parse(calls.at(-1).options.body).messages[0].content,'string');
 await assert.rejects(vault.call('wiki-one',pair.token,'generate',{connectionId:c.id,consent:true,
   messages:[{role:'user',content:'no'}],images:[{mimeType:'image/jpeg',data:png}]}),/Billedet passer/);
});
test('Ollama, Gemini and OpenAI-compatible adapters use their own image structure',async t=>{
 const {root}=await fixture(t);
 let state={},calls=[];
 const vault=new Vault({root,lock:async()=>()=>{},
   store:{read:async()=>structuredClone(state),write:async x=>{state=structuredClone(x);}},
   library:async()=>({entries:[{id:'wiki-one'}]}),
   fetcher:async (url,options)=>{calls.push({url,options});return new Response(JSON.stringify(url.includes('/api/chat')?
     {message:{content:'ok'}}:url.includes('generativelanguage')?{candidates:[{content:{parts:[{text:'ok'}]}}]}:
     {choices:[{message:{content:'ok'}}]}));}});
 const img={mimeType:'image/png',data:Buffer.from([137,80,78,71,13,10,26,10,0,0]).toString('base64')};
 for(const [provider,serverUrl] of [['ollama','http://127.0.0.1:11434'],['gemini','https://generativelanguage.googleapis.com'],['compatible','http://127.0.0.1:1234']]){
   const c=await vault.saveConnection({name:provider,provider,serverUrl,model:provider==='gemini'?'gemini-2.5-flash':'test-model',secret:provider==='gemini'?'test-private-key':''});
   const result=await vault.request({...c,secret:provider==='gemini'?'test-private-key':''},'generate',{
     consent:true,messages:[{role:'user',content:'What is this?'}],images:[img]});
   assert.equal(result.content,'ok');
   const body=JSON.parse(calls.at(-1).options.body);
   if(provider==='ollama')assert.deepEqual(body.messages[0].images,[img.data]);
   if(provider==='gemini')assert.deepEqual(body.contents[0].parts[1],{inline_data:{mime_type:img.mimeType,data:img.data}});
   if(provider==='compatible')assert.equal(body.messages[0].content[1].image_url.url,'data:image/png;base64,'+img.data);
 }
});
test('local image storage is scoped to approved wiki and does not enter its tiddlers or Vault',async t=>{
 const {vault,get}=await fixture(t);
 const c=await vault.saveConnection({name:'Local AI',provider:'lmstudio',serverUrl:'http://127.0.0.1:1234',model:'gemma',secret:''});
 const pair=await vault.pair('wiki-one','Mac');await vault.approve((await vault.pending())[0].id,[c.id],[]);
 const png=Buffer.from([137,80,78,71,13,10,26,10,0,0]).toString('base64');
 const image={mimeType:'image/png',data:png,name:'Screenshot'};
 const stored=await vault.call('wiki-one',pair.token,'media-save',image);
 assert.equal(stored.ok,true);assert.match(stored.id,/^[0-9a-f-]{36}$/);
 assert.equal(JSON.stringify(get()).includes(png),false);
 const loaded=await vault.call('wiki-one',pair.token,'media-get',{id:stored.id});
 assert.equal(loaded.data,png);assert.equal(loaded.mimeType,'image/png');
 await assert.rejects(vault.call('wiki-two',pair.token,'media-get',{id:stored.id}),/godkendelse|Approval/);
 await assert.rejects(vault.call('wiki-one',pair.token,'media-save',{...image,mimeType:'image/jpeg'}),/Billedet passer/);
 await assert.rejects(vault.call('wiki-one',pair.token,'media-get',{id:'../secrets'}),/billedreference/);
 await vault.revoke(get().grants[0].id);
 await assert.rejects(vault.call('wiki-one',pair.token,'media-get',{id:stored.id}),/godkendelse|Approval/);
 assert.throws(()=>decodeImageAttachment({mimeType:'image/png',data:'not-base64'}),/Ugyldigt/);
});
test('bridge accepts bounded image posts larger than previous 512 KiB and rejects excessive uploads',async t=>{
 const {vault}=await fixture(t);
 const c=await vault.saveConnection({name:'Gemma',provider:'lmstudio',serverUrl:'http://127.0.0.1:1234',model:'gemma',secret:''});
 const server=createServer((req,res)=>res.end('wiki'));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>{server.close(r);server.closeAllConnections();}));
 const origin='http://127.0.0.1:'+server.address().port;
 installBridge(server,(op,token,input)=>op==='pair'?vault.pair('wiki-one',input.label,token):vault.call('wiki-one',token,op,input),{origins:()=>[origin]});
 const headers={'Content-Type':'application/json','X-ForgeShare':'1',Origin:origin};
 const pairing=await fetch(origin+'/_forgeshare/bridge/pair',{method:'POST',headers,body:'{"label":"Tablet"}'});
 const cookie=pairing.headers.get('set-cookie').split(';')[0];
 await vault.approve((await vault.pending())[0].id,[c.id],[]);
 const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(500000)]).toString('base64');
 const options={method:'POST',headers:{...headers,Cookie:cookie},body:JSON.stringify({connectionId:c.id,consent:true,
   messages:[{role:'user',content:'Image'}],images:[{mimeType:'image/png',data:png}]})};
 const response=await fetch(origin+'/_forgeshare/bridge/generate',options);
 assert.equal(response.status,200);assert.equal((await response.json()).content,'Hello secret-example');
 const rejected=await fetch(origin+'/_forgeshare/bridge/generate',{method:'POST',headers:{...headers,Cookie:cookie},
   body:JSON.stringify({connectionId:c.id,padding:'x'.repeat(7*1024*1024)})});
 assert.equal(rejected.status,413);
});

// One answer is enough: for every AI, for later ones, after a restart, and
// without losing anything when a wiki asks again.
test('one approval covers every AI, also those added later, and asking again takes nothing away',async t=>{
 const {vault,get}=await fixture(t),asked=[];vault.platform='linux';const first=await vault.saveConnection({name:'LM',provider:'lmstudio',serverUrl:'http://127.0.0.1:1234',model:'m',secret:''});
 const pair=await vault.pair('wiki-one','Chrome · Mac');await assert.rejects(vault.call('wiki-one',pair.token,'connections'));
 assert.equal(await vault.askOwner(pair.id,async(kind,message,choices)=>{asked.push([kind,message,choices]);return choices[0];},(en,da)=>da),true);
 assert.equal(asked.length,1);assert.match(asked[0][1],/“Notes” i Chrome · Mac/);assert.ok(asked[0][1].includes(pair.code));assert.deepEqual(asked[0][2],['Tillad']);
 assert.deepEqual((await vault.call('wiki-one',pair.token,'connections')).connections.map(c=>c.id),[first.id]);
 const later=await vault.saveConnection({name:'OpenAI',provider:'openai',model:'x',secret:'key'});
 assert.deepEqual((await vault.call('wiki-one',pair.token,'connections')).connections.map(c=>c.id),[first.id,later.id]);
 const again=await vault.pair('wiki-one','Chrome · Mac',pair.token);assert.equal(again.approved,true);assert.equal(again.token,pair.token);assert.equal((await vault.pending()).length,0);
 // Other wikis and other browsers still have to ask.
 await assert.rejects(vault.call('wiki-two',pair.token,'connections'));await assert.rejects(vault.call('wiki-one','0'.repeat(64),'connections'));
 assert.equal((await vault.call('wiki-one',pair.token,'library')).entries.length,0,'the wiki overview is not included');
 await vault.revoke(get().grants[0].id);await assert.rejects(vault.call('wiki-one',pair.token,'connections'));
});
test('an older, narrower approval works until it is replaced by the new one',async t=>{
 const {vault,get}=await fixture(t),a=await vault.saveConnection({name:'A',provider:'lmstudio',serverUrl:'http://127.0.0.1:1',model:'m',secret:''}),b=await vault.saveConnection({name:'B',provider:'ollama',serverUrl:'http://127.0.0.1:2',model:'m',secret:''});
 const old=await vault.pair('wiki-one','Chrome');await vault.approve(old.id,[a.id],['wiki-one']);
 const more=await vault.pair('wiki-one','Chrome',old.token);assert.equal(more.token,old.token);assert.equal((await vault.call('wiki-one',old.token,'connections')).connections.length,1);
 await vault.askOwner(more.id,async(k,m,c)=>c?.[0],en=>en);assert.equal(get().grants.length,1);
 assert.deepEqual((await vault.call('wiki-one',old.token,'connections')).connections.map(c=>c.id),[a.id,b.id]);assert.equal((await vault.call('wiki-one',old.token,'library')).entries.length,1);
});
test('a no is a no, and is followed by quiet',async t=>{
 const {vault}=await fixture(t);let asked=0;const no=async()=>{asked++;throw Object.assign(Error('Cancelled'),{cancelled:true});};
 const p=await vault.pair('wiki-one','Phone');assert.equal(await vault.askOwner(p.id,no,en=>en),false);assert.equal((await vault.pending()).length,0);await assert.rejects(vault.call('wiki-one',p.token,'connections'));
 const q=await vault.pair('wiki-one','Phone');assert.equal(await vault.askOwner(q.id,no,en=>en),false);assert.equal(asked,1);
});
test('an AI is added with its key alone, and a new key replaces the old one',async t=>{
 const {vault,get}=await fixture(t),said=[];
 vault.fetcher=async(url,o)=>{assert.ok(url.startsWith('https://api.anthropic.com/v1/')||url.startsWith('https://generativelanguage.googleapis.com/'));if(url.includes('anthropic')){if(o.headers['x-api-key']==='bad')return new Response('no',{status:401});assert.equal(o.headers['anthropic-version'],'2023-06-01');assert.equal(o.headers.Authorization,undefined);return new Response(JSON.stringify(url.includes('/models')?{data:[{id:'claude-opus-9'},{id:'claude-sonnet-9'}]}:{content:[{type:'thinking',thinking:'hm'},{type:'text',text:'Hej'}]}));}
  return new Response(JSON.stringify({models:['gemini-3.5-flash-lite','gemini-3.8-flash','gemini-3.6-flash','gemini-9-flash-image'].map(name=>({name:'models/'+name}))}));};
 const ask=(...answers)=>async(kind,message)=>{if(kind==='info'){said.push(message);return '';}return answers.shift();};
 await assert.rejects(vaultDialog(vault,ask('Tilføj en AI','Claude','bad'),(en,da)=>da),/godtog ikke nøglen/);assert.equal(get().connections,undefined);
 await vaultDialog(vault,ask('Tilføj en AI','Claude',' first '),(en,da)=>da);await vaultDialog(vault,ask('Tilføj en AI','Claude','second'),(en,da)=>da);await vaultDialog(vault,ask('Tilføj en AI','Google Gemini','gem-key'),(en,da)=>da);
 assert.deepEqual(get().connections.map(c=>[c.name,c.model,c.secret]),[['Claude','claude-sonnet-9','second'],['Google Gemini','gemini-3.8-flash','gem-key']]);assert.match(said[0],/Claude er klar med claude-sonnet-9/);
 const c=get().connections[0],reply=await vault.request(c,'generate',{consent:true,messages:[{role:'system',content:'kort'},{role:'user',content:'Hej'}]});assert.equal(reply.content,'Hej');
 assert.equal(bestModel('openai',['gpt-5.4','gpt-5.4-mini','gpt-6-luna','gpt-6-luna-audio']),'gpt-6-luna');
});
test('the approval outlives a new address, and the page is told why an AI did not answer',async t=>{
 const {vault}=await fixture(t),servers=[];const c=await vault.saveConnection({name:'OpenAI',provider:'openai',model:'m',secret:'private-key'});
 const open=async()=>{const server=createServer((q,r)=>r.end('wiki'));await new Promise(r=>server.listen(0,'127.0.0.1',r));servers.push(server);const origin='http://127.0.0.1:'+server.address().port;
  installBridge(server,async(op,token,input)=>{if(op==='pair')return vault.pair('wiki-one',input.label,token);try{return await vault.call('wiki-one',token,op,input);}catch(e){throw Object.assign(e,{known:/HTTP 429/.test(e.message)});}},{origins:()=>[origin],name:()=>'abcdef0123456789'});
  return (op,body={},cookie='')=>fetch(origin+'/_forgeshare/bridge/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-ForgeShare':'1',Origin:origin,Cookie:cookie},body:JSON.stringify(body)});};
 t.after(()=>servers.forEach(s=>{s.close();s.closeAllConnections();}));
 const one=await open(),paired=await one('pair',{label:'Chrome'}),cookie=paired.headers.get('set-cookie').split(';')[0];assert.match(cookie,/^ForgeShareAccess-abcdef0123456789=/);await vault.approve((await vault.pending())[0].id,'all',[]);
 const two=await open();assert.equal((await two('connections',{},cookie)).status,200);
 vault.fetcher=async()=>new Response('raw private-key',{status:429});const failed=await two('generate',{connectionId:c.id,consent:true,messages:[{role:'user',content:'x'}]},cookie),text=await failed.text();
 assert.equal(failed.status,502);assert.match(text,/Saldoen er brugt/);assert.ok(!text.includes('private-key'));
});
// The owner's own devices are known from Tailscale. Nobody else can say so.
const OWN={login:'Maans@Example.com',local:'http://127.0.0.1:8123'},serve={'x-forwarded-for':'100.64.0.2','x-forwarded-proto':'https',host:'mac.test.ts.net:21005',origin:'https://mac.test.ts.net:21005'};
test('only Tailscale and this computer itself can speak for the owner',()=>{
 assert.deepEqual(visitor({...serve,'tailscale-user-login':'maans@example.com'},OWN),{owner:true});
 assert.deepEqual(visitor({...serve,'tailscale-user-login':'Anne@example.com'},OWN),{login:'anne@example.com'});
 assert.deepEqual(visitor({origin:OWN.local,host:'127.0.0.1:8123'},OWN),{owner:true});
 // A forged origin through Tailscale, a tagged device, a home network and Funnel.
 assert.deepEqual(visitor({...serve,origin:OWN.local,host:'127.0.0.1:8123'},OWN),{});assert.deepEqual(visitor(serve,OWN),{});
 assert.deepEqual(visitor({...serve,'tailscale-user-login':'maans@example.com'},null),{});assert.deepEqual(visitor({origin:OWN.local,host:'127.0.0.1:8123'},null),{});
 assert.deepEqual(visitor({...serve,'tailscale-user-login':'x@example.com'},{login:'',local:OWN.local}),{login:'x@example.com'});assert.deepEqual(visitor({origin:'https://evil.example',host:'127.0.0.1:8123'},OWN),{});
});
test('every one of the owner’s devices can use every AI without being asked, and a wiki can be closed',async t=>{
 const {vault,get}=await fixture(t);const a=await vault.saveConnection({name:'A',provider:'lmstudio',serverUrl:'http://127.0.0.1:1234',model:'m',secret:''});
 const server=createServer((q,r)=>r.end('wiki'));await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.close();server.closeAllConnections();});
 const local='http://127.0.0.1:'+server.address().port,far='https://mac.test.ts.net:21005';let trust={login:'maans@example.com',local};
 installBridge(server,async(op,token,input,who)=>op==='pair'?vault.pair('wiki-one',input.label,token,{who}):vault.call('wiki-one',token,op,input,who),{origins:()=>[local,far],trust:()=>trust});
 // fetch may not set Origin's host, so the raw request is made here.
 const {request}=await import('node:http');const post=(op,headers,body={})=>new Promise((resolve,reject)=>{const q=request(local+'/_forgeshare/bridge/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-ForgeShare':'1',...headers}},r=>{let s='';r.on('data',c=>s+=c);r.on('end',()=>resolve({status:r.statusCode,headers:r.headers,body:JSON.parse(s)}));});q.on('error',reject);q.end(JSON.stringify(body));});
 const device=(login,ip)=>({Origin:far,Host:'mac.test.ts.net:21005','X-Forwarded-For':ip,'X-Forwarded-Proto':'https',...(login?{'Tailscale-User-Login':login}:{})});
 for(const h of [device('maans@example.com','100.64.0.2'),device('maans@example.com','100.64.0.3'),{Origin:local}]){const r=await post('connections',h);assert.equal(r.status,200);assert.equal(r.body.owner,true);assert.deepEqual(r.body.connections.map(c=>c.id),[a.id]);}
 assert.equal((await post('generate',device('maans@example.com','100.64.0.4'),{connectionId:a.id,consent:true,messages:[{role:'user',content:'x'}]})).status,200);
 assert.equal((await post('pair',device('maans@example.com','100.64.0.2'),{label:'Safari · iPad'})).body.approved,true);assert.equal(get().grants.length,0);
 // Another person asks once, for all of that person's devices.
 assert.equal((await post('connections',device('anne@example.com','100.64.0.9'))).status,403);const asked=await post('pair',device('anne@example.com','100.64.0.9'),{label:'Safari · iPad'});assert.equal(asked.headers['set-cookie'],undefined);
 const seen=[];await vault.askOwner((await vault.pending())[0].id,async(k,m,c)=>{seen.push(m);return c?.[0];},en=>en);assert.match(seen[0],/anne@example\.com · Safari · iPad/);
 assert.equal((await post('connections',device('anne@example.com','100.64.0.77'))).status,200);assert.equal((await post('connections',device('eve@example.com','100.64.0.9'))).status,403);assert.equal((await post('connections',device('','100.64.0.9'))).status,403);
 // Home network and Funnel give no such trust.
 trust=null;assert.equal((await post('connections',device('maans@example.com','100.64.0.2'))).status,403);assert.equal((await post('connections',{Origin:local})).status,403);
 trust={login:'maans@example.com',local};const answers=['Vælg, hvilke wikier der må bruge AI','✓ må bruge AI: Notes'];await vaultDialog(vault,async kind=>kind==='info'?'':answers.shift(),(en,da)=>da);
 assert.deepEqual(get().closed,['wiki-one']);assert.equal((await post('connections',device('maans@example.com','100.64.0.2'))).status,403);
});
test('on Windows the question has a plain OK and Cancel, and OK allows',async t=>{
 const {vault}=await fixture(t);vault.platform='win32';await vault.saveConnection({name:'A',provider:'lmstudio',serverUrl:'http://127.0.0.1:1234',model:'m',secret:''});const p=await vault.pair('wiki-one','Edge · Windows'),seen=[];
 assert.equal(await vault.askOwner(p.id,async(kind,message)=>{seen.push([kind,message]);return '';},(en,da)=>da),true);
 assert.equal(seen[0][0],'confirm');assert.match(seen[0][1],/OK = Tillad/);assert.doesNotMatch(seen[0][1],/[^\r]\n/);assert.equal((await vault.call('wiki-one',p.token,'connections')).connections.length,1);
});
test('a slow AI holds up no other, and a question that is stopped ends at the AI too',async t=>{
 const {vault}=await fixture(t),slow=await vault.saveConnection({name:'Slow',provider:'lmstudio',serverUrl:'http://127.0.0.1:1234',model:'m',secret:''}),quick=await vault.saveConnection({name:'Quick',provider:'openai',model:'m',secret:'k'});
 let ended=0,begun;const started=new Promise(r=>{begun=r;});
 vault.fetcher=(url,o)=>url.startsWith('http://127.0.0.1')?new Promise((done,fail)=>{o.signal.addEventListener('abort',()=>{ended++;fail(o.signal.reason);});begun();}):Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'Hej'}}]})));
 const server=createServer((q,r)=>r.end('wiki'));await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.close();server.closeAllConnections();});const local='http://127.0.0.1:'+server.address().port;
 installBridge(server,(op,token,input,who,signal)=>vault.call('wiki-one',token,op,input,who,signal),{origins:()=>[local],trust:()=>({login:'',local})});
 const ask=(id,signal)=>fetch(local+'/_forgeshare/bridge/generate',{method:'POST',signal,headers:{'Content-Type':'application/json','X-ForgeShare':'1',Origin:local},body:JSON.stringify({connectionId:id,consent:true,messages:[{role:'user',content:'x'}]})});
 const leave=new AbortController(),first=ask(slow.id,leave.signal);first.catch(()=>{});await started;
 assert.equal((await (await ask(quick.id)).json()).content,'Hej');await assert.rejects(vault.call('wiki-one','', 'generate',{connectionId:slow.id,consent:true,messages:[{role:'user',content:'x'}]},{owner:true}),/previous answer/);
 leave.abort();await assert.rejects(first);for(let i=0;i<50&&!ended;i++)await new Promise(r=>setTimeout(r,20));assert.equal(ended,1);await new Promise(r=>setTimeout(r,20));assert.equal(vault.inFlight.size,0);
});
test('Stop goes the whole way: from the page, through the wiki’s own process, to the AI',async t=>{
 const {vault}=await fixture(t),dir=await mkdtemp(path.join(os.tmpdir(),'forgeshare-stop-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 // Stands in for TiddlyWiki: a server, and the one hook that the helper uses.
 const boot=path.join(dir,'boot.cjs');await writeFile(boot,"exports.TiddlyWiki=()=>{const hooks=[];return {hooks:{addHook:(n,f)=>hooks.push(f)},boot:{boot(){const s=require('node:http').createServer((q,r)=>r.end('wiki'));hooks.forEach(f=>f({},s));s.listen(0,'127.0.0.1');}}};};");
 const slow=await vault.saveConnection({name:'Slow',provider:'ollama',serverUrl:'http://127.0.0.1:11434',model:'m',secret:''});let ended=0,begun;const started=new Promise(r=>{begun=r;});
 vault.fetcher=(url,o)=>new Promise((done,fail)=>{o.signal.addEventListener('abort',()=>{ended++;fail(o.signal.reason);});begun();});
 const pair=await vault.pair('wiki-one','Chrome');await vault.approve(pair.id,'all',[]);
 const origin='http://wiki.test',run=startWiki({boot,wiki:dir,port:0,allowAnonymous:true,bridge:{wikiId:'wiki-one',vault,origins:[origin]}});t.after(()=>run.child.kill());const address=await run.ready;
 const cookie=['ForgeShareAccess-'+address.port+'='+pair.token].join(''),leave=new AbortController();
 const ask=fetch('http://127.0.0.1:'+address.port+'/_forgeshare/bridge/generate',{method:'POST',signal:leave.signal,headers:{'Content-Type':'application/json','X-ForgeShare':'1',Origin:origin,Cookie:cookie},body:JSON.stringify({connectionId:slow.id,consent:true,messages:[{role:'user',content:'x'}]})});ask.catch(()=>{});
 await Promise.race([started,ask.then(async r=>{throw Error(r.status+' '+await r.text());})]);assert.equal(vault.inFlight.size,1);leave.abort();
 for(let i=0;i<100&&(!ended||vault.inFlight.size);i++)await new Promise(r=>setTimeout(r,20));assert.equal(ended,1);assert.equal(vault.inFlight.size,0);
});
test('the keychain is asked once, for as long as it takes, and a no gives peace',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'forgeshare-ask-'));t.after(()=>rm(root,{recursive:true,force:true}));
 let asked=0,answer,now=Date.now(),saved={version:1,connections:[],grants:[]};const store={read:()=>{asked++;return new Promise((yes,no)=>{answer={yes:()=>yes(structuredClone(saved)),no:()=>no(Error('denied'))};});},write:async v=>{saved=v;}};
 const wiki=new Vault({root,lock:acquireLock,store,library:async()=>({entries:[]}),remember:true,patience:30,now:()=>now});
 // Every device that asks meanwhile is told what to do, and waits for the same question.
 for(let i=0;i<3;i++)await assert.rejects(wiki.read(),e=>e.locked&&/Tillad altid/.test(e.message));assert.equal(asked,1);
 answer.yes();await new Promise(r=>setTimeout(r,5));await wiki.read();await wiki.read();assert.equal(asked,1);
 // Another ForgeShare process changes the vault: then it is read again.
 const dialog=new Vault({root,lock:acquireLock,store:{read:async()=>structuredClone(saved),write:async v=>{saved=v;}},library:async()=>({entries:[]})});await dialog.saveConnection({name:'A',provider:'openai',model:'m',secret:'k'});
 const again=wiki.read();await new Promise(r=>setTimeout(r,10));answer.yes();assert.equal((await again).connections.length,1);assert.equal(asked,2);
 await dialog.saveConnection({name:'B',provider:'openai',model:'m',secret:'k'});const refused=wiki.read();await new Promise(r=>setTimeout(r,10));answer.no();await assert.rejects(refused);await assert.rejects(wiki.read(),e=>e.locked);assert.equal(asked,3);
 now+=121000;const later=wiki.read();await new Promise(r=>setTimeout(r,10));answer.yes();await later;assert.equal(asked,4);
});
test('the Mac keychain is opened by the file that never changes, and is given time',async()=>{
 const native=path.resolve('/Applications/ForgeShare.app/Contents/MacOS/ForgeShare'),helper=path.join(path.dirname(native),'../Helpers/ForgeShareVault');
 assert.equal(keychainProgram(native,'darwin',f=>f===helper),helper);assert.equal(keychainProgram(native,'darwin',()=>false),native);assert.equal(keychainProgram(native,'win32',()=>true),native);
 const calls=[];await systemStore({platform:'darwin',native,run:async(...a)=>{calls.push(a);return '{}';}}).read();assert.ok(calls[0][4]>=600000);
 assert.equal(await privateCommand(process.execPath,['-e','process.stdout.write("ok")'],'',false,900000),'ok');
});
test('a model may think for a long time: the line is kept open, and an error still gets through',async t=>{
 const server=createServer((q,r)=>r.end('wiki'));await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.close();server.closeAllConnections();});const local='http://127.0.0.1:'+server.address().port;let fail=false;
 installBridge(server,async()=>{await new Promise(r=>setTimeout(r,130));if(fail)throw Object.assign(Error('No credit / Ingen saldo'),{known:true});return {ok:true,content:'æøå'};},{origins:()=>[local],beat:30});
 const ask=(wait,op='generate')=>fetch(local+'/_forgeshare/bridge/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-ForgeShare':'1',Origin:local,...(wait?{'X-ForgeShare-Wait':'1'}:{})},body:'{}'});
 const begun=Date.now(),kept=await ask(true);assert.ok(Date.now()-begun<110,'the first sign comes before the answer');const text=await kept.text();assert.match(text,/^( \n){2,}\{/);assert.equal(JSON.parse(text).content,'æøå');
 fail=true;const told=await ask(true);assert.equal(told.status,200);assert.deepEqual(await told.json(),{error:'No credit / Ingen saldo'});
 // An older wiki, and other questions, get the status as before.
 assert.equal((await ask(false)).status,502);assert.equal((await ask(true,'models')).status,502);
});
test('short thinking is asked for in each model’s own way, and left out when it is not understood',async t=>{
 const {vault}=await fixture(t),bodies=[];let refuse=false;
 vault.fetcher=async(url,o)=>{const b=JSON.parse(o.body);bodies.push(b);if(refuse&&(b.reasoning_effort||b.generationConfig?.thinkingConfig))return new Response('{}',{status:400});return new Response(JSON.stringify(url.includes('googleapis')?{candidates:[{content:{parts:[{text:'Hej'}]}}]}:{choices:[{message:{content:'Hej'}}]}));};
 const ask=async(provider,model,effort)=>{bodies.length=0;assert.equal((await vault.request({provider,model,secret:'k',name:'x',serverUrl:'http://127.0.0.1:1'},'generate',{consent:true,effort,messages:[{role:'user',content:'x'}]})).content,'Hej');return bodies.at(-1);};
 assert.deepEqual((await ask('gemini','gemini-3.8-flash','low')).generationConfig.thinkingConfig,{thinkingLevel:'low'});assert.deepEqual((await ask('gemini','gemini-2.5-flash','low')).generationConfig.thinkingConfig,{thinkingBudget:1024});
 assert.equal((await ask('gemini','gemini-3.8-flash')).generationConfig.thinkingConfig,undefined);assert.equal((await ask('openai','gpt-5.4-mini','low')).reasoning_effort,'low');assert.equal((await ask('openai','gpt-4.1-mini','low')).reasoning_effort,undefined);assert.equal((await ask('lmstudio','gemma','low')).reasoning_effort,undefined);
 refuse=true;assert.equal((await ask('openai','gpt-5.4-mini','low')).reasoning_effort,undefined);assert.equal(bodies.length,2);assert.equal((await ask('gemini','gemini-3.8-flash','low')).generationConfig.thinkingConfig,undefined);
});
