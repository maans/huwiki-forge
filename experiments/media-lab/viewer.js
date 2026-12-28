// Test host only. All controls and object URLs live outside the wiki store.
const importer=require('../../plugins/media-services/src/direct-media-import');
const pager=require('../../plugins/media-services/src/repertoire-private-pdf');
const provider=require('../../plugins/media-services/src/private-pdf-provider');
const views=require('../../plugins/media-services/src/private-media-view');
const suite=require('../../plugins/media-services/src/audiosuite-private');
const inline=require('../../plugins/media-services/src/private-media-widget');
const memberAccess=require('../../plugins/media-services/src/media-access');
const suiteModules=require('suite-modules');
const pdf='application/pdf',limit=views.limits.view,prefix='$:/plugins/NoteStreams/AudioSuite/js/';
const supports=m=>m===pdf||['image/png','image/jpeg','image/webp','audio/wav','audio/x-wav','audio/mpeg','audio/mp4','video/webm','video/mp4'].includes(m);
// Browsers report Apple's file names with their own types. The container is MP4;
// a file the browser cannot play still gives a clear message when it is shown.
const aliases={'video/x-m4v':'video/mp4','audio/x-m4a':'audio/mp4','audio/mp3':'audio/mpeg'};
const normalise=file=>aliases[file?.type]?new File([file],file.name,{type:aliases[file.type]}):file;
const mb=n=>(n/1048576).toFixed(1).replace('.',',');
function node(parent,tag,text){
 const el=document.createElement(tag);parent.append(el);
 if(text)el.textContent=text;
 return el;
}
function button(parent,label,click){
 const b=node(parent,'button',label);b.type='button';b.onclick=click;return b;
}
function start(tw,host,bridge,suffix,readRoute=()=>null,link=null,access=null){
 const wiki=tw.wiki;
 // Runtime modules only: AudioSuite is not written to the test wiki, and its
 // configuration tiddlers (including the API key field) are never installed.
 for(const [title,mod] of Object.entries(suiteModules.modules))
  if(!tw.modules.titles[title]){
   // A string definition needs a tiddler of the same name; a function does not.
   const run=new Function('exports','require','module','$tw',mod.text+'\n//# sourceURL='+encodeURI(title));
   tw.modules.define(title,mod.type,(info,exports,require)=>{
    const module={exports};run(exports,require,module,tw);info.exports=module.exports;
   });
  }
 const execute=title=>tw.modules.execute(title);
 // created/modified as in the normal editor, so new items show up under Recent.
 const writeTiddler=fields=>wiki.addTiddler(new tw.Tiddler(wiki.getCreationFields(),fields,wiki.getModificationFields()));
 async function computePeaks(buffer){
  const decoded=await new OfflineAudioContext(1,1,8000).decodeAudioData(buffer);
  return execute(prefix+'waveform-editor/peaks-generator.js').computePeaksAsync(decoded,1000);
 }
 const panel=node(document.body,'section');
 panel.id='media-lab';
 node(panel,'style').textContent=views.css+suiteModules.css+`
 #media-lab{position:fixed;bottom:15px;left:15px;background:#fff;color:#123831;z-index:900;width:min(450px,94vw);padding:16px;border:1px solid #47736a;border-radius:12px;box-shadow:0 6px 24px #1233;max-height:70vh;overflow:auto;font:15px/1.5 system-ui;box-sizing:border-box}
 #media-lab button{background:#15584c;color:white;border:0;border-radius:6px;margin:4px;padding:7px 10px;min-height:44px;font:inherit}
 #media-lab.lab-folded{width:auto}
 #media-lab.lab-folded>:not(strong):not(style):not(.lab-fold){display:none!important}
 #media-lab button:disabled{opacity:.5}
 #media-lab input{display:block;width:100%;margin:8px 0;box-sizing:border-box}
 .huwrep-book-pdf-frame{display:grid;grid-template-columns:repeat(var(--huwrep-pdf-columns,1),1fr);gap:8px}
 .huwrep-embedded-pdf-page{margin:0}
 `;
 node(panel,'strong','TiddlyDock Media Lab '+suffix);
 const fold=button(panel,'Fold sammen',()=>{
  const closed=panel.classList.toggle('lab-folded');
  fold.textContent=closed?'Fold ud':'Fold sammen';fold.setAttribute('aria-expanded',String(!closed));
 });
 fold.className='lab-fold';fold.setAttribute('aria-expanded','true');
 node(panel,'div','Lokale HTML-kopier indeholder kun referencer. Åbn i testværten for at se private filer.');
 const folder=button(panel,'Vælg testmappe',async()=>{
  folder.disabled=send.disabled=true;
  try{
   const ok=await host.chooseDestination();
   status.textContent=!ok?'Afbrudt':'Testmappen er klar'+(host.bridge.getStatus('image/png').destinationShared?'. Den er delt: Alle, der har adgang til mappen, kan se det, du uploader.':'');send.disabled=!ok;
  }catch(e){status.textContent=e.message;}finally{folder.disabled=false;}
 });
 const SHARING={private:'kun du kan se den på Drev',shared:'delt med andre på Drev',link:'alle med linket kan se den',others:'en anden ejer den og bestemmer adgangen'};
 const WHY={type:'filtypen kan ikke bruges',download:'ejeren har slået hentning fra',checksum:'Drev har intet fingeraftryk af den',size:'størrelsen kan ikke bruges',access:'Drev gav ikke adgang'};
 const WHAT={added:'tilføjet',known:'findes allerede i wikien',updated:'opdateret til den nye version'};
 const existing=link&&button(panel,'Vælg fra Drev',async()=>{
  existing.disabled=true;
  try{
   const done=await importer.linkFiles({wiki,link,writeReference:writeTiddler,onProgress:(n,all)=>status.textContent='Kontrollerer fil '+(n+1)+' af '+all+' …'});
   status.replaceChildren();
   if(!done)status.textContent='Afbrudt';
   else for(const x of done)node(status,'div',(x.title||x.name)+': '+(WHAT[x.status]?WHAT[x.status]+' ('+SHARING[x.sharing]+')':'ikke tilføjet, '+WHY[x.status]));
  }catch(e){status.textContent='Filerne kunne ikke tilføjes: '+e.message;}finally{existing.disabled=false;}
 });
 const input=node(panel,'input');input.type='file';input.setAttribute('aria-label','Mediefil');
 input.accept='application/pdf,image/png,image/jpeg,image/webp,audio/wav,audio/mpeg,audio/mp4,video/webm,video/mp4,.m4v,.m4a';
 const title=node(panel,'input');title.placeholder='Ny titel';title.setAttribute('aria-label','Ny titel');
 input.onchange=()=>{title.value=input.files[0]?.name||'';};
 let ctrl;
 const send=button(panel,'Upload og tilføj',async()=>{
  const file=normalise(input.files[0]);
  const problem=!file?'Vælg først en fil.':!supports(file.type)?'Filtypen kan ikke bruges ('+(file.type||'ukendt')+'). Vælg PDF, billede, MP3, M4A, WAV, MP4, M4V eller WebM.':
   file.type!==pdf&&file.size>limit?'Filen fylder '+mb(file.size)+' MB. Grænsen er '+limit/1048576+' MB.':'';
  if(problem){status.textContent='Ikke uploadet. '+problem;return;}
  const began=Date.now();
  ctrl=new AbortController();cancel.disabled=false;
  folder.disabled=input.disabled=send.disabled=title.disabled=true;
  try{
   await importer.importFile({wiki,file,title:title.value.trim(),bridge:host.bridge,signal:ctrl.signal,
    onProgress:p=>status.textContent=(p.phase==='hash'?'Kontrollerer ':'Uploader ')+Math.floor(100*p.done/p.total)+' % ('+mb(p.done)+' af '+mb(p.total)+' MB)',
    writeReference:writeTiddler});
   input.value=title.value='';status.textContent='Færdig: '+file.name+' ligger på Drev og er tilføjet i wikien ('+mb(file.size)+' MB på '+Math.round((Date.now()-began)/1000)+' s).';
  }catch(e){status.textContent=e.message;}
  finally{cancel.disabled=true;folder.disabled=input.disabled=send.disabled=title.disabled=false;}
 });
 send.disabled=true;
 const cancel=button(panel,'Afbryd',()=>ctrl.abort());cancel.disabled=true;
 const status=node(panel,'div');status.setAttribute('role','status');
 const list=node(panel,'div');
 const media=()=>wiki.filterTiddlers('[has[forge-media-ref]!has[draft.of]sort[title]]');
 let shown='';
 function refresh(){
  const titles=media(),key=JSON.stringify(titles);
  if(key===shown)return;
  shown=key;list.replaceChildren();
  for(const name of titles)button(list,'Vis '+name,()=>show(name));
 }
 wiki.addEventListener('change',refresh);refresh();
 const privatePdfProvider=provider.create({bridge,loadPinnedPdfjs:async()=>{
  require('../../plugins/instantwiki/vendor/pdf-worker.js');
  return require('../../plugins/instantwiki/vendor/pdf.js');
 }});
 function mountPdf(stage,title){
  const bar=node(stage,'div'),view=pager.route(node(stage,'div'),{wiki,source:wiki.getTiddler(title).fields._canonical_uri,title,spread:1,privatePdfProvider});
  button(bar,'Forrige side',()=>view.previous());button(bar,'Næste side',()=>view.next());
  return view;
 }
 const store=views.createStore({bridge});
 function show(name){
  const titles=media();let began=0;
  const timed={openRangeReader(ref){began=Date.now();return bridge.openRangeReader(ref);}};
  views.openLightbox({wiki,titles,index:titles.indexOf(name),store:views.createStore({bridge:timed,maxBytes:0}),computePeaks,
   mountPdf,
   extras(stage,info){
    // Lab only: shows which path was used, so measurements are not guesses.
    node(stage,'p','Hentet '+mb(info.reference.size)+' MB på '+((Date.now()-began)/1000).toFixed(1).replace('.',',')+' s · '+(readRoute()==='direct'?'direkte fra Drev':'gennem serveren')).className='lab-timing';
    if(info.kind!=='audio')return null;
    const holder=node(stage,'div');let editor=null;
    const openEditor=button(holder,'Redigér udsnit i AudioSuite',()=>{
     try{
      editor=suite.open(node(holder,'div'),{wiki,execute,writeTiddler,src:info.url,sourceTitle:info.title,
       regionTitle:info.title+' – udsnit',duration:info.media.duration,width:stage.clientWidth-4});
      info.media.pause();openEditor.disabled=true;
     }catch(e){node(holder,'p',e.message);}
    });
    return {destroy(){editor?.destroy();}};
   }});
 }
 inline.install({tw,store,computePeaks,mountPdf,openLightbox:show});
 if(access)memberAccess.install({wiki,access});
}
module.exports={start,supports};
