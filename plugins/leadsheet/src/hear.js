/*\
title: $:/plugins/huwiki/leadsheet/hear.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// Basic Pitch, a small neural network from Spotify that is trained to hear
// notes, also several at once. Copyright 2022 Spotify AB, Apache License 2.0.
// The weights are Spotify's own (ICASSP 2022). The arithmetic around them is
// written again here in plain JavaScript, so nothing has to be downloaded and
// the sound stays in the browser. See the licence next to the weights.
var RATE=22050,SIZE=43844,FRAMES=172,EDGE=15,BINS=309,STACK=264,KEYS=88;
var STEP=SIZE-2*EDGE*256;
exports.RATE=RATE;exports.LOW=21;exports.KEYS=KEYS;
// Seconds from one row to the next.
exports.STEP=STEP/RATE/(FRAMES-2*EDGE);
var ORDER=[["low",256],["re",9216],["im",9216],["root",309],["onset1",6400],["onset1b",32],["contour1",7488],["contour1b",8],["contour2",200],["contour2b",1],["note1",1568],["note1b",32],["note2",672],["note2b",1],["onset2",297],["onset2b",1]];
// base64 of 32 bit floating point numbers, lowest byte first
exports.weights=function(base64){
 var text=typeof atob==="function"?atob(base64):Buffer.from(base64,"base64").toString("binary"),bytes=new Uint8Array(text.length),out={},at=0;for(var i=0;i<bytes.length;i++)bytes[i]=text.charCodeAt(i);
 var view=new DataView(bytes.buffer),all=new Float32Array(bytes.length/4);for(i=0;i<all.length;i++)all[i]=view.getFloat32(4*i,true);
 ORDER.forEach(function(o){out[o[0]]=all.slice(at,at+o[1]);at+=o[1];});if(at!==all.length)throw Error("hear-weights");return out;
};
// ---- the sound as 309 bins, three for each semitone ----
function spectrum(w,x){
 var mag=new Float32Array(FRAMES*BINS),hop=256,signal=x;
 for(var octave=0;octave<9;octave++){
  var n=signal.length,at=function(i){if(i<0)i=-i;if(i>=n)i=2*(n-1)-i;return signal[i];},pad=new Float32Array(n+256);
  for(var i=0;i<128;i++){pad[i]=at(i-128);pad[n+128+i]=at(n+i);}pad.set(signal,128);
  // The highest octave comes first. Of the lowest, only the upper part is used.
  var first=(8-octave)*36-15;
  for(var b=0;b<36;b++){
   var bin=first+b;if(bin<0)continue;var k=b*256,root=w.root[bin];
   for(var t=0;t<FRAMES;t++){var re=0,im=0,p=t*hop;for(var j=0;j<256;j++){var v=pad[p+j];re+=v*w.re[k+j];im+=v*w.im[k+j];}mag[t*BINS+bin]=(re*re+im*im)*root*root;}
  }
  if(octave===8)break;
  // Half the rate for the next octave.
  var half=new Float32Array(Math.floor((n+254-256)/2)+1);
  for(i=0;i<half.length;i++){var s=0,q=2*i-127,from=Math.max(0,-q),to=Math.min(256,n-q);for(j=from;j<to;j++)s+=signal[q+j]*w.low[j];half[i]=s;}
  signal=half;hop/=2;
 }
 var min=Infinity,max=-Infinity;for(i=0;i<mag.length;i++){var d=10*Math.log10(mag[i]+1e-10);mag[i]=d;if(d<min)min=d;}
 for(i=0;i<mag.length;i++){mag[i]-=min;if(mag[i]>max)max=mag[i];}
 for(i=0;i<mag.length;i++)mag[i]=(max?mag[i]/max:0)*2.480741024017334-0.8769183158874512;
 return mag;
}
// Each layer holds the bins and their overtones, one place for each.
var SHIFTS=[-36,0,36,57,72,84,93,101];
function stack(mag){
 return SHIFTS.map(function(shift){var out=new Float32Array(FRAMES*STACK);for(var t=0;t<FRAMES;t++)for(var f=0;f<STACK;f++){var g=f+shift;if(g>=0&&g<BINS)out[t*STACK+f]=mag[t*BINS+g];}return out;});
}
// The one thing that takes time: out[j..] += v * in[i..], n numbers. Written as
// WebAssembly by hand, four at a time. Without it plain JavaScript does the same.
//  (func (param $out i32) (param $in i32) (param $v f32) (param $n i32)) in f32x4
var CODE=[0,97,115,109,1,0,0,0, 1,8,1,96,4,127,127,125,127,0, 3,2,1,0, 5,3,1,0,64, 7,9,2,1,109,2,0,1,97,0,0, 10,67,1,65,1,1,123,
 32,2,253,19,33,4, 3,64, 32,0,32,0,253,0,2,0, 32,4,32,1,253,0,2,0,253,230,1, 253,228,1, 253,11,2,0,
 32,0,65,16,106,33,0, 32,1,65,16,106,33,1, 32,3,65,4,107,34,3, 65,0,74,13,0, 11,11];
var engine=null;
function start(){
 if(engine)return engine;
 try{var made=new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(CODE)),{}).exports;engine={memory:made.m,add:made.a};}
 catch(e){engine={plain:true};}
 return engine;
}
exports.plain=function(on){engine=on?{plain:true}:null;};
exports.fast=function(){return !start().plain;};
// ins: layers of FRAMES × width. Returns `outs` layers of FRAMES × width/stride.
// Every row is laid out as `stride` rows with each stride'th number, and room at
// both ends, so that all sums run through neighbouring numbers.
function convolve(ins,width,weights,bias,outs,high,wide,stride,padT,padF){
 var w2=Math.floor((width+2*padF-wide)/stride)+1,margin=Math.ceil(wide/stride)+4,row=Math.ceil((Math.ceil(width/stride)+2*margin)/4)*4,room=Math.ceil(w2/4)*4,e=start();
 var layer=row*stride*FRAMES,need=(ins.length*layer+room*FRAMES)*4,buffer;
 if(e.plain)buffer=new ArrayBuffer(need);else{if(e.memory.buffer.byteLength<need)e.memory.grow(Math.ceil((need-e.memory.buffer.byteLength)/65536));buffer=e.memory.buffer;}
 var all=new Float32Array(buffer,0,need/4),sum=ins.length*layer,result=[];all.fill(0,0,sum);
 ins.forEach(function(x,c){for(var t=0;t<FRAMES;t++)for(var f=0;f<width;f++)all[c*layer+(t*stride+f%stride)*row+margin+(f-f%stride)/stride]=x[t*width+f];});
 for(var o=0;o<outs;o++){
  all.fill(bias[o],sum,sum+room*FRAMES);
  for(var c=0;c<ins.length;c++)for(var h=0;h<high;h++)for(var k=0;k<wide;k++){
   var v=weights[((o*ins.length+c)*high+h)*wide+k],shift=k-padF,phase=((shift%stride)+stride)%stride,first=margin+(shift-phase)/stride;
   for(var t=Math.max(0,padT-h),end=Math.min(FRAMES,FRAMES+padT-h);t<end;t++){
    var i=c*layer+((t+h-padT)*stride+phase)*row+first,j=sum+t*room;
    if(e.plain)for(var n=j+w2;j<n;)all[j++]+=v*all[i++];else e.add(j*4,i*4,v,w2);
   }
  }
  var out=new Float32Array(FRAMES*w2);for(t=0;t<FRAMES;t++)out.set(all.subarray(sum+t*room,sum+t*room+w2),t*w2);result.push(out);
 }
 return result;
}
function relu(l){l.forEach(function(x){for(var i=0;i<x.length;i++)if(x[i]<0)x[i]=0;});return l;}
function squash(x){for(var i=0;i<x.length;i++)x[i]=1/(1+Math.exp(-x[i]));return x;}
// Two seconds of sound: {note, onset}, each FRAMES × 88 numbers from 0 to 1.
exports.window=function(w,x){
 var layers=stack(spectrum(w,x));
 var contour=squash(convolve(relu(convolve(layers,STACK,w.contour1,w.contour1b,8,3,39,1,1,19)),STACK,w.contour2,w.contour2b,1,5,5,1,2,2)[0]);
 var note=squash(convolve(relu(convolve([contour],STACK,w.note1,w.note1b,32,7,7,3,3,2)),KEYS,w.note2,w.note2b,1,7,3,1,3,1)[0]);
 var onset=squash(convolve([note].concat(relu(convolve(layers,STACK,w.onset1,w.onset1b,32,5,5,3,2,1))),KEYS,w.onset2,w.onset2b,1,3,3,1,1,1)[0]);
 return {note:note,onset:onset};
};
// Twice as many samples: the workshop keeps its sound at 11025 a second.
var HALF=(function(){var out=[];for(var i=0;i<12;i++){var x=i+.5;out.push(Math.sin(Math.PI*x)/(Math.PI*x)*(.5+.5*Math.cos(Math.PI*x/12)));}return out;})();
exports.twice=function(x){
 var out=new Float32Array(x.length*2);
 for(var i=0;i<x.length;i++){out[2*i]=x[i];var s=0;for(var k=0;k<12;k++)s+=HALF[k]*((x[i-k]||0)+(x[i+1+k]||0));out[2*i+1]=s;}
 return out;
};
// A whole recording at 22050 samples a second. Yields progress from 0 to 1.
// Returns {note:[Float32Array(88)], onset:[…], step}.
exports.listen=function*(w,samples){
 var rows={note:[],onset:[],step:exports.STEP},total=samples.length+EDGE*256;
 for(var from=0;from<total;from+=STEP){
  var x=new Float32Array(SIZE);for(var i=0;i<SIZE;i++){var at=from+i-EDGE*256;if(at>=0&&at<samples.length)x[i]=samples[at];}
  var r=exports.window(w,x);for(var t=EDGE;t<FRAMES-EDGE;t++){rows.note.push(r.note.slice(t*KEYS,t*KEYS+KEYS));rows.onset.push(r.onset.slice(t*KEYS,t*KEYS+KEYS));}
  yield Math.min(1,(from+STEP)/total);
 }
 return rows;
};
})();
