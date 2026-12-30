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
var Align=require("$:/plugins/huwiki/audiosuite-abc/align.js");
var WEIGHTS="$:/plugins/huwiki/leadsheet/basic-pitch-weights",weights=null;
exports.KINDS=Lead.KINDS;
exports.LONGEST=600;
// How far the recording lies from concert pitch, in cents from -50 to 50. sure:
// 0 to 1, how much its tones agree. The model hears a tone between two keys of
// the piano as both of them, so the sound is moved onto the keys first.
exports.tuning=function(samples){
 var N=8192,re,im,x=0,y=0,all=0,jump=Math.max(4096,Math.floor(samples.length/240)),i,k;
 for(var at=0;at+N/2<=samples.length;at+=jump){
  re=new Float32Array(N);im=new Float32Array(N);for(i=0;i<N/2;i++)re[i]=samples[at+i]*(.5-.5*Math.cos(4*Math.PI*i/N));Align.fft(re,im);
  var m=new Float32Array(N/2),top=0;for(k=0;k<N/2;k++){m[k]=Math.hypot(re[k],im[k]);if(m[k]>top)top=m[k];}if(top<1)continue;
  var a=0,b=0;for(k=Math.ceil(110*N/11025);k<1400*N/11025;k++){
   if(m[k]<top*.08||m[k]<=m[k-1]||m[k]<m[k+1])continue;
   var l=Math.log(m[k-1]+1e-9),c=Math.log(m[k]),r=Math.log(m[k+1]+1e-9),f=(k+.5*(l-r)/(l-2*c+r))*11025/N,part=2*Math.PI*12*Math.log2(f/440),w=Math.sqrt(m[k]);a+=w*Math.cos(part);b+=w*Math.sin(part);
  }
  x+=a;y+=b;all+=Math.hypot(a,b);
 }
 return all?{cents:Math.atan2(y,x)/(2*Math.PI)*100,sure:Math.hypot(x,y)/all}:{cents:0,sure:0};
};
// 48,000 samples a second played as 44,100, or the other way round, moves every
// tone 147 cents: 47 from the nearest key. Gives the right speed, or 0.
exports.speed=function(tuning){return tuning.sure<.8?0:Math.abs(tuning.cents+46.7)<5?48000/44100:Math.abs(tuning.cents-46.7)<5?44100/48000:0;};
function moved(x,ratio){var n=Math.floor((x.length-1)/ratio),out=new Float32Array(n);for(var i=0;i<n;i++){var p=i*ratio,k=Math.floor(p);out[i]=x[k]+(x[k+1]-x[k])*(p-k);}return out;}
// samples: 11025 a second, one channel. Yields progress from 0 to 1. offset:
// seconds before the first sample.
exports.listen=function*(samples,offset){
 var top=0,i;for(i=0;i<samples.length;i++)if(Math.abs(samples[i])>top)top=Math.abs(samples[i]);
 if(top<.002)throw Error("silent");if(samples.length/11025>exports.LONGEST+1)throw Error("too-long");
 if(!weights)weights=Hear.weights($tw.wiki.getTiddlerText(WEIGHTS,"").trim());
 var tuning=exports.tuning(samples),ratio=tuning.sure>.6&&Math.abs(tuning.cents)>8?Math.pow(2,-tuning.cents/1200):1,sound=Hear.twice(samples);
 var rows=yield* Hear.listen(weights,ratio===1?sound:moved(sound,ratio));rows.step*=ratio;
 var heard=Lead.hear(rows,offset);heard.onset=rows.onset;heard.step=rows.step;heard.tuning=tuning;if(!heard.melody.length&&!heard.bass.length)throw Error("no-notes");
 return heard;
};
exports.write=Lead.write;
// The notes of the line that is written, as the workshop knows them.
exports.heard=function(sheet,what){return {notes:Lead.shape(what==="bass"?sheet.bass:sheet.melody),seconds:sheet.seconds};};
})();
