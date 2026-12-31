/*\
title: $:/plugins/huwiki/audiosuite-abc/record.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// Record with a silent metronome, and cut a recording before it is used. The
// first part is pure functions; the second draws and listens.
var Transcribe=require("$:/plugins/huwiki/audiosuite-abc/transcribe.js");
// ---- Pure ---------------------------------------------------------------
// The metronome for a meter: {step: seconds between ticks, ticks:[2 first in
// bar, 1 first in group, 0 other], bar: seconds, unit}. tempo counts quarters,
// dotted quarters in compound meters and quavers in uneven ones.
exports.meter=function(name,tempo){
 var m=Transcribe.METERS[name]||Transcribe.METERS["4/4"],ticks=[],beat=60/tempo;
 if(m.odd){
  var groups=m.groups||({5:[2,3],7:[2,2,3],11:[2,2,3,2,2]})[m.cells];
  groups.forEach(function(g,i){for(var k=0;k<g;k++)ticks.push(k?0:i?1:2);});
  return {step:beat,ticks:ticks,bar:beat*ticks.length,unit:"1/8",quaver:beat};
 }
 for(var i=0;i<m.beats;i++)ticks.push(i?1:2);
 return {step:beat,ticks:ticks,bar:beat*m.beats,unit:m.compound?"3/8":"1/4",quaver:beat/(m.compound?3:2)};
};
// Tempo from presses: the middle of the last ones, or null.
exports.tap=function(times){
 var t=times.slice(-9),d=[];for(var i=1;i<t.length;i++)d.push(t[i]-t[i-1]);
 if(!d.length)return null;d.sort(function(a,b){return a-b;});return Math.max(30,Math.min(400,Math.round(60/d[d.length>>1])));
};
// Where the sound begins and ends, with a little room around it.
exports.sounding=function(samples,rate){
 var size=Math.round(rate*.02),n=Math.floor(samples.length/size),level=[],peak=0,i,k;
 for(i=0;i<n;i++){var s=0;for(k=i*size;k<(i+1)*size;k++)s+=samples[k]*samples[k];s=Math.sqrt(s/size);level.push(s);peak=Math.max(peak,s);}
 if(peak<1e-4)return [0,samples.length/rate];
 var sorted=level.slice().sort(function(a,b){return a-b;}),noise=sorted[Math.floor(n*.1)]||0,limit=Math.max(peak*.05,Math.min(peak*.3,noise*3)),from=0,to=n-1;
 // Three loud pieces in a row, so that a knock is not taken for music.
 while(from<n-3&&!(level[from]>limit&&level[from+1]>limit&&level[from+2]>limit))from++;
 while(to>from+3&&!(level[to]>limit&&level[to-1]>limit))to--;
 return [Math.max(0,from*size/rate-.12),Math.min(samples.length/rate,(to+1)*size/rate+.25)];
};
// Bar times after the first beat at `start`. Players and microphones are a
// little late. The notes themselves tell how much. The first bar may begin just
// before the cut, so its time can be below zero.
exports.bars=function(start,meter,notes,end){
 var x=0,y=0;notes.forEach(function(n){var a=2*Math.PI*(n.from-start)/meter.quaver;x+=Math.cos(a);y+=Math.sin(a);});
 var late=Math.atan2(y,x)/2/Math.PI;if(late<-.4)late+=1;
 // No clear beat: leave the metronome as it is.
 var clear=notes.length?Math.sqrt(x*x+y*y)/notes.length:0;if(clear<.35)late=0;
 var out=[];for(var t=start+late*meter.quaver;t<end+meter.bar;t+=meter.bar)if(t>-meter.bar)out.push(Math.round(t*1000)/1000);
 return {bars:out,late:late*meter.quaver,clear:clear};
};
exports.wav=function(samples,rate){
 var view=new DataView(new ArrayBuffer(44+samples.length*2)),i;
 function text(at,s){for(var k=0;k<s.length;k++)view.setUint8(at+k,s.charCodeAt(k));}
 text(0,"RIFF");view.setUint32(4,36+samples.length*2,true);text(8,"WAVEfmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
 view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,"data");view.setUint32(40,samples.length*2,true);
 for(i=0;i<samples.length;i++){var v=Math.max(-1,Math.min(1,samples[i]));view.setInt16(44+i*2,v<0?v*32768:v*32767,true);}
 return view.buffer;
};
// One channel between two times, with tiny fades so that the cut does not click.
exports.cut=function(channels,rate,from,to){
 var a=Math.max(0,Math.round(from*rate)),b=Math.min(channels[0].length,Math.round(to*rate)),out=new Float32Array(Math.max(0,b-a)),fade=Math.min(Math.round(rate*.005),out.length>>1);
 for(var i=0;i<out.length;i++){var s=0;for(var c=0;c<channels.length;c++)s+=channels[c][a+i];out[i]=s/channels.length*(i<fade&&a?i/fade:1)*(out.length-1-i<fade?(out.length-1-i)/fade:1);}
 return out;
};
// ---- Cutting ------------------------------------------------------------
// options: {el, button, tr, buffer, range, note, done(from,to), label}
exports.trimmer=function(options){
 var el=options.el,tr=options.tr,buffer=options.buffer,total=buffer.duration,data=[],context=null,source=null,began=0,frame=0;
 for(var c=0;c<buffer.numberOfChannels;c++)data.push(buffer.getChannelData(c));
 var from=options.range?options.range[0]:0,to=options.range?options.range[1]:total,box=el("div","forge-score-trim"),canvas=el("canvas","forge-score-trimmer"),row=el("div","forge-score-tools"),ink=canvas.getContext("2d");
 canvas.title=tr("Træk i de to kanter for at klippe","Drag the two edges to cut");
 function number(text,get,set){var l=el("label","",text+" "),i=el("input","forge-score-number");i.type="number";i.step="0.1";i.min="0";i.onchange=function(){var v=Number(i.value);stop();set(v);i.value=Math.round(get()*100)/100;show();};l.appendChild(i);l.show=function(){var v=String(Math.round(get()*100)/100);if(i.value!==v&&document.activeElement!==i)i.value=v;};return l;}
 function setFrom(v){from=Math.max(0,Math.min(to-.2,v));}function setTo(v){to=Math.min(total,Math.max(from+.2,v));}
 var first=number(tr("Fra","From"),function(){return from;},setFrom),last=number(tr("Til","To"),function(){return to;},setTo),length=el("span","forge-score-note");
 var play=options.button("","",function(){source?stop():start();},"forge-score-hear");
 row.append(play,first,last,options.button(tr("Fjern stilhed","Remove silence"),tr("Klip til dér, hvor musikken begynder og slutter","Cut to where the music begins and ends"),function(){stop();var r=exports.sounding(data[0],buffer.sampleRate);from=r[0];to=r[1];show();}),
  options.button(tr("Hele optagelsen","Whole recording"),"",function(){stop();from=0;to=total;show();}),length);
 var write=options.button(options.label||tr("🎼 Skriv noderne","🎼 Write the notes"),"",function(){stop();options.done(from,to);},"forge-score-write");
 const finish=el("div","forge-score-tools");finish.append(write);
 if(options.chart)finish.append(options.button(tr("🎸 Skriv akkorder + bas","🎸 Write chords + bass"),tr("Et groft akkordskema med form og bastoner (C/E). Kan også bruges til rodede optagelser med et helt band.","A rough chord chart with form and bass notes (C/E). Also for noisy recordings of a whole band."),function(){stop();options.done(from,to,"chords");},"forge-score-write forge-score-chart"));
 box.append(canvas,row,finish);
 function start(){
  context=context||new (window.AudioContext||window.webkitAudioContext)();context.resume();source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);
  source.onended=function(){stop();};began=context.currentTime+.03;source.start(began,from,to-from);show();run();
 }
 function stop(){if(source){source.onended=null;try{source.stop();}catch(e){}source=null;}cancelAnimationFrame(frame);show();}
 function run(){if(!source||!box.isConnected)return source&&stop();show();frame=requestAnimationFrame(run);}
 function show(){
  first.show();last.show();
  // Only when it changes: Safari loses a tap on a button whose text is replaced
  // between the finger going down and up.
  var text=source?"⏹\uFE0E "+tr("Stop","Stop"):tr("▶ Hør udsnittet","▶ Hear the selection");if(play.textContent!==text)play.textContent=text;
  var n=function(v){return v.toFixed(1).replace(".",tr(",","."));};text=n(to-from)+" s "+tr("af","of")+" "+n(total)+" s";if(length.textContent!==text)length.textContent=text;
  var w=canvas.clientWidth,h=canvas.clientHeight,scale=window.devicePixelRatio||1;if(!w)return;
  if(canvas.width!==Math.round(w*scale)){canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);}
  ink.setTransform(scale,0,0,scale,0,0);ink.clearRect(0,0,w,h);ink.fillStyle="#f3f5fa";ink.fillRect(0,0,w,h);
  var a=from/total*w,b=to/total*w,x;ink.fillStyle="#dfe8fb";ink.fillRect(a,0,b-a,h);
  if(!canvas.peaks||canvas.peaks.length!==w){canvas.peaks=[];var top=1e-6;for(x=0;x<w;x++){var p=0;for(var i=Math.floor(x/w*data[0].length),e=Math.min(data[0].length,Math.floor((x+1)/w*data[0].length)+1),s=Math.max(1,Math.floor((e-i)/60));i<e;i+=s)p=Math.max(p,Math.abs(data[0][i]));canvas.peaks.push(p);top=Math.max(top,p);}canvas.top=top;}
  for(x=0;x<w;x++){var v=Math.max(1,canvas.peaks[x]/canvas.top*(h-12));ink.fillStyle=x>=a&&x<=b?"#5b77ad":"#c3cbdb";ink.fillRect(x,(h-v)/2,1,v);}
  ink.fillStyle="#2f6fed";[a,b].forEach(function(x,i){ink.fillRect(x-1.5,0,3,h);ink.beginPath();ink.roundRect?ink.roundRect(x+(i?-9:-3),h/2-16,12,32,5):ink.rect(x+(i?-9:-3),h/2-16,12,32);ink.fill();});
  if(source){x=(from+Math.max(0,context.currentTime-began))/total*w;ink.fillStyle="#c8371b";ink.fillRect(x-1,0,2,h);}
 }
 var grip=null;
 canvas.addEventListener("pointerdown",function(event){stop();var b=canvas.getBoundingClientRect(),t=(event.clientX-b.left)/b.width*total;grip=Math.abs(t-from)<=Math.abs(t-to)?"from":"to";canvas.setPointerCapture(event.pointerId);move(event);});
 function move(event){if(!grip)return;var b=canvas.getBoundingClientRect(),t=(event.clientX-b.left)/b.width*total;grip==="from"?setFrom(t):setTo(t);show();}
 canvas.addEventListener("pointermove",move);["pointerup","pointercancel"].forEach(function(type){canvas.addEventListener(type,function(){grip=null;});});
 box.close=function(){stop();if(context)context.close();context=null;};box.show=show;
 setTimeout(show);if(window.ResizeObserver)new ResizeObserver(function(){show();}).observe(canvas);
 return box;
};
// How many seconds later the same sound comes in b than in a, at most 2 either
// way. Both are compared by how their strength changes, 200 times a second.
exports.lag=function(a,rateA,b,rateB){
 function shape(s,rate){
  var step=rate/200,n=Math.min(6000,Math.floor(s.length/step)),v=new Float32Array(n),last=0;
  for(var i=0;i<n;i++){var sum=0,from=Math.floor(i*step),to=Math.floor((i+1)*step);for(var k=from;k<to;k++)sum+=s[k]*s[k];var x=Math.log(1e-4+Math.sqrt(sum/(to-from)));v[i]=i?x-last:0;last=x;}
  return v;
 }
 var x=shape(a,rateA),y=shape(b,rateB),best=-Infinity,at=0;
 for(var d=-400;d<=400;d++){var sum=0,n=0;for(var i=Math.max(0,-d);i<x.length&&i+d<y.length;i++){sum+=x[i]*y[i+d];n++;}if(n>100&&sum>best){best=sum;at=d;}}
 return at/200;
};
// A film from the browser may not know how long it is until it has been asked
// for its end.
exports.measure=function(player){
 if(player.duration!==Infinity)return;
 player.addEventListener("durationchange",function known(){if(!Number.isFinite(player.duration))return;player.removeEventListener("durationchange",known);player.currentTime=0;});
 player.currentTime=1e7;
};
exports.download=function(file){
 var a=document.createElement("a"),url=URL.createObjectURL(file);a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},60000);
};
// ---- Recording ----------------------------------------------------------
var TAP='class T extends AudioWorkletProcessor{process(i){if(i[0]&&i[0][0])this.port.postMessage([currentTime,i[0][0].slice()]);return true;}}registerProcessor("forge-tap",T);';
// options: {el, button, tr, meters:[[value,text]], remember:{}, done({buffer,
// range, start, meter, tempo, name, film}), cancel}. film is a video file with the
// same times as buffer, or null.
exports.recorder=function(options){
 var el=options.el,tr=options.tr,button=options.button,kept=options.remember,box=el("div","forge-score-recorder"),context=null,stream=null,node=null,pieces=[],zero=null,frame=0,clicks=[],running=false,first=0,m=null,taps=[],level=0,loudest=0,closed=false,camera=null,film=null,asked=0;
 function select(text,list,name){var l=el("label","",text+" "),s=el("select");list.forEach(function(o){var e=el("option","",o[1]);e.value=o[0];s.appendChild(e);});s.value=kept[name];s.onchange=function(){kept[name]=s.value;draw();};l.appendChild(s);l.select=s;return l;}
 var setup=el("div","forge-score-tools"),meter=select(tr("Taktart","Meter"),options.meters,"meter"),tempoBox=el("label","",tr("Tempo","Tempo")+" "),tempo=el("input","forge-score-number"),unit=el("span");
 tempo.type="number";tempo.min="30";tempo.max="400";tempo.value=kept.tempo;tempo.onchange=function(){kept.tempo=Math.max(30,Math.min(400,Math.round(Number(tempo.value))||100));tempo.value=kept.tempo;draw();};tempoBox.append(tempo,unit);
 var tapping=button(tr("Tryk tempoet","Tap the tempo"),tr("Tryk i takt med musikken","Press in time with the music"),function(){var t=performance.now()/1000;if(taps.length&&t-taps[taps.length-1]>2.5)taps=[];taps.push(t);var v=exports.tap(taps);if(v){tempo.value=v;kept.tempo=v;draw();}});
 var count=select(tr("Indtælning","Count-in"),[["0",tr("ingen","none")],["1",tr("1 takt","1 bar")],["2",tr("2 takter","2 bars")]],"count"),sound=select(tr("Metronom","Metronome"),[["light",tr("lydløs, kun lys","silent, light only")],["count",tr("klik kun i indtællingen","clicks in the count-in only")],["click",tr("klik hele vejen (brug hovedtelefoner)","clicks throughout (use headphones)")],["none",tr("ingen, spil frit","none, play freely")]],"sound");
 setup.append(meter,tempoBox,tapping,sound,count);
 // Microphone and camera. Their names are known once the browser has said yes.
 var gear=el("div","forge-score-tools"),mic=select(tr("Mikrofon","Microphone"),[["",tr("standard","default")]],"mic"),names=button(tr("Vælg mikrofon …","Choose the microphone …"),tr("Browseren spørger om lov først","The browser asks for permission first"),async function(){
   try{var s=await navigator.mediaDevices.getUserMedia({audio:true});s.getTracks().forEach(function(t){t.stop();});await devices();if(!mic.hidden)mic.select.focus();}catch(e){problem(e);}
  }),filming=select(tr("Billede","Picture"),[["",tr("kun lyd","sound only")],["user",tr("🎥 film mig imens","🎥 film me too")]],"film"),view=el("video","forge-score-camera");
 view.muted=true;view.autoplay=true;view.setAttribute("playsinline","");view.hidden=true;filming.select.onchange=function(){kept.film=filming.select.value;look();};gear.append(mic,names,filming);
 function problem(e){say.textContent=e&&e.name==="NotAllowedError"?tr("Browseren må ikke bruge mikrofonen eller kameraet. Giv lov ved hængelåsen i adresselinjen, og prøv igen.","The browser may not use the microphone or camera. Allow it at the padlock in the address bar and try again."):tr("Der blev ikke fundet en mikrofon eller et kamera, som browseren kan bruge.","No microphone or camera was found that the browser can use.");}
 async function devices(){
  var all=[];try{all=await navigator.mediaDevices.enumerateDevices();}catch(e){}
  var heard=all.filter(function(d){return d.kind==="audioinput"&&d.label&&d.deviceId!=="default"&&d.deviceId!=="communications";}),known=heard.length>0;
  function fill(s,name,list){s.textContent="";list.forEach(function(o){var e=el("option","",o[1]);e.value=o[0];s.appendChild(e);});if(!list.some(function(o){return o[0]===kept[name];}))kept[name]="";s.value=kept[name];}
  fill(mic.select,"mic",[["",tr("standard","default")]].concat(heard.map(function(d){return [d.deviceId,d.label];})));mic.hidden=heard.length<2;names.hidden=known;
  if(all.filter(function(d){return d.kind==="videoinput";}).length>1&&filming.select.options.length<3){var e=el("option","",tr("🎥 kameraet bagpå","🎥 the camera on the back"));e.value="environment";filming.select.appendChild(e);filming.select.value=kept.film;}
 }
 function dark(){if(camera)camera.getTracks().forEach(function(t){t.stop();});camera=null;view.srcObject=null;view.hidden=true;}
 // The picture is shown before the recording, so that one can stand right.
 async function look(){
  var mine=++asked;dark();if(!kept.film)return;
  try{
   var s=await navigator.mediaDevices.getUserMedia({video:{facingMode:kept.film,width:{ideal:960},height:{ideal:540}}});
   if(closed||mine!==asked){s.getTracks().forEach(function(t){t.stop();});return;}
   camera=s;view.srcObject=s;view.hidden=false;view.classList.toggle("forge-score-mirror",kept.film==="user");var p=view.play();if(p)p.catch(function(){});devices();
  }catch(e){if(mine!==asked)return;kept.film="";filming.select.value="";problem(e);}
 }
 var lamps=el("div","forge-score-lamps"),say=el("p","forge-score-count");say.setAttribute("role","status");
 var meterBar=el("div","forge-score-level"),fill=el("span");meterBar.appendChild(fill);
 var go=button(tr("🎙 Optag","🎙 Record"),"",function(){running?finish():begin();},"forge-score-record"),back=button(tr("Annullér","Cancel"),"",function(){close();options.cancel();});
 var row=el("div","forge-score-tools");row.append(go,back);box.append(setup,gear,view,lamps,say,meterBar,row);
 function draw(){
  m=exports.meter(kept.meter,Number(kept.tempo));unit.textContent=" "+({"1/8":tr("ottendedele","quavers"),"3/8":tr("punkterede fjerdedele","dotted quarters"),"1/4":tr("fjerdedele","quarters")})[m.unit]+tr(" i minuttet"," a minute");
  var free=kept.sound==="none";[meter,tempoBox,tapping,count].forEach(function(x){x.hidden=free;});lamps.hidden=free;
  lamps.textContent="";m.ticks.forEach(function(t){lamps.appendChild(el("i",t===2?"forge-score-lamp forge-score-one":t?"forge-score-lamp forge-score-group":"forge-score-lamp"));});
 }
 function click(at,strong){var o=context.createOscillator(),g=context.createGain();o.frequency.value=strong?1600:1050;g.gain.setValueAtTime(.35,at);g.gain.exponentialRampToValueAtTime(.001,at+.05);o.connect(g);g.connect(context.destination);o.start(at);o.stop(at+.06);clicks.push(o);}
 async function begin(){
  go.disabled=true;say.textContent=tr("Giv browseren lov til at bruge mikrofonen …","Allow the browser to use the microphone …");
  try{
   if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw Error("none");
   // Music, not speech: nothing may be filtered away.
   stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1,deviceId:kept.mic?{ideal:kept.mic}:undefined}});devices();
   if(closed||!box.isConnected){stream.getTracks().forEach(function(t){t.stop();});return;}
   context=new (window.AudioContext||window.webkitAudioContext)();await context.resume();
   var input=context.createMediaStreamSource(stream),mute=context.createGain();mute.gain.value=0;mute.connect(context.destination);pieces=[];zero=null;loudest=0;
   var take=function(time,samples){if(zero===null)zero=time;pieces.push([time-zero,samples]);for(var i=0;i<samples.length;i+=4)level=Math.max(level,Math.abs(samples[i]));};
   try{// A data: address also works in a wiki that is opened as a file.
    await context.audioWorklet.addModule("data:text/javascript,"+encodeURIComponent(TAP));node=new AudioWorkletNode(context,"forge-tap");node.port.onmessage=function(e){if(running)take(e.data[0],e.data[1]);};}
   catch(e){node=context.createScriptProcessor(4096,1,1);var clock=null;node.onaudioprocess=function(e){
     // The older way is heard two blocks later, and its times are uneven.
     if(clock===null)clock=(e.playbackTime||context.currentTime+e.inputBuffer.duration)-2*e.inputBuffer.duration;
     if(running)take(clock,e.inputBuffer.getChannelData(0).slice());clock+=e.inputBuffer.duration;};}
   input.connect(node);node.connect(mute);
  }catch(e){release();go.disabled=false;say.textContent=e.name==="NotAllowedError"?tr("Browseren må ikke bruge mikrofonen. Giv lov ved hængelåsen i adresselinjen, og prøv igen.","The browser may not use the microphone. Allow it at the padlock in the address bar and try again."):tr("Der blev ikke fundet en mikrofon.","No microphone was found.");return;}
  film=null;if(camera)try{film=roll(new MediaStream(camera.getVideoTracks().concat(stream.getAudioTracks())));}catch(e){film=null;}
  var free=kept.sound==="none",bars=free?0:Number(kept.count);first=context.currentTime+.25+bars*m.bar;running=true;
  if(kept.sound==="count"||kept.sound==="click")for(var b=0;b<bars;b++)m.ticks.forEach(function(t,i){if(t)click(first-(bars-b)*m.bar+i*m.step,t===2);});
  box.classList.add("forge-score-recording");[setup,gear].forEach(function(part){part.querySelectorAll("select,input,button").forEach(function(x){x.disabled=true;});});go.disabled=false;go.textContent=tr("⏹ Stop","⏹ Stop");go.focus({preventScroll:true});run();
 }
 // MP4 where the browser can, for it plays everywhere.
 function roll(both){
  var type=["video/mp4;codecs=avc1.42E01F,mp4a.40.2","video/webm;codecs=vp8,opus","video/webm","video/mp4"].find(function(t){return MediaRecorder.isTypeSupported(t);}),r=new MediaRecorder(both,{mimeType:type,videoBitsPerSecond:1500000,audioBitsPerSecond:160000}),parts=[];
  var whole=new Promise(function(done){r.ondataavailable=function(e){if(e.data.size)parts.push(e.data);};r.onstop=function(){var t=(r.mimeType||type||"video/webm").split(";")[0];done(parts.length?{blob:new Blob(parts,{type:t}),type:t}:null);};r.onerror=function(){done(null);};});
  r.start(1000);return {stop:function(){if(r.state!=="inactive")r.stop();return whole;}};
 }
 var next=0;
 function run(){
  if(!running)return;if(!box.isConnected){close();return;}
  var now=context.currentTime,t=now-first;
  if(kept.sound!=="none"){
   var tick=Math.floor(t/m.step+1e-6),inBar=((tick%m.ticks.length)+m.ticks.length)%m.ticks.length,since=t-tick*m.step;
   for(var i=0;i<lamps.children.length;i++)lamps.children[i].classList.toggle("forge-score-lit",i===inBar&&since<Math.min(.16,m.step*.6));
   if(kept.sound==="click"){next=Math.max(next,0);while(next*m.step<t+.2){var k=m.ticks[next%m.ticks.length];if(k)click(first+next*m.step,k===2);next++;}}
  }
  loudest=Math.max(loudest,level);fill.style.width=Math.min(100,Math.sqrt(level)*100)+"%";fill.className=level>.98?"forge-score-loud":"";level*=.86;
  if(t<0&&kept.sound!=="none"&&Number(kept.count)){var groups=m.ticks.slice(0,Math.floor(((t%m.bar)+m.bar)%m.bar/m.step+1e-6)+1).filter(function(x){return x;}).length;say.textContent=tr("Klar … ","Ready … ")+groups;}
  else{var s=Math.max(0,t);say.textContent=tr("Optager ","Recording ")+Math.floor(s/60)+":"+("0"+Math.floor(s%60)).slice(-2)+(loudest<.02&&s>3?tr(" · Jeg hører næsten ingenting."," · I hear almost nothing."):"");}
  if(t>600){finish();return;}
  frame=requestAnimationFrame(run);
 }
 function release(){dark();if(stream)stream.getTracks().forEach(function(t){t.stop();});stream=null;if(node)try{node.disconnect();}catch(e){}node=null;if(context)context.close();context=null;}
 async function finish(){
  running=false;cancelAnimationFrame(frame);go.disabled=true;var shot=film&&await film.stop();film=null;if(closed)return;
  var rate=context.sampleRate,end=pieces[pieces.length-1],length=end?Math.round(end[0]*rate)+end[1].length:0,all=new Float32Array(length);
  // Every piece has its own time, so a missing one does not move the rest.
  pieces.forEach(function(p){all.set(p[1],Math.min(length-p[1].length,Math.round(p[0]*rate)));});
  var start=first-zero,free=kept.sound==="none",sounds=kept.sound==="count"||kept.sound==="click";release();
  if(length<rate*.5){close();options.cancel();return;}
  var Context=window.OfflineAudioContext||window.webkitOfflineAudioContext,buffer=new Context(1,length,rate).createBuffer(1,length,rate);buffer.copyToChannel(all,0);
  var range=exports.sounding(all,rate);
  // The clicks of the count-in are not music. Silent light leaves an upbeat in.
  if(sounds&&range[0]<start-.05)range[0]=Math.max(0,start-.05);if(range[1]<range[0]+.3)range=[Math.max(0,start-.05),length/rate];
  var d=new Date(),two=function(n){return ("0"+n).slice(-2);};
  var take={buffer:buffer,range:range,start:free?null:start,meter:free?null:kept.meter,tempo:Number(kept.tempo),name:tr("Optagelse ","Recording ")+d.getFullYear()+"-"+two(d.getMonth()+1)+"-"+two(d.getDate())+" "+two(d.getHours())+"."+two(d.getMinutes())+"."+two(d.getSeconds())+".wav",film:null};
  if(shot){
   say.textContent=tr("Gør filmen klar …","Getting the film ready …");take.film=new File([shot.blob],take.name.replace(/\.wav$/,"").replace(/^\S+/,tr("Film","Film"))+(/mp4/.test(shot.type)?".mp4":".webm"),{type:shot.type});
   // From here on every time belongs to the film, whose sound begins a little apart.
   try{
    var heard=await new Context(1,1,44100).decodeAudioData(await take.film.arrayBuffer()),by=exports.lag(all,rate,heard.getChannelData(0),heard.sampleRate);
    take.buffer=heard;take.range=[Math.max(0,range[0]+by),Math.min(heard.duration,range[1]+by)];if(take.start!==null)take.start+=by;
   }catch(e){take.unread=true;}
   if(closed)return;
  }
  options.done(take);
 }
 function close(){closed=true;running=false;if(film)film.stop();film=null;cancelAnimationFrame(frame);clicks.forEach(function(o){try{o.stop();}catch(e){}});release();}
 box.close=close;draw();devices();mic.hidden=true;setTimeout(function(){if(!closed&&kept.film)look();});return box;
};
})();
