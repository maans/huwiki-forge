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
 function walk(nodes,group){nodes.forEach(function(node){if(node.kind==='['){var label='Gruppe '+(++number);groups[label]={bracket:true,barlines:node.children.slice(1).some(function(child){return child.join;})};walk(node.children,label);}else{var voices=members(node),labels=Array.from(new Set(voices.map(function(id){return names[id];}).filter(Boolean)));units.push({id:voices[0],voices:voices,label:(labels.length?labels:voices).join(' + '),notation:notation(node),group:group||''});}});}
 walk(tree,'');
 // %%staves joins by default; keep its original semantics inside atomic blocks.
 if(match&&/^%%staves/.test(match[0]))throw Error('Gem %%staves som %%score, før grupperingen ændres.');
 return {units:units,groups:groups,match:match,tree:tree};
}
function settings(value){if(!value)return null;try{var s=typeof value==='string'?JSON.parse(value):value;if(!s||s.version!==1||!s.assignments||!s.groups)return null;return s;}catch(_){return null;}}
function initial(model,value){
 var saved=settings(value),assignments=Object.create(null),groups=Object.create(null),order=[];
 if(saved)Object.keys(saved.groups).forEach(function(name){var p=saved.groups[name]||{};groups[name]={bracket:p.bracket!==false,barlines:!!p.barlines};});
 model.units.forEach(function(unit){var name=saved&&Object.prototype.hasOwnProperty.call(saved.assignments,unit.id)?saved.assignments[unit.id]:unit.group;name=String(name||'').trim().slice(0,40);assignments[unit.id]=name;if(name&&!Object.prototype.hasOwnProperty.call(groups,name)){var p=model.groups[name]||{};groups[name]={bracket:p.bracket!==false,barlines:!!p.barlines};}});
 (saved&&Array.isArray(saved.order)?saved.order:Object.keys(groups)).concat(Object.keys(groups)).forEach(function(name){if(Object.prototype.hasOwnProperty.call(groups,name)&&order.indexOf(name)<0)order.push(name);});
 return {version:1,assignments:assignments,groups:groups,order:order};
}
function apply(source,value){
 if(!settings(value))return String(source||'');
 var model=parse(source),s=initial(model,value),used=new Set(),blocks=[];
 s.order.forEach(function(name){var units=model.units.filter(function(unit){return s.assignments[unit.id]===name;});if(!units.length)return;units.forEach(function(unit){used.add(unit.id);});var p=s.groups[name],text=units.map(function(unit){return unit.notation;}).join(p.barlines?' | ':' ');blocks.push(p.bracket&&units.length>1?'['+text+']':text);});
 model.units.forEach(function(unit){if(!used.has(unit.id))blocks.push(unit.notation);});
 var score=blocks.join(' ');if(!score)return String(source||'');
 return model.match?source.slice(0,model.match.index)+'%%score '+score+source.slice(model.match.index+model.match[0].length):String(source).replace(/^(K:)/m,'%%score '+score+'\n$1');
}
function voiceOrder(source){return [].concat.apply([],parse(source).units.map(function(unit){return unit.voices;}));}
function remap(config,before,after){
 var next=Object.assign({},config),voices=Object.create(null);Object.keys(config.voiceSettings||{}).forEach(function(index){var id=before[Number(index)],target=after.indexOf(id);if(target>=0)voices[String(target)]=config.voiceSettings[index];});if(config.voiceSettings)next.voiceSettings=voices;
 var bass=/^voice:(\d+)$/.exec(config.bassSource||'');if(bass){var at=after.indexOf(before[Number(bass[1])]);next.bassSource=at>=0?'voice:'+at:'none';}return next;
}
function write(wiki,title,source,value){
 var t=wiki.getTiddler(title),old=t.fields[FIELD],before=voiceOrder(apply(source,old)),after=voiceOrder(apply(source,value));
 if(!t.fields['abc-ensemble-data']&&t.fields['abc-accompaniment']&&before.join('\n')!==after.join('\n')){var config=JSON.parse(t.fields['abc-accompaniment']);wiki.setText(title,'abc-accompaniment',undefined,JSON.stringify(remap(config,before,after)));}
 wiki.setText(title,FIELD,undefined,value?JSON.stringify(value):undefined);
}
function project(source,ids){
 var model=parse(source),wanted=new Set(ids);
 function trim(nodes){return nodes.flatMap(function(node){if(node.kind==='id')return wanted.has(node.id)?[node]:[];var children=trim(node.children);if(!children.length)return [];if(node.kind==='['&&children.length===1)return children;return [Object.assign({},node,{children:children})];});}
 function text(node){if(node.kind==='id')return node.id;return node.kind+node.children.map(function(child,i){return (i&&child.join?'|':'')+text(child);}).join(' ')+({'[':']','{':'}','(':')'}[node.kind]);}
 var score=trim(model.tree).map(text).join(' ');return model.match?source.slice(0,model.match.index)+'%%score '+score+source.slice(model.match.index+model.match[0].length):source;
}
function raw(fields){fields=fields||{};return String(fields['abc-source']||((fields.type==='text/vnd.abc'||fields.type==='text/plain')&&/(^|\n)X:\s*\d+/m.test(fields.text||'')?fields.text:''));}
function mount(host,options){
 options=options||{};var wiki=options.wiki,title=options.title,t=wiki&&wiki.getTiddler&&wiki.getTiddler(title),source=options.source||raw(t&&t.fields);
 if(!source||!wiki.setText)return null;var model;try{model=parse(source);}catch(_){return null;}if(model.units.length<2)return null;
 var d=host.ownerDocument,en=wiki.getTiddlerText&&/\/en/.test(wiki.getTiddlerText('$:/language','')),word=function(da,english){return en?english:da;};
 function el(tag,text,parent){var n=d.createElement(tag);if(text)n.textContent=text;if(parent)parent.appendChild(n);return n;}
 var box=el('details','',host);box.className='huwabc-staff-groups';box.style.cssText='grid-column:1/-1;min-width:0;padding:6px;border-top:1px solid #bfd0c5;font-size:12px';el('summary',word('Partiturets gruppering','Score grouping'),box).style.cursor='pointer';
 el('p',word('Opret grupper og vælg instrumenterne i hver dropdown. Klaverets systemer og understemmer på samme system bevares.','Add groups and choose their instruments in each dropdown. Piano staves and voices sharing a staff stay together.'),box);
 var list=el('div','',box),rows=[],serial=0,status=el('p','',box);status.setAttribute('role','status');
 function refresh(){rows.forEach(function(row){row.summary.textContent=word('Instrumenter · ','Instruments · ')+row.members.size+word(' valgt',' selected');row.checks.forEach(function(pair){pair.input.checked=row.members.has(pair.id);});});}
 function add(name,members,policy){
  var row={members:new Set(members),checks:[]},wrap=el('section','',list);row.element=wrap;wrap.className='huwabc-staff-group-row';wrap.style.cssText='display:grid;grid-template-columns:minmax(85px,1fr) minmax(100px,1.3fr) auto;gap:6px;margin:6px 0;padding:6px;border:1px solid #d5dedc;border-radius:6px';
  var input=el('input','',wrap);input.type='text';input.value=name;input.maxLength=40;input.style.cssText='width:100%;min-width:0;box-sizing:border-box';input.setAttribute('aria-label',word('Gruppenavn','Group name'));row.name=input;
  var picker=el('details','',wrap);picker.className='huwabc-group-instruments';picker.style.cssText='position:relative;min-width:0';row.summary=el('summary','',picker);row.summary.style.cssText='cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  var choices=el('div','',picker);choices.style.cssText='position:absolute;top:100%;right:0;z-index:20;width:270px;max-width:75vw;max-height:230px;overflow:auto;background:white;color:#173c3e;border:1px solid #a5bdb2;box-shadow:0 6px 20px #0002;padding:8px;box-sizing:border-box';
  model.units.forEach(function(unit){var label=el('label','',choices);label.style.cssText='display:flex;align-items:center;gap:6px;font-size:12px;padding:3px';var check=el('input','',label);check.type='checkbox';check.setAttribute('aria-label',unit.label);el('span',unit.label,label);row.checks.push({id:unit.id,input:check});check.addEventListener('change',function(){if(check.checked){rows.forEach(function(other){other.members.delete(unit.id);});row.members.add(unit.id);}else row.members.delete(unit.id);refresh();});});
  var remove=el('button','×',wrap);remove.type='button';remove.setAttribute('aria-label',word('Fjern gruppe','Remove group'));remove.title=word('Fjern gruppe','Remove group');remove.addEventListener('click',function(){rows.splice(rows.indexOf(row),1);wrap.remove();refresh();});
  var flags=el('div','',wrap);flags.className='huwabc-group-policy';flags.style.cssText='grid-column:1/-1;display:flex;gap:14px;flex-wrap:wrap';
  function toggle(text,key){var label=el('label','',flags);label.style.cssText='display:flex;align-items:center;gap:4px';var check=el('input','',label);check.type='checkbox';check.checked=!!policy[key];check.setAttribute('aria-label',text);el('span',text,label);return check;}
  row.bracket=toggle(word('Klamme','Bracket'),'bracket');row.barlines=toggle(word('Gennemgående taktstreger','Joined barlines'),'barlines');rows.push(row);refresh();return row;
 }
 function populate(value){list.textContent='';rows=[];var s=initial(model,value);s.order.forEach(function(name){add(name,model.units.filter(function(unit){return s.assignments[unit.id]===name;}).map(function(unit){return unit.id;}),s.groups[name]);});}
 populate(t.fields[FIELD]);
 var actions=el('div','',box);actions.style.cssText='display:flex;flex-wrap:wrap;gap:6px';
 var plus=el('button',word('+ Tilføj gruppe','+ Add group'),actions);plus.type='button';plus.addEventListener('click',function(){var name;do{name=word('Gruppe ','Group ')+(++serial);}while(rows.some(function(row){return row.name.value===name;}));add(name,[],{bracket:true,barlines:false});});
 var save=el('button',word('Gem gruppering','Save grouping'),actions);save.type='button';save.addEventListener('click',function(){try{var s={version:1,assignments:Object.create(null),groups:Object.create(null),order:[]};model.units.forEach(function(unit){s.assignments[unit.id]='';});rows.forEach(function(row){var name=row.name.value.trim();if(!name||/[\r\n\x00-\x1f]/.test(name))throw Error(word('Giv hver gruppe et navn.','Name each group.'));if(Object.prototype.hasOwnProperty.call(s.groups,name))throw Error(word('Grupperne skal have forskellige navne.','Group names must be distinct.'));s.order.push(name);s.groups[name]={bracket:row.bracket.checked,barlines:row.barlines.checked};row.members.forEach(function(id){s.assignments[id]=name;});});apply(source,s);write(wiki,title,source,s);status.textContent=word('Grupperingen er gemt. Gem også wikien for at beholde valget.','Grouping saved. Save the wiki to keep the setting.');if(options.onChange)options.onChange();}catch(e){status.textContent=e.message;}});
 var reset=el('button',word('Brug kildens gruppering','Use source grouping'),actions);reset.type='button';reset.addEventListener('click',function(){write(wiki,title,source,null);populate(null);status.textContent=word('Kildens gruppering er gendannet.','Source grouping restored.');if(options.onChange)options.onChange();});
 return {element:box,destroy:function(){box.remove();}};
}
exports.FIELD=FIELD;exports.parse=parse;exports.initial=initial;exports.apply=apply;exports.raw=raw;exports.mount=mount;exports.voiceOrder=voiceOrder;exports.remap=remap;exports.project=project;
})();
