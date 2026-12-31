/*\
title: $:/plugins/huwiki/file-uploads/wiki-folder.js
type: application/javascript
module-type: uploader

Puts files in the wiki's own folder. A wiki on Node.js, as in ForgeShare, does it itself
(server.js), from any browser. A wiki in one file needs a browser that can write in a
folder (Chrome, Edge). The chosen folder is remembered in this browser, not in the wiki.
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
// A wiki on a server is no file, and its files go to the subfolder "files".
var served=!!$tw.browser&&($tw.wiki.tiddlerExists("$:/plugins/tiddlywiki/tiddlyweb")||$tw.wiki.isShadowTiddler("$:/plugins/tiddlywiki/tiddlyweb/syncer")||!!$tw.modules.titles["$:/plugins/tiddlywiki/tiddlyweb/tiddlywebadaptor.js"]),server=served?"asking":"no";
function send(name,blob,progress){
	return new Promise(function(ok,bad){
		var x=new XMLHttpRequest();x.open("PUT",new URL("files/"+encodeURIComponent(name),location.href).href);
		x.setRequestHeader("X-Requested-With","TiddlyWiki");x.setRequestHeader("Content-Type","application/octet-stream");
		if(progress&&x.upload){x.upload.onprogress=function(e){if(e.lengthComputable){progress(e.loaded/e.total);}};}
		x.onload=function(){var d=null;try{d=JSON.parse(x.responseText);}catch(e){}ok({status:x.status,data:d||{}});};
		x.onerror=function(){bad(problem("Der er ikke forbindelse til wikiens server.","There is no connection to the wiki's server."));};
		x.send(blob);
	});
}
async function serve(name,blob,progress){
	var r=await send(name,blob,progress);
	if(r.status===401||r.status===403){throw problem("Du har ikke lov til at gemme i denne wiki.","You may not save in this wiki.");}
	var whole=r.status===201&&r.data.size===blob.size;
	if(whole&&window.crypto&&crypto.subtle){
		var sum=new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer()));
		whole=r.data.sha256===Array.from(sum,function(b){return (b<16?"0":"")+b.toString(16);}).join("");
	}
	if(!whole){throw problem("Serveren gemte ikke filen (svar "+r.status+").","The server did not save the file (answer "+r.status+").");}
	return "./files/"+encodeURIComponent(r.data.name);
}
// "yes", "restart" when the server does not know the plugin yet, "no" for a wiki in one file
exports.server=function(){return server;};
// A reader is not asked, as the server would answer with a login window
exports.ask=function(){
	var reads=$tw.wiki.getTiddlerText("$:/status/IsReadOnly","");
	if(served&&reads!=="no"){server=reads==="yes"?"refused":"asking";return Promise.resolve();}
	return served?send("",new Blob([])).then(function(r){server=r.data["file-uploads"]?"yes":r.status===404?"restart":"refused";},function(){server="refused";}):Promise.resolve();
};
function supported(){
	if(served){return false;}
	var framed=true;try{framed=window.top!==window;}catch(e){}
	return typeof window.showDirectoryPicker==="function"&&!framed;
}
exports.name="wiki-folder";
exports.state=function(){return served?(server==="yes"?"ready":"off"):supported()?(handle&&granted?"ready":"connect"):"off";};
exports.create=function(){
	return {
		initialize:function(callback){Promise.resolve(served||handle&&granted?null:connect()).then(function(){callback(null);},callback);},
		uploadFile:function(item,callback){
			(served?serve(item.filename,item.getBlob(),item.progress):put(item.filename,item.getBlob()).then(function(name){return "./"+encodeURIComponent(name);})).then(function(address){
				callback(null,{title:item.title,canonical_uri:address,uploadComplete:true,updateProgress:true});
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
