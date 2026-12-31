// node scripts/file-uploads-browser-smoke.mjs [screenshot dir]
// Without a place and with somebody else's uploader (wiki opened as a file), then the
// wiki's folder and Google Drive (wiki on a server; Google itself is imitated).
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdtemp} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';import {pathToFileURL} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=new URL('../',import.meta.url),read=x=>readFile(new URL(x,root),'utf8'),shots=process.argv[2],dir=await mkdtemp(path.join(os.tmpdir(),'uploads-'));
const plugins=await Promise.all(['plugins/file-uploads-forge/dist/plugin.json','languages/da-DK/plugin.json'].map(async x=>JSON.parse(await read(x))));
const old='B'.repeat(160000);
const tiddlers=[...plugins,{title:'$:/language',text:'$:/languages/da-DK'},{title:'$:/SiteTitle',text:'Prøvewiki'},{title:'Gammel',type:'image/png',text:old},{title:'$:/DefaultTiddlers',text:'$:/plugins/commons/file-uploads/settings $:/plugins/commons/file-uploads/readme'}];
const html=(await read('core/empty.html')).replace(/(<script class="tiddlywiki-tiddler-store" type="application\/json">\[)/,(_,x)=>x+tiddlers.map(t=>JSON.stringify(t).replace(/</g,'\\u003C')).join(',')+',');
await writeFile(path.join(dir,'wiki.html'),html);
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox']}),errors=[];let done=0;const ok=t=>console.log('ok',++done,'-',t);
async function open(url,init){
 const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));if(init)await context.addInitScript(init);
 const load=async()=>{await page.evaluate(()=>{if(window.$tw)$tw.saverHandler.numChanges=0;/* no leave-page question */});await page.goto(url);await page.waitForFunction(()=>window.$tw?.uploadHandler);};
 return {context,page,load,
  add:(title,type='image/png',text='A'.repeat(200000))=>page.evaluate(([title,type,text])=>$tw.wiki.addTiddler({title,type,text}),[title,type,text]),
  set:(title,text)=>page.evaluate(([title,text])=>$tw.wiki.addTiddler({title,text}),[title,text]),
  get:title=>page.evaluate(t=>({...$tw.wiki.getTiddler(t).fields,modified:undefined}),title),
  send:param=>page.evaluate(param=>$tw.rootWidget.dispatchEvent({type:'tm-upload-tiddlers',param}),param),
  moved:list=>page.waitForFunction(l=>l.every(t=>$tw.wiki.getTiddler(t).fields._canonical_uri),list),
  alerts:()=>page.evaluate(()=>$tw.wiki.filterTiddlers('[prefix[$:/temp/alerts/alert]]').map(t=>$tw.wiki.getTiddlerText(t)).join()),
  quiet:()=>page.evaluate(()=>$tw.wiki.filterTiddlers('[prefix[$:/temp/alerts/alert]]').forEach(t=>$tw.wiki.deleteTiddler(t))),
  shot:n=>shots?page.screenshot({path:path.join(shots,n+'.png'),fullPage:true}):null};
}
const whole=async(w,t,n=200000)=>{const f=await w.get(t);assert.equal(f.text.length,n,t);assert.equal(f._canonical_uri,undefined,t);};

