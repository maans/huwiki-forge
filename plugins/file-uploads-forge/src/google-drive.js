/*\
title: $:/plugins/huwiki/file-uploads/google-drive.js
type: application/javascript
module-type: uploader

Puts files on Google Drive. TiddlyDock does it when the wiki is open there.
Elsewhere the user signs in with Google from the wiki. The access key from Google
lasts about an hour, stays in this closure and is never written anywhere. The only
permission is drive.file: files made here, nothing else on the user's Drive.
\*/
(function(){
"use strict";
var CLIENT="$:/config/huwiki/file-uploads/google-client-id",SCOPE="https://www.googleapis.com/auth/drive.file",API="https://www.googleapis.com/";
var TYPES=/^(?:image\/(?:png|jpeg|webp|gif|avif)|audio\/(?:mpeg|mp3|mp4|wav|x-wav|ogg|webm|aac|flac)|video\/(?:mp4|webm|ogg)|application\/pdf)$/;
var token=null,until=0,folder=null;
function problem(da,en){var e=new Error(en);e.da=da;e.en=en;return e;}
function host(){var h=window.tiddlyDockMediaUpload;return h&&typeof h.store==="function"?h:null;}
function client(){var id=$tw.wiki.getTiddlerText(CLIENT,"").trim();return (/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/).test(id)?id:null;}
// Google signs in only from pages with an address of their own, not from a file
function signInPossible(){return !!client()&&(location.protocol==="https:"||(/^(?:localhost|127\.0\.0\.1)$/).test(location.hostname));}
function loadGoogle(){
	if(window.google&&window.google.accounts&&window.google.accounts.oauth2){return Promise.resolve();}
	return new Promise(function(ok,bad){
		var s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";
		s.onload=ok;s.onerror=function(){s.remove();bad(problem("Googles login kunne ikke hentes.","Google's sign-in could not be loaded."));};
		document.head.appendChild(s);
	});
}
async function signIn(){
	await loadGoogle();
	var answer=await new Promise(function(ok,bad){
		window.google.accounts.oauth2.initTokenClient({client_id:client(),scope:SCOPE,callback:ok,error_callback:function(e){
			if(e&&e.type==="popup_closed"){var closed=new Error("Closed");closed.name="AbortError";bad(closed);}
			else{bad(problem("Googles vindue kunne ikke åbnes. Tillad pop op-vinduer, og prøv igen.","Google's window could not open. Allow pop-ups and try again."));}
		}}).requestAccessToken();
	});
	if(!answer||!answer.access_token||String(answer.scope||"").split(" ").indexOf(SCOPE)<0){throw problem("Google gav ikke adgang til at gemme filer.","Google did not give permission to store files.");}
	token=answer.access_token;until=Date.now()+(Number(answer.expires_in)||0)*1000-60000;
}
async function call(path,options){
	options=options||{};
	var r=await fetch(path.indexOf(API)===0?path:API+path,Object.assign({},options,{headers:Object.assign({Authorization:"Bearer "+token},options.headers)}));
	if(r.status===401){token=null;throw problem("Du skal logge ind på Google igen.","Sign in to Google again.");}
	return r;
}
async function json(path,options){
	var r=await call(path,options);
	if(!r.ok){throw problem("Google Drev svarede med fejl "+r.status+".","Google Drive answered with error "+r.status+".");}
	return r.json();
}
// One folder per wiki and person. It may be moved, renamed and shared on Drive.
function remembered(value){
	var key="huwiki-file-uploads:"+client()+":"+location.pathname;
	try{if(value){localStorage.setItem(key,value);}return localStorage.getItem(key);}catch(e){return null;}
}
async function home(){
	if(folder){return folder;}
	var id=remembered();
	if(id&&(/^[A-Za-z0-9_-]{10,200}$/).test(id)){
		var r=await call("drive/v3/files/"+id+"?fields=id,trashed");
		if(r.ok&&!(await r.json()).trashed){return (folder=id);}
		if(!r.ok&&r.status!==404){throw problem("Google Drev svarede med fejl "+r.status+".","Google Drive answered with error "+r.status+".");}
	}
	var name=$tw.wiki.renderTiddler("text/plain","$:/SiteTitle").trim()||"TiddlyWiki";
	folder=(await json("drive/v3/files?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:"Filer · "+name,mimeType:"application/vnd.google-apps.folder"})})).id;
	remembered(folder);
	return folder;
}
async function sha256(blob){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer())),function(b){return b.toString(16).padStart(2,"0");}).join("");}
function address(id,type){return type.indexOf("image/")===0?"https://drive.google.com/thumbnail?id="+id+"&sz=w2000":"https://drive.google.com/file/d/"+id+"/preview";}
async function put(name,blob){
	var parent=await home(),hash=await sha256(blob);
	var start=await call("upload/drive/v3/files?uploadType=resumable&fields=id,size,sha256Checksum",{method:"POST",headers:{"Content-Type":"application/json; charset=UTF-8","X-Upload-Content-Type":blob.type,"X-Upload-Content-Length":String(blob.size)},body:JSON.stringify({name:name,mimeType:blob.type,parents:[parent]})});
	var session=start.ok&&start.headers.get("Location");
	if(!session||session.indexOf(API+"upload/drive/v3/files?")!==0){throw problem("Google Drev tog ikke imod filen (fejl "+start.status+").","Google Drive did not accept the file (error "+start.status+").");}
	var done=await fetch(session,{method:"PUT",body:blob}),file=done.ok?await done.json():{};
	if(!file.id||Number(file.size)!==blob.size||file.sha256Checksum!==hash){throw problem("Google Drev bekræftede ikke filen.","Google Drive did not confirm the file.");}
	return {address:address(file.id,blob.type),fields:{"drive-file-id":file.id,"drive-file-size":String(blob.size),"drive-file-sha256":hash}};
}
exports.name="google-drive";
exports.accepts=function(type){return TYPES.test(type);};
exports.state=function(){
	if(host()){return host().state?host().state():"ready";}
	return signInPossible()?(token&&Date.now()<until?"ready":"connect"):"off";
};
exports.create=function(){
	return {
		initialize:function(callback){
			var h=host();
			Promise.resolve(h?h.connect&&h.connect():token&&Date.now()<until?null:signIn()).then(function(){callback(null);},callback);
		},
		uploadFile:function(item,callback){
			var h=host(),blob=item.getBlob();
			(h?h.store({title:item.title,name:item.filename,blob:blob,progress:item.progress}):put(item.filename,blob)).then(function(r){
				callback(null,{title:item.title,canonical_uri:r.address,fields:r.fields,uploadComplete:true,updateProgress:true});
			}).catch(function(e){callback(e,{title:item.title});});
		},
		deinitialize:function(callback){callback();}
	};
};
})();
