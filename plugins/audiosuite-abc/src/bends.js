/*\
title: $:/plugins/huwiki/audiosuite-abc/bends.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// Pitch changes inside written notes. Pure functions, and a text format that a
// person can read and correct:
//   bar 2 note 1: 0% -100, 35% 0, 100% 0; vibrato 30 5.2 40%
// Positions are percent of the note, changes are cents (100 = a semitone).
// Vibrato has depth in cents, speed per second, and where in the note it starts.
var LIMIT=500;
exports.LIMIT=LIMIT;
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
// Name each written note by bar, number in its part, and part.
exports.keys=function(notes,written){
 var done={};
 written.forEach(function(bar){
  if(done[bar.measure])return;done[bar.measure]=true;var count={};
  notes.filter(function(n){return n.start>=bar.start-1e-6&&n.start<bar.start+bar.length-1e-6;}).sort(function(a,b){return a.start-b.start||b.pitch-a.pitch;}).forEach(function(n){
   var p=(n.part||0)+1;count[p]=(count[p]||0)+1;n.key=bar.measure+"."+count[p]+(p>1?"."+p:"");
  });
 });
 return notes;
};
exports.clean=function(curve){
 if(!curve)return null;
 var points=(curve.points||[]).filter(function(p){return Number.isFinite(p[0])&&Number.isFinite(p[1]);}).map(function(p){return [clamp(Math.round(p[0]*1000)/1000,0,1),clamp(Math.round(p[1]),-LIMIT,LIMIT)];}).sort(function(a,b){return a[0]-b[0];});
 points=points.filter(function(p,i){return !i||p[0]>points[i-1][0];});
 if(points.every(function(p){return p[1]===0;}))points=[];
 var v=curve.vibrato,vibrato=v&&v.depth>0?{depth:clamp(Math.round(v.depth),1,200),rate:clamp(Math.round((v.rate||5)*10)/10,1,12),from:clamp(Math.round((v.from||0)*100)/100,0,.95)}:null;
 return points.length||vibrato?{points:points,vibrato:vibrato}:null;
};
// The bend in cents, without vibrato. Outside the points the end values hold.
exports.bend=function(points,at){
 if(!points||!points.length)return 0;
 if(at<=points[0][0])return points[0][1];
 for(var i=1;i<points.length;i++)if(at<=points[i][0]){var a=points[i-1],b=points[i];return a[1]+(b[1]-a[1])*(at-a[0])/(b[0]-a[0]);}
 return points[points.length-1][1];
};
exports.value=function(curve,at,seconds){
 if(!curve)return 0;
 var v=curve.vibrato,out=exports.bend(curve.points,at);
 if(v&&at>v.from){var t=(at-v.from)*seconds;out+=v.depth*Math.min(1,t/.15)*Math.sin(2*Math.PI*v.rate*t);}
 return out;
};
// Fewer points with the same shape: nothing moves more than `limit` cents.
exports.simplify=function(points,limit){
 if(points.length<3)return points.slice();
 var a=points[0],b=points[points.length-1],worst=0,at=0;
 for(var i=1;i<points.length-1;i++){
  var line=a[1]+(b[1]-a[1])*(points[i][0]-a[0])/((b[0]-a[0])||1),d=Math.abs(points[i][1]-line);
  if(d>worst){worst=d;at=i;}
 }
 if(worst<=limit)return [a,b];
 return exports.simplify(points.slice(0,at+1),limit).slice(0,-1).concat(exports.simplify(points.slice(at),limit));
};
// Replace only the stretch that was drawn. The rest of the note is kept.
exports.draw=function(curve,drawn,limit){
 drawn=drawn.slice().sort(function(a,b){return a[0]-b[0];});if(!drawn.length)return curve;
 var old=curve&&curve.points||[],from=drawn[0][0],to=drawn[drawn.length-1][0],out=[];
 if(from>.03){old.filter(function(p){return p[0]<from-.01;}).forEach(function(p){out.push(p);});if(!out.length)out.push([0,exports.bend(old,0)]);out.push([from-.01,exports.bend(old,from-.01)]);}
 else drawn[0]=[0,drawn[0][1]];
 var end=[];
 if(to<.97){end.push([to+.01,exports.bend(old,to+.01)]);old.filter(function(p){return p[0]>to+.01;}).forEach(function(p){end.push(p);});if(end[end.length-1][0]<1)end.push([1,exports.bend(old,1)]);}
 else drawn[drawn.length-1]=[1,drawn[drawn.length-1][1]];
 return exports.clean({points:out.concat(exports.simplify(drawn,limit===undefined?6:limit),end),vibrato:curve&&curve.vibrato});
};
exports.shapes={
 "up1":[[0,0],[.3,100],[1,100]],"up2":[[0,0],[.35,200],[1,200]],
 "updown":[[0,0],[.3,200],[.55,200],[.85,0],[1,0]],"in":[[0,-100],[.25,0],[1,0]],"fall":[[0,0],[.65,0],[1,-200]]
};
exports.sign=function(curve){
 if(!curve)return "";var p=curve.points,out="";
 if(p.length){var first=p[0][1],last=exports.bend(p,1),high=Math.max.apply(null,p.map(function(x){return x[1];})),low=Math.min.apply(null,p.map(function(x){return x[1];}));
  if(last-first>30)out="↗";else if(last-first<-30)out="↘";else if(high-Math.max(first,last)>30)out="⌒";else if(Math.min(first,last)-low>30)out="⌣";
 }
 return out+(curve.vibrato?"∿":"");
};
exports.text=function(curve){
 var c=exports.clean(curve);if(!c)return "";
 var out=c.points.map(function(p){return Math.round(p[0]*1000)/10+"% "+p[1];}).join(", ");
 if(c.vibrato)out+=(out?"; ":"")+"vibrato "+c.vibrato.depth+" "+c.vibrato.rate+" "+Math.round(c.vibrato.from*100)+"%";
 return out;
};
exports.read=function(text){
 var curve={points:[],vibrato:null},ok=true;
 String(text).split(";").forEach(function(part){
  part=part.trim();if(!part)return;
  var v=/^vibrato\s+(\d+(?:\.\d+)?)(?:\s+(\d+(?:\.\d+)?))?(?:\s+(\d+(?:\.\d+)?)\s*%)?$/i.exec(part);
  if(v){curve.vibrato={depth:Number(v[1]),rate:Number(v[2]||5),from:Number(v[3]||0)/100};return;}
  part.split(",").forEach(function(p){var m=/^\s*(\d+(?:\.\d+)?)\s*%\s*([+\-−]?\d+(?:\.\d+)?)\s*$/.exec(p);if(m)curve.points.push([Number(m[1])/100,Number(m[2].replace("−","-"))]);else ok=false;});
 });
 return ok?exports.clean(curve)||{points:[],vibrato:null}:null;
};
exports.parse=function(text){
 var out={};
 String(text||"").split(/\r?\n/).forEach(function(line){
  var m=/^\s*bar\s+(\d+)\s+note\s+(\d+)(?:\s+part\s+(\d+))?\s*:(.*)$/i.exec(line);if(!m)return;
  var c=exports.clean(exports.read(m[4]));if(c)out[Number(m[1])+"."+Number(m[2])+(Number(m[3])>1?"."+Number(m[3]):"")]=c;
 });
 return out;
};
exports.format=function(all){
 return Object.keys(all).filter(function(k){return exports.clean(all[k]);}).sort(function(a,b){a=a.split(".");b=b.split(".");return a[0]-b[0]||(a[2]||1)-(b[2]||1)||a[1]-b[1];}).map(function(k){
  var p=k.split(".");return "bar "+p[0]+" note "+p[1]+(p[2]?" part "+p[2]:"")+": "+exports.text(all[k]);
 }).join("\n");
};
// A regular waver is stored as vibrato around a slower curve, not as many points.
function waver(seen,seconds){
 var n=Math.round(seconds*100),i,j,k=0,v=[];if(n<50)return null;
 for(i=0;i<=n;i++){var x=i/n;while(k<seen.length-2&&seen[k+1][0]<x)k++;var a=seen[k],b=seen[k+1];v.push(x<=seen[0][0]?seen[0][1]:x>=seen[seen.length-1][0]?seen[seen.length-1][1]:a[1]+(b[1]-a[1])*clamp((x-a[0])/((b[0]-a[0])||1),0,1));}
 function smooth(w){var out=[];for(i=0;i<=n;i++){var r=Math.min(w,i,n-i),sum=0;for(j=i-r;j<=i+r;j++)sum+=v[j];out.push(sum/(2*r+1));}return out;}
 function rest(w){var d=smooth(w),r=v.map(function(y,i){return y-d[i];}),cross=[];for(i=15;i<=n-15;i++)if(r[i-1]<0&&r[i]>=0)cross.push(i-1+r[i-1]/(r[i-1]-r[i]));return {drift:d,r:r,cross:cross};}
 var m=rest(12);
 // Average over exactly one turn once its length is known.
 if(m.cross.length<3)return null;
 var turn=(m.cross[m.cross.length-1]-m.cross[0])/(m.cross.length-1);m=rest(clamp(Math.round((turn-1)/2),4,20));
 if(m.cross.length<3)return null;
 var gaps=[];for(i=1;i<m.cross.length;i++)gaps.push(m.cross[i]-m.cross[i-1]);
 turn=gaps.reduce(function(a,b){return a+b;},0)/gaps.length;
 if(turn<11||turn>30||gaps.some(function(g){return Math.abs(g-turn)>.35*turn;}))return null;
 var first=Math.max(0,m.cross[0]),last=Math.min(n,m.cross[m.cross.length-1]),sum=0;for(i=Math.ceil(first);i<=last;i++)sum+=m.r[i]*m.r[i];
 var depth=Math.sqrt(2*sum/Math.max(1,last-first));if(depth<8||(last-first)<.4*n)return null;
 var start=Math.max(0,m.cross[0]-turn),half=Math.round(turn/2),head=Math.min(Math.floor(n/3),half+Math.ceil(seen[0][0]*n)),tail=Math.min(Math.floor(n/3),half+Math.ceil((1-seen[seen.length-1][0])*n)),drift=m.drift.slice();
 for(i=0;i<=head;i++)drift[i]=drift[head];for(i=0;i<=tail;i++)drift[n-i]=drift[n-tail];
 if(start>turn){for(i=0;i<start;i++)drift[i]=v[i];}
 return exports.clean({points:exports.simplify(drift.map(function(y,i){return [i/n,y];}),12),vibrato:{depth:depth,rate:100/turn,from:start<turn?0:start/n}});
}
// Turn a measured curve into one that can be edited.
exports.fromHeard=function(row,pitch,from,to){
 var seen=row.filter(function(x){return x[1]!==null;}).map(function(x){return [clamp((x[0]-from)/(to-from),0,1),(x[1]-pitch)*100];});
 if(seen.length<3)return null;
 // The first and last moments also contain the neighbouring notes.
 var edge=Math.min(.15,.04/(to-from)),inner=seen.filter(function(x){return x[0]>=edge&&x[0]<=1-edge;});if(inner.length>=3)seen=inner;
 var wave=waver(seen,to-from);if(wave)return wave;
 seen[0]=[0,seen[0][1]];seen[seen.length-1]=[1,seen[seen.length-1][1]];
 return exports.clean({points:exports.simplify(seen,9)});
};
})();
