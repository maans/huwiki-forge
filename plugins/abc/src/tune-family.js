/*\
title: $:/plugins/huwiki/abc/tune-family.js
type: application/javascript
module-type: library

A tune with several views is one thing, although parts of it are tiddlers of their own:
parts for other instruments, linked arrangements, recordings and where the bars are.
\*/
(function(){
'use strict';
var VIEWS='repertoire-song-views',FILES=['repertoire-audio','repertoire-pdf','repertoire-guitar-pdf','repertoire-score-pdf'];
function list(text){try{var l=JSON.parse(text||'[]');return Array.isArray(l)?l.filter(function(v){return v&&typeof v==='object';}):[];}catch(ignore){return [];}}
function score(wiki,title){var t=wiki.getTiddler(title);return t&&(t.fields['abc-source']||t.fields.type==='text/vnd.abc')?t.fields:null;}
// The tune first, then everything it needs in another wiki.
exports.parts=function(wiki,title){
 var found=[],seen=Object.create(null);
 function add(name){if(typeof name!=='string'||!name||seen[name]||!wiki.tiddlerExists(name))return false;seen[name]=true;found.push(name);return true;}
 function tune(name,depth){
  var f=score(wiki,name);if(!f||!add(name)||depth>3)return;
  Object.keys(f).forEach(function(k){if(/^abc-reader-/.test(k)&&typeof f[k]==='string'&&score(wiki,f[k]))tune(f[k],depth+1);});
  FILES.forEach(function(k){var v=String(f[k]||'').trim();if(score(wiki,v))tune(v,depth+1);else add(v);});
  list(f[VIEWS]).forEach(function(v){[v.abcSource,v.source].forEach(function(x){if(score(wiki,x))tune(x,depth+1);else add(x);});});
  // Views are tagged with the title of the tune; so are recordings and pictures that belong to it
  wiki.getTiddlersWithTag(name).forEach(function(x){var t=wiki.getTiddler(x);if(score(wiki,x))tune(x,depth+1);else if(t&&/^(application\/pdf|audio\/|video\/|image\/)/.test(t.fields.type||''))add(x);});
  // A part named after the tune, such as "EG Blues · Soprano sax", that the text links to
  wiki.getTiddlerLinks(name).forEach(function(x){if(x.indexOf(name+' · ')===0&&score(wiki,x))tune(x,depth+1);});
  add('$:/huwiki/abc/recording-sync/'+encodeURIComponent(name));add('$:/huwiki/abc/bends/'+name);
 }
 if(score(wiki,title))tune(title,0);else add(title);
 return found;
};
// The tunes this one is a view of. That is an ordinary tag with the title of the tune.
exports.viewOf=function(wiki,title){
 var t=wiki.getTiddler(title);return (t&&t.fields.tags||[]).filter(function(tag){return tag!==title&&score(wiki,tag);});
};
// Shows a tune as one more view under another. Its own card, recording and bars stay.
exports.showUnder=function(wiki,title,parent){
 var t=wiki.getTiddler(title);if(!score(wiki,title)||title===parent||parent&&!score(wiki,parent))return false;
 var old=exports.viewOf(wiki,title),tags=(t.fields.tags||[]).filter(function(tag){return old.indexOf(tag)<0;});
 wiki.addTiddler(new $tw.Tiddler(t,{tags:parent?tags.concat(parent):tags},wiki.getModificationFields()));return true;
};
// A file beside this wiki is not beside the next one. file-from says where it can be fetched.
function moving(wiki,title){
 var f=JSON.parse(wiki.getTiddlerAsJson(title)),here=typeof location==='undefined'?'':location.href;
 if(f._canonical_uri&&!f.text&&/^https?:/.test(here)&&!/^[a-z][a-z0-9+.-]*:|^\/\//i.test(f._canonical_uri))f['file-from']=new URL(f._canonical_uri,here).href;
 return f;
}
// The whole tune as one file. Recordings beside the wiki are put into it.
exports.pack=async function(wiki,title){
 var rows=exports.parts(wiki,title).map(function(x){return moving(wiki,x);}),left=80*1048576;
 for(var f of rows){
  if(!f['file-from'])continue;
  try{
   var r=await fetch(f['file-from'],{credentials:'same-origin'});if(!r.ok)continue;
   var blob=await r.blob();if(!blob.size||blob.size>left||/^text\/html/.test(blob.type)&&!/^text\/html/.test(f.type||''))continue;left-=blob.size;
   f.text=await new Promise(function(ok,bad){var d=new FileReader();d.onload=function(){ok(String(d.result).split(',')[1]||'');};d.onerror=bad;d.readAsDataURL(blob);});
   delete f._canonical_uri;delete f['file-from'];
  }catch(ignore){/* the address goes along instead */}
 }
 return JSON.stringify(rows);
};
// Dragging to another wiki takes the whole tune. The plain titles are left alone, as they
// are used when something is moved inside the wiki, for instance in a set list.
exports.complete=function(wiki,data){
 var tiddlers;try{tiddlers=JSON.parse(data);}catch(ignore){return null;}
 tiddlers=Array.isArray(tiddlers)?tiddlers:[tiddlers];
 var titles=tiddlers.map(function(t){return t&&t.title;}),all=titles.slice();
 titles.forEach(function(title){if(score(wiki,title))exports.parts(wiki,title).forEach(function(x){if(all.indexOf(x)<0)all.push(x);});});
 var rows=tiddlers.map(function(t,i){return i<titles.length&&wiki.tiddlerExists(titles[i])?Object.assign({},t,{'file-from':moving(wiki,titles[i])['file-from']}):t;}).concat(all.slice(titles.length).map(function(x){return moving(wiki,x);}));
 return all.length===titles.length&&!rows.some(function(t){return t&&t['file-from'];})?null:JSON.stringify(rows);
};
})();
