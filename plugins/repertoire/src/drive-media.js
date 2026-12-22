/*\
title: $:/plugins/huwiki/repertoire/drive-media.js
type: application/javascript
module-type: library
\*/
"use strict";
// Per-page, bounded cache. Never persist private media or OAuth tokens.
var sessions=new WeakMap(),MAX_FILE=64*1024*1024,MAX_CACHE=128*1024*1024;
function valid(id){return /^[A-Za-z0-9_-]{10,200}$/.test(String(id||""));}
function session(win){if(!sessions.has(win))sessions.set(win,{cache:new Map(),pending:new Map(),bytes:0});return sessions.get(win);}
exports.available=function(win){return !!(win&&win.fetch&&win.URL&&win.URL.createObjectURL&&win.google&&win.google.script&&win.google.script.run);};
exports.config=function(win){return new Promise(function(resolve,reject){win.google.script.run.withSuccessHandler(resolve).withFailureHandler(reject).dockPickerConfig();});};
exports.get=function(win,id){var s=session(win),blob=s.cache.get(id);if(blob){s.cache.delete(id);s.cache.set(id,blob);}return blob;};
exports.has=function(win,id){return session(win).cache.has(id);};
exports.fetchVideo=function(win,id,key){
 if(!valid(id)||!exports.available(win))return Promise.reject(Error("Direkte video kræver TiddlyDock"));
 var s=session(win),saved=exports.get(win,id);if(saved)return Promise.resolve(saved);
 if(s.pending.has(id))return s.pending.get(id);
 function error(r){var e=Error("Kunne ikke hente video ("+r.status+")");e.grant=r.status===403||r.status===404;return e;}
 function load(renew){return exports.config(win).then(function(c){
  var headers={Authorization:"Bearer "+c.oauthToken};
  if(/^[A-Za-z0-9_-]{1,200}$/.test(String(key||"")))headers["X-Goog-Drive-Resource-Keys"]=id+"/"+key;
  var url="https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(id);
  var opts={headers:headers,cache:"no-store"};
  return win.fetch(url+"?fields=size,mimeType",opts).then(function(r){
   if(r.status===401&&!renew)return load(true);
   if(!r.ok)throw error(r);
   return r.json().then(function(meta){
    if(meta.mimeType!=="video/mp4"){var typeError=Error("Vælg en MP4-fil.");typeError.external=true;throw typeError;}
    if(!Number.isFinite(Number(meta.size))||Number(meta.size)<=0||Number(meta.size)>MAX_FILE){var sizeError=Error("MP4-filen er for stor til direkte klargøring (64 MB).");sizeError.external=true;throw sizeError;}
    return win.fetch(url+"?alt=media",opts).then(function(res){
     if(res.status===401&&!renew)return load(true);
     if(!res.ok)throw error(res);
     return res.blob();
    });
   });
  });
 });}
 var job=load(false).then(function(blob){
  if(!blob.size||blob.size>MAX_FILE)throw Error("MP4-filen er tom eller for stor.");
  while(s.bytes+blob.size>MAX_CACHE&&s.cache.size){var oldest=s.cache.keys().next().value;s.bytes-=s.cache.get(oldest).size;s.cache.delete(oldest);}
  s.cache.set(id,blob);s.bytes+=blob.size;return blob;
 }).finally(function(){s.pending.delete(id);});
 s.pending.set(id,job);return job;
};
// Google Picker uses the existing drive.file authorization, not new scopes.
var pickerLoads=new WeakMap();
function loadPicker(win,doc){
 if(win.google.picker)return Promise.resolve();
 if(pickerLoads.has(win))return pickerLoads.get(win);
 var job=new Promise(function(resolve,reject){function loaded(){win.gapi.load("picker",{callback:resolve,onerror:reject,timeout:10000,ontimeout:reject});}if(win.gapi){loaded();return;}var script=doc.createElement("script");script.src="https://apis.google.com/js/api.js";script.onload=loaded;script.onerror=reject;doc.head.appendChild(script);}).catch(function(e){pickerLoads.delete(win);throw e;});
 pickerLoads.set(win,job);return job;
}
exports.pick=function(win,doc,ids,mime,title){
 ids=Array.from(new Set(ids.filter(valid)));if(!ids.length)return Promise.resolve([]);
 return Promise.all([loadPicker(win,doc),exports.config(win)]).then(function(r){return new Promise(function(resolve){
  var c=r[1],api=win.google.picker,view=new api.DocsView(api.ViewId.DOCS);
  view.setMimeTypes(mime).setMode(api.DocsViewMode.LIST).setFileIds(ids.join(","));
  new api.PickerBuilder().setSize(Math.max(240,Math.min(900,(win.innerWidth||900)-24)),Math.max(240,Math.min(650,(win.innerHeight||650)-24))).setTitle(title).addView(view).enableFeature(api.Feature.MULTISELECT_ENABLED).setAppId(c.projectNumber).setDeveloperKey(c.apiKey).setOAuthToken(c.oauthToken).setOrigin((win.google.script.host&&win.google.script.host.origin)||win.location.origin).setCallback(function(result){
   if(result.action===api.Action.CANCEL)resolve([]);
   if(result.action===api.Action.PICKED)resolve((result[api.Response.DOCUMENTS]||[]).map(function(f){return f[api.Document.ID];}).filter(function(id){return ids.indexOf(id)>=0;}));
  }).build().setVisible(true);
 });});
};

