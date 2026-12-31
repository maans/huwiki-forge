/*\
title: $:/plugins/huwiki/abc/percussion-sounds.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// Cajon and egg shaker. General MIDI has neither, so they are made here from
// plain waves and noise: nothing is fetched, and no recording is used. Players
// that cannot make them play the nearest General MIDI drum instead.
function noise(seed){var h=seed>>>0||1;return function(){h^=h<<13;h^=h>>>17;h^=h<<5;return (h>>>0)/2147483648-1;};}
// A filter of the second order: "low", "high" or "band".
function filter(kind,hz,q,rate){
 var w=2*Math.PI*Math.min(hz,rate*.45)/rate,cos=Math.cos(w),alpha=Math.sin(w)/(2*q),a0=1+alpha,b0,b1,b2,x1=0,x2=0,y1=0,y2=0;
 if(kind==='low'){b1=1-cos;b0=b2=b1/2;}else if(kind==='high'){b1=-(1+cos);b0=b2=-b1/2;}else{b0=alpha;b1=0;b2=-alpha;}
 return function(x){var y=(b0*x+b1*x1+b2*x2+2*cos*y1-(1-alpha)*y2)/a0;x2=x1;x1=x;y2=y1;y1=y;return y;};
}
function fill(seconds,rate,make){var out=new Float32Array(Math.ceil(seconds*rate)),peak=1e-6,i;for(i=0;i<out.length;i++){out[i]=make(i/rate);peak=Math.max(peak,Math.abs(out[i]));}for(i=0;i<out.length;i++)out[i]*=Math.min(1,(out.length-i)/(rate*.01));return {data:out,peak:peak};}
var fall=function(t,time){return Math.exp(-t/time);};
var makers={
 // The palm in the middle of the plate: a short, deep and woody boom.
 'cajon-bass':function(rate){var n=noise(11),low=filter('low',420,.8,rate),knock=filter('band',210,2.2,rate),phase=0;return fill(.42,rate,function(t){phase+=2*Math.PI*(66+46*fall(t,.022))/rate;return Math.sin(phase)*fall(t,.105)*1.15+knock(n())*fall(t,.035)*1.5+low(n())*fall(t,.012)*.8;});},
 // The fingers at the upper edge: wood, and the wires behind the plate.
 'cajon-slap':function(rate){var n=noise(23),wires=filter('high',2300,.7,rate),body=filter('band',1150,1.1,rate),a=0,b=0;return fill(.26,rate,function(t){a+=2*Math.PI*(248+50*fall(t,.008))/rate;b+=2*Math.PI*438/rate;var x=n();return wires(x)*(fall(t,.05)*.62+fall(t,.011)*.5)+body(x)*fall(t,.02)*1.4+Math.sin(a)*fall(t,.032)*.5+Math.sin(b)*fall(t,.018)*.28;});},
 // One finger, almost nothing.
 'cajon-tap':function(rate){var n=noise(37),body=filter('band',900,1.2,rate),wires=filter('high',3200,.7,rate),a=0;return fill(.09,rate,function(t){a+=2*Math.PI*340/rate;var x=n();return body(x)*fall(t,.012)*1.2+wires(x)*fall(t,.016)*.22+Math.sin(a)*fall(t,.015)*.35;});},
 // The seeds swell and stop when they reach the wall of the egg.
 'egg':function(rate){var n=noise(51),high=filter('high',5200,.8,rate),band=filter('band',8200,.9,rate);return fill(.1,rate,function(t){var x=n(),grow=Math.min(1,t/.014);return (high(x)*.5+band(x))*grow*grow*fall(Math.max(0,t-.014),.016);});},
 'egg-long':function(rate){var n=noise(67),high=filter('high',4600,.8,rate),band=filter('band',7600,.9,rate);return fill(.15,rate,function(t){var x=n(),grow=Math.min(1,t/.022);return (high(x)*.5+band(x))*grow*grow*fall(Math.max(0,t-.022),.03);});}
};
exports.names=Object.keys(makers);
exports.has=function(name){return Object.prototype.hasOwnProperty.call(makers,name);};
var made={};
// Samples at this rate, with the loudest at 1.
exports.samples=function(name,rate){
 if(!exports.has(name))return null;var key=name+'/'+rate;
 if(!made[key]){var r=makers[name](rate);for(var i=0;i<r.data.length;i++)r.data[i]/=r.peak;made[key]=r.data;}
 return made[key];
};
// The same as a buffer for Web Audio. level fits it to the fetched drum samples.
exports.buffer=function(ctx,name,level){
 var data=exports.samples(name,ctx.sampleRate);if(!data)return null;
 var buffer=ctx.createBuffer(1,data.length,ctx.sampleRate),out=buffer.getChannelData(0);for(var i=0;i<data.length;i++)out[i]=data[i]*level;return buffer;
};
})();
