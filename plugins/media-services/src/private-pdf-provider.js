/*\
title: $:/plugins/huwiki/media-services/private-pdf-provider.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
const refs=require('$:/plugins/huwiki/media-services/media-reference.js');
// Explicit composition point for host bridge and locally pinned PDF.js vendor.
// No startup hook, dynamic URL, credential or dependency on Drive Preview.
function create({bridge,loadPinnedPdfjs}){
 if(!bridge||typeof bridge.openRangeReader!=='function'||typeof loadPinnedPdfjs!=='function')throw Error('Private PDF provider unavailable');
 return Object.freeze({
  async openReader(reference){
   const ref=refs.validate(reference);
   if(ref.mime!=='application/pdf')throw Error('Not a PDF reference');
   const reader=await bridge.openRangeReader(ref);
   try{
    if(!reader||typeof reader.read!=='function'||typeof reader.close!=='function'||JSON.stringify(refs.validate(reader.reference))!==JSON.stringify(ref)||reader.size!==ref.size||reader.mime!==ref.mime)throw Error('Private reader identity mismatch');
    return reader;
   }catch(error){if(reader&&typeof reader.close==='function')reader.close();throw error;}
  },
  async loadPdfjs(){
   const engine=await loadPinnedPdfjs();
   if(!engine||engine.version!=='6.4.299'||typeof engine.getDocument!=='function'||typeof engine.PDFDataRangeTransport!=='function')throw Error('Pinned PDF.js engine unavailable');
   return engine;
  }
 });
}
exports.create=create;
})();
