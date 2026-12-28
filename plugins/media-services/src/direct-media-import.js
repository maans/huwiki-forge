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
exports.importFile=importFile;
})();
