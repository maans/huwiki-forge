/*\
title: $:/plugins/huwiki/abc/drive-file.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// A recording or film that lies on Google Drive and is an ordinary tiddler with
// _canonical_uri. In TiddlyDock that address does not lead to the file, but TiddlyDock
// can fetch it. The players then get the file itself, and can follow and steer it.
// Everywhere else the address is used as it is. Nothing is written to the wiki.
var MAX=96*1048576,EAGER=12*1048576,kept=new Map(),bytes=0,pending=new Map();
function fields(wiki,title){
 var t=title&&wiki&&wiki.getTiddler&&wiki.getTiddler(title),f=t&&t.fields;
 return f&&f['drive-file-id']&&f._canonical_uri&&!f.text?f:null;
}
function host(win){var h=win&&win.tiddlyDockMediaUpload;return h&&typeof h.load==='function'?h:null;}
function inDock(win){return !!(host(win)||win&&win.google&&win.google.script&&win.google.script.run);}
function key(f){return f['drive-file-id']+':'+(f['drive-file-sha256']||'');}
// A file sent from this page a moment ago is still here.
function held(f){try{return require('$:/plugins/huwiki/file-uploads/safe.js').held(f._canonical_uri);}catch(ignore){return null;}}
function keep(k,blob){
 if(blob.size>MAX||kept.has(k))return;
 while(bytes+blob.size>MAX){var old=kept.keys().next().value;bytes-=kept.get(old).size;kept.delete(old);}
 kept.set(k,blob);bytes+=blob.size;
}
// TiddlyDock's media part starts a little after the wiki.
function wait(win){
 return new Promise(function(ok,bad){
  if(host(win))return ok(host(win));
  var timer;function here(){if(!host(win))return;win.clearTimeout(timer);win.removeEventListener('tiddlydock-media',here);ok(host(win));}
  timer=win.setTimeout(function(){win.removeEventListener('tiddlydock-media',here);bad(Error('TiddlyDock media unavailable'));},20000);
  win.addEventListener('tiddlydock-media',here);
 });
}
exports.uses=function(win,wiki,title){return !!fields(wiki,title)&&inDock(win);};
exports.size=function(wiki,title){var f=fields(wiki,title);return f&&Number(f['drive-file-size'])||0;};
exports.megabytes=function(wiki,title){return (exports.size(wiki,title)/1048576).toFixed(1).replace('.',',')+' MB';};
// Small enough to fetch before anybody asks for it.
exports.eager=function(wiki,title){var n=exports.size(wiki,title);return n>0&&n<=EAGER;};
exports.ready=function(wiki,title){
 var f=fields(wiki,title);if(!f)return null;
 var k=key(f),blob=kept.get(k);if(blob){kept.delete(k);kept.set(k,blob);return blob;}
 return held(f);
};
exports.load=function(win,wiki,title){
 var f=fields(wiki,title);if(!f)return Promise.reject(Error('Not a file on Drive'));
 var here=exports.ready(wiki,title);if(here)return Promise.resolve(here);
 var k=key(f);if(pending.has(k))return pending.get(k);
 var job=wait(win).then(function(h){return h.load(f);}).then(function(blob){keep(k,blob);return blob;});
 pending.set(k,job);function done(){pending.delete(k);}job.then(done,done);
 return job;
};
exports.why=function(danish){return danish===false?'The file could not be fetched from Drive. If TiddlyDock’s button at the top left says that files are to be selected, do that, and try again.':'Filen kunne ikke hentes fra Drev. Skriver TiddlyDocks knap øverst til venstre, at filer skal vælges, så gør det, og prøv igen.';};
})();
