/*\
title: $:/plugins/huwiki/abc/minimal-player.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var I18n=require('$:/plugins/huwiki/abc/i18n.js');
var ScoreView=require('$:/plugins/huwiki/abc/score-view.js');
var PageView=require('$:/plugins/huwiki/abc/page-view.js');
var ViewportAnchor=require('$:/plugins/huwiki/abc/viewport-anchor.js');
var AudioController=require('$:/plugins/huwiki/abc/audio-controller.js');
var Playback=require('$:/plugins/huwiki/abc/playback.js');
var PlaybackFeedback=require('$:/plugins/huwiki/abc/playback-feedback.js');
var Accompaniment=require('$:/plugins/huwiki/abc/accompaniment.js');
var Tabs=require('$:/plugins/huwiki/abc/tabs.js');
var JazzFont=require('$:/plugins/huwiki/abc/jazz-font.js');
var SheetLayout=require('$:/plugins/huwiki/abc/sheet-layout.js');
var Display=require('$:/plugins/huwiki/abc/display-source.js');
var InstrumentView=require('$:/plugins/huwiki/abc/instrument-view.js');
var TransposedLayout=require('$:/plugins/huwiki/abc/transposed-layout.js');
var Shortcuts=require('$:/plugins/huwiki/abc/keyboard-shortcuts.js');
var ScoreHit=require('$:/plugins/huwiki/abc/score-hit.js');
var ScoreClick=require('$:/plugins/huwiki/abc/score-click.js');
var StartPosition=require('$:/plugins/huwiki/abc/start-position.js');
var ChordKeys=require('$:/plugins/huwiki/abc/chord-keys.js');
var FollowViewport=require('$:/plugins/huwiki/abc/follow-viewport.js');
var ChordOverview=require('$:/plugins/huwiki/abc/chord-overview.js');
var ChordGrips=require('$:/plugins/huwiki/abc/chord-grips.js');
var GripLibrary=require('$:/plugins/huwiki/abc/grip-library.js');
var RefreshPolicy=require('$:/plugins/huwiki/abc/refresh-policy.js');
var FloatingMixer=require('$:/plugins/huwiki/abc/floating-mixer.js');
var PerformanceTimeline=require('$:/plugins/huwiki/abc/performance-timeline.js');
var TransportFollow=require('$:/plugins/huwiki/abc/transport-follow.js');
var Metronome=require('$:/plugins/huwiki/abc/metronome.js');
var SongViews=require('$:/plugins/huwiki/abc/song-views.js');
var Tempo=require('$:/plugins/huwiki/abc/tempo.js');
var SingAlong=require('$:/plugins/huwiki/abc/sing-along.js');

// One small renderer is shared by live transclusions and exported examples.
// It creates only the controls it needs; a full editor/player is never mounted.
var songSessions=new WeakMap();
exports.mount=function(host,options){
 options=options||{};
 var instrumentView=options.instrumentView||InstrumentView;
 var ABC=options.ABC,canonicalFields=options.fields||{},canonicalSource=String(options.source||''),fields=canonicalFields,source=canonicalSource;
 if(!host||!ABC)throw new Error('Nodebiblioteket er ikke klar.');
 var doc=host.ownerDocument||document,closed=false,controller=null,visual=null;
 var config=null;
 var sessions=songSessions.get(doc);
 if(!sessions){sessions=new Map();songSessions.set(doc,sessions);}
 var songKey=options.mixerTitle||canonicalFields.title||host;
 if(!sessions.has(songKey))sessions.set(songKey,{});
 var session=sessions.get(songKey);
 var restoreMix=null;
 function releasePanel(){
  if(miniMixer&&session.before)restoreMix=session.before;
  if(session.release===releasePanel)delete session.release;
  if(miniMixer){var old=miniMixer;miniMixer=null;old.destroy();mixerVisibility();}
 }
 function previewMix(next){
  if(!session.before)session.before=Accompaniment.read(fields);
  session.preview=Accompaniment.clean(next);
  api.updateConfig(session.preview);
 }
 function finishMix(save){
  if(!session.before)return;
  var mix=save?session.preview:session.before;
  delete session.before;delete session.preview;
  api.updateConfig(mix);
  if(save)options.onMixerChange(mix);
 }
 function reportEngine(value){
  // Never retain an automatic fallback as the next preferred engine.
  if(value.phase==='error')delete session.engine;
  if(miniMixer&&miniMixer.showEngine)miniMixer.showEngine(value);
 }

 var activeNotes=[],cursorLine=null,detachObserver=null,locale=null,controlsLocale=null,playButton=null,unbindShortcuts=null;
 var seekOnClick=!!(options.compactReader||options.seekOnClick),unbindScoreClick=null,hitTimeline=null;
 var pendingStart=null,armedStart=null,chosenNode=null,cueDataReady=false,updateRevision=0,renderPending=false,longestRenderMs=0;
 // The playback clock owns its original tune. Reader-only part changes replace
 // the engraving and match visible events to that same performed time.
 var audioVisual=null,scoreProjection=null,viewTimeline=null,lastSoundEvent=null;
 var viewport=null,chordOverview=null,miniMixer=null,mixerButton=null,preparing=false;
 var textFollower=null,noteFollower=null,followEnabled=true,transportMuted=false,transportAudioMode='sound',transportPosition=0,transportModel=null,transportTimings=null,transportSource=null,transportTempo=0,tempoRevision=0,tempoBusy=false,requestedTempo=null,beatModel=null,beatTimeline=null;
 // The standard TiddlyWiki ⋯ menu writes only an ephemeral view preference.
 // Visual choices within one arrangement keep its clock. A different
 // arrangement is a different performance and starts paused at its beginning.
 var songViewTitle='$:/state/huwabc/song-view/'+(options.mixerTitle||canonicalFields.title||'');
 // Inline examples own their source, range and display. Repertoire supplies a
 // songView for its embedded sheets and still needs the full view selector.
 var inlineExample=options.embedded&&!options.songView;
 var fixedView=inlineExample||(options.follow&&!options.followChordsOnly);
 var viewChoices=fixedView?[]:SongViews.choices(options.wiki,canonicalFields);
 var unifiedViews=!fixedView&&(!!canonicalFields['repertoire-song-views']||viewChoices.some(function(v){return v.kind==='pdf'||v.kind==='bass'||v.kind==='grips'||/^tag-/.test(v.id);}));
 var gripState=session.grips||(session.grips={});
 var localSongView=null,lastTextView='',overviewKind='',pdfView=null,pdfChoice='',pdfStates=Object.create(null),viewToolbar=null,viewSelect=null,pdfHost=null,gripHost=null,keyStatus=null;
 var arrangement=null,arrangementMixes=Object.create(null),arrangementWarps=Object.create(null),pendingArrangementWarp=null,arrangementNotice='';
 function selectedSongView(){
  if(fixedView)return options.followChordsOnly?'chords':'notation';
  var saved=options.wiki&&options.wiki.getTiddlerText&&options.wiki.getTiddlerText(songViewTitle,'');
  var value=localSongView||options.songView||saved||canonicalFields['repertoire-song-default-view'];
  if(unifiedViews)return viewChoices.some(function(v){return v.id===value;})?value:viewChoices[0].id;
  return value==='chords'?'chords':'lyrics';
 }
 function selectedView(){var id=selectedSongView();return viewChoices.find(function(v){return v.id===id;})||{id:id,kind:id};}
 function resolveArrangement(choice){
  var resolved=SongViews.resolve(options.wiki,canonicalFields,choice,canonicalSource);
  if(!resolved.error&&typeof options.prepareArrangement==='function'){
   try{
    var prepared=options.prepareArrangement(resolved)||{};
    resolved=Object.assign({},resolved,{fields:prepared.fields||resolved.fields,source:prepared.source===undefined?resolved.source:String(prepared.source)});
    if(!resolved.source.trim())resolved=Object.assign({},resolved,{error:'Nodekilden til denne visning er ikke tilgængelig.'});
   }catch(error){resolved=Object.assign({},resolved,{source:'',error:'Nodekilden kunne ikke klargøres: '+(error.message||String(error))});}
   resolved.signature=JSON.stringify([resolved.sourceTitle,resolved.source,resolved.fields['abc-playback-transpose']||'',resolved.fields['repertoire-capo']||'',resolved.fields['abc-key']||'']);
  }
  return resolved;
 }
 function hasOverview(){
  if(fixedView)return false;
  if(!unifiedViews)return !!(options.followChordsOnly&&fields['abc-chords-overview']==='yes');
  return viewChoices.some(function(choice){return (choice.kind==='lyrics'||choice.kind==='chords'||choice.kind==='bass'||choice.kind==='grips')&&(choice.abcSource||canonicalFields.title||'')===arrangement.sourceTitle;});
 }
 function pdfSelected(){return unifiedViews&&selectedView().kind==='pdf';}
 function songViewChanged(changes){
  if(!changes)return;
  if(controller&&SingAlong.changed(changes)&&SingAlong.isOn(options.wiki)!==singOn)setSingAlong(SingAlong.isOn(options.wiki),true);
  if(changes[GripLibrary.title]&&chordOverview&&chordOverview.refreshLibrary)chordOverview.refreshLibrary();
  if(changes[songViewTitle]&&options.songViewControls!==false){
   localSongView=options.wiki.getTiddlerText(songViewTitle,'');
   if(unifiedViews)applySongView(localSongView);
   else if(chordOverview&&chordOverview.setView)chordOverview.setView(selectedSongView());
  }
  if(arrangement&&arrangement.external&&changes[arrangement.sourceTitle])refreshArrangement();
 }
 if(options.wiki&&options.wiki.addEventListener)options.wiki.addEventListener('change',songViewChanged);
 arrangement=resolveArrangement(selectedView());fields=arrangement.fields;source=arrangement.source;
 config=options.config&&!arrangement.external?Accompaniment.clean(options.config):Accompaniment.read(fields);
 var showOverview=hasOverview();
 // Sing-along. The song's form is read once per arrangement; the extra sound is
 // added when the player prepares it.
 var singOn=options.audio!==false&&SingAlong.isOn(options.wiki),song=null,armedJump='';
 function arrange(){
  var given=fields;
  // Somebody has to hold the last chord when people are singing.
  if(singOn&&!fields['abc-ending-mode']&&(!options.wiki||!options.wiki.getTiddlerText||options.wiki.getTiddlerText('$:/config/huwiki/abc/EndingMode','none')==='none'))given=Object.assign({},fields,{'abc-ending-mode':'written'});
  var arranged=Accompaniment.prepare(ABC,audioVisual,source,config,true,given);SongViews.soundingAudio(audioVisual,fields);
  song=null;
  if(singOn)try{song=SingAlong.analyse(ABC,source,arranged.repeatPlan,fields);}catch(ignore){/* The song still plays without the extra bars. */}
  return arranged;
 }
 function extendSound(sequence){
  return singOn&&song?SingAlong.extend(sequence,song,{bars:config.introBars===undefined?4:config.introBars,tonic:config.tonicEnding!==false}):null;
 }
 function setSingAlong(value,quiet){
  singOn=!!value;if(!quiet)SingAlong.setOn(options.wiki,singOn);
  if(controller&&audioVisual&&!renderPending)attachAudio();
  refreshTransport(false);
 }
 function songSeconds(){return song&&controller&&controller.timer?controller.timer.lastMoment/1000/song.total:0;}
 function currentRound(){
  if(!song)return -1;
  var unit=songSeconds(),whole=0;
  // Ask the sound itself: the displayed beat can be a little behind.
  if(unit>0)whole=(controller.isStarted&&controller.midiBuffer&&controller.midiBuffer.songPosition?controller.midiBuffer.songPosition():(pendingStart!==null?pendingStart:transportPosition)/1000)/unit;
  for(var i=song.rounds.length-1;i>0;i--)if(whole>=song.rounds[i].start-.0001)return i;
  return 0;
 }
 function singState(){
  return {on:singOn,ready:!!song,playing:!!(controller&&controller.isStarted),lead:!!(controller&&controller.inLead),hasIntro:!!(song&&song.hasIntro),open:!!(song&&song.open),
   round:currentRound(),rounds:song?song.rounds.length:0,armed:armedJump};
 }
 function chooseVerse(kind){
  if(!controller||!song||!controller.isStarted)return;
  if(armedJump===kind){controller.cancelJump();return;}
  var round=song.rounds[currentRound()],unit=songSeconds();if(!round||!(unit>0))return;
  // A moment of warning is needed: the boundary itself is too late.
  if(controller.jumpAt(round.end*unit,kind==='again'?round.again*unit:null)){armedJump=kind;refreshTransport(false);}
 }
 function audioConfig(){
  var sounding=config;
  // People need the tune to find their note, also when only the band plays on.
  if(controller&&controller.inLead&&transportAudioMode==='sound'&&song&&!Accompaniment.activeSolo(Accompaniment.clean(config))){
   var heard=Accompaniment.clean(config),silent=true;
   for(var i=0;i<song.voices;i++)if(Accompaniment.channelGain('voice:'+i,heard)>.05)silent=false;
   if(silent){heard.melodyVolume=Math.max(85,heard.melodyVolume);heard.voiceSettings=Object.assign({},heard.voiceSettings,Object.fromEntries([[song.melody,Object.assign({},heard.voiceSettings[song.melody],{mode:'normal',volume:100})]]));sounding=heard;}
  }
  return SongViews.soundingConfig(Metronome.configuration(sounding,transportAudioMode),fields,source);
 }
 var drone=options.audio===false?null:Accompaniment.createDrone(audioConfig,function(){return source;},function(){
  if(!ABC.synth||!ABC.synth.activeAudioContext)return null;
  var ctx=ABC.synth.activeAudioContext();
  if(!ctx&&ABC.synth.registerAudioContext){var Audio=window.AudioContext||window.webkitAudioContext;if(Audio){ctx=new Audio();ABC.synth.registerAudioContext(ctx);}}
  return ctx;
 });
 function make(tag,cls,text){var node=doc.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;}
 function alive(){return !closed&&host.isConnected!==false&&(!options.isCurrent||options.isCurrent());}
 function text(value){return I18n.translate(value,I18n.language(options.wiki));}
 var box=make('section','huwabc-minimal-player');
 // Normal mode is a compact notation/player view; Advanced owns instrument/print controls.
 var paper=make('div','huwabc-paper huwabc-minimal-paper');
 if(options.follow){
  if(showOverview)box.classList.add('huwabc-chord-overview-player');
  else if(!unifiedViews){box.classList.add('huwabc-follow-player');if(options.showTitle)box.classList.add('huwabc-follow-with-title');viewport=FollowViewport.mount(paper,{voice:options.followVoice||1,measures:options.followMeasures||3,zoom:1.2,chords:options.followChords||'below',chordVoice:options.followChordVoice||0,chordsOnly:!!options.followChordsOnly,showTitle:options.showTitle});if(options.followChordsOnly)box.classList.add('huwabc-follow-chords-only');}
 }
 var controls=options.audio===false?null:make('div','huwabc-minimal-controls');
 var externalControls=!!(controls&&options.controlsHost),shortcutHost=options.shortcutHost||box;
 var status=make('div','huwabc-minimal-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.hidden=true;
 if(controls)(externalControls?options.controlsHost:box).appendChild(controls);
 box.appendChild(paper);box.appendChild(status);host.appendChild(box);
 if(unifiedViews){
  box.classList.add('huwabc-song-views-player');SongViews.installStyle(box);
  viewToolbar=make('div','huwabc-song-view-toolbar');viewToolbar.hidden=options.songViewControls===false;
  var viewLabel=make('label','','Visning');viewSelect=make('select','huwabc-song-view-select');viewSelect.setAttribute('aria-label','Visning af nummeret');
  viewChoices.forEach(function(choice){var item=make('option','',choice.label);item.value=choice.id;viewSelect.appendChild(item);});
  viewSelect.value=selectedSongView();viewToolbar.appendChild(viewLabel);viewToolbar.appendChild(viewSelect);box.insertBefore(viewToolbar,paper);
  viewSelect.addEventListener('change',function(){
   applySongView(viewSelect.value);
   if(options.wiki&&options.wiki.setText)options.wiki.setText(songViewTitle,'text',null,viewSelect.value);
  });
  keyStatus=make('p','huwabc-song-key-status');keyStatus.style.cssText='font-size:13px;font-weight:600;margin:6px 0 12px;color:inherit';box.insertBefore(keyStatus,paper);
  pdfHost=make('div','huwabc-song-pdf-host');pdfHost.hidden=true;box.insertBefore(pdfHost,status);
  gripHost=make('div','huwabc-song-grips-host');gripHost.hidden=true;box.insertBefore(gripHost,status);
 }

 if(options.follow&&controls&&controls.parentNode===box&&!unifiedViews)box.insertBefore(paper,controls);
 var pager=options.paged?PageView.mount(paper,{interactive:true,bookNavigation:options.bookNavigation,instrumentView:instrumentView,wiki:options.wiki,state:options.state,flexiblePages:!!options.flexiblePages,title:fields.title||"",audio:options.audio!==false,onPageSelect:cuePage,transport:function(){return controls;}}):null;
 // The node camera uses the same event clock as text and metronome.
 // Do not install a second scrolling engine over a page or a follow window.
 if(!pager&&!viewport&&options.audio!==false)noteFollower=TransportFollow.mount(paper,{enabled:followEnabled,onChange:function(value){followEnabled=value;refreshTransport(false);}});
 function show(message,error){
  if(!alive())return;
  if(!message&&arrangementNotice)message=arrangementNotice;
  status.textContent=message?text(message):'';status.hidden=!message;
  status.classList.toggle('huwabc-error',!!error);
 }
 function clearFollow(){
  activeNotes.forEach(function(node){if(node&&node.classList)node.classList.remove('huwabc-playing-note');});activeNotes=[];
  if(cursorLine&&cursorLine.parentNode)cursorLine.parentNode.removeChild(cursorLine);cursorLine=null;
  if(chordOverview)chordOverview.clear();
 }
 function preparation(value){
  preparing=!!value;
  PlaybackFeedback.update(playButton,preparing,{language:I18n.language(options.wiki)});
  if(miniMixer)miniMixer.updatePreparing(preparing);
 }
 function playing(value){
  if(pager)pager.setPlaying(value);
  if(textFollower)textFollower.setPlaying(value&&!pdfSelected());
  if(noteFollower)noteFollower.setPlaying(value&&!pdfSelected());
  if(miniMixer)miniMixer.updatePlayback(value);
  box.classList.toggle('huwabc-playing',!!value);if(options.onPlaying)options.onPlaying(value);
  if(playButton){playButton.setAttribute('aria-label',text(value?'Pause':'Afspil'));playButton.setAttribute('title',text(value?'Pause':'Afspil')+' · Shift+Space');playButton.setAttribute('aria-keyshortcuts','Space Shift+Space');}
 }
 function stopDrone(){if(drone)drone.stop();}
 function clearCue(){
  if(chosenNode&&chosenNode.classList)chosenNode.classList.remove('huwabc-cue-selected');
  pendingStart=null;armedStart=null;chosenNode=null;
 }
 function ensureCueData(){
  if(cueDataReady||!visual)return;
  // Rendering alone does not populate MIDI pitches. Stamp the displayed tune
  // with the shared arrangement before the first click, without loading audio.
  if(typeof visual.setUpAudio==='function')visual.setUpAudio({chordsOff:true});
  cueDataReady=true;
 }
 function cueStart(sourceChar,target,milliseconds){
  if(renderPending||!alive()||!controller||!visual)return false;
  ensureCueData();
  var position=StartPosition.find(visual,sourceChar,target,milliseconds);if(!position)return false;
  // Cancel an in-flight Play as well as currently sounding playback. A click
  // selects and auditions; it must not leave a pending automatic start behind.
  if(controller.isStarted||controller.isLoading||box.classList.contains('huwabc-playing')){
   try{controller.pause();}catch(ignore){}
   playing(false);stopDrone();clearFollow();
  }
  clearCue();if(pager&&target)pager.select(target);
  chosenNode=target&&target.closest?(target.closest('.abcjs-note,.abcjs-chord,[data-huwabc-tab-source]')||target):target;
  if(chosenNode&&chosenNode.classList)chosenNode.classList.add('huwabc-cue-selected');
  pendingStart=position.milliseconds;return true;
 }
 function cueHit(hit,playIfArmed){
  if(!hit||renderPending||!alive()||!controller||!visual)return false;
  try{
   // Share the transport's performed clock across voices and display-only
   // projections, including tempo changes and a currently playing repeat pass.
   var qpm=Math.round(audioVisual.getBeatsPerMeasure()*60000/audioVisual.millisecondsPerMeasure()*controller.warp/100);
   if(!hitTimeline||hitTimeline.visual!==visual||hitTimeline.qpm!==qpm||hitTimeline.events!==visual.noteTimings){
    if(!controller.isLoaded||visual!==audioVisual)ensureCueData();
    var events=controller.isLoaded&&visual===audioVisual?visual.noteTimings:visual.setTiming(qpm,0);
    hitTimeline={visual:visual,qpm:qpm,events:events};
   }
   var activeMs=pendingStart!==null?pendingStart:controller.isLoaded&&controller.timer?controller.percent*controller.timer.lastMoment:null;
   var onset=ScoreHit.position(visual,hit,hitTimeline.events,activeMs,qpm);
   if(!onset)return false;
   if(miniMixer&&miniMixer.element.querySelector('[role=tab][id$="-youtube"][aria-selected=true]')){
    miniMixer.stopVideo();miniMixer.selectTab('voices');
   }
   // While the recording is chosen in the mixer, a note leads to its place there.
   if(miniMixer&&miniMixer.seekRecording){
    var performed=performanceModel(),visits=performed&&performed.ok&&performed.entries||[],at=-1;
    visits.forEach(function(entry,i){if(entry.milliseconds<=onset.milliseconds+.5)at=i;});
    if(at>=0&&miniMixer.seekRecording(visits[at].bar,at,(onset.milliseconds-visits[at].milliseconds)/visits[at].duration)){recordingEvent=null;follow(eventAt(onset.milliseconds));return true;}
   }
   if(playIfArmed&&armedStart!==null&&Math.abs(armedStart-onset.milliseconds)<1){
    // Consuming the cue now lets a further click cancel even a pending Play.
    armedStart=null;
    controller.play().catch(failure);
    return true;
   }
   // Pause before assigning the new cue, because cancelling audio preparation
   // synchronously clears the old selection and the old playback cursor.
   if(controller.isStarted||controller.isLoading||controller.isPreparing)controller.pause();
   clearCue();
   chosenNode=hit.target;chosenNode.classList.add('huwabc-cue-selected');
   if(pager)pager.select(hit.target);
   pendingStart=onset.milliseconds;armedStart=pendingStart;
   if(controller.isLoaded)StartPosition.seek(controller,audioVisual,pendingStart);
   else{
    var duration=hitTimeline.events[hitTimeline.events.length-1].milliseconds;
    if(duration>0)controller.setProgress(pendingStart/duration,duration);
   }
   follow(Object.assign({},onset,{elements:[[hit.target]]}));
   return true;
  }catch(error){failure(error);return false;}
 }
 function playAtClick(event){
  // When the first half of a double-click consumes an existing cue, its
  // second half belongs to the same start gesture.
  if(event.detail===2&&armedStart===null)return false;
  return cueHit(visual&&ScoreHit.find(visual,event),true);
 }
 function cuePage(pageElement){
  if(!seekOnClick||!pageElement)return false;
  return cueHit(ScoreHit.pageStart(pageElement));
 }
 function useCue(){
  if(pendingStart===null)return;
  // AudioController.go rebuilds timing and resets progress. Seek only after
  // preparation, immediately before playback, just like the normal reader.
  if(StartPosition.seek(controller,visual,pendingStart))clearCue();
 }
 function audition(notes,label){
  if(renderPending||!alive()||!controller||typeof controller.audition!=='function'||!notes||!notes.length)return;
  Promise.resolve().then(function(){if(!alive())return;return controller.audition(SongViews.shiftNotes(notes,SongViews.playbackShift(fields)),visual);}).catch(function(error){
   if(alive()&&(!error||error.name!=='AbortError'))show(label+' '+(error&&error.message||String(error)),true);
  });
 }
 function noteClicked(element,tuneNo,classes,analysis,drag,event){
  if(!alive()||!controller||!element)return;
  var target=event&&event.target,handled=target&&target.closest&&target.closest('.abcjs-chord,[data-huwabc-tab-source]');
  if(handled)return; // These are handled once by the delegated click below.
  target=analysis&&analysis.selectableElement||target;
  try{
   cueStart(element.startChar,target,element.currentTrackMilliseconds);
   audition(element.midiPitches||[],'Nodelyd:');
  }catch(error){show('Nodelyd: '+error.message,true);}
 }
 function sourceElement(target){
  var selected=visual&&typeof visual.findSelectableElement==='function'?visual.findSelectableElement(target):null;
  return selected&&selected.element&&selected.element.absEl&&selected.element.absEl.abcelem;
 }
 function paperClicked(event){
  if(!alive()||!controller||!event.target||!event.target.closest)return;
  var overviewChord=event.target.closest('.huwabc-chord-overview-chord');
  var chord=event.target.closest('.abcjs-chord'),tab=event.target.closest('[data-huwabc-tab-source]');
  if(!chord&&!tab&&!overviewChord)return; // Overview chords are selectable too.
  try{
   if(overviewChord){
    var overHarmony=ChordKeys.parse(overviewChord.textContent);
    var charAttr=overviewChord.getAttribute('data-huwabc-source-char');
    if(charAttr!==null)cueStart(Number(charAttr),overviewChord,null);
    var overNotes=Accompaniment.rhythmAudition(visual,charAttr===null?NaN:Number(charAttr));
    if(overNotes!==null)audition(overNotes,'Akkordlyd:');else if(overHarmony)audition(instrumentView.soundingPitches(overHarmony.pitches),'Akkordlyd:');
   }else if(chord){
    var harmony=ChordKeys.parse(chord.textContent);if(!harmony){show('Akkorden kunne ikke læses.',true);return;}
    var element=sourceElement(chord),sourceChar=element&&element.startChar;
    cueStart(typeof sourceChar==='number'?sourceChar:null,chord,element&&element.currentTrackMilliseconds);
    var chordNotes=Accompaniment.rhythmAudition(visual,sourceChar);
    audition(chordNotes!==null?chordNotes:instrumentView.soundingPitches(harmony.pitches),'Akkordlyd:');
   }else{
    var start=Number(tab.getAttribute('data-huwabc-tab-source')),midi=Number(tab.getAttribute('data-huwabc-tab-midi'));
    cueStart(Number.isFinite(start)?start:null,tab,null);
    if(tab.getAttribute('data-huwabc-tab-midi')!==null&&Number.isFinite(midi))audition([midi],'Nodelyd:');
   }
  }catch(error){show((chord?'Akkordlyd: ':'Nodelyd: ')+error.message,true);}
 }
 function activateByPointer(event){
  if(!alive()||Shortcuts.inputOwnsKey(event.target))return;
  // A click on the paper also moves focus away from a previous score's Play
  // button. Native controls keep their own focus and keyboard behaviour.
  try{box.focus({preventScroll:true});}catch(ignore){if(box.focus)box.focus();}
 }
 function stopAndReset(){tempoRevision++;requestedTempo=null;clearCue();if(controller)Playback.stopOne(controller);playing(false);stopDrone();clearFollow();transportPosition=0;if(textFollower)textFollower.reset();if(miniMixer)miniMixer.updateTransport();if(viewport)viewport.reset();return true;}
 function failure(error){
  if(error&&error.name==='AbortError'||!alive())return;
  playing(false);stopDrone();clearFollow();
  preparation(false);
  show('Lyd kunne ikke indlæses: '+(error&&error.message||String(error)),true);
 }
 function baseTempo(){return audioVisual?audioVisual.getBeatsPerMeasure()*60000/audioVisual.millisecondsPerMeasure():120;}
 function actualTempo(){return Math.round(baseTempo()*(controller&&controller.warp||100)/100);}
 // The tempo of the written source. A tempo turned in the mixer is only heard until
 // it is saved, like a mix. Saving it moves the source without a new engraving, so
 // the music keeps playing where it is.
 var writtenTempo=null,renderedSource=source;
 function tempoOfSource(){return writtenTempo||baseTempo();}
 function tempoTitle(){return arrangement&&arrangement.external?arrangement.sourceTitle:options.mixerTitle||canonicalFields.title||'';}
 function tempoUnsaved(){
  if(!controller||!audioVisual||renderPending||inlineExample||!options.wiki||!options.wiki.addTiddler||!options.wiki.getTiddler||!options.wiki.getTiddler(tempoTitle()))return false;
  return Math.abs(actualTempo()-tempoOfSource())>=.75;
 }
 function finishTempo(save){
  if(!tempoUnsaved())return;
  if(!save){setTransportTempo(tempoOfSource());return;}
  var bpm=actualTempo(),change={ratio:bpm/tempoOfSource(),bpm:bpm,unit:audioVisual.getBeatLength?audioVisual.getBeatLength():.25};
  try{
   if(typeof options.onTempoSave==='function')options.onTempoSave(change,tempoTitle());
   else Tempo.saveTo(options.wiki,tempoTitle(),change);
  }catch(error){show(text('Tempoet kunne ikke gemmes.')+' '+error.message,true);}
 }
 function writeTempo(element,number){
  Array.from(element.querySelectorAll('.abcjs-tempo')).forEach(function(mark){
   var walker=doc.createTreeWalker(mark,4),node;
   while((node=walker.nextNode()))if(/=\s*\d/.test(node.nodeValue)){node.nodeValue=node.nodeValue.replace(/(=\s*)\d+(?:\.\d+)?/,function(_,sign){return sign+number;});break;}
  });
 }
 // True when only the tempo differs, and it is the tempo already heard.
 function onlyTempo(nextSource,projection){
  if(!audioVisual||renderPending||nextSource===source||!!projection!==!!scoreProjection||!Tempo.sameMusic(source,nextSource))return false;
  var now=Tempo.parse(Tempo.header(source)),next=Tempo.parse(Tempo.header(nextSource));if(!next.rate)return false;
  var bpm=now.rate?tempoOfSource()*next.rate/now.rate:next.rate/(audioVisual.getBeatLength?audioVisual.getBeatLength():.25);
  return Math.abs(bpm-actualTempo())<1?bpm:false;
 }
 function keepPlaying(nextFields,nextSource,bpm){
  fields=Object.assign({},nextFields,{'abc-source':nextSource,'abc-accompaniment':JSON.stringify(config)});source=nextSource;writtenTempo=bpm;
  var first=box.querySelector('.abcjs-tempo');if(first)writeTempo(first.parentNode,Tempo.parse(Tempo.header(nextSource)).number);
  transportModel=null;refreshTransport(false);
 }
 function performanceModel(){
  if(!audioVisual||renderPending)return null;
  var qpm=actualTempo(),timingSource=audioVisual._huwabcPerformedSource||Display.presentation(source);
  // setTiming is the same pure timing operation used by the audio controller;
  // it does not fetch soundfonts or start playback.
  if(!audioVisual.noteTimings||!audioVisual.noteTimings.length||!controller?.isLoaded&&transportTempo!==qpm)
   audioVisual.setTiming(qpm,0);
  if(!transportModel||transportTimings!==audioVisual.noteTimings||transportSource!==timingSource||transportTempo!==qpm){
   transportModel=PerformanceTimeline.build(ABC,timingSource,audioVisual,config);
   transportTimings=audioVisual.noteTimings;transportSource=timingSource;transportTempo=qpm;
  }
  return transportModel;
 }
 // Room for a remark or two above the tabs; the chord tab has them all.
 function remarks(list){list=list||[];return list.slice(0,2).join(' · ')+(list.length>2?' · +'+(list.length-2):'');}
 function transportState(){
  var model=performanceModel(),duration=model&&model.ok&&model.duration||0;
  var ms=pendingStart!==null?pendingStart:transportPosition;
  var at=model&&model.ok?PerformanceTimeline.atTime(model,ms):null;
  var pulse=audioVisual&&audioVisual.getBeatLength?audioVisual.getBeatLength():.25;
  if(model!==beatTimeline){beatTimeline=model;beatModel=Metronome.build(ABC,audioVisual&&audioVisual._huwabcPerformedSource||Display.presentation(source),model);}
  var isPlaying=!!(controller&&controller.isStarted);
  return {available:!!controller&&!!audioVisual&&!!controller.visualObj&&!renderPending,bpm:actualTempo(),tempoUnsaved:tempoUnsaved(),writtenTempo:Math.round(tempoOfSource()),pulse:pulse===.375?'♩.':pulse===.5?'𝅗𝅥':pulse===.125?'♪':'♩',
   position:Math.max(0,Math.min(ms,duration)),duration:duration,
   canFollow:!pdfSelected()&&(selectedView().kind==='notation'?!!(pager||noteFollower):!!textFollower),
   following:!pdfSelected()&&(selectedView().kind==='notation'?(condensed?followEnabled:pager?pager.isFollowing():!!(noteFollower&&noteFollower.isEnabled())):!!(textFollower&&textFollower.isEnabled())),muted:transportMuted,
   audioMode:transportAudioMode,playing:isPlaying,beat:Metronome.atTime(beatModel,ms,isPlaying),
   sing:options.audio===false?null:singState(),
   label:controller&&controller.inLead?text('Forspil'):at?[(at.section||''),at.bar>(at.pickup||0)?'Takt '+(at.bar-(at.pickup||0)):'Optakt',(at.occurrence>1?at.occurrence+'. gang':'')].filter(Boolean).join(' · '):'',
   message:model?remarks(model.warnings):''};
 }
 function refreshTransport(rebuild){
  if(miniMixer){if(rebuild&&miniMixer.refreshPerformance)miniMixer.refreshPerformance();miniMixer.updateTransport();}
 }
 function eventAt(ms){
  var events=audioVisual&&audioVisual.noteTimings||[],hit=null;
  for(var i=0;i<events.length&&events[i].milliseconds<=ms+.01;i++)if(events[i].type==='event')hit=events[i];
  return hit;
 }
 var recordingEvent=null;
 function seekTransport(ms){
  if(!alive()||renderPending||!controller||!audioVisual||!controller.visualObj)return false;
  var model=performanceModel();if(!model||!model.ok||!(model.duration>0))return false;
  ms=Math.max(0,Math.min(Number(ms)||0,Math.max(0,model.duration-1)));
  tempoRevision++;requestedTempo=null;
  // A seek during sound preparation cancels that pending start, like a score cue.
  if(controller.isPreparing||controller.isLoading)controller.pause();
  clearCue();transportPosition=ms;
  if(controller.isLoaded)StartPosition.seek(controller,audioVisual,ms);
  else{pendingStart=ms;controller.setProgress(ms/model.duration,model.duration);}
  if(textFollower){followEnabled=true;textFollower.setEnabled(true);}
  if(noteFollower)noteFollower.setEnabled(true);
  if(condensed)followEnabled=true;if(pager&&pager.resumeFollowing)pager.resumeFollowing();
  var event=eventAt(ms);if(event)follow(Object.assign({},event,{milliseconds:ms,seek:true}));
  refreshTransport(false);return true;
 }
 function setTransportTempo(bpm){
  if(!controller||!alive())return;
  requestedTempo=Math.max(20,Math.min(400,Number(bpm)||actualTempo()));
  if(tempoBusy)return;
  function applyNextTempo(){
   if(requestedTempo===null||!alive())return;
   tempoBusy=true;var next=requestedTempo;requestedTempo=null;
   var old=performanceModel(),fraction=old&&old.duration?(pendingStart!==null?pendingStart:transportPosition)/old.duration:0;
   var unprepared=!controller.isLoaded&&!controller.isLoading,stamp=tempoRevision,tune=audioVisual;
   var warp=Math.max(1,Math.round(next/baseTempo()*100));
   Promise.resolve(controller.setWarp(warp)).then(function(result){
    if(!alive()||stamp!==tempoRevision||tune!==audioVisual||result&&result.status==='cancelled')return;
    transportModel=null;var model=performanceModel();
    if(model){transportPosition=fraction*model.duration;if(unprepared)pendingStart=transportPosition;}
    refreshTransport(true);
   }).catch(failure).finally(function(){
    tempoBusy=false;
    // Let native setWarp complete its preserved play/pause state before
    // applying the latest wheel/tap request; never launch competing rebuilds.
    if(alive()&&requestedTempo!==null)applyNextTempo();
   });
  }
  applyNextTempo();
 }
 function setTransportAudioMode(value){
  transportAudioMode=Metronome.mode(value);transportMuted=transportAudioMode!=='sound';
  if(controller&&controller.midiBuffer&&controller.midiBuffer.setVolumes)controller.midiBuffer.setVolumes();
  if(drone){if(transportMuted)drone.stop();else if(controller&&controller.isStarted&&config.droneEnabled)drone.start();}
  refreshTransport(false);
 }
 function setTransportMute(value){setTransportAudioMode(value?'silent':'sound');}
 function follow(event){
  if(!alive()||!event)return;
  lastSoundEvent=event;
  if(Number.isFinite(event.milliseconds))transportPosition=event.milliseconds;
  if(miniMixer)miniMixer.updateEvent(event);
  clearFollow();
  if(visual!==audioVisual){
   event=visibleEvent(event.milliseconds);
   if(!event)return;
  }
  // A shared song may have a chord overview mounted but hidden while ABC
  // notation is selected. Route the cue to the *visible* layer, not merely to
  // whichever widget happens to exist in memory.
  var activeKind=unifiedViews?selectedView().kind:(chordOverview?'lyrics':'notation');
  if(activeKind==='pdf'){refreshTransport(false);return;}
  if(activeKind==='notation'&&fields['abc-active-verse']==='yes'&&!renderPending){
   var model=performanceModel(),at=model&&model.ok?PerformanceTimeline.atTime(model,transportPosition):null;
   var verse=Math.max(0,(at&&at.occurrence||1)-1);
   if(activeVerse!==verse){
    activeVerse=verse;
    projectScore();
    if(event.seek&&lastSoundEvent&&!controller.isStarted)follow(lastSoundEvent);
    return;
   }
  }
  if(condensed){
   var targetNote=condensed.locate(event,!followEnabled&&!event.seek);
   if(!targetNote){refreshTransport(false);return;}
   event=Object.assign({},event,{elements:[[targetNote]]});
  }else if(pager&&activeKind==='notation')pager.onEvent(event);
  if(chordOverview&&(activeKind==='lyrics'||activeKind==='chords'||activeKind==='bass'||activeKind==='grips')){
   var target=chordOverview.follow(event);
   if(textFollower)textFollower.follow(target,event);
   refreshTransport(false);return;
  }
  (event.elements||[]).forEach(function(group){(Array.isArray(group)?group:[group]).forEach(function(node){
   // ABCJS events can include non-note SVG elements. In the follow camera,
   // never add a highlight class to rectangles/overlays or hidden voices.
   if(viewport){
    var noteGroup=node&&node.closest&&node.closest('.abcjs-note');
    if(!noteGroup||!noteGroup.classList.contains('abcjs-v'+(Math.max(1,Number(options.followVoice)||1)-1)))return;
    node=noteGroup;
   }
   if(node&&node.classList&&!activeNotes.includes(node)){node.classList.add('huwabc-playing-note');activeNotes.push(node);}
  });});
  var visible=activeNotes.filter(function(node){return !node.getBoundingClientRect||node.getBoundingClientRect().height>0;});
  if(!visible.length&&event.startChar!==null&&event.startChar!==undefined){
   visible=Array.prototype.slice.call(paper.querySelectorAll('[data-huwabc-tab-source="'+Number(event.startChar)+'"]')).filter(function(node){return node.getBoundingClientRect().height>0;});
   visible.forEach(function(node){node.classList.add('huwabc-playing-note');activeNotes.push(node);});
  }
  var note=viewport?viewport.follow(event):visible[0],svg=note&&note.ownerSVGElement;
  if(!condensed&&noteFollower&&note)noteFollower.follow(note,event);
  refreshTransport(false);
  if(!svg||!svg.getScreenCTM||!svg.createSVGPoint||!note.getBoundingClientRect)return;
  var rect=note.getBoundingClientRect(),staff=note.closest&&note.closest('.huwabc-tabs-only,.abcjs-staff-wrapper'),staffRect=staff?staff.getBoundingClientRect():rect;if(condensed&&(!staff||staffRect.height>180))staffRect={top:rect.top-22,bottom:rect.bottom+22};
  var ctm=svg.getScreenCTM();if(!ctm)return;
  var top=svg.createSVGPoint(),bottom=svg.createSVGPoint();top.x=bottom.x=rect.left-4;top.y=staffRect.top-5;bottom.y=staffRect.bottom+5;
  top=top.matrixTransform(ctm.inverse());bottom=bottom.matrixTransform(ctm.inverse());
  cursorLine=doc.createElementNS('http://www.w3.org/2000/svg','line');cursorLine.setAttribute('class','huwabc-minimal-cursor');
  cursorLine.setAttribute('x1',top.x);cursorLine.setAttribute('x2',bottom.x);cursorLine.setAttribute('y1',top.y);cursorLine.setAttribute('y2',bottom.y);svg.appendChild(cursorLine);
 }
 function icon(kind){
  var svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 20 20');svg.setAttribute('width','14');svg.setAttribute('height','14');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','huwabc-minimal-icon huwabc-minimal-'+kind);
  var path=doc.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',kind==='play'?'M5 3v14l11-7z':'M4 3h4v14H4z M12 3h4v14h-4z');path.setAttribute('fill','currentColor');svg.appendChild(path);return svg;
 }
 function labelButton(){
  playButton=controls.querySelector('.abcjs-midi-start');if(!playButton)return;
  playButton.textContent='';playButton.appendChild(icon('play'));playButton.appendChild(icon('pause'));
  playButton.appendChild(make('span','huwabc-minimal-label-play','Afspil'));playButton.appendChild(make('span','huwabc-minimal-label-pause','Pause'));
  playing(false);preparation(preparing||!!(controller&&controller.isPreparing));
  // SynthController always adds a clock even when progress is disabled. Its
  // methods tolerate a missing clock, so remove it rather than show extra UI.
  ['.abcjs-midi-clock','.abcjs-css-warning'].forEach(function(selector){var node=controls.querySelector(selector);if(node&&node.parentNode)node.parentNode.removeChild(node);});
 }
 // Only inline examples opt into a separate mixer icon. Normal readers use
 // their existing transport even when playback is routed through the mixer.
 function mixerVisibility(){
  if(!mixerButton)return;
  var open=!!(miniMixer&&miniMixer.isVisible());
  mixerButton.setAttribute('aria-expanded',String(open));
  var label=I18n.language(options.wiki)==='en'?(open?'Hide mixer':'Open mixer'):(open?'Skjul mixer':'Åbn mixer');
  mixerButton.title=label;mixerButton.setAttribute('aria-label',label);
  if(typeof options.onMixerVisibilityChange==='function')options.onMixerVisibilityChange(open);
 }
 function syncMixerPreview(next){
  var wasDroneEnabled=config.droneEnabled;
  config=Accompaniment.clean(next);
  if(controller&&controller.midiBuffer&&controller.midiBuffer.setVolumes)controller.midiBuffer.setVolumes();
  if(drone){
   if(config.droneEnabled&&(controller&&controller.isStarted||!wasDroneEnabled))drone.start();
   else if(!config.droneEnabled)drone.stop();
   else drone.configure();
  }
 }
 function ensureMiniMixer(){
  if(miniMixer)return miniMixer;
  if(session.release)session.release();
  session.release=releasePanel;
  if(!arrangement.external){
   if(session.preview)api.updateConfig(session.preview);
   else if(restoreMix){
    var saved=options.wiki&&options.wiki.getTiddler(songKey);
    api.updateConfig(saved?Accompaniment.read(saved.fields):restoreMix);
   }
   restoreMix=null;
  }
  miniMixer=FloatingMixer.mount({ABC:ABC,source:source,host:box,wiki:options.wiki,title:options.mixerTitle,
   stateTitle:arrangement.external?arrangement.sourceTitle:undefined,recordingScope:arrangement.external?'source':'work',
   getProjectorSource:function(){return audioVisual&&audioVisual._huwabcPerformedSource||source;},getProjectorFields:function(){
    var root=options.wiki&&options.wiki.getTiddler(options.mixerTitle||canonicalFields.title);
    var rootFields=root&&root.fields||canonicalFields,out=Object.assign({},fields);
    ['repertoire-projector-slides-source','repertoire-projector-slide-sources','repertoire-projector-label'].forEach(function(k){if(rootFields[k]&&!out[k])out[k]=rootFields[k];});
    return out;
   },
   initialTab:chordOverview?'chords':'voices',
   getTransportState:transportState,getPerformanceTimeline:performanceModel,onSeek:seekTransport,onFinishTempo:finishTempo,onTempo:setTransportTempo,onMute:setTransportMute,onAudioMode:setTransportAudioMode,
   onFollow:function(value){
    followEnabled=!!value;if(condensed&&followEnabled&&lastSoundEvent)follow(lastSoundEvent);
    if(textFollower)textFollower.setEnabled(followEnabled);
    if(noteFollower)noteFollower.setEnabled(followEnabled);
    if(pager&&pager.setFollowEnabled)pager.setFollowEnabled(followEnabled);
    refreshTransport(false);
   },
   getInstrumentViews:arrangement.external?undefined:options.getInstrumentViews,onInstrumentViewChange:arrangement.external?undefined:options.onInstrumentViewChange,onEditScore:arrangement.external?undefined:options.onEditScore,
   getScoreView:arrangement.external?undefined:options.getScoreView,cycleScoreView:!arrangement.external&&options.cycleScoreView&&function(key){
    require('$:/plugins/huwiki/abc/mixer-visibility.js').prepareRedraw(controller,longestRenderMs);
    options.cycleScoreView(key);
   },groupingSource:arrangement.external?undefined:options.groupingSource,
   onChordNavigate:function(chord){
    if(Number.isFinite(chord.milliseconds)){seekTransport(chord.milliseconds);return;}
    if(visual===audioVisual)ensureCueData();
    require('$:/plugins/huwiki/abc/chord-navigation.js').jump(chord,audioVisual,controller,pager,function(ms){pendingStart=ms;},visual===audioVisual?null:visibleEvent);
   },anchor:mixerButton,initialFloating:!!(options.floatingMixer&&options.floatingMixer()),initiallyVisible:false,
   onSingAlong:setSingAlong,onVerse:chooseVerse,
   getConfig:function(){return config;},onVisibilityChange:mixerVisibility,
    getEngineMode:function(){return controller?controller.engineMode():session.engineMode||'auto';},
    onEngineChange:function(mode){if(controller){session.engineMode=controller.setEngineMode(mode);}},
   // The notes follow a recording by its bar times, not by the speed of the score.
   onRecordingPosition:function(visit,progress){
    if(!alive()||controller&&controller.isStarted)return;
    var model=performanceModel(),entry=model&&model.ok&&model.entries&&model.entries[visit];if(!entry)return;
    var ms=entry.milliseconds+progress*entry.duration,event=eventAt(ms);
    if(event&&(event!==recordingEvent||!activeNotes.length)){recordingEvent=event;follow(Object.assign({},event,{milliseconds:ms}));}
   },
   onRecordingSyncChanged:function(marks){if(chordOverview&&chordOverview.refreshWords)chordOverview.refreshWords(marks);},
   getLoop:function(){return !!session.loop;},onLoop:function(value){session.loop=!!value;},
   onTogglePlayback:function(){if(controller)controller.play().catch(failure);},
   onTransportState:function(value,video){if(playButton){playButton.classList.toggle('abcjs-pushed',value);playButton.setAttribute('aria-pressed',String(value));playButton.title=(value?'Pause':'Afspil')+(video?' · YouTube':'');}},getPlaying:function(){return !!(controller&&controller.isStarted);},
   onStopPlayback:stopAndReset,
   getPreparing:function(){return preparing||!!(controller&&controller.isPreparing);},
   onStyle:!arrangement.external&&options.onMixerChange?previewMix:null,
   pendingMix:function(){return !!session.before&&!arrangement.external;},
   finishMix:finishMix,
   onPreview:syncMixerPreview,
   onChange:function(next){
    if(session.before&&!arrangement.external){previewMix(next);return;}
    syncMixerPreview(next);
    if(arrangement.external){
     var record=options.wiki&&options.wiki.getTiddler&&options.wiki.getTiddler(arrangement.sourceTitle);
     api.updateConfig(next);
     if(record&&options.wiki.addTiddler)options.wiki.addTiddler(new $tw.Tiddler(record,{'abc-accompaniment':JSON.stringify(Accompaniment.clean(next))}));
    }else if(typeof options.onMixerChange==='function')options.onMixerChange(config);else api.updateConfig(next);
   }
  });
  if(controller&&controller.getAudioState)miniMixer.showEngine(controller.getAudioState());
  mixerVisibility();return miniMixer;
 }
 function installMixerButton(){
  if(!inlineExample||options.compactReader)return;
  if(!playButton||!options.mixerButton||mixerButton)return;
  mixerButton=make('button','huwabc-mini-open');mixerButton.type='button';
  var svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  var path=doc.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d','M4 5h16 M4 12h16 M4 19h16 M9 3v4 M15 10v4 M8 17v4');
  path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.8');
  path.setAttribute('stroke-linecap','round');path.setAttribute('fill','none');svg.appendChild(path);
  mixerButton.appendChild(svg);
  mixerButton.addEventListener('click',function(event){
   event.stopPropagation();
   ensureMiniMixer().toggle({anchor:mixerButton,floating:!!(options.floatingMixer&&options.floatingMixer())});
   if(miniMixer.isVisible())miniMixer.collapse(false);
  });
  playButton.parentNode.insertBefore(mixerButton,playButton.nextSibling);
  mixerVisibility();
 }
 function mountOverview(fields,displayed){
  if(textFollower){followEnabled=textFollower.isEnabled();textFollower.destroy();textFollower=null;}
  if(chordOverview){chordOverview.destroy();chordOverview=null;}
  var kind=selectedView().kind;
  // A staff's written key only affects its engraving. Derive shared charts
  // from the same concert source on initial selection and on redraw.
  if(scoreProjection&&fields['abc-score-views']&&(kind==='bass'||kind==='grips'))
   displayed=Display.presentation(arrangement.source);
  if(kind==='grips'){
   overviewKind='grips';
   var iv=instrumentView.current(),storedCapo=Number(fields['repertoire-capo'])||0;
   chordOverview=ChordGrips.mount(gripHost||paper,{ABC:ABC,source:displayed,soundingShift:SongViews.playbackShift(fields),capo:iv.capo===null?storedCapo:iv.capo,library:options.wiki?GripLibrary.service(options.wiki):null,state:gripState,language:I18n.language(options.wiki),title:options.mixerTitle||fields.title});
   if(options.audio!==false)textFollower=TransportFollow.mount(chordOverview.root,{enabled:followEnabled,onChange:function(value){followEnabled=value;refreshTransport(false);}});
   if(textFollower&&controller&&controller.isStarted)textFollower.setPlaying(true);
   return;
  }
  overviewKind=kind==='lyrics'||kind==='chords'||kind==='bass'?kind:lastTextView||(viewChoices.find(function(v){return v.kind==='lyrics'||v.kind==='chords';})||{}).kind||'chords';
   // The T/Y editor saves corrected words in a sidecar to avoid resetting
   // audio. Reopening the tiddler must use those saved marks, not the older
   // song-source snapshot.
  var recordingState=require('$:/plugins/huwiki/abc/mini-recording.js').recording(options.wiki,arrangement.external?arrangement.sourceTitle:options.mixerTitle||fields.title||'');
  if(arrangement.external&&recordingState.workTitle!==arrangement.sourceTitle)recordingState={sync:[],order:[],lyrics:[]};
   var overviewFields=Object.assign({},fields,{
    'repertoire-audio-sync':JSON.stringify(recordingState.sync),
    'repertoire-audio-order':JSON.stringify(recordingState.order),
    // Use the very same resolved transcript as the recording minimixer.
    // A score tiddler may contain stale or separate draft lyrics.
    'repertoire-audio-lyrics':JSON.stringify(recordingState.lyrics)
   });
   // Unsynced lyric drafts may live in their own ordinary editable tiddler.
   // That linked tiddler is authoritative over any older JSON field copy.
   var draftTitle=String(fields['repertoire-lyrics-draft-source']||'').trim();
   if(draftTitle&&options.wiki&&options.wiki.getTiddlerText){
    var draftText=options.wiki.getTiddlerText(draftTitle,'');
    if(draftText)overviewFields['repertoire-lyrics-draft']=JSON.stringify(draftText.split(/\r?\n/).map(function(x){return x.trim();}).filter(Boolean));
   }
   if(unifiedViews&&(overviewFields['abc-chord-lyrics']==='above'||overviewFields['abc-chord-lyrics']==='chords-above'))overviewFields['abc-chord-lyrics']=overviewKind==='chords'?'above':'chords-above';
   chordOverview=ChordOverview.mount(paper,{ABC:ABC,source:displayed,fields:overviewFields,visualTranspose:chartShift(),barsPerLine:fields['abc-bars-per-line'],viewMode:unifiedViews?'lyrics':selectedSongView(),bassOnly:overviewKind==='bass',keyLabel:chartKey(displayed),sharedTransport:options.audio!==false,
    onWordTap:function(line,word){
     var mixer=ensureMiniMixer();if(!mixer)return false;
     if(!mixer.isVisible())mixer.show();
     return !!(mixer.tapRecordingWord&&mixer.tapRecordingWord(line,word));
    }});
   // Free transcripts need recorded/edited anchors before they can follow ABC.
   // Annotation lyrics and chord charts already share exact source positions.
   if(options.audio!==false&&(chordOverview.model.annotationMode||!chordOverview.root.querySelector('.huwabc-song-lyrics')))
    textFollower=TransportFollow.mount(chordOverview.root,{enabled:followEnabled,onChange:function(value){followEnabled=value;refreshTransport(false);}});
   if(textFollower&&controller&&controller.isStarted&&!pdfSelected())textFollower.setPlaying(true);
 }
 var commonMixKeys=['enabled','melodyVolume','bassVolume','chordVolume','drumVolume','metronomeVolume','droneVolume','reverb','backingModes','metronome','metronomeSound','metronomeAccent'];
 function changeArrangement(next){
  var old=arrangement,wasMixerOpen=!!(miniMixer&&miniMixer.isVisible()),previous=Accompaniment.clean(config);
  if(old){arrangementMixes[old.sourceTitle]=previous;arrangementWarps[old.sourceTitle]=controller&&controller.warp||100;}
  stopAndReset();lastSoundEvent=null;hitTimeline=null;viewTimeline=null;scoreProjection=null;
  transportModel=null;transportTimings=null;transportSource=null;transportTempo=0;beatModel=null;beatTimeline=null;
  releasePanel();
  arrangement=next;fields=next.fields;source=next.source;showOverview=hasOverview();
  box.classList.toggle('huwabc-chord-overview-player',showOverview);
  var nextMix=Accompaniment.clean(arrangementMixes[next.sourceTitle]||Accompaniment.read(fields));
  commonMixKeys.forEach(function(key){
   if(key==='enabled'&&(fields['abc-default-accompaniment']==='yes'||old&&old.fields['abc-default-accompaniment']==='yes'))return;
   nextMix[key]=previous[key];
  });
  fields=Object.assign({},fields,{'abc-source':source,'abc-accompaniment':JSON.stringify(nextMix)});config=nextMix;
  pendingArrangementWarp=arrangementWarps[next.sourceTitle]||100;
  arrangementNotice=next.error?'':'Versionen er skiftet. Afspil starter fra begyndelsen.';
  if(next.error){
   ++updateRevision;renderPending=false;
   if(textFollower){textFollower.destroy();textFollower=null;}
   if(chordOverview){chordOverview.destroy();chordOverview=null;}
   visual=null;audioVisual=null;api.visual=null;paper.textContent='';
   if(controller){controller.visualObj=null;controller.disable(true);}
   show(next.error,true);refreshTransport(true);
  }else{show(arrangementNotice,false);updateActive(fields,source,{score:true});}
  if(typeof options.onArrangementChange==='function')options.onArrangementChange(next);
  if(wasMixerOpen&&!next.error)ensureMiniMixer().show();
 }
 function refreshArrangement(){
  var next=resolveArrangement(selectedView()),heardTempo=!next.error&&next.sourceTitle===arrangement.sourceTitle&&onlyTempo(next.source,scoreProjection);
  if(heardTempo){arrangement=next;keepPlaying(next.fields,next.source,heardTempo);return;}
  if(next.signature!==arrangement.signature||next.error!==arrangement.error){changeArrangement(next);paintSongView(selectedView());return;}
  var plan=RefreshPolicy.plan(arrangement.fields,next.fields);arrangement=next;
  if(plan.score||plan.audio||plan.live||plan.pages||plan.controls)updateActive(next.fields,next.source,plan);
  else fields=Object.assign({},next.fields,{'abc-source':source,'abc-accompaniment':JSON.stringify(config)});
 }
 function applySongView(id){
  if(!unifiedViews){if(!chordOverview||!chordOverview.setView)return false;localSongView=id;chordOverview.setView(id);return true;}
  var choice=viewChoices.find(function(v){return v.id===id;});if(!choice)return false;
  localSongView=choice.id;if(choice.kind==='lyrics'||choice.kind==='chords')lastTextView=choice.kind;
  if(options.onScoreChoice&&options.onScoreChoice(choice))return true;
  var next=resolveArrangement(choice);
  if(next.signature!==arrangement.signature||next.error!==arrangement.error)changeArrangement(next);
  return paintSongView(choice);
 }
 var condensed=null;
 var activeVerse=0;
 function printAllVerses(context){
  var printFields=Object.assign({},fields,SheetLayout.printFields(fields),{fitCompactPrint:fields['abc-print-fit-one-page']});
  var staging=make('div',''),target=make('div','huwabc-score');
  staging.style.cssText='position:fixed;left:-10000px;top:0;width:800px;visibility:hidden;pointer-events:none';
  staging.setAttribute('aria-hidden','true');
  staging.appendChild(target);doc.body.appendChild(staging);
  var printPager;
  try{
   var score=engrave(target,printFields,source,true).tune;
   printPager=PageView.mount(target,{wiki:options.wiki,title:fields.title,instrumentView:instrumentView,audio:false});
   printPager.layout(score,printFields);
   return printPager.openPrintPreview(JazzFont.css(),null,context);
  }finally{
   if(printPager)printPager.destroy();
   staging.remove();
  }
 }
 function chartShift(){
  var v=instrumentView.current();
  return selectedView().id==='bass-concert' ? (Number(v.transpose)||0)+(Number(fields['abc-playback-transpose'])||0) : v.semitones;
 }
 function chartKey(displayed){
  var tune=ABC.parseOnly(displayed,{visualTranspose:chartShift()})[0];
  var key=tune&&tune.getKeySignature();
  return key&&key.root?key.root+(key.acc||'')+(key.mode||''):'';
 }
 function printActiveChart(context){
  if(renderPending){
   show('Visningen klargøres stadig. Prøv Udskriv igen om et øjeblik.');
   return true;
  }
  var kind=selectedView().kind,displayed=Display.presentation(source),key=chartKey(displayed);
  if(kind==='grips')return !!(chordOverview&&chordOverview.openPrint&&chordOverview.openPrint());
  var opened=chordOverview&&require('$:/plugins/huwiki/abc/sheet-print.js').open(doc,{
   kind:kind,model:chordOverview.model,title:options.mixerTitle||canonicalFields.title||fields.title,
   key:key,language:I18n.language(options.wiki),context:context
  });
  if(!opened)show('Der er ingen akkorder at udskrive i denne visning.',true);
  return true;
 }
 function paintSongView(choice){
  if(condensed){condensed.destroy();condensed=null;}
  var shell=paper.closest('.huwabc-page-shell');
  if(shell&&shell.dataset.condensedSource){shell.style.cssText=shell.dataset.condensedSource.slice(1);delete shell.dataset.condensedSource;}
  var strophicPeriod=choice.id==='strophic-form'?Number(fields['abc-strophic-systems'])||0:0;
  var formGroups=choice.id==='form-pages'?(fields['abc-form-groups']||'').split(',').map(Number):null;
  var mappedSpec=null;if(choice.id==='mapped-form'){try{mappedSpec=JSON.parse(fields['abc-compact-mapped']||'null');}catch(e){}}
  if((mappedSpec||formGroups||strophicPeriod||fields['abc-condense-verses']==='yes'&&(choice.id==='leadsheet'||choice.id==='verse-pages'||choice.id==='verse-spread'))&&visual){
   condensed=SongViews.makeCondensed(box,ABC,Display.presentation(source),!mappedSpec&&!formGroups&&!strophicPeriod&&choice.id!=='leadsheet',instrumentView,options.wiki,fields.title,options.onPageState,choice.id==='verse-spread',function(){
    if(controller&&controller.isStarted&&followEnabled){followEnabled=false;refreshTransport(false);}
   },strophicPeriod,formGroups,mappedSpec);
   if(condensed&&shell){
    shell.dataset.condensedSource='1'+shell.style.cssText;
    shell.style.cssText+=';position:absolute!important;left:-100000px!important;width:800px!important;visibility:hidden!important;pointer-events:none!important;';
   }
  }
  if(showOverview&&!renderPending&&!arrangement.error&&choice.kind!=='pdf'&&choice.kind!=='notation'&&(!chordOverview||overviewKind!==choice.kind))mountOverview(fields,Display.presentation(source));
  if(chordOverview)chordOverview.root.hidden=choice.kind==='notation';
  Array.prototype.forEach.call(paper.children,function(child){if(!chordOverview||child!==chordOverview.root){var hidden=showOverview&&choice.kind!=='notation';child.classList.toggle('huwabc-chord-overview-source',hidden);if(hidden)child.setAttribute('aria-hidden','true');else child.removeAttribute('aria-hidden');}});
  var asPdf=choice.kind==='pdf',asGrips=choice.kind==='grips';
  if(gripHost)gripHost.hidden=!asGrips;
  if(shell){shell.classList.toggle('huwabc-grips-score-shell--background',asGrips);shell.inert=asGrips;}
  paper.classList.toggle('huwabc-song-paper--background',asPdf||asGrips);paper.setAttribute('aria-hidden',String(asPdf||asGrips));paper.inert=asPdf||asGrips;
  if(pdfHost){
   pdfHost.hidden=!asPdf;
   if(asPdf&&pdfChoice!==choice.id){
    if(pdfView){pdfStates[pdfChoice]=pdfView.info();pdfView.destroy();pdfView=null;}
    pdfChoice=choice.id;
    pdfView=SongViews.pdf(pdfHost,{wiki:options.wiki,choice:choice,title:fields.title,page:pdfStates[pdfChoice]&&pdfStates[pdfChoice].page,onState:function(info){if(options.onPageState)options.onPageState(info);}});
   }
  }
  if(viewSelect)viewSelect.value=choice.id;
  if(keyStatus){keyStatus.textContent=(fields['abc-condense-verses']==='yes'&&visual&&choice.kind==='notation'&&instrumentView.notationStatus(options.wiki,visual._huwabcConcertKey,visual.getKeySignature()))||SongViews.keyStatus(source,fields,choice);keyStatus.hidden=!keyStatus.textContent;}
  if(api&&condensed&&!asGrips){api.pager=condensed;api.openPrintPreview=condensed.openPrintPreview;}else if(api){api.pager=asGrips&&!options.compactReader?null:asPdf?pdfView:pager;if(asPdf&&pdfView)api.openPrintPreview=pdfView.openPrintPreview;else if(choice.kind==='bass'||choice.kind==='lyrics'||choice.kind==='chords'||choice.kind==='grips')api.openPrintPreview=printActiveChart;
   else if(fields['abc-active-verse']==='yes'&&choice.kind==='notation')api.openPrintPreview=printAllVerses;else delete api.openPrintPreview;}
  if(textFollower)textFollower.setPlaying(!asPdf&&!!(controller&&controller.isStarted));
  if(!asPdf&&lastSoundEvent&&controller&&controller.isStarted)follow(lastSoundEvent);else if(condensed&&lastSoundEvent)condensed.locate(lastSoundEvent);
  refreshTransport(false);return true;
 }
 function engrave(target,fields,source,printing){
  var tabView=Tabs.view(fields,instrumentView),tabConfig=tabView.config,tabEnabled=tabView.enabled,displayed=Display.presentation(source);
  var tabOptions=Tabs.options(ABC,displayed,tabEnabled,tabConfig),layout=fields['abc-layout']||'standard';
  var chordStyle=fields['abc-chords-style']||(options.wiki&&options.wiki.getTiddlerText?options.wiki.getTiddlerText('$:/config/huwiki/abc/chords-style','jazz'):'jazz');
  var jazzChords=chordStyle!=='standard',useJazz=fields['abc-font']==='petaluma';
  if(!printing)box.classList.toggle('huwabc-jazz-font',useJazz);
  // Respect explicit bars-per-line in chord charts as well as ordinary notation.
  var results=JazzFont.render(ABC,useJazz,function(){return ABC.renderAbc(target,displayed,TransposedLayout.options(ABC,printing?target:box,displayed,Object.assign({
   visualTranspose:instrumentView.current().semitones,tablature:tabOptions.options,responsive:'resize',staffwidth:printing?720/SheetLayout.noteScale(fields):720,scale:printing?SheetLayout.noteScale(fields):layout==='kompakt'?.88:1,jazzchords:jazzChords,
   format:JazzFont.formatFonts(useJazz,{stretchlast:true,gchordfont:useJazz?'PetalumaScript 20':jazzChords?'Helvetica 18 bold':'Helvetica 16'}),
   oneSvgPerLine:printing||!!pager||!!viewport||showOverview,expandToWidest:true,add_classes:true,selectTypes:options.audio===false?false:undefined,selectionColor:'currentColor',clickListener:printing||options.audio===false||seekOnClick?undefined:noteClicked,
   wrap:{minSpacing:1.5,maxSpacing:2.8,preferredMeasuresPerLine:viewport?Math.max(2,Math.min(4,Number(options.followMeasures)||3)):layout==='jazz'?4:3},
   afterParsing:function(tune){
    SheetLayout.prepare(tune,fields,displayed);
    if(printing&&fields['abc-print-fit-one-page']==='yes'){
     (tune.lines||[]).forEach(function(line){
      if(!line.staff||line.staff.length<2)return;
      // Hide a staff only when it contains exclusively layout spacers.
      var sounded=line.staff.filter(function(staff){
       return staff.voices.some(function(voice){return voice.some(function(event){
        return event.el_type==='note'&&(!event.rest||!['invisible','spacer'].includes(event.rest.type));
       });});
      });
      if(sounded.length===1){
       line.staff=[Object.assign({},sounded[0])];
       ['brace','bracket','connectBarLines'].forEach(function(key){delete line.staff[0][key];});
      }
     });
    }
    if(!printing&&fields['abc-active-verse']==='yes'){
     (tune.lines||[]).forEach(function(line){
      (line.staff||[]).forEach(function(staff){
       staff.voices.forEach(function(voice){
        voice.forEach(function(note){
         if(note.lyric&&note.lyric.length>1)note.lyric=[note.lyric[activeVerse]||note.lyric[0]];
        });
       });
      });
     });
    }
    tune.formatting=tune.formatting||{};tune.formatting.staffsep=tabConfig.rhythm?145:printing?fields.fitCompactPrint==='yes'?12:24:90;if(printing&&!tabConfig.rhythm)tune.formatting.sysstaffsep=fields.fitCompactPrint==='yes'?12:24;if(tabConfig.rhythm)tune.formatting.sysstaffsep=120;
    Tabs.notation.project(ABC,tune,tabConfig,tabEnabled);
    if(tabOptions.options.length)tune.tablatures=ABC.parseOnly(displayed,{visualTranspose:instrumentView.current().semitones,tablature:tabOptions.options})[0].tablatures;
    if(!printing&&options.showTitle!==true){
     // Header/footer prose is presentation. Keep tempo, in-staff lyrics,
     // voice labels and every musical event unchanged.
     ['title','subtitle','composer','author','origin','rhythm','book','source','notes','history','transcription','unalignedWords','discography','url'].forEach(function(key){if(tune.metaText)delete tune.metaText[key];});
     (tune.lines||[]).forEach(function(line){if(line.subtitle!==undefined)delete line.subtitle;});
    }
   }
  },printing&&fields.fitCompactPrint==='yes'?{paddingtop:6,paddingbottom:4,minPadding:fields['abc-print-bars-per-line']==='source'?0:4}:{},!printing&&viewport&&!(options.followChordsOnly&&fields["abc-bars-per-line"])?{}:SheetLayout.options(ABC,displayed,fields))));});
  if(!results||!results[0])throw new Error('Kunne ikke danne noder. Kontrollér ABC-teksten.');
  var tune=results[0];
  tune._huwabcPerformedSource=displayed;
  tune._huwabcConcertKey=ABC.parseOnly(source)[0].getKeySignature();
  var warning=tabOptions.options.length?Tabs.finish(tune,tabConfig):'';
  if(!printing&&tabOptions.options.length&&fields['abc-show-notes']==='no')Tabs.only(target,tune);
  if(tabOptions.options.length)Tabs.rhythm(target,tune,tabConfig);
  return {tune:tune,displayed:displayed,warning:warning||tabOptions.message};
 }
 function render(fields,source){
  var started=Date.now();
  if(textFollower){followEnabled=textFollower.isEnabled();textFollower.destroy();textFollower=null;}
  if(chordOverview){chordOverview.destroy();chordOverview=null;}
  var engraving=engrave(paper,fields,source,false);
  visual=engraving.tune;
  var displayed=engraving.displayed,warning=engraving.warning;
  if(pager)pager.layout(visual,fields);
  if(viewport)viewport.layout();
  if(showOverview&&(!unifiedViews||selectedView().kind!=='notation'&&selectedView().kind!=='pdf')){
   // ABCJS may put its score SVGs inside positioned wrapper DIVs. Hiding only
   // paper > svg leaves those wrappers' full page height in the document flow.
   // Retain the original elements for timing/audio while removing *all* their
   // layout boxes before mounting the complete chord chart.
   Array.prototype.forEach.call(paper.children,function(node){
    node.classList.add('huwabc-chord-overview-source');
    node.setAttribute('aria-hidden','true');
   });
   mountOverview(fields,displayed);
  }
  if(unifiedViews)applySongView(selectedSongView());
  if(visual.warnings&&visual.warnings.length)show('ABCJS: '+visual.warnings.slice(0,2).join(' · '),true);
  else if(warning)show(warning,true);
  longestRenderMs=Math.max(longestRenderMs,Date.now()-started);
 }
 function visibleEvent(milliseconds){
  return viewTimeline?viewTimeline(milliseconds,controller&&controller.currentTempo||undefined):null;
 }
 function projectScore(){
  var restore=ViewportAnchor.capture(paper,visual,shortcutHost);
  clearFollow();cueDataReady=false;viewTimeline=null;
  try{
   if(scoreProjection&&!scoreProjection.source){
    visual=null;paper.textContent='';
    if(pager)pager.layout({lines:[]},scoreProjection.fields);
    paper.appendChild(make('p','huwabc-empty-score',I18n.language(options.wiki)==='en'?'All parts are hidden.':'Alle stemmer er skjult.'));
   }else{
    render(scoreProjection?scoreProjection.fields:fields,scoreProjection?scoreProjection.source:source);
   }
   viewTimeline=require('$:/plugins/huwiki/abc/mixer-visibility.js').timeline(audioVisual,visual);
   api.visual=visual;
  }finally{restore(visual);}
  if(controller&&controller.isStarted&&lastSoundEvent)follow(lastSoundEvent);
 }
 function attachAudio(instrumentsOnly,styleChange){
  if(!controller||!audioVisual)return;
  var resumeStyle=styleChange&&controller.isStarted;
  if(instrumentsOnly||styleChange)controller.invalidateInstruments();
  else {stopAndReset();controller.visualObj=null;controller.disable(true);}
  cueDataReady=false;
  try{
   var arranged=arrange();
   transportModel=null;transportTimings=null;if(!instrumentsOnly&&!styleChange)transportPosition=0;
   if(arranged.message)show(arranged.message,true);else show('');
   if(instrumentsOnly||styleChange){
    refreshTransport(true);
    if(resumeStyle&&alive())controller.play().catch(failure);
    return;
   }
   var soundfont=options.wiki&&options.wiki.getTiddlerText?options.wiki.getTiddlerText('$:/config/huwiki/abc/soundfont','https://paulrosen.github.io/midi-js-soundfonts/abcjs/').trim():'https://paulrosen.github.io/midi-js-soundfonts/abcjs/';
   var currentTune=audioVisual;
   var attached=controller.setTune(audioVisual,false,{soundFontUrl:soundfont,swing:ScoreView.swingValue(fields,options.swing)});
   if(pendingArrangementWarp!==null){var warp=pendingArrangementWarp;pendingArrangementWarp=null;controller.setWarp(warp).catch(failure);}
   attached.then(function(){
    if(alive()&&audioVisual===currentTune){if(miniMixer)miniMixer.update(config,source);refreshTransport(true);}
   }).catch(failure);
  }catch(error){failure(error);}
 }
 function updateActive(nextFields,nextSource,plan){
  if(session.preview&&!arrangement.external&&nextFields)nextFields=Object.assign({},nextFields,{'abc-accompaniment':JSON.stringify(session.preview)});
  var previousStyle=Accompaniment.read(fields).style;
  fields=nextFields||fields;source=String(nextSource===undefined?source:nextSource);config=Accompaniment.read(fields);plan=plan||{};
  if(miniMixer)miniMixer.update(config,plan.score?undefined:source);
  if(plan.score){
   scoreProjection=plan.projection||null;
   var revision=++updateRevision;stopAndReset();activeVerse=0;renderPending=true;if(playButton)playButton.disabled=true;refreshTransport(false);
   var ready=fields['abc-font']==='petaluma'?JazzFont.ready(doc):Promise.resolve();
   ready.then(function(){
    if(!alive()||revision!==updateRevision)return;
    var restore=ViewportAnchor.capture(paper,visual,shortcutHost);
    try{cueDataReady=false;var heard=Tempo.parse(Tempo.header(renderedSource)).rate;render(fields,source);api.visual=audioVisual=visual;renderPending=false;
     // A new tempo in the score replaces the one turned up in the mixer.
     writtenTempo=null;if(pendingArrangementWarp===null&&controller&&heard!==Tempo.parse(Tempo.header(source)).rate)pendingArrangementWarp=100;renderedSource=source;if(playButton)playButton.disabled=false;attachAudio();if(scoreProjection)projectScore();}
    catch(error){visual=null;audioVisual=null;transportModel=null;transportTimings=null;api.visual=null;renderPending=false;if(controller){controller.visualObj=null;controller.disable(true);}refreshTransport(true);show('Nodefejl: '+error.message,true);}
    finally{restore(visual);}
   }).catch(failure);
  }else if(plan.audio&&!renderPending){attachAudio(plan.instruments,previousStyle!==config.style);}
  else if(plan.pages&&pager&&visual){pager.layout(visual,fields);}
  else if(plan.live){if(controller&&controller.midiBuffer)controller.midiBuffer.setVolumes();if(drone)drone.configure();}
 }
 function update(nextFields,nextSource,plan){
  canonicalFields=nextFields||canonicalFields;canonicalSource=String(nextSource===undefined?canonicalSource:nextSource);
  var resolvedTempo=unifiedViews?resolveArrangement(selectedView()):null;
  if(!resolvedTempo||!resolvedTempo.error&&resolvedTempo.sourceTitle===arrangement.sourceTitle){
   var tempoFields=resolvedTempo?resolvedTempo.fields:canonicalFields,tempoSource=resolvedTempo?resolvedTempo.source:canonicalSource,heardTempo=onlyTempo(tempoSource,plan&&plan.projection);
   if(heardTempo){if(resolvedTempo)arrangement=resolvedTempo;if(plan&&plan.projection)scoreProjection=plan.projection;keepPlaying(tempoFields,tempoSource,heardTempo);return;}
  }
  if(unifiedViews){
   viewChoices=SongViews.choices(options.wiki,canonicalFields);
   if(viewSelect){viewSelect.textContent='';viewChoices.forEach(function(choice){var item=make('option','',choice.label);item.value=choice.id;viewSelect.appendChild(item);});viewSelect.value=selectedSongView();}
   var next=resolveArrangement(selectedView());
   if(next.sourceTitle!==arrangement.sourceTitle||next.error!==arrangement.error){changeArrangement(next);paintSongView(selectedView());return;}
   if(next.external){refreshArrangement();return;}
   arrangement=next;showOverview=hasOverview();
  }
  updateActive(unifiedViews?arrangement.fields:canonicalFields,unifiedViews?arrangement.source:canonicalSource,plan);
 }
 // Respect concert/written instrument changes made elsewhere without a toolbar.
 var stopInstrumentObserver=instrumentView.observe(function(){
  if(alive())updateActive(fields,source,{score:true,projection:scoreProjection});
 });
 var api={element:box,acceptsTempo:function(next){return !unifiedViews&&!!onlyTempo(String(next||''),scoreProjection);},pager:pager,controller:null,visual:null,destroy:destroy,update:update,cue:cueHit,cuePage:cuePage,
 setSongView:function(mode){return applySongView(mode);},getSongView:selectedSongView,songViews:function(){return viewChoices.slice();},getPager:function(){return selectedView().kind==='grips'?null:condensed||(pdfSelected()?pdfView:pager);},getArrangement:function(){return Object.assign({},arrangement,{fields:fields,source:source});},refreshArrangement:refreshArrangement,
 setScoreView:function(projection){
  scoreProjection=projection;if(!renderPending)projectScore();
 },refreshScoreView:function(){if(miniMixer&&miniMixer.refreshScoreView)miniMixer.refreshScoreView();},getMiniMixer:function(){return options.audio===false||closed?null:ensureMiniMixer();},openMixer:function(anchor){if(options.audio===false||closed)return false;ensureMiniMixer().show({anchor:anchor,floating:!!(options.floatingMixer&&options.floatingMixer())});return true;},updateConfig:function(next){
  var previous=Accompaniment.read(fields),fresh=Accompaniment.clean(next),live=Accompaniment.liveConfigChange(previous,fresh);config=fresh;
  fields=Object.assign({},fields,{'abc-accompaniment':JSON.stringify(config)});
  arrangementMixes[arrangement.sourceTitle]=config;
  if(miniMixer)miniMixer.update(config);
  if(!live)attachAudio(RefreshPolicy.instrumentChange(previous,fresh),previous.style!==fresh.style);else{if(controller&&controller.midiBuffer)controller.midiBuffer.setVolumes();if(drone)drone.configure();}
  }};
 function destroy(){
  if(closed)return;if(condensed)condensed.destroy();if(pager)pager.destroy();closed=true;
  if(options.wiki&&options.wiki.removeEventListener)options.wiki.removeEventListener('change',songViewChanged);
  if(stopInstrumentObserver)stopInstrumentObserver();
  releasePanel();
  if(pdfView){pdfView.destroy();pdfView=null;}
  if(detachObserver)detachObserver.disconnect();if(locale)locale.destroy();if(controlsLocale)controlsLocale.destroy();
  if(unbindScoreClick)unbindScoreClick();
  if(unbindShortcuts)unbindShortcuts();shortcutHost.removeEventListener('pointerdown',activateByPointer,true);paper.removeEventListener('click',paperClicked);
  if(viewport)viewport.destroy();
  if(textFollower){textFollower.destroy();textFollower=null;}
  if(noteFollower){noteFollower.destroy();noteFollower=null;}
  if(chordOverview){chordOverview.destroy();chordOverview=null;}
  stopDrone();clearCue();clearFollow();
  if(controller){controller._disposed=true;Playback.unregister(controller);controller.destroy();}
  if(controls&&controls.parentNode)controls.parentNode.removeChild(controls);
  if(box.parentNode)box.parentNode.removeChild(box);
 }
 try{
  if(arrangement.error){if(unifiedViews)paintSongView(selectedView());show(arrangement.error,true);}
  else{render(fields,source);api.visual=audioVisual=visual;renderedSource=source;}
 }catch(error){show('Nodefejl: '+error.message,true);if(controls)controls.hidden=true;}
 // Standalone/repertoire node sheets use the sidebar when it is visible.
 // Inline examples still open the mixer only on explicit request.
 if(controls){
  if(!ABC.synth||!ABC.synth.supportsAudio||!ABC.synth.supportsAudio())show('Lydafspilning er ikke tilgængelig i denne browser.',true);
  else try{
   if(audioVisual){var arranged=arrange();
    if(arranged.message)show(arranged.message,true);}
   controller=AudioController.install(new ABC.synth.SynthController(),ABC,{
    wiki:options.wiki,getConfig:audioConfig,isCurrent:alive,beforePlay:useCue,onPreparing:preparation,
    extend:extendSound,
    onLead:function(value){if(!alive())return;if(value)transportPosition=0;if(controller&&controller.midiBuffer)controller.midiBuffer.setVolumes();refreshTransport(false);},
    onJump:function(jump){if(!jump)armedJump='';if(alive())refreshTransport(false);},
    engineMode:session.engineMode,getLoop:function(){return !!session.loop;},
    onStatus:function(value){
     if(!alive()||!value)return;
     reportEngine(value);
     if(value.phase==='loading'){show('Indlæser lyd …');}
     else if(value.phase==='error')failure(new Error(value.details||value.reason||text('Lyden kunne ikke klargøres.')));
     else if(!preparing&&!status.classList.contains('huwabc-error'))show('');
    },
    onError:function(error){if(error&&error.name!=='AbortError')delete session.engine;failure(error);},
    onStop:function(paused){if(!alive())return;playing(false);stopDrone();clearFollow();if(!paused){clearCue();lastSoundEvent=null;}preparation(false);if(!status.classList.contains('huwabc-error'))show('');}
   });
   api.controller=controller;controller._huwabcStopDrone=stopDrone;Playback.register(controller);
   controller.load(controls,{
    onReady:function(){transportModel=null;refreshTransport(true);},
    onBeat:function(beat,total,time){if(total>0){transportPosition=beat/total*time;refreshTransport(false);}},
    onStart:function(){if(!alive())return;arrangementNotice='';Playback.start(controller);playing(true);if(drone&&config.droneEnabled)drone.start();show('');},
    onFinished:function(){if(!alive())return;playing(false);stopDrone();clearFollow();refreshTransport(false);},
    onEvent:follow
   },{displayPlay:true,displayLoop:false,displayRestart:false,displayProgress:false,displayWarp:false});
   labelButton();
   installMixerButton();
   controls.addEventListener('click',function(event){
    if(!options.mixerButton||!event.target.closest('.abcjs-midi-start'))return;
    event.preventDefault();event.stopImmediatePropagation();
    var mixer=ensureMiniMixer();if(!mixer.isVisible())mixer.show(Object.assign({anchor:playButton},options.floatingMixer?{floating:!!options.floatingMixer()}:{}));mixer.togglePlayback();
   },true);
   var soundfont=options.wiki&&options.wiki.getTiddlerText?options.wiki.getTiddlerText('$:/config/huwiki/abc/soundfont','https://paulrosen.github.io/midi-js-soundfonts/abcjs/').trim():'https://paulrosen.github.io/midi-js-soundfonts/abcjs/';
   if(audioVisual)controller.setTune(audioVisual,false,{soundFontUrl:soundfont,swing:ScoreView.swingValue(fields,options.swing)}).catch(failure);
   else controller.disable(true);
   box.setAttribute('tabindex','0');box.setAttribute('aria-label',text('Musikafspiller'));
   if(seekOnClick)unbindScoreClick=ScoreClick.bind(paper,playAtClick);
   else paper.addEventListener('click',paperClicked);
   unbindShortcuts=Shortcuts.register(shortcutHost,{
    Space:function(){if(!alive()||!playButton)return false;playButton.click();return true;},
    Home:stopAndReset,
    Stand:function(){if(options.onDesk)return options.onDesk();if(!pager)return false;pager.setDesk(!pager.isDesk());return true;},
    PageDown:function(){if(selectedView().kind==='grips')return false;return condensed?condensed.next():pdfSelected()&&pdfView?pdfView.next():pager?pager.navigate(1):false;},PageUp:function(){if(selectedView().kind==='grips')return false;return condensed?condensed.previous():pdfSelected()&&pdfView?pdfView.previous():pager?pager.navigate(-1):false;},
    ArrowRight:function(){if(selectedView().kind==='grips')return false;return condensed?condensed.next():pdfSelected()&&pdfView?pdfView.next():pager?pager.navigate(1):false;},ArrowLeft:function(){if(selectedView().kind==='grips')return false;return condensed?condensed.previous():pdfSelected()&&pdfView?pdfView.previous():pager?pager.navigate(-1):false;},
    Escape:function(){if(options.isDesk&&options.isDesk()){options.onDesk();return true;}if(pager&&pager.isDesk()){pager.setDesk(false);return true;}return stopAndReset();}
   },{ownsTarget:function(target){return !!(miniMixer&&miniMixer.element.contains(target));}});
   shortcutHost.addEventListener('pointerdown',activateByPointer,true);
  }catch(error){failure(error);}
 }
 locale=I18n.observe(box,options.wiki);
 if(externalControls)controlsLocale=I18n.observe(controls,options.wiki);
 if(typeof MutationObserver==='function'&&doc.documentElement){
  detachObserver=new MutationObserver(function(){if(!alive())destroy();});
  detachObserver.observe(doc.documentElement,{childList:true,subtree:true});
 }
 // Opening a score in a visible TiddlyWiki sidebar should show its mixer
 // immediately. No song autoplay and no overlay on a narrow/hidden sidebar.
 // The user can still detach or fold the panel after the score is open.
 if(!session.release&&visual&&options.audio!==false&&options.sidebarMixer&&
    FloatingMixer.sidebarAvailable&&FloatingMixer.sidebarAvailable(doc,options.wiki)){
  ensureMiniMixer().show();
 }
 return api;
};
})();
