/*\
title: $:/plugins/huwiki/abc/grip-library.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var G=require('$:/plugins/huwiki/abc/chord-grips.js'),TITLE='$:/huwiki/abc/grip-library',N=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
var pc=function(n){return (n%12+12)%12;};
function key(h){return h?JSON.stringify([h.root,h.bass,h.slash,h.pcs.slice().sort(function(a,b){return a-b;})]):'';}
// The same validators are used by the workshop and by the repertoire.
function inputError(da,en){
 var error=new Error(da);
 error.englishMessage=en;
 return error;
}
function validate(profile,chord,shape){
 var p=G.profiles[profile],h=G.parse(chord);
 if(!p||!h)throw inputError('Vælg et instrument og en gyldig akkord.','Choose an instrument and enter a valid chord.');
 var g,pitches,integer=Number.isInteger;
 if(p.tuning){
  var f=shape.frets;if(!Array.isArray(f)||f.length!==p.tuning.length||f.some(function(n,i){return !integer(n)||n< -1||n>24||(p.short&&i===0&&n>0);}))throw inputError('Angiv ét bånd pr. streng/kor (x eller 0–24). Banjoens korte streng: x eller 0.','Enter one fret per string or course (x or 0–24). For the short banjo string, use x or 0.');
  pitches=f.map(function(n,i){return n<0?null:p.tuning[i]+n;}).filter(function(n){return n!==null;});
  var hi=Math.max(1,...f),lo=Math.min(...f.filter(function(n){return n>0;}));
  if(hi>4&&hi-lo>3)throw inputError('Diagrammet skal kunne vises inden for fire bånd.','The shape must fit within four frets.');
  var fingers=shape.fingers||[];if(fingers.length&&(fingers.length!==f.length||fingers.some(function(n,i){return !/^[0-4T]$/.test(n)||f[i]<=0&&n!=='0';})))throw inputError('Fingersætning: 0–4 eller T, 0 på løs/dæmpet streng.','Use 0–4 or T for fingering. Use 0 for open or muted strings.');
  g={frets:f.slice(),pitches:pitches,base:hi>4?hi-3:1,fingers:fingers.slice()};
 }else{
  var r=shape.right,b=shape.bass;if(!integer(b)||b<36||b>52||pc(b)!==h.bass||!Array.isArray(r)||!r.length||r.length>5||r.some(function(n){return !integer(n)||n<53||n>82;})||new Set(r).size!==r.length)throw inputError('Klaver: bas MIDI 36–52; højre hånd 1–5 forskellige toner (53–82).','Choose a piano bass note from MIDI 36–52 and 1–5 different right-hand notes from MIDI 53–82.');
  g={bass:b,right:r.slice().sort(function(a,b){return a-b;})};pitches=[b].concat(r);
  if(g.right[g.right.length-1]-g.right[0]>12)throw inputError('Højre hånd må højst spænde en oktav.','The right hand can span up to one octave.');
 }
 if(!pitches.length||pitches.some(function(n){return !h.pcs.includes(pc(n))&&pc(n)!==h.bass;})||h.essential.some(function(n){return !pitches.some(function(v){return pc(v)===n;});}))throw inputError('Grebet indeholder ikke akkordens nødvendige toner, eller har uvedkommende toner.','The shape is missing required chord tones or includes notes outside the chord.');
 if(h.slash&&pc(Math.min(...pitches))!==h.bass)throw inputError('Den angivne bastone skal være nederst.','The specified bass note must be the lowest note.');
 g.missing=h.pcs.filter(function(n){return !pitches.some(function(v){return pc(v)===n;});});return g;
}
function normal(entry){
 if(!entry||typeof entry.id!=='string'||!entry.id||typeof entry.label!=='string'||!entry.label.trim())throw inputError('Grebet skal have et navn.','Give the grip a name.');
 return {id:entry.id.slice(0,200),label:entry.label.trim().slice(0,100),instrument:entry.instrument,chord:String(entry.chord).trim(),preferred:entry.preferred===true,shape:validate(entry.instrument,entry.chord,entry.shape)};
}
function read(wiki){
 var t=wiki.getTiddler(TITLE);if(!t)return [];
 var data=JSON.parse(t.fields.text||'{}');if(data.version!==1||!Array.isArray(data.entries))throw inputError('Akkordbiblioteket har et ukendt format. Eksisterende data bevares.','Unknown chord library format. Your existing data is safe.');
 return data.entries.map(normal);
}
function service(wiki){
 function write(entries){var fields={title:TITLE,type:'application/json',text:JSON.stringify({version:1,entries:entries},null,2),caption:'Egne akkordgreb'};
  wiki.addTiddler(new $tw.Tiddler(wiki.getTiddler(TITLE),!wiki.getTiddler(TITLE)&&wiki.getCreationFields?wiki.getCreationFields():{},fields,wiki.getModificationFields?wiki.getModificationFields():{}));}
 function list(){return read(wiki);}
 function matching(profile,h){if(!h)return [];return list().filter(function(e){return e.instrument===profile&&key(G.parse(e.chord))===key(h);});}
 function preferred(profile,h){try{var e=matching(profile,h).find(function(e){return e.preferred;});return e?Object.assign({},e.shape,{label:e.label}):null;}catch(e){return null;}}
 function put(entry){var n=normal(entry),entries=list(),k=key(G.parse(n.chord));if(n.preferred)entries=entries.map(function(e){return e.instrument===n.instrument&&key(G.parse(e.chord))===k?Object.assign({},e,{preferred:false}):e;});entries=entries.filter(function(e){return e.id!==n.id;});entries.push(n);write(entries);return n;}
 function remove(id){write(list().filter(function(e){return e.id!==id;}));}
 function exportData(){return JSON.stringify({version:1,entries:list()},null,2);}
 function merge(raw){var data=JSON.parse(raw);if(data.version!==1||!Array.isArray(data.entries)||data.entries.length>2000)throw inputError('Ugyldigt akkordbibliotek.','Invalid chord library.');var imported=data.entries.map(normal),entries=list(),ids=new Set(entries.map(function(e){return e.id;}));var count=0;imported.forEach(function(e){if(ids.has(e.id))return;ids.add(e.id);if(e.preferred&&entries.some(function(v){return v.preferred&&v.instrument===e.instrument&&key(G.parse(v.chord))===key(G.parse(e.chord));}))e.preferred=false;entries.push(e);count++;});if(count)write(entries);return count;}
 return {list:list,matching:matching,preferred:preferred,put:put,remove:remove,exportData:exportData,merge:merge};
}
function alternatives(instrument,h,previous,library){
 if(!h||!G.profiles[instrument])return [];
 var p=G.profiles[instrument],saved=library?library.matching(instrument,h).map(function(e){return Object.assign({},e.shape,{label:e.label,id:e.id,preferred:e.preferred});}):[],auto=p.tuning?G.standardGrips(h,p).concat(G.stringGrips(h,p,12)):G.pianoCandidates(h);
 function dist(a,b){if(!a)return b.cost||b.local||0;if(p.tuning)return b.frets.reduce(function(n,f,i){var old=a.frets[i];return n+(old<0||f<0?(old===f?0:2):Math.abs(old-f));},0)+(b.cost||0)*.05;return G.distance(a,b)+(b.local||0)*.1;}
 var all=saved.concat(auto).sort(function(a,b){return dist(previous,a)-dist(previous,b);}),seen=new Set();return all.filter(function(g){var k=JSON.stringify(p.tuning?g.frets:[g.bass,g.right]);if(seen.has(k))return false;seen.add(k);return true;}).slice(0,8);
}
function nextChords(tonic,minor,current){
 var h=G.parse(tonic);if(!h)return [];
 var intervals=minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11],qualities=minor?['m','dim','','m','','','']:['','m','m','','','m','dim'];
 var options=intervals.map(function(v,i){return N[pc(h.root+v)]+qualities[i];});options[4]=N[pc(h.root+7)]+'7';
 if(!current)return options;var c=G.parse(current);return options.filter(function(n){return key(G.parse(n))!==key(c);});
}
exports.inputError=inputError;
exports.title=TITLE;exports.key=key;exports.validate=validate;exports.service=service;exports.alternatives=alternatives;exports.nextChords=nextChords;
})();
