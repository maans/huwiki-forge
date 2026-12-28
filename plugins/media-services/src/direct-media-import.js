/*\
title: $:/plugins/huwiki/media-services/direct-media-import.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
const refs=require('$:/plugins/huwiki/media-services/media-reference.js');
// UI calls only after explicit file selection and title confirmation.
// No existing tiddler can be overwritten, and no binary tiddler is created.
// The caller supplies writeReference (native addTiddler in the future UI).
async function importFile({wiki,bridge,file,title,writeReference,signal,onProgress}={}){
 if(!wiki||typeof wiki.getTiddler!=='function'||!bridge||typeof bridge.getStatus!=='function'||typeof bridge.uploadFile!=='function'||typeof writeReference!=='function'||!(file instanceof Blob)||!refs.allowedMime(file.type)||typeof file.name!=='string'||typeof title!=='string'||!title.trim()||title.startsWith('$:/')||wiki.getTiddler(title))throw Error('Invalid direct media import or title already exists');
 const status=await bridge.getStatus(file.type);
 if(!status||status.canUpload!==true||status.destinationSelected!==true||!Number.isSafeInteger(status.maxSize)||file.size<1||file.size>status.maxSize)throw Error('Private media host not ready');
 const result=await bridge.uploadFile({title,name:file.name,blob:file,signal,onProgress});
 if(signal&&signal.aborted)throw Error('Import cancelled; local file retained');
 if(!result||result.confirmed!==true||result.readable!==true)throw Error('Media not verified');
 const ref=refs.validate(result.reference);
 if(ref.mime!==file.type||ref.size!==file.size)throw Error('Media identity mismatch');
 if(wiki.getTiddler(title))throw Error('Title appeared during upload; original retained, retry requires recovery');
 // This is the only wiki write, after independent host verification. No
 // source bytes, credentials, operation nonce, signed token or public URL.
 const fields={title,type:ref.mime,text:'',_canonical_uri:refs.uri(ref),...refs.fields(ref)};
 await writeReference(fields);
 return Object.freeze({...fields});
}
// Files already on Drive: writes one reference per confirmed file. The same file
// is never added twice, and no existing title is replaced.
async function linkFiles({wiki,link,writeReference,onProgress}={}){
 if(!wiki||!link||typeof link.pickFiles!=='function'||typeof writeReference!=='function')throw Error('Drive selection not ready');
 const picked=await link.pickFiles({onProgress});
 if(!picked)return null;
 const done=[];
 for(const item of picked){
  if(!item.ok){done.push({status:item.reason,name:item.name});continue;}
  const ref=refs.validate(item.reference),same=wiki.filterTiddlers('[field:_canonical_uri['+refs.uri(ref)+']!has[draft.of]]');
  if(same.length){
   // A changed file gets its new version in the tiddlers that already show it.
   let updated=false;
   for(const title of same){
    const old=wiki.getTiddler(title).fields,next=refs.fields(ref);
    if(old['forge-media-ref']!==next['forge-media-ref']){await writeReference({...old,type:ref.mime,...next});updated=true;}
   }
   done.push({status:updated?'updated':'known',name:item.name,title:same[0],sharing:item.sharing});continue;
  }
  const base=item.name.replace(/[\x00-\x1f|\[\]{}]/g,' ').replace(/\s+/g,' ').trim().replace(/^\$:\//,'')||'Fil';
  let title=base;for(let n=2;wiki.getTiddler(title);n++)title=base+' ('+n+')';
  await writeReference({title,type:ref.mime,text:'',_canonical_uri:refs.uri(ref),...refs.fields(ref)});
  done.push({status:'added',name:item.name,title,sharing:item.sharing});
 }
 return done;
}
exports.linkFiles=linkFiles;
exports.importFile=importFile;
})();
