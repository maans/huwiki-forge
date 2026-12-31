/*\
title: $:/plugins/huwiki/file-uploads/server.js
type: application/javascript
module-type: route

TiddlyWiki on Node.js, as in ForgeShare, shows the files in the wiki's folder "files".
This lets those who may edit the wiki put files there too. It works when the server
has been started with the plugin in the wiki.
\*/
(function(){
"use strict";
exports.methods=["PUT"];
exports.path=/^\/files\/([^\/]*)$/;
exports.bodyFormat="stream";
function name(text){
	var n;try{n=decodeURIComponent(text);}catch(e){return null;}
	return n&&n.length<=200&&!(/[\u0000-\u001f\u007f\/\\:*?"<>|]|^[.\s]|[.\s]$/).test(n)?n:null;
}
exports.handler=function(request,response,state){
	var fs=require("fs"),path=require("path"),crypto=require("crypto"),folder=path.resolve(state.boot.wikiPath,"files");
	function answer(status,data){
		response.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});response.end(JSON.stringify(data||{}));
	}
	// Without a name the wiki asks whether files can be put here
	if(!state.params[0]){request.resume();return answer(200,{"file-uploads":1});}
	var wanted=name(state.params[0]);
	if(!wanted){request.resume();return answer(400);}
	fs.mkdirSync(folder,{recursive:true});
	var temporary=path.join(folder,".upload-"+crypto.randomBytes(8).toString("hex")),out=fs.createWriteStream(temporary,{flags:"wx",mode:384}),sum=crypto.createHash("sha256"),size=0,ended=false;
	function stop(status){
		if(ended){return;}ended=true;out.destroy();fs.unlink(temporary,function(){});
		if(!response.headersSent&&!response.destroyed){answer(status);}
	}
	function digest(file){
		return new Promise(function(ok,bad){var h=crypto.createHash("sha256");fs.createReadStream(file).on("data",function(d){h.update(d);}).on("end",function(){ok(h.digest("hex"));}).on("error",bad);});
	}
	// Never over a file that is already there; the same content is used again
	async function place(hash){
		var end=path.extname(wanted),stem=wanted.slice(0,wanted.length-end.length),target=wanted;
		for(var n=2;n<1000;n++){
			var full=path.join(folder,target);
			try{
				fs.closeSync(fs.openSync(full,"wx",384));
				fs.renameSync(temporary,full);return target;
			}catch(e){if(e.code!=="EEXIST"){throw e;}}
			var there=fs.lstatSync(full);
			if(there.isFile()&&there.size===size&&await digest(full)===hash){fs.unlinkSync(temporary);return target;}
			target=stem+" ("+n+")"+end;
		}
		throw new Error("No free name");
	}
	request.on("data",function(d){size+=d.length;sum.update(d);});
	request.on("aborted",function(){stop(400);});request.on("error",function(){stop(400);});
	out.on("error",function(){stop(500);});
	out.on("finish",function(){
		if(ended){return;}ended=true;var hash=sum.digest("hex");
		place(hash).then(function(n){answer(201,{name:n,size:size,sha256:hash});},function(){fs.unlink(temporary,function(){});answer(500);});
	});
	request.pipe(out);
};
})();
