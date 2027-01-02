/*\
title: $:/plugins/huwiki/abc/tempo.js
type: application/javascript
module-type: library

The tempo of a tune is its Q: line. Reading it, writing it, and saving the
tempo chosen in the mixer go through here, so the score says what is played.
\*/
(function(){
'use strict';
var EMPTY={text:'',unit:0,number:0,rate:0};
// "Swing" 1/4=120, 3/8=80, C=100 or 120. The rate is whole notes per minute.
function parse(value){
 var text=String(value||'').trim(),bare=text.replace(/"[^"]*"/g,' ').trim(),m=/^((?:\d+\/\d+\s*)+)=\s*(\d+(?:\.\d+)?)/.exec(bare),unit=0,number=0;
 if(m){m[1].trim().split(/\s+/).forEach(function(part){var x=part.split('/');unit+=Number(x[0])/Number(x[1]);});number=Number(m[2]);}
 else if((m=/^(?:[A-Ga-g]\d*\s*=\s*)?(\d+(?:\.\d+)?)$/.exec(bare))){unit=.25;number=Number(m[1]);}
 return number>0&&unit>0?{text:text,unit:unit,number:number,rate:unit*number}:Object.assign({},EMPTY,{text:text});
}
function headerEnd(source){var at=source.search(/^[ \t]*K:/m);return at<0?source.length:at;}
function header(source){source=String(source||'');var m=/^[ \t]*Q:[ \t]*([^\r\n%]*)/m.exec(source.slice(0,headerEnd(source)));return m?m[1].trim():'';}
function tidy(n){return String(Math.max(1,Math.round(n)));}
function scaled(value,ratio){
 var found=false,out=String(value).replace(/(=\s*)(\d+(?:\.\d+)?)/,function(_,sign,n){found=true;return sign+tidy(Number(n)*ratio);});
 return found?out:String(value).replace(/^(\s*(?:"[^"]*"\s*)?)(\d+(?:\.\d+)?)(\s*(?:"[^"]*"\s*)?)$/,function(_,a,n,b){return a+tidy(Number(n)*ratio)+b;});
}
var UNITS={'0.125':'1/8','0.25':'1/4','0.375':'3/8','0.5':'1/2','0.75':'3/4'};
// change: {ratio, bpm, unit}. Later tempo marks keep their relation to the first.
function write(source,change){
 source=String(source||'');
 var end=headerEnd(source),head=source.slice(0,end),body=source.slice(end),now=header(source),fresh=(UNITS[String(change.unit)]||'1/4')+'='+tidy(change.bpm);
 if(parse(now).rate)head=head.replace(/^([ \t]*Q:)([ \t]*)([^\r\n%]*)/m,function(_,q,space,value){return q+space+scaled(value,change.ratio);});
 else if(/^[ \t]*Q:/m.test(head))head=head.replace(/^([ \t]*Q:[ \t]*)([^\r\n%]*)/m,function(_,q,value){var word=(value.match(/"[^"]*"/)||[''])[0];return q+(word?word+' ':'')+fresh;});
 else head=head+(head&&!/\n$/.test(head)?'\n':'')+'Q:'+fresh+'\n';
 body=body.replace(/(\[Q:\s*)([^\]\r\n]*)(\])/g,function(_,a,value,b){return a+scaled(value,change.ratio)+b;})
  .replace(/^([ \t]*Q:)([^\r\n%]*)/gm,function(_,q,value){return q+scaled(value,change.ratio);});
 return head+body;
}
// The same notes, whatever their tempo.
function bare(source){return String(source||'').replace(/^[ \t]*Q:[^\r\n]*(?:\r?\n|$)/gm,'').replace(/\[Q:[^\]\r\n]*\]/g,'');}
function sameMusic(a,b){return bare(a)===bare(b);}
function stamp(wiki){return wiki.getModificationFields?wiki.getModificationFields():{};}
function sourceOf(fields){return fields['abc-source']?'abc-source':/^text\/(?:vnd\.abc|plain)$/.test(fields.type||'')||/^X:\s*\d/m.test(fields.text||'')?'text':'';}
// Other places that repeat the tempo of a tune belong to the repertoire.
function repertoire(){try{return require('$:/plugins/huwiki/repertoire/model.js');}catch(ignore){return null;}}
function saveTo(wiki,title,change){
 var tiddler=wiki.getTiddler(title),key=tiddler&&sourceOf(tiddler.fields);if(!key)return [];
 var before=header(tiddler.fields[key]),next=write(tiddler.fields[key],change),after=header(next),fields={};
 if(next===tiddler.fields[key])return [];
 fields[key]=next;if(tiddler.fields['abc-tempo'])fields['abc-tempo']=after;
 wiki.addTiddler(new $tw.Tiddler(tiddler,stamp(wiki),fields));
 var model=repertoire();
 return [title].concat(model&&model.tempoChanged?model.tempoChanged(wiki,title,before,after):[]);
}
// An edited Q: line is the newest word on the tempo. Returns the tiddler to save.
function edited(wiki,next,previous){
 if(!next||!previous||next.fields.title!==previous.fields.title)return next;
 var key=sourceOf(next.fields);if(!key)return next;
 var before=header(previous.fields[sourceOf(previous.fields)||key]),after=header(next.fields[key]);
 if(before===after||!after)return next;
 var model=repertoire(),fields={};
 if(model&&model.tempoChanged)model.tempoChanged(wiki,next.fields.title,before,after);
 ['repertoire-tempo','abc-tempo'].forEach(function(name){if(next.fields[name]&&next.fields[name]===previous.fields[name])fields[name]=after;});
 return Object.keys(fields).length?new $tw.Tiddler(next,fields):next;
}
exports.parse=parse;exports.header=header;exports.write=write;exports.scaled=scaled;exports.sameMusic=sameMusic;exports.saveTo=saveTo;exports.edited=edited;
})();
