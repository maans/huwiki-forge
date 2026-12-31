/*\
title: $:/plugins/huwiki/file-uploads/safe.js
type: application/javascript
module-type: startup

Decides which files Saq Imtiaz's upload handler moves, and where to. Without a
usable place, or after a failure, a file stays inside the wiki.

A place is an ordinary uploader module with a few optional extras:
	state()			"ready", "connect" (needs a click first) or "off"
	accepts(type)	whether it can take files of this type
\*/
(function(){
"use strict";
exports.name="huwiki-file-uploads";
exports.platforms=["browser"];
exports.before=["upload-handler"];
var CONFIG="$:/config/fileUploader",WAITING="$:/temp/huwiki/file-uploads/waiting",STATUS="$:/temp/huwiki/file-uploads/status";
var OWN=["google-drive","wiki-folder","github"];
function uploaders(){
	var found=[];
	$tw.modules.forEachModuleOfType("uploader",function(title,module){if(module.name&&module.name!=="dummy"&&typeof module.create==="function"){found.push(module);}});
	return found;
}
function host(){var h=window.tiddlyDockMediaUpload;return h&&typeof h.store==="function"?h:null;}
// In TiddlyDock its own storage replaces our two places. Otherwise the chosen place,
// or the only one somebody else has added.
function choose(wiki){
	var name=wiki.getTiddlerText(CONFIG,"").trim(),all=uploaders(),others=all.filter(function(m){return OWN.indexOf(m.name)<0;});
	if(host()&&(!name||OWN.indexOf(name)>=0)){name="google-drive";}
	var place=name?all.filter(function(m){return m.name===name;})[0]:others.length===1?others[0]:null;
	return place&&(!place.state||place.state()!=="off")?place:null;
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
// Sound and film just sent somewhere, for as long as the wiki is open. A page or a folder
// may need some minutes before it can give the file back.
var kept=Object.create(null);
exports.held=function(address){return kept[address]||null;};
function by(name){return uploaders().filter(function(m){return m.name===name;})[0];}
// Places a plugin such as AudioSuite can send a recording to and play it from later.
exports.places=function(){
	if(host()){return [{name:"google-drive",label:(host().label&&host().label())||"Google Drive",dock:true}];}
	var github=by("github"),folder=by("wiki-folder");
	if(folder&&folder.server()!=="no"){return folder.state()==="ready"?[{name:"wiki-folder",label:"",server:true}]:[];}
	if(github&&github.state()!=="off"){return [{name:"github",label:"GitHub",limit:github.limit}];}
	return folder&&folder.state()!=="off"?[{name:"wiki-folder",label:""}]:[];
};
// Sends one file that is not in the wiki. Call it straight from a click.
exports.send=function(name,file,options){
	options=options||{};
	return new Promise(function(ok,bad){
		var uploader=by(name).create({}),title=options.title||file.name;
		uploader.initialize(function(err){
			if(err){return bad(err);}
			uploader.uploadFile({title:title,filename:filename(file.name,file.type,{}),type:file.type,progress:options.progress,getBlob:function(){return file;}},function(e,info){
				uploader.deinitialize(function(){});
				if(e||!info||!info.canonical_uri){return bad(e||new Error("No address"));}
				kept[info.canonical_uri]=file;ok({address:info.canonical_uri,fields:info.fields||{}});
			});
		});
	});
};
// A file on Drive that TiddlyDock can fetch. Null when the ordinary address is to be used.
exports.fetcher=function(tiddler){
	var f=tiddler&&tiddler.fields,h=window.tiddlyDockMediaUpload,media=window.tiddlyDockMedia;
	if(!f||!f["drive-file-id"]||!f._canonical_uri||kept[f._canonical_uri]){return null;}
	var load=h&&h.load?function(){return h.load(f);}:media&&media.read&&/^audio\//.test(f.type)&&Number(f["drive-file-size"])<=20000000?function(){return media.read({id:f["drive-file-id"],revision:f["drive-file-sha256"],size:Number(f["drive-file-size"]),mime:f.type});}:null;
	return load&&function(){return load().then(function(blob){kept[f._canonical_uri]=new File([blob],f.title,{type:f.type});});};
};
exports.filename=filename;
exports.choose=choose;
exports.startup=function(){
	if(!$tw.UploadHandler){return;}
	var wiki=$tw.wiki,proto=$tw.UploadHandler.prototype,original=proto.getUploadTask,manual=false,failed=Object.create(null);
	// Only files that really have content of their own
	var inside=function(title){var t=wiki.getTiddler(title);return !!t&&!t.fields._canonical_uri&&!!t.fields.text&&!t.hasField("draft.of");};
	function showWaiting(titles){
		var now=wiki.getTiddlerList(WAITING);
		if(titles.join("\n")===now.join("\n")){return;}
		if(titles.length){wiki.addTiddler({title:WAITING,list:titles});}else{wiki.deleteTiddler(WAITING);}
	}
	proto.getUploadTask=function(titles){
		var asked=manual,place=choose(wiki),logger=this.logger;
		manual=false;
		if(!place){showWaiting([]);return null;}
		titles=titles.filter(function(title){return inside(title)&&(!place.accepts||place.accepts(wiki.getTiddler(title).fields.type));});
		if(!asked){
			// By itself only what was added or changed since the wiki was opened, and never the
			// same failure again and again
			titles=titles.filter(function(title){var n=wiki.getChangeCount(title);return n>0&&failed[title]!==n;});
			if(place.state&&place.state()==="connect"){showWaiting(titles);return null;}
		}
		if(!titles.length){return null;}
		var handler=Object.create(this),task;
		// The original looks the uploader up by the configured name
		handler.wiki=Object.create(wiki,{getTiddlerText:{value:function(title){return title===CONFIG?place.name:wiki.getTiddlerText.apply(wiki,arguments);}}});
		task=original.call(handler,titles);
		if(!task){return null;}
		task.wiki=wiki;
		var used={},problem=null,item=task.getTiddlerUploadItem,convert=task.makeCanonicalURITiddler,run=task.run;
		var initialize=task.uploader.initialize,uploadFile=task.uploader.uploadFile;
		task.uploader.initialize=function(callback){return initialize.call(this,function(err){problem=err;callback(err);});};
		task.uploader.uploadFile=function(uploadItem,callback){
			var make=uploadItem.getBlob,blob;uploadItem.getBlob=function(){return blob||(blob=make.call(uploadItem));};
			return uploadFile.call(this,uploadItem,function(err,info){problem=err;if(!err&&info&&info.canonical_uri&&/^(audio|video)\//.test(uploadItem.type)){kept[info.canonical_uri]=new File([uploadItem.getBlob()],uploadItem.title,{type:uploadItem.type});}
			callback(err,info||{title:uploadItem.title});});};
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
			logger.log(message,error,problem);
			if(problem&&problem.name==="AbortError"){return;}
			var da=danish(wiki),why=problem&&(da?problem.da:problem.en);
			logger.alert((da?"Filen blev ikke lagt op. Den ligger stadig inde i wikien.":"The file was not uploaded. It is still inside the wiki.")+(why?" "+why:""));
		};
		task.run=function(callback){
			showWaiting([]);
			run.call(task,function(err){
				titles.filter(inside).forEach(function(title){failed[title]=wiki.getChangeCount(title);});
				callback(err);
			});
		};
		return task;
	};
	// Comes before the original's own listener
	$tw.rootWidget.addEventListener("tm-upload-tiddlers",function(){
		manual=true;
		$tw.utils.nextTick(function(){manual=false;});
		if(choose(wiki)){return;}
		new $tw.utils.Logger("file-uploads").alert(danish(wiki)?"Der er ikke valgt et sted at lægge filen. Den ligger stadig inde i wikien.":"No place is chosen for the file. It is still inside the wiki.");
	});
	// What this browser can do, for the settings page. Nothing here is saved.
	var folder=uploaders().filter(function(m){return m.name==="wiki-folder";})[0];
	var github=uploaders().filter(function(m){return m.name==="github";})[0];
	function status(){wiki.addTiddler({title:STATUS,dock:host()?"yes":"no",place:(host()&&host().label&&host().label())||"",folder:folder&&folder.state()!=="off"?"yes":"no",server:folder?folder.server():"no",github:github&&github.state()!=="off"?"yes":"no"});}
	status();if(folder&&folder.server()!=="no"){folder.ask().then(status);}
	window.addEventListener("tiddlydock-media",status);
	wiki.addEventListener("change",function(changes){
		if(changes["$:/status/IsReadOnly"]&&folder&&folder.server()!=="no"){folder.ask().then(status);}
		if(changes[CONFIG]||Object.keys(changes).some(function(t){return t.indexOf("$:/GitHub/")===0;})){var now=github&&github.state()!=="off"?"yes":"no";if((wiki.getTiddler(STATUS)||{fields:{}}).fields.github!==now){status();}}});
};
})();
