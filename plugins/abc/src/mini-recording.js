/*\
title: $:/plugins/huwiki/abc/mini-recording.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
var Tapper=require("$:/plugins/huwiki/abc/recording-tap.js");
var DriveFile=null;try{DriveFile=require("$:/plugins/huwiki/abc/drive-file.js");}catch(ignore){}
var activeAlignments=new WeakMap();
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
  // A place inside the bar, 0 to 1, for music where beats are not equal parts.
  if(c.part!==undefined&&Number(c.part)>0&&Number(c.part)<1)mark.part=Number(c.part);
  if(Number.isInteger(Number(c.take))&&Number(c.take)>=1&&c.take!==undefined)mark.take=Number(c.take);
  // A beat may also point to a word in the recorded transcript. Preserve
  // both manual corrections and estimates through T/Y saves and reloads.
  if(c.lyricLine!==undefined&&c.lyricWord!==undefined&&
     Number.isInteger(Number(c.lyricLine))&&Number(c.lyricLine)>=0&&
     Number.isInteger(Number(c.lyricWord))&&Number(c.lyricWord)>=0){
   mark.lyricLine=Number(c.lyricLine);mark.lyricWord=Number(c.lyricWord);
   mark.lyricSource=c.lyricSource==='manual'?'manual':'estimated';
  }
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
function wordList(line){return String(line&&line.text||'').trim().match(/\S+/g)||[];}
// ASR provides phrase timestamps, not word timestamps. This is only a
// provisional starting point; a musician confirms by clicking a word.
function wordAtTime(lyrics,time){
 time=Number(time);if(!Number.isFinite(time))return null;
 for(var i=0;i<lyrics.length;i++){
  var line=lyrics[i],words=wordList(line);
  if(time<line.start||time>=line.end||!words.length)continue;
  var fraction=Math.max(0,Math.min(.999999,(time-line.start)/(line.end-line.start)));
  return {line:i,word:Math.min(words.length-1,Math.floor(fraction*words.length))};
 }
 return null;
}
function downbeatWordAnchors(marks,lyrics){
 return cues(JSON.stringify(marks||[])).filter(function(m){return !m.beat||m.beat===1;}).map(function(m){
  var selected=Number.isInteger(m.lyricLine)&&Number.isInteger(m.lyricWord)?
   {line:m.lyricLine,word:m.lyricWord}:wordAtTime(lyrics,m.time);
  var text=selected&&lyrics[selected.line]&&wordList(lyrics[selected.line])[selected.word];
  return {time:m.time,visit:m.visit,measure:m.measure,beat:1,
   lyricLine:text?selected.line:null,lyricWord:text?selected.word:null,
   word:text||'',confirmed:!!(text&&m.lyricSource==='manual')};
 });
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
function takes(raw){
 return readArray(raw).map(function(x,i){
  return {id:i+1,label:String(x.label||((i+1)+'. optagelse')),start:Number(x.start),end:Number(x.end)};
 }).filter(function(x){return Number.isFinite(x.start)&&x.start>=0&&Number.isFinite(x.end)&&x.end>x.start;})
 .sort(function(a,b){return a.start-b.start;});
}
function takeIndexAtTime(groups,time){
 if(!groups.length)return 0;
 for(var i=0;i<groups.length;i++){
  if(time>=groups[i].start&&time<groups[i].end)return i;
 }
 return -1;
}
function syncTitle(title){
 return '$:/huwiki/abc/recording-sync/'+encodeURIComponent(String(title||''));
}
// A recording that lies in the wiki, as sound or video, or that a tiddler points
// to with _canonical_uri. Each gets one address, made again when it changes.
var addresses=new Map();
function media(wiki,title){
 var t=title&&wiki&&wiki.getTiddler&&wiki.getTiddler(title),f=t&&t.fields,type=String(f&&f.type||'').toLowerCase();
 if(!f||!/^(audio|video)\//.test(type))return null;
 var found={title:title,type:type,mediaType:type.split('/')[0],src:String(f._canonical_uri||'').trim()};
 if(f['drive-file-id'])found.file=title;
 if(found.src)return /^(?:javascript|data|vbscript):/i.test(found.src)?null:found;
 if(!f.text)return null;
 var kept=addresses.get(title);
 if(!kept||kept.from!==t){
  if(typeof Blob==='undefined'||typeof URL==='undefined'||!URL.createObjectURL)return null;
  if(kept)URL.revokeObjectURL(kept.src);
  try{var raw=atob(String(f.text).replace(/^data:[^,]*,/,'').replace(/\s+/g,'')),bytes=new Uint8Array(raw.length);for(var i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
   kept={from:t,src:URL.createObjectURL(new Blob([bytes],{type:type}))};addresses.set(title,kept);
  }catch(error){return null;}
 }
 found.src=kept.src;return found;
}
function recording(wiki,title){
 var t=resolve(wiki,title),f=t&&t.fields||{};
 // Store timing separately from the score tiddler. Saving a timing mark
 // on the source score causes TiddlyWiki to re-render the complete player,
 // close the open sync panel and interrupt recording during play.
 var sidecar=wiki&&wiki.getTiddler&&wiki.getTiddler(syncTitle(f.title||title));
 var overrides=sidecar&&sidecar.fields||{};
 var src=String(f['repertoire-audio']||'').trim();
 var asset=src&&media(wiki,src);
 if(asset)src=asset.src;
 else if(src&&!/^(?:https:\/\/|\.\/|\/(?!\/))/i.test(src))src='';
 // Optional sibling file in a portable ZIP. The HTTPS source stays canonical.
 var localSrc=String(f['repertoire-audio-local']||'').trim();
 if(localSrc&&!/^\.\/[^/\\?#]+(?:\?[^#]*)?$/.test(localSrc))localSrc='';
 return {src:src,localSrc:localSrc,mediaType:asset?asset.mediaType:'audio',asset:asset?asset.title:'',file:asset&&asset.file||'',title:f['repertoire-audio-title']||f.title||title,workTitle:f.title||title,
  sync:cues(overrides['repertoire-audio-sync']!==undefined?overrides['repertoire-audio-sync']:f['repertoire-audio-sync']),
  lyrics:lines(f['repertoire-audio-lyrics']),
  order:readArray(overrides['repertoire-audio-order']!==undefined?overrides['repertoire-audio-order']:f['repertoire-audio-order']),
  takes:takes(f['repertoire-audio-takes']),
  firstBeat:Math.max(0,Math.min(10,Number(f['repertoire-audio-first-beat'])||0))};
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
 marks.forEach(function(mark){if(mark.measure===measure&&(!mark.beat||mark.beat===1))choices.push(mark.time);});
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
// Read-only audio playhead. Exact taps are anchors; interpolated beats are
// estimates. Only extrapolate up to one bar beyond the last observed tap while
// the alignment editor is being used. No invented cues are written to the wiki.
function cursorAtTime(marks,time,order,beats,project){
 var seq=Array.isArray(order)?order:[],n=Math.max(1,Math.min(12,Math.floor(Number(beats)||4)));
 var all=cues(JSON.stringify(marks||[])).filter(function(m){return Number.isInteger(m.visit)&&m.visit>=0&&m.visit<seq.length;});
 time=Number(time);if(!Number.isFinite(time)||!all.length||time<all[0].time-.02)return null;
 function offset(m){return m.visit*n+(m.part!==undefined?m.part*n:Math.min(n,m.beat||1)-1);}
 var a=null,b=null;
 for(var i=0;i<all.length;i++){if(all[i].time<=time+.0001)a=all[i];else{b=all[i];break;}}
 if(!a)return null;
 var val=offset(a),est=false,period=null;
 if(b&&b.time>a.time&&offset(b)>=val){
  var deltaBeats=offset(b)-offset(a);
  val+=deltaBeats*(time-a.time)/(b.time-a.time);
  if(deltaBeats>0)period=(b.time-a.time)/deltaBeats;
 }else if(project){
  var previous=null;
  for(var j=all.length-1;j>=0;j--){
   if(all[j].time>=a.time)continue;
   if(offset(all[j])<offset(a)){previous=all[j];break;}
  }
  if(previous){
   period=(a.time-previous.time)/(offset(a)-offset(previous));
   if(period>=.1&&period<=3&&time-a.time>=0){
    if(time-a.time>period*(n+0.5))return null;
    val=Math.min(offset(a)+n,val+(time-a.time)/period);est=time>a.time+.06;
   }
  }
  if(!period&&time-a.time>Math.min(3,n))return null;
 }else if(time-a.time>Math.min(3,n))return null;
 var visit=Math.floor((val+.000001)/n);
 if(visit>=seq.length){visit=seq.length-1;val=(visit+1)*n-.000001;est=true;}
 if(visit<0)return null;
 var within=val-visit*n;
 return {measure:seq[visit],visit:visit,beat:Math.min(n,Math.floor(within+.000001)+1),
  progress:Math.max(0,Math.min(1,within/n)),estimated:est,
  occurrence:seq.slice(0,visit+1).filter(function(m){return m===seq[visit];}).length,
  tempo:period>=.1&&period<=3?Math.round(60/period):null,beats:n};
}
function stamp(t){
 var secs=Math.max(0,Math.floor(Number(t)||0));
 return String(Math.floor(secs/60)).padStart(2,'0')+':'+String(secs%60).padStart(2,'0');
}
function mount(host,options){
 options=options||{};
 var doc=host.ownerDocument,wiki=options.wiki,title=options.title||'',closed=false,shown=false;
 var details=recording(wiki,title),markers=details.sync.slice(),lyrics=details.lyrics,buttons=[],wordButtons=[],active=-1;
 var highlightedWord=null;
 var recordingTakes=details.takes||[],selectedTake=0;
 function currentTake(){return recordingTakes[selectedTake]||null;}
 function inTake(time){
  var take=currentTake();return !take||time>=take.start&&time<take.end;
 }
 function markersForTake(takeIndex){
  if(!recordingTakes.length)return markers.slice();
  var selected=recordingTakes[takeIndex];if(!selected)return [];
  return markers.filter(function(m){
   if(m.take!==undefined)return Number(m.take)===selected.id;
   return m.time>=selected.start&&m.time<selected.end;
  });
 }
 function measureCount(){return typeof options.getMeasureCount==='function'?Math.max(1,Math.floor(Number(options.getMeasureCount())||1)):1;}
 // Musicians do not count a pickup: bar 1 is the first whole bar. The marks
 // still use the bar's place in the notation.
 function lead(){return typeof options.getPickup==='function'&&options.getPickup()?1:0;}
 function barText(measure){var n=Number(measure)-lead();return n>0?'takt '+n:'optakt';}
 function BarText(measure){var t=barText(measure);return t.charAt(0).toUpperCase()+t.slice(1);}
 function fromBarOne(){if(lead()&&!markersForTake(selectedTake).length){var at=taps.getOrder().findIndex(function(m){return m>1;});if(at>0)taps.selectVisit(at);}}
 function performanceOrder(){
  var derived=typeof options.getPerformanceOrder==='function'?options.getPerformanceOrder():[];
  var saved=details.order&&details.order.length?details.order:[];
  // When the source gains another repeat, the saved traversal is a valid
  // prefix but must not prevent T/Y from continuing into the new passages.
  var grows=derived.length>saved.length&&saved.every(function(n,i){return n===derived[i];});
  var initial=grows||!saved.length?derived:saved;
  var largest=Math.max(measureCount(),initial.reduce(function(n,m){return Math.max(n,Number(m)||0);},1));
  return Tapper.cleanOrder(initial,largest);
 }
 function pulses(){return typeof options.getBeatsPerMeasure==='function'?options.getBeatsPerMeasure():4;}
 var taps=Tapper.session(performanceOrder(),Math.max(measureCount(),1),pulses());
 function el(tag,cls,value){
  var e=doc.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;
 }
 var root=el('section','huwabc-mini-recording');
 var label=el('strong','huwabc-mini-recording-caption',details.title);
 var takeLabel=el('label','huwabc-mini-recording-take-label','Vælg gennemspilning');
 var takeSelect=el('select','huwabc-mini-recording-take');
 takeSelect.setAttribute('aria-label','Indspilning til synkronisering');
 recordingTakes.forEach(function(t,i){
  var choice=el('option','',t.label+' · '+stamp(t.start)+'–'+stamp(t.end));choice.value=String(i);takeSelect.appendChild(choice);
 });
 takeLabel.appendChild(takeSelect);if(recordingTakes.length<2)takeLabel.hidden=true;
 var audio=el(details.mediaType==='video'?'video':'audio','huwabc-mini-recording-audio'+(details.mediaType==='video'?' huwabc-mini-recording-video':''));
 audio.controls=true;audio.preload='metadata';audio.setAttribute('playsinline','');
 // On Drive, in TiddlyDock: the player gets the file when it has been fetched.
 var win=doc.defaultView||{},fileUrl='',fetching=null,wanted=false,fetchRun=0;
 var danish=!(wiki&&wiki.getTiddlerText)||wiki.getTiddlerText('$:/language','').indexOf('$:/languages/en')!==0;
 var fetchButton=el('button','huwabc-mini-recording-fetch');fetchButton.type='button';fetchButton.hidden=true;
 fetchButton.addEventListener('click',function(){fetchFile(true);});
 function onDrive(){return !!(DriveFile&&DriveFile.uses&&details.file&&DriveFile.uses(win,wiki,details.file));}
 function dropFile(){fetchRun++;fetching=null;wanted=false;if(fileUrl)win.URL.revokeObjectURL(fileUrl);fileUrl='';}
 function changed(){if(options.onState)options.onState(!audio.paused);}
 function fetchFile(play){
  if(play)wanted=true;
  if(fetching)return;
  var run=++fetchRun;fetchButton.hidden=true;
  status.textContent=danish?'Henter optagelsen fra Drev …':'Fetching the recording from Drive …';
  fetching=DriveFile.load(win,wiki,details.file).then(function(blob){
   if(closed||run!==fetchRun)return;
   var play=wanted;fetching=null;wanted=false;status.textContent='';
   fileUrl=win.URL.createObjectURL(blob);audio.src=fileUrl;
   if(play)start();else changed();
  },function(){
   if(closed||run!==fetchRun)return;
   fetching=null;wanted=false;offerFile();status.textContent=DriveFile.why(danish);changed();
  });
  changed();
 }
 function offerFile(){
  fetchButton.textContent=(danish?'▶ Hent og afspil · ':'▶ Fetch and play · ')+DriveFile.megabytes(wiki,details.file);fetchButton.hidden=false;
 }
 function setAudioSources(){
  // Use sibling audio from an extracted ZIP on file:// pages. Native
  // <source> fallback tries HTTPS when the local file is missing.
  audio.removeAttribute('src');
  while(audio.firstChild)audio.removeChild(audio.firstChild);
  var localFirst=!!(details.localSrc&&doc.defaultView&&doc.defaultView.location&&
   doc.defaultView.location.protocol==='file:');
  fetchButton.hidden=true;
  if(onDrive()){if(fileUrl)audio.src=fileUrl;else offerFile();return;}
  if(localFirst){
   var local=el('source');local.src=details.localSrc;audio.appendChild(local);
   if(details.src){var remote=el('source');remote.src=details.src;audio.appendChild(remote);}
  }else if(details.src)audio.src=details.src;
 }
 setAudioSources();
 var status=el('p','huwabc-mini-recording-status');status.setAttribute('role','status');
 var guide=el('p','huwabc-mini-recording-hint',
  'Klik på ét ord pr. takt: det, der falder på 1-slaget. Resten af teksten placeres foreløbigt automatisk.');
 var currentBar=el('div','huwabc-mini-recording-current','');currentBar.setAttribute('aria-live','off');
 var transcript=el('div','huwabc-mini-recording-lyrics');
 transcript.setAttribute('role','group');transcript.setAttribute('aria-label','Sangtekst med tidsstempler');
 root.appendChild(label);root.appendChild(takeLabel);root.appendChild(audio);root.appendChild(fetchButton);root.appendChild(status);root.appendChild(currentBar);root.appendChild(guide);root.appendChild(transcript);
 function highlightWord(line,word,confirmed){
  if(highlightedWord){
   highlightedWord.classList.remove('huwabc-mini-recording-word--current');
   highlightedWord.classList.remove('huwabc-mini-recording-word--confirmed');
   highlightedWord.removeAttribute('aria-current');
  }
  highlightedWord=line!==null&&line!==undefined&&wordButtons[line]?wordButtons[line][word]||null:null;
  if(highlightedWord){
   highlightedWord.classList.add('huwabc-mini-recording-word--current');
   if(confirmed)highlightedWord.classList.add('huwabc-mini-recording-word--confirmed');
   highlightedWord.setAttribute('aria-current','true');
  }
 }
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
  // An exact T/Y anchor wins over a time-proportional word estimate.
  // Never claim that uncorrected ASR has established word-level precision.
  var pinned=null;
  if(found>=0){
   markersForTake(selectedTake).forEach(function(mark){
    if(mark.lyricLine===found&&Number.isInteger(mark.lyricWord)&&
       mark.time>=lyrics[found].start-.1&&mark.time<=t+.08&&
       (!pinned||mark.time>pinned.time))pinned=mark;
   });
  }
  var candidate=pinned?{line:pinned.lyricLine,word:pinned.lyricWord}:wordAtTime(lyrics,t);
  highlightWord(candidate&&candidate.line,candidate&&candidate.word,
    !!(pinned&&pinned.lyricSource==='manual'));
 }
 function switchTake(index,seek){
  var i=Math.floor(Number(index));
  if(!Number.isInteger(i)||i<0||i>=Math.max(1,recordingTakes.length))return false;
  selectedTake=i;takeSelect.value=String(i);
  if(seek&&currentTake())audio.currentTime=currentTake().start;
  resetTapper();renderMarks();update();return true;
 }
 function update(){
  if(closed)return;
  var t=audio.currentTime||0,found=takeIndexAtTime(recordingTakes,t);
  if(recordingTakes.length&&found>=0&&found!==selectedTake){
   selectedTake=found;takeSelect.value=String(found);resetTapper();renderMarks();
  }
  lyricsAt(t);
  // Never interpolate across the long break between two full takes.
  var clock=found<0?null:cursorAtTime(markersForTake(selectedTake),t,taps.getOrder(),taps.getBeats(),shown&&controls.open);
  var bar=clock?clock.measure:found<0?null:measureAtTime(markersForTake(selectedTake),t,taps.getOrder());
  if(found<0&&recordingTakes.length)currentBar.textContent='Pause mellem indspilninger – ingen takter';
  else if(clock)currentBar.textContent='▶ '+BarText(clock.measure)+(clock.occurrence>1?' · '+clock.occurrence+'. gennemspilning':'')+' · slag '+clock.beat+' af '+clock.beats+
    (clock.estimated?' · beregnet cursor':' · synkroniseret')+(clock.tempo?' · ca. '+clock.tempo+' BPM':'');
  else currentBar.textContent=bar===null?'Nodefølge: afventer synkpunkter':(BarText(bar)+' · følger '+(currentTake()?currentTake().label:'optagelsen'));
  if(typeof options.onTime==='function')options.onTime(t,bar,clock);
 }
 // The browser tells the time only four times a second. Notes go faster.
 var ticking=null,view=doc.defaultView;
 function ticks(){ticking=null;if(closed||audio.paused||audio.ended)return;update();ticking=view.setTimeout(ticks,50);}
 if(view)audio.addEventListener('playing',function(){if(ticking===null)ticks();});
 takeSelect.addEventListener('change',function(){switchTake(takeSelect.value,true);});
 function markWord(lineIndex,wordIndex,fromSheet){
  var line=lyrics[lineIndex],word=line&&wordList(line)[wordIndex];
  if(!word)return false;
  var now=Number(audio.currentTime)||0;
  if(!controls.open||!shown){
   if(fromSheet&&shown){
    // Clicking the large singer sheet starts word alignment in the sidebar.
    controls.open=true;claimAlignment();
   }else{
    audio.currentTime=line.start;update();start();return false;
   }
  }
  var latest=null;
  markersForTake(selectedTake).forEach(function(mark){
   if((mark.beat||1)!==1)return;
   if(mark.time<=now+.25&&now-mark.time<=1.2&&(!latest||mark.time>latest.time))latest=mark;
  });
  if(!latest&&!audio.paused){
   var cursor=cursorAtTime(markersForTake(selectedTake),now,taps.getOrder(),taps.getBeats(),false);
   if(cursor&&Number.isInteger(cursor.visit)&&taps.getVisit()>cursor.visit+1)
    taps.selectVisit(Math.min(taps.getOrder().length-1,cursor.visit+(cursor.beat>1?1:0)));
   return addTap(null,'downbeat',{line:lineIndex,word:wordIndex});
  }
  if(!latest){
   status.textContent='Afspil optagelsen, og tryk på ordet på taktens 1-slag. Du kan også trykke T først.';
   return false;
  }
  latest.lyricLine=lineIndex;latest.lyricWord=wordIndex;latest.lyricSource='manual';
  changedSync();
  status.textContent=BarText(latest.measure)+' · 1-slag på ”'+word+'”. De øvrige ord fordeles automatisk.';
  return true;
 }
 lyrics.forEach(function(line,lineIndex){
  var b=el('div','huwabc-mini-recording-lyric');
  var seek=el('button','huwabc-mini-recording-lyric-time',stamp(line.start));
  seek.type='button';seek.title='Afspil fra '+stamp(line.start);
  seek.addEventListener('click',function(){audio.currentTime=line.start;update();start();});
  b.appendChild(seek);
  var text=el('span','huwabc-mini-recording-lyric-text');
  wordButtons[lineIndex]=[];
  wordList(line).forEach(function(word,wordIndex){
   if(wordIndex)text.appendChild(doc.createTextNode(' '));
   var token=el('button','huwabc-mini-recording-word',word);
   token.type='button';token.setAttribute('data-lyric-line',String(lineIndex));
   token.setAttribute('data-lyric-word',String(wordIndex));
   token.title='Klik på ordet, der synges på taktens første slag';
   token.addEventListener('click',function(){markWord(lineIndex,wordIndex,false);});
   text.appendChild(token);wordButtons[lineIndex].push(token);
  });
  b.appendChild(text);buttons.push(b);transcript.appendChild(b);
 });
 if(!lyrics.length)guide.style.display=transcript.style.display='none';
 if(!lyrics.length)transcript.appendChild(el('p','', 'Der er endnu ingen tidsstemplet sangtekst.'));
 var controls=el('details','huwabc-mini-recording-align');
 var summary=el('summary','', 'Synkronisér ved at tappe');
 var instruction=el('p','',
  'Klik på ordet, der falder på 1-slaget: så markeres både takten og tekstens placering. Du kan også bruge T på 1-slaget og Y på de øvrige slag. Mellem ordene beregnes placeringen automatisk.');
 var startSync=el('button','huwabc-mini-recording-start','▶ Start fra 0:00 · vis akkorder');
 startSync.type='button';
 startSync.title='Start en ny gennemgang fra 0:00, ret introens første slag og fold minimixeren for at se akkorderne';
 var modeRow=el('div','huwabc-mini-recording-align-row');
 var beatsLabel=el('label','huwabc-mini-recording-beats-label','Slag pr. takt');
 var beatsSelect=el('select','huwabc-mini-recording-beats');
 beatsSelect.setAttribute('aria-label','Taktslag i hver takt');
 [2,3,4,5,6,7,8,9,12].forEach(function(n){var o=el('option','',n+' slag');o.value=String(n);beatsSelect.appendChild(o);});
 beatsSelect.value=String(taps.getBeats());if(!beatsSelect.value){var custom=el('option','',taps.getBeats()+' slag');custom.value=String(taps.getBeats());beatsSelect.appendChild(custom);beatsSelect.value=custom.value;}
 beatsLabel.appendChild(beatsSelect);beatsLabel.hidden=false;modeRow.appendChild(beatsLabel);
 var chooseLabel=el('label','huwabc-mini-recording-choose-label','Start fra');
 var choose=el('select','huwabc-mini-recording-bar');choose.setAttribute('aria-label','Vælg takt og gennemspilning');
 chooseLabel.appendChild(choose);
 var tap=el('button','huwabc-mini-recording-tap','T · 1 · takt 1');tap.type='button';
 tap.title='T: markér første slag i den næste takt';
 var offbeat=el('button','huwabc-mini-recording-beat','Y · slag 2–4');offbeat.type='button';
 offbeat.title='Y: markér slag 2, 3 eller 4 i den aktuelle takt';
 var nextLine=el('div','huwabc-mini-recording-next');nextLine.setAttribute('aria-live','polite');
 var firstLine=el('div','huwabc-mini-recording-first');
 var firstNote=el('span','huwabc-mini-recording-first-note',
  'Når du starter MP3 fra begyndelsen, sættes takt 1, slag 1 automatisk.');
 var firstAdjust=el('div','huwabc-mini-recording-first-adjust');
 var firstEarlier=el('button','','− 0,05 s'),firstLater=el('button','','+ 0,05 s');
 firstEarlier.type=firstLater.type='button';
 firstEarlier.title='Flyt første slag 0,05 sekund tidligere';
 firstLater.title='Flyt første slag 0,05 sekund senere';
 firstEarlier.setAttribute('aria-label',firstEarlier.title);
 firstLater.setAttribute('aria-label',firstLater.title);
 firstAdjust.appendChild(firstEarlier);firstAdjust.appendChild(firstLater);
 firstLine.appendChild(firstNote);firstLine.appendChild(firstAdjust);
 firstAdjust.hidden=true;
 var actionRow=el('div','huwabc-mini-recording-align-row');
 var undo=el('button','huwabc-mini-recording-undo','↶ Fortryd');undo.type='button';undo.disabled=true;
 var save=el('button','huwabc-mini-recording-save','Gem wiki');save.type='button';save.disabled=true;
 save.title='Synkpunkter lagres straks i den åbne wiki. Gem den opdaterede HTML-fil her.';
 actionRow.appendChild(undo);actionRow.appendChild(save);
 var history=el('details','huwabc-mini-recording-history'),historyTitle=el('summary','','Markeringer · 0'),marksList=el('div','huwabc-mini-recording-marks');
 history.appendChild(historyTitle);history.appendChild(marksList);
 var clear=el('button','huwabc-mini-recording-clear','Ryd markeringer');clear.type='button';
 history.appendChild(clear);
 var tapRow=el('div','huwabc-mini-recording-tap-row');
 tapRow.appendChild(tap);tapRow.appendChild(offbeat);
 var storeHint=el('p','huwabc-mini-recording-store-hint',
  'T/Y gemmes automatisk i den åbne wiki. Brug Gem wiki for at gemme HTML-filen på din enhed.');
 controls.appendChild(summary);controls.appendChild(instruction);controls.appendChild(startSync);
 controls.appendChild(modeRow);controls.appendChild(chooseLabel);
 controls.appendChild(tapRow);controls.appendChild(nextLine);
 controls.appendChild(firstLine);controls.appendChild(actionRow);controls.appendChild(storeHint);controls.appendChild(history);root.appendChild(controls);
 taps.setMode('hybrid');
 function renderBarSelect(){
  var all=taps.getOrder(),current=taps.current(),next=taps.nextDownbeat(),visits={};choose.textContent='';
  all.forEach(function(measure,i){
   var o=el('option');
   visits[measure]=(visits[measure]||0)+1;
   o.value=String(i);o.textContent=BarText(measure)+(visits[measure]>1?' · '+visits[measure]+'. gang':'');
   choose.appendChild(o);
  });
  choose.value=current?String(current.visit):'';
  tap.disabled=!next;
  tap.textContent=next?'T · 1 · '+barText(next.measure):'T · slut';
  offbeat.disabled=!current||!current.activeStarted||taps.getBeats()===1||
    taps.lastMark()&&taps.lastMark().beat===taps.getBeats();
  offbeat.textContent=current&&current.activeStarted&&!offbeat.disabled?
    'Y · slag '+current.beat:'Y · slag 2–'+taps.getBeats();
  var last=taps.lastMark();
  nextLine.textContent=last?
   'Cursor: '+barText(last.measure)+' · slag '+(last.beat||1)+
    ' · næste T: '+(next?barText(next.measure):'slut')+'.':
   'Klar til T i '+(next?barText(next.measure):'takt 1')+'.';
  undo.disabled=!taps.historyLength();
 }
 function findFirstCue(){
  return markersForTake(selectedTake).find(function(m){return m.visit===lead()&&m.measure===1+lead()&&(!m.beat||m.beat===1);})||null;
 }
 function renderFirstCue(){
  var first=findFirstCue();
  firstAdjust.hidden=!first;
  firstNote.textContent=first?'Takt 1 · slag 1: '+first.time.toFixed(2).replace('.',',')+
   ' s · finjustér ved behov':
   lead()?'Nodearket har optakt: Tryk T, når takt 1 begynder – ikke på optakten.':
   'Start MP3 fra begyndelsen: takt 1, slag 1 sættes automatisk.';
  firstEarlier.disabled=!first||first.time<0.05;
  firstLater.disabled=!first||first.time>=10;
 }
 function renderMarks(){
  renderFirstCue();
  marksList.textContent='';historyTitle.textContent='Markeringer · '+markersForTake(selectedTake).length;
  var suggestions=downbeatWordAnchors(markersForTake(selectedTake),lyrics);
  markersForTake(selectedTake).forEach(function(m){
   var index=markers.indexOf(m);
   var line=el('div','huwabc-mini-recording-mark');
   var anchor=(!m.beat||m.beat===1)?suggestions.find(function(x){return x.time===m.time&&x.measure===m.measure;}):null;
   line.appendChild(el('span','',stamp(m.time)+' · '+barText(m.measure)+(m.beat?' · slag '+m.beat:'')+
     (anchor&&anchor.word?' → '+anchor.word+(anchor.confirmed?'':' (forslag)'):'')));
   var jump=el('button','','▶');jump.type='button';jump.title='Gå til synkpunkt';jump.addEventListener('click',function(){audio.currentTime=m.time;update();start();});
   var remove=el('button','','×');remove.type='button';remove.title='Fjern dette synkpunkt';remove.addEventListener('click',function(){
    markers.splice(index,1);changedSync();
   });
   line.appendChild(jump);line.appendChild(remove);marksList.appendChild(line);
  });
 }
 function persistSync(){
  var t=resolve(wiki,title);
  if(!t||!wiki.addTiddler||typeof $tw==='undefined'||!$tw.Tiddler)return false;
  var markJson=JSON.stringify(markers),orderJson=JSON.stringify(taps.getOrder());
  var id=syncTitle(t.fields.title),old=wiki.getTiddler(id);
  if(!old||old.fields['repertoire-audio-sync']!==markJson||old.fields['repertoire-audio-order']!==orderJson){
   wiki.addTiddler(new $tw.Tiddler(old||{title:id},{
    'repertoire-audio-sync':markJson,
    'repertoire-audio-order':orderJson
   }));
  }
  save.disabled=false;
  return true;
 }
 function changedSync(){
  var ok=persistSync();
  renderBarSelect();renderMarks();update();
  if(options.onSyncChanged)options.onSyncChanged(markers);
  if(!ok)status.textContent='Synkpunkterne er kun i afspilleren. Gem dem i en redigerbar wiki.';
  return ok;
 }
 function addTap(measure,kind,selectedWord){
  if(!inTake(Number(audio.currentTime)||0)){
   status.textContent='Du er i pausen eller uden for den valgte indspilning. Vælg den første eller anden indspilning.';
   return false;
  }
  if(measure!==undefined&&measure!==null){
   if(!taps.selectMeasure(measure)){status.textContent='Denne takt findes ikke i nodearket.';return false;}
  }
  var hit=kind==='offbeat'?taps.markOffbeat(Number(audio.currentTime)||0):
    taps.markDownbeat(Number(audio.currentTime)||0);
  if(!hit){
   status.textContent=kind==='offbeat'?
      'Y kræver først T på taktens første slag. Brug Y højst '+(taps.getBeats()-1)+' gange pr. takt.':
      'Der mangler en ny takt, eller trykket kom for tæt på det forrige.';
   return false;
  }
  if(currentTake())hit.take=currentTake().id;
  if(kind!=='offbeat'){
   var word=selectedWord||wordAtTime(lyrics,hit.time);
   if(word){hit.lyricLine=word.line;hit.lyricWord=word.word;
    hit.lyricSource=selectedWord?'manual':'estimated';}
  }
  // Retapping a downbeat replaces the old beat-1 anchor of the same
  // performance visit, including the automatically inserted first mark.
  markers=markers.filter(function(m){
   if(Math.abs(m.time-hit.time)<0.09)return false;
   return !(m.visit===hit.visit&&m.measure===hit.measure&&
     (m.beat||1)===(hit.beat||1)&&(m.take||0)===(hit.take||0));
  });
  markers.push(hit);markers=cues(JSON.stringify(markers));
  var committed=changedSync();
  if(committed)status.textContent=BarText(hit.measure)+(hit.beat?' · slag '+hit.beat:'')+
   ' markeret ved '+stamp(hit.time)+(selectedWord?' · ordet bekræftet':'')+
   ' · i wikien. Gem HTML-filen efter gennemlytningen.';
  return true;
 }
 function autoFirstCue(){
  // Only a new, explicitly opened alignment session gets an automatic cue.
  // Never alter existing saved work, seeking in the middle, or normal playback.
  if(!shown||!controls.open||!root.isConnected||markersForTake(selectedTake).length||
     taps.historyLength())return false;
  var first=taps.nextDownbeat();
  // With a pickup the recording does not begin on bar 1.
  if(!first||lead()||first.visit!==0||first.measure!==1)return false;
  var origin=currentTake()?currentTake().start:0;
  var now=Number(audio.currentTime)||0;
  if(now<origin-0.05||now>origin+0.3)return false;
  var anchor=Math.round((origin+details.firstBeat)*100)/100;
  var hit=taps.markDownbeat(anchor);
  if(!hit)return false;
  if(currentTake())hit.take=currentTake().id;
  markers.push(hit);markers=cues(JSON.stringify(markers));
  changedSync();
  status.textContent='Takt 1, slag 1 sat automatisk ved '+hit.time.toFixed(2).replace('.',',')+
    ' s. Brug Y på slag 2, 3 og 4 og T ved næste taktstart.';
  return true;
 }
 function nudgeFirst(delta){
  var first=findFirstCue();
  if(!first)return false;
  var next=markersForTake(selectedTake).find(function(m){return m.time>first.time&&m!==first;});
  var time=Math.round((first.time+delta)*100)/100;
  if(time<0||time>10||next&&time>next.time-0.12)return false;
  first.time=time;markers=cues(JSON.stringify(markers));
  changedSync();
  status.textContent='Første taktslag flyttet til '+time.toFixed(2).replace('.',',')+' s.';
  return true;
 }
 function startAtZero(){
  if(!shown||closed)return false;
  // This is an explicit reset-to-beginning action. Keep the previously
  // synchronized verses/ending; retap only the beats the user edits.
  controls.open=true;
  if(!audio.paused&&typeof audio.pause==='function')audio.pause();
  audio.currentTime=0;
  // The user's uploaded intro was explicitly marked unreliable.
  // An intentional restart removes ONLY the first pre-verse bars. All
  // other 250+ saved timestamps, and their reversible raw backup, remain.
  var firstVerseVisit=8;
  markers=markers.filter(function(m){return !Number.isInteger(m.visit)||m.visit>=firstVerseVisit;});
  taps.selectVisit(0);
  var anchor=taps.markDownbeat(0);
  if(!anchor)return false;
  if(currentTake())anchor.take=currentTake().id;
  markers=markers.filter(function(m){
   return !(m.visit===0&&m.measure===1&&(m.beat||1)===1&&
     (m.take||0)===(anchor.take||0));
  });
  markers.push(anchor);markers=cues(JSON.stringify(markers));
  changedSync();claimAlignment();
  if(typeof options.onSyncStart==='function')options.onSyncStart();
  status.textContent='Start ved 0:00 · introens usikre markeringer er ryddet. Resten af synkroniseringen er bevaret. Brug Y/Y/Y og T på takt 2.';
  return start();
 }
 startSync.addEventListener('click',startAtZero);
 firstEarlier.addEventListener('click',function(){nudgeFirst(-0.05);});
 firstLater.addEventListener('click',function(){nudgeFirst(0.05);});
 function resetTapper(){
  var b=Number(beatsSelect.value)||4;
  taps=Tapper.session(performanceOrder(),Math.max(measureCount(),1),b);
  taps.setMode('hybrid');
  if(markersForTake(selectedTake).length)taps.restore(markersForTake(selectedTake));
  else fromBarOne();
  renderBarSelect();
 }
 choose.addEventListener('change',function(){taps.selectVisit(Number(choose.value));renderBarSelect();});
 beatsSelect.addEventListener('change',function(){taps.setBeats(Number(beatsSelect.value));renderBarSelect();});
 tap.addEventListener('click',function(){addTap(null,'downbeat');});
 offbeat.addEventListener('click',function(){addTap(null,'offbeat');});
 undo.addEventListener('click',function(){
  var previous=taps.undo();
  if(!previous)return;
  var at=markers.findIndex(function(m){return m.time===previous.time&&m.measure===previous.measure&&m.visit===previous.visit&&m.beat===previous.beat&&(!currentTake()||Number(m.take)===currentTake().id);});
  if(at>=0)markers.splice(at,1);
  changedSync();
  status.textContent='Sidste klik fortrudt · ændringen er gemt i den åbne wiki.';
 });
 clear.addEventListener('click',function(){
  var win=doc.defaultView;
  if(win&&typeof win.confirm==='function'&&!win.confirm('Vil du rydde alle synkroniseringspunkter for denne optagelse?'))return;
  if(currentTake())markers=markers.filter(function(m){return Number(m.take)!==currentTake().id;});
  else markers=[];
  resetTapper();changedSync();
  status.textContent='Synkpunkter ryddet i den åbne wiki. Brug Gem wiki for at gemme HTML-filen.';
 });
 save.addEventListener('click',function(){
  if(!persistSync()){
   status.textContent='Kan ikke gemme direkte i denne visning. Åbn den redigerbare wiki.';return;
  }
  if(typeof $tw!=='undefined'&&$tw.rootWidget&&typeof $tw.rootWidget.dispatchEvent==='function'){
   $tw.rootWidget.dispatchEvent({type:'tm-save-wiki'});
   status.textContent='Synkpunkter er i wikien. Gem den HTML-fil, som browseren tilbyder.';
  }else{
   status.textContent='Synkpunkter er i den åbne wiki. Brug wikiens almindelige Gem-funktion.';
  }
 });
 function visiblyArmed(){
  if(closed||!shown||!controls.open||!root.isConnected)return false;
  var panel=root.closest('.huwabc-mini-mixer');
  if(panel){
   // Collapsing the mixer's content frees the chord score, but must
   // not disarm the already opened T/Y synchronization session.
   if(panel.hidden)return false;
   if(panel.classList.contains('huwabc-mini-mixer--collapsed'))return true;
  }
  // An actually hidden tab/player (not a folded mixer) cannot claim T/Y.
  if(root.closest('[hidden]'))return false;
  return true;
 }
 function claimAlignment(){
  if(visiblyArmed())activeAlignments.set(doc,root);
  else if(activeAlignments.get(doc)===root)activeAlignments.delete(doc);
 }
 controls.addEventListener('toggle',function(){
  if(controls.open&&!taps.historyLength())resetTapper();
  claimAlignment();
  if(typeof options.onAlignmentChanged==='function')options.onAlignmentChanged(controls.open);
 });
 controls.addEventListener('focusin',claimAlignment);
 controls.addEventListener('pointerdown',claimAlignment);
 function keyboardTap(event){
  if(event.defaultPrevented||event.isComposing||event.shiftKey||
     event.repeat||event.ctrlKey||event.metaKey||event.altKey||!visiblyArmed())return;
  if(activeAlignments.get(doc)!==root)return;
  var letter=String(event.key||'').toLowerCase();
  if(letter!=='t'&&letter!=='y')return;
  var target=event.target;
  // T/Y have no native media/button action; allow them while the MP3 play
  // button or the audio control has focus. Never steal ordinary text input.
  if(target&&target.closest&&target.closest('input,textarea,select,[contenteditable],[role="textbox"],[role="combobox"],[role="menuitem"],dialog[open]'))return;
  // Window capture runs before the ABC transport's document capture.
  // Stop the event and mark once, including when a focused TAP button is activated.
  event.preventDefault();event.stopImmediatePropagation();
  addTap(null,letter==='y'?'offbeat':'downbeat');
 }
 // T and Y do not compete with the score's Space/Shift+Space transport.
 // Window capture still precedes the document's other musical shortcuts.
 var keyHost=doc.defaultView||doc;
 keyHost.addEventListener('keydown',keyboardTap,true);
 function onPlay(){
  autoFirstCue();
  if(options.onPlay)options.onPlay();
  if(options.onState)options.onState(true);
 }
 function onPause(){if(options.onState)options.onState(false);}
 audio.addEventListener('timeupdate',update);
 audio.addEventListener('seeked',update);
 audio.addEventListener('play',onPlay);
 audio.addEventListener('pause',onPause);
 audio.addEventListener('ended',onPause);
 audio.addEventListener('error',function(){status.textContent='MP3-filen kunne ikke åbnes: kontrollér filens adresse.';});
 host.appendChild(root);renderBarSelect();renderMarks();
 function start(){
  if(!details.src&&!details.localSrc)return false;
  if(onDrive()&&!fileUrl){fetchFile(true);return true;}
  var at=Number(audio.currentTime)||0;
  if(currentTake()&&!inTake(at))audio.currentTime=currentTake().start;
  try{var promise=audio.play();if(promise&&promise.catch)promise.catch(function(e){if(!closed)status.textContent='Kunne ikke afspille MP3: '+e.message;});}
  catch(e){status.textContent='Kunne ikke afspille MP3: '+e.message;return false;}
  return true;
 }
 function stop(){wanted=false;if(!audio.paused&&typeof audio.pause==='function')audio.pause();}
 function seekToMeasure(measure,play,visit,progress){
  var own=markersForTake(selectedTake),time=timeAtMeasure(own,measure,audio.currentTime||0,taps.getOrder());
  // One performed bar, not just any bar with that number.
  var mark=Number.isInteger(visit)&&own.find(function(m){return m.visit===visit&&(m.beat||1)===1;});
  if(mark){var after=own.find(function(m){return m.visit===visit+1&&(m.beat||1)===1;});time=mark.time+(after&&progress>0?(after.time-mark.time)*Math.min(.999,progress):0);}
  if(time===null)return false;
  audio.currentTime=time;update();if(play)start();return true;
 }
 return {
  show:function(){shown=true;if(onDrive()&&!fileUrl&&DriveFile.eager(wiki,details.file))fetchFile(false);renderBarSelect();update();claimAlignment();},
  hide:function(){shown=false;claimAlignment();stop();
   if(typeof options.onAlignmentChanged==='function')options.onAlignmentChanged(false);
  },
  refresh:function(){var next=recording(wiki,title);if(next.src!==details.src||next.localSrc!==details.localSrc||next.file!==details.file){details=next;dropFile();setAudioSources();audio.load();if(shown&&onDrive()&&DriveFile.eager(wiki,details.file))fetchFile(false);}}, 
  setLoop:function(value){audio.loop=!!value;},
  isPlaying:function(){return !audio.paused&&!audio.ended;},
  isPreparing:function(){return !!fetching&&wanted;},
  toggle:function(){if(fetching&&wanted){wanted=false;changed();return true;}return audio.paused?start():(stop(),true);},
  stop:stop,
  checkpoint:function(){return {time:audio.currentTime||0,playing:!audio.paused};},
  restoreAfterMove:function(resume){if(!resume)return;audio.currentTime=resume.time||0;if(resume.playing&&audio.paused)start();},
  time:function(){return audio.currentTime||0;},
  cues:function(){return markers.slice();},
  selectedTake:function(){return selectedTake;},
  selectTake:switchTake,
  isAligning:function(){return shown&&controls.open;},
  isKeyboardTapActive:visiblyArmed,
  autoFirstCue:autoFirstCue,
  startAtZero:startAtZero,
  tapMeasure:function(measure){if(!shown||!controls.open)return false;return addTap(measure,'downbeat');},
  tapWord:function(line,word){return markWord(Number(line),Number(word),true);},
  seekToMeasure:seekToMeasure,
  destroy:function(){if(closed)return;shown=false;claimAlignment();closed=true;keyHost.removeEventListener('keydown',keyboardTap,true);stop();dropFile();host.textContent='';},
  element:root
 };
}
exports.recording=recording;
exports.media=media;
exports.syncTitle=syncTitle;
exports.cues=cues;
exports.wordAtTime=wordAtTime;
exports.downbeatWordAnchors=downbeatWordAnchors;
exports.takes=takes;
exports.takeIndexAtTime=takeIndexAtTime;
exports.measureAtTime=measureAtTime;
exports.cursorAtTime=cursorAtTime;
exports.timeAtMeasure=timeAtMeasure;
exports.mount=mount;
})();
