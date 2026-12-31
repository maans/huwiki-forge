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
function local(){return location.protocol==="file:"||(/^(?:localhost|127\.0\.0\.1|\[::1\])$/).test(location.hostname);}
// Where files go when nobody has chosen: it follows from how the wiki is served.
function automatic(){
	var folder=by("wiki-folder"),github=by("github"),google=by("google-drive");
	if(folder&&folder.server()!=="no"){return "wiki-folder";}
	if(github&&github.state()!=="off"){return "github";}
	if(folder&&local()){return "wiki-folder";}
	return google&&google.state()!=="off"?"google-drive":"";
}
// The name of the place to use here. TiddlyDock's own storage comes before our places. A
// place that was chosen, but cannot be used where the wiki is open now, is passed over.
function target(wiki){
	var name=wiki.getTiddlerText(CONFIG,"").trim(),others=uploaders().filter(function(m){return OWN.indexOf(m.name)<0;}),own=OWN.indexOf(name)>=0;
	if(name==="none"){return "";}
	if(host()&&(!name||own)){return "google-drive";}
	if(!name&&others.length===1){return others[0].name;}
	if(!name){return automatic();}
	if(own){var m=by(name),server=by("wiki-folder").server();if(server!=="no"&&name==="wiki-folder"){return name;}if(!m||!m.state||m.state()==="off"){return automatic()||name;}}
	return name;
}
function choose(wiki){
	var name=target(wiki),place=name?by(name):null;
	return place&&(!place.state||place.state()!=="off")?place:null;
}
function problem(da,en){var e=new Error(en);e.da=da;e.en=en;return e;}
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
// Google's own window for files that are on Drive already: they are linked, not copied. Null
// where TiddlyDock cannot do it. Gives the titles of the chosen files.
exports.fromDrive=function(){
	var h=host();
	return h&&typeof h.pickFromDrive==="function"?function(){return h.pickFromDrive();}:null;
};
// The tiddler that already has exactly this file on Drive. Only a file of the same size is read.
exports.known=async function(wiki,file){
	var same=[];
	wiki.each(function(t,title){var f=t.fields;if(f["drive-file-sha256"]&&f._canonical_uri&&!f["draft.of"]&&title.indexOf("$:/")!==0&&Number(f["drive-file-size"])===file.size){same.push(title);}});
	if(!same.length||!window.crypto||!window.crypto.subtle){return null;}
	var sum=new Uint8Array(await window.crypto.subtle.digest("SHA-256",await file.arrayBuffer())),hash=Array.from(sum,function(b){return b.toString(16).padStart(2,"0");}).join("");
	return same.filter(function(title){return wiki.getTiddler(title).fields["drive-file-sha256"]===hash;})[0]||null;
};
// Sends one file that is not in the wiki. Call it straight from a click.
exports.send=async function(name,file,options){
	options=options||{};
	// The same file is not stored on Drive twice.
	if(name==="google-drive"&&host()&&file instanceof Blob){
		var there=await exports.known($tw.wiki,file),f=there&&$tw.wiki.getTiddler(there).fields;
		if(f){kept[f._canonical_uri]=file;return {address:f._canonical_uri,fields:{"drive-file-id":f["drive-file-id"],"drive-file-size":f["drive-file-size"],"drive-file-sha256":f["drive-file-sha256"]},known:there};}
	}
	return new Promise(function(ok,bad){
		var uploader=by(name).create({}),title=options.title||file.name||"";
		uploader.initialize(function(err){
			if(err){return bad(err);}
			// A promise, when the file is fetched after the click that opened the place
			Promise.resolve(file).then(function(file){uploader.uploadFile({title:title,filename:filename(file.name,file.type,{}),type:file.type,progress:options.progress,getBlob:function(){return file;}},function(e,info){
				uploader.deinitialize(function(){});
				if(e||!info||!info.canonical_uri){return bad(e||new Error("No address"));}
				kept[info.canonical_uri]=file;ok({address:info.canonical_uri,fields:info.fields||{}});
			});}).catch(bad);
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
exports.target=target;
// iPhone, iPad and Mac have names of their own for ordinary sound and film. TiddlyWiki does
// not know them, and would read the whole file as text.
var ALIASES={"video/x-m4v":"video/mp4","audio/x-m4a":"audio/mp4","audio/m4a":"audio/mp4","audio/x-mp3":"audio/mpeg"};
// Above this size a file is never put inside a wiki that TiddlyDock saves again and again.
var INSIDE=5*1048576,SENDING="$:/temp/huwiki/file-uploads/sending";
function direct(wiki){
	if(!$tw.config.contentTypeInfo["video/quicktime"]){$tw.utils.registerFileType("video/quicktime","base64",".mov");}
	var turn=Promise.resolve(),waiting=[],batch=null,part="";
	function show(){if(waiting.length){wiki.addTiddler({title:SENDING,text:waiting.join(", ")+part});}else{wiki.deleteTiddler(SENDING);}}
	$tw.addUnloadTask(function(event){if(waiting.length){event.returnValue=$tw.language.getString("UnsavedChangesWarning");return event.returnValue;}});
	$tw.hooks.addHook("th-importing-file",function(info){
		if(info===true||!info||!info.file){return info;}
		if(!batch){batch={files:0};$tw.utils.nextTick(function(){batch=null;});}
		var mine=batch,file=info.file,type=ALIASES[info.type]||info.type,dock=!!host()&&wiki.getTiddlerText("$:/config/fileUploads/uploadsEnabled","yes").trim()==="yes";
		mine.files++;
		// The same container. TiddlyDock itself shows such films as MP4.
		if(dock&&type==="video/quicktime"){type="video/mp4";}
		if(type!==info.type){file=new File([file],file.name,{type:type});}
		function read(){wiki.readFileContent(file,type,true,undefined,info.callback);}
		var place=dock&&choose(wiki),media=/^(?:audio|video|image)\/|^application\/pdf$/.test(type);
		if(!place||place.name!=="google-drive"||!media||file.size<INSIDE&&(file.size<75000||!place.accepts(type))){
			if(type===info.type){return info;}
			read();return true;
		}
		// Straight from the device to Drive. The film is never inside the wiki.
		var name=file.name||"fil";waiting.push(name);show();
		turn=turn.then(function(){
			if(!place.accepts(type)){throw problem("Filtypen kan ikke lægges på Drev herfra.","This file type cannot be stored on Drive from here.");}
			var last=0;return exports.send(place.name,file,{title:name,progress:function(done){if(Date.now()-last>500){last=Date.now();part=" · "+Math.floor(done*100)+" %";show();}}});
		}).then(function(r){
			if(r.known){
				// Already here: show it, instead of one more tiddler for the same file
				if(mine.files>1){info.callback([]);}
				new $tw.Story({wiki:wiki}).navigateTiddler(r.known);
				new $tw.utils.Logger("file-uploads").alert(danish(wiki)?"Filen ligger allerede på Drev og i wikien som “"+r.known+"”. Den er ikke lagt op igen.":"The file is already on Drive and in the wiki as “"+r.known+"”. It was not uploaded again.");
				return;
			}
			info.callback([Object.assign({title:name,type:type},r.fields,{text:"",_canonical_uri:r.address})]);
		}).catch(function(e){
			var small=file.size<INSIDE,da=danish(wiki),why=da?e.da:e.en;
			if(small){read();}else if(mine.files>1){info.callback([]);}
			if(e.name==="AbortError"){return;}
			new $tw.utils.Logger("file-uploads").alert(name+": "+(small?(da?"Filen blev ikke lagt på Drev. Den ligger inde i wikien.":"The file was not stored on Drive. It is inside the wiki."):(da?"Filen blev ikke lagt på Drev og er ikke tilføjet. Prøv igen.":"The file was not stored on Drive and is not added. Try again."))+" "+(why||e.message||""));
		}).then(function(){waiting.splice(waiting.indexOf(name),1);part="";show();});
		return true;
	});
}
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
	direct(wiki);
	// Comes before the original's own listener
	$tw.rootWidget.addEventListener("tm-upload-tiddlers",function(){
		manual=true;
		$tw.utils.nextTick(function(){manual=false;});
		if(choose(wiki)){return;}
		new $tw.utils.Logger("file-uploads").alert(danish(wiki)?"Der er ikke valgt et sted at lægge filen. Den ligger stadig inde i wikien.":"No place is chosen for the file. It is still inside the wiki.");
	});
	// A tune from another wiki says where its files were (file-from). They are fetched when the
	// person asks for it, and stored in this wiki's own place.
	var MISSING="$:/temp/huwiki/file-uploads/missing",SAY="$:/temp/huwiki/file-uploads/missing-status",busy=false;
	function missing(){
		var found=[];
		wiki.each(function(t,title){
			var f=t.fields;if(!f["file-from"]||f["draft.of"]||title.indexOf("$:/")===0){return;}
			if(f.text||f._canonical_uri&&new URL(f._canonical_uri,location.href).href===f["file-from"]){$tw.utils.nextTick(function(){wiki.addTiddler(new $tw.Tiddler(wiki.getTiddler(title),{"file-from":undefined}));});return;}
			found.push(title);
		});
		if(found.join("\n")!==wiki.getTiddlerList(MISSING).join("\n")){if(found.length){wiki.addTiddler({title:MISSING,list:found});}else{wiki.deleteTiddler(MISSING);}}
		return found;
	}
	async function get(title){
		var f=wiki.getTiddler(title).fields,address=new URL(f["file-from"]);
		if(!/^https?:$/.test(address.protocol)){throw new Error("address");}
		var r=await fetch(address.href,{credentials:"omit"}),blob=r.ok&&await r.blob();
		if(!blob||!blob.size||/^text\/html/.test(blob.type)){throw new Error("missing");}
		var name=decodeURIComponent(address.pathname.split("/").pop())||title;
		return new File([blob],name,{type:f.type||blob.type});
	}
	$tw.rootWidget.addEventListener("huwiki-fetch-files",function(){
		if(busy){return false;}busy=true;
		var place=exports.places()[0],titles=missing(),da=danish(wiki),failed=[];
		var say=function(text){wiki.addTiddler({title:SAY,text:text});};
		titles.reduce(function(before,title,n){
			return before.then(function(){
				say((da?"Henter ":"Fetching ")+(n+1)+(da?" af ":" of ")+titles.length+" …");
				var file=get(title);file.catch(function(){});
				if(place){return exports.send(place.name,file,{title:title}).then(function(r){return {fields:r.fields,uri:r.address};});}
				// No place: a small file can be kept in the wiki
				return file.then(function(file){
					if(file.size>20*1048576){throw problem("Filen er for stor til at ligge i wikien. Vælg først et sted under File Uploads.","The file is too large to keep in the wiki. First choose a place under File Uploads.");}
					return new Promise(function(ok,bad){var d=new FileReader();d.onload=function(){ok({fields:{},text:String(d.result).split(",")[1]});};d.onerror=bad;d.readAsDataURL(file);});
				});
			}).then(function(r){
				wiki.addTiddler(new $tw.Tiddler(wiki.getTiddler(title),r.fields,{text:r.text||"",_canonical_uri:r.uri,"file-from":undefined},wiki.getModificationFields()));
			}).catch(function(e){if(e.name!=="AbortError"){failed.push(title+(e.da?": "+(da?e.da:e.en):""));}});
		},Promise.resolve()).then(function(){
			busy=false;
			if(failed.length){say((da?"Kunne ikke hentes: ":"Could not be fetched: ")+failed.join(", ")+(da?" Læg selv filen op, eller hent nummeret som fil i den anden wiki.":" Upload the file yourself, or download the tune as a file in the other wiki."));}else{wiki.deleteTiddler(SAY);}
		});
		return false;
	});
	missing();
	$tw.rootWidget.addEventListener("huwiki-download-media",function(event){
		var item=event.param||"";
		require("$:/plugins/huwiki/file-uploads/media-files.js").download(wiki,item).catch(function(){
			new $tw.utils.Logger("file-uploads").alert(danish(wiki)?"Filen kunne ikke hentes: "+item:"The file could not be downloaded: "+item);
		});
		return false;
	});
	// What this browser can do, for the settings page. Nothing here is saved.
	var folder=uploaders().filter(function(m){return m.name==="wiki-folder";})[0];
	var github=uploaders().filter(function(m){return m.name==="github";})[0];
	// The settings of the chosen place are also shown while it is not ready
	function shown(){var name=wiki.getTiddlerText(CONFIG,"").trim();return (!host()&&name)||target(wiki)||"none";}
	function status(){wiki.addTiddler({title:STATUS,dock:host()?"yes":"no",local:local()?"yes":"no",now:(choose(wiki)||{name:"none"}).name,use:shown(),only:(/(^|\.)tiddlyhost\.com$/).test(location.hostname)?"tiddlyhost":"",place:(host()&&host().label&&host().label())||"",folder:folder&&folder.state()!=="off"?"yes":"no",server:folder?folder.server():"no",github:github&&github.state()!=="off"?"yes":"no"});}
	status();if(folder&&folder.server()!=="no"){folder.ask().then(status);}
	// TiddlyDock finds the wiki's own folder a little later
	function named(tries){status();if(host()&&host().label&&!host().label()&&tries){setTimeout(function(){named(tries-1);},2000);}}
	window.addEventListener("tiddlydock-media",function(){named(15);});if(host()){named(15);}
	wiki.addEventListener("change",function(changes){
		if(!busy&&Object.keys(changes).some(function(t){return t.indexOf("$:/")!==0;})){missing();}
		if(changes["$:/status/IsReadOnly"]&&folder&&folder.server()!=="no"){folder.ask().then(status);}
		if(changes[CONFIG]||changes["$:/config/huwiki/file-uploads/google-client-id"]||Object.keys(changes).some(function(t){return t.indexOf("$:/GitHub/")===0;})){var now=github&&github.state()!=="off"?"yes":"no",was=(wiki.getTiddler(STATUS)||{fields:{}}).fields;if(was.github!==now||was.use!==shown()||was.now!==(choose(wiki)||{name:"none"}).name){status();}}});
};
})();
