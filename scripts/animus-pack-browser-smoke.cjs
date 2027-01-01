// CHROME=… node scripts/animus-pack-browser-smoke.cjs [folder for screenshots]
// The real large production (The Ship of Theseus) on a plain web server, where files are downloaded.
const fs=require('fs'),path=require('path'),shots=process.argv[2],http=require('http'),assert=require('assert');const {chromium}=require('playwright-core');
const build=(root,extra=[])=>{
 const dir=root+'/editions/theseus-ship/',m=JSON.parse(fs.readFileSync(dir+'manifest.json')),clean=x=>x.split('?')[0],map=new Map();
 const add=x=>{for(const t of Array.isArray(x)?x:x.tiddlers&&Array.isArray(x.tiddlers)?x.tiddlers:[x])if(t.title)map.set(t.title,t);};
 for(const f of [...m.plugins,...m.tiddlers])add(JSON.parse(fs.readFileSync(path.join(dir,clean(f)))));
 add(JSON.parse(fs.readFileSync(root+'/plugins/animus-pack/dist/plugin.json')));add({title:'$:/language',text:'$:/languages/da-DK'});extra.forEach(add);
 const empty=fs.readFileSync(root+'/core/empty.html','utf8');
 return empty.replace(/(<script class="tiddlywiki-tiddler-store"[^>]*>\s*\[)/,(_,x)=>x+[...map.values()].map(t=>JSON.stringify(Object.fromEntries(Object.entries(t).map(([k,v])=>[k,Array.isArray(v)?v.map(s=>/ /.test(s)?'[['+s+']]':s).join(' '):String(v)]))).replace(/</g,'\\u003C')).join(',\n')+',\n');
};
const store={'w.html':Buffer.from(build(path.resolve(__dirname,'..')))},mb=b=>(b.length/1e6).toFixed(1)+' MB';
const srv=http.createServer((q,r)=>{const k=decodeURIComponent(q.url.split('?')[0].slice(1));if(!store[k]){r.writeHead(404);return r.end();}r.writeHead(200,{'content-type':k.endsWith('json')?'application/json':'text/html;charset=utf-8'});r.end(store[k]);}).listen(0,'127.0.0.1');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME}),at='http://127.0.0.1:'+srv.address().port+'/',errors=[];
 const open=async(k,pack=true)=>{const c=await b.newContext({viewport:{width:1200,height:850},acceptDownloads:true}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));const t=Date.now();await p.goto(at+k);await p.waitForFunction(()=>window.$tw&&$tw.rootWidget&&document.querySelector('.tc-tiddler-frame'),null,{timeout:120000});p.ms=Date.now()-t;if(pack)await p.waitForFunction(()=>$tw.wiki.filterTiddlers('[prefix[$:/temp/huwiki/animus-pack/]state[ready]]').length,null,{timeout:60000});return p;};
 const html=p=>p.evaluate(()=>$tw.wiki.renderTiddler('text/plain','$:/core/save/all'));
 const act=(p,type,param)=>p.evaluate(([type,param])=>$tw.rootWidget.dispatchEvent({type,param}),[type,param]);
 const got=async(p,run)=>{const [d]=await Promise.all([p.waitForEvent('download',{timeout:120000}),run()]);return {name:d.suggestedFilename(),data:fs.readFileSync(await d.path())};};
 let p=await open('w.html',false);console.log('hele wikien',mb(store['w.html']),'åbner',p.ms,'ms');
 const films=await p.evaluate(()=>$tw.wiki.filterTiddlers('[animuspackfilms[]]').map(t=>[t,$tw.wiki.filterTiddlers('[[' +t+ ']animuspackweight[]]')[0]]));console.log(films);
 const film=films.sort((a,b)=>parseInt(b[1])*(/MB/.test(b[1])?1000:1)-parseInt(a[1])*(/MB/.test(a[1])?1000:1))[0][0];
 await p.evaluate(()=>new $tw.Story({wiki:$tw.wiki}).navigateTiddler('AniMus-pakker'));await p.waitForTimeout(800);if(shots)await p.screenshot({path:path.join(shots,'pack-list.png')});
 const all=await p.evaluate(()=>$tw.wiki.filterTiddlers('[all[tiddlers]]').length);
 let d=await got(p,()=>act(p,'tm-animus-pack-make',film));console.log('pakke',d.name,mb(d.data));
 const pack=await p.evaluate(()=>$tw.wiki.filterTiddlers('[tag[$:/tags/huwiki/AniMusPack]]')[0]);console.log(pack);
 const safe=Buffer.from(await html(p));assert(safe.length>store['w.html'].length*.95,'nothing leaves the wiki before the file is found');
 store['w.html']=safe;store[d.name]=d.data;await p.context().close();
 p=await open('w.html');store['w.html']=Buffer.from(await html(p));console.log('wikien efter',mb(store['w.html']));
 console.log('største tilbage',await p.evaluate(()=>$tw.wiki.filterTiddlers('[all[tiddlers]!animuspackheld[]]').map(t=>[t,($tw.wiki.getTiddlerText(t,'')||'').length]).sort((a,b)=>b[1]-a[1]).slice(0,8)));
 await p.context().close();p=await open('w.html');console.log('åbner med pakke',p.ms,'ms');
 assert.equal(await p.evaluate(()=>$tw.wiki.filterTiddlers('[all[tiddlers]]').filter(t=>!t.startsWith('$:/temp/')&&!t.startsWith('$:/state')).length)>=all-3,true);
 const count=()=>p.evaluate(()=>$tw.wiki.getTiddlerText('$:/temp/huwiki/animus-pack/total'));
 const scenes=await p.evaluate(x=>$tw.wiki.filterTiddlers('[cutout-kind[scene]]').filter(t=>$tw.wiki.filterTiddlers('[['+t+']animuspackheld[]]').length),0);console.log(scenes.length,'scener i pakken');
 // change, add (named by the film), delete
 const media=await p.evaluate(()=>$tw.wiki.filterTiddlers('[all[tiddlers]animuspackheld[]type[image/png]]')[0]);
 await p.evaluate(([s,film,media])=>{const w=$tw.wiki,f=JSON.parse(w.getTiddlerText(s));f.name='ÆNDRET SCENE';w.addTiddler(new $tw.Tiddler(w.getTiddler(s),{text:JSON.stringify(f)}));
  w.addTiddler({title:'Nyt billede æøå',type:'image/png',text:'iVBORw0KGgo='});const g=JSON.parse(w.getTiddlerText(film));g.extra='Nyt billede æøå';w.addTiddler(new $tw.Tiddler(w.getTiddler(film),{text:JSON.stringify(g)}));w.deleteTiddler(media);},[scenes[0],film,media]);
 await p.waitForTimeout(1500);console.log('ændringer',await count());assert.equal(await count(),'4');
 await p.evaluate(t=>new $tw.Story({wiki:$tw.wiki}).navigateTiddler(t),pack);await p.waitForTimeout(600);if(shots)await p.screenshot({path:path.join(shots,'pack-changes.png')});
 store['w.html']=Buffer.from(await html(p));console.log('wiki med ændringer',mb(store['w.html']));await p.context().close();
 p=await open('w.html');const see=q=>q.evaluate(([s,m])=>[JSON.parse($tw.wiki.getTiddlerText(s)).name,$tw.wiki.tiddlerExists('Nyt billede æøå'),$tw.wiki.tiddlerExists(m)],[scenes[0],media]);
 assert.deepEqual(await see(p),['ÆNDRET SCENE',true,false]);await p.waitForTimeout(1000);assert.equal(await count(),'4');
 d=await got(p,()=>act(p,'tm-animus-pack-update',pack));store[d.name]=d.data;await p.waitForTimeout(300);store['w.html']=Buffer.from(await html(p));await p.context().close();
 p=await open('w.html');await p.waitForTimeout(1000);assert.equal(await count(),'0');assert.deepEqual(await see(p),['ÆNDRET SCENE',true,false]);store['w.html']=Buffer.from(await html(p));assert(!store['w.html'].includes('ÆNDRET SCENE'));console.log('efter opdatering',mb(store['w.html']));
 // to an empty wiki, with plugins
 d=await got(p,()=>act(p,'tm-animus-pack-download-all',pack));console.log(d.name,mb(d.data));const items=JSON.parse(d.data);console.log(items.filter(t=>t['plugin-type']).map(t=>t.title+' '+t.version),items.filter(t=>!t.type||t.type==='text/vnd.tiddlywiki').map(t=>t.title).slice(0,8));
 store['tom.html']=fs.readFileSync(path.resolve(__dirname,'../core/empty.html'));let e=await open('tom.html',false);
 await e.evaluate(json=>$tw.rootWidget.children[0]&&$tw.rootWidget.dispatchEvent({type:'tm-noop'}),'');
 await e.evaluate(json=>{const list=JSON.parse(json),map={};list.forEach(t=>map[t.title]=t);const r=$tw.wiki.invokeUpgraders(Object.keys(map),map);for(const t of Object.values(map))if(t.title)$tw.wiki.addTiddler(t);},d.data.toString());
 store['tom.html']=Buffer.from(await html(e));await e.context().close();e=await open('tom.html',false);
 await e.evaluate(()=>new $tw.Story({wiki:$tw.wiki}).navigateTiddler('Theseus II · AniMus'));await e.waitForTimeout(6000);if(shots)await e.screenshot({path:path.join(shots,'pack-empty.png')});
 console.log('tom wiki viser scenen',await e.evaluate(()=>{const f=[...document.querySelectorAll('.tc-tiddler-frame')].find(x=>x.dataset.tiddlerTitle==='Theseus II · AniMus');return [f.querySelectorAll('svg,canvas,button').length,f.innerText.slice(0,120)];}));
 assert((await e.evaluate(()=>[...document.querySelectorAll('.tc-tiddler-frame')].find(x=>x.dataset.tiddlerTitle==='Theseus II · AniMus').querySelectorAll('svg,canvas,button').length))>50,'the animation is shown in an empty wiki');
 // missing and broken pack
 const keep=Object.keys(store).find(k=>k.endsWith('.animus.json')),good=store[keep];store[keep]=good.subarray(0,1000);let q=await open('w.html',false);await q.waitForTimeout(1500);
 console.log('halv pakke:',await q.evaluate(p=>$tw.wiki.getTiddler('$:/temp/huwiki/animus-pack/'+p).fields.text,pack));const h=await html(q);assert.equal(h.includes(pack),true);
 store[keep]=good;q=await open('w.html');await act(q,'tm-animus-pack-dissolve',pack);await q.waitForTimeout(500);console.log('lagt tilbage',mb(Buffer.from(await html(q))));
 assert.deepEqual(errors,[]);console.log('OK');await b.close();srv.close();process.exit();
})().catch(e=>{console.error(e);process.exit(1);});
