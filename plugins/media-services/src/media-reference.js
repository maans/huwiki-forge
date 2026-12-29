/*\
title: $:/plugins/huwiki/media-services/media-reference.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// A media tiddler is an ordinary TiddlyWiki one: type, empty text and an address in
// _canonical_uri that works without this code. Three plain fields let TiddlyDock find
// the same file on Drive. Never a credential, upload session or account.
const MIME=/^(?:image\/(?:png|jpeg|webp|gif|avif)|audio\/(?:mpeg|mp3|mp4|wav|x-wav|ogg|webm|aac|flac|aiff|x-aiff)|video\/(?:mp4|webm)|application\/pdf)$/;
const ID=/^[A-Za-z0-9_-]{10,200}$/;
const SHA=/^[a-f0-9]{64}$/;
const KEYS=['version','storage','id','mime','size','revision'];
const FILTER='[has[drive-file-id]!has[draft.of]] [has[forge-media-ref]!has[draft.of]]';
function validate(ref){
 if(!ref||typeof ref!=='object'||Array.isArray(ref)||Object.keys(ref).length!==KEYS.length||KEYS.some(k=>!Object.prototype.hasOwnProperty.call(ref,k))||ref.version!==1||ref.storage!=='tiddlydock'||typeof ref.id!=='string'||!ID.test(ref.id)||typeof ref.mime!=='string'||!MIME.test(ref.mime)||!Number.isSafeInteger(ref.size)||ref.size<=0||typeof ref.revision!=='string'||!SHA.test(ref.revision))throw Error('Invalid private media reference');
 return Object.freeze(Object.fromEntries(KEYS.map(k=>[k,ref[k]])));
}
// Next to the wiki: a relative address, which also works for a downloaded copy.
// Elsewhere: Google's own address, for those who have access and are signed in.
function address(ref,{name='',beside=false,taken=()=>false}={}){
 ref=validate(ref);
 const near=beside&&name&&!/[\x00-\x1f\x7f/\\:*?"<>|]/.test(name)&&!/^\.|[. ]$/.test(name)?'./'+encodeURIComponent(name):null;
 if(near&&!taken(near))return near;
 return ref.mime.startsWith('image/')?'https://drive.google.com/thumbnail?id='+ref.id+'&sz=w2000':'https://drive.google.com/file/d/'+ref.id+'/preview';
}
function fields(ref){ref=validate(ref);return {'drive-file-id':ref.id,'drive-file-size':String(ref.size),'drive-file-sha256':ref.revision};}
// Everything a media tiddler needs besides its title.
function tiddler(ref,place){ref=validate(ref);return {type:ref.mime,text:'',_canonical_uri:address(ref,place),...fields(ref)};}
const old=f=>typeof f['forge-media-ref']==='string';
function fromTiddler(f){
 if(!f)throw Error('Missing media reference');
 const uri=f._canonical_uri||'';
 if(old(f)){
  const ref=validate(JSON.parse(f['forge-media-ref']));
  if(uri!=='tiddlydock-media:'+ref.id)throw Error('Inconsistent media reference');
  return ref;
 }
 if(!f['drive-file-id']||f.text)throw Error('Missing media reference');
 const ref=validate({version:1,storage:'tiddlydock',id:f['drive-file-id'],mime:f.type,size:Number(f['drive-file-size']),revision:f['drive-file-sha256']});
 // Somebody who points the tiddler at another site means that address.
 if(!uri||/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(uri)&&!uri.includes(ref.id))throw Error('Inconsistent media reference');
 return ref;
}
// The tiddler that uses an address, if it is a file TiddlyDock can find. Otherwise
// null, and the address is an ordinary one. Also for a tiddler being edited.
function find(wiki,uri){
 if(typeof uri!=='string'||!uri||/[\[\]]/.test(uri))return null;
 for(const title of wiki.filterTiddlers('[field:_canonical_uri['+uri+']!has[draft.of]] [field:_canonical_uri['+uri+']has[draft.of]]')){
  try{return {title,ref:fromTiddler(wiki.getTiddler(title).fields)};}catch(_){}
 }
 return null;
}
// Titles that show this Drive file, whatever their address.
const using=(wiki,id)=>wiki.filterTiddlers(FILTER).filter(t=>{try{return fromTiddler(wiki.getTiddler(t).fields).id===id;}catch(_){return false;}});
// Two Drive files in one folder can have the same name; only one gets the short address.
const taken=(wiki,id)=>uri=>wiki.filterTiddlers('[field:_canonical_uri['+uri+']]').some(t=>{const f=wiki.getTiddler(t).fields;return f['drive-file-id']!==id;});
exports.validate=validate;exports.address=address;exports.fields=fields;exports.tiddler=tiddler;exports.fromTiddler=fromTiddler;exports.isOld=old;exports.find=find;exports.using=using;exports.taken=taken;exports.FILTER=FILTER;
exports.OLD=['forge-media-ref','av-file-id','av-mime','forge-media-pending'];
exports.allowedMime=mime=>typeof mime==='string'&&MIME.test(mime);
})();
