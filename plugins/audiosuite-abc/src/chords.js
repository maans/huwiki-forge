/*\
title: $:/plugins/huwiki/audiosuite-abc/chords.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// Chords, a simple bass and the form of a whole band, also when the recording
// is noisy. No single notes are looked for, only which harmony fits each beat
// the best, so there is always an answer. Pure functions: no DOM, network or
// wiki. Samples are mono at Align.RATE.
var Align=require("$:/plugins/huwiki/audiosuite-abc/align.js"),RATE=Align.RATE;
var LOW=28,TOP=88,PARTS=3,BINS=(TOP-LOW+13)*PARTS;
// The kinds of chord, and how willingly each is believed.
var TYPES=exports.TYPES=[["",[0,4,7],0],["m",[0,3,7],0],["7",[0,4,7,10],.05],["m7",[0,3,7,10],.07],["sus4",[0,5,7],.3],["/2",[0,4,7],.02]];
var C=exports.C={bass:.95,scale:.12,change:.35,same:.55};
function hann(n){var w=new Float32Array(n);for(var i=0;i<n;i++)w[i]=.5-.5*Math.cos(2*Math.PI*i/n);return w;}
function median(list){if(!list.length)return 0;list=Array.prototype.slice.call(list).sort(function(a,b){return a-b;});return list[list.length>>1];}

// ---- 1. Listening. Yields how far it is, returns what everything else needs.
exports.hear=function*(samples,from){
 var seconds=samples.length/RATE,peak=0,i,k,f;if(seconds>1200)throw Error("too-long");
 for(i=0;i<samples.length;i++)peak=Math.max(peak,Math.abs(samples[i]));if(!(peak>1e-4))throw Error("silent");
 // Attacks: where the sound grows, band by band.
 var A=1024,HOP=128,wa=hann(A),re=new Float32Array(A),im=new Float32Array(A),n=Math.max(1,Math.floor(samples.length/HOP)),bands=24,last=new Float32Array(bands),env=new Float32Array(n),deep=new Float32Array(n);
 var edge=[];for(k=0;k<=bands;k++)edge.push(Math.round(2+(A/2-2)*(Math.pow(60,k/bands)-1)/59));
 for(f=0;f<n;f++){
  if(f%800===0)yield f/n*.35;
  var at=f*HOP-A/2;for(i=0;i<A;i++){re[i]=(samples[at+i]||0)*wa[i]/peak;im[i]=0;}Align.fft(re,im);
  var up=0,low=0;for(k=0;k<bands;k++){var e=0,stop=Math.max(edge[k]+1,edge[k+1]);for(i=edge[k];i<stop;i++)e+=re[i]*re[i]+im[i]*im[i];e=Math.log(1+100*Math.sqrt(e/(stop-edge[k])));var d=Math.max(0,e-last[k]);up+=d;if(k<5)low+=d;last[k]=e;}
  env[f]=f?up:0;deep[f]=f?low:0;
 }
 // Harmony: how much of each third of a semitone there is.
 var N=8192,H=1024,frames=Math.max(1,Math.floor(samples.length/H)),w=hann(N/2);re=new Float32Array(N);im=new Float32Array(N);
 var spectra=[],mags=[],hist=new Float64Array(100);
 for(f=0;f<frames;f++){
  if(f%60===0)yield .35+f/frames*.35;
  re.fill(0);im.fill(0);at=f*H-N/4;for(i=0;i<N/2;i++)re[i]=(samples[at+i]||0)*w[i];Align.fft(re,im);
  var m=new Float32Array(1700);for(i=0;i<1700;i++)m[i]=Math.sqrt(re[i]*re[i]+im[i]*im[i]);mags.push(m);
  var most=0;for(i=60;i<900;i++)most=Math.max(most,m[i]);
  for(i=60;i<900;i++)if(m[i]>m[i-1]&&m[i]>=m[i+1]&&m[i]>most*.08){var q=(m[i-1]-m[i+1])/(2*(m[i-1]-2*m[i]+m[i+1])||1),p=69+12*Math.log2((i+q)*RATE/N/440),c=Math.round((p-Math.floor(p))*100)%100;hist[c]+=Math.sqrt(m[i]);}
 }
 // How far the band is tuned from 440 Hz, in cents.
 var cos=0,sin=0;hist.forEach(function(v,c){cos+=v*Math.cos(2*Math.PI*c/100);sin+=v*Math.sin(2*Math.PI*c/100);});var cents=Math.atan2(sin,cos)/2/Math.PI*100;
 var places=[];for(k=0;k<BINS;k++)places.push(440*Math.pow(2,(LOW+(k-1)/PARTS+cents/100-69)/12)*N/RATE);
 mags.forEach(function(m){
  var row=new Float32Array(BINS);for(k=0;k<BINS;k++){var x=places[k],b=Math.floor(x);if(b+1<m.length)row[k]=m[b]+(m[b+1]-m[b])*(x-b);}
  spectra.push(row);
 });
 return {seconds:seconds+(from||0),from:from||0,env:env,deep:deep,step:HOP/RATE,spectra:spectra,hop:H/RATE,cents:cents,notes:[{from:from||0,to:seconds+(from||0)}]};
};

// ---- 2. Beats: one speed that may drift, and the best chain of attacks.
exports.beats=function(heard,slower){
 var step=heard.step,n=heard.env.length,x=new Float32Array(n),i,k,j;
 // Against the loudness around it, so that quiet passages count as well.
 var sum=0,sq=0,W=Math.round(1.5/step),e=heard.env;
 for(i=0;i<Math.min(n,W);i++){sum+=e[i];sq+=e[i]*e[i];}var c=Math.min(n,W);
 for(i=0;i<n;i++){if(i+W<n){sum+=e[i+W];sq+=e[i+W]*e[i+W];c++;}if(i-W>0){sum-=e[i-W-1];sq-=e[i-W-1]*e[i-W-1];c--;}var mean=sum/c,sd=Math.sqrt(Math.max(1e-9,sq/c-mean*mean));x[i]=Math.max(0,Math.min(4,(e[i]-mean)/(sd+.05)));}
 var y=new Float32Array(n);for(i=0;i<n;i++)y[i]=((x[i-2]||0)+2*(x[i-1]||0)+3*x[i]+2*(x[i+1]||0)+(x[i+2]||0))/9;
 var periods=[];for(var p=.3;p<=1.1;p*=1.02)periods.push(p/step);
 var hop=Math.round(2/step),wide=Math.round(6/step),slots=Math.max(1,Math.ceil(n/hop)),fit=[];
 for(var s=0;s<slots;s++){
  var a=Math.max(0,s*hop-wide),b=Math.min(n,s*hop+wide),top=1e-9,memo={};
  var auto=function(lag){lag=Math.round(lag);if(memo[lag]!==undefined)return memo[lag];var v=0;for(var q=a;q+lag<b;q+=1)v+=y[q]*y[q+lag];return memo[lag]=v/Math.max(1,b-a-lag);};
  var floor=0;for(j=0;j<12;j++)floor+=auto(Math.round((.3+j*.06)/step))/12;
  var row=periods.map(function(P){var v=(Math.max(0,auto(P)-floor)+.6*Math.max(0,auto(2*P)-floor)+.5*Math.max(0,auto(4*P)-floor)+.3*Math.max(0,auto(P/2)-floor))*Math.exp(-.5*Math.pow(Math.log2(P*step/.56)/.6,2));top=Math.max(top,v);return v;});
  fit.push(row.map(function(v){return v/top;}));
 }
 // A band keeps its speed: the calmest course through all the seconds.
 var now=fit[0].slice(),trace=[];
 for(s=1;s<slots;s++){var next=[],from=[];for(k=0;k<periods.length;k++){var best=-1e9,at=k;for(j=0;j<periods.length;j++){var v=now[j]-Math.min(3,Math.abs(k-j)*.35);if(v>best){best=v;at=j;}}next.push(best+fit[s][k]);from.push(at);}trace.push(from);now=next;}
 k=now.indexOf(Math.max.apply(null,now));var course=[k];for(s=slots-2;s>=0;s--){k=trace[s][k];course.unshift(k);}
 function period(i){return periods[course[Math.min(slots-1,Math.round(i/hop))]]*(slower||1);}
 var score=new Float64Array(n),back=new Int32Array(n).fill(-1);
 for(i=0;i<n;i++){var P=period(i),high=0,where=-1;for(k=Math.round(i-P*1.3);k<=i-P*.75;k++){if(k<0)continue;var l=Math.log((i-k)/P),z=score[k]-60*l*l;if(z>high){high=z;where=k;}}score[i]=high+y[i];back[i]=where;}
 var end=-1;for(i=Math.max(0,Math.round(n-period(n-1)*1.05));i<n;i++)if(end<0||score[i]>score[end])end=i;
 var out=[];for(i=end;i>=0;i=back[i])out.push(i*step+heard.from);return out.reverse();
};

// ---- 3. Which notes sound in each beat: the partials are shared out between
// the notes that could have made them.
var gram=null,shapes=null;
function profile(){
 if(shapes)return;shapes=[];for(var n=0;n<=TOP-LOW;n++){var v=new Float32Array(BINS);for(var h=1;h<=10;h++){var at=1+(n+12*Math.log2(h))*PARTS,g=Math.pow(.72,h-1);for(var d=-2;d<=2;d++){var k=Math.round(at)+d;if(k>=0&&k<BINS)v[k]+=g*Math.exp(-Math.pow(k-at,2)/1.2);}}var l=0;v.forEach(function(x){l+=x*x;});l=Math.sqrt(l);shapes.push(v.map(function(x){return x/l;}));}
 gram=shapes.map(function(a){return Float32Array.from(shapes,function(b){var s=0;for(var i=0;i<BINS;i++)s+=a[i]*b[i];return s;});});
}
function share(row){
 var M=shapes.length,want=new Float32Array(M),x=new Float32Array(M).fill(.1),i,j;
 for(i=0;i<M;i++){var s=0;for(j=0;j<BINS;j++)s+=shapes[i][j]*row[j];want[i]=s;}
 for(var t=0;t<35;t++)for(i=0;i<M;i++){if(x[i]<1e-5)continue;var g=gram[i],sum=1e-6;for(j=0;j<M;j++)sum+=g[j]*x[j];x[i]*=want[i]/sum;}
 return x;
}
exports.sound=function(heard,beats){
 profile();var S=heard.spectra,out=[];
 for(var b=0;b<beats.length;b++){
  var from=beats[b]-heard.from,to=(b+1<beats.length?beats[b+1]:beats[b]+(beats[b]-(beats[b-1]||beats[b]-.6)))-heard.from,a=Math.max(0,Math.round((from+.03)/heard.hop)),z=Math.min(S.length-1,Math.max(a,Math.round((to-.03)/heard.hop))),row=new Float32Array(BINS),k;
  // What sounds most of the beat counts. A drum does not.
  if(a<S.length)for(k=0;k<BINS;k++){var l=[];for(var f=a;f<=z;f++)l.push(S[f][k]);row[k]=median(l);}
  // Each part of the range against what is around it.
  var flat=new Float32Array(BINS);for(k=0;k<BINS;k++){var m=0,q=0,c=0;for(var d=-18;d<=18;d++){var r=row[k+d];if(r!==undefined){m+=r;q+=r*r;c++;}}m/=c;var sd=Math.sqrt(Math.max(0,q/c-m*m));flat[k]=row[k]>m?Math.sqrt((row[k]-m)/(sd+1e-9)):0;}
  var notes=share(flat),high=new Float64Array(12),low=new Float64Array(12),deep=new Float64Array(28);
  notes.forEach(function(v,i){var p=LOW+i;high[p%12]+=v*Math.min(1,Math.max(0,(p-42)/10))*Math.min(1,Math.max(0,(92-p)/16));low[p%12]+=v*Math.min(1,Math.max(0,(57-p)/9));if(i<28)deep[i]=v;});
  var e=0;for(k=0;k<BINS;k++)e+=row[k];out.push({high:norm(high),low:norm(low),deep:deep,level:e});
 }
 return out;
};
function norm(v){var m=0;v.forEach(function(x){m=Math.max(m,x);});return m>1e-6?v.map(function(x){return x/m;}):v;}

// ---- 4. How well each chord fits each beat.
// "/2" is a major chord over the note above its own: F/G.
function names(){var out=[];for(var r=0;r<12;r++)TYPES.forEach(function(t){out.push({root:r,type:t[0],tones:t[1],rare:t[2],bass:t[0]==="/2"?(r+2)%12:r});});return out;}
var ALL=exports.ALL=names();
var FIT=ALL.map(function(c){var v=new Float64Array(12);c.tones.forEach(function(x,i){v[(c.root+x)%12]=i===0?1:i===3?.6:1;});var m=0,l=0,i;for(i=0;i<12;i++)m+=v[i]/12;for(i=0;i<12;i++){v[i]-=m;l+=v[i]*v[i];}l=Math.sqrt(l);return v.map(function(x){return x/l;});});
exports.fits=function(sound,key){
 var scale=key&&[0,1,2,3,4,5,6,7,8,9,10,11].map(function(p){return (key.minor?[0,2,3,5,7,8,10,11]:[0,2,4,5,7,9,11]).indexOf((p-key.root+12)%12)>=0;});
 return sound.map(function(s){
  var m=0,l=0,i;for(i=0;i<12;i++)m+=s.high[i]/12;for(i=0;i<12;i++)l+=Math.pow(s.high[i]-m,2);l=Math.sqrt(l)||1;
  return ALL.map(function(c,x){
   var v=0;for(i=0;i<12;i++)v+=FIT[x][i]*(s.high[i]-m)/l;
   v+=C.bass*(s.low[c.bass]+(c.bass===c.root?.35*s.low[(c.root+7)%12]*(1-s.low[c.root]):0)-.35)-c.rare;
   if(scale){var out=0;c.tones.forEach(function(t){if(!scale[(c.root+t)%12])out++;});v-=C.scale*out;
    // F/G in G is common. Others of that kind are mostly a chance.
    if(c.type==="/2"&&out&&(c.root-key.root+12)%12!==10)v-=.2;}
   // The sung blues third does not make the home chord of a major key minor.
   if(key&&!key.minor&&c.root===key.root&&c.type[0]==="m")v-=.3;
   return v;
  });
 });
};
// The key: the one whose own chords explain the most.
exports.key=function(fits,sound){
 var list=[],tops=fits.map(function(f){return ALL[f.indexOf(Math.max.apply(null,f))].root;});
 for(var r=0;r<12;r++)for(var minor=0;minor<2;minor++){
  var own=minor?[[0,"m"],[3,""],[5,"m"],[7,"m"],[7,""],[8,""],[10,""]]:[[0,""],[2,"m"],[4,"m"],[5,""],[7,""],[9,"m"],[10,""]],w=minor?[1.12,1,1,.95,1,1,1]:[1.12,.95,.95,1.03,1.03,1,.9],sum=0;
  fits.forEach(function(f,b){var top=-9;own.forEach(function(o,i){var x=f[((r+o[0])%12)*TYPES.length+(o[1]?1:0)]*w[i];if(x>top)top=x;});sum+=top;
   // A tune is mostly at home.
   if(tops[b]===r)sum+=.15;});
  list.push({root:r,minor:!!minor,score:sum/fits.length});
 }
 list.sort(function(a,b){return b.score-a.score;});return list;
};
// ---- 5. The best course through the chords. gate(b): how cheaply the chord may
// change on beat b.
exports.course=function(fits,gate){
 var n=ALL.length,now=fits[0].slice(),trace=[],k;
 for(var b=1;b<fits.length;b++){
  var g=gate(b),best=0;for(k=1;k<n;k++)if(now[k]>now[best])best=k;
  var next=new Array(n),from=new Array(n);
  for(k=0;k<n;k++){var stay=now[k],move=now[best]-g;
   // The seventh comes and goes over the same root.
   var home=k-k%TYPES.length;for(var t=home;t<home+TYPES.length;t++)if(now[t]-g*C.same>move&&t!==k){move=now[t]-g*C.same;from[k]=t;}
   if(from[k]===undefined)from[k]=best;if(stay>=move){next[k]=stay+fits[b][k];from[k]=k;}else next[k]=move+fits[b][k];}
  trace.push(from);now=next;
 }
 k=now.indexOf(Math.max.apply(null,now));var out=[k];for(b=trace.length-1;b>=0;b--){k=trace[b][k];out.unshift(k);}return out;
};
// Passages that come again are heard together: noise differs, the chords do not.
exports.together=function(sound,size){
 var n=sound.length,v=sound.map(function(s){var o=new Float64Array(24),l=0,i;for(i=0;i<12;i++){o[i]=s.high[i];o[12+i]=s.low[i];}var m=0;o.forEach(function(x){m+=x/24;});for(i=0;i<24;i++){o[i]-=m;l+=o[i]*o[i];}l=Math.sqrt(l)||1;return o.map(function(x){return x/l;});});
 var like=[];for(var a=0;a<n;a++){var row=new Float32Array(n);for(var b=0;b<n;b++){var s=0;for(var i=0;i<24;i++)s+=v[a][i]*v[b][i];row[b]=s;}like.push(row);}
 size=size||16;var out=sound.map(function(s){return {high:Float64Array.from(s.high),low:Float64Array.from(s.low),deep:s.deep,level:s.level};}),weight=new Float64Array(n).fill(1);
 // Along each diagonal: how alike are the 2*size beats around here? Each beat
 // keeps the six places that are most like it.
 var each=sound.map(function(){return [];}),count=0,mean=0,sq=0;
 function keep(x,v,y){var l=each[x];if(l.length>5&&v<=l[l.length-1][0])return;l.push([v,y]);l.sort(function(a,b){return b[0]-a[0];});if(l.length>6)l.pop();}
 for(var d=size;d<n;d++){
  var sum=0,c=0,x;for(x=0;x<Math.min(size,n-d);x++){sum+=like[x][x+d];c++;}
  for(x=0;x+d<n;x++){if(x+size+d<n){sum+=like[x+size][x+size+d];c++;}if(x-size>=0){sum-=like[x-size][x-size+d];c--;}if(c>=size){var r=sum/c;count++;mean+=r;sq+=r*r;keep(x,r,x+d);keep(x+d,r,x);}}
 }
 mean/=count||1;var sd=Math.sqrt(Math.max(0,sq/(count||1)-mean*mean));
 each.forEach(function(l,x){
  l.forEach(function(p){var w=Math.max(0,Math.min(1,(p[0]-mean)/(sd||1)/2-.6));if(!w)return;for(var i=0;i<12;i++){out[x].high[i]+=w*sound[p[1]].high[i];out[x].low[i]+=w*sound[p[1]].low[i];}weight[x]+=w;});
  out[x].high=norm(out[x].high);out[x].low=norm(out[x].low);
 });
 return out;
};

// ---- 6. Bars. The harmony changes on a first beat, and mostly there.
exports.lines=function(change,size,fixed){
 // The best chain of bar lines. A bar of another length is costly, but a band
 // does add half a bar, and the beats may have slipped.
 var n=change.length,best=new Float64Array(n+1).fill(-1e9),back=new Int32Array(n+1).fill(-1),x,mean=0;change.forEach(function(v){mean+=v/n;});
 for(x=0;x<=n;x++){
  if(x<size)best[x]=0;
  for(var l=1;l<=size+2;l++){if(x-l<0||best[x-l]<-1e8)continue;var v=best[x-l]-(l===size?0:l===size/2?2.6:3.4);if(v>best[x]){best[x]=v;back[x]=x-l;}}
  if(x<n)best[x]+=change[x]-mean+(fixed&&fixed[x]?1000:0);
 }
 var end=n;for(x=n-size+1;x<=n;x++)if(x>=0&&best[x]>best[end])end=x;
 var out=[];for(x=end;x>=0;x=back[x])out.unshift(x);return {lines:out,score:best[end]};
};
function changes(sound,fits){
 var c=exports.course(fits,function(){return C.change;}),n=c.length;
 return sound.map(function(s,b){
  if(!b)return .3;var root=function(i){return ALL[c[i]].bass;},v=root(b)!==root(b-1)?1:0,cos=0,i,a=new Float64Array(12),z=new Float64Array(12),p=0,q=0;
  for(i=0;i<12;i++){a[i]=s.high[i]+s.low[i]+(b+1<n?sound[b+1].high[i]+sound[b+1].low[i]:0);z[i]=sound[b-1].high[i]+sound[b-1].low[i]+(b>1?sound[b-2].high[i]+sound[b-2].low[i]:0);p+=a[i]*a[i];q+=z[i]*z[i];cos+=a[i]*z[i];}
  return v+1.2*(1-cos/(Math.sqrt(p*q)||1));
 });
}
exports.bars=function(change,sizes,fixed){
 var list=sizes.map(function(m){
  var r=exports.lines(change,m,fixed),on=0,off=0,c=0;r.lines.forEach(function(x){if(x<change.length){on+=change[x];c++;}});change.forEach(function(v){off+=v;});off=(off-on)/Math.max(1,change.length-c);on/=c||1;
  return {size:m,lines:r.lines,score:(on-off)*Math.sqrt(c)*(m===3?.8:1),on:on,off:off};
 });
 list.sort(function(a,b){return b.score-a.score;});var top=list[0];
 // How much better than the same bars moved by a beat or two?
 var other=0;for(var d=1;d<top.size;d++){var s=0,c=0;top.lines.forEach(function(x){if(x+d<change.length){s+=change[x+d];c++;}});other=Math.max(other,s/(c||1));}
 top.sure=Math.max(0,Math.min(1,(top.on-other)/(top.on+.05)*1.6));return top;
};

// ---- 7. The form: what comes again gets the same letter.
exports.form=function(bars){
 var n=bars.length,text=bars.map(function(b){return b.join(" ");}),own=new Array(n).fill(""),starts={},letter=0;
 function same(a,b){return text[a]===text[b]?1:bars[a][0]===bars[b][0]?.6:0;}
 for(var turn=0;turn<6;turn++){
  var best=null;
  for(var len=Math.min(48,n>>1);len>=4;len--)for(var a=0;a+len<=n;a++){
   if(own.slice(a,a+len).some(Boolean))continue;
   var kinds={};for(var i=a;i<a+len;i++)kinds[text[i]]=1;if(Object.keys(kinds).length<(len<8?3:2))continue;
   var at=[a],b=a+len;
   // Only the first of the alike passages is tried as the pattern.
   while(b+len<=n){var sum=0;for(i=0;i<len;i++){if(own[b+i]){sum=-1;break;}sum+=same(a+i,b+i);if(sum+len-i-1<len*.85)break;}if(sum>=len*.85){at.push(b);b+=len;}else b++;}
   // Long passages explain more; one that is itself a repetition explains less.
   var gain=(at.length-1)*len-(at.length*1.5)-Math.max(0,8-len);if(at.length>1&&(!best||gain>best.gain))best={gain:gain,at:at,len:len};
  }
  if(!best||best.gain<4)break;var name=String.fromCharCode(65+letter++);
  best.at.forEach(function(x){starts[x]=name;for(var i=0;i<best.len;i++)own[x+i]=name;});
 }
 if(!letter)return {};
 // What is left over: the beginning, the end, and what lies between.
 for(var x=0;x<n;x++){if(own[x]||x&&!own[x-1])continue;var e=x;while(e<n&&!own[e])e++;starts[x]=x===0?"Intro":e===n?"Outro":"";if(!starts[x]){if(e-x>3)starts[x]=String.fromCharCode(65+letter++);else delete starts[x];}}
 // Letters in the order they are heard.
 var order={},next=0;Object.keys(starts).map(Number).sort(function(a,b){return a-b;}).forEach(function(k){var l=starts[k];if(l.length>1)return;if(!order[l])order[l]=String.fromCharCode(65+next++);starts[k]=order[l];});
 return starts;
};

// ---- 8. The finished chart, in the same shape as Transcribe.write gives.
var MANY=[0,-5,2,-3,4,-1,6,1,-4,3,-2,5];
exports.name=function(chord,key,bass){
 var f=MANY[(key.root+(key.minor?3:0))%12],n=["C",f<0?"Db":"C#","D",f>3?"D#":"Eb","E","F",f<-3?"Gb":"F#","G",f>2||key.minor&&f>=0?"G#":"Ab","A",f>4?"A#":"Bb","B"];
 if(bass===undefined)bass=chord.bass;
 return n[chord.root]+(chord.type==="/2"?"":chord.type)+(bass===chord.root?"":"/"+n[bass]);
};
// A chord chart: bar lines and chords, no staff.
var STAFF=" clef=none stafflines=0";
exports.write=function(heard,options,Transcribe){
 options=options||{};var METERS=Transcribe.METERS,i,x,k,changed=(options.changes||[]).slice().sort(function(a,b){return a.bar-b.bar;});
 function set(k,field){var v="";changed.forEach(function(c){if(c.bar<=k&&c[field])v=c[field];});return v;}
 function count(meter){var m=METERS[meter]||METERS["4/4"];return m.odd?(m.groups||[2,2,3]).length:m.beats;}
 var beats=exports.beats(heard,options.slower),from=options.from===undefined?-1:options.from,to=options.to===undefined?1e9:options.to;
 var pressed=(options.beats||[]).filter(function(l){return l.length;}),marks=pressed.length>1?pressed.map(function(l){return l[0];}):(options.bars||[]).slice().sort(function(a,b){return a-b;}),fixed=null,meter=METERS[options.meter]?options.meter:"";
 if(pressed.length>1&&!meter){var c={};pressed.forEach(function(l){c[l.length]=(c[l.length]||0)+1;});var most=Object.keys(c).sort(function(a,b){return c[b]-c[a];})[0];if(METERS[most+"/4"])meter=most+"/4";}
 if(beats.length<2){beats=[];for(x=heard.from;x<heard.seconds;x+=.6)beats.push(x);if(beats.length<2)beats.push(heard.from+.6);}
 if(marks.length>1){
  // Bars that the player has marked. The beats lie evenly between them.
  var step=median(beats.slice(1).map(function(b,i){return b-beats[i];})),gap=median(marks.slice(1).map(function(b,i){return b-marks[i];}));
  if(!meter){var g=Math.max(2,Math.min(6,Math.round(gap/step)));meter=g+"/4";}
  var each=count(meter),list=[],at={};fixed={};
  marks.forEach(function(t,j){at[list.length]=1;var z=marks[j+1];if(z===undefined){list.push(t);return;}var some=pressed[j]&&pressed[j].length>1?pressed[j].length:Math.max(1,Math.round((z-t)/gap))*each;for(var q=0;q<some;q++)list.push(t+(z-t)*q/some);});
  var one=gap/each,head=[],t0=marks[0];for(x=t0-one;x>heard.from+one*.3;x-=one)head.unshift(x);
  for(x=list[list.length-1]+one;x<heard.seconds-one*.3;x+=one)list.push(x);
  beats=head.concat(list);Object.keys(at).forEach(function(b){fixed[Number(b)+head.length]=1;});
 }
 beats=beats.filter(function(b){return b>=from-.06&&b<to;});if(beats.length<2)beats=[Math.max(0,from),Math.max(0,from)+.6];
 (options.begins||[]).forEach(function(b){var near=0;beats.forEach(function(t,j){if(Math.abs(t-b.time)<Math.abs(beats[near]-b.time))near=j;});var p=Math.round(near-(b.at-1)/2);if(p>=0){fixed=fixed||{};fixed[p]=1;}});
 var sound=exports.together(exports.sound(heard,beats)),fits=exports.fits(sound),key=options.key&&Transcribe.readKey(options.key)||exports.key(fits)[0];
 fits=exports.fits(sound,key);var change=changes(sound,fits),plan;
 if(meter&&count(meter)<2)meter="4/4";
 if(changed.some(function(c){return c.meter;})){
  // The player has said where the metre changes: count from there.
  var line=exports.lines(change,count(meter||"4/4"),fixed).lines[0],lines=[];k=1;for(x=line;x<beats.length;k++){lines.push(x);x+=count(set(k,"meter")||meter||"4/4");}lines.push(x);plan={lines:lines,sure:1,size:count(meter||"4/4")};
 }else plan=exports.bars(change,meter?[count(meter)]:[4,3],fixed);
 if(!meter)meter=plan.size+"/4";if(fixed)plan.sure=1;
 // Bars, also the piece before the first line and after the last one.
 var L=plan.lines.slice(),bars=[];if(L[0]>0)L.unshift(0);if(L[L.length-1]<beats.length)L.push(beats.length);
 var usual=METERS[meter];
 for(i=0;i+1<L.length;i++){
  var size=Math.min(L[i+1],beats.length)-L[i];if(size<1)continue;var said=set(bars.length+1,"meter"),m=METERS[said||meter],own=said||meter,full=count(own);
  var last=i+2===L.length,upbeat=!bars.length&&plan.lines[0]>0&&size<full;
  if(size!==full&&!last&&!upbeat&&!m.odd&&!m.compound&&METERS[size+"/4"]){own=size+"/4";m=METERS[own];}
  // Where in the bar a chord and a bass note may begin, in beats and quavers.
  var parts=m.odd?(m.groups||[2,2,3]):m.compound?new Array(m.beats).fill(3):{4:[4,4],3:[6],2:[4],5:[6,4],6:[6,6]}[m.beats]||[m.cells],per=m.odd?0:m.compound?3:2,pos=0,cells=[];
  parts.forEach(function(p,j){var b=m.odd?j:pos/per,l=m.odd?1:p/per;cells.push({beat:L[i]+b,beats:l,units:p});pos+=p;});
  if(upbeat&&!m.odd){var skip=pos-size*per;cells=[{beat:L[i],beats:size,units:pos-skip}];}
  bars.push({meter:own,beat:L[i],size:size,cells:cells,upbeat:upbeat});
 }
 // Chords: one for each place, along the best course.
 var places=[],values=[];bars.forEach(function(b){b.cells.forEach(function(c,j){
  var v=new Array(ALL.length).fill(0),got=0;for(var q=c.beat;q<Math.min(beats.length,c.beat+c.beats);q++){for(var z=0;z<v.length;z++)v[z]+=fits[q][z];got++;}
  if(!got&&places.length){v=values[values.length-1].slice();}c.first=!j;places.push(c);values.push(v);
 });});
 var course=exports.course(values,function(q){return places[q].first?C.change*.8:C.change*1.35;}),loud=median(sound.map(function(s){return s.level;}));
 var before="";places.forEach(function(c,q){
  c.chord=ALL[course[q]];var deep=new Float64Array(28),e=0,got=0;for(var z=c.beat;z<Math.min(beats.length,c.beat+Math.min(2,c.beats));z++){sound[z].deep.forEach(function(v,p){deep[p]+=v;});e+=sound[z].level;got++;}
  c.quiet=!got||e/got<loud*.02;
  // The bass: the root, or another note of the chord that is clearly heard there.
  var pcs=new Float64Array(12);deep.forEach(function(v,p){pcs[(LOW+p)%12]+=v;});var pc=c.chord.bass;c.chord.tones.forEach(function(t){var o=(c.chord.root+t)%12;if(c.chord.type!=="/2"&&o!==pc&&pcs[o]>.1&&pcs[o]>pcs[pc]*(t===7?3.5:1.9))pc=o;});
  c.pitch=28+(pc+8)%12;
 });
 // Silence before and after the music is not written.
 while(bars.length>1&&bars[0].cells.every(function(c){return c.quiet;}))bars.shift();while(bars.length>1&&bars[bars.length-1].cells.every(function(c){return c.quiet;}))bars.pop();
 var form=options.parts===false?{}:exports.form(bars.map(function(b){return b.cells.map(function(c){return exports.name(c.chord,key).replace(/m?7$|sus4$/,function(x){return x[0]==="m"?"m":"";});});}));
 var time=function(b){return b<beats.length?beats[b]:beats[beats.length-1]+(b-beats.length+1)*(beats[beats.length-1]-beats[beats.length-2]);};
 var speed=function(b){return 60*b.size/(time(b.beat+b.size)-time(b.beat));},bpm=Math.round(median(bars.map(speed)));
 // Slash chords tell the bass. On request it is written out as well, as bass
 // players read it: an octave above the sound, which the little 8 tells.
 var lines=options.bass==="notes",clef=lines?" clef=bass-8 octave=1":STAFF;
 var text="",row=0,now=meter,sung=key,first=bars[0].upbeat&&bars[1]?bars[1].meter:bars[0].meter,chords=[],notes=0;now=first;
 bars.forEach(function(b,j){
  var own=set(j+1,"key"),word="",line="";own=own?Transcribe.readKey(own):sung;
  if(form[j]!==undefined){if(row)line+="\n";row=0;line+="P:"+form[j]+"\n";if(lines)before="";}
  else if(row===4){line+="\n";row=0;}
  if(own.root!==sung.root||own.minor!==sung.minor){line+="[K:"+Transcribe.keyText(own)+clef+"]";sung=own;}
  if(b.meter!==now&&!b.upbeat){line+="[M:"+b.meter+"]";now=b.meter;}
  b.key=Transcribe.keyText(sung);var state={},at=0;
  for(var q=0;q<b.cells.length;q++){
   var c=b.cells[q],name=exports.name(c.chord,sung,lines?undefined:c.pitch%12),units=c.units;
   if(c.quiet){word+="z"+units+" ";at+=units;continue;}
   // A chart names the chord in every bar.
   if(name!==before||!lines&&!q)word+="\""+name+"\"";
   if(name!==before){chords.push({bar:j+1,at:at,text:name});before=name;}
   // The same once more is held.
   while(b.cells[q+1]&&!b.cells[q+1].quiet&&b.cells[q+1].pitch===c.pitch&&b.cells[q+1].chord===c.chord){units+=b.cells[++q].units;}
   word+=(lines?Transcribe.letter(c.pitch,sung,state):"x")+units+" ";at+=units;notes++;
  }
  text+=line+word.trim()+(j+1===bars.length?" |]":" | ");row++;
 });
 var kind=METERS[first];
 return {abc:"X:1\nT:"+String(options.title||"Akkorder").replace(/[\r\n]+/g," ")+"\nM:"+first+"\nL:1/8\nQ:"+(kind.odd?"1/8=":kind.compound?"3/8=":"1/4=")+bpm+"\nK:"+Transcribe.keyText(key)+clef+"\n"+text.replace(/ +\n/g,"\n")+"\n",
  marks:bars.map(function(b,j){return {time:Math.max(0,Math.round(time(b.beat)*1000)/1000),measure:j+1,visit:j};}),inner:[],swing:0,triplets:0,sure:plan.sure,bpm:bpm,unit:kind.odd?"1/8":kind.compound?"3/8":"1/4",smallest:8,count:lines?notes:0,chart:!lines,chords:chords,form:form,rough:true,
  bars:bars.map(function(b){return {meter:b.meter,key:b.key,time:time(b.beat),pickup:!!b.upbeat};})};
};
})();