// 1. The wiki as a file
let w=await open(pathToFileURL(path.join(dir,'wiki.html')).href);await w.load();const p1=w.page;
await p1.getByText('Her lægges filerne i wikiens mappe.').waitFor();await w.set('$:/config/fileUploader','none');await p1.getByText('Når du trækker et stort billede').waitFor();
await w.add('Billede');await p1.waitForTimeout(300);await whole(w,'Billede');assert.equal(await w.alerts(),'');assert.equal(await p1.locator('.huwiki-uploads-waiting').count(),0);
ok('without a place the file quietly stays in the wiki; Danish texts');
await w.set('$:/config/fileUploader','dummy');await w.add('Prøve');await p1.waitForTimeout(300);await whole(w,'Prøve');
await w.send('Prøve');assert.match(await w.alerts(),/ikke valgt et sted/);await whole(w,'Prøve');
await w.set('$:/config/fileUploader','google-drive');await p1.getByText('Google tillader ikke login her').or(p1.getByText('så Google tillader ikke login')).first().waitFor();await w.add('Prøve 2');await p1.waitForTimeout(300);await whole(w,'Prøve 2');
ok('the test uploader cannot replace a file with an invented address; Google is refused from a file, with the reason');
await w.quiet();await w.set('$:/config/fileUploader','');
await p1.evaluate(()=>{window.sent=[];window.mode='fail';
 $tw.modules.define('$:/temp/other.js','uploader',{name:'other',caption:'Et andet sted',create:()=>({initialize(cb){cb();},deinitialize(cb){cb();},
  uploadFile(item,cb){window.sent.push(item.title);const b=item.getBlob();setTimeout(()=>mode==='fail'?cb(Error('no'),{title:item.title}):cb(null,{title:item.title,canonical_uri:mode==='empty'?'':'./'+encodeURIComponent(item.filename),fields:{'file-size':String(b.size)},uploadComplete:true}),20);}})});});
