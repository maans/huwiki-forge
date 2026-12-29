/*\
title: $:/plugins/huwiki/audiosuite-abc/listen.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// What is heard in the recording, measured against the written notes. Pure
// functions: no DOM, network or wiki. Samples are mono at Align.RATE.
var Align=require("$:/plugins/huwiki/audiosuite-abc/align.js"),RATE=Align.RATE,SIZE=2048,PAD=4096,HOP=256,REACH=1.7;
exports.REACH=REACH;
// Average down to about 11 kHz mono: plenty for pitches and attacks.
exports.mono=function(buffer){
 var ratio=buffer.sampleRate/RATE,out=new Float32Array(Math.floor(buffer.length/ratio));
 for(var c=0;c<buffer.numberOfChannels;c++){
  var data=buffer.getChannelData(c);
  for(var i=0;i<out.length;i++){var a=Math.floor(i*ratio),b=Math.max(a+1,Math.floor((i+1)*ratio)),sum=0;for(var k=a;k<b;k++)sum+=data[k];out[i]+=sum/(b-a)/buffer.numberOfChannels;}
 }
 return out;
};
exports.peak=function(samples){var p=0;for(var i=0;i<samples.length;i++){var v=Math.abs(samples[i]);if(v>p)p=v;}return p;};
// Lowest and highest sample between two times.
exports.range=function(samples,from,to){
 var a=Math.max(0,Math.floor(from*RATE)),b=Math.min(samples.length,Math.max(a+1,Math.ceil(to*RATE))),lo=0,hi=0;
 for(var i=a;i<b;i++){var v=samples[i];if(v<lo)lo=v;if(v>hi)hi=v;}
 return [lo,hi];
};
// Loudness around a time, 0 to 1 over the 45 dB below the loudest sample.
exports.loudness=function(samples,time,peak){
 var a=Math.max(0,Math.floor((time-.03)*RATE)),b=Math.min(samples.length,Math.floor((time+.03)*RATE)),sum=0;
 if(b<=a||!peak)return 0;
 for(var i=a;i<b;i++)sum+=samples[i]*samples[i];
 var db=20*Math.log10(Math.sqrt(sum/(b-a))/peak+1e-9);
 return Math.max(0,Math.min(1,(db+45)/42));
};
// Follow each written note within 1.7 semitones. The search is guided by the
// score, so several parts can sound together. If nothing clear is heard near
// the written pitch, that stretch is left empty instead of being guessed.
// notes: [{pitch,from,to}] in MIDI numbers and seconds, sorted by from.
// Returns, for each note, [[time, pitch or null], ...]. Yields progress.
exports.follow=function*(samples,notes,shift){
 var out=notes.map(function(){return [];}),win=new Float32Array(SIZE),i,k,peak=0,frames=[];
 for(i=0;i<SIZE;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/SIZE);
 var live=[],next=0,total=Math.floor(samples.length/HOP),re=new Float32Array(PAD),im=new Float32Array(PAD),mag=new Float32Array(PAD/2);
 function level(hz){var x=hz*PAD/RATE,b=Math.floor(x);return b+1<mag.length?mag[b]+(mag[b+1]-mag[b])*(x-b):0;}
 for(i=0;i<total;i++){
  var time=i*HOP/RATE;
  while(next<notes.length&&notes[next].from<=time)live.push(next++);
  live=live.filter(function(n){return notes[n].to>time;});
  if(!live.length)continue;
  re.fill(0);im.fill(0);var start=i*HOP-SIZE/2;
  for(k=0;k<SIZE;k++)re[k]=(samples[start+k]||0)*win[k];
  Align.fft(re,im);
  for(k=0;k<PAD/2;k++)mag[k]=Math.sqrt(re[k]*re[k]+im[k]*im[k]);
  live.forEach(function(n){
   var target=notes[n].pitch+(shift||0),steps=Math.round(REACH*20),best=-1,at=0,sum=0,row=[];
   for(var s=-steps;s<=steps;s++){
    var hz=440*Math.pow(2,(target+s/20-69)/12),value=level(hz)+.6*level(2*hz)+.35*level(3*hz)+.2*level(4*hz);
    row.push(value);sum+=value;if(value>best){best=value;at=row.length-1;}
   }
   var mean=sum/row.length,pitch=null;
   if(at>0&&at<row.length-1&&best>mean*1.45){
    var a=row[at-1],b=row[at],c=row[at+1],d=a-2*b+c,fine=d?.5*(a-c)/d:0;
    pitch=target+(at-steps+fine)/20;
    // Overtones of another note can imitate this one. Its own ground tone must
    // be there too, except for bass notes that small microphones lose.
    var ground=440*Math.pow(2,(pitch-69)/12);
    if(target>=52&&level(ground)<.1*Math.max(level(2*ground),level(3*ground)))pitch=null;
   }
   peak=Math.max(peak,best);frames.push([n,time,pitch,best]);
  });
  if(i%40===39)yield i/total;
 }
 frames.forEach(function(f){out[f[0]].push([f[1],f[3]>peak*.012?f[2]:null]);});
 // A single stray frame is not a tone.
 out.forEach(function(row){
  for(var j=0;j<row.length;j++){
   var before=j?row[j-1][1]:null,after=j+1<row.length?row[j+1][1]:null,v=row[j][1];
   if(v!==null&&!(before!==null&&Math.abs(before-v)<.8)&&!(after!==null&&Math.abs(after-v)<.8))row[j]=[row[j][0],null];
  }
 });
 return out;
};
exports.name=function(pitch,flats){
 return (flats?["C","D♭","D","E♭","E","F","G♭","G","A♭","A","B♭","B"]:["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"])[((pitch%12)+12)%12]+(Math.floor(pitch/12)-1);
};
})();
