/*\
title: $:/plugins/huwiki/file-uploads/safe.js
type: application/javascript
module-type: startup

Makes Saq Imtiaz's upload handler safe when no storage place is available.
\*/
(function(){
"use strict";
exports.name="huwiki-file-uploads";
exports.platforms=["browser"];
exports.before=["upload-handler"];
var CONFIG="$:/config/fileUploader";
function real(){
	var found=[];
	$tw.modules.forEachModuleOfType("uploader",function(title,module){if(module.name&&module.name!=="dummy"&&typeof module.create==="function"){found.push(module);}});
	return found;
}
// The chosen storage place, or the only one there is
function choose(wiki){
	var name=wiki.getTiddlerText(CONFIG,"").trim(),all=real();
	if(name){return all.filter(function(m){return m.name===name;})[0]||null;}
	return all.length===1?all[0]:null;
}
function danish(wiki){return wiki.getTiddlerText("$:/language","").indexOf("$:/languages/da")===0;}
// A title as a file name: no characters that Windows, macOS or Drive clients refuse, and an extension
function filename(title,type,used){
	var info=$tw.config.contentTypeInfo[type]||{},extension=[].concat(info.extension||"")[0]||"";
	var name=title.replace(/[\u0000-\u001f\u007f\/\\:*?"<>|]+/g,"-").replace(/^[\s.]+|[\s.]+$/g,"").slice(0,200)||"fil";
	var known=[].concat(info.extension||[]).some(function(e){return name.toLowerCase().slice(-e.length)===e;})||(/\.[a-z0-9]{2,5}$/i).test(name);
	if(!known){name+=extension;}
	var dot=name.lastIndexOf("."),stem=dot>0?name.slice(0,dot):name,end=dot>0?name.slice(dot):"",n=2;
	while(used[name.toLowerCase()]){name=stem+" ("+(n++)+")"+end;}
	used[name.toLowerCase()]=true;
	return name;
}
exports.filename=filename;
exports.choose=choose;
exports.startup=function(){
	if(!$tw.UploadHandler){return;}
	var proto=$tw.UploadHandler.prototype,original=proto.getUploadTask;
	proto.getUploadTask=function(titles){
		var wiki=this.wiki,uploader=choose(wiki),logger=this.logger;
		// Nowhere to put the files: they stay in the wiki
		if(!uploader){return null;}
		var get=wiki.getTiddlerText,task;
		// The original looks the uploader up by the configured name
		this.wiki=Object.create(wiki,{getTiddlerText:{value:function(title){return title===CONFIG?uploader.name:get.apply(wiki,arguments);}}});
		try{task=original.call(this,titles);}finally{this.wiki=wiki;}
		if(!task){return null;}
		task.wiki=wiki;
		var used={},item=task.getTiddlerUploadItem,convert=task.makeCanonicalURITiddler;
		task.getTiddlerUploadItem=function(tiddler){
			var result=item.call(task,tiddler);
			result.filename=filename(result.title,result.type,used);
			return result;
		};
		task.makeCanonicalURITiddler=function(title){
			var info=task.tiddlerInfo[title],address=info&&info.canonical_uri;
			if(typeof address!=="string"||!address.trim()){return;}
			convert.call(task,title);
		};
		task.displayError=function(message,error){
			logger.log(message,error);
			logger.alert(danish(wiki)?"Filen blev ikke lagt op. Den ligger stadig inde i wikien.":"The file was not uploaded. It is still inside the wiki.");
		};
		return task;
	};
	// Asked for directly by a button, silence would be confusing
	$tw.rootWidget.addEventListener("tm-upload-tiddlers",function(){
		if(choose($tw.wiki)){return;}
		new $tw.utils.Logger("file-uploads").alert(danish($tw.wiki)?"Der er ikke noget sted at lægge filen her. Den ligger stadig inde i wikien.":"There is nowhere to put the file here. It is still inside the wiki.");
	});
};
})();