await w.add('Ny');await p1.waitForTimeout(400);await whole(w,'Ny');assert.match(await w.alerts(),/ligger stadig inde i wikien/);
await w.set('Imens','x');await p1.waitForTimeout(300);await w.quiet();const tries=await p1.evaluate(()=>sent.length);await w.set('Noget andet','x');await p1.waitForTimeout(200);assert.equal(await p1.evaluate(()=>sent.length),tries,'a failure is not repeated at every change');
await p1.evaluate(()=>{mode='empty';});await w.send('Ny');await p1.waitForTimeout(300);await whole(w,'Ny');
ok('a failure, or a reply without an address, keeps the file in the wiki, and is not repeated by itself');
await p1.evaluate(()=>{mode='fine';sent.length=0;});await w.add('En: to');await w.add('Lille','image/png','A'.repeat(500));await w.moved(['En: to']);
let t=await w.get('En: to');assert.equal(t._canonical_uri,'./'+encodeURIComponent('En- to.png'));assert.equal(t.text,'');assert.equal(t['file-size'],'150000');
await p1.waitForTimeout(200);await whole(w,'Lille',500);await whole(w,'Gammel',160000);
await p1.getByRole('button',{name:/Flyt de store filer/}).click();await w.moved(['Gammel','Billede','Prøve','Prøve 2','Ny']);await p1.waitForTimeout(100);const n=await p1.evaluate(()=>sent.length);await w.send('Gammel');await p1.waitForTimeout(100);assert.equal(await p1.evaluate(()=>sent.length),n,'a moved file is not sent again as empty');
ok('new large files move by themselves; those already in the wiki only when asked');
await p1.evaluate(()=>{window.kept=[];window.tiddlyDockMediaUpload={label:()=>'Bandmappe',store:async x=>{kept.push(x.name+' '+x.blob.type+' '+x.blob.size);return {address:'./'+x.name,fields:{'drive-file-id':'Abc1234567890'}};}};window.dispatchEvent(new Event('tiddlydock-media'));});
await p1.getByText('Bandmappe').waitFor();assert.equal(await p1.getByText('Læg filerne:').count(),0,'nothing to choose in TiddlyDock');assert.equal(await p1.getByText('Klient-id fra Google:').count(),0);await w.add('Fra dock');await w.moved(['Fra dock']);assert.equal((await w.get('Fra dock'))['drive-file-id'],'Abc1234567890');assert.deepEqual(await p1.evaluate(()=>kept),['Fra dock.png image/png 150000']);
await w.shot('uploads-dock');
// A film from an iPad: straight to Drive, never read into the wiki. A refused one is not added.
const drop=(name,type,size)=>p1.evaluate(([name,type,size])=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array(size)],name,{type}));$tw.wiki.deleteTiddler('$:/Import');for(const t of ['dragenter','dragover','drop'])document.querySelector('.tc-dropzone').dispatchEvent(new DragEvent(t,{bubbles:true,cancelable:true,dataTransfer:dt}));},[name,type,size]);
const brought=()=>p1.evaluate(()=>{const t=$tw.wiki.getTiddler('$:/Import');return t?Object.values(JSON.parse(t.fields.text).tiddlers):null;}),imported=()=>p1.waitForFunction(()=>$tw.wiki.tiddlerExists('$:/Import'));
await drop('005.m4v','video/x-m4v',6*1048576);await imported();const film=(await brought())[0];assert.deepEqual([film.type,film.text,film._canonical_uri,film['drive-file-id']],['video/mp4','','./005.m4v','Abc1234567890']);
// Exactly the same file again: the one in the wiki is shown, and nothing is sent.
await p1.evaluate(h=>$tw.wiki.addTiddler({title:'Filmen',type:'video/mp4',text:'',_canonical_uri:'./Filmen.mp4','drive-file-id':'Abc1234567890','drive-file-size':String(6*1048576),'drive-file-sha256':h}),'b69dae56a14d1a8314ed40664c4033ea0a550eea2673e04df42a66ac6b9faf2c');const sentBefore=await p1.evaluate(()=>kept.length);
await drop('Samme.mp4','video/mp4',6*1048576);await p1.waitForFunction(()=>$tw.wiki.filterTiddlers('[prefix[$:/temp/alerts/alert]]').length);assert.match(await w.alerts(),/i wikien som “Filmen”/);assert.equal(await brought(),null);assert.equal(await p1.evaluate(()=>kept.length),sentBefore);await p1.evaluate(()=>$tw.wiki.deleteTiddler('Filmen'));
await p1.evaluate(()=>{window.fine=tiddlyDockMediaUpload.store;tiddlyDockMediaUpload.store=async()=>{throw Error('nej');};});await w.quiet();
await drop('stor.mp4','video/mp4',6*1048576);await p1.waitForFunction(()=>$tw.wiki.filterTiddlers('[prefix[$:/temp/alerts/alert]]').length);assert.match(await w.alerts(),/stor\.mp4: Filen blev ikke lagt på Drev og er ikke tilføjet/);assert.equal(await brought(),null);
await drop('lille.mp4','video/mp4',90000);await imported();assert.equal((await brought())[0].text.length,120000);await p1.evaluate(()=>{tiddlyDockMediaUpload.store=fine;$tw.wiki.deleteTiddler('$:/Import');});await w.quiet();assert.equal(await p1.locator('.huwiki-uploads-waiting').count(),0);
ok('inside TiddlyDock its storage is used without any setting');
ok('in TiddlyDock a dropped film goes straight to Drive; after a refusal a large one is not put in the wiki, a small one is');
await p1.evaluate(()=>{delete window.tiddlyDockMediaUpload;window.dispatchEvent(new Event('tiddlydock-media'));});
await w.set('$:/config/fileUploads/uploadsEnabled','no');await w.set('$:/language','$:/languages/en-GB');await w.add('Slukket');await p1.waitForTimeout(300);await whole(w,'Slukket');
await p1.getByText('Store large files outside the wiki when they are added').waitFor();await p1.getByText('When you drag a large image').waitFor();
await w.set('$:/config/PageControlButtons/Visibility/$:/plugins/commons/file-uploads/Buttons/toggle-uploads','show');
await p1.locator('button[aria-label="Store files outside the wiki: off"]').click();await p1.locator('button[aria-label="Store files outside the wiki: on"]').waitFor();
ok('the switch, the page button and English');await w.context.close();

