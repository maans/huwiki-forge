/*\
title: $:/plugins/huwiki/media-services/private-media-widget.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// Shows private media where TiddlyWiki normally shows media: in the tiddler
// itself, when transcluded, and for images in [img[...]] and <$image>. The address in
// the wiki stays an ordinary one. Inside TiddlyDock it cannot be read directly, so the
// file is fetched from Drive instead. Every other address renders as before.
// Enlarging an image is up to the wiki's own plugins.
const refs=require('$:/plugins/huwiki/media-services/media-reference.js');
const views=require('$:/plugins/huwiki/media-services/private-media-view.js');
const TYPES=['audio/mpeg','audio/mp3','audio/mp4','audio/wav','audio/x-wav','audio/ogg','audio/webm','audio/aac','audio/flac','video/mp4','video/webm','application/pdf'];
const MiB=1024*1024;
// Larger files wait for a click, so opening a tiddler never starts a long download.
const AUTO={audio:12*MiB,video:12*MiB};
function whenVisible(win,el,run){
 if(typeof win.IntersectionObserver!=='function'){run();return ()=>{};}
 const io=new win.IntersectionObserver(list=>{if(list.some(x=>x.isIntersecting)){io.disconnect();run();}},{rootMargin:'300px'});
 io.observe(el);return ()=>io.disconnect();
}
function install({tw,store,mountPdf,access=null,sharedFolder=()=>null}){
 // A quiet text link under the media, not a button that competes with it.
 const quiet=(doc,box,label,run)=>{const b=doc.createElement('button');b.type='button';b.className='forge-media-link';b.textContent=label;b.onclick=run;box.appendChild(b);return b;};
 const drive=ref=>'https://drive.google.com/file/d/'+encodeURIComponent(ref.id)+'/view';
 const hint=(doc,box,text)=>{const p=doc.createElement('span');p.className='forge-media-hint';p.textContent=text;box.appendChild(p);return p;};
 const link=(doc,box,label,href)=>{const a=doc.createElement('a');a.textContent=label;a.href=href;a.target='_blank';a.rel='noopener noreferrer';box.appendChild(a);return a;};
 // Google cannot tell the app whether a file is unshared or only unselected, so
 // both cases are explained. Asking happens on Drive's own page, not through the app.
 const offer=(doc,box,tr,item)=>{
  box.replaceChildren();quiet(doc,hint(doc,box,tr('Filen skal vælges én gang, før du kan se den.','Select this file once to see it.')),tr('Vælg filen','Select the file'),()=>access.request());
  const f=(tw.wiki.getTiddler(item.title)||{fields:{}}).fields,who=f.creator||f.modifier||tr('den, der har indsat den','the person who added it');
  link(doc,hint(doc,box,tr('Er den ikke på listen, er den ikke delt med dig. Sig det til ','If it is not in the list, it is not shared with you. Tell ')+who+'.'),tr('Bed om den på Drev ↗','Ask for it on Drive ↗'),drive(item.ref));
 };
 const shareHint=(doc,box,tr,ref)=>{
  if(!access||!access.isUnshared(ref))return;
  const home=sharedFolder();
  link(doc,hint(doc,box,tr('Filen er ikke delt med alle, der har wikien.','This file is not shared with everybody who has the wiki.')+(home?tr(' Læg den i mappen “',' Put it in the folder “')+home+tr('”, så bliver den delt som wikien, eller del den selv.','” to share it like the wiki, or share it yourself.'):'')),tr('Åbn den på Drev ↗','Open it on Drive ↗'),drive(ref));
 };
 const Widget=tw.modules.execute('$:/core/modules/widgets/widget.js').widget;
 function PrivateMedia(node,options){this.initialise(node,options);}
 PrivateMedia.prototype=new Widget();
 PrivateMedia.prototype.render=function(parent,nextSibling){
  this.parentDomNode=parent;this.computeAttributes();this.execute();
  const wiki=this.wiki,tr=views.language(wiki),doc=this.document,box=doc.createElement('div');
  box.className='forge-private-media';
  parent.insertBefore(box,nextSibling);this.domNodes.push(box);
  this.undo=[];this.uri=this.getAttribute('uri','');this.shown=null;
  const say=text=>{const p=doc.createElement('p');p.textContent=text;box.appendChild(p);return p;};
  const item=refs.find(wiki,this.uri);
  if(!item){say(tr('Mediereferencen er ugyldig eller mangler.','The media reference is invalid or missing.'));return;}
  this.shown=JSON.stringify(item);
  const {title,ref}=item,kind=ref.mime.split('/')[0],undo=this.undo;
  // Static rendering (export) has no browser document and no access.
  if(doc.isTiddlyWikiFakeDom){say(tr('Privat fil. Åbn wikien i TiddlyDock for at se den.','Private file. Open the wiki in TiddlyDock to see it.'));return;}
  const win=doc.defaultView;
  if(ref.mime==='application/pdf'){
   const uri=this.uri;undo.push(whenVisible(win,box,async()=>{if(access){await access.check();if(this.uri!==uri)return;if(access.lacks(ref)){offer(doc,box,tr,item);return;}}
    const view=mountPdf(box,title);undo.push(()=>view.destroy());shareHint(doc,box,tr,ref);}));return;
  }
  const load=()=>{
   box.replaceChildren();
   const view=views.mount(box,{wiki,title,store});undo.push(()=>view.destroy());
   let gone=false;undo.push(()=>{gone=true;});
   view.ready.then(()=>{
    if(gone)return;
    shareHint(doc,box,tr,ref);
   }).catch(async()=>{
    // Not selected by this person yet: offer that instead of an error.
    if(!access||gone)return;
    await access.check();
    if(gone||!access.lacks(ref))return;
    offer(doc,box,tr,item);
   });
  };
  if(ref.size<=AUTO[kind]){undo.push(whenVisible(win,box,load));return;}
  const button=doc.createElement('button');button.type='button';
  button.textContent=({audio:tr('Hent lyd','Load audio'),video:tr('Hent video','Load video')})[kind]+' ('+views.amount(ref.size,tr)+')';
  button.className='forge-media-link';button.onclick=load;box.appendChild(button);
 };
 PrivateMedia.prototype.refresh=function(changed){
  if(this.computeAttributes().uri){this.refreshSelf();return true;}
  if(Object.keys(changed).some(t=>{const x=this.wiki.getTiddler(t);return !x||x.fields._canonical_uri===this.uri;})){
   if(JSON.stringify(refs.find(this.wiki,this.uri))!==this.shown){this.refreshSelf();return true;}
  }
  return false;
 };
 PrivateMedia.prototype.removeChildDomNodes=function(){
  for(const run of (this.undo||[]).splice(0))try{run();}catch(_){}
  Widget.prototype.removeChildDomNodes.call(this);
 };
 Widget.prototype.widgetClasses['forge-private-media']=PrivateMedia;
 for(const type of TYPES){
  const Before=tw.Wiki.parsers[type];
  tw.Wiki.parsers[type]=function(type,text,options){
   if(!text&&options&&refs.find(tw.wiki,options._canonical_uri)){
    this.tree=[{type:'forge-private-media',isBlock:!options.parseAsInline,attributes:{uri:{type:'string',value:options._canonical_uri}}}];
    this.source=text;this.type=type;return;
   }
   return Before?new Before(type,text,options):new tw.Wiki.parsers['text/plain'](type,text,options);
  };
 }
 // [img[...]] keeps its own <img> with size, class and tooltip; only the source
 // is supplied later. Patched in place so images already on the page work too.
 const image=Widget.prototype.widgetClasses.image.prototype,render=image.render,remove=image.removeChildDomNodes;
 image.render=function(parent,nextSibling){
  render.call(this,parent,nextSibling);
  const t=this.wiki.getTiddler(this.imageSource),uri=t&&t.fields._canonical_uri||this.imageSource,img=this.domNodes[this.domNodes.length-1];
  const item=refs.find(this.wiki,uri);
  if(!item||!item.ref.mime.startsWith('image/')||!img||String(img.tagName).toLowerCase()!=='img')return;
  img.removeAttribute('src');
  if(this.document.isTiddlyWikiFakeDom)return;
  const tr=views.language(this.wiki),doc=this.document,c=new AbortController(),own=this.imageSource===uri;let url=null;
  // The image tiddler itself also explains; an image in running text stays an image.
  const below=run=>{
   if(!own||!access||!img.parentNode)return;
   const box=doc.createElement('span');box.className='forge-private-media';run(box);
   if(box.childNodes.length){img.parentNode.insertBefore(box,img.nextSibling);this.domNodes.push(box);}
  };
  const failed=async()=>{
   img.classList.remove('tc-image-loading');img.classList.add('tc-image-error');img.alt=(img.alt?img.alt+' – ':'')+tr('privat billede kunne ikke læses','private image could not be read');
   if(!own||!access)return;
   await access.check();
   if(!c.signal.aborted&&access.lacks(item.ref))below(box=>offer(doc,box,tr,item));
  };
  if(!img.alt)img.alt=item.title;
  const stop=whenVisible(doc.defaultView,img,()=>{
   store.load(item.ref,{signal:c.signal}).then(blob=>{if(c.signal.aborted)return;url=URL.createObjectURL(blob);img.src=url;below(box=>shareHint(doc,box,tr,item.ref));}).catch(()=>{if(!c.signal.aborted)failed();});
  });
  this.forgeRelease=()=>{stop();c.abort();if(url)URL.revokeObjectURL(url);};
 };
 image.removeChildDomNodes=function(){
  if(this.forgeRelease){this.forgeRelease();this.forgeRelease=null;}
  return remove.call(this);
 };
 // Anything drawn before the host was ready is drawn again, without edits.
 for(const title of tw.wiki.filterTiddlers(refs.FILTER)){
  tw.wiki.clearCache(title);tw.wiki.enqueueTiddlerEvent(title);
 }
}
exports.install=install;exports.auto=Object.freeze({...AUTO});
})();
