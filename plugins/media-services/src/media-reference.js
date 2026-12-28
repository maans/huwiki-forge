/*\
title: $:/plugins/huwiki/media-services/media-reference.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// v1: deliberately no public URL, credential, upload session, account or access token.
const MIME=/^(?:image\/(?:png|jpeg|webp|gif|avif)|audio\/(?:mpeg|mp3|mp4|wav|x-wav|ogg|webm|aac|flac|aiff|x-aiff)|video\/(?:mp4|webm)|application\/pdf)$/;
const ID=/^[A-Za-z0-9_-]{10,200}$/;
const SHA=/^[a-f0-9]{64}$/;
const KEYS=['version','storage','id','mime','size','revision'];
function validate(ref){
 if(!ref||typeof ref!=='object'||Array.isArray(ref)||Object.keys(ref).length!==KEYS.length||KEYS.some(k=>!Object.prototype.hasOwnProperty.call(ref,k))||ref.version!==1||ref.storage!=='tiddlydock'||typeof ref.id!=='string'||!ID.test(ref.id)||typeof ref.mime!=='string'||!MIME.test(ref.mime)||!Number.isSafeInteger(ref.size)||ref.size<=0||typeof ref.revision!=='string'||!SHA.test(ref.revision))throw Error('Invalid private media reference');
 return Object.freeze(Object.fromEntries(KEYS.map(k=>[k,ref[k]])));
}
function uri(ref){ref=validate(ref);return 'tiddlydock-media:'+ref.id;}
function fields(ref){ref=validate(ref);return {'forge-media-ref':JSON.stringify(ref),'av-file-id':ref.id,'av-mime':ref.mime,'forge-media-pending':'no'};}
function fromTiddler(fields){if(!fields||typeof fields['forge-media-ref']!=='string')throw Error('Missing media reference');const ref=validate(JSON.parse(fields['forge-media-ref']));if(fields._canonical_uri!==uri(ref)||fields['av-file-id']!==ref.id||fields['av-mime']!==ref.mime)throw Error('Inconsistent media reference');return ref;}
exports.validate=validate;exports.uri=uri;exports.fields=fields;exports.fromTiddler=fromTiddler;exports.allowedMime=mime=>typeof mime==='string'&&MIME.test(mime);
})();
