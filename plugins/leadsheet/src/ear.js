/*\
title: $:/plugins/huwiki/leadsheet/ear.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// What the workshop in AudioSuite ABC uses when this plugin is installed.
// AudioSuite ABC works without it and then writes one voice.
var Hear=require("$:/plugins/huwiki/leadsheet/hear.js"),Lead=require("$:/plugins/huwiki/leadsheet/lead.js");
var WEIGHTS="$:/plugins/huwiki/leadsheet/basic-pitch-weights",weights=null;
exports.KINDS=Lead.KINDS;
exports.LONGEST=600;
// samples: 11025 a second, one channel. Yields progress from 0 to 1. offset:
// seconds before the first sample.
exports.listen=function*(samples,offset){
 var top=0,i;for(i=0;i<samples.length;i++)if(Math.abs(samples[i])>top)top=Math.abs(samples[i]);
 if(top<.002)throw Error("silent");if(samples.length/11025>exports.LONGEST+1)throw Error("too-long");
 if(!weights)weights=Hear.weights($tw.wiki.getTiddlerText(WEIGHTS,"").trim());
 var rows=yield* Hear.listen(weights,Hear.twice(samples));
 var heard=Lead.hear(rows,offset);heard.onset=rows.onset;heard.step=rows.step;if(!heard.melody.length&&!heard.bass.length)throw Error("no-notes");
 return heard;
};
exports.write=Lead.write;
// The notes of the line that is written, as the workshop knows them.
exports.heard=function(sheet,what){return {notes:Lead.shape(what==="bass"?sheet.bass:sheet.melody),seconds:sheet.seconds};};
})();