// 2. The wiki's folder. The browser's private file system stands in for the chosen folder.
const server=createServer((q,r)=>{if(q.url.startsWith('/wiki.html')){r.setHeader('Content-Type','text/html; charset=utf-8');return r.end(html);}r.writeHead(404);r.end();});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/wiki.html';
w=await open(base,()=>{window.picks=0;window.pickFrom='rigtig';window.showDirectoryPicker=async()=>{if(!navigator.userActivation.isActive)throw new DOMException('gesture','SecurityError');picks++;if(pickFrom==='nej')throw new DOMException('closed','AbortError');return (await navigator.storage.getDirectory()).getDirectoryHandle(pickFrom,{create:true});};});
await w.load();const p2=w.page;
const files=()=>p2.evaluate(async()=>{const out={},d=await (await navigator.storage.getDirectory()).getDirectoryHandle('rigtig');for await(const [k,h] of d.entries())out[k]=(await h.getFile()).size;return out;});
await p2.evaluate(async()=>{const r=await navigator.storage.getDirectory(),d=await r.getDirectoryHandle('rigtig',{create:true});for(const [n,x] of [['wiki.html','wiki'],['Hvalen.png','en anden fil']]){const o=await (await d.getFileHandle(n,{create:true})).createWritable();await o.write(x);await o.close();}await r.getDirectoryHandle('forkert',{create:true});});
await w.set('$:/config/fileUploader','wiki-folder');await w.add('Hvalen');const note=p2.locator('.huwiki-uploads-waiting');await note.getByText('stor fil ligger inde i wikien').waitFor();await whole(w,'Hvalen');assert.equal(await p2.evaluate(()=>picks),0);await w.shot('uploads-venter');
await p2.evaluate(()=>{pickFrom='nej';});await note.getByRole('button',{name:"Læg i wikiens mappe"}).click();await p2.waitForTimeout(300);await whole(w,'Hvalen');assert.equal(await w.alerts(),'','closing the window is not an error');
await p2.evaluate(()=>{pickFrom='forkert';});await w.set('x','1');await p2.getByRole('button',{name:/Flyt de store filer/}).click();await p2.waitForFunction(()=>$tw.wiki.filterTiddlers('[prefix[$:/temp/alerts/alert]]').length);assert.match(await w.alerts(),/som wikien selv ligger i/);await w.quiet();await whole(w,'Hvalen');
ok('the browser asks only after a click; cancelling or a wrong folder leaves the file in the wiki');
await p2.evaluate(()=>{pickFrom='rigtig';});await p2.getByRole('button',{name:/Flyt de store filer/}).click();await w.moved(['Hvalen','Gammel']);
assert.equal((await w.get('Hvalen'))._canonical_uri,'./'+encodeURIComponent('Hvalen (2).png'));assert.deepEqual(await files(),{'wiki.html':4,'Hvalen.png':12,'Hvalen (2).png':150000,'Gammel.png':120000});
const picks=await p2.evaluate(()=>window.picks);await w.add('Hvalen igen/Hvalen');await w.moved(['Hvalen igen/Hvalen']);await w.add('Gammel.png','image/png',old);await w.moved(['Gammel.png']);
assert.equal((await w.get('Gammel.png'))._canonical_uri,'./Gammel.png');assert.equal(await p2.evaluate(()=>window.picks),picks);assert.equal(Object.keys(await files()).length,5);
await w.shot('uploads-mappe');
await w.load();await w.set('$:/config/fileUploader','wiki-folder');await p2.waitForTimeout(200);await w.add('Efter genåbning');await w.moved(['Efter genåbning']);assert.equal(await p2.evaluate(()=>window.picks),0);
ok('files are stored next to the wiki, never over another file; the folder is remembered in the browser');await w.context.close();

