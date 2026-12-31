/*\
title: $:/plugins/huwiki/audiosuite-abc/mp4-sound.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// Safari, and every browser on iPad and iPhone, can stop halfway through the sound of a
// film without saying so. The film itself tells how long its sound is. When the browser
// gives less, the sound is taken out of the film and read as a file of its own.
var RATES=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350];
function u32(d,at){return d.getUint32(at);}
function name(d,at){return String.fromCharCode(d.getUint8(at),d.getUint8(at+1),d.getUint8(at+2),d.getUint8(at+3));}
function boxes(d,from,to){
 var out=[];
 for(var at=from;at+8<=to;){
  var size=u32(d,at),head=8;
  if(size===1){size=u32(d,at+8)*4294967296+u32(d,at+12);head=16;}else if(size===0)size=to-at;
  if(size<head||at+size>to)break;
  out.push({type:name(d,at+4),at:at,from:at+head,to:at+size});at+=size;
 }
 return out;
}
function inside(d,box,path){
 for(var i=0;box&&i<path.length;i++)box=boxes(d,box.from,box.to).filter(function(b){return b.type===path[i];})[0];
 return box||null;
}
// The first AAC track: {seconds, delay, rate, channels, kind, scale, step, packets:[{at,size}], entry}. Null for anything else.
exports.track=function(bytes){
 try{
  var d=new DataView(bytes),top=boxes(d,0,d.byteLength);
  if(!top.some(function(b){return b.type==="ftyp";}))return null;
  var moov=top.filter(function(b){return b.type==="moov";})[0];if(!moov)return null;
  var traks=boxes(d,moov.from,moov.to).filter(function(b){return b.type==="trak";});
  for(var i=0;i<traks.length;i++){
   var hdlr=inside(d,traks[i],["mdia","hdlr"]);if(!hdlr||name(d,hdlr.from+8)!=="soun")continue;
   var mdhd=inside(d,traks[i],["mdia","mdhd"]),long=d.getUint8(mdhd.from)===1,scale=u32(d,mdhd.from+(long?20:12));
   var stbl=inside(d,traks[i],["mdia","minf","stbl"]),part=function(t){return inside(d,stbl,[t]);};
   var stsd=part("stsd"),entry=boxes(d,stsd.from+8,stsd.to)[0];if(!entry||entry.type!=="mp4a")return null;
   // The description of the sound lies after the fixed fields, which are longer in QuickTime films.
   var version=d.getUint16(entry.from+8),esds=null,look=[entry.from+28+(version===1?16:version===2?36:0)];
   boxes(d,look[0],entry.to).forEach(function(b){if(b.type==="esds")esds=b;if(b.type==="wave")boxes(d,b.from,b.to).forEach(function(c){if(c.type==="esds")esds=c;});});
   if(!esds)return null;
   var config=0;for(var p=esds.from+4;p<esds.to-3&&!config;){
    var tag=d.getUint8(p++),n=0,b;do{b=d.getUint8(p++);n=n*128+(b&127);}while(b&128);
    if(tag===3){p+=2;var flags=d.getUint8(p++);if(flags&128)p+=2;if(flags&64)p+=d.getUint8(p)+1;if(flags&32)p+=2;}
    else if(tag===4)p+=13;else if(tag===5)config=p;else p+=n;
   }
   if(!config)return null;
   var two=d.getUint16(config),kind=two>>11,index=two>>7&15,channels=two>>3&15;
   var sizes=part("stsz"),fixed=u32(d,sizes.from+4),count=u32(d,sizes.from+8),stsc=part("stsc"),chunks=part("stco"),wide=false;if(!chunks){chunks=part("co64");wide=true;}
   var stts=part("stts"),ticks=0,entries=u32(d,stts.from+4),step=u32(d,stts.from+12);for(var e=0;e<entries;e++)ticks+=u32(d,stts.from+8+e*8)*u32(d,stts.from+12+e*8);
   // What the encoder put before the real beginning
   var edit=inside(d,traks[i],["edts","elst"]),delay=0;if(edit&&d.getUint8(edit.from)===0)for(var q=0;q<u32(d,edit.from+4);q++){var begins=d.getInt32(edit.from+12+q*12);if(begins>=0){delay=begins;break;}}
   var runs=u32(d,stsc.from+4),total=u32(d,chunks.from+4),packets=[],run=0;
   for(var c=0;c<total&&packets.length<count;c++){
    while(run+1<runs&&u32(d,stsc.from+8+(run+1)*12)<=c+1)run++;
    var at=wide?u32(d,chunks.from+8+c*8)*4294967296+u32(d,chunks.from+12+c*8):u32(d,chunks.from+8+c*4);
    for(var k=u32(d,stsc.from+12+run*12);k>0&&packets.length<count;k--){var size=fixed||u32(d,sizes.from+12+packets.length*4);if(at+size>d.byteLength){c=total;break;}packets.push({at:at,size:size});at+=size;}
   }
   return packets.length?{seconds:(ticks-delay)/scale,delay:delay,scale:scale,step:step,rate:RATES[index]||scale,index:index,channels:channels,kind:kind,packets:packets,entry:new Uint8Array(bytes,entry.at,entry.to-entry.at),config:new Uint8Array(bytes,config,2),bytes:bytes}:null;
  }
 }catch(e){/* not a film that can be read here */}
 return null;
};
// The sound alone, as an ordinary m4a file with the same packets.
exports.m4a=function(track,first,last){
 var list=track.packets.slice(first||0,last||undefined),sound=list.reduce(function(n,p){return n+p.size;},0);
 function join(parts){var n=parts.reduce(function(n,p){return n+p.length;},0),out=new Uint8Array(n),at=0;parts.forEach(function(p){out.set(p,at);at+=p.length;});return out;}
 function num(){var out=[];Array.prototype.forEach.call(arguments,function(v){out.push(v>>>24&255,v>>>16&255,v>>>8&255,v&255);});return Uint8Array.from(out);}
 function text(t){return Uint8Array.from(t,function(c){return c.charCodeAt(0);});}
 function box(type){var parts=Array.prototype.slice.call(arguments,1),body=join(parts);return join([num(body.length+8),text(type),body]);}
 var matrix=num(65536,0,0,0,65536,0,0,0,1073741824),length=list.length*track.step,sizes=num.apply(null,list.map(function(p){return p.size;}));
 var ftyp=box("ftyp",text("M4A "),num(0),text("M4A mp42isom"));
 function moov(at){
  return box("moov",
   box("mvhd",num(0,0,0,track.scale,length,65536,0x01000000,0,0),matrix,num(0,0,0,0,0,0,2)),
   box("trak",box("tkhd",num(7,0,0,1,0,length,0,0,0,0x01000000),matrix,num(0,0)),
    first||last?new Uint8Array(0):box("edts",box("elst",num(0,1,length-track.delay,track.delay,65536))),
    box("mdia",box("mdhd",num(0,0,0,track.scale,length,0x55c40000)),box("hdlr",num(0,0),text("soun"),num(0,0,0),text("Sound\u0000")),
     box("minf",box("smhd",num(0,0)),box("dinf",box("dref",num(0,1),box("url ",num(1)))),
      box("stbl",box("stsd",num(0,1),track.entry),box("stts",num(0,1,list.length,track.step)),box("stsc",num(0,1,1,list.length,1)),box("stsz",num(0,0,list.length),sizes),box("stco",num(0,1,at)))))));
 }
 var size=ftyp.length+moov(0).length+8,out=new Uint8Array(size+sound),all=new Uint8Array(track.bytes);
 out.set(join([ftyp,moov(size),num(sound+8),text("mdat")]));var at=size;list.forEach(function(p){out.set(all.subarray(p.at,p.at+p.size),at);at+=p.size;});
 return out.buffer;
};
// The same as a plain stream of packets, where each says how long it is.
exports.adts=function(track,first,last){
 if(track.kind<1||track.kind>4||track.index>12)return null;
 var list=track.packets.slice(first||0,last||undefined),out=new Uint8Array(list.reduce(function(n,p){return n+p.size+7;},0)),all=new Uint8Array(track.bytes),at=0;
 list.forEach(function(p){var n=p.size+7;out.set([255,241,(track.kind-1)<<6|track.index<<2|track.channels>>2,(track.channels&3)<<6|n>>11,n>>3&255,(n&7)<<5|31,252],at);out.set(all.subarray(p.at,p.at+p.size),at+7);at+=n;});
 return out.buffer;
};
var PIECE=20;
// decode(bytes) is the browser's own. make(channels,length,rate) gives an empty buffer.
exports.read=async function(bytes,decode,make){
 var track=exports.track(bytes),best=null,failure=null;
 function enough(b){return !!b&&(!track||b.duration>=track.seconds*.985-.15);}
 function better(b){if(b&&(!best||b.duration>best.duration))best=b;return enough(best);}
 try{if(better(await decode(track?bytes.slice(0):bytes)))return best;}catch(e){failure=e;}
 if(!track)throw failure;
 try{if(better(await decode(exports.m4a(track))))return best;}catch(e){}
 // Piece by piece. Every piece is laid at its own time, so nothing slides.
 for(var form of [exports.m4a,exports.adts])try{
  var per=Math.round(PIECE*track.scale/track.step),lead=4,whole=null;
  for(var n=0;n<track.packets.length;n+=per){
   var from=Math.max(0,n-lead),data=form(track,from,Math.min(track.packets.length,n+per));if(!data)throw Error("form");
   var piece=await decode(data),rate=piece.sampleRate,want=(Math.min(track.packets.length,n+per)-from)*track.step/track.scale;
   if(piece.duration<want-.15)throw Error("short");
   whole=whole||make(piece.numberOfChannels,Math.ceil(track.seconds*rate),rate);
   var skip=Math.round((n-from)*track.step/track.scale*rate),start=Math.round((n*track.step-track.delay)/track.scale*rate);
   if(start<0){skip-=start;start=0;}
   for(var c=0;c<whole.numberOfChannels;c++){var part=piece.getChannelData(Math.min(c,piece.numberOfChannels-1)).subarray(skip,skip+whole.length-start);whole.copyToChannel(part,c,start);}
  }
  if(better(whole))return best;
 }catch(e){}
 if(!best)throw failure;
 // Still not all of it: the caller can say so.
 best.missing=track.seconds-best.duration;
 best.told=(bytes.byteLength/1048576).toFixed(1)+" MB · AAC "+track.kind+" · "+track.rate+" Hz · "+track.packets.length+"/"+Math.round((track.seconds*track.scale+track.delay)/track.step);
 return best;
};
})();
