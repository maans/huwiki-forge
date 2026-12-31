/*\
title: $:/plugins/huwiki/file-uploads/github.js
type: application/javascript
module-type: uploader

Puts files beside a wiki on GitHub, with the access that TiddlyWiki's own GitHub saver
already has. The access key is read from this browser when a file is sent. It is never
written in the wiki, and it goes only to the address the saver uses.
\*/
(function(){
"use strict";
var LIMIT=95*1048576,queue=Promise.resolve();
function problem(da,en){var e=new Error(en);e.da=da;e.en=en;return e;}
function setting(name,other){return $tw.wiki.getTiddlerText("$:/GitHub/"+name,"").trim()||other||"";}
function key(){return $tw.utils.getPassword("github")||"";}
function supported(){
	return !!$tw.browser&&/^https?:$/.test(location.protocol)&&!window.tiddlyDockMediaUpload&&!$tw.wiki.isShadowTiddler("$:/plugins/tiddlywiki/tiddlyweb/syncer")&&!!(setting("Username")&&setting("Repo")&&setting("Filename")&&key());
}
function folder(){return setting("Path").split("/").filter(Boolean).map(function(p){return encodeURIComponent(p)+"/";}).join("");}
function send(method,url,body,progress){
	return new Promise(function(ok,bad){
		var x=new XMLHttpRequest();x.open(method,url);
		x.setRequestHeader("Accept","application/vnd.github.v3+json");
		x.setRequestHeader("Authorization","Basic "+$tw.utils.base64Encode(setting("Username")+":"+key()));
		if(body){x.setRequestHeader("Content-Type","application/json;charset=UTF-8");}
		if(progress&&x.upload){x.upload.onprogress=function(e){if(e.lengthComputable){progress(e.loaded/e.total);}};}
		x.onload=function(){var data=null;try{data=JSON.parse(x.responseText);}catch(e){}ok({status:x.status,data:data});};
		x.onerror=function(){bad(problem("Der er ikke forbindelse til GitHub.","There is no connection to GitHub."));};
		x.send(body||null);
	});
}
function refused(status){
	return status===401?problem("GitHub kender ikke adgangsnøglen. Ret den under Gemning i kontrolpanelet.","GitHub does not know the access key. Correct it under Saving in the control panel."):
		status===403||status===404?problem("Adgangsnøglen må ikke skrive i dette arkiv på GitHub.","The access key may not write to this repository on GitHub."):
		status===413||status===422?problem("GitHub ville ikke tage imod filen. Den er måske for stor.","GitHub did not accept the file. It may be too large."):
		problem("GitHub svarede med fejl "+status+".","GitHub replied with error "+status+".");
}
// The same number that Git gives the file, so that it is known to have arrived whole
async function fingerprint(blob){
	var bytes=await new Blob(["blob "+blob.size+"\0",blob]).arrayBuffer(),sum=await crypto.subtle.digest("SHA-1",bytes);
	return Array.from(new Uint8Array(sum),function(b){return (b<16?"0":"")+b.toString(16);}).join("");
}
function base64(blob){
	return new Promise(function(ok,bad){var r=new FileReader();r.onload=function(){ok(String(r.result).split(",")[1]||"");};r.onerror=function(){bad(r.error);};r.readAsDataURL(blob);});
}
async function put(blob,name,progress){
	if(blob.size>LIMIT){throw problem("GitHub tager højst filer på 100 MB.","GitHub takes files of at most 100 MB.");}
	var branch=setting("Branch","main"),base=setting("ServerURL","https://api.github.com").replace(/\/$/,"")+"/repos/"+setting("Repo")+"/contents/"+folder();
	var sum=await fingerprint(blob),list=await send("GET",base+"?ref="+encodeURIComponent(branch)+"&t="+Date.now());
	if(list.status!==200&&list.status!==404){throw refused(list.status);}
	// Never writes over a file that is already there; the same content is used again
	var there=Object.create(null);(Array.isArray(list.data)?list.data:[]).forEach(function(f){there[f.name.toLowerCase()]=f;});
	var dot=name.lastIndexOf("."),stem=dot>0?name.slice(0,dot):name,end=dot>0?name.slice(dot):"",target=name,n=2,found;
	while((found=there[target.toLowerCase()])){
		if(found.sha===sum){return found.name;}
		target=stem+" ("+(n++)+")"+end;
	}
	var body=JSON.stringify({message:"Added "+target+" from TiddlyWiki",content:await base64(blob),branch:branch}),reply;
	// Somebody, perhaps the wiki itself, may be saving at the same moment
	for(var tries=0;tries<4;tries++){
		reply=await send("PUT",base+encodeURIComponent(target),body,progress);
		if(reply.status!==409){break;}
		await new Promise(function(ok){setTimeout(ok,1500);});
	}
	if(reply.status!==200&&reply.status!==201){throw refused(reply.status);}
	if(!reply.data||!reply.data.content||reply.data.content.sha!==sum){throw problem("Filen blev ikke gemt helt på GitHub.","The file was not saved completely on GitHub.");}
	return target;
}
// GitHub takes a minute or more to put the file on the page. Show it again when it is there.
function watch(address,title){
	var began=Date.now();
	(function look(){
		fetch(address,{method:"HEAD",cache:"no-store"}).then(function(r){return r.ok;},function(){return false;}).then(function(there){
			if(there){if(title&&$tw.wiki.tiddlerExists(title)){$tw.wiki.enqueueTiddlerEvent(title);}return;}
			if(Date.now()-began<900000){setTimeout(look,10000);}
		});
	})();
}
// One file at a time, as every file is a change to the same branch
exports.store=function(blob,name,progress,title){
	var job=queue.then(function(){return put(blob,name,progress);}).then(function(target){
		var address="./"+encodeURIComponent(target);watch(address,title);
		return {name:target,address:address};
	});
	queue=job.catch(function(){});return job;
};
exports.limit=LIMIT;
exports.name="github";
exports.state=function(){return supported()?"ready":"off";};
exports.create=function(){
	return {
		initialize:function(callback){callback(supported()?null:problem("Wikien har ikke adgang til GitHub.","The wiki has no access to GitHub."));},
		uploadFile:function(item,callback){
			exports.store(item.getBlob(),item.filename,item.progress,item.title).then(function(file){
				callback(null,{title:item.title,canonical_uri:file.address,uploadComplete:true});
			},function(e){callback(e,{title:item.title});});
		},
		deinitialize:function(callback){callback();}
	};
};
})();
