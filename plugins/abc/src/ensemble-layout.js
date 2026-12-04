/*\
title: $:/plugins/huwiki/abc/ensemble-layout.js
type: application/javascript
module-type: library
\*/
'use strict';
// Reserve the same instrument-name gutter on every system. Only displayed labels
// are shortened after engraving; note positions and the saved ABC are untouched.
exports.prepare=function(tune){
 const lines=(tune.lines||[]).filter(l=>l.staff),first=lines[0];if(!first)return;
 const full=first.staff.map(s=>(s.title||[]).slice()),labels=[];
 for(const line of lines)line.staff.forEach((staff,i)=>{
  const original=(staff.title||[]).slice();
  labels.push(...(full[i]||[]).map((name,j)=>original[j]||name));
  if(full[i]?.length)staff.title=full[i].slice();
 });
 tune._ensembleDisplayLabels=labels;
};
exports.finish=function(tune,root,shortNames){
 const labels=tune._ensembleDisplayLabels||[];
 const nodes=[...root.querySelectorAll('.abcjs-voice-name')];
 const edge=Math.max(0,...nodes.map(n=>{const b=n.getBBox();return b.x+b.width;}));
 nodes.forEach((node,i)=>{
  const value=shortNames?shortNames[i%shortNames.length]:labels[i];
  if(value){const text=node.matches('text')?node:node.querySelector('text');if(text){text.setAttribute('text-anchor','end');text.setAttribute('x',edge);const span=text.querySelector('tspan');if(span){span.setAttribute('x',edge);span.textContent=value;}else text.textContent=value;}}
 });
};
