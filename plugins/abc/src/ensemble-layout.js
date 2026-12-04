/*\
title: $:/plugins/huwiki/abc/ensemble-layout.js
type: application/javascript
module-type: library
\*/
'use strict';
const Engraving=require('$:/plugins/huwiki/abc/engraving-rules.js');
// Reserve the same instrument-name gutter on every system. Only displayed labels
// are shortened after engraving; note positions and the saved ABC are untouched.
exports.prepare=function(tune,compact){
 tune._ensembleCompact=!!compact;
 Engraving.prepare(tune,{'abc-parts-new-line':'no'});
 const lines=(tune.lines||[]).filter(l=>l.staff),first=lines[0];if(!first)return;
 const full=first.staff.map(s=>(s.title||[]).slice()),labels=[];
 for(const line of lines)line.staff.forEach((staff,i)=>{
  const original=(staff.title||[]).slice();
  labels.push(...(full[i]||[]).map((name,j)=>original[j]||name));
  if(!compact&&full[i]?.length)staff.title=full[i].slice();
 });
 tune._ensembleDisplayLabels=labels;
};
exports.finish=function(tune,root,shortNames){
 const labels=tune._ensembleDisplayLabels||[];
 const nodes=[...root.querySelectorAll('.abcjs-voice-name')];
 const edge=Math.max(0,...nodes.map(n=>{const b=n.getBBox();return b.x+b.width;}));
 const edges=new Map();
 if(tune._ensembleCompact)nodes.forEach(n=>{const b=n.getBBox(),svg=n.ownerSVGElement;edges.set(svg,Math.max(edges.get(svg)||0,b.x+b.width));});
 nodes.forEach((node,i)=>{
  const labelEdge=tune._ensembleCompact?edges.get(node.ownerSVGElement):edge;
  const value=shortNames?shortNames[i%shortNames.length]:labels[i];
  if(value){const text=node.matches('text')?node:node.querySelector('text');if(text){text.setAttribute('text-anchor','end');text.setAttribute('x',labelEdge);const span=text.querySelector('tspan');if(span){span.setAttribute('x',labelEdge);span.textContent=value;}else text.textContent=value;}}
 });
};

exports.render=function(ABC,root,source,options){
 options=options||{};
 const tune=ABC.renderAbc(root,source,{responsive:'resize',staffwidth:1100,paddingleft:10,paddingright:10,paddingtop:16,paddingbottom:20,add_classes:true,partsBox:true,format:{stretchlast:true},...options,afterParsing:exports.prepare})[0];
 exports.finish(tune,root,options.shortNames);return tune;
};
