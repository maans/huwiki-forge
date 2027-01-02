/*\
title: $:/plugins/huwiki/audiosuite-abc/transcribe.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// From a recording to ABC, without a score. Pure functions: no DOM, network or
// wiki. Samples are mono at Align.RATE. One melody at a time is written down.
var Align=require("$:/plugins/huwiki/audiosuite-abc/align.js"),RATE=Align.RATE;
var SIZE=1200,PAD=4096,HOP=128,LOW=43,HIGH=88,FINE=5;
// ---- 1. Which note sounds when ------------------------------------------
// Yields progress from 0 to 1. Returns {notes:[{pitch,from,to,level,clear}],
// tuning, seconds}, with pitch as a MIDI number and times in seconds.
exports.notes=function*(samples){
 if(samples.length>RATE*600)throw Error("too-long");
 var total=Math.max(1,Math.floor(samples.length/HOP)),count=(HIGH-LOW+1)*FINE,i,k,h,p;
 var win=new Float32Array(SIZE),re=new Float32Array(PAD),im=new Float32Array(PAD),mag=new Float32Array(PAD/2);
 for(i=0;i<SIZE;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/SIZE);
 var weights=[1,.75,.55,.4,.3,.22,.16],bins=[];
 for(p=0;p<count;p++){var hz=440*Math.pow(2,(LOW+(p-2)/FINE-69)/12);bins.push(weights.map(function(w,j){return hz*(j+1)*PAD/RATE;}));}
 var sal=new Float32Array(total*count),energy=new Float32Array(total),flux=new Float32Array(total),old=new Float32Array(PAD/2),peak=0;
 for(i=0;i<total;i++){
  re.fill(0);im.fill(0);var start=i*HOP-SIZE/2,e=0;
  for(k=0;k<SIZE;k++){var v=samples[start+k]||0;re[k]=v*win[k];e+=v*v*win[k];}
  energy[i]=Math.sqrt(e/SIZE*2);peak=Math.max(peak,energy[i]);
  Align.fft(re,im);
  var rise=0;
  for(k=1;k<PAD/2;k++){var m=Math.sqrt(re[k]*re[k]+im[k]*im[k]);mag[k]=Math.sqrt(m);var g=Math.log1p(8*m);if(k>8)rise+=Math.max(0,g-old[k]);old[k]=g;}
  flux[i]=rise;
  for(p=0;p<count;p++){
   var sum=0,b=bins[p];
   for(h=0;h<b.length;h++){var x=b[h],q=Math.floor(x);if(q+1>=mag.length)break;sum+=weights[h]*(mag[q]+(mag[q+1]-mag[q])*(x-q));}
   // A tone an octave too low has nothing at its odd overtones.
   var half=bins[p][0],f1=mag[Math.round(half)]||0,f2=mag[Math.round(half*2)]||0,f3=mag[Math.round(half*3)]||0;
   if(f1+f3<.5*f2)sum*=.72;
   // A tone an octave too high leaves the real one's own overtones unexplained.
   var s1=mag[Math.round(half*.5)]||0,s3=mag[Math.round(half*1.5)]||0;
   if(Math.min(s1,s3)>.45*f1)sum*=.82;
   sal[i*count+p]=sum;
  }
  if(i%60===59)yield .8*i/total;
 }
 if(peak<1e-4)throw Error("silent");
 // The whole recording may be a little high or low. Find that first.
 var tune=new Float32Array(FINE);
 for(i=0;i<total;i++)if(energy[i]>peak*.08){var best=0,at=0;for(p=0;p<count;p++)if(sal[i*count+p]>best){best=sal[i*count+p];at=p;}tune[at%FINE]+=energy[i];}
 // Two neighbouring fifths together, so that a tuning between them is found too.
 var tuning=0,most=-1;for(k=0;k<FINE;k++){var t=tune[k]+.5*(tune[(k+1)%FINE]+tune[(k+FINE-1)%FINE]);if(t>most){most=t;tuning=k;}}
 var offset=tuning-2,states=HIGH-LOW+1,S=states+1;
 var emit=new Float32Array(total*S);
 for(i=0;i<total;i++){
  var top=0,mean=0,row=new Float32Array(states);
  for(k=0;k<states;k++){var c=0;for(var d=-2;d<=2;d++){p=k*FINE+2+offset+d;if(p>=0&&p<count)c=Math.max(c,sal[i*count+p]*(d===0?1:Math.abs(d)===1?.97:.88));}row[k]=c;top=Math.max(top,c);mean+=c/states;}
  var loud=energy[i]/peak;
  for(k=0;k<states;k++)emit[i*S+k]=top>0?(row[k]-top)/(top-mean+1e-6):-1;
  emit[i*S+states]=loud<.03?0.2:loud<.07?-.35:-.9; // silence
 }
 yield .85;
 var path=course(emit,total,S,null);
 yield .9;
 // A melody keeps to a range. Prefer that range, so that a bass tone or an
 // octave below is not taken for the melody.
 var hist=new Float64Array(states),sum2=0;
 for(i=0;i<total;i++)if(path[i]<states){hist[path[i]]+=energy[i];sum2+=energy[i];}
 var mid=0,run=0;while(mid<states-1&&(run+=hist[mid])<sum2*.55)mid++;
 var prior=new Float32Array(S);for(k=0;k<states;k++)prior[k]=-.045*Math.max(0,Math.abs(k-mid)-6)-(k<mid-9?.25:0);
 path=course(emit,total,S,prior);
 yield .95;
 // Attacks: a clear rise compared with the time around it.
 var attacks=exports.attacks(flux,energy,peak);
 var notes=[],from=0;
 for(i=1;i<=total;i++){
  var cut=i===total||path[i]!==path[i-1];
  // The same tone struck again.
  if(!cut&&path[i]!==states&&attacks[i]&&i-from>10){
   var low=Infinity;for(k=Math.max(from,i-14);k<=i;k++)low=Math.min(low,energy[k]);
   var high=0;for(k=i;k<Math.min(total,i+10);k++)high=Math.max(high,energy[k]);
   cut=high>low*1.35;
  }
  if(cut){
   if(path[i-1]!==states){var level=0,clear=0;for(k=from;k<i;k++){level=Math.max(level,energy[k]);clear-=emit[k*S+path[k]];}
    var struck=false;for(k=Math.max(0,from-6);k<=Math.min(total-1,from+6);k++)if(attacks[k])struck=true;
    notes.push({struck:struck,pitch:LOW+path[i-1],from:from*HOP/RATE,to:i*HOP/RATE,level:level/peak,clear:1-clear/(i-from)});}
   from=i;
  }
 }
 return {notes:exports.tidy(notes),attacks:attacks,flux:flux,step:HOP/RATE,tuning:offset/FINE,seconds:samples.length/RATE};
};
// The most likely course: staying is free, moving costs, so that a short
// disturbance does not become a note.
function course(emit,total,S,prior){
 var cost=2.6,back=new Int16Array(total*S),now=new Float64Array(S),next,i,k;
 for(k=0;k<S;k++)now[k]=emit[k];
 for(i=1;i<total;i++){
  var lead=0;for(k=1;k<S;k++)if(now[k]>now[lead])lead=k;
  next=new Float64Array(S);
  for(k=0;k<S;k++){var stay=now[k],go=now[lead]-cost;if(stay>=go){next[k]=stay;back[i*S+k]=k;}else{next[k]=go;back[i*S+k]=lead;}next[k]+=emit[i*S+k]+(prior?prior[k]:0);}
  now=next;
 }
 var path=new Int16Array(total),state=0;for(k=1;k<S;k++)if(now[k]>now[state])state=k;
 for(i=total-1;i>=0;i--){path[i]=state;state=back[i*S+state];}
 return path;
}
exports.attacks=function(flux,energy,peak){
 var out=new Uint8Array(flux.length),n=flux.length;
 for(var i=2;i<n-2;i++){
  if(energy[Math.min(n-1,i+3)]<peak*.05)continue;
  var sum=0,c=0,top=true;
  for(var k=Math.max(0,i-26);k<Math.min(n,i+27);k++){sum+=flux[k];c++;if(Math.abs(k-i)<=5&&flux[k]>flux[i])top=false;}
  if(top&&flux[i]>sum/c*1.5)out[i]=1;
 }
 return out;
};
// Keys: how well each note of the scale fits, from listening experiments by
// Krumhansl and Kessler. Returns {root 0-11, minor, scale:[12 booleans]}.
var MAJOR=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],MINOR=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
exports.key=function(notes){
 var h=new Float64Array(12),best=null;notes.forEach(function(n){h[n.pitch%12]+=Math.min(1.5,n.to-n.from);});
 var last=notes[notes.length-1];if(last)h[last.pitch%12]+=Math.max(.8,h.reduce(function(a,b){return a+b;},0)*.06);
 [MAJOR,MINOR].forEach(function(profile,minor){for(var r=0;r<12;r++){
  var mx=0,my=0,xy=0,xx=0,yy=0,i;for(i=0;i<12;i++){mx+=h[i]/12;my+=profile[i]/12;}
  for(i=0;i<12;i++){var a=h[(i+r)%12]-mx,b=profile[i]-my;xy+=a*b;xx+=a*a;yy+=b*b;}
  // Tunes most often end on their own key note, and many begin there.
  var c=xy/Math.sqrt(xx*yy||1);if(last&&last.pitch%12===r)c+=.12+(notes[0].pitch%12===r?.06:0);if(!best||c>best.fit)best={root:r,minor:!!minor,fit:c};
 }});
 if(!best)best={root:0,minor:false,fit:0};
 return best;
};
exports.scale=function(key){var steps=key.minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11],out=new Array(12).fill(false);steps.forEach(function(s){out[(s+key.root)%12]=true;});return out;};
// Remove what is too short or weak to be a note, and give a slide between two
// notes to the note it belongs to.
exports.tidy=function(notes){
 var out=[];
 notes.forEach(function(n){
  var last=out[out.length-1],short=n.to-n.from<.075;
  if(n.level<.05)return;
  if(short){if(last&&n.from-last.to<.03)last.to=n.to;return;}
  out.push(Object.assign({},n));
 });
 // Far weaker than the melody: something in the accompaniment, or an echo.
 var levels=out.map(function(n){return n.level;}).sort(function(a,b){return a-b;}),usual=levels[levels.length>>1]||0;
 out=out.filter(function(n){return n.level>=usual*.3;});
 for(var w=1;w<out.length-1;w++){var o=out[w];if(!o.struck&&o.to-o.from<.3&&o.level<.55*Math.min(out[w-1].level,out[w+1].level)&&Math.abs(o.pitch-out[w-1].pitch)>1){if(o.from-out[w-1].to<.03)out[w-1].to=o.to;out.splice(w--,1);}}
 var scale=exports.scale(exports.key(out)),again=true;
 while(again){
  again=false;
  for(var i=0;i<out.length;i++){
   var a=out[i-1],n=out[i],b=out[i+1],length=n.to-n.from;
   var before=a&&n.from-a.to<.03&&Math.abs(a.pitch-n.pitch)===1&&!n.struck,after=b&&b.from-n.to<.03&&Math.abs(b.pitch-n.pitch)===1&&!b.struck;
   if(!before&&!after)continue;
   var strange=!scale[n.pitch%12];
   if(before&&after&&a.pitch===b.pitch){a.to=b.to;out.splice(i,2);}
   else if(length<.16||strange){
    if(after&&(!before||scale[b.pitch%12])){b.from=n.from;b.struck=n.struck;out.splice(i,1);}else if(before){a.to=n.to;out.splice(i,1);}else continue;
   }else continue;
   again=true;break;
  }
 }
 return out;
};

// ---- 2. Where the beats are --------------------------------------------
// Beats follow the notes that begin. The speed may drift, or change suddenly.
// slower: 2 finds beats twice as long, .5 half as long.
// A steady ear is best for steady music. A more yielding one is used only where
// the notes clearly fall better on its beats.
exports.beats=function(notes,seconds,slower){
 var best=null;
 [{wide:450,keep:14,turn:.3},{wide:300,keep:7,turn:.2},{wide:220,keep:4,turn:.12}].forEach(function(ear,x){
  var beats=listen(notes,seconds,slower,ear);if(beats.length<4){if(!best)best={beats:beats,cost:9};return;}
  var e=0,w=0;notes.forEach(function(n){if(n.from<beats[0]-.05||n.from>beats[beats.length-1]+.05)return;var p=place(beats,n.from)*4,d=p-Math.round(p),on=Math.round(p)%2;e+=d*d+(on?.02:0);w++;});
  var bend=0;for(var i=2;i<beats.length;i++)bend+=Math.pow(Math.log((beats[i]-beats[i-1])/(beats[i-1]-beats[i-2])),2);
  var cost=Math.sqrt(e/(w||1))+Math.sqrt(bend/beats.length)*.5+x*.02;
  if(!best||cost<best.cost)best={beats:beats,cost:cost};
 });
 return best.beats;
};
function listen(notes,seconds,slower,ear){
 var step=.01,n=Math.ceil(seconds/step)+1,env=new Float32Array(n),i,k,j;
 notes.forEach(function(x){
  var w=(.5+Math.min(1,x.to-x.from))*(x.struck?1:.75),at=x.from/step;
  for(var d=-8;d<=8;d++){i=Math.round(at)+d;if(i>=0&&i<n)env[i]+=w*Math.exp(-d*d/18);}
 });
 // How well each speed fits around each second, then the calmest course.
 var periods=[];for(var p=.33;p<=1.05;p*=1.03)periods.push(p/step);
 var hop=100,wide=ear.wide,slots=Math.max(1,Math.ceil(n/hop)),fit=[];
 for(var s=0;s<slots;s++){
  var a=Math.max(0,s*hop-wide),b=Math.min(n,s*hop+wide),top=1e-9,row=periods.map(function(P){
   function auto(lag){lag=Math.round(lag);var v=0;for(var q=a;q+lag<b;q++)v+=env[q]*env[q+lag];return v/(b-a);}
   var v=(auto(P)+.5*auto(P*2)+.25*auto(P*4)+.35*auto(P/2))*Math.exp(-.5*Math.pow(Math.log2(P*step/.58)/.75,2));top=Math.max(top,v);return v;
  });
  fit.push(row.map(function(v){return v/top;}));
 }
 var now=fit[0].slice(),trace=[];
 for(s=1;s<slots;s++){
  var next=[],from=[];
  for(k=0;k<periods.length;k++){
   var best=-1e9,at=k;for(j=0;j<periods.length;j++){var c=now[j]-Math.min(2.2,Math.abs(k-j)*ear.turn);if(c>best){best=c;at=j;}}
   next.push(best+fit[s][k]);from.push(at);
  }
  trace.push(from);now=next;
 }
 k=now.indexOf(Math.max.apply(null,now));var course=[k];for(s=slots-2;s>=0;s--){k=trace[s][k];course.unshift(k);}
 function period(i){return periods[course[Math.min(slots-1,Math.round(i/hop))]]*(slower||1);}
 // The best chain of beats: each lands on notes and keeps close to the speed.
 var score=new Float64Array(n),back=new Int32Array(n).fill(-1);
 for(i=0;i<n;i++){
  var P=period(i),high=0,where=-1;
  for(k=Math.round(i-P*1.45);k<=i-P*.62;k++){if(k<0)continue;var l=Math.log((i-k)/P),v=score[k]-ear.keep*l*l;if(v>high){high=v;where=k;}}
  score[i]=high+env[i];back[i]=where;
 }
 var end=-1,last=notes.length?notes[notes.length-1].from/step:n;
 for(i=Math.max(0,Math.round(last-period(last)*.3));i<Math.min(n,last+period(last)*.6);i++)if(end<0||score[i]>score[end])end=i;
 var beats=[];for(i=end;i>=0;i=back[i])beats.push(i*step);return beats.reverse();
}
// Go on with the same speed before and after the beats that were found.
function extend(beats,from,to){
 var b=beats.slice(),n=b.length;
 var a=(b[Math.min(n-1,4)]-b[0])/Math.min(n-1,4),z=(b[n-1]-b[Math.max(0,n-5)])/Math.min(n-1,4),front=0;
 while(b[0]>from+.12){b.unshift(b[0]-a);front++;}
 while(b[b.length-1]<to)b.push(b[b.length-1]+z);
 b.front=front;return b;
}
function place(beats,time){
 var n=beats.length,i=0;while(i<n-2&&beats[i+1]<=time)i++;
 return i+(time-beats[i])/(beats[i+1]-beats[i]);
}
var METERS=exports.METERS={"4/4":{beats:4},"3/4":{beats:3},"2/4":{beats:2},"5/4":{beats:5},"6/4":{beats:6},"6/8":{beats:2,compound:true},"9/8":{beats:3,compound:true},"12/8":{beats:4,compound:true},
 // Uneven beats of two and three quavers. "7/8" finds its own division.
 "5/8":{cells:5},"7/8":{cells:7},"11/8":{cells:11},"(2+3)/8":{cells:5,groups:[2,3]},"(3+2)/8":{cells:5,groups:[3,2]},
 "(2+2+3)/8":{cells:7,groups:[2,2,3]},"(3+2+2)/8":{cells:7,groups:[3,2,2]},"(2+3+2)/8":{cells:7,groups:[2,3,2]},
 "(2+2+2+3)/8":{cells:9,groups:[2,2,2,3]},"(3+2+2+2)/8":{cells:9,groups:[3,2,2,2]},"(2+2+3+2)/8":{cells:9,groups:[2,2,3,2]},"(2+3+2+2)/8":{cells:9,groups:[2,3,2,2]},"(2+2+3+2+2)/8":{cells:11,groups:[2,2,3,2,2]}};
Object.keys(METERS).forEach(function(k){var m=METERS[k];m.odd=!!m.cells;if(!m.odd)m.cells=m.beats*(m.compound?3:2);if(!m.groups&&!m.odd){m.groups=[];for(var i=0;i<m.beats;i++)m.groups.push(m.compound?3:2);}});
var DIVISIONS={5:["(2+3)/8","(3+2)/8"],7:["(2+2+3)/8","(3+2+2)/8","(2+3+2)/8"],9:["(2+2+2+3)/8","(3+2+2+2)/8","(2+2+3+2)/8","(2+3+2+2)/8"],11:["(2+2+3+2+2)/8"]};
// The quaver that runs under a tune with uneven beats, and how clearly the tune
// repeats after 4 to 12 of them.
exports.pulse=function(notes,seconds,slower){
 var best=-9,P=.22,p,i,j,step=.01,n=Math.ceil(seconds/step)+1,env=new Float32Array(n);
 for(p=.12;p<=.42;p*=1.01){var sum=0,w=0;for(i=0;i<notes.length;i++)for(j=i+1;j<notes.length&&notes[j].from-notes[i].from<1.6;j++){var one=1/(j-i);sum+=one*Math.cos(2*Math.PI*(notes[j].from-notes[i].from)/p);w+=one;}
  var v=sum/(w||1)-.25*Math.pow(Math.log2(p/.24),2);if(v>best){best=v;P=p;}}
 P*=slower||1;
 notes.forEach(function(x){for(var d=-6;d<=6;d++){i=Math.round(x.from/step)+d;if(i>=0&&i<n)env[i]+=Math.exp(-d*d/10);}});
 var L=P/step,score=new Float64Array(n),back=new Int32Array(n).fill(-1);
 for(i=0;i<n;i++){var top=0,from=-1;for(j=Math.max(0,Math.round(i-L*1.3));j<=i-L*.75;j++){var l=Math.log((i-j)/L),c=score[j]-20*l*l;if(c>top){top=c;from=j;}}score[i]=top+env[i];back[i]=from;}
 var end=n-1;for(i=n-1;i>=0&&i>n-1-L*3;i--)if(score[i]>score[end])end=i;
 var beats=[];for(i=end;i>=0;i=back[i])beats.unshift(i*step);
 var label=new Array(beats.length).fill("");notes.forEach(function(x){var at=0;beats.forEach(function(t,k){if(Math.abs(t-x.from)<Math.abs(beats[at]-x.from))at=k;});label[at]=String(x.pitch);});
 function again(lag){var same=0,w=0;for(var k=0;k+lag<label.length;k++){if(!label[k]&&!label[k+lag])continue;w++;if(label[k]===label[k+lag])same++;}return w>8?same/w:0;}
 var signs={};[4,5,6,7,8,9,11].forEach(function(N){var sum=0,w=0;[1,2,4,6,8].forEach(function(q){if(q*N<label.length*.6&&q*N<=66){sum+=again(q*N);w++;}});signs[N]=w?sum/w:0;});
 return {beats:beats,period:P,signs:signs};
};
// 5, 7, 9 or 11 when the tune clearly repeats that way, otherwise 0.
exports.uneven=function(pulse){
 var even=Math.max(pulse.signs[4],pulse.signs[6],pulse.signs[8]),best=0;[5,7,9,11].forEach(function(N){if(!best||pulse.signs[N]>pulse.signs[best])best=N;});
 return pulse.signs[best]>=.15&&pulse.signs[best]>even*1.6?best:0;
};
// In uneven bars the long notes stand at the start of the groups. Every first
// beat is tried with every division, and the best one is made stronger in v.
function phase(pos,N,groups,v){
 var hist=new Array(N).fill(0),light=new Array(N).fill(0),n=0,best=null,all=[];
 pos.forEach(function(x){var q=((Math.round(x.from)%N)+N)%N,d=x.to-x.from;if(d>1.5){hist[q]+=Math.min(3,d);n+=Math.min(3,d);}else light[q]++;});
 if(!n)return;
 (groups?[groups]:(DIVISIONS[N]||[]).map(function(k){return METERS[k].groups;})).forEach(function(g){for(var p=0;p<N;p++){
  var at=0,sum=0;g.forEach(function(x){sum+=hist[(p+at)%N];at+=x;});
  // Long notes that do not start a group speak against it.
  all.push({p:p,score:(2*sum-n)/n});
 }});
 all.forEach(function(a){if(!best||a.score>best.score)best=a;});
 all.forEach(function(a){if(a.score>best.score-.12)for(var i=a.p;i<v.length;i+=N)v[i]+=Math.max(0,1.2*(1-(best.score-a.score)/.12));});
}
// Which division has most notes at the start of its groups?
function divide(cells,hist){
 var names=DIVISIONS[cells]||[],best=names[0],top=-1;
 names.forEach(function(name){var at=0,sum=0,g=METERS[name].groups;g.forEach(function(x){sum+=hist[at]||0;at+=x;});if(sum/g.length>top){top=sum/g.length;best=name;}});
 return {name:best,score:top};
}
// How much each beat sounds like the first in a bar: long notes begin there,
// and few notes last across it.
function strength(at,count){
 var v=new Float64Array(count+1);
 at.forEach(function(n,i){
  var b=Math.round(n.from);if(b<0||b>count)return;
  if(i&&n.from-at[i-1].to>1.2&&Math.abs(n.from-b)<.25)v[b]+=1;
  if(Math.abs(n.from-b)<.2)v[b]+=1+Math.min(2,n.to-n.from)+(i===0?1.6:0)+(i===at.length-1?1.5:0);
  for(var x=Math.ceil(n.from+.3);x<n.to-.3&&x<=count;x++)v[x]-=1.2;
 });
 return v;
}
// Tunes repeat themselves, most often in whole bars. A passage that returns
// begins with a bar. Adds to v, and returns how well each lag repeats.
function repeats(at,count,v,longest){
 // Only the tone on each beat: small differences between do not matter.
 var beat=new Array(count).fill(""),lags={},i;
 at.forEach(function(n){var b=Math.floor(n.from+.12);if(b>=0&&b<count&&!beat[b]&&n.from-b<.3)beat[b]=String(n.pitch);});
 // A beat inside a long note says so, a rest too.
 for(i=0;i<count;i++)if(!beat[i])beat[i]="-";
 for(var lag=2;lag<=(longest||32)&&lag<count;lag++){
  var same=0,run=0;
  for(i=0;i+lag<=count;i++){
   var hit=i+lag<count&&beat[i]===beat[i+lag];
   if(hit){run++;if(beat[i]!=="-")same++;}
   else{if(run>=3&&beat[i-run]!=="-"){var g=Math.min(1.6,run*.3);v[i-run]+=g;v[i-run+lag]+=g;}run=0;}
  }
  lags[lag]=same/(count-lag);
 }
 return lags;
}
// The most likely bar lines. Bars may change length, but only for good reason.
function barlines(v,sizes,bias){
 var n=v.length,mean=0,i;for(i=0;i<n;i++)mean+=v[i]/n;
 var best=[];// best[i][s]: the best course with a bar line at i, after a bar of size s
 for(i=0;i<n;i++)best.push(sizes.map(function(m,s){
  var gain=v[i]-mean+(bias?bias[s]:0);
  if(i<m)return {score:gain-(i?.25:0)-s*.3,from:-1,size:s,start:true};
  var top=null;
  best[i-m].forEach(function(b,t){var c=b.score+gain-(t===s?0:4.5);if(!top||c>top.score)top={score:c,from:i-m,was:t,size:s};});
  return top;
 }));
 function course(limit){
  var end=null;for(var i=Math.max(0,n-1-Math.max.apply(null,sizes));i<n;i++)best[i].forEach(function(b,s){if((!limit||limit(i,s))&&(!end||b.score>end.score))end={score:b.score,i:i,s:s};});
  var list=[],i2=end.i,s2=end.s,sizesOut=[];
  while(true){list.unshift(i2);var b=best[i2][s2];if(b.from<0)break;sizesOut.unshift(sizes[s2]);i2=b.from;s2=b.was;}
  return {score:end.score,lines:list,sizes:sizesOut,after:sizes[end.s]};
 }
 return course();
}
// ---- 3. Keys -----------------------------------------------------------
var MAJORS=["C","Db","D","Eb","E","F","F#","G","Ab","A","Bb","B"],MINORS=["Cm","C#m","Dm","Ebm","Em","Fm","F#m","Gm","G#m","Am","Bbm","Bm"];
exports.KEYS=MAJORS.concat(MINORS);
exports.keyText=function(key){return (key.minor?MINORS:MAJORS)[key.root];};
exports.readKey=function(text){var i=exports.KEYS.indexOf(text);return i<0?null:{root:i%12,minor:i>=12};};
// One key for each bar. A new key needs several bars of evidence.
exports.keys=function(bars,main){
 var all=[];for(var i=0;i<24;i++)all.push({root:i%12,minor:i>=12});
 var logs=all.map(function(k){var pr=k.minor?MINOR:MAJOR,sc=exports.scale(k),sum=0,row=[],p;for(p=0;p<12;p++){row[p]=(sc[p]||k.minor&&p===(k.root+11)%12?1:.16)*pr[(p-k.root+12)%12];sum+=row[p];}return row.map(function(x){return Math.log(x/sum);});});
 var now=all.map(function(k){return k.root===main.root&&k.minor===main.minor?1.5:0;}),trace=[];
 bars.forEach(function(h,b){
  var lead=now.indexOf(Math.max.apply(null,now)),from=[],next=now.map(function(v,k){var jump=now[lead]-7;var use=b&&jump>v?jump:v;from.push(b&&jump>v?lead:k);for(var p=0;p<12;p++)use+=Math.min(4,h[p])*logs[k][p];return use;});
  trace.push(from);now=next;
 });
 var k=now.indexOf(Math.max.apply(null,now)),out=[];for(i=bars.length-1;i>=0;i--){out.unshift(all[k]);k=trace[i][k];}
 // The same key all the way: then the whole tune decides, with its last note.
 if(out.every(function(x){return x===out[0];}))return out.map(function(){return main;});
 return out;
};
// Beats pressed one after the other, the first on a first beat. How many are
// there in a bar? Gives {bars: one list of times for each bar, meter}, where
// meter is only told when the beats are divided in three.
exports.count=function(heard,times){
 var last=times.length-1;if(last<4)return null;
 var notes=heard.notes.filter(function(n){return n.from>times[0]-.15&&n.from<times[last]+.15;});if(notes.length<4)return null;
 var pos=notes.map(function(n){return {from:place(times,n.from),to:place(times,n.to)};});
 function off(d){var s=0;pos.forEach(function(n){var e=(n.from*d-Math.round(n.from*d))/d;s+=e*e;});return Math.sqrt(s/pos.length);}
 var compound=off(3)<off(2)*.6&&off(3)<off(4),v=strength(pos,last),mean=0,best=null;
 var lags=repeats(pos.map(function(n,x){return {from:n.from,pitch:notes[x].pitch};}),last,v,32);
 v.forEach(function(x){mean+=x/v.length;});
 (compound?[2,3]:[4,3]).forEach(function(m){
  var sum=0,n=0,again=0;for(var x=0;x<=last;x+=m){sum+=v[x]-mean;n++;}
  [1,2,4,8].forEach(function(q){again+=lags[m*q]||0;});
  var score=sum/n+Math.min(1.5,again*m*.5)*.5;if(!best||score>best.score+(compound?.5:.05))best={m:m,score:score};
 });
 var bars=[];times.forEach(function(t,i){if(i%best.m)bars[bars.length-1].push(t);else bars.push([t]);});
 return {bars:bars,meter:compound?{2:"6/8",3:"9/8"}[best.m]:""};
};
// ---- 4. Written down ---------------------------------------------------
// options, all optional: title, meter "3/4", key "Em", smallest 8|16,
// bars: [times of first beats], begins: [{time, at}]: the note at that
// time falls on quaver number `at` in its bar (1 is the first; .5 more is a
// semiquaver later), from, to: times
// where the written notes begin and end,
// slower: 2|.5, changes: [{bar, meter, key}].
exports.write=function(heard,options){
 options=options||{};var notes=heard.notes.filter(function(n){return (options.from===undefined||n.from>options.from-.06)&&(options.to===undefined||n.from<options.to);}),i,b;if(!notes.length)throw Error("no-notes");
 // A recording cut into the first note gives a stump before the real beginning.
 if(notes[1]&&notes[0].from<.05&&notes[0].to<.35&&notes[0].pitch===notes[1].pitch&&notes[1].struck){notes[1]=Object.assign({},notes[1]);notes.shift();}
 var first=notes[0].from,end=notes[notes.length-1].to,changes=(options.changes||[]).slice().sort(function(a,b){return a.bar-b.bar;});
 var pressed=(options.beats||[]).filter(function(l){return l.length;}),counts=[];
 if(pressed.length>1){
  // The number of presses tells the metre, unless another one is chosen.
  options=Object.assign({},options,{bars:pressed.map(function(l){return l[0];})});
  pressed.forEach(function(l){var m=METERS[options.meter],n=l.length;counts.push(m&&(m.odd?m.groups&&m.groups.length:m.beats)===n?options.meter:m&&m.compound?{2:"6/8",3:"9/8",4:"12/8"}[n]:METERS[n+"/4"]?n+"/4":"");});
 }else pressed=[];
 var wanted=METERS[options.meter]?options.meter:"",marked=(options.bars||[]).length>1,beats,bars=[],sure=1,compound=false,mode="beats";
 function at(b){return notes.map(function(n){return {from:place(b,n.from),to:place(b,n.to)};});}
 function off(list,d){var s=0;list.forEach(function(n){var e=n.from*d-Math.round(n.from*d);s+=e*e/d/d;});return Math.sqrt(s/list.length);}
 function set(k,field){var v="";changes.forEach(function(c){if(c.bar<=k&&c[field])v=c[field];});return v;}
 var tracked=exports.beats(notes,heard.seconds,options.slower);if(tracked.length<2)tracked=[first,first+.6];
 // bars: {beat: index of its first beat, meter}
 if(marked){
  var times=options.bars.slice().sort(function(a,b){return a-b;}),inside=[];
  for(i=1;i<times.length;i++)inside.push(notes.filter(function(n){return n.from>=times[i-1]-.05&&n.from<times[i]-.05;}).map(function(n){return Math.max(0,(n.from-times[i-1])/(times[i]-times[i-1]));}));
  // Which number of beats explains the notes in each marked bar? A bar differs
  // from its neighbours only for good reason, and the beat keeps its speed.
  var explain=function(triple,choices){
   var now=null,trace=[],parts=triple?3:2,names=choices.map(function(m){return triple?{2:"6/8",3:"9/8",4:"12/8"}[m]:m+"/4";});
   inside.forEach(function(notesIn,x){
    var T=times[x+1]-times[x],forced=set(x+1,"meter")||counts[x]||wanted,next=[],from=[];
    choices.forEach(function(m,c){
     var wrong=0;notesIn.forEach(function(f){var e=f*m*parts-Math.round(f*m*parts);wrong+=Math.min(.18,e*e*4);});
     // A beat that nobody begins, held over from a note between the beats.
     var held=0;for(var q=1;q<m;q++){var near=notesIn.filter(function(f){return Math.abs(f*m-q)<.12;}).length,just=notesIn.filter(function(f){return f*m>q-.75&&f*m<q-.2;}).length;if(!near&&just)held+=.35;}
     var own=held+wrong*4+.5*Math.pow(Math.log2(T/m/(triple?.7:.58))/.6,2)*.35+(m===5?.5:0)+(forced?names[c]===forced?-1000:0:0);
     if(!now){next.push(own);from.push(0);return;}
     var best=1e9,at=0;now.forEach(function(v,d){var before=(times[x]-times[x-1])/choices[d],cost=v+own+(d===c?0:.8)+8*Math.min(.25,Math.pow(Math.log(T/m/before),2)*2);if(cost<best){best=cost;at=d;}});
     next.push(best);from.push(at);
    });
    trace.push(from);now=next;
   });
   var c=now.indexOf(Math.min.apply(null,now)),out=[],cost=now[c];for(var y=trace.length-1;y>=0;y--){out.unshift(names[c]);c=trace[y][c];}
   return {cost:cost,list:out};
  };
  var base=wanted||"4/4",even=explain(false,[2,3,4,5,6]),triple=explain(true,[2,3,4]),list=(triple.cost+.3<even.cost?triple:even).list;
  // Uneven beats: all bars together, against the best even answer.
  if(!wanted&&!changes.some(function(c){return c.meter;})){
   var pulses=exports.pulse(notes,heard.seconds),middle0=times.slice(1).map(function(t,x){return t-times[x];}).sort(function(a,b){return a-b;})[(times.length-1)>>1],guess=Math.round(middle0/pulses.period);
   var N=[5,7,9,11].indexOf(guess)>=0&&Math.abs(middle0/pulses.period-guess)<.3?guess:0;
   if(N){
    var grid=function(cells){var e=0,c=0;inside.forEach(function(l){l.forEach(function(f){var d=f*cells-Math.round(f*cells);e+=d*d;c++;});});return Math.sqrt(e/(c||1));};
    // By chance a finer grid does not look better, since errors count in cells.
    if(grid(N)<.75*Math.min(grid(8),grid(6),grid(12))||pulses.signs[N]>1.3*Math.max(pulses.signs[4],pulses.signs[6],pulses.signs[8])){
     var hist=new Array(N).fill(0);notes.forEach(function(n){for(var x=1;x<times.length;x++)if(n.from>=times[x-1]-.05&&n.from<times[x]-.05){var T=times[x]-times[x-1];hist[Math.round(Math.max(0,n.from-times[x-1])/T*N)%N]+=Math.min(3,(n.to-n.from)/T*N);}});
     if(!(N===9&&(hist[0]+hist[3]+hist[6])/3>divide(9,hist).score)){base=divide(N,hist).name;list=list.map(function(){return base;});}
    }
   }
  }
  list=list.map(function(m,x){return set(x+1,"meter")||counts[x]||wanted||m;});
  mode=list.concat(changes.map(function(c){return c.meter;})).some(function(m){return m&&METERS[m].odd;})?"cells":"beats";
  beats=[];times.forEach(function(t,x){bars.push({beat:beats.length,meter:list[x]||set(x+1,"meter")||list[x-1]||base});var stop=times[x+1];var own=pressed[x],kind=METERS[list[x]||base];
   if(own&&own.length>1&&own.length===(kind.odd?(kind.groups||[]).length:kind.beats)){
    // Every press is a beat. Inside a beat the quavers are even.
    var g=kind.groups||[],each=mode==="cells"?g:own.map(function(){return 1;});
    own.forEach(function(a,y){var z=y+1<own.length?own[y+1]:stop===undefined?a+(a-own[y-1])*each[y]/each[y-1]:stop;for(var q=0;q<each[y];q++)beats.push(a+(z-a)*q/each[y]);});
   }else if(stop!==undefined)for(var q=0,m=METERS[list[x]][mode];q<m;q++)beats.push(t+(stop-t)*q/m);else beats.push(t);});
  // Where nothing is marked, go on with the beats that were heard.
  var gap=(times[times.length-1]-times[times.length-2])/METERS[list[list.length-1]][mode],open=(times[1]-times[0])/METERS[list[0]][mode],head=[];
  if(mode==="cells")tracked=exports.pulse(notes,heard.seconds).beats;
  // Bars as even as a metronome go on that way, also before the first one.
  var usual2=times.slice(1).map(function(t,x){return (t-times[x])/METERS[list[x]].cells;}).sort(function(a,b){return a-b;});usual2=usual2[usual2.length>>1];
  if(times.slice(1).every(function(t,x){return Math.abs((t-times[x])/METERS[list[x]].cells/usual2-1)<.004;}))tracked=[];
  tracked.forEach(function(t){if(t>beats[beats.length-1]+gap*.6&&t>times[times.length-1])beats.push(t);});
  for(i=tracked.length-1;i>=0;i--)if(tracked[i]<(head[0]===undefined?times[0]:head[0])-open*.6)head.unshift(tracked[i]);
  beats=head.concat(beats);bars.forEach(function(x){x.beat+=head.length;});
  beats=extend(beats,first,end);bars.forEach(function(x){x.beat+=beats.front;});
 }else{
  // Uneven beats are counted in quavers.
  var named=[options.meter].concat(changes.map(function(c){return c.meter;})).filter(Boolean),uneven=named.some(function(m){return METERS[m].odd;}),pulse2=null,N2=0;
  if(uneven||!wanted){pulse2=exports.pulse(notes,heard.seconds,options.slower);if(!uneven&&!named.length){N2=exports.uneven(pulse2);uneven=!!N2;}}
  if(uneven){mode="cells";tracked=pulse2.beats.length>1?pulse2.beats:tracked;}
  beats=extend(tracked,first,end);
  // Notes that the person has given a place in the bar. A bar line may fall
  // before the first sound, when the tune begins with a rest.
  var shown=[],anchors=(options.begins||[]).slice().sort(function(a,b){return a.time-b.time;}),perCell=mode==="cells"?1:wanted&&METERS[wanted].compound?3:2;
  if(anchors.length){
   var rests=Math.ceil(12/perCell)+1;for(i=0;i<rests;i++)beats.unshift(2*beats[0]-beats[1]);
   var N4=wanted?METERS[wanted][mode]:0,lines0=anchors.map(function(a){return place(beats,a.time)-(a.at-1)/perCell;});
   // The whole grid moves so that the shown notes sit exactly on it.
   var parts4=lines0.map(function(l){return Math.round(l);});
   for(i=1;i<parts4.length;i++){
    // Between two shown notes there are whole bars. Too many or too few beats
    // were counted if not, and they are divided again.
    if(!N4||changes.some(function(c){return c.meter;}))break;
    var have=parts4[i]-parts4[i-1],want=Math.max(1,Math.round(have/N4))*N4;if(have===want)continue;
    var from4=beats[parts4[i-1]],to4=beats[parts4[i]],between=[];for(var g=1;g<want;g++)between.push(from4+(to4-from4)*g/want);
    beats.splice.apply(beats,[parts4[i-1]+1,have-1].concat(between));for(var z4=i;z4<parts4.length;z4++)parts4[z4]+=want-have;
   }
   shown=parts4;
  }
  var pos=at(beats);
  if(mode==="cells")compound=false;else if(wanted)compound=!!METERS[wanted].compound;else compound=off(pos,3)<off(pos,2)*.6&&off(pos,3)<off(pos,4);
  var v=strength(pos,beats.length-1),sizes=wanted?[METERS[wanted][mode]]:mode==="cells"?[N2||8]:compound?[2,3]:[4,3],lags=repeats(pos.map(function(n,x){return {from:n.from,pitch:notes[x].pitch};}),beats.length-1,v,mode==="cells"?66:32);
  if(mode==="cells"&&N2&&!shown.length||mode==="cells"&&wanted&&METERS[wanted].odd&&!shown.length)phase(pos,sizes[0],wanted&&METERS[wanted].groups,v);
  var bias=sizes.map(function(m){var sum=0;[1,2,4,8].forEach(function(q){sum+=lags[m*q]||0;});return Math.min(1.5,sum*m*.5);});
  // The person has shown where bars begin.
  shown.forEach(function(x){if(x>=0&&x<v.length)v[x]+=1000;});
  var found=barlines(v,sizes,bias);shown.forEach(function(x){if(x>=0&&x<v.length)v[x]-=1000;});
  // How much better than the next best place for the bar lines?
  var m0=found.sizes[0]||found.after,other=-1e9,mean=v.reduce(function(a,b){return a+b;},0)/v.length;
  function plain(o,m){var c=0;for(var x=o;x<v.length;x+=m)c+=v[x]-mean;return c;}
  for(var o=0;o<m0;o++)if((o-found.lines[0])%m0)other=Math.max(other,plain(o,m0));
  sure=Math.max(0,Math.min(1,(plain(found.lines[0]%m0,m0)-other)/Math.max(1,v.length/m0)/1.2));
  function name(m){return compound?{2:"6/8",3:"9/8",4:"12/8"}[m]:m+"/4";}
  if(shown.length)sure=1;
  if(mode==="cells"){
   // Where in the bar do notes begin? That shows how the beats are divided.
   var N3=sizes[0],hist2=new Array(N3).fill(0);pos.forEach(function(n){var q=Math.round(n.from)-found.lines[0];hist2[((q%N3)+N3)%N3]+=Math.min(3,n.to-n.from);});
   if(!wanted)wanted=N3===9&&(hist2[0]+hist2[3]+hist2[6])/3>divide(9,hist2).score?"9/8":DIVISIONS[N3]?divide(N3,hist2).name:"4/4";
   var known=wanted;
  }
  var start=found.lines[0],plan=found.sizes.map(name),tail=wanted||name(found.after);
  var lead=METERS[wanted||plan[0]||tail][mode];start=((start%lead)+lead)%lead;
  var x=start,k=1;while(x<beats.length-1||!bars.length){var own=set(k,"meter")||(wanted||plan[k-1]||tail);bars.push({beat:x,meter:own});x+=METERS[own][mode];k++;}
 }
 // Bars before and after, until every note has a place.
 var firstBeat=place(beats,first);
 if(firstBeat<bars[0].beat-.2){var m1=METERS[bars[0].meter][mode],need=Math.ceil((bars[0].beat-firstBeat-.2)/m1);if(!marked||need>1||true)for(i=0;i<need;i++)bars.unshift({beat:bars[0].beat-m1,meter:bars[0].meter,before:true});}
 // Ticks: the smallest written length.
 // One late note does not call for semiquavers. Several do.
 function between(d){var n=pos2.filter(function(x){return Math.abs(x.from*d-Math.round(x.from*d))>.3;}).length;return n>=2&&n>=pos2.length*.05;}
 var pos2=at(beats),simple=!bars.some(function(b){return METERS[b.meter].compound;}),fine=options.smallest?options.smallest===16:mode==="cells"?between(1)&&off(pos2,2)<off(pos2,1)*.45:simple?between(2)&&off(pos2,4)<off(pos2,2)*.5:false,unit=fine?1/16:1/8;
 // Swing, triplets and semiquavers: every beat gets its own division.
 var rich=simple&&mode==="beats"&&options.smallest!==8?exports.rhythm(pos2,options):simple&&mode==="beats"?exports.rhythm(pos2,Object.assign({},options,{sixteenths:false})):null;
 if(rich){fine=false;unit=1/48;}var scale=rich?6:fine?2:1;
 function add(b){
  var m=METERS[b.meter],groups=m.groups;
  if(!groups){ // "7/8" without a division: the one that suits the notes
   var h=new Array(m.cells).fill(0),first0=bars[0].beat;pos2.forEach(function(n){var q=Math.round(n.from)-first0;h[((q%m.cells)+m.cells)%m.cells]+=Math.min(3,n.to-n.from);});groups=METERS[divide(m.cells,h).name].groups;}
  b.count=m[mode];b.compound=!!m.compound;b.odd=m.odd;b.per=mode==="cells"?(fine?2:1):(m.compound?3:2)*scale;b.size=b.count*b.per;
  b.groups=groups.map(function(g){return g*(mode==="cells"?fine?2:1:scale);});b.beatsIn=m.odd?m.cells:m.beats;
 }
 bars.forEach(add);
 // Bars that begin before the first beat of the list need beats too.
 while(bars[0].beat<0){beats.unshift(2*beats[0]-beats[1]);bars.forEach(function(b){b.beat++;});}
 var stopBar=bars[bars.length-1];while(stopBar.beat+stopBar.count<place(beats,end)-.15||beats.length<stopBar.beat+stopBar.count+1){
  if(beats.length<stopBar.beat+stopBar.count+1){beats.push(2*beats[beats.length-1]-beats[beats.length-2]);continue;}
  stopBar={beat:stopBar.beat+stopBar.count,meter:set(bars.length+1,"meter")||stopBar.meter};add(stopBar);bars.push(stopBar);
 }
 var tick=0;bars.forEach(function(b){b.from=tick;tick+=b.size;b.to=tick;});
 function ticks(t){var p=place(beats,t),b=bars[0];bars.forEach(function(x){if(x.beat<=p+1e-9)b=x;});return b.from+(p-b.beat)*b.per;}
 var row=[];
 if(rich){
  var lift=function(p){var b=bars[0];bars.forEach(function(x){if(x.beat<=p+1e-9)b=x;});return b.from+(p-b.beat)*12;};
  exports.divided(at(beats),notes,rich).forEach(function(n){row.push({from:Math.max(0,lift(n.from)),to:lift(n.to),size:n.size,pitch:n.pitch});});
  row=row.filter(function(n){return n.to>n.from;});
  var threes={};Object.keys(rich.grids).forEach(function(k){if(rich.grids[k]===3)threes[lift(Number(k))]=true;});
 }else notes.forEach(function(n){
  var a=Math.max(0,Math.round(ticks(n.from))),z=Math.max(a+1,Math.round(ticks(n.to))),last=row[row.length-1],size=n.to-n.from;
  if(last&&a<=last.from){
   // Two notes at one place: the longer one is the note, the other an ornament.
   if(size>last.size*1.3&&ticks(n.to)-last.from<=1.4){row.pop();a=last.from;}else if(ticks(n.to)-last.from>1.4){a=last.from+1;z=Math.max(z,a+1);}else return;
  }
  row.push({from:a,to:z,size:size,pitch:n.pitch});
 });
 row.forEach(function(n,x){var next=row[x+1];if(!next)return;var gap=next.from-n.to;if(gap<0||!rich&&gap<=(fine?2:1))n.to=next.from;});
 // The last note rings on. It ends with its bar.
 var final=row[row.length-1],inBar=bars.find(function(b){return final.from<b.to;});
 var one=inBar.groups[inBar.groups.length-1];
 if(final.to>inBar.to&&inBar.to-final.from>=one)final.to=inBar.to;
 if(inBar.to>final.to&&(inBar.to-final.to<=one/2||end>heard.seconds-.12&&inBar.to-final.to<=inBar.size/2))final.to=inBar.to;
 bars=bars.filter(function(b){return b.from<final.to;});while(bars.length>1&&bars[0].to<=row[0].from)bars.shift();
 // An upbeat: a first bar that begins later.
 var quiet=row[0].from-bars[0].from,b0=bars[0];
 // When the person has shown that this bar begins here, the rest is written.
 var meant=marked?!b0.before:(options.begins||[]).some(function(a){return a.at>1&&Math.abs(a.time-first)<.1;});
 if(quiet>=(marked&&b0.before?Math.min(b0.groups[0],b0.size/2):b0.size/2)-.01&&bars.length>1&&!meant){var skip=0;b0.groups.some(function(g){if(skip+g>quiet)return true;skip+=g;});b0.from+=skip;b0.upbeat=true;}
 // Keys, bar by bar.
 var main=options.key&&exports.readKey(options.key)||exports.key(notes),weights=bars.map(function(b){var h=new Float64Array(12);row.forEach(function(n){var d=Math.min(n.to,b.to)-Math.max(n.from,b.from);if(d>0)h[n.pitch%12]+=d*unit*4;});return h;});
 var keys=options.key?bars.map(function(){return main;}):exports.keys(weights,main);
 bars.forEach(function(b,x){b.key=exports.readKey(set(x+1,"key"))||keys[x];});
 function secondsAt(b,t){var p=b.beat+(t-(b.to-b.size))/b.per,q=Math.max(0,Math.min(beats.length-2,Math.floor(p)));return beats[q]+(p-q)*(beats[q+1]-beats[q]);}
 bars.forEach(function(b){b.time=secondsAt(b,b.from);b.bpm=60/((secondsAt(b,b.to)-secondsAt(b,b.to-b.size))/b.beatsIn);});
 // The speed is written again only when it has clearly changed and stays so.
 function middle(list){list=list.slice().sort(function(a,b){return a-b;});return list[list.length>>1];}
 var bpm=middle(bars.slice(0,8).map(function(b){return b.bpm;})),said=bpm;
 if(bars.length>8)bpm=said=middle(bars.slice(0,4).map(function(b){return b.bpm;}));
 bars.forEach(function(b,x){if(x<2||x>bars.length-4)return;var ahead=middle(bars.slice(x,x+4).map(function(y){return y.bpm;}));if(Math.abs(Math.log(ahead/said))>.16&&Math.abs(Math.log(b.bpm/said))>.13){said=ahead;b.newBpm=Math.round(ahead);}});
 // Is a semiquaver needed anywhere? Then the unit is a semiquaver.
 if(rich)fine=options.unit===16||options.unit!==8&&row.some(function(n){return [n.from,n.to].some(function(t){return !threes[Math.floor(t/12)*12]&&t%6;});});
 var text=rich?spellBeats(row,bars,threes,fine):spell(row,bars,unit),marks=bars.map(function(b,x){return {time:Math.max(0,Math.round(b.time*1000)/1000),measure:x+1,visit:x};}).filter(function(m,x,all){return !x||m.time>all[x-1].time;});
 // Beats that are not even inside their bar get a mark of their own.
 var inner=[];if(mode==="beats")bars.forEach(function(b,x){
  if(b.upbeat||!marks[x]||marks[x].measure!==x+1)return;var t0=beats[b.beat],t1=beats[b.beat+b.count];if(!(t1>t0))return;
  var list=[];for(var q=1;q<b.count;q++)list.push(beats[b.beat+q]);if(!list.some(function(t,q){return Math.abs(t-t0-(t1-t0)*(q+1)/b.count)>.07;}))return;
  list.forEach(function(t,q){inner.push({time:Math.round(t*1000)/1000,measure:x+1,visit:x,beat:q+2,part:(q+1)/b.count});});
 });
 var B=bars[0],speed=function(b,v){return (b.odd?"1/8=":b.compound?"3/8=":"1/4=")+v;};
 return {abc:"X:1\nT:"+String(options.title||"Transskription").replace(/[\r\n]+/g," ")+"\nM:"+B.meter+"\nL:1/"+(fine?16:8)+"\nQ:"+speed(B,Math.round(bpm))+"\nK:"+exports.keyText(B.key)+"\n"+text(speed)+"\n",
  marks:marks,inner:inner,swing:rich&&rich.swing?Math.max(50,Math.min(75,Math.round(rich.at*100))):0,triplets:rich?Object.keys(rich.grids).filter(function(k){return rich.grids[k]===3;}).length:0,sure:sure,bpm:Math.round(bpm),unit:B.odd?"1/8":B.compound?"3/8":"1/4",smallest:fine?16:8,count:row.length,bars:bars.map(function(b){return {meter:b.meter,key:exports.keyText(b.key),time:b.time,bpm:b.newBpm,pickup:!!b.upbeat};})};
};
var SHARP=["C","^C","D","^D","E","F","^F","G","^G","A","^A","B"],FLAT=["C","_D","D","_E","E","F","_G","G","_A","A","_B","B"];
function signature(key){
 var major=(key.root+(key.minor?3:0))%12,fifths=[0,-5,2,-3,4,-1,6,1,-4,3,-2,5][major],acc={};
 if(key.minor&&key.root===3)fifths=-6;
 var order=fifths>0?"FCGDAEB":"BEADGCF";for(var i=0;i<Math.abs(fifths);i++)acc[order[i]]=fifths>0?1:-1;
 // In minor the raised seventh keeps its own letter: F sharp in G minor.
 var raise=null;if(key.minor){var tonic=MINORS[key.root][0],seventh="CDEFGAB"["CDEFGAB".indexOf(tonic)===0?6:"CDEFGAB".indexOf(tonic)-1],a=(acc[seventh]||0)+1;if(a<=1)raise={pc:(key.root+11)%12,l:seventh,a:a};}
 return {acc:acc,flat:fifths<0,raise:raise};
}
var STEP={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
// A bass is heard as a bass, not as a piano: General MIDI 33, fingered electric
// bass. Which voice of the finished ABC is a bass? -1 when none is.
exports.bassVoice=function(abc){return /^V:2 .*clef=bass/m.test(abc)?1:/^K:.*clef=bass/m.test(abc)?0:-1;};
exports.bassSound=function(abc){
 var voice=exports.bassVoice(abc),line="%%MIDI program 33\n";if(voice<0||abc.indexOf(line)>=0)return abc;
 return voice?abc.replace(/^\[V:2\]/m,"V:2\n"+line+"[V:2]"):abc.replace(/^K:/m,line+"K:");
};
// How the tune is accompanied: a written bass takes the place of the bass that
// would be made up, and a chart is played by bass, chords and drums. Everything
// the player has chosen in the mixer stays. old: the text that is there now.
exports.backing=function(old,abc,chart){
 var set=null;try{set=JSON.parse(old||"null");}catch(e){}
 var voice=exports.bassVoice(abc);if(!set&&voice<0&&!chart)return undefined;
 var next=Object.assign({},set||{style:"auto",enabled:voice!==1});
 if(voice>=0)next.bassSource="voice:"+voice;else if(/^voice:/.test(next.bassSource||""))next.bassSource="style";
 return JSON.stringify(next);
};
// The notes of a chord symbol, for listening: the bass, and the chord above it.
exports.chordNotes=function(text){
 var m=/^([A-G])([#b]?)([^\/]*)(?:\/([A-G])([#b]?))?/.exec(text);if(!m)return [];
 var pc=function(l,a){return ({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[l]+(a==="#"?1:a==="b"?11:0))%12;},root=pc(m[1],m[2]),low=m[4]?pc(m[4],m[5]):root,t=m[3];
 var steps=/sus4/.test(t)?[0,5,7]:/sus2/.test(t)?[0,2,7]:/dim|m7b5|°|ø/.test(t)?[0,3,6]:/aug|\+/.test(t)?[0,4,8]:/^m(?!aj)|^-/.test(t)?[0,3,7]:[0,4,7];
 if(/maj7/.test(t))steps.push(11);else if(/dim7|°7/.test(t))steps.push(9);else if(/7|9|13/.test(t))steps.push(10);else if(/6/.test(t))steps.push(9);
 return [28+(low+8)%12].concat(steps.map(function(s){return 53+(root+s+7)%12;}));
};
// 8va bassa: the same sound, written an octave higher under a clef with a little
// 8, as bass and guitar are read. With melody and bass it is for the bass.
exports.lower=function(abc){
 var low=" octave=1";if(/^V:.*clef=bass\b/m.test(abc))return abc.replace(/^(V:.*)clef=bass(?![-+\w])/gm,"$1clef=bass-8"+low);
 return abc.replace(/^(K:\s*\S+)(.*)$/m,function(all,key,rest){return key+(/clef=/.test(rest)?rest.replace(/clef=(treble|bass)(?![-+\w])/,"clef=$1-8"+low):" clef=treble-8"+low+rest);});
};
// One note as ABC text, in this key. state: the signs already written in the bar.
exports.letter=function(pitch,key,state){return letter(pitch,signature(key),state);};
function letter(pitch,sig,state){
 // A note of the key first, then the sign that fits the key.
 var pc=pitch%12,choice=null;
 "CDEFGAB".split("").forEach(function(l){if((STEP[l]+(sig.acc[l]||0)+12)%12===pc)choice={l:l,a:sig.acc[l]||0};});
 if(!choice&&sig.raise&&sig.raise.pc===pc)choice={l:sig.raise.l,a:sig.raise.a};
 if(!choice){var x=(sig.flat?FLAT:SHARP)[pc];choice={l:x.slice(-1),a:x[0]==="^"?1:x[0]==="_"?-1:0};}
 var octave=Math.floor((pitch-choice.a)/12)-1,id=choice.l+octave,now=state[id]===undefined?sig.acc[choice.l]||0:state[id],text="";
 if(now!==choice.a){text=choice.a===1?"^":choice.a===-1?"_":"=";state[id]=choice.a;}
 return text+(octave>=5?choice.l.toLowerCase()+"'".repeat(octave-5):choice.l+",".repeat(4-octave));
}
// ---- swing, triplets and semiquavers ----
// at: where each note begins and ends, in beats. Finds out whether the quavers
// swing, and which beats are divided in three or four. null: plain quavers will
// do. grids: {beat: 2, 3 or 4}. at: where the second quaver falls, .5 to .75.
exports.rhythm=function(pos,options){
 var beats={},grids={},all=0,threes=0,k;
 pos.forEach(function(n){var b=Math.floor(n.from+.14),f=n.from-b;(beats[b]=beats[b]||[]).push(f);});
 var single=[];for(k in beats){all++;var inside=beats[k].filter(function(f){return f>.2;});if(inside.length===1&&inside[0]>.3&&inside[0]<.82)single.push(inside[0]);}
 single.sort(function(a,b){return a-b;});
 var middle=single[single.length>>1],swung=single.filter(function(f){return f>.555&&f<.76;}).length;
 var swing=options.rhythm==="swing"||options.rhythm!=="straight"&&single.length>=8&&middle>.565&&middle<.74&&swung>=single.length*.55;
 var place=swing?Math.max(.56,Math.min(.72,middle&&middle>.55?middle:.64)):.5;
 var sixteenths=options.sixteenths!==false;
 for(k in beats){
  var fs=beats[k],best=null;
  [[2,[0,place],0],[3,[0,1/3,2/3],.02],[4,swing?[0,place/2,place,(1+place)/2]:[0,.25,.5,.75],options.smallest===16?.02:.045]].forEach(function(g){
   if(g[0]===3&&options.triplets===false||g[0]===4&&!sixteenths)return;
   var cost=g[2],used={},inner=0;
   fs.forEach(function(f){var near=0;g[1].forEach(function(x,i){if(Math.abs(x-f)<Math.abs(g[1][near]-f))near=i;});var d=g[1][near]-f;cost+=d*d;if(used[near])cost+=.05;else if(near)inner++;used[near]=true;});
   if(g[0]===3&&inner<2)cost+=.03;if(g[0]===4&&!used[1]&&!used[3])cost+=.05;
   if(!best||cost<best.cost)best={grid:g[0],cost:cost,inner:inner};
  });
  if(best.grid===3&&best.inner===2)threes++;grids[k]=best.grid;
 }
 if(!swing&&options.triplets!==true&&!(options.triplets!==false&&threes>=2&&threes>=all*.03))return null;
 return {swing:swing,at:place,grids:grids};
};
// The notes on those grids, in beats with twelfths.
exports.divided=function(pos,notes,rich){
 var steps={2:[0,rich.at],3:[0,1/3,2/3],4:rich.swing?[0,rich.at/2,rich.at,(1+rich.at)/2]:[0,.25,.5,.75]},out=[];
 function lay(p,early){var b=Math.floor(p+early),f=p-b,g=rich.grids[b]||2,near=0,s=steps[g].concat(1);s.forEach(function(x,i){if(Math.abs(x-f)<Math.abs(s[near]-f))near=i;});return b*12+near*12/g;}
 pos.forEach(function(p,i){
  var a=lay(p.from,.14),z=lay(p.to,0),size=notes[i].to-notes[i].from,last=out[out.length-1];
  if(last&&a<=last.a){if(size>last.size*1.3){a=last.a;out.pop();}else return;}
  out.push({a:a,z:Math.max(z,a),size:size,pitch:notes[i].pitch});
 });
 out.forEach(function(n,i){
  var next=out[i+1],b=Math.floor(n.a/12),g=rich.grids[b]||2,least=n.a+12/g;
  if(n.z<least)n.z=least;
  // A short gap is only the way it was played.
  if(next&&(n.z>next.a||next.a-n.z<=6))n.z=next.a;
 });
 return out.map(function(n){return {from:n.a/12,to:n.z/12,size:n.size,pitch:n.pitch};});
};
// row and bars in twelfths of a beat. threes: beats that are written as triplets.
function spellBeats(row,bars,threes,fine){
 var one=fine?1:2; // semiquavers in a unit
 function long(n){return n===1?"":String(n);}
 function pieces(bar,from,to){
  var out=[],zero=bar.to-bar.size,half=bar.count===4?bar.size/2:0,fit=[48,36,24,18,12,9,6,3];
  while(from<to){
   var rel=from-zero,left=to-from,r=rel%12,max=left;
   if(r)max=left===12&&r===6&&!(half&&rel<half&&rel+left>half)?12:Math.min(left,12-r);
   else if(half&&rel&&rel<half&&rel+left>half&&left>12)max=half-rel;
   var take=fit.find(function(v){return v<=max&&(!r||v<=12);});
   if(!fine&&take%6)take=6;out.push([from,take]);from+=take;
  }
  return out;
 }
 return function(speed){
  var i=0,texts=bars.map(function(bar,x){
   var state={},text="",sig=signature(bar.key),before=bars[x-1],origin=bar.to-bar.size,group=null,events=[],pos=bar.from;
   function add(from,t,short){var beat=Math.floor((from-origin)/12);if(text&&!(short&&group===beat))text+=" ";text+=t;group=short?beat:null;}
   if(before&&before.meter!==bar.meter)text+="[M:"+bar.meter+"]";
   if(before&&(before.key.root!==bar.key.root||before.key.minor!==bar.key.minor))text+="[K:"+exports.keyText(bar.key)+"]";
   if(bar.newBpm)text+="[Q:"+speed(bar,bar.newBpm)+"]";
   while(pos<bar.to){
    while(i<row.length&&row[i].to<=pos)i++;var n=row[i];
    if(!n||n.from>=bar.to){events.push([pos,bar.to,null]);break;}
    if(n.from>pos){events.push([pos,n.from,null]);pos=n.from;}
    var stop=Math.min(bar.to,n.to);events.push([pos,stop,n]);pos=stop;
   }
   function put(e,from,length,short,front){var n=e[2],tie=n&&(from+length<e[1]||n.to>e[1]&&n.to>from+length);return (front||"")+(n?letter(n.pitch,sig,state):"z")+short+(tie?"-":"");}
   events.forEach(function(e){
    var a=e[0];
    while(a<e[1]){
     var beat=Math.floor(a/12)*12;
     if(threes[beat]&&events.some(function(y){return y[0]>beat&&y[0]<beat+12||y[1]>beat&&y[1]<beat+12;})){
      var z=Math.min(e[1],beat+12),parts=events.filter(function(y){return y[0]<beat+12&&y[1]>beat;}).length,slots=(z-a)/4;
      add(a,put(e,a,z-a,long(slots*(fine?2:1)),a===beat?parts===3?"(3":"(3:2:"+parts:""),true);a=z;continue;
     }
     var to=a;while(to<e[1]){var b=Math.floor(to/12)*12;if(to>a&&threes[b]&&events.some(function(y){return y[0]>b&&y[0]<b+12||y[1]>b&&y[1]<b+12;}))break;to=Math.min(e[1],b+12);}
     pieces(bar,a,to).forEach(function(p){add(p[0],put(e,p[0],p[1],long(p[1]/3/one)),!!e[2]&&p[1]<12);});a=to;
    }
   });
   return text;
  });
  var lines=[];for(var b=0;b<texts.length;b+=4)lines.push(texts.slice(b,b+4).join(" | ")+(b+4>=texts.length?" |]":" |"));return lines.join("\n");
 };
}
function spell(row,bars,unit){
 var fit=[1,2,3,4,6,8,12,16].filter(function(v){var w=v*unit;return w<=1&&[1/16,1/8,3/16,1/4,3/8,1/2,3/4,1].indexOf(w)>=0;}).reverse();
 // Split a length so that the beats can be read.
 function edges(bar){var e=[0];bar.groups.forEach(function(g){e.push(e[e.length-1]+g);});return e;}
 function pieces(bar,from,to){
  if(bar.odd){
   var parts=[],e=edges(bar),zero=bar.to-bar.size;
   while(from<to){
    var here=from-zero,more=to-from,close=e.find(function(x){return x>here;})-here;
    // Whole groups together where one note head can show them.
    var v=fit.find(function(v){return v<=more&&(v===more&&v<=close||e.indexOf(here+v)>=0&&e.indexOf(here)>=0||v===close);})||fit.find(function(v){return v<=Math.min(more,close);});
    parts.push([from,v]);from+=v;
   }
   return parts;
  }
  var out=[],origin=bar.to-bar.size,half=bar.groups.length===4?bar.size/2:0;
  while(from<to){
   var rel=from-origin,left=to-from,per=bar.groups[0],r=rel%per,max=left;
   if(r&&left>per-r)max=left===per&&r===per/2&&!bar.compound&&!(half&&rel<half&&rel+left>half)?left:per-r;
   else if(!r&&half&&rel&&rel<half&&rel+left>half&&left>per)max=half-rel;
   else if(!r&&bar.compound&&left%per&&left>per)max=left-left%per;
   var take=fit.find(function(v){return v<=max;});out.push([from,take]);from+=take;
  }
  return out;
 }
 return function(speed){
  var i=0,texts=bars.map(function(bar,x){
   var state={},text="",pos=bar.from,group=null,sig=signature(bar.key),before=bars[x-1],origin=bar.to-bar.size;
   function add(from,t,short){var beat=edges(bar).filter(function(x){return x<=from-origin;}).length;if(text&&!(short&&group===beat))text+=" ";text+=t;group=short?beat:null;}
   function rest(a,b){pieces(bar,a,b).forEach(function(p){add(p[0],"z"+(p[1]>1?p[1]:""),false);});}
   if(before&&before.meter!==bar.meter)text+="[M:"+bar.meter+"]";
   if(before&&(before.key.root!==bar.key.root||before.key.minor!==bar.key.minor))text+="[K:"+exports.keyText(bar.key)+"]";
   if(bar.newBpm)text+="[Q:"+speed(bar,bar.newBpm)+"]";
   while(pos<bar.to){
    while(i<row.length&&row[i].to<=pos)i++;
    var n=row[i];
    if(!n||n.from>=bar.to){rest(pos,bar.to);break;}
    if(n.from>pos){rest(pos,n.from);pos=n.from;}
    var stop=Math.min(bar.to,n.to),list=pieces(bar,pos,stop);
    list.forEach(function(p,j){var tie=j<list.length-1||n.to>bar.to;add(p[0],letter(n.pitch,sig,state)+(p[1]>1?p[1]:"")+(tie?"-":""),p[1]*unit<.2499);});
    pos=stop;
   }
   return text;
  });
  var lines=[];for(var b=0;b<texts.length;b+=4)lines.push(texts.slice(b,b+4).join(" | ")+(b+4>=texts.length?" |]":" |"));return lines.join("\n");
 };
}
// Puts the symbols into one bar of ABC. at: units from the beginning of the bar.
// A note that is held across a change is tied, so that the symbol stands right.
exports.symbols=function(text,list){
 // Three thirds are not quite one to a computer.
 function whole(n){return Math.abs(n-Math.round(n))<1e-6?Math.round(n):n;}
 var pos=0,i=0,three=0,times=1;list=list.slice().sort(function(a,b){return a.at-b.at;});
 function size(n){return n>1?String(n):"";}
 return text.replace(/\[[A-Za-z]:[^\]]*\]|\((\d)(?::(\d*))?(?::(\d*))?|([\^_=]*[A-Ga-gz][,']*)(\d*)(-?)/g,function(all,p,q,r,note,length,tie){
  if(p){three=Number(r||p);times=(Number(q)||(p==="3"?2:p==="2"?3:Number(p)))/Number(p);return all;}
  if(!note)return all;var n=Number(length||1),time=three?n*times:n,end=whole(pos+time),out="",here=pos;
  while(i<list.length&&list[i].at<end-1e-6){
   // Inside a triplet the symbol stands on the note itself.
   var c=list[i++],cut=three?here:Math.max(here,c.at);if(cut>here){out+=note+size(cut-here)+(note[0]==="z"?" ":"-");here=cut;}
   out+="\""+c.text+"\"";
  }
  var left=three?n:end-here;pos=end;if(three)three--;return out+note.replace(out&&here>end-time?/^[\^_=]+/:/$^/,"")+size(left)+tie;
 });
};
// How many units a bar lasts, with triplets.
exports.units=function(text){
 var sum=0,three=0,times=1;text.replace(/\[[A-Za-z]:[^\]]*\]|"[^"]*"/g,"").replace(/\((\d)(?::(\d*))?(?::(\d*))?|[A-Ga-gz][,']*(\d*)/g,function(x,p,q,r,n){
  if(p){three=Number(r||p);times=(Number(q)||(p==="3"?2:p==="2"?3:Number(p)))/Number(p);return x;}
  sum+=Number(n||1)*(three?times:1);if(three)three--;return x;
 });
 return Math.round(sum*1000)/1000;
};
// Reads the chord symbols of the first voice back: a list for every bar of form,
// [{at, text}] in units of 1/smallest.
exports.readSymbols=function(tune,form,smallest){
 var out=form.map(function(){return [];}),now=0,times=1;
 (tune.lines||[]).forEach(function(line){var voice=line.staff&&line.staff[0].voices[0];(voice||[]).forEach(function(e){
  if(e.el_type!=="note")return;if(e.startTriplet)times=Number(e.tripletMultiplier)||1;
  (e.chord||[]).forEach(function(c){if(c.position!=="default")return;for(var i=0;i<form.length;i++)if(now>=form[i].start-1e-6&&now<form[i].start+form[i].length-1e-6)out[i].push({at:Math.round((now-form[i].start)*smallest),text:String(c.name).split("\n")[0].replace(/♯/g,"#").replace(/♭/g,"b").replace(/["\\]/g,"")});});
  now+=(e.duration||0)*times;if(e.endTriplet)times=1;
 });});
 return out;
};
// The choices as lines that a person can read:
//   write: lead  (lead, bass or both, with chord symbols. Needs Lead Sheet)
//   write: chords  (a chord chart with a simple bass, also from a noisy band)
//   bass: notes  (with write: chords. Otherwise the bass is in the chord names, C/E)
//   octave: 8va  (8va bassa: written an octave up, as for bass and guitar)
//   form: blues  (twelve bars, with write)
//   meter: 3/4 | key: Em | smallest: 1/16 | tempo: half | from: 5.6 | to: 62
//   rhythm: swing  (or straight) | triplets: yes  (or no)
//   begins: 0.44, 5.6 on 3  (the note at 5.6 s is the third quaver of its bar)
//   beats: 0.4 1 1.6 2.2 | 2.8 3.4 4 4.6  (one press for each beat)
//   bars: 0.22 2.06 3.97 | bar 9: 3/4 Em
exports.format=function(o){
 var out=[];if(o.what)out.push("write: "+o.what);if(o.bass)out.push("bass: "+o.bass);if(o.octave)out.push("octave: "+o.octave);if(o.form)out.push("form: "+o.form);if(o.meter)out.push("meter: "+o.meter);if(o.key)out.push("key: "+o.key);if(o.rhythm)out.push("rhythm: "+o.rhythm);if(o.triplets!==undefined)out.push("triplets: "+(o.triplets?"yes":"no"));if(o.smallest)out.push("smallest: 1/"+o.smallest);
 if(o.slower)out.push("tempo: "+(o.slower===2?"half":"double"));if(o.begins&&o.begins.length)out.push("begins: "+o.begins.map(function(b){return +b.time.toFixed(2)+(b.at!==1?" on "+b.at:"");}).join(", "));
 if(o.from!==undefined)out.push("from: "+(+o.from.toFixed(2)));if(o.to!==undefined)out.push("to: "+(+o.to.toFixed(2)));
 if(o.beats&&o.beats.length)out.push("beats: "+o.beats.map(function(l){return l.map(function(t){return +t.toFixed(3);}).join(" ");}).join(" | "));
 if(o.bars&&o.bars.length)out.push("bars: "+o.bars.map(function(t){return +t.toFixed(3);}).join(" "));
 (o.changes||[]).slice().sort(function(a,b){return a.bar-b.bar;}).forEach(function(c){out.push("bar "+c.bar+": "+[c.meter,c.key].filter(Boolean).join(" "));});
 return out.join("\n");
};
exports.parse=function(text){
 var o={changes:[]};
 String(text||"").split(/\r?\n/).forEach(function(line){
  var m=/^\s*(write|bass|octave|form|meter|key|rhythm|triplets|smallest|tempo|begins|from|to|bars|beats|bar\s+(\d+))\s*:\s*(.*?)\s*$/i.exec(line);if(!m)return;var name=m[1].toLowerCase(),v=m[3];
  if(name==="bass"&&v==="notes")o.bass=v;
  if(name==="octave"&&v==="8va")o.octave=v;
  if(name==="write"&&/^(lead|bass|both|chords)$/.test(v))o.what=v;
  else if(name==="form"&&v==="blues")o.form=v;
  else if(name==="meter"&&METERS[v])o.meter=v;
  else if(name==="key"&&exports.readKey(v))o.key=v;
  else if(name==="rhythm"&&/^(swing|straight)$/.test(v))o.rhythm=v;
  else if(name==="triplets"&&/^(yes|no)$/.test(v))o.triplets=v==="yes";
  else if(name==="smallest"&&/^1\/(8|16)$/.test(v))o.smallest=Number(v.slice(2));
  else if(name==="tempo")o.slower=v==="half"?2:v==="double"?.5:undefined;
  else if(name==="begins"){var list=v.split(",").map(function(x){var m2=/^\s*(\d+(?:\.\d+)?)(?:\s+on\s+(\d+(?:\.5)?))?\s*$/.exec(x);return m2&&{time:Number(m2[1]),at:Number(m2[2]||1)};}).filter(Boolean);if(list.length)o.begins=list;}
  else if((name==="from"||name==="to")&&Number.isFinite(parseFloat(v)))o[name]=parseFloat(v);
  else if(name==="beats"){var all=v.split("|").map(function(l){return l.trim().split(/\s+/).map(Number).filter(function(t){return Number.isFinite(t);});}).filter(function(l){return l.length;});if(all.length)o.beats=all;}
  else if(name==="bars")o.bars=v.split(/\s+/).map(Number).filter(function(t){return Number.isFinite(t);}).sort(function(a,b){return a-b;});
  else if(m[2]){var c={bar:Number(m[2])};v.split(/\s+/).forEach(function(w){if(METERS[w])c.meter=w;else if(exports.readKey(w))c.key=w;});if(c.bar>1&&(c.meter||c.key))o.changes.push(c);}
 });
 return o;
};
})();
