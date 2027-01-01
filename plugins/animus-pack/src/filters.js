/*\
title: $:/plugins/huwiki/animus-pack/filters.js
type: application/javascript
module-type: filteroperator
\*/
"use strict";
const P=()=>require("$:/plugins/huwiki/animus-pack/pack.js");
// Titles that the pack's file holds exactly as they are in the wiki
exports.animuspackheld=(source,operator)=>{
 const out=[],p=$tw.browser?P():null,not=operator.prefix==="!";
 source((t,title)=>{if((p?p.held(title):false)!==not)out.push(title);});return out;
};
exports.animuspackfilms=()=>$tw.browser?P().animations():[];
exports.animuspackmissing=()=>$tw.browser?P().missing():[];
exports.animuspackweight=source=>{const out=[];source((t,title)=>{const w=P().weigh(P().collect([title]));out.push(w>=950000?Math.round(w/1e6)+" MB":Math.max(1,Math.round(w/1000))+" KB");});return out;};
