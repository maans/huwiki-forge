/*\
title: $:/plugins/huwiki/media-services/pdf-range.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// Experimental adapter. No URL/data fallback and no credentials. An authorized
// host reader is injected; the PDF.js worker must come from the trusted bundle.
const MiB=1024*1024;
function open(options){
 const {pdfjs,reader,reference,onError=()=>{}}=options||{};
 if(!pdfjs||typeof pdfjs.PDFDataRangeTransport!=='function'||typeof pdfjs.getDocument!=='function'||!reader||typeof reader.read!=='function'||typeof reader.close!=='function'||!reference||reference.mime!=='application/pdf'||!Number.isSafeInteger(reference.size)||reference.size<1||reader.size!==reference.size||reader.mime!==reference.mime)throw Error('Private PDF reader unavailable');
 let closed=false,task=null,queued=0,tail=Promise.resolve(),rejectFailure;
 const controller=new AbortController();
 const failure=new Promise((_,reject)=>{rejectFailure=reject;});
 failure.catch(()=>{});
 function stop(error){
  if(closed)return;
  closed=true;controller.abort();try{reader.close();}catch(_){}rejectFailure(error||Error('PDF closed'));
  if(task&&typeof task.destroy==='function')Promise.resolve().then(()=>task.destroy()).catch(()=>{});
  if(error)try{onError(error);}catch(_){}
 }
 function fail(error){stop(error instanceof Error?error:Error('Private PDF range failed'));}
 const transport=new pdfjs.PDFDataRangeTransport(reference.size,null,false);
 transport.abort=()=>stop();
 transport.requestDataRange=(begin,end)=>{
  if(closed)return;
  // PDF.js can combine adjacent chunk requests, which must be returned as
  // one contiguous response. Cap a single response, not the document size.
  if(!Number.isSafeInteger(begin)||!Number.isSafeInteger(end)||begin<0||end<=begin||end>reference.size||end-begin>32*MiB||queued>=32){fail(Error('PDF range request exceeds prototype bounds'));return;}
  queued++;
  tail=tail.then(async()=>{
   if(closed)return;
   try{
    const out=new Uint8Array(end-begin);
    for(let offset=begin;offset<end;){
     if(closed)return;
     const length=Math.min(MiB,end-offset),bytes=await reader.read(offset,length,{signal:controller.signal});
     if(closed)return;
     if(!ArrayBuffer.isView(bytes)||bytes.BYTES_PER_ELEMENT!==1||bytes.byteLength!==length)throw Error('Private PDF range length mismatch');
     out.set(bytes,offset-begin);offset+=length;
    }
    if(!closed)transport.onDataRange(begin,out);
   }catch(error){if(!closed)fail(error);}
   finally{queued--;}
  }).catch(fail);
 };
 try{
  task=pdfjs.getDocument({range:transport,length:reference.size,rangeChunkSize:256*1024,disableRange:false,disableStream:true,disableAutoFetch:true,isEvalSupported:false});
 }catch(error){fail(error);throw error;}
 const guard=promise=>Promise.race([Promise.resolve(promise),failure]);
 const ready=guard(task.promise).catch(error=>{if(!closed)fail(error);throw error;});
 ready.catch(()=>{});
 return Object.freeze({ready,guard,close:()=>stop()});
}
exports.open=open;
})();
