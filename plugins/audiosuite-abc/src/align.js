/*\
title: $:/plugins/huwiki/audiosuite-abc/align.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// Pure timing functions: no DOM, network or wiki. A "visit" is one performed
// bar. A repeated written bar therefore has several visits.
//
// form: [{measure, start, length}] in performed order. measure is one-based,
// start and length are whole notes. This keeps upbeats and meter changes right.
// Whether the bars found are about equally long for their written length. Music
// that is not the same gives bars of any length.
exports.regular=function(marks,form){
 const d=[];for(let i=1;i<marks.length;i++){const f=form[marks[i-1].visit];if(f&&f.length)d.push((marks[i].time-marks[i-1].time)/f.length);}
 if(d.length<6)return false;const m=d.slice().sort((a,b)=>a-b)[d.length>>1];
 return d.filter(x=>Math.abs(x-m)<m*.12).length>=d.length*.9;
};
exports.form=function(plan){
 var at=0;
 return plan.order.map(function(index){
  var length=plan.written[index].duration,bar={measure:index+1,start:at,length:length};
  at+=length;return bar;
 });
};
// A first bar shorter than the next one is a pickup. It comes before bar 1.
exports.pickup=function(plan){var w=plan.written;return w.length>1&&w[0].duration>0&&w[0].duration<w[1].duration-1e-4?1:0;};
// Musicians may leave out a repeat or add one. order is what was really played,
// as one-based written bars, and replaces the order in the notation.
exports.played=function(plan,order){
 return exports.form({written:plan.written,order:order.map(function(m){return m-1;})});
};
exports.validOrder=function(order,plan){
 return Array.isArray(order)&&order.length>0&&order.length<=5000&&order.every(function(m){return Number.isInteger(m)&&m>=1&&m<=plan.written.length;});
};
// The next bar is `measure`, although another was expected at visit `at`. Go on
// from the next such bar in the present order, otherwise from the written tune.
exports.jump=function(order,written,at,measure){
 for(var i=at;i<order.length;i++)if(order[i]===measure)return order.slice(0,at).concat(order.slice(i));
 var from=written.indexOf(measure);
 return from<0?order.slice():order.slice(0,at).concat(written.slice(from));
};
// Move notes, listed in the written order, to the order that was played.
exports.perform=function(notes,written,form){
 var by={};
 written.forEach(function(bar,i){
  if(by[bar.measure])return;
  by[bar.measure]=notes.filter(function(n){return n.start>=bar.start-1e-6&&n.start<bar.start+bar.length-1e-6;}).map(function(n){return {n:n,at:n.start-bar.start};});
 });
 var out=[];
 form.forEach(function(bar){(by[bar.measure]||[]).forEach(function(x){out.push({pitch:x.n.pitch,start:bar.start+x.at,duration:x.n.duration,part:x.n.part,key:x.n.key});});});
 return out.sort(function(a,b){return a.start-b.start;});
};
// Marks use ABC Musik's stored format: {time, measure, visit, beat?}.
exports.downbeats=function(marks,form){
 var next=0,last=-1,out=[];
 (marks||[]).slice().sort(function(a,b){return a.time-b.time;}).forEach(function(mark){
  if(mark.beat&&mark.beat!==1)return;
  var visit=mark.visit;
  if(!Number.isInteger(visit)){
   visit=-1;
   for(var i=next;i<form.length;i++)if(form[i].measure===mark.measure){visit=i;break;}
  }
  if(visit<next||visit>=form.length||form[visit].measure!==mark.measure||mark.time<=last)return;
  out.push({visit:visit,time:mark.time});next=visit+1;last=mark.time;
 });
 return out;
};
// Marks inside bars, for music that does not keep a steady tempo. part is the
// place in the bar from 0 to 1.
exports.inner=function(marks,form){
 return (marks||[]).filter(function(m){return m.beat>1&&m.part>0&&m.part<1&&Number.isInteger(m.visit)&&form[m.visit]&&form[m.visit].measure===m.measure;});
};
// Fingers are a little early or late. Small differences are evened out, and
// real changes of tempo are kept. taps: [{at,time}] in whole notes and seconds.
exports.even=function(taps,slack){
 slack=slack||.045;
 var out=taps.map(function(t,i){
  var near=taps.slice(Math.max(0,i-2),i+3).filter(function(x){return x!==t;});if(near.length<3)return t.time;
  var n=near.length+1,all=near.concat([t]),mx=0,my=0,xy=0,xx=0;all.forEach(function(x){mx+=x.at/n;my+=x.time/n;});
  all.forEach(function(x){xy+=(x.at-mx)*(x.time-my);xx+=(x.at-mx)*(x.at-mx);});
  var fit=my+(xx?xy/xx:0)*(t.at-mx);return Math.abs(fit-t.time)<=slack?fit:t.time;
 });
 return taps.map(function(t,i){return i&&out[i]<=out[i-1]?t.time:out[i];});
};
// Exact marks are anchors. Bars between or outside them are estimates.
// secondsPerWhole is the written tempo, used only until there are two marks.
exports.bars=function(marks,form,secondsPerWhole,duration){
 var anchors=exports.downbeats(marks,form),total=form.length?form[form.length-1].start+form[form.length-1].length:0;
 var points=anchors.map(function(a){return {at:form[a.visit].start,time:a.time};});
 if(!points.length)points.push({at:0,time:0});
 var bars=points.slice();
 function speed(a,b){return (b.time-a.time)/(b.at-a.at);}
 // The tempo outside the marks comes from whole bars, not from single beats.
 var last=bars.length,before=last>1?speed(bars[0],bars[1]):secondsPerWhole,after=last>1?speed(bars[last-2],bars[last-1]):secondsPerWhole;
 exports.inner(marks,form).forEach(function(m){points.push({at:form[m.visit].start+m.part*form[m.visit].length,time:m.time});});
 points.sort(function(a,b){return a.at-b.at||a.time-b.time;});
 points=points.filter(function(p,i){return !i||p.at>points[i-1].at+1e-6;}).reduce(function(list,p){if(!list.length||p.time>list[list.length-1].time)list.push(p);return list;},[]);
 var n=points.length;
 function time(at){
  var result;
  if(at<=points[0].at)result=points[0].time-(points[0].at-at)*before;
  else if(at>=points[n-1].at)result=points[n-1].time+(at-points[n-1].at)*after;
  else for(var i=1;i<n;i++)if(at<=points[i].at){result=points[i-1].time+(at-points[i-1].at)*speed(points[i-1],points[i]);break;}
  return Math.max(0,duration>0?Math.min(duration,result):result);
 }
 var exact={};anchors.forEach(function(a){exact[a.visit]=true;});
 return form.map(function(bar,visit){
  var out={visit:visit,measure:bar.measure,start:time(bar.start),end:time(visit+1<form.length?bar.start+bar.length:total),exact:!!exact[visit]};
  var inside=points.filter(function(p){return p.at>bar.start+1e-6&&p.at<bar.start+bar.length-1e-6;});
  if(inside.length)out.inside=inside.map(function(p){return {at:p.at-bar.start,time:p.time};});
  return out;
 });
};
// Written straight, played with swing: the second quaver of a beat comes later.
// percent: 50 is straight and 67 is a triplet. Beats with triplets are not bent.
// notes: [{start}] in whole notes. The notes, their sound and the recording then
// stay together.
exports.swing=function(bars,form,percent,notes){
 if(!(percent>50))return bars;
 var late=Math.min(75,percent)/100;
 function three(from){return notes.some(function(n){var d=n.start-from;return Math.abs(d-1/12)<1e-3||Math.abs(d-1/6)<1e-3;});}
 return bars.map(function(bar,x){
  var f=form[x],inside=[],end=f.length,first=end-Math.floor(end*4+1e-6)/4;
  for(var a=first-(first>1e-6?.25:0);a<end-1e-6;a+=.25){
   var from=Math.max(0,a),t0=place(bar,f.length,Math.max(0,a)),t1=place(bar,f.length,Math.min(end,a+.25));
   if(from>1e-6)inside.push({at:from,time:t0});
   if(a<-1e-6||three(f.start+a))continue;
   inside.push({at:a+.125,time:t0+(t1-t0)*late});
  }
  return Object.assign({},bar,{inside:inside});
 });
};
function place(bar,length,at){var l=line(bar,length);for(var i=1;i<l.length;i++)if(at<=l[i].at+1e-9)return l[i-1].time+(at-l[i-1].at)*(l[i].time-l[i-1].time)/(l[i].at-l[i-1].at||1);return bar.end;}
exports.at=function(bars,time){
 for(var i=0;i<bars.length;i++)if(time>=bars[i].start-0.001&&time<bars[i].end-0.001)return i;
 return -1;
};
// Seconds for a position in whole notes, and the position within one bar.
exports.time=function(bars,form,at,visit){
 if(visit===undefined){visit=0;while(visit+1<form.length&&form[visit+1].start<=at+1e-6)visit++;}
 return exports.moment(bars[visit],form[visit].length,at-form[visit].start);
};
// The time of a place in a bar, and the place at a time. Places are whole notes.
function line(bar,length){return [{at:0,time:bar.start}].concat(bar.inside||[],[{at:length,time:bar.end}]);}
exports.moment=function(bar,length,at){
 if(!bar.inside)return bar.start+at/length*(bar.end-bar.start);
 var p=line(bar,length),i=1;while(i<p.length-1&&at>p[i].at)i++;
 return p[i-1].time+(at-p[i-1].at)/(p[i].at-p[i-1].at)*(p[i].time-p[i-1].time);
};
exports.within=function(bar,length,time){
 if(!bar.inside)return (time-bar.start)/(bar.end-bar.start||1)*length;
 var p=line(bar,length),i=1;while(i<p.length-1&&time>p[i].time)i++;
 return p[i-1].at+(time-p[i-1].time)/(p[i].time-p[i-1].time||1)*(p[i].at-p[i-1].at);
};
// The places in a bar that are pressed. how: "bar", "beat", or groups such as
// "3+2+2", counted in eighths. Uneven bars without groups use every eighth.
exports.presses=function(length,beat,how){
 if(!how||how==="bar")return [0];
 var out=[],at=0;
 if(how==="beat"){for(;at<length-1e-6;at+=beat)out.push(at);return out;}
 var groups=how.split("+").map(function(x){return Number(x)/8;}),sum=groups.reduce(function(a,b){return a+b;},0);
 if(Math.abs(sum-length)>1e-6)return exports.presses(length,Math.abs(length*4-Math.round(length*4))<1e-6?.25:.125,"beat");
 groups.forEach(function(g){out.push(at);at+=g;});return out;
};
// Where each written event begins inside its bar, by its place in the source.
exports.places=function(voices){
 var out=new Map();
 voices.forEach(function(voice){voice.measures.forEach(function(m,i){
  var at=0,triplet=1;
  m.events.forEach(function(e){
   if(e.el_type!=="note")return;
   if(e.startTriplet)triplet=Number(e.tripletMultiplier)||1;
   var length=(Number(e.duration)||0)*triplet;
   if(length>0){out.set(e.startChar,{measure:i+1,at:at,length:length});at+=length;}
   if(e.endTriplet)triplet=1;
  });
 });});
 return out;
};
// The played occurrence to use when a written bar is chosen: the next one in
// time, or the first when there are no more.
exports.choose=function(bars,measure,after){
 var all=bars.filter(function(b){return b.measure===measure;});
 if(!all.length)return -1;
 return (all.find(function(b){return b.visit>after;})||all[0]).visit;
};

// ---- Follow a known score in a recording -------------------------------
var GAP=3,RATE=11025,SIZE=2048,HOP=512;
exports.RATE=RATE;exports.fft=fft;
function fft(re,im){
 var n=re.length,i,j=0,k,bit;
 for(i=1;i<n;i++){
  bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;
  if(i<j){k=re[i];re[i]=re[j];re[j]=k;k=im[i];im[i]=im[j];im[j]=k;}
 }
 for(var len=2;len<=n;len<<=1){
  var half=len>>1,angle=-2*Math.PI/len,wr=Math.cos(angle),wi=Math.sin(angle);
  for(i=0;i<n;i+=len){
   var cr=1,ci=0;
   for(k=0;k<half;k++){
    var a=i+k,b=a+half,xr=re[b]*cr-im[b]*ci,xi=re[b]*ci+im[b]*cr;
    re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi;
    var t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t;
   }
  }
 }
}
function unit(v,offset){
 var sum=0,i;for(i=0;i<12;i++)sum+=v[offset+i]*v[offset+i];
 sum=Math.sqrt(sum);if(sum>1e-9)for(i=0;i<12;i++)v[offset+i]/=sum;
}
// Twelve pitch classes plus the increase in each, which shows repeated notes.
function features(raw,frames){
 var out=new Float32Array(frames*24),peak=0,i,k;
 for(i=0;i<frames;i++)for(k=0;k<12;k++){
  var rise=i?Math.max(0,raw[i*12+k]-raw[(i-1)*12+k]):raw[k];
  out[i*24+12+k]=rise;peak=Math.max(peak,rise);
  out[i*24+k]=raw[i*12+k];
 }
 for(i=0;i<frames;i++){unit(out,i*24);for(k=0;k<12;k++)out[i*24+12+k]/=peak||1;}
 return out;
}
function* chroma(samples){
 var frames=Math.max(1,Math.floor(samples.length/HOP)),raw=new Float32Array(frames*12),energy=new Float32Array(frames);
 var win=new Float32Array(SIZE),bins=new Int8Array(SIZE/2).fill(-1),i,k;
 for(i=0;i<SIZE;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/SIZE);
 for(k=1;k<SIZE/2;k++){var f=k*RATE/SIZE;if(f>=60&&f<=2100)bins[k]=((Math.round(69+12*Math.log2(f/440))%12)+12)%12;}
 for(i=0;i<frames;i++){
  var re=new Float32Array(SIZE),im=new Float32Array(SIZE),from=i*HOP-SIZE/2;
  for(k=0;k<SIZE;k++){var s=samples[from+k]||0;re[k]=s*win[k];energy[i]+=s*s;}
  fft(re,im);
  for(k=1;k<SIZE/2;k++)if(bins[k]>=0)raw[i*12+bins[k]]+=Math.sqrt(re[k]*re[k]+im[k]*im[k]);
  if(i%200===199)yield .5*i/frames;
 }
 return {raw:raw,energy:energy,frames:frames};
}
// notes: [{pitch,start,duration}] in whole notes. A decay resembles plucked and
// struck instruments, and does no harm for sustained ones.
function scoreChroma(notes,total,frames){
 var raw=new Float32Array(frames*12);
 notes.forEach(function(n){
  var a=Math.max(0,Math.round(n.start/total*frames)),b=Math.min(frames,Math.max(a+1,Math.round((n.start+n.duration)/total*frames)));
  for(var i=a;i<b;i++){
   var level=.35+.65*Math.exp(-(i-a)*HOP/RATE/.5);
   raw[i*12+n.pitch%12]+=level;
   raw[i*12+(n.pitch+7)%12]+=level*.18; // third harmonic
  }
 });
 return raw;
}
// Fine placement: the strongest attack close to the estimate.
function attack(samples,time,reach){
 var size=256,hop=64,from=Math.max(0,Math.floor((time-reach)*RATE)),to=Math.min(samples.length-size,Math.ceil((time+reach)*RATE));
 var old=null,best=0,at=time,strength=[];
 for(var i=from-hop*2;i<=to;i+=hop){
  var re=new Float32Array(size),im=new Float32Array(size),k,flux=0,mag=new Float32Array(size/2);
  for(k=0;k<size;k++)re[k]=(samples[i+k]||0)*(.5-.5*Math.cos(2*Math.PI*k/size));
  fft(re,im);
  for(k=1;k<size/2;k++){mag[k]=Math.log1p(20*Math.sqrt(re[k]*re[k]+im[k]*im[k]));if(old)flux+=Math.max(0,mag[k]-old[k]);}
  if(old)strength.push([(i+size/2)/RATE,flux]);
  old=mag;
 }
 var mean=strength.reduce(function(s,x){return s+x[1];},0)/(strength.length||1);
 strength.forEach(function(x){
  var d=(x[0]-time)/reach,score=x[1]*(1-.45*d*d);
  if(score>best){best=score;at=x[0];}
 });
 return best>mean*2?at:time;
}
// Returns {marks, quality}. A generator lets the page stay responsive.
function* match(samples,audio,notes,form){
 var last=form[form.length-1],total=last.start+last.length;
 var peak=audio.energy.reduce(function(a,b){return Math.max(a,b);},0);
 if(!(peak>1e-4))throw Error("silent");
 var first=0,end=audio.frames-1;
 while(audio.energy[first]<peak*.003)first++;
 while(audio.energy[end]<peak*.003)end--;
 var m=end-first+1,n=Math.max(8,m);
 if(m<8)throw Error("silent");
 var a=features(scoreChroma(notes,total,n),n),b=features(audio.raw.subarray(first*12,(end+1)*12),m);
 var i,j,k,INF=1e9,back=new Uint8Array(n*m);
 function cost(x,y){
  var dot=0,gap=0,xo=x*24,yo=y*24;
  for(k=0;k<12;k++){dot+=a[xo+k]*b[yo+k];var d=a[xo+12+k]-b[yo+12+k];gap+=d*d;}
  return 1-dot+Math.min(1,Math.sqrt(gap))*GAP;
 }
 // Each step moves one or two frames in either direction, so the tempo may
 // vary between half and double the average. Up to a tenth may be left out
 // at either end, for a count-in or applause.
 var slack=Math.max(2,Math.floor(m*.1)),older=null,previous=null,previousCost=null;
 for(i=0;i<n;i++){
  var now=new Float32Array(m).fill(INF),nowCost=new Float32Array(m);
  var centre=i/n*m,lo=Math.max(0,Math.floor(centre-m*.3)),hi=Math.min(m-1,Math.ceil(centre+m*.3));
  for(j=lo;j<=hi;j++){
   var c=nowCost[j]=cost(i,j);
   if(i===0){now[j]=j<=slack?c+j*.02:INF;continue;}
   var value=j?previous[j-1]:INF,step=1;
   if(j>1&&previous[j-2]+c*.15<value){value=previous[j-2]+c*.15;step=2;}
   if(older&&j&&older[j-1]+previousCost[j]<value){value=older[j-1]+previousCost[j];step=3;}
   now[j]=value+c;back[i*m+j]=step;
  }
  older=previous;previous=now;previousCost=nowCost;
  if(i%100===99)yield .5+.45*i/n;
 }
 var bestAt=-1,best=INF;
 for(j=Math.max(0,m-1-slack);j<m;j++)if(previous[j]+(m-1-j)*.02<best){best=previous[j]+(m-1-j)*.02;bestAt=j;}
 if(bestAt<0||best>=INF)throw Error("no-match");
 var path=new Float32Array(n).fill(-1);i=n-1;j=bestAt;
 while(i>=0&&j>=0){
  path[i]=j;var s=back[i*m+j];
  if(!s)break;
  if(s===1){i--;j--;}else if(s===2){i--;j-=2;}else{path[i-1]=j;i-=2;j--;}
 }
 for(i=n-2;i>=0;i--)if(path[i]<0)path[i]=path[i+1];
 var onsets=notes.map(function(x){return x.start;}),marks=[],before=-1;
 form.forEach(function(bar,visit){
  var x=Math.min(n-1,bar.start/total*n),lowX=Math.floor(x),y=path[lowX]+(path[Math.min(n-1,lowX+1)]-path[lowX])*(x-lowX);
  var time=(first+y)*HOP/RATE;
  // Only a bar with a note on its first beat has an attack to find.
  if(onsets.some(function(o){return Math.abs(o-bar.start)<1e-4;}))time=attack(samples,time,.13);
  time=Math.round(Math.max(time,before+.05)*1000)/1000;before=time;
  marks.push({time:time,measure:bar.measure,visit:visit});
 });
 return {marks:marks,quality:best/n};
};
// Try the written key first. A capo or a transposed recording is only considered
// when that fits poorly. shift is in semitones, recording relative to score.
exports.follow=function*(samples,notes,form){
 notes=notes.filter(function(n){return n.duration>0&&Number.isFinite(n.pitch);});
 if(!notes.length)throw Error("no-notes");
 if(samples.length>RATE*600)throw Error("too-long");
 var audio=yield* chroma(samples),best=yield* match(samples,audio,notes,form);
 best.shift=0;
 if(best.quality<.5)return best;
 var heard=new Float32Array(12),written=new Float32Array(12),i,k;
 for(i=0;i<audio.frames;i++)for(k=0;k<12;k++)heard[k]+=audio.raw[i*12+k];
 notes.forEach(function(n){written[n.pitch%12]+=n.duration;});
 var keys=[];
 for(k=1;k<12;k++){var sum=0;for(i=0;i<12;i++)sum+=written[i]*heard[(i+k)%12];keys.push([sum,k]);}
 keys.sort(function(a,b){return b[0]-a[0];});
 for(i=0;i<4;i++){
  k=keys[i][1];
  var other=yield* match(samples,audio,notes.map(function(n){return {pitch:n.pitch+k,start:n.start,duration:n.duration};}),form);
  if(other.quality<best.quality*.7){best=other;best.shift=k>6?k-12:k;}
 }
 return best;
};
// The played notes of a tune, repeats included, in whole notes.
// The recording has its own speed. A new [Q:] in the notation would otherwise
// change the written lengths. Same length of text, so positions are kept.
exports.steady=function(abc){
 var key=abc.search(/^K:/m);if(key<0)return abc;
 return abc.slice(0,key)+abc.slice(key).replace(/\[Q:[^\]\n]*\]/g,function(x){return " ".repeat(x.length);}).replace(/^Q:/gm,"%:");
};
// Every written bar once, in the order on the page. The notes are read from this,
// for the player's own way through repeats and endings is not always the plan's.
exports.sheet=function(plan){return exports.form({written:plan.written,order:plan.written.map(function(b,i){return i;})});};
exports.once=function(tune){
 (tune.lines||[]).forEach(function(line){(line.staff||[]).forEach(function(staff){(staff.voices||[]).forEach(function(voice){voice.forEach(function(e){
  if(e.el_type!=="bar")return;if(/repeat/.test(e.type))e.type="bar_thin";delete e.startEnding;delete e.endEnding;
 });});});});
 return exports.notes(tune);
};
exports.notes=function(tune){
 var out=[],sequence=tune.setUpAudio({chordsOff:true});
 sequence.tracks.forEach(function(track,part){track.forEach(function(e){
  if(e.cmd==="note"&&Number.isFinite(e.pitch)&&!(e.volume===0))out.push({pitch:e.pitch,start:e.start,duration:e.duration,part:part});
 });});
 return out;
};
})();
