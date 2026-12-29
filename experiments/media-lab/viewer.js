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
// `menu` is TiddlyDock's own menu (DockMenu.js). Nothing else is added to the page.
function start(tw,host,bridge,{menu,readRoute=()=>null,link=null,access=null,canEdit=true}){
 const wiki=tw.wiki,da=()=>!String(wiki.getTiddlerText('$:/language','')).includes('/en'),tr=(d,e)=>da()?d:e;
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
 node(document.head,'style').textContent=views.css+suiteModules.css+`
 .huwrep-book-pdf-frame{display:grid;grid-template-columns:repeat(var(--huwrep-pdf-columns,1),1fr);gap:8px}
 .huwrep-embedded-pdf-page{margin:0}
 `;
 const names=l=>l.slice(0,3).join(', ')+(l.length>3?tr(' og flere',' and more'):'');
 const openTiddler=title=>new tw.Story({wiki}).navigateTiddler(title);
 const WHY=()=>({type:tr('filtypen kan ikke bruges','this file type cannot be used'),download:tr('ejeren har slået hentning fra','the owner has turned off downloads'),checksum:tr('Drev har intet fingeraftryk af den','Drive has no checksum for it'),size:tr('størrelsen kan ikke bruges','this size cannot be used'),access:tr('Drev gav ikke adgang','Drive gave no access')});
 async function addFromDrive(){
  menu.close();
  try{
   const done=await importer.linkFiles({wiki,link,writeReference:writeTiddler,onProgress:(n,all)=>menu.notice({text:tr('Tilføjer fil ','Adding file ')+(n+1)+tr(' af ',' of ')+all+' …',busy:true})});
   if(!done){menu.notice(null);return;}
   const good=done.filter(x=>x.title),bad=done.filter(x=>!x.title);
   if(good.length)openTiddler(good[0].title);
   if(bad.length)menu.notice({error:true,text:bad.map(x=>x.name+': '+WHY()[x.status]).join('. ')+'.'});
   else if(good.length===1)menu.notice({text:good[0].status==='known'?tr('Filen findes allerede i wikien.','The file is already in the wiki.'):names([good[0].title])+tr(' er tilføjet.',' has been added.')});
   else menu.notice({text:good.length+tr(' filer er tilføjet.',' files have been added.')});
  }catch(e){menu.notice({error:true,text:tr('Filerne kunne ikke tilføjes. ','The files could not be added. ')+e.message});}
 }
 // Only a name that can be used in links, and never one that is taken.
 function freeTitle(name){
  const base=name.replace(/[\x00-\x1f|\[\]{}]/g,' ').replace(/\s+/g,' ').trim().replace(/^\$:\//,'')||tr('Fil','File');
  let title=base;for(let n=2;wiki.getTiddler(title);n++)title=base+' ('+n+')';return title;
 }
 let uploading=false;
 async function upload(files){
  if(uploading||!files.length)return;
  uploading=true;menu.close();draw();
  const ctrl=new AbortController(),done=[];
  try{
   for(const [n,raw] of files.entries()){
    const file=normalise(raw);
    if(!supports(file.type))throw Error(file.name+': '+WHY().type+'.');
    if(file.type!==pdf&&file.size>limit)throw Error(file.name+tr(' fylder ',' is ')+mb(file.size)+tr(' MB. Grænsen er ',' MB. The limit is ')+limit/1048576+' MB.');
    if(!folder&&!await chooseFolder()){menu.notice(null);return;}
    const title=freeTitle(file.name),many=files.length>1?' ('+(n+1)+'/'+files.length+')':'';
    await importer.importFile({wiki,file,title,bridge:host.bridge,signal:ctrl.signal,writeReference:writeTiddler,
     onProgress:p=>menu.notice({busy:true,cancel:()=>ctrl.abort(),text:(p.phase==='hash'?tr('Gør klar: ','Preparing: '):'Upload: ')+file.name+many+' · '+Math.floor(100*p.done/p.total)+' %'})});
    done.push(title);if(done.length===1)openTiddler(title);
   }
   menu.notice({text:(done.length===1?done[0]:done.length+tr(' filer',' files'))+tr(' ligger nu i ',' is now in ')+folder.name+(folder.shared?tr(' (delt).',' (shared).'):'.')});
  }catch(e){menu.notice(ctrl.signal.aborted?{text:tr('Upload er afbrudt.','Upload cancelled.')}:{error:true,text:tr('Ikke uploadet. ','Not uploaded. ')+e.message});}
  finally{uploading=false;draw();}
 }
 let folder=null;
 async function chooseFolder(){menu.close();const ok=await host.chooseDestination();if(ok){folder=host.destination();draw();}return ok;}
 const input=node(document.body,'input');input.type='file';input.multiple=true;input.hidden=true;input.id='tiddlydock-media-file';
 input.accept='application/pdf,image/png,image/jpeg,image/webp,audio/wav,audio/mpeg,audio/mp4,video/webm,video/mp4,.m4v,.m4a';
 input.onchange=()=>{const files=Array.from(input.files);input.value='';upload(files);};
 let state={count:0,titles:[],busy:false,note:null,unshared:[]};
 const NOTE=()=>({
  changed:tr(' er ændret på Drev. Den, der redigerer wikien, skal vælge filen igen.',' changed on Drive. Somebody who edits the wiki must select it again.'),
  failed:tr(': Adgangen kunne ikke bekræftes. Prøv igen.',': Access could not be confirmed. Try again.'),
  skipped:tr(' blev ikke valgt. Er en fil ikke på listen, er den ikke delt med dig. Sig det til den, der har indsat den.',' was not selected. A file missing from the list is not shared with you. Tell the person who added it.'),
  closed:tr('Googles vindue kunne ikke åbnes. Prøv igen.','The Google window could not be opened. Try again.')});
 const files=n=>n+(n===1?tr(' fil',' file'):tr(' filer',' files'));
 function draw(){
  const items=[];
  if(access&&state.count)items.push({id:'access',strong:true,label:files(state.count)+tr(' skal vælges',' to select'),detail:names(state.titles),disabled:state.busy,run:()=>{menu.close();tracker.request();}});
  if(state.unshared.length)items.push({id:'share',strong:true,label:files(state.unshared.length)+tr(' er ikke delt med de andre',state.unshared.length===1?' is not shared with the others':' are not shared with the others'),detail:names(state.unshared),run:()=>{menu.close();for(const t of state.unshared.slice(0,5).reverse())openTiddler(t);}});
  if(canEdit&&link)items.push({id:'link',label:tr('Tilføj fil fra Drev','Add file from Drive'),detail:folder&&folder.shared?tr('Filer i wikiens mappe er delt med de andre','Files in the wiki’s folder are shared with the others'):'',run:addFromDrive});
  if(canEdit)items.push({id:'upload',label:tr('Upload fil','Upload file'),disabled:uploading,run:()=>input.click(),
   detail:folder?tr('Til ','To ')+folder.name+(folder.shared?tr(' · delt',' · shared'):''):tr('Du vælger en mappe bagefter','You choose a folder next'),
   side:folder?{label:tr('Skift mappe','Change folder'),run:()=>chooseFolder().catch(e=>menu.notice({error:true,text:e.message}))}:null});
  const open=state.count+state.unshared.length;
  menu.show(items,open?{count:open,label:[state.count&&files(state.count)+tr(' skal vælges',' to select'),state.unshared.length&&files(state.unshared.length)+tr(' er ikke delt med de andre',' not shared with the others')].filter(Boolean).join(', ')}:null);
 }
 const tracker=access?memberAccess.install({wiki,access,onState(next){
  const note=next.note;
  if(note&&note!==state.note)menu.notice({error:true,text:names(note.titles)+NOTE()[note.kind]});
  state=next;draw();
 }}):null;
 wiki.addEventListener('change',c=>{if(c['$:/language'])draw();});
 // Back from Drive, where files are shared: look again.
 let looked=0;addEventListener('focus',()=>{if(tracker&&state.unshared.length&&Date.now()-looked>3000){looked=Date.now();tracker.checkSharing();}});
 draw();
 if(canEdit)host.restoreDestination().then(()=>{folder=folder||host.destination();draw();}).catch(()=>{});
 const privatePdfProvider=provider.create({bridge,loadPinnedPdfjs:async()=>{
  require('../../plugins/instantwiki/vendor/pdf-worker.js');
  return require('../../plugins/instantwiki/vendor/pdf.js');
 }});
 function mountPdf(stage,title){
  const bar=node(stage,'div'),view=pager.route(node(stage,'div'),{wiki,source:wiki.getTiddler(title).fields._canonical_uri,title,spread:1,privatePdfProvider});
  button(bar,tr('Forrige side','Previous page'),()=>view.previous());button(bar,tr('Næste side','Next page'),()=>view.next());
  return view;
 }
 const store=views.createStore({bridge});
 function show(name){
  const titles=wiki.filterTiddlers('[has[forge-media-ref]!has[draft.of]sort[title]]');
  if(!titles.includes(name))return;
  views.openLightbox({wiki,titles,index:titles.indexOf(name),store,computePeaks,mountPdf,
   extras(stage,info){
    stage.dataset.route=readRoute()||''; // for the automatic checks; not shown
    if(info.kind!=='audio')return null;
    const holder=node(stage,'div');let editor=null;
    const openEditor=button(holder,tr('Redigér udsnit i AudioSuite','Edit region in AudioSuite'),()=>{
     try{
      editor=suite.open(node(holder,'div'),{wiki,execute,writeTiddler,src:info.url,sourceTitle:info.title,
       regionTitle:info.title+' – udsnit',duration:info.media.duration,width:stage.clientWidth-4});
      info.media.pause();openEditor.disabled=true;
     }catch(e){node(holder,'p',e.message);}
    });
    return {destroy(){editor?.destroy();}};
   }});
 }
 // Usable from wikitext as well: <$button message="tm-forge-open-media" param="Title">.
 tw.rootWidget.addEventListener('tm-forge-open-media',e=>{show(e.param);return false;});
 inline.install({tw,store,computePeaks,mountPdf,openLightbox:show,access:tracker,sharedFolder:()=>folder&&folder.shared?folder.name:null});
}
module.exports={start,supports};
