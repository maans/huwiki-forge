/*\
title: $:/plugins/huwiki/story-studio/interop.js
type: application/javascript
module-type: library
\*/
"use strict";

var model=require("$:/plugins/huwiki/story-studio/model.js");
var own=function(o,k) { return Object.prototype.hasOwnProperty.call(o,k); };
var TEMPLATE_MARKER="__FORGE_TWINE_STORY_DATA__";
function html(value) { return String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"); }
function literal(value) { return JSON.stringify(value).replace(/</g,"\\u003c").replace(/>/g,"\\u003e").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029"); }
function trimBlank(text) { return String(text).replace(/(?:\n[\t ]*)+$/,""); }
function decodeHeaderPart(raw) { return raw.replace(/\\(.)/g,"$1"); }
function encodeHeaderPart(raw) { return String(raw).replace(/[\\\[\]{}]/g,"\\$&"); }
function header(line,lineNumber) {
  var input=line.slice(2).trim(),i=0,name="",tags=[],metadata={};
  while(i<input.length) {
    var c=input[i];
    if(c === "\\") { if(i+1 === input.length) throw new Error("Unfinished escape on line "+lineNumber); name+=input[i+1]; i+=2; continue; }
    if(c === "[" || c === "{") break;
    if(c === "]" || c === "}") throw new Error("Unescaped header character on line "+lineNumber);
    name+=c;i++;
  }
  name=name.trim(); if(!name) throw new Error("Missing passage name on line "+lineNumber);
  if(input[i] === "[") {
    i++; var raw="",closed=false;
    while(i<input.length) {
      if(input[i] === "\\") { if(i+1 === input.length) throw new Error("Unfinished tag escape on line "+lineNumber); raw+=input.slice(i,i+2);i+=2;continue; }
      if(input[i] === "]") { closed=true;i++;break; }
      raw+=input[i++];
    }
    if(!closed) throw new Error("Unclosed tags on line "+lineNumber);
    tags=raw.trim()?raw.trim().split(/\s+/).map(decodeHeaderPart):[];
    while(/\s/.test(input[i] || "") && i<input.length) i++;
  }
  if(i<input.length) {
    try { metadata=JSON.parse(input.slice(i)); } catch(e) { throw new Error("Invalid passage metadata on line "+lineNumber+": "+e.message); }
    if(!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw new Error("Passage metadata must be an object on line "+lineNumber);
    metadata=model.copy(metadata);
  }
  return {name:name,tags:tags,metadata:metadata,text:""};
}
function parsePassages(text) {
  if(typeof text !== "string") throw new Error("Expected a Twee text file");
  var lines=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").split("\n"),out=[],current=null,body=[];
  function flush() { if(current) { current.text=trimBlank(body.join("\n"));out.push(current); } }
  lines.forEach(function(line,index) {
    if(line.slice(0,2) === "::") { flush();current=header(line,index+1);body=[]; }
    else if(current) body.push(line);
    else if(line.trim()) throw new Error("Twee content must start with a :: passage header (line "+(index+1)+")");
  });
  flush();
  if(!out.length) throw new Error("No Twee passages were found");
  var names=Object.create(null);
  out.forEach(function(p) { if(own(names,p.name)) throw new Error("Duplicate passage name: "+p.name); names[p.name]=true; });
  return out;
}
function coords(value) {
  var m=/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(String(value || ""));
  return m ? [+m[1],+m[2]] : [0,0];
}
function sourceFingerprint(r) {
  var value=JSON.stringify({name:r.name,format:r.format,formatVersion:r.formatVersion,startName:r.startName,passages:r.passages.map(function(p) { return {name:p.name,text:trimBlank(p.text),tags:p.tags,metadata:p.metadata || {}}; }),script:trimBlank(r.script),stylesheet:trimBlank(r.stylesheet)});
  // This detects external edits, not authenticity. The snapshot is still validated.
  var hash=2166136261;
  for(var i=0;i<value.length;i++) { hash^=value.charCodeAt(i);hash=Math.imul(hash,16777619); }
  return (hash>>>0).toString(16)+":"+value.length;
}
function sourceProject(r) {
  var warnings=[],snapshot=r.data.forgeStory;
  if(snapshot && snapshot.schema === "forge-story-bridge-1" && snapshot.fingerprint === sourceFingerprint(r)) {
    var restored=model.normalize(snapshot.project);
    if(restored.mode !== "forge") throw new Error("Invalid Forge story snapshot");
    return {project:restored,warnings:[]};
  }
  if(snapshot) warnings.push("The story was changed outside Forge; its current Twine source was imported instead of an older Forge snapshot.");
  if(own(r.data,"forge-language") && typeof r.data["forge-language"] !== "string") throw new Error("StoryData.forge-language must be text");
  var project=model.newProject(r.name || "Imported story",r.data["forge-language"] || "en"),names=Object.create(null);
  project.mode="twine"; project.format=r.format || "SugarCube"; project.formatVersion=r.formatVersion || "";
  project.passages=r.passages.map(function(source) {
    var p=model.newPassage(source.name),xy=coords(source.metadata && source.metadata.position);
    p.text=source.text;p.tags=source.tags.slice();p.x=xy[0];p.y=xy[1];p.metadata=model.copy(source.metadata || {});
    names[p.name]=p.id;return p;
  });
  if(!project.passages.length) throw new Error("The imported story contains no playable passages");
  project.start=own(names,r.startName)?names[r.startName]:"missing:"+r.startName;
  project.script=r.script;project.stylesheet=r.stylesheet;
  project.metadata={ifid:r.ifid || model.uid().toUpperCase(),storyData:model.copy(r.data),scriptPassages:model.copy(r.scriptPassages || []),stylesheetPassages:model.copy(r.stylesheetPassages || []),tagColors:model.copy(r.tagColors || {}),zoom:r.zoom || 1};
  delete project.metadata.storyData.forgeStory;
  if(["SugarCube","Harlowe","Chapbook","Snowman"].indexOf(project.format) === -1) warnings.push("The original story format is preserved: "+project.format+". Playing it requires its original HTML runtime or a matching installed format.");
  if(!r.format) warnings.push("No story format was specified. SugarCube is used until a format is chosen.");
  var errors=model.validate(project).filter(function(i) { return i.level === "error"; });
  if(errors.length) throw new Error(errors.map(function(i) { return i.message; }).join(" "));
  return {project:project,warnings:warnings};
}
function parseTwee(text) {
  var all=parsePassages(text),data={},name="Imported story",script=[],style=[],passages=[];
  all.forEach(function(p) {
    if(p.name === "StoryTitle") name=p.text.trim();
    else if(p.name === "StoryData") {
      try { data=JSON.parse(p.text); } catch(e) { throw new Error("Invalid StoryData JSON: "+e.message); }
      if(!data || typeof data !== "object" || Array.isArray(data)) throw new Error("StoryData must contain an object");
      data=model.copy(data);
      ["ifid","format","format-version","start"].forEach(function(k) { if(own(data,k) && typeof data[k] !== "string") throw new Error("StoryData."+k+" must be text"); });
      if(own(data,"zoom") && (typeof data.zoom !== "number" || !Number.isFinite(data.zoom))) throw new Error("StoryData.zoom must be a number");
      if(own(data,"tag-colors") && (!data["tag-colors"] || typeof data["tag-colors"] !== "object" || Array.isArray(data["tag-colors"]))) throw new Error("StoryData.tag-colors must be an object");
    } else if(p.tags.indexOf("script") !== -1 && p.tags.indexOf("stylesheet") !== -1) throw new Error("A passage cannot be both JavaScript and CSS: "+p.name);
    else if(p.tags.indexOf("script") !== -1) script.push(p);
    else if(p.tags.indexOf("stylesheet") !== -1) style.push(p);
    else passages.push(p);
  });
  if(!passages.length) throw new Error("The Twee file has no playable passages");
  var start=typeof data.start === "string"?data.start:passages.some(function(p) { return p.name === "Start"; })?"Start":passages[0].name;
  return sourceProject({name:name,data:data,ifid:data.ifid,format:typeof data.format === "string"?data.format:"",formatVersion:typeof data["format-version"] === "string"?data["format-version"]:"",startName:start,passages:passages,script:script.map(function(p) { return p.text; }).join("\n\n"),stylesheet:style.map(function(p) { return p.text; }).join("\n\n"),scriptPassages:script,stylesheetPassages:style,tagColors:data["tag-colors"] || {},zoom:data.zoom || 1});
}
function tagEnd(text,index) {
  var quote="";
  for(var i=index;i<text.length;i++) {
    var c=text[i];
    if(quote) { if(c === quote) quote=""; }
    else if(c === "'" || c === '"') quote=c;
    else if(c === ">") return i+1;
  }
  throw new Error("Unclosed HTML tag");
}
function locateStoryData(text) {
  var cursor=0,start=-1,spans=[];
  while(cursor<text.length) {
    var index=text.indexOf("<",cursor);if(index === -1) break;
    if(text.slice(index,index+4) === "<!--") { var endComment=text.indexOf("-->",index+4); if(endComment === -1) throw new Error("Unclosed HTML comment");cursor=endComment+3;continue; }
    var match=/^<\s*(\/?)([a-z][\w:-]*)\b/i.exec(text.slice(index));
    if(!match) { cursor=index+1;continue; }
    var end=tagEnd(text,index+match[0].length),name=match[2].toLowerCase(),closing=!!match[1];
    if(name === "tw-storydata") {
      if(!closing) { if(start !== -1) throw new Error("Nested Twine story data");start=index; }
      else if(start !== -1) { spans.push({start:start,end:end,html:text.slice(start,end)});start=-1; }
    }
    if(!closing && (name === "script" || name === "style")) {
      var close=new RegExp("<\\/\\s*"+name+"\\s*>","ig");close.lastIndex=end;var closeMatch=close.exec(text);
      if(!closeMatch) throw new Error("Unclosed HTML "+name+" element");cursor=close.lastIndex;
    } else cursor=end;
  }
  if(start !== -1) throw new Error("Unclosed Twine story data");
  if(spans.length !== 1) throw new Error(spans.length?"Import one Twine story at a time; this file contains multiple stories.":"No Twine 2 story data was found in the HTML file.");
  return spans[0];
}
function escapedRaw(text,tag) { return text.replace(new RegExp("<\\/"+tag,"ig"),function(m) { return "<\\/"+m.slice(2); }); }
function nativeDataBlock(text) {
  var cursor=0;
  while(cursor<text.length) {
    var index=text.indexOf("<",cursor);if(index === -1) return null;
    if(text.slice(index,index+4) === "<!--") { var endComment=text.indexOf("-->",index+4);if(endComment === -1) return null;cursor=endComment+3;continue; }
    var match=/^<\s*(\/?)([a-z][\w:-]*)\b/i.exec(text.slice(index));
    if(!match) { cursor=index+1;continue; }
    var end=tagEnd(text,index+match[0].length),name=match[2].toLowerCase();
    if(!match[1] && (name === "script" || name === "style")) {
      var close=new RegExp("<\\/\\s*"+name+"\\s*>","ig");close.lastIndex=end;
      if(!close.exec(text)) return null;
      if(name === "script" && /\bid\s*=\s*(?:"forge-story-data"|'forge-story-data')/i.test(text.slice(index,end))) return text.slice(index,close.lastIndex);
      cursor=close.lastIndex;
    } else cursor=end;
  }
  return null;
}
function readRaw(node,tag) {
  var text=node.textContent || "",original=node.getAttribute("data-forge-original");
  return original !== null && escapedRaw(original,tag) === text ? original : text;
}
function parseTwineHtml(text,DOMParserClass) {
  if(typeof text !== "string") throw new Error("Expected an HTML file");
  var Parser=DOMParserClass || (typeof DOMParser !== "undefined"?DOMParser:null);
  if(!Parser) throw new Error("HTML import requires the browser's DOMParser");
  var nativeBlock=nativeDataBlock(text);
  if(nativeBlock) {
    var nativeDoc=new Parser().parseFromString(nativeBlock,"text/html"),nativeNode=nativeDoc.querySelector('script#forge-story-data[type="application/json"]');
    if(nativeNode) return {project:model.normalize(JSON.parse(nativeNode.textContent)),warnings:[]};
  }
  var span=locateStoryData(text),doc=new Parser().parseFromString(span.html,"text/html"),nodes=doc.querySelectorAll("tw-storydata");
  if(nodes.length !== 1) throw new Error("Expected exactly one Twine story");
  var story=nodes[0],passages=[],ids=Object.create(null),names=Object.create(null),data={},scripts=[],styles=[],colors={};
  Array.prototype.forEach.call(story.querySelectorAll("tw-passagedata"),function(n) {
    var name=n.getAttribute("name"),pid=n.getAttribute("pid"),meta={};
    if(name === null || !pid || own(ids,pid) || own(names,name)) throw new Error("Twine passage names and IDs must be present and unique");
    if(n.hasAttribute("position")) meta.position=n.getAttribute("position");
    if(n.hasAttribute("size")) meta.size=n.getAttribute("size");
    var custom=n.getAttribute("data-forge-passage-metadata");
    if(custom) { var customData=model.copy(JSON.parse(custom));if(!customData || typeof customData !== "object" || Array.isArray(customData)) throw new Error("Invalid passage metadata");meta=Object.assign(customData,meta); }
    ids[pid]=name;names[name]=true;
    passages.push({name:name,text:n.textContent || "",tags:(n.getAttribute("tags") || "").trim().split(/\s+/).filter(Boolean),metadata:meta});
  });
  Array.prototype.forEach.call(story.querySelectorAll('script[type="text/twine-javascript"]'),function(n) { scripts.push(readRaw(n,"script")); });
  Array.prototype.forEach.call(story.querySelectorAll('style[type="text/twine-css"]'),function(n) { styles.push(readRaw(n,"style")); });
  Array.prototype.forEach.call(story.querySelectorAll("tw-tag"),function(n) { var name=n.getAttribute("name");if(name !== null) { var one={};Object.defineProperty(one,name,{value:n.getAttribute("color") || "",enumerable:true});model.copy(one);colors[name]=one[name]; } });
  var extra=story.getAttribute("data-forge-storydata");
  if(extra) { data=model.copy(JSON.parse(extra));if(!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid story metadata"); }
  var startPid=story.getAttribute("startnode"),format=story.getAttribute("format") || "",version=story.getAttribute("format-version") || "";
  if(!own(ids,startPid)) throw new Error("The Twine story's starting passage is missing");
  data.ifid=story.getAttribute("ifid") || model.uid().toUpperCase();data.format=format;data["format-version"]=version;data.start=ids[startPid];
  var result=sourceProject({name:story.getAttribute("name") || "Imported story",data:data,ifid:data.ifid,format:format,formatVersion:version,startName:data.start,passages:passages,script:scripts.join("\n\n"),stylesheet:styles.join("\n\n"),tagColors:colors,zoom:Number(story.getAttribute("zoom")) || 1});
  if(result.project.mode === "twine") {
    if(text.indexOf(TEMPLATE_MARKER) !== -1) throw new Error("The imported HTML contains a reserved Forge template marker");
    result.project.metadata.htmlTemplate=text.slice(0,span.start)+TEMPLATE_MARKER+text.slice(span.end);
  }
  return result;
}
function inlineProse(text) {
  // Escape before formatting. Brackets remain literal prose in native stories.
  return html(text).replace(/\[/g,"&#91;").replace(/\]/g,"&#93;").replace(/\*\*([^*\n]+)\*\*/g,"<strong>$1</strong>").replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g,"$1<em>$2</em>");
}
function proseHtml(text) {
  var out=[],paragraph=[];
  function flush() { if(paragraph.length) { out.push("<p>"+paragraph.map(inlineProse).join("<br>")+"</p>");paragraph=[]; } }
  String(text || "").replace(/\r\n?/g,"\n").split("\n").forEach(function(line) {
    var heading=/^(#{1,3})\s+(.+)$/.exec(line);
    if(heading) { flush();var level=heading[1].length+1;out.push("<h"+level+">"+inlineProse(heading[2])+"</h"+level+">"); }
    else if(!line.trim()) flush();else paragraph.push(line);
  });flush();return out.join("\n");
}
function nativePassageBody(project,scene,nameMap) {
  var out=["<h1>"+html(scene.name).replace(/\[/g,"&#91;").replace(/\]/g,"&#93;")+"</h1>"];
  if(scene.image) out.push('<img src="'+html(scene.image)+'" alt="'+html(scene.name)+'" style="max-width:100%;height:auto">');
  if(scene.source && !scene.mediaHtml) throw new Error("Prepare the linked scene before exporting it to Twine: "+scene.name);
  if(scene.mediaHtml) out.push('<iframe title="'+html(scene.name)+'" sandbox="allow-scripts allow-presentation" srcdoc="'+html(scene.mediaHtml).replace(/\r/g,"&#13;").replace(/\n/g,"&#10;")+'" style="width:100%;height:65vh;border:0"></iframe>');
  out.push(proseHtml(scene.text));
  // SugarCube's HTML verbatim block prevents its WikiText parser from
  // reinterpreting native prose (variables, //italics//, templates, etc.).
  out=["<html>"+out.filter(Boolean).join("\n")+"</html>"];
  (scene.ending?[]:scene.choices).forEach(function(c) {
    var condition=c.condition,operators={eq:"===",neq:"!==",gt:">",gte:">=",lt:"<",lte:"<="};
    if(condition) out.push("<<if $forgeState["+literal(condition.variable)+"] "+operators[condition.operator]+" "+literal(condition.value)+">>");
    out.push("<p><<link "+literal("<html>"+html(c.label)+"</html>")+" "+literal(nameMap[c.target])+">>");
    c.effects.forEach(function(e) { var variable="$forgeState["+literal(e.variable)+"]";out.push("<<set "+variable+" = "+(e.operator === "add"?variable+" + ":"")+literal(e.value)+">>"); });
    out.push("<</link>></p>");if(condition) out.push("<</if>>");
  });
  return trimBlank(out.filter(Boolean).join("\n"));
}
function assertPublishable(p) {
  var errors=model.validate(p).filter(function(i) { return i.level === "error"; });
  if(errors.length) throw new Error(errors.map(function(i) { return i.message; }).join(" "));
}
function nativeSnapshot(p,ifid) {
  return {schema:"forge-story-1",id:p.id,title:p.title,author:p.author,description:p.description,language:p.language,mode:"forge",format:"Forge",formatVersion:p.formatVersion,start:p.start,variables:model.copy(p.variables),notes:"",script:"",stylesheet:"",metadata:{ifid:ifid},passages:p.passages.map(function(s) {
    var out={id:s.id,name:s.name,text:s.text,tags:s.tags.slice(),x:s.x,y:s.y,ending:s.ending,image:s.image,choices:s.choices.map(function(c) {
      var condition=c.condition?{variable:c.condition.variable,operator:c.condition.operator,value:c.condition.value}:null;
      return {id:c.id,label:c.label,target:c.target,condition:condition,effects:c.effects.map(function(e) { return {variable:e.variable,operator:e.operator,value:e.value}; })};
    })};
    if(s.mediaHtml) out.mediaHtml=s.mediaHtml;
    return out;
  })};
}
function representation(value) {
  var p=model.normalize(value);assertPublishable(p);
  var native=p.mode === "forge",data=native?{}:model.copy(p.metadata.storyData || {}),names=Object.create(null),passages=[];
  delete data.forgeStory;delete data.htmlTemplate;
  p.passages.forEach(function(s) { names[s.id]=native?"Scene: "+s.name:s.name; });
  if(native) {
    passages.push({name:"StoryInit",tags:[],metadata:{},text:"<<set $forgeState = "+literal(p.variables)+">>"});
    passages.push({name:"StoryDisplayTitle",tags:[],metadata:{},text:"<html>"+html(p.title)+"</html>"});
  }
  p.passages.forEach(function(s) {
    var metadata=native?{}:model.copy(s.metadata || {});metadata.position=s.x+","+s.y;
    passages.push({name:names[s.id],tags:native?s.tags.map(function(tag) { return "forge:"+encodeURIComponent(tag); }):s.tags.slice(),metadata:metadata,text:native?nativePassageBody(p,s,names):s.text});
  });
  var r={name:p.title,ifid:typeof p.metadata.ifid === "string" && p.metadata.ifid?p.metadata.ifid:model.uid().toUpperCase(),format:native?"SugarCube":p.format,formatVersion:native?"2.37.3":p.formatVersion,startName:names[p.start],passages:passages,script:native?"":p.script,stylesheet:native?"":p.stylesheet,data:data,tagColors:native?{}:model.copy(p.metadata.tagColors || {}),zoom:p.metadata.zoom || 1,scriptPassages:native?[]:p.metadata.scriptPassages || [],stylesheetPassages:native?[]:p.metadata.stylesheetPassages || []};
  data.ifid=r.ifid;data.format=r.format;data["format-version"]=r.formatVersion;data.start=r.startName;data["tag-colors"]=r.tagColors;data.zoom=r.zoom;
  // An optional Forge extension; other Twine editors can ignore it.
  data["forge-language"]=p.language;
  if(native) {
    // Published story sources carry narrative data, never private author notes.
    var snapshot=nativeSnapshot(p,r.ifid);
    data.forgeStory={schema:"forge-story-bridge-1",fingerprint:sourceFingerprint(r),project:snapshot};
  }
  return r;
}
function tweeHeader(p) {
  if(/[\r\n]/.test(p.name)) throw new Error("Twee passage names cannot contain line breaks");
  var name=":: "+encodeHeaderPart(p.name);
  if(p.tags.length) {
    if(p.tags.some(function(t) { return !t || /\s/.test(t); })) throw new Error("Twee tags cannot contain spaces");
    name+=" ["+p.tags.map(encodeHeaderPart).join(" ")+"]";
  }
  if(p.metadata && Object.keys(p.metadata).length) name+=" "+JSON.stringify(p.metadata);
  return name;
}
function specialPassages(r,kind,used) {
  var original=kind === "script"?r.scriptPassages:r.stylesheetPassages,text=kind === "script"?r.script:r.stylesheet;
  if(original.length && original.map(function(p) { return p.text; }).join("\n\n") === text) return model.copy(original);
  if(!text) return [];
  var name=kind === "script"?"Story JavaScript":"Story Stylesheet",base=name,n=2;
  while(used.indexOf(name) !== -1) name=base+" "+n++;
  used.push(name);return [{name:name,text:text,tags:[kind],metadata:{}}];
}
function exportTwee(project) {
  var r=representation(project),used=r.passages.map(function(p) { return p.name; }).concat(["StoryTitle","StoryData"]);
  if(r.passages.some(function(p) { return p.name === "StoryTitle" || p.name === "StoryData"; })) throw new Error("StoryTitle and StoryData are reserved Twee passage names");
  var passages=[{name:"StoryTitle",tags:[],metadata:{},text:r.name},{name:"StoryData",tags:[],metadata:{},text:JSON.stringify(r.data,null,2)}].concat(r.passages,specialPassages(r,"script",used),specialPassages(r,"stylesheet",used));
  return passages.map(function(p) { if(/(^|\n)::/.test(p.text)) throw new Error("A Twee passage body cannot contain a line beginning with :: ("+p.name+")");return tweeHeader(p)+"\n"+trimBlank(p.text); }).join("\n\n")+"\n";
}
function rawElement(tag,type,text) {
  var escaped=escapedRaw(text,tag),attr=escaped === text?"":' data-forge-original="'+html(text)+'"';
  return "<"+tag+' type="'+type+'"'+attr+">"+escaped+"</"+tag+">";
}
function exportTwineData(project) {
  var r=representation(project),start=r.passages.findIndex(function(p) { return p.name === r.startName; })+1;
  var out=['<tw-storydata name="'+html(r.name)+'" startnode="'+start+'" creator="Forge Story Studio" creator-version="0.1.0" ifid="'+html(r.ifid)+'" format="'+html(r.format)+'" format-version="'+html(r.formatVersion)+'" zoom="'+html(r.zoom)+'" options="" data-forge-storydata="'+html(JSON.stringify(r.data))+'" hidden>'];
  out.push(rawElement("style","text/twine-css",r.stylesheet));out.push(rawElement("script","text/twine-javascript",r.script));
  Object.keys(r.tagColors).forEach(function(tag) { out.push('<tw-tag name="'+html(tag)+'" color="'+html(r.tagColors[tag])+'"></tw-tag>'); });
  r.passages.forEach(function(p,index) {
    var metadata=p.metadata || {},attrs=' pid="'+(index+1)+'" name="'+html(p.name)+'" tags="'+html(p.tags.join(" "))+'"';
    if(metadata.position) attrs+=' position="'+html(metadata.position)+'"';
    if(metadata.size) attrs+=' size="'+html(metadata.size)+'"';
    attrs+=' data-forge-passage-metadata="'+html(JSON.stringify(metadata))+'"';
    out.push("<tw-passagedata"+attrs+">"+html(p.text)+"</tw-passagedata>");
  });out.push("</tw-storydata>");return out.join("\n");
}
exports.TEMPLATE_MARKER=TEMPLATE_MARKER;
exports.parseTwee=parseTwee;
exports.parseTwineHtml=parseTwineHtml;
exports.exportTwee=exportTwee;
exports.exportTwineData=exportTwineData;
exports.proseHtml=proseHtml;
exports.representation=representation;
exports.locateStoryData=locateStoryData;
exports.htmlEscape=html;
