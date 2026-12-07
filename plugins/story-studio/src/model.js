/*\
title: $:/plugins/huwiki/story-studio/model.js
type: application/javascript
module-type: library
\*/
"use strict";

var SCHEMA = "forge-story-1", BAD_KEYS = ["__proto__", "prototype", "constructor"];
var own = function(o,k) { return Object.prototype.hasOwnProperty.call(o,k); };
function uid() {
  if(typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,function(c) {
    var r = Math.random()*16|0; return (c === "x" ? r : (r&3)|8).toString(16);
  });
}
function copy(value,path,seen) {
  path = path || "project"; seen = seen || [];
  if(value === null || typeof value === "string" || typeof value === "boolean") return value;
  if(typeof value === "number" && Number.isFinite(value)) return value;
  if(!value || typeof value !== "object") throw new Error("Invalid JSON value at " + path);
  if(seen.indexOf(value) !== -1) throw new Error("Circular data at " + path);
  seen.push(value);
  var out = Array.isArray(value) ? [] : {};
  Object.keys(value).forEach(function(k) {
    if(BAD_KEYS.indexOf(k) !== -1) throw new Error("Reserved key at " + path + "." + k);
    out[k] = copy(value[k],path+"."+k,seen);
  });
  seen.pop(); return out;
}
function str(o,k,fallback) {
  if(!own(o,k)) { o[k]=fallback; return; }
  if(typeof o[k] !== "string") throw new Error(k + " must be text");
}
function array(o,k) {
  if(!own(o,k)) o[k]=[];
  if(!Array.isArray(o[k])) throw new Error(k + " must be an array");
}
function object(o,k) {
  if(!own(o,k)) o[k]={};
  if(!o[k] || typeof o[k] !== "object" || Array.isArray(o[k])) throw new Error(k+" must be an object");
}
function scalar(value,label) {
  if(typeof value !== "boolean" && typeof value !== "string" && !(typeof value === "number" && Number.isFinite(value))) throw new Error(label+" must be text, a number, or true/false");
}
function newPassage(name) {
  return {id:uid(),name:name || "Scene",text:"",tags:[],x:0,y:0,ending:false,image:"",choices:[]};
}
function newProject(title,language) {
  language = language || "da";
  var da = /^da(?:-|$)/i.test(language), p = newPassage(da ? "Begyndelsen" : "Beginning");
  return {schema:SCHEMA,id:uid(),title:title || (da ? "Min historie" : "My story"),author:"",description:"",language:language,mode:"forge",format:"Forge",formatVersion:"1.0.0",start:p.id,variables:{},passages:[p],notes:"",stylesheet:"",script:"",metadata:{ifid:uid().toUpperCase()}};
}
function normalize(value) {
  if(!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected a story project");
  var p = copy(value);
  if(p.schema !== SCHEMA) throw new Error("Unsupported story project schema");
  ["id","title","author","description","language","mode","format","formatVersion","start","notes","stylesheet","script"].forEach(function(k) {
    str(p,k,k === "language" ? "da" : k === "mode" ? "forge" : k === "format" ? "Forge" : "");
  });
  if(!p.id) throw new Error("Story ID is missing");
  // The story's language is independent of the editor's Danish/English UI.
  if(!/^(?:[a-z]{2,8}|[ix])(?:-[a-z0-9]{1,8})*$/i.test(p.language)) throw new Error("Invalid story language tag");
  if(["forge","twine"].indexOf(p.mode) === -1) throw new Error("Unsupported story mode");
  object(p,"metadata"); object(p,"variables"); array(p,"passages");
  Object.keys(p.variables).forEach(function(k) { if(!k.trim()) throw new Error("Variable names cannot be empty"); scalar(p.variables[k],"Variable "+k); });
  p.passages.forEach(function(s) {
    if(!s || typeof s !== "object" || Array.isArray(s)) throw new Error("Invalid scene");
    ["id","name","text","image"].forEach(function(k) { str(s,k,""); });
    if(!s.id) throw new Error("Scene ID is missing");
    array(s,"tags"); array(s,"choices");
    s.tags.forEach(function(t) { if(typeof t !== "string") throw new Error("Scene tags must be text"); });
    ["x","y"].forEach(function(k) { if(!own(s,k)) s[k]=0; if(typeof s[k] !== "number" || !Number.isFinite(s[k])) throw new Error("Scene position must be finite"); });
    if(!own(s,"ending")) s.ending=false;
    if(typeof s.ending !== "boolean") throw new Error("ending must be true/false");
    if(own(s,"mediaHtml") && typeof s.mediaHtml !== "string") throw new Error("mediaHtml must be text");
    if(own(s,"source") && s.source !== null) {
      if(!s.source || typeof s.source !== "object" || Array.isArray(s.source) || ["tiddler","slideshow","animus"].indexOf(s.source.type) === -1 || typeof s.source.title !== "string") throw new Error("Invalid scene source");
    }
    s.choices.forEach(function(c) {
      if(!c || typeof c !== "object" || Array.isArray(c)) throw new Error("Invalid choice");
      ["id","label","target"].forEach(function(k) { str(c,k,""); });
      array(c,"effects");
      if(!own(c,"condition")) c.condition=null;
      if(c.condition !== null) {
        if(!c.condition || typeof c.condition !== "object" || Array.isArray(c.condition)) throw new Error("Invalid condition");
        str(c.condition,"variable",""); str(c.condition,"operator","eq");
        if(["eq","neq","gt","gte","lt","lte"].indexOf(c.condition.operator) === -1) throw new Error("Unknown condition operator");
        scalar(c.condition.value,"Condition value");
      }
      c.effects.forEach(function(e) {
        if(!e || typeof e !== "object" || Array.isArray(e)) throw new Error("Invalid effect");
        str(e,"variable",""); str(e,"operator","set");
        if(["set","add"].indexOf(e.operator) === -1) throw new Error("Unknown effect operator");
        scalar(e.value,"Effect value");
      });
    });
  });
  return p;
}
function extractLinks(text) {
  var links=[],re=/\[\[([\s\S]*?)\]\]/g,m;
  while((m=re.exec(String(text || "")))) {
    var content=m[1].split("][")[0],label=content,target=content,index=content.indexOf("->");
    if(index !== -1) { label=content.slice(0,index); target=content.slice(index+2); }
    else if((index=content.indexOf("<-")) !== -1) { target=content.slice(0,index); label=content.slice(index+2); }
    else if((index=content.indexOf("|")) !== -1) { label=content.slice(0,index); target=content.slice(index+1); }
    target=target.trim(); label=label.trim();
    // Computed destinations belong to the imported format's runtime.
    if(!target || /^[\$_]/.test(target) || /[\[\]\n]/.test(target)) continue;
    links.push({label:label || target,target:target});
  }
  return links;
}
function isRemoteImageUrl(value) {
  // Direct HTTPS image addresses are kept as links, not fetched into the wiki.
  // Reject schemes and URL syntax that could be interpreted as active content.
  return typeof value === "string" && value.length <= 4096 &&
    /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?::\d{1,5})?(?:[/?#][^\s<>"'`\\]*)?$/i.test(value);
}
function validate(value) {
  var issues=[],p;
  function add(level,code,message,id) { var item={level:level,code:code,message:message}; if(id) item.passageId=id; issues.push(item); }
  try { p=normalize(value); } catch(e) { add("error","schema",e.message); return issues; }
  if(!p.title.trim()) add("error","title","Give the story a title.");
  if(!p.passages.length) add("error","empty","Add a scene to the story.");
  var ids=Object.create(null),names=Object.create(null),hasEnding=false;
  p.passages.forEach(function(s) {
    if(own(ids,s.id)) add("error","duplicate-id","Scene IDs must be unique.",s.id);
    ids[s.id]=s;
    if(!s.name.trim()) add("error","scene-name","Give every scene a name.",s.id);
    if(own(names,s.name)) add("error","duplicate-name","Scene names must be unique: "+s.name,s.id);
    names[s.name]=s.id;
    if(s.ending || !s.choices.length) hasEnding=true;
  });
  if(!own(ids,p.start)) add("error","start","Choose an existing scene as the beginning.");
  p.passages.forEach(function(s) {
    var choiceIds=Object.create(null);
    s.choices.forEach(function(c) {
      if(!c.id || own(choiceIds,c.id)) add("error","choice-id","Choices need unique IDs within a scene.",s.id);
      choiceIds[c.id]=true;
      if(!c.label.trim()) add("error","choice-label","Write a label for every choice.",s.id);
      if(!own(ids,c.target)) add("error","target","A choice has no existing destination: "+c.label,s.id);
      if(c.condition) {
        if(!own(p.variables,c.condition.variable)) add("error","condition-variable","Unknown variable: "+c.condition.variable,s.id);
        else if(typeof c.condition.value !== typeof p.variables[c.condition.variable]) add("error","condition-type","Condition value has the wrong type: "+c.condition.variable,s.id);
        if(["gt","gte","lt","lte"].indexOf(c.condition.operator) !== -1 && typeof c.condition.value !== "number") add("error","condition-number","Numeric comparison requires a number.",s.id);
      }
      c.effects.forEach(function(e) {
        if(!own(p.variables,e.variable)) add("error","effect-variable","Unknown variable: "+e.variable,s.id);
        else if(typeof e.value !== typeof p.variables[e.variable]) add("error","effect-type","Effect value has the wrong type: "+e.variable,s.id);
        if(e.operator === "add" && (typeof e.value !== "number" || typeof p.variables[e.variable] !== "number")) add("error","effect-number","Adding requires a numeric variable and value.",s.id);
      });
    });
    if(p.mode === "twine") extractLinks(s.text).forEach(function(l) {
      if(!own(names,l.target)) add("warning","twine-link","A static link points to a missing passage: "+l.target,s.id);
    });
    if(p.mode === "forge" && s.image && !/^data:image\/(?:png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/=\r\n]+$/.test(s.image) && !isRemoteImageUrl(s.image)) add("error","image","Use an embedded image or a direct HTTPS image URL.",s.id);
    if(s.ending && s.choices.length) add("warning","ending-choices","This ending also has choices.",s.id);
  });
  if(p.mode === "forge") {
    var reached=Object.create(null),todo=own(ids,p.start)?[p.start]:[];
    while(todo.length) { var id=todo.pop(); if(reached[id]) continue; reached[id]=true; (ids[id].choices || []).forEach(function(c) { if(own(ids,c.target)) todo.push(c.target); }); }
    p.passages.forEach(function(s) { if(!reached[s.id]) add("warning","unreachable","This scene cannot be reached from the beginning.",s.id); });
    if(!hasEnding && p.passages.length) add("warning","no-ending","Every scene has choices; consider adding an ending.");
  }
  return issues;
}
function storyTitle(id) { return "Story/"+encodeURIComponent(id); }
function sceneTitle(projectId,sceneId) { return storyTitle(projectId)+"/Scene/"+encodeURIComponent(sceneId); }
function toTiddlers(value) {
  var p=normalize(value),head=copy(p),order=p.passages.map(function(s) { return s.id; });
  delete head.passages;
  var result=[{title:storyTitle(p.id),caption:p.title,type:"application/json",tags:"ForgeStory", "forge-story-id":p.id,"forge-story-role":"story","forge-passage-order":JSON.stringify(order),text:JSON.stringify(head,null,2)}];
  var names=Object.create(null); p.passages.forEach(function(s) { names[s.name]=s.id; });
  p.passages.forEach(function(s) {
    var data=copy(s); delete data.text;
    var destinations=s.choices.map(function(c) { return c.target; });
    if(p.mode === "twine") extractLinks(s.text).forEach(function(l) { if(own(names,l.target)) destinations.push(names[l.target]); });
    result.push({title:sceneTitle(p.id,s.id),caption:s.name,type:"text/plain",tags:"ForgeStory/Scene", "forge-story-id":p.id,"forge-story-role":"scene","forge-passage-id":s.id,"forge-scene-data":JSON.stringify(data),"story-next":Array.from(new Set(destinations.filter(Boolean))).map(function(id) { return sceneTitle(p.id,id); }).join(" "),text:s.text});
  });
  return result;
}
function fields(t) { return t && (t.fields || t); }
function each(wiki,callback) {
  if(typeof wiki.each === "function") wiki.each(function(t,title) { callback(fields(t),title || fields(t).title); });
  else if(typeof wiki.allTitles === "function") wiki.allTitles().forEach(function(title) { callback(fields(wiki.getTiddler(title)),title); });
  else throw new Error("A TiddlyWiki store is required");
}
function listStories(wiki) {
  var result=[];
  each(wiki,function(t,title) {
    if(t && t["forge-story-role"] === "story" && t["forge-story-id"] && title === storyTitle(t["forge-story-id"])) result.push({title:title,id:t["forge-story-id"],name:t.caption || t["forge-story-id"]});
  });
  return result.sort(function(a,b) { return a.name.localeCompare(b.name); });
}
function fromWiki(wiki,title) {
  var t=fields(wiki.getTiddler(title));
  if(!t || t["forge-story-role"] !== "story") throw new Error("Story not found: "+title);
  var p=JSON.parse(t.text),order=JSON.parse(t["forge-passage-order"] || "[]");
  if(title !== storyTitle(p.id) || t["forge-story-id"] !== p.id || !Array.isArray(order)) throw new Error("Invalid story ownership");
  p.passages=order.map(function(id) {
    var scene=fields(wiki.getTiddler(sceneTitle(p.id,id)));
    if(!scene || scene["forge-story-id"] !== p.id || scene["forge-story-role"] !== "scene" || scene["forge-passage-id"] !== id) throw new Error("Story scene is missing: "+id);
    var data=JSON.parse(scene["forge-scene-data"]); data.text=scene.text || "";
    if(data.id !== id) throw new Error("Invalid scene ownership");
    // Caption remains the visible scene name when edited with TiddlyWiki.
    if(typeof scene.caption === "string") data.name=scene.caption;
    return data;
  });
  if(typeof t.caption === "string") p.title=t.caption;
  return normalize(p);
}
function saveProject(wiki,value) {
  var p=normalize(value),data=toTiddlers(p),wanted=Object.create(null),remove=[];
  data.forEach(function(t) {
    if(wanted[t.title]) throw new Error("Story scene IDs must be unique");
    var old=fields(wiki.getTiddler(t.title));
    if(old && (old["forge-story-id"] !== p.id || old["forge-story-role"] !== t["forge-story-role"] || (t["forge-story-role"] === "scene" && old["forge-passage-id"] !== t["forge-passage-id"]))) throw new Error("An unrelated tiddler already uses this story path: "+t.title);
    wanted[t.title]=true;
  });
  each(wiki,function(t,title) {
    if(t && t["forge-story-id"] === p.id && t["forge-story-role"] === "scene" && t["forge-passage-id"] && title === sceneTitle(p.id,t["forge-passage-id"]) && !wanted[title]) remove.push(title);
  });
  data.forEach(function(t) { wiki.addTiddler(t); });
  remove.forEach(function(title) { wiki.deleteTiddler(title); });
  return storyTitle(p.id);
}
exports.SCHEMA=SCHEMA;
exports.uid=uid;
exports.copy=copy;
exports.newProject=newProject;
exports.newPassage=newPassage;
exports.normalize=normalize;
exports.validate=validate;
exports.isRemoteImageUrl=isRemoteImageUrl;
exports.extractLinks=extractLinks;
exports.storyTitle=storyTitle;
exports.sceneTitle=sceneTitle;
exports.toTiddlers=toTiddlers;
exports.fromWiki=fromWiki;
exports.listStories=listStories;
exports.saveProject=saveProject;

// A small first story, independent of the larger multimedia teaching examples.
exports.introProject = function(language) {
  var da = language === "da", project = newProject(da ? "Døren i træet" : "The door in the tree", language);
  var start = project.passages[0], inside = newPassage(da ? "Inde i træet" : "Inside the tree"), outside = newPassage(da ? "På stien" : "On the path");
  start.name = da ? "En lille dør" : "A tiny door";
  start.text = da ? "På vej gennem skoven opdager du en lille dør i et gammelt træ. Bag døren høres musik. Ved siden af døren ligger en sølvklokke." : "Walking through the woods, you discover a tiny door in an old tree. Music drifts from behind it. A silver bell lies beside the door.";
  start.choices = [
    {id:uid(),label:da ? "Åbn døren" : "Open the door",target:inside.id,condition:null,effects:[]},
    {id:uid(),label:da ? "Ring med klokken" : "Ring the bell",target:outside.id,condition:null,effects:[]}
  ];
  inside.text = da ? "En mus med violin bukker. ‘Vi ventede på dig!’ siger den. Du sætter dig blandt skovens dyr, og koncerten begynder." : "A mouse with a violin bows. ‘We were waiting for you!’ it says. You sit among the woodland animals, and the concert begins.";
  outside.text = da ? "Klokken klinger. En lille ræv kommer ud med en lanterne og følger dig hjem gennem mørket. Næste gang ved du, hvor musikken bor." : "The bell rings. A little fox emerges with a lantern and walks you home through the dark. Next time, you will know where the music lives.";
  inside.ending = outside.ending = true;
  inside.x = -180; outside.x = 180; inside.y = outside.y = 200;
  project.passages.push(inside, outside);
  return project;
};
