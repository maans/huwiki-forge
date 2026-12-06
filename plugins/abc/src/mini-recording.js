/*\
title: $:/plugins/huwiki/abc/mini-recording.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
var Tapper=require("$:/plugins/huwiki/abc/recording-tap.js");
// External rehearsal recordings use the <audio> clock, never ABC MIDI timing.
// ASR timestamps belong to lyrics; notation follows only deliberately aligned bar cues.
function readArray(value){
 try{var x=JSON.parse(String(value||'[]'));return Array.isArray(x)?x:[];}catch(ignore){return [];}
}
function cues(raw){
 return readArray(raw).map(function(c){
  var mark={time:Number(c.time),measure:Math.round(Number(c.measure))};
  if(Number.isInteger(Number(c.visit))&&Number(c.visit)>=0&&c.visit!==undefined)mark.visit=Number(c.visit);
  if(Number.isInteger(Number(c.beat))&&Number(c.beat)>=1&&c.beat!==undefined)mark.beat=Number(c.beat);
  return mark;
 }).filter(function(c){return Number.isFinite(c.time)&&c.time>=0&&Number.isFinite(c.measure)&&c.measure>=1;})
 .sort(function(a,b){return a.time-b.time;});
}
function lines(raw){
 return readArray(raw).map(function(c){
  return {start:Number(c.start),end:Number(c.end),text:String(c.text||'').trim()};
 }).filter(function(c){return Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.end>c.start&&c.text;})
 .sort(function(a,b){return a.start-b.start;});
}
function resolve(wiki,title){
 var t=wiki&&wiki.getTiddler&&wiki.getTiddler(title),seen={};
 while(t&&!seen[t.fields.title]){
  seen[t.fields.title]=true;
  var next=t.fields['repertoire-work-title']||t.fields['music-title'];
  if(!next||seen[next])break;
  t=wiki.getTiddler(next)||t;
 }
 return t;
}
function recording(wiki,title){
 var t=resolve(wiki,title),f=t&&t.fields||{};
 var src=String(f['repertoire-audio']||'').trim();
 if(src&&!/^(?:https:\/\/|\.\/|\/(?!\/))/i.test(src))src='';
 return {src:src,title:f['repertoire-audio-title']||f.title||title,workTitle:f.title||title,
  sync:cues(f['repertoire-audio-sync']),lyrics:lines(f['repertoire-audio-lyrics']),order:readArray(f['repertoire-audio-order'])};
}
function measureAtTime(marks,time,order){
 marks=cues(JSON.stringify(marks||[]));time=Number(time);
 if(!Number.isFinite(time)||!marks.length)return null;
 for(var i=0;i<marks.length;i++){
  if(Math.abs(time-marks[i].time)<0.25)return marks[i].measure;
  if(time<marks[i].time){
   if(i===0)return null;
   var a=marks[i-1],b=marks[i],delta=b.time-a.time;
   if(delta<=0)return null;
   // A visit is one occurrence in the played form, not a written bar number.
   // It can run 4,5,6,7,4,5 when a repeat returns to the same notation.
   if(Array.isArray(order)&&order.length&&Number.isInteger(a.visit)&&Number.isInteger(b.visit)&&b.visit>=a.visit){
    var at=Math.floor(a.visit+(b.visit-a.visit)*(time-a.time)/delta+0.0000001);
    return order[at]||null;
   }
   if(b.measure<a.measure)return null; // Unknown repeat: never fabricate a traversal.
   if(b.measure===a.measure)return delta<9?a.measure:null;
   return Math.min(b.measure,Math.max(a.measure,Math.floor(a.measure+(b.measure-a.measure)*(time-a.time)/delta)));
  }
 }
 return null; // Never extrapolate beyond the last bar cue.
}
function timeAtMeasure(marks,measure,near,order){
 marks=cues(JSON.stringify(marks||[]));measure=Math.round(Number(measure));near=Number(near)||0;
 var choices=[];
 marks.forEach(function(mark){if(mark.measure===measure)choices.push(mark.time);});
 for(var i=1;i<marks.length;i++){
  var a=marks[i-1],b=marks[i];
  if(Array.isArray(order)&&order.length&&Number.isInteger(a.visit)&&Number.isInteger(b.visit)&&b.visit>a.visit){
   for(var visit=a.visit+1;visit<b.visit;visit++)if(order[visit]===measure)
    choices.push(a.time+(visit-a.visit)*(b.time-a.time)/(b.visit-a.visit));
  }else if(a.measure<measure&&measure<b.measure&&b.time>a.time){
   choices.push(a.time+(measure-a.measure)*(b.time-a.time)/(b.measure-a.measure));
  }
 }
 if(!choices.length)return null;
 choices.sort(function(a,b){return Math.abs(a-near)-Math.abs(b-near);});
 return choices[0];
}
function stamp(t){
 var secs=Math.max(0,Math.floor(Number(t)||0));
 return String(Math.floor(secs/60)).padStart(2,'0')+':'+String(secs%60).padStart(2,'0');
}
function mount(host,options){
 options=options||{};
 var doc=host.ownerDocument,wiki=options.wiki,title=options.title||'',closed=false,shown=false;
 var details=recording(wiki,title),markers=details.sync.slice(),lyrics=details.lyrics,buttons=[],active=-1;
 function measureCount(){return typeof options.getMeasureCount==='function'?Math.max(1,Math.floor(Number(options.getMeasureCount())||1)):1;}
 function performanceOrder(){
  var derived=typeof options.getPerformanceOrder==='function'?options.getPerformanceOrder():[];
  var initial=details.order&&details.order.length?details.order:derived;
  return Tapper.cleanOrder(initial,Math.max(measureCount(),...(initial||[1])));
 }
 function pulses(){return typeof options.getBeatsPerMeasure==='function'?options.getBeatsPerMeasure():4;}
 var taps=Tapper.session(performanceOrder(),Math.max(measureCount(),1),pulses());
 function el(tag,cls,value){
  var e=doc.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;
 }
 var root=el('section','huwabc-mini-recording');
 var label=el('strong','huwabc-mini-recording-caption',details.title);
 var audio=el('audio','huwabc-mini-recording-audio');
 audio.controls=true;audio.preload='metadata';audio.setAttribute('playsinline','');
 if(details.src)audio.src=details.src;
 var status=el('p','huwabc-mini-recording-status');status.setAttribute('role','status');
 var guide=el('p','huwabc-mini-recording-hint',
  'Teksttider følger optagelsen. For at få noderne til at følge takterne skal du sætte synkpunkter i optagelsen.');
 var currentBar=el('div','huwabc-mini-recording-current','');currentBar.setAttribute('aria-live','off');
 var transcript=el('div','huwabc-mini-recording-lyrics');
 transcript.setAttribute('role','group');transcript.setAttribute('aria-label','Sangtekst med tidsstempler');
 root.appendChild(label);root.appendChild(audio);root.appendChild(status);root.appendChild(currentBar);root.appendChild(guide);root.appendChild(transcript);
 function lyricsAt(t){
  var found=-1;
  for(var i=0;i<lyrics.length;i++){
   if(t>=lyrics[i].start&&t<lyrics[i].end){found=i;break;}
  }
  if(active!==found){
   if(buttons[active]){buttons[active].classList.remove('huwabc-mini-recording-lyric--current');buttons[active].removeAttribute('aria-current');}
   active=found;
   if(buttons[found]){
    buttons[found].classList.add('huwabc-mini-recording-lyric--current');
    buttons[found].setAttribute('aria-current','true');
    if(transcript.clientHeight)buttons[found].scrollIntoView({block:'nearest'});
   }
  }
 }
 function update(){
  if(closed)return;
  var t=audio.currentTime||0;
  lyricsAt(t);
  var bar=measureAtTime(markers,t,taps.getOrder());
  currentBar.textContent=bar===null?'Nodefølge: afventer synkpunkter':('Takt '+bar+' · følger optagelsens markeringer');
  if(typeof options.onTime==='function')options.onTime(t,bar);
 }
 lyrics.forEach(function(line){
  var b=el('button','huwabc-mini-recording-lyric');
  b.type='button';b.title='Afspil fra '+stamp(line.start);
  b.appendChild(el('time','huwabc-mini-recording-lyric-time',stamp(line.start)));
  b.appendChild(el('span','huwabc-mini-recording-lyric-text',line.text));
  b.addEventListener('click',function(){audio.currentTime=line.start;update();start();});
  buttons.push(b);transcript.appendChild(b);
 });
 if(!lyrics.length)transcript.appendChild(el('p','', 'Der er endnu ingen tidsstemplet sangtekst.'));
 var controls=el('details','huwabc-mini-recording-align');
 var summary=el('summary','', 'Synkronisér takter');
 var row=el('div','huwabc-mini-recording-align-row');
 var choose=el('select','huwabc-mini-recording-bar');choose.setAttribute('aria-label','Takt i ABC-becifringsarket');
 var mark=el('button','','Sæt synkpunkt');mark.type='button';
 var save=el('button','','Gem synkpunkter');save.type='button';save.disabled=true;
 var marksList=el('div','huwabc-mini-recording-marks');
 controls.appendChild(summary);controls.appendChild(el('p','',
  'Afspil MP3, vælg den takt du hører lige nu, og tryk Sæt synkpunkt. Gentag ved formdele, gentagelser og volter. Først mellem indstillede punkter kan nodefølgen beregnes.'));
 row.appendChild(choose);row.appendChild(mark);row.appendChild(save);controls.appendChild(row);controls.appendChild(marksList);root.appendChild(controls);
 function renderBarSelect(){
  var count=typeof options.getMeasureCount==='function'?Math.max(1,Number(options.getMeasureCount())||1):1;
  var selected=Number(choose.value)||1;choose.textContent='';
  for(var i=1;i<=count;i++){var o=el('option','', 'Takt '+i);o.value=String(i);choose.appendChild(o);}
  choose.value=String(Math.min(Math.max(1,selected),count));
 }
 function renderMarks(){
  marksList.textContent='';
  markers.forEach(function(m,index){
   var line=el('div','huwabc-mini-recording-mark');
   line.appendChild(el('span','',stamp(m.time)+' · takt '+m.measure));
   var jump=el('button','','▶');jump.type='button';jump.title='Gå til synkpunkt';jump.addEventListener('click',function(){audio.currentTime=m.time;update();start();});
   var remove=el('button','','×');remove.type='button';remove.title='Fjern synkpunkt';remove.addEventListener('click',function(){markers.splice(index,1);save.disabled=false;renderMarks();update();if(options.onSyncChanged)options.onSyncChanged(markers);});
   line.appendChild(jump);line.appendChild(remove);marksList.appendChild(line);
  });
 }
 mark.addEventListener('click',function(){
  var m={time:Math.round((audio.currentTime||0)*100)/100,measure:Number(choose.value)};
  markers=markers.filter(function(x){return Math.abs(x.time-m.time)>0.25;});
  markers.push(m);markers=cues(JSON.stringify(markers));
  save.disabled=false;renderMarks();update();if(options.onSyncChanged)options.onSyncChanged(markers);
  status.textContent='Synkpunkt tilføjet, men endnu ikke gemt.';
 });
 save.addEventListener('click',function(){
  var t=resolve(wiki,title);
  if(!t||!wiki.addTiddler||typeof $tw==='undefined'){
   status.textContent='Kan ikke gemme automatisk her. Åbn den redigerbare wiki.';return;
  }
  wiki.addTiddler(new $tw.Tiddler(t,{'repertoire-audio-sync':JSON.stringify(markers)}));
  save.disabled=true;status.textContent='Synkpunkter gemt i wikien. Husk at gemme selve wikifilen.';
 });
 function onPlay(){if(options.onPlay)options.onPlay();if(options.onState)options.onState(true);}
 function onPause(){if(options.onState)options.onState(false);}
 audio.addEventListener('timeupdate',update);
 audio.addEventListener('seeked',update);
 audio.addEventListener('play',onPlay);
 audio.addEventListener('pause',onPause);
 audio.addEventListener('ended',onPause);
 audio.addEventListener('error',function(){status.textContent='MP3-filen kunne ikke åbnes: kontrollér filens adresse.';});
 host.appendChild(root);renderBarSelect();renderMarks();
 function start(){
  if(!audio.src)return false;
  try{var promise=audio.play();if(promise&&promise.catch)promise.catch(function(e){if(!closed)status.textContent='Kunne ikke afspille MP3: '+e.message;});}
  catch(e){status.textContent='Kunne ikke afspille MP3: '+e.message;return false;}
  return true;
 }
 function stop(){if(!audio.paused)audio.pause();}
 function seekToMeasure(measure,play){
  var time=timeAtMeasure(markers,measure,audio.currentTime||0,taps.getOrder());
  if(time===null)return false;
  audio.currentTime=time;update();if(play)start();return true;
 }
 return {
  show:function(){shown=true;renderBarSelect();update();},
  hide:function(){shown=false;stop();},
  refresh:function(){var next=recording(wiki,title);if(next.src&&next.src!==details.src){details=next;audio.src=details.src;}}, 
  isPlaying:function(){return !audio.paused&&!audio.ended;},
  toggle:function(){return audio.paused?start():(stop(),true);},
  stop:stop,
  checkpoint:function(){return {time:audio.currentTime||0,playing:!audio.paused};},
  restoreAfterMove:function(resume){if(!resume)return;audio.currentTime=resume.time||0;if(resume.playing&&audio.paused)start();},
  time:function(){return audio.currentTime||0;},
  cues:function(){return markers.slice();},
  seekToMeasure:seekToMeasure,
  destroy:function(){if(closed)return;closed=true;stop();host.textContent='';},
  element:root
 };
}
exports.recording=recording;
exports.cues=cues;
exports.measureAtTime=measureAtTime;
exports.timeAtMeasure=timeAtMeasure;
exports.mount=mount;
})();
