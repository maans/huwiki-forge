/*\
title: $:/plugins/huwiki/file-uploads/wiki-folder.js
type: application/javascript
module-type: uploader

Puts files next to the wiki on this computer, where the browser allows it (Chrome,
Edge). The chosen folder is remembered in this browser, not in the wiki.
\*/
(function(){
"use strict";
var DB="huwiki-file-uploads",STORE="folders",handle=null,granted=false;
function problem(da,en){var e=new Error(en);e.da=da;e.en=en;return e;}
function key(){return location.origin+location.pathname;}
function database(mode,run){
	return new Promise(function(ok,bad){
		var open=indexedDB.open(DB,1);
		open.onupgradeneeded=function(){open.result.createObjectStore(STORE);};
		open.onerror=function(){bad(open.error);};
		open.onsuccess=function(){
			var db=open.result,q=run(db.transaction(STORE,mode).objectStore(STORE));
			q.onsuccess=function(){ok(q.result);db.close();};q.onerror=function(){bad(q.error);db.close();};
		};
	});
}
function names(){
	var name="";try{name=decodeURIComponent(location.pathname.split("/").pop());}catch(e){}
	return name?[name,name+".html"]:["index.html"];
}
async function exists(folder,name){
	try{return await folder.getFileHandle(name);}catch(e){if(e.name==="NotFoundError"||e.name==="TypeMismatchError"){return null;}throw e;}
}
// The address is relative to the wiki, so another folder would give a broken link
async function check(folder){
	for(var name of names()){if(await exists(folder,name)){return;}}
	throw problem("Vælg den mappe, som wikien selv ligger i. Der er ingen fil med navnet “"+names()[0]+"” i den valgte mappe.","Choose the folder the wiki itself is in. The chosen folder has no file named “"+names()[0]+"”.");
}
async function connect(){
	if(handle&&(granted=(await handle.requestPermission({mode:"readwrite"}))==="granted")){
		try{await check(handle);return;}catch(e){handle=null;granted=false;throw e;}
	}
	var folder=await window.showDirectoryPicker({mode:"readwrite",id:"tiddlywiki"});
	await check(folder);
	handle=folder;granted=true;
	try{await database("readwrite",function(s){return s.put(folder,key());});}catch(e){/* asked again next time */}
}
async function same(file,blob){
	if(file.size!==blob.size){return false;}
	var a=new Uint8Array(await file.arrayBuffer()),b=new Uint8Array(await blob.arrayBuffer());
	return a.every(function(x,n){return x===b[n];});
}
async function put(name,blob){
	var dot=name.lastIndexOf("."),stem=dot>0?name.slice(0,dot):name,end=dot>0?name.slice(dot):"",n=2,target=name,there;
	// Never writes over a file that is already there; the same content is used again
	while((there=await exists(handle,target))){
		if(await same(await there.getFile(),blob)){return target;}
		target=stem+" ("+(n++)+")"+end;
	}
	var file=await handle.getFileHandle(target,{create:true}),out=await file.createWritable();
	await out.write(blob);await out.close();
	if(!await same(await file.getFile(),blob)){throw problem("Filen blev ikke gemt helt.","The file was not saved completely.");}
	return target;
}
function supported(){
	var framed=true;try{framed=window.top!==window;}catch(e){}
	return typeof window.showDirectoryPicker==="function"&&!framed;
}
exports.name="wiki-folder";
exports.state=function(){return supported()?(handle&&granted?"ready":"connect"):"off";};
exports.create=function(){
	return {
		initialize:function(callback){Promise.resolve(handle&&granted?null:connect()).then(function(){callback(null);},callback);},
		uploadFile:function(item,callback){
			put(item.filename,item.getBlob()).then(function(name){
				callback(null,{title:item.title,canonical_uri:"./"+encodeURIComponent(name),uploadComplete:true,updateProgress:true});
			},function(e){if(e.name==="NotAllowedError"){granted=false;}callback(e,{title:item.title});});
		},
		deinitialize:function(callback){callback();}
	};
};
if($tw.browser&&supported()){
	database("readonly",function(s){return s.get(key());}).then(async function(saved){
		if(saved&&!handle){handle=saved;granted=(await saved.queryPermission({mode:"readwrite"}))==="granted";}
	}).catch(function(){});
}
})();
