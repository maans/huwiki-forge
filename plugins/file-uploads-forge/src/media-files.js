/*\
title: $:/plugins/huwiki/file-uploads/media-files.js
type: application/javascript
module-type: library

Which pictures, recordings and documents a tiddler shows, and how to download them:
the tiddler itself, what it transcludes, and the recording or PDF of a tune.
\*/
(function(){
"use strict";
var MEDIA=/^(?:image|audio|video)\/|^application\/(?:pdf|epub\+zip|zip|msword|vnd\.(?:openxmlformats|ms-|oasis))/,FIELDS=["repertoire-audio","repertoire-pdf","repertoire-guitar-pdf","repertoire-score-pdf"];
var ENDING=/\.(?:png|jpe?g|gif|webp|avif|svg|mp3|m4a|wav|ogg|flac|aac|mp4|m4v|mov|webm|pdf|epub|zip|docx?|xlsx?|pptx?|od[tsp])$/i;
function media(wiki,title){var t=title&&title.indexOf("$:/")!==0&&wiki.getTiddler(title),f=t&&t.fields;return !!f&&!f["draft.of"]&&MEDIA.test(f.type||"")&&!!(f.text||f._canonical_uri);}
function address(text){if(!text||/^(?:data|blob|javascript|about):/i.test(text)){return false;}try{return ENDING.test(new URL(text,"https://x.y/").pathname);}catch(e){return false;}}
// Titles of media tiddlers, and addresses written straight in the text
exports.find=function(wiki,title){
	var found=[],seen=Object.create(null);
	function add(x){if(found.indexOf(x)<0){found.push(x);}}
	function look(name){if(media(wiki,name)){add(name);return true;}return false;}
	function attribute(node,names,current){
		for(var n=0;n<names.length;n++){
			var a=node.attributes&&node.attributes[names[n]];if(!a){continue;}
			if(a.type==="string"){return a.value;}
			if(a.type==="macro"&&a.value&&a.value.name==="currentTiddler"){return current;}
			if(a.type==="indirect"){var r=$tw.utils.parseTextReference(a.textReference);return wiki.getTextReference(a.textReference,"",current)&&(r.field||r.index)?wiki.getTextReference(a.textReference,"",current):undefined;}
		}
	}
	function walk(nodes,current,depth){
		(nodes||[]).forEach(function(node){
			var target;
			if(node.type==="transclude"||node.type==="tiddler"&&node.attributes&&node.attributes.tiddler){
				target=attribute(node,["$tiddler","tiddler"],current);
				if(node.type==="tiddler"){walk(node.children,target||current,depth);return;}
				if(target&&!(node.attributes.$field||node.attributes.field||node.attributes.$index||node.attributes.index)){read(target,depth+1);}
			}else if(node.type==="image"){
				target=attribute(node,["source"],current);if(target&&!look(target)&&!wiki.tiddlerExists(target)&&address(target)){add(target);}
			}else if(node.type==="element"&&/^(?:img|audio|video|source|embed|iframe|object)$/.test(node.tag||"")){
				target=attribute(node,["src","data"],current);if(address(target)){add(target);}
			}
			walk(node.children,current,depth);
		});
	}
	function read(name,depth){
		if(seen[name]||depth>5){return;}seen[name]=true;
		if(look(name)){return;}
		var t=wiki.getTiddler(name),f=t&&t.fields;if(!f||name.indexOf("$:/")===0&&depth){return;}
		FIELDS.forEach(function(k){var v=String(f[k]||"").trim();if(v&&!look(v)&&address(v)){add(v);}});
		if(!/^(?:text\/vnd\.tiddlywiki|)$/.test(f.type||"")||f["plugin-type"]||!/\{\{|\[img|<\$|<(?:img|audio|video|source|embed|iframe|object)\b/i.test(f.text||"")){return;}
		var parser=wiki.parseTiddler(name);if(parser){walk(parser.tree,name,depth);}
	}
	read(title,0);return found;
};
function save(blob,name){
	var a=document.createElement("a"),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
	setTimeout(function(){URL.revokeObjectURL(url);},60000);
}
// Returns a promise. A file on another site that may not be read is opened there instead.
exports.download=async function(wiki,item){
	var Safe=require("$:/plugins/huwiki/file-uploads/safe.js"),t=wiki.getTiddler(item),f=t&&media(wiki,item)?t.fields:{},uri=f._canonical_uri||(f.text?"":item);
	var last="";try{last=uri&&decodeURIComponent(new URL(uri,location.href).pathname.split("/").pop());}catch(e){}
	var name=Safe.filename(ENDING.test(last)?last:t?item:last||"fil",f.type||"",{});
	if(!uri){
		var base64=($tw.config.contentTypeInfo[f.type]||{}).encoding==="base64",bytes=f.text;
		if(base64){var raw=atob(f.text.replace(/\s+/g,""));bytes=new Uint8Array(raw.length);for(var i=0;i<raw.length;i++){bytes[i]=raw.charCodeAt(i);}}
		return save(new Blob([bytes],{type:f.type}),name);
	}
	var get=t&&Safe.fetcher(t);if(get){await get();}
	var held=Safe.held(uri);if(held){return save(held,name);}
	var full=new URL(uri,location.href),drive=/^https:\/\/drive\.google\.com\/(?:file\/d\/|thumbnail\?id=)([A-Za-z0-9_-]{10,200})/.exec(full.href);
	if(!drive){
		try{var r=await fetch(full.href),blob=r.ok&&await r.blob();if(blob&&blob.size&&!/^text\/html/.test(blob.type)){return save(blob,name);}}catch(e){/* another site */}
		if(full.origin===location.origin){throw new Error("missing");}
	}
	var a=document.createElement("a");a.href=drive?"https://drive.google.com/uc?export=download&id="+drive[1]:full.href;a.target="_blank";a.rel="noopener noreferrer";document.body.appendChild(a);a.click();a.remove();
};
})();