exports.primerSource="data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAWJbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAASwAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAl90cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAASwAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAEsAAAAAAABAAAAAAHXbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAADABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABgm1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAUJzdGJsAAAAtnN0c2QAAAAAAAAAAQAAAKZhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAABAAEABIAAAASAAAAAAAAAABFUxhdmM2MS4xOS4xMDEgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAALGF2Y0MBQsAK/+EAFWdCwAraewEQAAADABAAAAMBQPEiagEABGjOD8gAAAAQcGFzcAAAAAEAAAABAAAAFGJ0cnQAAAAAAABB1QAAAAAAAAAYc3R0cwAAAAAAAAABAAAAAwAABAAAAAAUc3RzcwAAAAAAAAABAAAAAQAAABxzdHNjAAAAAAAAAAEAAAABAAAAAQAAAAEAAAAgc3RzegAAAAAAAAAAAAAAAwAAAmYAAAAJAAAACQAAABxzdGNvAAAAAAAAAAMAAAXOAAAIOAAACEUAAAJVdHJhawAAAFx0a2hkAAAAAwAAAAAAAAAAAAAAAgAAAAAAAAEsAAAAAAAAAAAAAAABAQAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAJGVkdHMAAAAcZWxzdAAAAAAAAAABAAABLAAABAAAAQAAAAABzW1kaWEAAAAgbWRoZAAAAAAAAAAAAAAAAAAAH0AAAA1gVcQAAAAAAC1oZGxyAAAAAAAAAABzb3VuAAAAAAAAAAAAAAAAU291bmRIYW5kbGVyAAAAAXhtaW5mAAAAEHNtaGQAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAATxzdGJsAAAAfnN0c2QAAAAAAAAAAQAAAG5tcDRhAAAAAAAAAAEAAAAAAAAAAAABABAAAAAAH0AAAAAAADZlc2RzAAAAAAOAgIAlAAIABICAgBdAFQAAAAAAH0AAAAJoBYCAgAUViFblAAaAgIABAgAAABRidHJ0AAAAAAAAH0AAAAJoAAAAIHN0dHMAAAAAAAAAAgAAAAMAAAQAAAAAAQAAAWAAAAAcc3RzYwAAAAAAAAABAAAAAQAAAAEAAAABAAAAJHN0c3oAAAAAAAAAAAAAAAQAAAAVAAAABAAAAAQAAAAEAAAAIHN0Y28AAAAAAAAABAAABbkAAAg0AAAIQQAACE4AAAAac2dwZAEAAAByb2xsAAAAAgAAAAH//wAAABxzYmdwAAAAAHJvbGwAAAABAAAABAAAAAEAAABhdWR0YQAAAFltZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAACxpbHN0AAAAJKl0b28AAAAcZGF0YQAAAAEAAAAATGF2ZjYxLjcuMTAzAAAACGZyZWUAAAKhbWRhdN4CAExhdmM2MS4xOS4xMDEAAjBADgAAAlQGBf//UNxF6b3m2Ui3lizYINkj7u94MjY0IC0gY29yZSAxNjQgcjMxMDggMzFlMTlmOSAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMjMgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcHRpb25zOiBjYWJhYz0wIHJlZj0xIGRlYmxvY2s9MDowOjAgYW5hbHlzZT0wOjAgbWU9ZGlhIHN1Ym1lPTAgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MCBtZV9yYW5nZT0xNiBjaHJvbWFfbWU9MSB0cmVsbGlzPTAgOHg4ZGN0PTAgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9MCB0aHJlYWRzPTEgbG9va2FoZWFkX3RocmVhZHM9MSBzbGljZWRfdGhyZWFkcz0wIG5yPTAgZGVjaW1hdGU9MSBpbnRlcmxhY2VkPTAgYmx1cmF5X2NvbXBhdD0wIGNvbnN0cmFpbmVkX2ludHJhPTAgYmZyYW1lcz0wIHdlaWdodHA9MCBrZXlpbnQ9MjUwIGtleWludF9taW49MTAgc2NlbmVjdXQ9MCBpbnRyYV9yZWZyZXNoPTAgcmM9Y3JmIG1idHJlZT0wIGNyZj0yMy4wIHFjb21wPTAuNjAgcXBtaW49MCBxcG1heD02OSBxcHN0ZXA9NCBpcF9yYXRpbz0xLjQwIGFxPTAAgAAAAApliIQ6JigACQLgARggBwAAAAVBmiAylAEYIAcAAAAFQZpANpQBGCAH";
