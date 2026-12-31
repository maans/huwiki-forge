/*\
title: $:/plugins/huwiki/abc/part-notation.js
type: application/javascript
module-type: library
\*/
'use strict';

var profiles=require('$:/plugins/huwiki/abc/instrument-view.js').profiles;
var fallback=new WeakMap();
function key(title){
 var path=typeof window!=='undefined'&&window.location?window.location.pathname:'';
 return 'huwiki.abc.part-notation.v1:'+JSON.stringify([path.replace(/\/index\.html?$/i,'/'),title]);
}
function clean(value){
 value=value||{};
 return {id:typeof value.id==='string'&&(value.id==='source'||Object.prototype.hasOwnProperty.call(profiles,value.id))?value.id:'source',
  capo:Number.isInteger(value.capo)&&value.capo>=0&&value.capo<=8?value.capo:0,
  transpose:Number.isInteger(value.transpose)&&value.transpose>=-11&&value.transpose<=11?value.transpose:0};
}
function isDefault(value){return value.id==='source'&&!value.capo&&!value.transpose;}
function parse(value){
 var parts=Object.create(null);
 if(!value||value.version!==1||!value.parts||typeof value.parts!=='object'||Array.isArray(value.parts))return parts;
 Object.keys(value.parts).forEach(function(id){var v=clean(value.parts[id]);if(!isDefault(v)||value.parts[id]?.id==='source')parts[id]=v;});
 return parts;
}
function read(wiki,title){
 if(!wiki||!title)return Object.create(null);
 var id=key(title),memory=fallback.get(wiki);
 try{return parse(JSON.parse(memory&&memory.has(id)?memory.get(id):window.localStorage.getItem(id)));}
 catch(ignore){return Object.create(null);}
}
function save(wiki,title,part,value,overrideDefault){
 var parts=read(wiki,title),next=clean(value);
 if(!wiki||!title||typeof part!=='string'||!part)return parts;
 if(isDefault(next)&&!overrideDefault)delete parts[part];else parts[part]=next;
 var id=key(title),json=Object.keys(parts).length?JSON.stringify({version:1,parts:parts}):null,memory=fallback.get(wiki);
 try{if(json===null)window.localStorage.removeItem(id);else window.localStorage.setItem(id,json);if(memory)memory.delete(id);}
 catch(ignore){if(!memory){memory=new Map();fallback.set(wiki,memory);}memory.set(id,json);}
 return parts;
}
function rows(units,parts,source){
 var percussion=new Set();
 String(source||'').replace(/(?:^V:\s*|\[V:\s*)([^\s\]]+)([^\n\]]*)/gm,function(_,id,attrs){if(/\bclef\s*=\s*(?:perc|percussion)\b/.test(attrs.replace(/"(?:\\.|[^"\\])*"/g,'')))percussion.add(id);return _;});
 return units.map(function(unit){
  var row={key:'part:'+unit.id,label:unit.label||unit.name||unit.id,value:clean(parts&&parts[unit.id])};
  if(/^perc(?:ussion)?$/.test(unit.clef||'')||unit.program===128||(unit.voices||[unit.id]).every(function(id){return percussion.has(id);})){row.disabled=true;row.hint='Slagtøj · ingen transponering';}
  return row;
 });
}
function voiceMap(units,parts){
 var result=Object.create(null);
 units.forEach(function(unit){var value=clean(parts&&parts[unit.id]);if(!isDefault(value))(unit.voices||[unit.id]).forEach(function(id){result[id]=value;});});
 return result;
}
function description(units,parts,language){
 var en=language==='en';
 return rows(units,parts).filter(function(row){return !isDefault(row.value);}).map(function(row){
  var value=row.value,details=[];
  if(value.id!=='source')details.push(profiles[value.id][en?'printEn':'printDa']);
  if(value.capo)details.push('Capo '+value.capo);
  if(value.transpose)details.push((value.transpose>0?'+':'')+value.transpose+' '+(en?'semitones':'halvtoner'));
  return row.label+': '+details.join(' · ');
 }).join(' · ');
}
// Only deliberate, non-default per-instrument notation choices get a visual
// marker. The score continues sounding at its source/concert pitch.
function indicators(units,parts,language){
 var en=language==='en';
 return rows(units,parts).filter(function(row){return !row.disabled&&!isDefault(row.value);}).map(function(row){
  var value=row.value,details=[];
  if(value.id!=='source'&&profiles[value.id])details.push(profiles[value.id][en?'labelEn':'labelDa']);
  if(value.capo)details.push('Capo '+value.capo);
  if(value.transpose)details.push((value.transpose>0?'+':'')+value.transpose+(en?' semitones':' halvtoner'));
  var shift=(value.id!=='source'&&profiles[value.id]?profiles[value.id].semitones:0)+(value.transpose||0)-(value.capo||0);
  var hint=shift?(en?'Notes ≠ pitch · sound unchanged':'Noder ≠ klang · lyd uændret'):(en?'Sound unchanged':'Lyd uændret');
  return {key:row.key,name:row.label,label:row.label+' · '+details.join(' · ')+' · '+hint};
 });
}
exports.clean=clean;exports.read=read;exports.save=save;exports.rows=rows;exports.voiceMap=voiceMap;exports.description=description;exports.indicators=indicators;