// 3. Google Drive, signed in from the wiki
const drive=new Map();let refuse=false,uploads=0;const calls=[];
w=await open(base);const p3=w.page;
await w.context.route('https://accounts.google.com/gsi/client',r=>r.fulfill({contentType:'text/javascript',body:`window.google={accounts:{oauth2:{initTokenClient:o=>({requestAccessToken(){window.asked=(window.asked||[]).concat(o.client_id+' '+o.scope);const m=window.signin||'ok';setTimeout(()=>m==='closed'?o.error_callback({type:'popup_closed'}):o.callback(m==='no'?{error:'access_denied'}:{access_token:'hemmelig-token',expires_in:3600,scope:o.scope}),10);}})}}};`}));
await w.context.route('https://www.googleapis.com/**',async r=>{
 const q=r.request(),u=new URL(q.url()),h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*','Access-Control-Expose-Headers':'Location'},send=(status,v,x)=>r.fulfill({status,headers:{...h,...x},contentType:'application/json',body:JSON.stringify(v||{})});
 if(q.method()==='OPTIONS')return send(200);calls.push(q.method()+' '+u.pathname);
 if(u.searchParams.get('session')){assert.equal(q.headers().authorization,undefined);const f=drive.get(u.searchParams.get('session')),b=q.postDataBuffer();f.size=b.length;f.sha=createHash('sha256').update(b).digest('hex');uploads++;return send(200,{id:u.searchParams.get('session'),size:String(b.length),sha256Checksum:refuse?'0'.repeat(64):f.sha});}
 if(q.headers().authorization!=='Bearer hemmelig-token')return send(401);
 const id='DriveFile'+String(drive.size+1).padStart(6,'0');
 if(q.method()==='POST'){const m=q.postDataJSON();drive.set(id,m);return u.pathname.startsWith('/upload/')?send(200,{},{Location:'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&session='+id}):send(200,{id});}
 const f=drive.get(u.pathname.split('/').pop());return f?send(200,{id:u.pathname.split('/').pop(),trashed:false}):send(404);
});
await w.context.route('https://drive.google.com/**',r=>r.fulfill({contentType:'text/html',body:'<p>Drev</p>'}));
const client='123456-abc.apps.googleusercontent.com';
await w.load();await w.set('$:/config/fileUploader','google-drive');await p3.getByText('Klient-id fra Google:').waitFor();await w.add('Foto');await p3.waitForTimeout(200);await whole(w,'Foto');
await p3.getByText('Hvor får jeg et klient-id?').click();await p3.getByText(new URL(base).origin).waitFor();await w.shot('uploads-google');
await w.set('$:/config/huwiki/file-uploads/google-client-id',client);const wait3=p3.locator('.huwiki-uploads-waiting');await wait3.waitFor();
await p3.evaluate(()=>{signin='closed';});await wait3.getByRole('button',{name:'Læg på Google Drev'}).click();await p3.waitForTimeout(300);assert.equal(await w.alerts(),'');
await p3.evaluate(()=>{signin='no';});await w.send('Foto');await p3.waitForTimeout(300);assert.match(await w.alerts(),/Google gav ikke adgang/);await whole(w,'Foto');await w.quiet();
await p3.evaluate(()=>{signin='ok';});refuse=true;await w.send('Foto');await p3.waitForTimeout(500);assert.match(await w.alerts(),/bekræftede ikke filen/);await whole(w,'Foto');await w.quiet();refuse=false;
ok('sign-in only after a click; a refusal or an unconfirmed upload leaves the file in the wiki');
await w.send('Foto');await w.add('Lyd','audio/mpeg');await w.moved(['Foto','Lyd']);
t=await w.get('Foto');assert.equal(t._canonical_uri,'https://drive.google.com/thumbnail?id='+t['drive-file-id']+'&sz=w2000');assert.equal(t['drive-file-sha256'],drive.get(t['drive-file-id']).sha);assert.equal(t['drive-file-size'],'150000');
t=await w.get('Lyd');assert.equal(t._canonical_uri,'https://drive.google.com/file/d/'+t['drive-file-id']+'/preview');await w.set('$:/StoryList','');await p3.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:['Lyd']}));await p3.locator('iframe.huwiki-drive-audio').waitFor();
assert.deepEqual([...new Set(await p3.evaluate(()=>asked))],[client+' https://www.googleapis.com/auth/drive.file']);
const folders=[...drive.values()].filter(x=>x.mimeType.endsWith('folder'));assert.deepEqual(folders.map(x=>x.name),['Filer · Prøvewiki']);assert(![...drive.values()].some(x=>x.mimeType!=='application/vnd.google-apps.folder'&&!x.parents?.length));
await w.load();await w.set('$:/config/fileUploader','google-drive');await w.set('$:/config/huwiki/file-uploads/google-client-id',client);await w.add('Senere');await wait3.getByRole('button',{name:'Læg på Google Drev'}).click();await w.moved(['Senere']);
assert.equal([...drive.values()].filter(x=>x.mimeType.endsWith('folder')).length,1);
assert.equal(await p3.evaluate(()=>{const all=[JSON.stringify({...localStorage}),JSON.stringify({...sessionStorage})];$tw.wiki.each(t=>all.push(JSON.stringify(t.fields)));for(const k of Object.keys(window)){try{if(typeof window[k]==='string')all.push(window[k]);}catch(e){}}return all.some(x=>x.includes('hemmelig-token'));}),false);
ok('files go to one folder for the wiki, with ordinary addresses; the key from Google is not stored anywhere');
await w.context.close();

