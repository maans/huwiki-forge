/*\
title: $:/plugins/huwiki/abc/media-cache.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// The caller supplies an authenticated transport and a stable account/wiki scope.
// Do not persist private files when no verified scope is available.
function create(options){
 var win=options.window,scope=String(options.scope||''),fetchBlob=options.fetchBlob,dbPromise,requests=new Map();
 function open(){
  if(!scope||!win.indexedDB)return Promise.resolve(null);
  if(!dbPromise)dbPromise=new Promise(function(resolve){
   try {
    var req=win.indexedDB.open('forge-media-v1',1);
    req.onupgradeneeded=function(){if(!req.result.objectStoreNames.contains('media'))req.result.createObjectStore('media');};
    req.onsuccess=function(){resolve(req.result);};
    req.onerror=req.onblocked=function(){resolve(null);};
   }catch(error){resolve(null);}
  });
  return dbPromise;
 }
 function operation(mode,callback){
  return open().then(function(db){
   if(!db)return undefined;
   return new Promise(function(resolve){
    try{
     var tx=db.transaction('media',mode),request=callback(tx.objectStore('media')),value;
     request.onsuccess=function(){value=request.result;};
     tx.oncomplete=function(){resolve(mode==='readonly'?value:true);};
     tx.onabort=tx.onerror=function(){resolve(undefined);};
    }catch(error){resolve(undefined);}
   });
  });
 }
 function key(ref){
  if(!ref||!ref.id||!ref.revision||!ref.mime)throw Error('Missing media identity');
  if(ref.mime!=='application/pdf'&&!/^audio\/[a-z0-9.+-]+$/i.test(ref.mime))throw Error('Unsupported media type');
  return JSON.stringify([scope,ref.id,ref.revision,ref.mime]);
 }
 async function validate(blob,ref){
  if(!blob||blob.type!==ref.mime||!blob.size||ref.size&&blob.size!==Number(ref.size))throw Error('Media type or size mismatch');
  if(ref.mime==='application/pdf'&&(await blob.slice(0,5).text())!=='%PDF-')throw Error('Invalid PDF');
  if(/^[a-f0-9]{64}$/.test(ref.revision)&&win.crypto&&win.crypto.subtle){
   var hash=await win.crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
   var hex=Array.from(new Uint8Array(hash),function(b){return b.toString(16).padStart(2,'0');}).join('');
   if(hex!==ref.revision)throw Error('Media checksum mismatch');
  }
  return blob;
 }
 function read(ref){
  var k=key(ref);
  if(requests.has(k))return requests.get(k);
  var request=(async function(){
   var cached=await operation('readonly',function(store){return store.get(k);});
   if(cached){
    try{return {blob:await validate(new win.Blob([cached.bytes],{type:cached.mime}),ref),source:'cache',persisted:true};}catch(error){await operation('readwrite',function(store){return store.delete(k);});}
   }
   var blob=await validate(await fetchBlob(ref),ref);
   var bytes=await blob.arrayBuffer();
   var stored=await operation('readwrite',function(store){return store.put({bytes:bytes,mime:blob.type},k);});
   return {blob:blob,source:'network',persisted:stored===true};
  })().finally(function(){requests.delete(k);});
  requests.set(k,request);
  return request;
 }
 async function preload(refs){
  var result=[];
  for(var ref of refs){
   try{var item=await read(ref);result.push({id:ref.id,ready:item.persisted,source:item.source});}
   catch(error){result.push({id:ref.id,ready:false,error:String(error.message||error)});}
  }
  return result;
 }
 async function importFile(ref,file){
  var k=key(ref);
  if(!win.crypto||!win.crypto.subtle||!/^[a-f0-9]{64}$/.test(ref.revision))throw Error('Kan ikke verificere PDF-filen i denne browser.');
  var blob=await validate(new win.Blob([await file.arrayBuffer()],{type:ref.mime}),ref);
  var bytes=await blob.arrayBuffer();
  var stored=await operation('readwrite',function(store){return store.put({bytes:bytes,mime:blob.type},k);});
  return {blob:blob,source:'local',persisted:stored===true};
 }
 return {read:read,preload:preload,importFile:importFile,remove:function(ref){return operation('readwrite',function(store){return store.delete(key(ref));});}};
}
var dockCaches=new WeakMap();
function driveReference(fields){
 fields=fields||{};
 var id=fields['repertoire-media-id'],revision=fields['repertoire-media-revision'],mime=fields.type,size=Number(fields['repertoire-media-size']);
 if(!/^[A-Za-z0-9_-]{10,200}$/.test(id||'')||!/^([a-f0-9]{64})$/.test(revision||'')||
    !(mime==='application/pdf'||/^audio\/[a-z0-9.+-]+$/i.test(mime||''))||
    !Number.isSafeInteger(size)||size<=0||size>20000000)return null;
 return {id:id,revision:revision,mime:mime,size:size};
}
function forDock(win){
 var api=win&&win.tiddlyDockMedia;
 if(!api||!api.scope||typeof api.read!=='function')return null;
 var current=dockCaches.get(win);
 if(!current||current.api!==api){
  current={api:api,cache:create({window:win,scope:api.scope,fetchBlob:function(ref){return api.read(ref);}})};
  dockCaches.set(win,current);
 }
 return current.cache;
}
exports.create=create;
exports.driveReference=driveReference;
exports.forDock=forDock;
})();
