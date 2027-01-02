/*\
title: $:/plugins/huwiki/abc/transport-controls.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// Presentation only: the player's existing clock owns progress and tempo.
exports.mount=function(host,options){
 options=options||{};
 var doc=host.ownerDocument,win=doc.defaultView,closed=false,dragging=false,tempoTimer=null,pendingTempo=null,taps=[],media=false,mediaBeat=null;
 var state={},en=options.language==='en',beatKey='',beatCells=[],beatVisible=false;
 var modeOrder=['sound','silent','metronome'];
 function word(da,english){return en?english:da;}
 function node(tag,cls,value){var n=doc.createElement(tag);n.className=cls||'';if(value!==undefined)n.textContent=value;return n;}
 function button(cls,value,label){var n=node('button',cls,value);n.type='button';n.title=label||value;n.setAttribute('aria-label',n.title);return n;}
 function clock(ms){var sec=Math.max(0,Math.floor((Number(ms)||0)/1000));return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');}
 function clampTempo(value){return Math.max(20,Math.min(400,Math.round(Number(value)||state.bpm||120)));}
 var root=node('div','huwabc-transport');root.setAttribute('role','group');root.setAttribute('aria-label',word('Afspilning','Playback'));host.appendChild(root);
 var style=node('style');style.textContent='.huwabc-transport-beats{position:relative;display:flex;height:9px;min-height:9px;gap:2px;isolation:isolate;margin:4px 0;background:#255b4c;border-radius:3px;padding:2px}.huwabc-transport-beats[hidden]{display:none}.huwabc-transport-beat-cell{flex:1;min-width:0;background:#ffffff40;border-radius:1px}.huwabc-transport-beat-cell.is-main{border-left:2px solid #fff9}.huwabc-transport-beat-cell.is-past{background:#ffffff80}.huwabc-transport-beat-cell.is-active{background:#ffe5a0}.huwabc-transport-beat-cursor{position:absolute;z-index:1;left:0;top:0;bottom:0;width:2px;min-width:2px;background:#fff;box-shadow:0 0 0 1px #172f27;pointer-events:none}@media(prefers-reduced-motion:reduce){.huwabc-transport-beat-cursor{display:none}}';style.textContent+=' .huwabc-transport-seek-row{display:flex;align-items:center;gap:4px;min-width:0}.huwabc-transport-seek-row .huwabc-transport-start{flex:0 0 auto;min-width:30px;padding:3px 6px}.huwabc-transport-seek-row .huwabc-transport-seek{flex:1 1 0;min-width:0;width:0!important}.huwabc-transport-seek-row .huwabc-transport-follow{flex:0 0 auto;font-size:10px;padding:3px 5px}.huwabc-transport-tempo{display:flex;flex-wrap:nowrap;justify-content:space-between}.huwabc-transport-tempo-label{flex:1 1 auto;min-width:0}.huwabc-transport-tempo button{flex:0 0 auto}.huwabc-transport-bpm{max-width:56px}.huwabc-transport [hidden]{display:none!important}';style.textContent+=".huwabc-transport-unit.is-half-note{display:inline-block;position:relative;flex:0 0 11px;width:11px;height:17px}.huwabc-transport-unit.is-half-note:before{content:'';position:absolute;box-sizing:border-box;left:1px;bottom:2px;width:7px;height:5px;border:1.4px solid currentColor;border-radius:50%;transform:rotate(-25deg)}.huwabc-transport-unit.is-half-note:after{content:'';position:absolute;right:3px;top:1px;height:12px;width:1.4px;background:currentColor}";root.appendChild(style);
 style.textContent+='.huwabc-transport-beat-button{display:flex;align-items:center;gap:.45rem;width:100%;min-height:32px;padding:3px 6px;margin:2px 0;border:1px solid #a9c5b7;border-radius:6px;background:#f4faf6;color:#214c3d;font:inherit;cursor:pointer}.huwabc-transport-beat-button[hidden]{display:none}.huwabc-transport-beat-button:focus-visible{outline:2px solid #236f55;outline-offset:2px}.huwabc-transport-beat-button .huwabc-transport-beats{flex:1;margin:0}.huwabc-transport-beat-button:disabled{min-height:0;padding:0;border:0;background:transparent;cursor:default}.huwabc-transport-beat-mode{font-size:.8em;font-weight:650;white-space:nowrap}@media(pointer:coarse){.huwabc-transport-beat-button:not(:disabled){min-height:44px}}';
 var label=node('div','huwabc-transport-position'),section=node('span','huwabc-transport-section'),time=node('output','huwabc-transport-time');label.appendChild(section);label.appendChild(time);root.appendChild(label);
 var seek=node('input','huwabc-transport-seek');seek.type='range';seek.min='0';seek.max='10000';seek.step='1';seek.value='0';seek.setAttribute('aria-label',word('Position i sangen','Song position'));
 var details=node('div','huwabc-transport-details');root.appendChild(details);
 var restart=button('huwabc-transport-start','↤',word('Til sangens start','Go to song start'));
 var follow=button('huwabc-transport-follow',word('Find aktiv takt','Find current bar'));
 var beats=node(options.onAudioMode?'span':'div','huwabc-transport-beats'),beatCursor=node('span','huwabc-transport-beat-cursor');
 var beatButton=options.onAudioMode?button('huwabc-transport-beat-button',''):null;
 var modeLabel=beatButton?node('span','huwabc-transport-beat-mode'):null;
 beats.setAttribute('role','img');beats.setAttribute('aria-label',word('Taktens slag','Beats in the bar'));beats.hidden=true;
 var seekRow=node('div','huwabc-transport-seek-row');
 seekRow.appendChild(restart);seekRow.appendChild(seek);seekRow.appendChild(follow);root.insertBefore(seekRow,details);
 if(beatButton){beatButton.appendChild(beats);beatButton.appendChild(modeLabel);details.appendChild(beatButton);}
 else details.appendChild(beats);
 var tempoRow=node('div','huwabc-transport-tempo'),tempoLabel=node('label','huwabc-transport-tempo-label',word('Tempo','Tempo'));
 var unit=node('span','huwabc-transport-unit'),tempo=node('input','huwabc-transport-bpm');tempo.type='number';tempo.inputMode='numeric';tempo.min='20';tempo.max='400';tempo.step='1';tempo.setAttribute('aria-label',word('Tempo i slag pr. minut','Tempo in beats per minute'));
 tempoLabel.appendChild(unit);tempoLabel.appendChild(tempo);
 var slower=button('huwabc-transport-slower','−',word('Langsommere','Slower')),faster=button('huwabc-transport-faster','+',word('Hurtigere','Faster')),tap=button('huwabc-transport-tap','Tap',word('Tryk i takt for at sætte tempo','Tap the beat to set the tempo'));
 tempoRow.appendChild(tempoLabel);tempoRow.appendChild(slower);tempoRow.appendChild(faster);tempoRow.appendChild(tap);details.appendChild(tempoRow);
 // The same choice as for a mix: what is turned up here is only heard until it is saved.
 var tempoSave=null;
 if(options.onFinishTempo){
  tempoSave=node('div','huwabc-transport-tempo-save');tempoSave.hidden=true;tempoSave.style.cssText='display:flex;align-items:center;justify-content:flex-end;gap:6px;margin:3px 0';
  var tempoNote=node('span','huwabc-transport-tempo-note');tempoNote.style.cssText='flex:1;min-width:0;font-size:12px';tempoSave.appendChild(tempoNote);
  [false,true].forEach(function(save){
   var action=button(save?'huwabc-transport-tempo-keep':'huwabc-transport-tempo-revert',save?word('Gem tempo','Save tempo'):word('Fortryd','Revert'),save?word('Gem tempoet i nummeret','Save the tempo in the tune'):word('Tilbage til nummerets tempo','Back to the tempo of the tune'));
   action.style.cssText='border:1px solid #649788;border-radius:6px;padding:6px 9px;cursor:pointer;font-size:13px;'+(save?'background:#206f58;color:white':'background:white;color:#245447');
   action.addEventListener('click',function(){flushTempo();options.onFinishTempo(save);update();});tempoSave.appendChild(action);
  });
  details.appendChild(tempoSave);
 }
 var tempoWheel=node('input','huwabc-transport-tempo-wheel');tempoWheel.type='range';tempoWheel.min='20';tempoWheel.max='400';tempoWheel.step='1';tempoWheel.setAttribute('aria-label',word('Tempohjul','Tempo wheel'));tempoWheel.hidden=true;details.appendChild(tempoWheel);
 var message=node('div','huwabc-transport-message');message.setAttribute('role','status');root.appendChild(message);
 function displayPosition(ms){
  time.textContent=clock(ms)+' / '+clock(state.duration);
  seek.setAttribute('aria-valuetext',clock(ms)+' '+word('af','of')+' '+clock(state.duration));
 }
 function seekTo(ms){if(!closed&&!media&&options.onSeek)options.onSeek(ms);}
 seek.addEventListener('input',function(){dragging=true;displayPosition(Number(seek.value)/10000*(state.duration||0));});
 seek.addEventListener('change',function(){var ms=Number(seek.value)/10000*(state.duration||0);dragging=false;seekTo(ms);update();});
 seek.addEventListener('pointercancel',function(){dragging=false;update();});
 restart.addEventListener('click',function(){seekTo(0);});
 follow.addEventListener('click',function(){if(options.onFollow)options.onFollow(!state.following);update();});
 function currentMode(){
  return modeOrder.indexOf(state.audioMode)>=0?state.audioMode:state.muted?'silent':'sound';
 }
 function nextMode(){return modeOrder[(modeOrder.indexOf(currentMode())+1)%modeOrder.length];}
 function modeText(mode){
  if(mode==='silent')return word('Lydløs','Silent');
  if(mode==='metronome')return word('Metronom','Metronome');
  return word('Lyd','Sound');
 }
 function updateBeatButton(){
  if(!beatButton)return;
  var available=!media&&state.available!==false,mode=currentMode();
  beatButton.hidden=!available&&!beatVisible;beatButton.disabled=!available;
  modeLabel.hidden=!available;
  if(modeLabel.textContent!==modeText(mode))modeLabel.textContent=modeText(mode);
  var label=available?word('Taktslag','Beat')+': '+modeText(mode)+' · '+word('Skift til','Switch to')+' '+modeText(nextMode()):word('Taktens slag','Beats in the bar');
  if(beatButton.getAttribute('aria-label')!==label){beatButton.setAttribute('aria-label',label);beatButton.title=label;}
 }
 if(beatButton)beatButton.addEventListener('click',function(){
  if(closed||beatButton.disabled)return;
  options.onAudioMode(nextMode());update();
 });
 function updateBeat(value){
  var valid=!!(value&&value.available&&Array.isArray(value.cells)&&value.cells.length);
  beatVisible=valid;beats.hidden=!valid;updateBeatButton();if(!valid)return;
  var key=JSON.stringify(value.groups||value.cells.map(function(cell){return [cell.beat,cell.subdivision];}));
  if(key!==beatKey){
   beatKey=key;while(beats.firstChild)beats.removeChild(beats.firstChild);
   beatCells=value.cells.map(function(cell){var part=node('span','huwabc-transport-beat-cell'+(cell.first?' is-main':''));part.dataset.beat=String(cell.beat);part.dataset.subdivision=String(cell.subdivision);beats.appendChild(part);return part;});
   beats.appendChild(beatCursor);beats.dataset.beats=String((value.groups||[]).length);beats.dataset.subdivisions=(value.groups||[]).join('+');
  }
  beatCells.forEach(function(cell,i){cell.classList.toggle('is-active',i===value.active);cell.classList.toggle('is-past',i<value.active);});
  var progress=Math.max(0,Math.min(1,Number(value.progress)||0));beatCursor.style.left='calc('+String(progress*100)+'% - '+(progress*2)+'px)';
  beats.dataset.meter=value.meter||'';beats.dataset.playing=String(!!value.playing);beats.dataset.active=String(value.active);beats.dataset.pickup=String(!!value.pickup);
 }
 function flushTempo(){
  if(tempoTimer!==null){win.clearTimeout(tempoTimer);tempoTimer=null;}
  if(pendingTempo===null||closed||media)return;
  var value=pendingTempo;pendingTempo=null;
  if(options.onTempo)options.onTempo(value);
 }
 function setTempo(value,immediate){
  if(closed||media)return;
  pendingTempo=clampTempo(value);tempo.value=String(pendingTempo);tempoWheel.value=tempo.value;
  if(tempoTimer!==null)win.clearTimeout(tempoTimer);
  if(immediate)flushTempo();else tempoTimer=win.setTimeout(flushTempo,220);
 }
 tempo.addEventListener('change',function(){setTempo(tempo.value,true);});
 tempo.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();setTempo(tempo.value,true);tempo.blur();}});
 tempoWheel.addEventListener('input',function(){setTempo(tempoWheel.value,false);});
 tempoWheel.addEventListener('change',flushTempo);
 slower.addEventListener('click',function(){setTempo(Number(tempo.value)-1,false);});
 faster.addEventListener('click',function(){setTempo(Number(tempo.value)+1,false);});
 function wheel(e){if(media||e.ctrlKey||!e.deltaY)return;e.preventDefault();setTempo(Number(tempo.value)+(e.deltaY<0?1:-1)*(e.shiftKey?5:1),false);}
 tempoRow.addEventListener('wheel',wheel,{passive:false});tempoWheel.addEventListener('wheel',wheel,{passive:false});
 tap.addEventListener('click',function(){
  var now=win.performance.now();if(taps.length&&now-taps[taps.length-1]>3200)taps=[];
  if(taps.length&&now-taps[taps.length-1]<140)return;
  taps.push(now);if(taps.length>7)taps.shift();
  if(taps.length<2){tap.textContent=word('Igen','Again');return;}
  var gaps=taps.slice(1).map(function(t,i){return t-taps[i];}).sort(function(a,b){return a-b;});
  var middle=Math.floor(gaps.length/2),median=gaps.length%2?gaps[middle]:(gaps[middle-1]+gaps[middle])/2;
  tap.textContent='Tap';setTempo(60000/median,false);
 });
 function update(next){
  if(closed)return;state=next||options.getState&&options.getState()||state;
  var available=!media&&state.available!==false;
  seek.disabled=!available||!(state.duration>0);
  restart.disabled=!available;follow.hidden=!state.canFollow||!!state.following;follow.disabled=!available;
  follow.textContent=word('Find aktiv takt','Find current bar');follow.setAttribute('aria-pressed',String(!!state.following));
  updateBeat(media?mediaBeat:state.beat);
  beats.title=media?word('Slag estimeret ud fra optagelsens synkpunkter','Beats estimated from recording sync cues'):word('Taktens slag i ABC-afspilningen','Beats in ABC playback');
  [tempo,tempoWheel,slower,faster,tap].forEach(function(n){n.disabled=!available;});
  if(pendingTempo===null&&doc.activeElement!==tempo){tempo.value=String(Math.round(state.bpm||120));tempoWheel.value=tempo.value;}
  if(tempoSave){
   var unsaved=available&&!!state.tempoUnsaved;if(tempoSave.hidden===unsaved)tempoSave.hidden=!unsaved;
   var note=unsaved?word('Nummerets tempo: ','Tempo of the tune: ')+state.writtenTempo:'';if(tempoNote.textContent!==note)tempoNote.textContent=note;
  }
  var pulse=state.pulse||'♩',half=pulse==='𝅗𝅥',pulseName=half?word('halvnode','half note'):pulse==='♪'?word('ottendedel','eighth note'):pulse==='♩.'?word('punkteret fjerdedel','dotted quarter note'):word('fjerdedel','quarter note');
  if(unit.dataset.pulse!==pulse){unit.dataset.pulse=pulse;unit.textContent=half?'':pulse;unit.classList.toggle('is-half-note',half);unit.title=pulseName;unit.setAttribute('aria-hidden','true');tempo.setAttribute('aria-label',word('Tempo i slag pr. minut','Tempo in beats per minute')+' ('+pulseName+')');}
  section.textContent=state.label||word('Sangens start','Song start');
  if(!dragging){seek.value=String(state.duration>0?Math.round(Math.max(0,Math.min(1,(state.position||0)/state.duration))*10000):0);displayPosition(state.position);}
  message.textContent=media?word('Brug medieafspillerens betjening','Use the media player controls'):(state.message||'');message.hidden=!message.textContent;
 }
 update();
 return {element:root,update:update,setMediaBeat:function(value){mediaBeat=value||null;if(media)updateBeat(mediaBeat);},setMediaActive:function(value){media=!!value;if(!media)mediaBeat=null;if(media){if(tempoTimer!==null)win.clearTimeout(tempoTimer);tempoTimer=null;pendingTempo=null;}update();},destroy:function(){closed=true;if(tempoTimer!==null)win.clearTimeout(tempoTimer);root.remove();}};
};
})();