// 4. GitHub, with the access of TiddlyWiki's own saver
const repo=new Map([['Foto.png','noget andet']]),git=x=>createHash('sha1').update('blob '+x.length+'\0').update(x).digest('hex');let answer=201,busy=1;const asked4=[];
w=await open(base,()=>localStorage.setItem('tw5-password-github','hemmelig-nøgle'));const p4=w.page;
await w.context.route('https://api.github.com/**',async r=>{
 const q=r.request(),u=new URL(q.url()),send=(status,v)=>r.fulfill({status,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'},contentType:'application/json',body:JSON.stringify(v||{})});
 if(q.method()==='OPTIONS')return send(200);
 assert.equal(Buffer.from(q.headers().authorization.split(' ')[1],'base64').toString(),'navn:hemmelig-nøgle');asked4.push(q.method()+' '+decodeURIComponent(u.pathname));
 if(q.method()==='GET')return send(200,[...repo].map(([name,x])=>({name,sha:git(Buffer.from(x))})));
 if(answer!==201)return send(answer);if(busy-->0)return send(409);
 const d=q.postDataJSON(),x=Buffer.from(d.content,'base64');assert.equal(d.branch,'main');repo.set(decodeURIComponent(u.pathname.split('/').pop()),x);send(201,{content:{sha:git(x)}});
});
await w.load();await w.set('$:/config/fileUploader','github');await p4.getByText('Wikien har ikke adgang endnu').waitFor();await w.add('Foto');await p4.waitForTimeout(300);await whole(w,'Foto');assert.equal(asked4.length,0);answer=403;
for(const [k,v] of [['Username','navn'],['Repo','navn/side'],['Path','wiki/æ/'],['Filename','index.html']])await w.set('$:/GitHub/'+k,v);
await p4.getByText('Wikien har ikke adgang endnu').waitFor({state:'detached'});await w.shot('uploads-github');
await p4.waitForFunction(()=>$tw.wiki.filterTiddlers('[prefix[$:/temp/alerts/alert]]').length);assert.match(await w.alerts(),/må ikke skrive i dette arkiv/);await whole(w,'Foto');await w.quiet();answer=201;
await w.send('Foto');await w.moved(['Foto']);assert.equal((await w.get('Foto'))._canonical_uri,'./'+encodeURIComponent('Foto (2).png'));assert.equal(repo.get('Foto (2).png').length,150000);assert.equal(repo.get('Foto.png'),'noget andet');
assert(asked4.includes('PUT /repos/navn/side/contents/wiki/æ/Foto (2).png'));const puts=asked4.filter(x=>x.startsWith('PUT')).length;
await w.add('Foto (2)');await w.moved(['Foto (2)']);assert.equal((await w.get('Foto (2)'))._canonical_uri,'./'+encodeURIComponent('Foto (2).png'));assert.equal(asked4.filter(x=>x.startsWith('PUT')).length,puts,'the same file is not sent twice');
assert.equal(await p4.evaluate(()=>{let found=false;$tw.wiki.each(t=>{if(JSON.stringify(t.fields).includes('hemmelig-nøgle'))found=true;});return found;}),false);
const now=()=>p4.evaluate(()=>$tw.wiki.getTiddler('$:/temp/huwiki/file-uploads/status').fields.now);
await w.set('$:/config/fileUploader','');await p4.getByText('Her lægges filerne på GitHub ved siden af wikien.').waitFor();await w.add('Af sig selv');await w.moved(['Af sig selv']);assert(repo.get('Af sig selv.png'));
await w.set('$:/config/fileUploader','google-drive');await p4.getByText('Klient-id fra Google:').waitFor();assert.equal(await now(),'github','a place that cannot be used here is passed over');
await w.set('$:/config/fileUploader','none');await w.add('Bliver');await p4.waitForTimeout(300);await whole(w,'Bliver');
ok('GitHub: beside the wiki with the saver\'s access, never over another file; a refusal keeps the file in the wiki; the key is not in the wiki');
assert.deepEqual(errors,[]);await browser.close();server.close();console.log('PASS',done);
