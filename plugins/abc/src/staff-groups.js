/*\
title: $:/plugins/huwiki/abc/staff-groups.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var FIELD='abc-staff-groups';
function parse(source){
 var match=/^%%(?:score|staves)\s+([^\r\n]*)/m.exec(String(source)),names=Object.create(null),ids=[];
 String(source).replace(/(?:^V:\s*|\[V:\s*)([^\s\]]+)([^\n\]]*)/gm,function(_,id,tail){if(ids.indexOf(id)<0)ids.push(id);var name=/\b(?:name|nm)\s*=\s*"([^"]*)"/.exec(tail);if(name)names[id]=name[1];return _;});
 var tokens=(match?match[1]:ids.join(' ')).match(/[\[\]{}()|]|[^\s\[\]{}()|]+/g)||[],at=0;
 function list(end){var out=[],join=false;while(at<tokens.length){var token=tokens[at++];if(token===end)return out;if(token==='|'){join=true;continue;}var close={'[':']','{':'}','(':')'}[token],node=close?{kind:token,children:list(close)}:{kind:'id',id:token};if(/[\]})]/.test(token)&&!close)throw Error('Ugyldig stemmegruppering i ABC-kilden.');node.join=join;join=false;out.push(node);}if(end)throw Error('Uafsluttet stemmegruppe i ABC-kilden.');return out;}
 var tree=list(),units=[],groups=Object.create(null),number=0;
 function notation(node){return node.kind==='id'?node.id:node.kind+node.children.map(function(child,i){return (i&&child.join?'|':'')+notation(child);}).join(' ')+({'[':']','{':'}','(':')'}[node.kind]);}
 function members(node){return node.kind==='id'?[node.id]:[].concat.apply([],node.children.map(members));}
 function walk(nodes,group){nodes.forEach(function(node){if(node.kind==='['){var label='Gruppe '+(++number);groups[label]={bracket:true,barlines:node.children.slice(1).some(function(child){return child.join;})};walk(node.children,label);}else{var voices=members(node);units.push({id:voices[0],voices:voices,label:voices.map(function(id){return names[id]||id;}).join(' + '),notation:notation(node),group:group||''});}});}
 walk(tree,'');
 // %%staves joins by default; keep its original semantics inside atomic blocks.
 if(match&&/^%%staves/.test(match[0]))throw Error('Gem %%staves som %%score, før grupperingen ændres.');
 return {units:units,groups:groups,match:match};
}
function settings(value){if(!value)return null;try{var s=typeof value==='string'?JSON.parse(value):value;if(!s||s.version!==1||!s.assignments||!s.groups)return null;return s;}catch(_){return null;}}
function initial(model,value){var saved=settings(value),assignments=Object.create(null),groups=Object.create(null);model.units.forEach(function(unit){var name=saved&&Object.prototype.hasOwnProperty.call(saved.assignments,unit.id)?saved.assignments[unit.id]:unit.group;name=String(name||'').trim().slice(0,40);assignments[unit.id]=name;var policy=saved&&Object.prototype.hasOwnProperty.call(saved.groups,name)?saved.groups[name]:model.groups[name];if(name)groups[name]={bracket:!policy||policy.bracket!==false,barlines:!!(policy&&policy.barlines)};});return {version:1,assignments:assignments,groups:groups};}
function apply(source,value){
 if(!settings(value))return String(source||'');
 var model=parse(source),s=initial(model,value),runs=[];
 model.units.forEach(function(unit){var name=s.assignments[unit.id],last=runs[runs.length-1];if(name&&last&&last.name===name)last.units.push(unit);else runs.push({name:name,units:[unit]});});
 var score=runs.map(function(run){var policy=s.groups[run.name]||{},text=run.units.map(function(unit){return unit.notation;}).join(policy.barlines?' | ':' ');return run.name&&policy.bracket!==false&&run.units.length>1?'['+text+']':text;}).join(' ');
 if(!score)return String(source||'');
 return model.match?source.slice(0,model.match.index)+'%%score '+score+source.slice(model.match.index+model.match[0].length):String(source).replace(/^(K:)/m,'%%score '+score+'\n$1');
}
function raw(fields){fields=fields||{};return String(fields['abc-source']||((fields.type==='text/vnd.abc'||fields.type==='text/plain')&&/(^|\n)X:\s*\d+/m.test(fields.text||'')?fields.text:''));}
function mount(host,options){
 options=options||{};var wiki=options.wiki,title=options.title,t=wiki&&wiki.getTiddler&&wiki.getTiddler(title),source=options.source||raw(t&&t.fields);
 if(!source||!wiki.setText)return null;
 var model;try{model=parse(source);}catch(_){return null;}if(model.units.length<2)return null;
 var d=host.ownerDocument,en=wiki.getTiddlerText&&/\/en/.test(wiki.getTiddlerText('$:/language','')),word=function(da,english){return en?english:da;};
 function el(tag,text,parent){var n=d.createElement(tag);if(text)n.textContent=text;if(parent)parent.appendChild(n);return n;}
 var box=el('details','',host);box.className='huwabc-staff-groups';box.style.cssText='grid-column:1/-1;min-width:0;padding:8px;border-top:1px solid #bfd0c5;font-size:12px';
 el('summary',word('Partiturets gruppering','Score grouping'),box).style.cursor='pointer';
 el('p',word('Nabostemmer med samme gruppenavn samles. Brug fx Saxer, A eller 1. Tomt navn giver ingen gruppe. Klaverets systemer og understemmer på samme system bevares.','Adjacent parts with the same group name are grouped. Use Saxophones, A or 1. An empty name leaves a part ungrouped. Piano staves and voices sharing a staff stay together.'),box);
 var rows=[],body=el('div','',box),status=el('p','',box);status.setAttribute('role','status');
 var current=initial(model,t.fields[FIELD]);
 function policy(row){return {bracket:row.bracket.checked,barlines:row.barlines.checked};}
 function syncGroup(row){var name=row.group.value.trim(),other=rows.find(function(r){return r!==row&&name&&r.group.value.trim()===name;});if(other){row.bracket.checked=other.bracket.checked;row.barlines.checked=other.barlines.checked;}}
 model.units.forEach(function(unit){
  var row=el('div','',body);row.style.cssText='display:grid;grid-template-columns:minmax(0,1fr) minmax(80px,1fr);gap:5px;margin:9px 0';
  el('span',unit.label,row).style.overflowWrap='anywhere';var input=el('input','',row);input.type='text';input.maxLength=40;input.value=current.assignments[unit.id];input.style.cssText='box-sizing:border-box;width:100%;min-width:0';input.setAttribute('aria-label',word('Gruppe · ','Group · ')+unit.label);
  var choices=el('div','',row);choices.style.cssText='grid-column:1/-1;display:flex;flex-wrap:wrap;gap:12px';
  function check(text,key){var label=el('label','',choices);label.style.cssText='display:flex;align-items:center;gap:4px';var check=el('input','',label);check.type='checkbox';check.checked=!!((current.groups[input.value]||{bracket:true})[key]);check.setAttribute('aria-label',text+' · '+unit.label);el('span',text,label);return check;}
  var item={id:unit.id,group:input,bracket:check(word('Klamme','Bracket'),'bracket'),barlines:check(word('Gennemgående taktstreger','Joined barlines'),'barlines')};rows.push(item);
  input.addEventListener('change',function(){syncGroup(item);});
  [item.bracket,item.barlines].forEach(function(control){control.addEventListener('change',function(){var name=input.value.trim();if(name)rows.forEach(function(other){if(other!==item&&other.group.value.trim()===name){other.bracket.checked=item.bracket.checked;other.barlines.checked=item.barlines.checked;}});});});
 });
 var actions=el('div','',box);actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
 var save=el('button',word('Gem gruppering','Save grouping'),actions);save.type='button';
 save.addEventListener('click',function(){try{var s={version:1,assignments:Object.create(null),groups:Object.create(null)};rows.forEach(function(row){var name=row.group.value.trim();if(/[\r\n\x00-\x1f]/.test(name))throw Error(word('Brug ét gruppenavn pr. stemme.','Use one group name per part.'));s.assignments[row.id]=name;if(name)s.groups[name]=policy(row);});apply(source,s);wiki.setText(title,FIELD,undefined,JSON.stringify(s));status.textContent=word('Grupperingen er gemt i wikien og bruges i ABC-udskriften. Gem også wikien for at beholde valget i din kopi.','Grouping saved in the wiki for the score and ABC printout. Save the wiki to keep the setting in your copy.');if(options.onChange)options.onChange();}catch(e){status.textContent=e.message;}});
 var reset=el('button',word('Brug kildens gruppering','Use source grouping'),actions);reset.type='button';
 reset.addEventListener('click',function(){wiki.setText(title,FIELD,undefined,undefined);var defaults=initial(model,null);rows.forEach(function(row){row.group.value=defaults.assignments[row.id];var p=defaults.groups[row.group.value]||{bracket:true};row.bracket.checked=p.bracket;row.barlines.checked=!!p.barlines;});status.textContent=word('Kildens gruppering er gendannet.','Source grouping restored.');if(options.onChange)options.onChange();});
 return {element:box,destroy:function(){box.remove();}};
}
exports.FIELD=FIELD;exports.parse=parse;exports.initial=initial;exports.apply=apply;exports.raw=raw;exports.mount=mount;
})();
