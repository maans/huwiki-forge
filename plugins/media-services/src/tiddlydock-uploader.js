/*\
title: $:/plugins/huwiki/media-services/tiddlydock-uploader.js
type: application/javascript
module-type: uploader
\*/
(function(){
'use strict';
const refs=require('$:/plugins/huwiki/media-services/media-reference.js');
// Experimental adapter for Saq's initialize/uploadFile/deinitialize callback contract.
// No host implementation is assumed: until the authenticated resolver and upload API
// are both available, initialize fails closed and no binary tiddler is converted.
const LIMIT=4*1024*1024;
async function sha256(blob){const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');}
function create(opts){
 opts=opts||{};
 const bridge=opts.bridge||(typeof window!=='undefined'&&window.tiddlyDockMediaUpload);
 const wiki=opts.wiki||(typeof $tw!=='undefined'&&$tw.wiki);
 const digest=opts.digest||sha256;
 let ready=false,busy=false;
 return {
  initialize(callback){
   ready=false;
   Promise.resolve().then(async()=>{
    if(!bridge||typeof bridge.getStatus!=='function'||typeof bridge.uploadConfirmed!=='function'||typeof bridge.resolve!=='function'||!wiki)throw Error('TiddlyDock private media service unavailable');
    const status=await bridge.getStatus();
    if(!status||status.canUpload!==true||status.privateResolverReady!==true||status.destinationSelected!==true)throw Error('Choose an authorized destination and enable the private resolver');
    ready=true;
   }).then(()=>callback(null),err=>callback(err));
  },
  uploadFile(item,callback){
   const title=item&&item.title;
   if(!ready||busy){callback(Error('Uploader not initialized or busy'),{title});return;}
   busy=true;
   Promise.resolve().then(async()=>{
    const t=typeof title==='string'&&wiki.getTiddler(title);const f=t&&t.fields;
    if(!f||f['forge-media-pending']!=='yes'||f._canonical_uri||f.type!==item.type||!refs.allowedMime(item.type)||typeof item.getBlob!=='function')throw Error('Media is not explicitly selected for upload');
    const blob=item.getBlob();
    if(!(blob instanceof Blob)||blob.type!==item.type||!Number.isSafeInteger(blob.size)||blob.size<=0||blob.size>LIMIT)throw Error('Media size or type not supported by this prototype');
    const name=String(item.filename||title);
    if(!name||name.length>255||/[\x00-\x1f\x7f/\\]/.test(name))throw Error('Invalid media filename');
    const revision=await digest(blob);
    if(!/^[a-f0-9]{64}$/.test(revision))throw Error('Could not verify local content');
    // Host uses selected destination, session and content identity to deduplicate retries.
    // The adapter deliberately passes no arbitrary destination ID or provider token.
    const result=await bridge.uploadConfirmed({title,name,mime:item.type,size:blob.size,revision,blob});
    if(!result||result.confirmed!==true)throw Error('Upload not confirmed');
    const ref=refs.validate(result.reference);
    if(ref.mime!==item.type||ref.size!==blob.size||ref.revision!==revision)throw Error('Uploaded content verification failed');
    // Do not probe by downloading an entire file yet. The bridge must have authenticated
    // resolver support and report verified readable metadata before acknowledging.
    if(result.readable!==true)throw Error('Private media not confirmed readable');
    return {title,canonical_uri:refs.uri(ref),fields:refs.fields(ref),uploadComplete:true,updateProgress:true};
   }).then(info=>{busy=false;callback(null,info);},err=>{busy=false;callback(err,{title});});
  },
  deinitialize(callback){if(busy){callback(Error('Upload still pending'));return;}ready=false;callback(null,[]);}
 };
}
exports.name='tiddlydock-private';exports.create=create;
})();
