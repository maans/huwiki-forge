/*\
title: $:/plugins/huwiki/abc/floating-mixer.js
type: application/javascript
module-type: library
\*/
(function () {
  'use strict';
  var Routing = require('$:/plugins/huwiki/abc/voice-routing.js');
  var VoiceControls = require('$:/plugins/huwiki/abc/voice-controls.js');
  var Accompaniment = require('$:/plugins/huwiki/abc/accompaniment.js');
  var ChordChart = require('$:/plugins/huwiki/abc/chord-chart.js');
  var PlaybackFeedback = require('$:/plugins/huwiki/abc/playback-feedback.js');
  var MiniYoutube = require('$:/plugins/huwiki/abc/mini-youtube.js');
  var MiniRecording = require('$:/plugins/huwiki/abc/mini-recording.js');
  var TransportControls = require('$:/plugins/huwiki/abc/transport-controls.js');
  var PerformanceTimeline = require('$:/plugins/huwiki/abc/performance-timeline.js');
  var Projector = require('$:/plugins/huwiki/abc/projector.js');
  var positions = new WeakMap();
  var mixerSerial = 0;
  // All paths share a 24px view box. Eye states differ in shape as well as colour.
  var eyePath = 'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z';
  var iconPaths = {
    voices:'M9 17V5l11-2v12 M9 9l11-2 M9 17c0 1.7-1.7 3.2-3.7 3.2-1.6 0-2.6-.9-2.4-2.2.2-1.5 1.8-2.8 3.7-2.8 1.4 0 2.4.7 2.4 1.8z M20 15c0 1.7-1.7 3.2-3.7 3.2-1.6 0-2.6-.9-2.4-2.2.2-1.5 1.8-2.8 3.7-2.8 1.4 0 2.4.7 2.4 1.8z',
    accompaniment:'M5 3l12 4 M19 2L8 7 M3 11c0-1.7 4-3 9-3s9 1.3 9 3-4 3-9 3-9-1.3-9-3z M3 11v6c0 1.7 4 3 9 3s9-1.3 9-3v-6 M6 13l3 6 3-5 3 5 3-6',
    chords:'M12 6c-1.2-1.3-2.5-1.7-4-1.7C4 4.3 2 7.6 2 12s2 7.7 6 7.7c1.7 0 3-.6 4-1.9 M15 5h7l-5 8',
    notation:eyePath,
    projector:'M3 3h18v13H3z M12 16v5 M7 21h10 M6 7h12 M6 11h9',
    youtube:'M6 5h12q4 0 4 4v6q0 4-4 4H6q-4 0-4-4V9q0-4 4-4z M10 9l5 3-5 3z',
    recording:'M5 8v8 M9 4v16 M13 9v6 M17 6v12 M21 10v4',
    detach:'M13 4h7v7 M20 4l-9 9 M10 5H5v14h14v-5',
    normal:eyePath,
    solo:'M2 7V3h4 M18 3h4v4 M22 17v4h-4 M6 21H2v-4 M4 12s3-4.5 8-4.5 8 4.5 8 4.5-3 4.5-8 4.5S4 12 4 12z M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
    hidden:'M3 3l18 18 M9.5 6.4A11 11 0 0 1 12 6c6 0 10 6 10 6a22 22 0 0 1-3.2 3.6 M6 7.8A22 22 0 0 0 2 12s4 6 10 6a13 13 0 0 0 4.3-.8'
  };
  function icon(doc,kind) {
    var ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg'),path=doc.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
    path.setAttribute('d',iconPaths[kind]);svg.appendChild(path);return svg;
  }


  // Compatibility for older wikis with orchestra-prefixed source titles.
  // Shared library pieces use their own titles; other separators stay whole.
  function displayMusicTitle(wiki,fullTitle) {
    var full=String(fullTitle||""),separator=" · ",at=full.indexOf(separator);
    if(at<1)return full;
    var orchestra=full.slice(0,at),song=full.slice(at+separator.length);
    if(!song||!wiki||typeof wiki.getTiddler!=="function")return full;
    var orchestraRecord=wiki.getTiddler("Repertoire/Orkestre/"+encodeURIComponent(orchestra));
    if(orchestraRecord&&orchestraRecord.fields&&orchestraRecord.fields["repertoire-kind"]==="orchestra")return song;
    var score=wiki.getTiddler(full),tags=score&&(score.fields&&score.fields.tags||score.tags)||[];
    if(typeof tags==="string"){
      // Serialized demo tiddlers have space-separated tags; the live wiki uses arrays.
      tags=tags.split(/\s+/);
    }
    return Array.isArray(tags)&&tags.indexOf(orchestra)>=0&&tags.indexOf(orchestra+"Track")>=0?song:full;
  }

  // Match TiddlyWiki's actual sidebar visibility (not merely its presence
  // in the DOM). Used before building a mixer so an open score can dock
  // immediately instead of briefly covering the notation.
  function sidebarAvailable(doc,wiki){
    if(!doc||!doc.querySelector)return false;
    var sidebar=doc.querySelector('.tc-sidebar-scrollable');
    var wrapper=sidebar&&sidebar.firstElementChild;
    var header=wrapper&&wrapper.querySelector('.tc-sidebar-header');
    var dock=header?wrapper:sidebar;
    if(!dock||!dock.isConnected)return false;
    var state=wiki&&wiki.getTiddlerText&&wiki.getTiddlerText('$:/state/sidebar','yes');
    if(/^(?:no|hide|hidden|closed)$/i.test(String(state)))return false;
    // TiddlyWiki may keep the "show sidebar" button in the DOM even while
    // it is hidden. Only a visibly rendered button indicates a collapsed
    // sidebar. This also handles narrow iPad layouts where the sidebar is
    // offscreen but still has dimensions.
    var win=doc.defaultView,showButton=doc.querySelector('.tc-show-sidebar-btn');
    if(showButton&&win&&win.getComputedStyle){
      var buttonStyle=win.getComputedStyle(showButton),buttonRect=showButton.getBoundingClientRect();
      if(buttonStyle.display!=='none'&&buttonStyle.visibility!=='hidden'&&
         Number(buttonStyle.opacity)!==0&&buttonRect.width>0&&buttonRect.height>0&&
         buttonRect.right>0&&buttonRect.left<win.innerWidth&&
         buttonRect.bottom>0&&buttonRect.top<win.innerHeight)return false;
    }
    var target=header||sidebar,rect=target.getBoundingClientRect();
    var style=win&&win.getComputedStyle?win.getComputedStyle(target):null;
    return !!style&&style.display!=='none'&&style.visibility!=='hidden'&&
      rect.width>0&&rect.height>0&&rect.right>24&&rect.left<win.innerWidth-24&&
      rect.bottom>0&&rect.bottom<win.innerHeight-40;
  }
  function mount(options) {
    options = options || {};
    var doc = options.host && options.host.ownerDocument || document;
    var win = doc.defaultView || window;
    if (!options.host || !options.ABC&&!options.videoOnly) return { update: function () {}, destroy: function () {}, show: function () {}, toggle: function () {} };
    var wiki = options.wiki;
    var isDanish = !wiki || !wiki.getTiddlerText || /da/i.test(wiki.getTiddlerText('$:/language', 'da'));
    function word(da, en) { return isDanish ? da : en; }
    function node(tag, cls, value) { var e = doc.createElement(tag); if (cls) e.className = cls; if (value !== undefined) e.textContent = value; return e; }
    var musicTitle=String(options.stateTitle||options.title||word('Mixer','Mixer'));
    var caption=displayMusicTitle(wiki,String(options.title||musicTitle));
    // Persist layout by the complete source ID, independently of its caption.
    var storeKey='huwabc-mini-mixer-layout-v3-'+musicTitle;
    function safeState() { try { return JSON.parse(win.sessionStorage.getItem(storeKey) || 'null'); } catch (_) { return null; } }
    function saveState() { try { win.sessionStorage.setItem(storeKey, JSON.stringify({floating:floating,x:x,y:y,collapsed:collapsed,height:manualHeight})); } catch (_) {} }
    var initial = safeState() || positions.get(doc) || {};
    var manualHeight=Number.isFinite(initial.height)?initial.height:null,resizeDrag=null;
    // Opening a new score prefers the visible sidebar, even if a different
    // tiddler was detached earlier. Retain its last floating coordinates,
    // but do not remember the detached state across tiddler openings.
    // Explicit initialFloating (e.g. fullscreen/desk) still takes priority.
    var manuallyDetached=!!options.initialFloating;
    var floating=manuallyDetached;
    var floatingAnchor=options.anchor||null;
    var overlap=doc.querySelectorAll('.huwabc-mini-mixer--floating').length;
    var x = Number.isFinite(initial.x) ? initial.x : 100+overlap*26;
    var y = Number.isFinite(initial.y) ? initial.y : 105+overlap*26;
    var collapsed=true,skipTitleClick=false,currentlyPlaying=false,currentlyPreparing=false,activeChord=-1;
    var visibleRequested = options.initiallyVisible !== false;
    var closed = false, dragging = null, voices = [], rows = [], backingRows = [],chordNodes=[];
    var chart={chords:[],measures:[],noteTimes:{}};
    var performanceGrid=null,performanceRows=[],activePerformance=-1;
    var current = Accompaniment.clean(options.getConfig && options.getConfig());
    var sidebar = doc.querySelector('.tc-sidebar-scrollable');
    var wrapper = sidebar && sidebar.firstElementChild;
    var dockHeader = wrapper && wrapper.querySelector('.tc-sidebar-header');
    var dock = dockHeader ? wrapper : sidebar;
    var canDock = !!dock;
    if (!canDock) floating = true; // Published static pages have no TiddlyWiki sidebar.
    var selectedTab = 'voices',projectorMediaMode='',inlineHost=null;
    var recordingInfo=typeof MiniRecording.recording==='function'?MiniRecording.recording(wiki,musicTitle):null;
    if(options.recordingScope==='source'&&recordingInfo&&recordingInfo.workTitle!==musicTitle)recordingInfo=null;
    var recording=null;
    try{var repertoire=require('$:/plugins/huwiki/repertoire/model.js');if(typeof repertoire.recording==='function')recording=repertoire.recording(wiki,musicTitle);}catch(ignore){/* Standalone ABC has no Repertoire plugin. */}
    var DriveFile=null;try{DriveFile=require('$:/plugins/huwiki/abc/drive-file.js');}catch(ignore){}
    // A file tiddler on Drive plays like any other recording, where TiddlyDock can fetch it.
    var fetchable=!!(recordingInfo&&recordingInfo.file&&DriveFile&&DriveFile.uses&&DriveFile.uses(doc.defaultView,wiki,recordingInfo.file));
    var hasRecording=!!(recordingInfo&&recordingInfo.src&&(fetchable||!recording||recording.kind!=='drive'));
    var driveRecording=!hasRecording&&recording&&recording.kind==='drive'?recording:null;
    var mediaTab=hasRecording||driveRecording?'recording':'youtube';
    var separateYoutube=mediaTab==='recording';
    var ownVideo=hasRecording&&recordingInfo.mediaType==='video',recordingLabel=ownVideo?word('Video','Video'):word('Lydoptagelser','Recordings');
    // The projector tab is a view of the current output, not a change of
    // playback source. Retain the media transport when entering its preview.
    function mediaChoice(){return selectedTab==='projector'?projectorMediaMode:selectedTab;}
    function activeMedia(){return separateYoutube&&mediaChoice()==='youtube'?videoPlayer:youtube;}
    function mediaSelected(){return /^(recording|youtube)$/.test(mediaChoice());}
    function canPlayMedia(){return mediaChoice()==='recording'?!!(hasRecording||driveRecording):!!MiniYoutube.video(wiki,musicTitle).id;}
    var recordingBeatTimeline=null,recordingBeatModel=null;
    var lastRecordingScoreBar=null,latestRecordingSync=recordingInfo?recordingInfo.sync.slice():[];
    function recordingBeat(cursor){
      if(!cursor||!Number.isFinite(cursor.progress)||!Number.isInteger(cursor.visit)||!options.getPerformanceTimeline||!options.ABC)return null;
      var Metronome=require('$:/plugins/huwiki/abc/metronome.js');
      var model=options.getPerformanceTimeline();
      if(model!==recordingBeatTimeline){
        recordingBeatTimeline=model;
        recordingBeatModel=Metronome.build(options.ABC,String(options.getChordSource?options.getChordSource():options.source||''),model);
      }
      var entry=model&&model.entries&&model.entries[cursor.visit],beatEntry=recordingBeatModel&&recordingBeatModel.entries[cursor.visit];
      if(!entry||entry.bar!==cursor.measure||!beatEntry||!beatEntry.available||beatEntry.pickup||Math.abs(beatEntry.musicalDuration-beatEntry.nominalDuration)>0.00001)return null;
      return Metronome.atTime(recordingBeatModel,entry.milliseconds+Math.min(.999999,cursor.progress)*entry.duration,!!(youtube&&youtube.isPlaying()));
    }
    function recordingTime(seconds,measure,cursor){
      if(!hasRecording)return;
      if(transport&&transport.setMediaBeat)transport.setMediaBeat(mediaChoice()==='recording'?recordingBeat(cursor):null);
      if(options.onRecordingPosition&&cursor&&Number.isInteger(cursor.visit)&&youtube&&youtube.isPlaying())options.onRecordingPosition(cursor.visit,Math.min(.999999,cursor.progress));
      var scoreRoot=options.host.closest&&options.host.closest('.huwabc-score,.huwrep-book')||options.host;
      // Display the estimated current spoken/sung word on its own lyric line.
      // Saved downbeat-word corrections take priority exactly at their cue.
      if(recordingInfo.lyrics&&recordingInfo.lyrics.length&&scoreRoot&&scoreRoot.querySelector){
       var current=MiniRecording.wordAtTime&&MiniRecording.wordAtTime(recordingInfo.lyrics,seconds);
       var old=scoreRoot.querySelector('.huwabc-song-word--current');
       if(old){old.classList.remove('huwabc-song-word--current');old.classList.remove('huwabc-song-word--estimated');}
       if(current){
        var pins=MiniRecording.downbeatWordAnchors?MiniRecording.downbeatWordAnchors(latestRecordingSync,recordingInfo.lyrics):[];
        var pin=null;
        pins.forEach(function(a){if(a.lyricLine===current.line&&a.word&&
          Math.abs(a.time-seconds)<.36&&(!pin||Math.abs(a.time-seconds)<Math.abs(pin.time-seconds)))pin=a;});
        var targetWord=pin?pin.lyricWord:current.word;
        var at=scoreRoot.querySelector('.huwabc-song-lyrics-line[data-lyric-line="'+current.line+'"] .huwabc-song-word[data-word-index="'+targetWord+'"]');
        if(at){at.classList.add('huwabc-song-word--current');
         if(!pin||!pin.confirmed)at.classList.add('huwabc-song-word--estimated');}
       }
      }
      function clear(root,selector){
        if(!root||!root.querySelectorAll)return;
        Array.prototype.forEach.call(root.querySelectorAll(selector),function(cell){
          cell.classList.remove('huwabc-recording-follow','huwabc-recording-estimated');
          cell.style.removeProperty('--huwabc-playhead');
          var chip=cell.querySelector('.huwabc-recording-beat-cursor');
          if(chip)chip.remove();
        });
      }
      function follow(cell){
        if(!cell)return;
        cell.classList.add('huwabc-recording-follow');
        if(!cursor)return;
        cell.classList.toggle('huwabc-recording-estimated',!!cursor.estimated);
        cell.style.setProperty('--huwabc-playhead',String(cursor.progress));
        var chip=cell.querySelector('.huwabc-recording-beat-cursor');
        if(!chip){
          chip=node('span','huwabc-recording-beat-cursor');
          chip.setAttribute('aria-hidden','true');
          cell.appendChild(chip);
        }
        chip.textContent=String(cursor.beat)+'/'+String(cursor.beats)+(cursor.occurrence>1?' · '+cursor.occurrence+'. gang':'');
        chip.title=barText(measure,writtenPickup())+' · slag '+cursor.beat+' af '+cursor.beats+
          (cursor.estimated?' · beregnet':' · markeret');
      }
      clear(scoreRoot,'.huwabc-chord-overview-bar.huwabc-recording-follow');
      clear(chordList,'.huwabc-mini-mixer-chordbar.huwabc-recording-follow');
      lastRecordingScoreBar=measure;
      if(measure===null)return;
      if(scoreRoot&&scoreRoot.querySelectorAll)Array.prototype.forEach.call(
        scoreRoot.querySelectorAll('.huwabc-chord-overview-bar[data-bar="'+measure+'"]'),follow);
      follow(chordList.querySelector('.huwabc-mini-mixer-chordbar[data-bar="'+measure+'"]'));
      var target=chart.measures.find(function(bar){return bar.number===measure;});
      if(target&&target.chords&&target.chords[0])updateEvent({musicalTime:target.chords[0].time+0.00001});
    }

    var panel = node('section','huwabc-mini-mixer');
    panel.setAttribute('role','region');
    panel.setAttribute('aria-label',word('Minimixer','Mini mixer'));
    var header = node('div','huwabc-mini-mixer-header');
    var title = node('button','huwabc-mini-mixer-title',caption);title.type='button';
    var syncBadge=node('span','huwabc-mini-mixer-sync-badge','');
    syncBadge.hidden=true;
    syncBadge.setAttribute('aria-live','polite');
    title.title=word('Fold mixer sammen eller ud','Collapse or expand mixer');
    title.setAttribute('aria-label',caption+' · '+title.title);
    var count = node('span','huwabc-mini-mixer-count');
    var tools = node('div','huwabc-mini-mixer-tools');
    var play=node('button','huwabc-mini-mixer-play');play.type='button';
    var playSymbol=node('span','huwabc-mini-mixer-play-symbol','▶');play.appendChild(playSymbol);
    play.title=word('Afspil','Play');play.setAttribute('aria-label',play.title);
    // Beside the play button: whether the music starts again when it ends.
    var loop=node('button','huwabc-mini-mixer-loop'),looping=false;loop.type='button';
    loop.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/></svg>';
    var toggleDock = node('button','huwabc-mini-mixer-detach');toggleDock.type = 'button';
    var close = node('button','huwabc-mini-mixer-close','×');close.type = 'button';
    close.title = word('Skjul mixeren','Close mixer');close.setAttribute('aria-label',close.title);
    var reorderGrip=node("button","gw-mixer-grip","↕");reorderGrip.type="button";reorderGrip.hidden=true;
    header.appendChild(reorderGrip);header.appendChild(title);header.appendChild(count);header.appendChild(syncBadge);header.appendChild(tools);
    tools.appendChild(toggleDock);tools.appendChild(close);tools.appendChild(loop);tools.appendChild(play);panel.appendChild(header);
    // Transport remains outside the independently scrolling mixer tabs and
    // keeps its position when the song sheet underneath is scrolled.
    var transport=typeof options.getTransportState==='function'?TransportControls.mount(panel,{
      language:isDanish?'da':'en',getState:options.getTransportState,onSeek:options.onSeek,onTempo:options.onTempo,onFinishTempo:options.onFinishTempo,onMute:options.onMute,onAudioMode:options.onAudioMode,onFollow:options.onFollow
    }):null;
    // Sing-along: the two things a leader needs while people are singing.
    var verseRow=null,verseLabel=null,verseButtons={};
    if(typeof options.onVerse==='function'){
      verseRow=node('div','huwabc-mini-mixer-verses');verseRow.hidden=true;verseRow.setAttribute('role','group');verseRow.setAttribute('aria-label',word('Fællessang','Sing-along'));
      verseLabel=node('span','huwabc-mini-mixer-verse');verseLabel.setAttribute('role','status');verseRow.appendChild(verseLabel);
      [['again',word('Ét vers til','Once more'),word('Verset spilles én gang til, når det er slut','Play this verse again when it ends')],
       ['finish',word('Slut efter verset','End after verse'),word('Sangen slutter efter dette vers','The song ends after this verse')]].forEach(function(spec){
        var button=node('button','huwabc-mini-mixer-verse-button',spec[1]);button.type='button';button.title=spec[2];
        button.addEventListener('click',function(){options.onVerse(spec[0]);});verseRow.appendChild(button);verseButtons[spec[0]]=button;
      });
      panel.appendChild(verseRow);
    }
    function updateVerses(state){
      if(!verseRow)return;
      var sing=state&&state.sing,shown=!!(sing&&sing.on&&sing.ready&&sing.playing);
      if(verseRow.hidden===shown)verseRow.hidden=!shown;
      if(!shown)return;
      var text=sing.lead?word('Forspil','Introduction'):sing.rounds>1?word('Vers ','Verse ')+(sing.round+1)+word(' af ',' of ')+sing.rounds:'';
      if(verseLabel.textContent!==text)verseLabel.textContent=text;
      verseButtons.again.setAttribute('aria-pressed',String(sing.armed==='again'));
      verseButtons.finish.setAttribute('aria-pressed',String(sing.armed==='finish'));
      verseButtons.again.disabled=sing.lead;
      verseButtons.finish.disabled=sing.lead||sing.round>=sing.rounds-1;
    }
    var content=node('div','huwabc-mini-mixer-content');panel.appendChild(content);
    // Touch-sized bottom grip; native CSS resize is not reliable on iPad.
    var resizeGrip=node('div','huwabc-mini-mixer-resize');
    resizeGrip.setAttribute('role','separator');resizeGrip.setAttribute('aria-orientation','horizontal');resizeGrip.tabIndex=0;
    resizeGrip.setAttribute('aria-label',word('Træk for at ændre mixerens højde','Drag to resize mixer height'));
    resizeGrip.title=word('Træk op eller ned','Drag up or down');
    resizeGrip.style.cssText='flex:0 0 18px;display:flex;align-items:center;justify-content:center;touch-action:none;cursor:ns-resize;user-select:none;-webkit-user-select:none;border-top:1px solid #d6e5dc';
    var resizeMark=node('span');resizeMark.style.cssText='width:36px;height:4px;border-radius:4px;background:#769a8a;pointer-events:none';resizeGrip.appendChild(resizeMark);
    panel.appendChild(resizeGrip);
    function heightLimit(){
      var rect=panel.getBoundingClientRect(),bottom=win.visualViewport?win.visualViewport.height+win.visualViewport.offsetTop:win.innerHeight;
      // A docked panel can extend within its scrollable sidebar. Detached
      // windows remain wholly on screen.
      var top=floating?Math.max(0,rect.top):0;
      return Math.max(100,Math.floor(bottom-top-8));
    }
    function applyHeight(){
      resizeGrip.hidden=collapsed;
      resizeGrip.style.display=collapsed?'none':'flex';
      if(collapsed){panel.style.height='';return;}
      if(manualHeight!==null){
        var limit=heightLimit(),minimum=Math.min(240,limit);
        panel.style.maxHeight=limit+'px';
        var value=Math.max(minimum,Math.min(limit,manualHeight));
        panel.style.height=value+'px';
        resizeGrip.setAttribute('aria-valuemin',String(minimum));resizeGrip.setAttribute('aria-valuemax',String(limit));resizeGrip.setAttribute('aria-valuenow',String(Math.round(value)));
      }else panel.style.height='';
    }
    function resizeMove(e){
      if(!resizeDrag||e.pointerId!==resizeDrag.id)return;
      e.preventDefault();e.stopPropagation();
      manualHeight=Math.max(100,Math.min(heightLimit(),resizeDrag.height+e.clientY-resizeDrag.y));
      applyHeight();
      if(!floating&&sidebar&&e.clientY>win.innerHeight-35)sidebar.scrollTop+=32;
    }
    function endResize(e){
      if(!resizeDrag||e&&e.pointerId!==resizeDrag.id)return;
      resizeDrag=null;doc.removeEventListener('pointermove',resizeMove,true);doc.removeEventListener('pointerup',endResize,true);doc.removeEventListener('pointercancel',endResize,true);
      saveState();
    }
    resizeGrip.addEventListener('pointerdown',function(e){
      if(collapsed||e.button!==0&&e.pointerType==='mouse')return;
      e.preventDefault();e.stopPropagation();
      resizeDrag={id:e.pointerId,y:e.clientY,height:panel.getBoundingClientRect().height};
      try{resizeGrip.setPointerCapture(e.pointerId);}catch(ignore){}
      doc.addEventListener('pointermove',resizeMove,true);doc.addEventListener('pointerup',endResize,true);doc.addEventListener('pointercancel',endResize,true);
    });
    resizeGrip.addEventListener('keydown',function(e){
      if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();e.stopPropagation();
      manualHeight=e.key==='Home'?null:e.key==='End'?heightLimit():Math.max(100,Math.min(heightLimit(),panel.getBoundingClientRect().height+(e.key==='ArrowDown'?32:-32)));
      if(manualHeight===null)panel.style.maxHeight='';
      applyHeight();saveState();
    });
    var tabbar = node('div','huwabc-mini-mixer-tabs');tabbar.setAttribute('role','tablist');
    var hasNotation=typeof options.getInstrumentViews==='function'&&typeof options.onInstrumentViewChange==='function';
    var tabNames=['voices','accompaniment','chords'].concat(hasNotation?['notation']:[]).concat(['projector',mediaTab],separateYoutube?['youtube']:[]),tabId='huwabc-mini-'+(++mixerSerial)+'-';
    var tabLabels=[word('Stemmer','Voices'),word('Akkompagnement','Accompaniment'),word('C7 · Akkorder','C7 · Chords')].concat(hasNotation?[word('Instrumentvisning','Instrument notation')]:[]).concat([word('Projektor','Projector'),separateYoutube?recordingLabel:'YouTube'],separateYoutube?['YouTube']:[]);
    var tabs=tabNames.map(function(name,index){
      var tab=node('button','huwabc-mini-mixer-tab');tab.type='button';tab.id=tabId+name;
      tab.title=tabLabels[index];tab.setAttribute('aria-label',tab.title);tab.setAttribute('role','tab');
      tab.setAttribute('aria-controls',tab.id+'-panel');tab.appendChild(icon(doc,name));tabbar.appendChild(tab);
      tab.addEventListener('click',function(){chooseTab(name);});
      tab.addEventListener('keydown',function(event){
        var target={ArrowLeft:(index+tabNames.length-1)%tabNames.length,ArrowRight:(index+1)%tabNames.length,Home:0,End:tabNames.length-1}[event.key];
        if(target===undefined)return;
        event.preventDefault();tabs[target].focus();chooseTab(tabNames[target]);
      });
      return tab;
    });
    content.appendChild(tabbar);
    var list = node('div','huwabc-mini-mixer-list');list.setAttribute('role','tabpanel');content.appendChild(list);
    var backingList = node('div','huwabc-mini-mixer-list huwabc-mini-mixer-backing');backingList.setAttribute('role','tabpanel');content.appendChild(backingList);
    var chordList=node('div','huwabc-mini-mixer-chordlist');chordList.setAttribute('role','tabpanel');content.appendChild(chordList);
    var notationList=hasNotation?node('div','huwabc-mini-mixer-notation'):null;
    if(notationList){notationList.setAttribute('role','tabpanel');content.appendChild(notationList);}
    var projectorList=node('div','huwabc-mini-mixer-projector');projectorList.setAttribute('role','tabpanel');content.appendChild(projectorList);
    var youtubeList=node('div','huwabc-mini-mixer-youtube');youtubeList.setAttribute('role','tabpanel');youtubeList.style.cssText='padding:8px;max-width:100%;overflow:auto';content.appendChild(youtubeList);
    var videoList=separateYoutube?node('div','huwabc-mini-mixer-youtube'):null;
    if(videoList){videoList.setAttribute('role','tabpanel');content.appendChild(videoList);}
    [list,backingList,chordList].concat(notationList?[notationList]:[]).concat([projectorList,youtubeList],videoList?[videoList]:[]).forEach(function(section,index){
      section.id=tabs[index].id+'-panel';section.setAttribute('aria-labelledby',tabs[index].id);
    });
    var videoClock=null,videoTimer=null;
    function videoPosition(){
      var player=separateYoutube?videoPlayer:youtube;var pos=player&&player.checkpoint&&player.checkpoint();
      return {available:!!pos,position:pos?Math.round(pos.time*1000):0};
    }
    function syncVideoClock(){
      if(videoTimer!==null){clearInterval(videoTimer);videoTimer=null;}
      videoClock=null;
      if(!closed&&mediaChoice()==='youtube'){
        try{
          var clip=MiniYoutube.video(wiki,musicTitle),fields=wiki.getTiddler(clip.workTitle).fields;
          var cue=JSON.parse(fields['repertoire-youtube-slides']||'null');
          if(cue&&cue.id===clip.id){
            var slides=JSON.parse(fields['repertoire-projector-slides']||wiki.getTiddlerText(fields['repertoire-projector-slides-source'],'')).slides;
            if(slides.length===cue.seconds.length)videoClock={ok:true,duration:cue.end*1000,entries:slides.map(function(sl,i){
              return {bar:sl.bar,occurrence:sl.occurrence||1,milliseconds:cue.seconds[i]*1000};
            })};
          }
        }catch(ignore){}
      }
      if(projector)projector.refresh();
      if(videoClock&&activeMedia().isPlaying())videoTimer=setInterval(function(){
        if(!closed&&videoClock)projector.updateTransport(videoPosition());
      },200);
    }
    var projector=Projector.mount(projectorList,{
      scoreHost:options.host,
      wiki:wiki,ABC:options.ABC,title:options.title||musicTitle,source:options.source,language:isDanish?'da':'en',
      youtubeLogin:function(){return MiniYoutube.loginEnabled?MiniYoutube.loginEnabled(options.host.ownerDocument):true;},
      getVideo:function(){return MiniYoutube.video(wiki,musicTitle);},
      videoPosition:function(){var player=separateYoutube?videoPlayer:youtube;return player&&player.checkpoint?player.checkpoint():null;},
      onYoutubeSource:function(){
        if(selectedTab==='projector'){projectorMediaMode='youtube';syncYoutube();updatePlayback(currentlyPlaying,true);}
      },
      stopLocal:function(){
        if((currentlyPlaying||currentlyPreparing)&&options.onStopPlayback)options.onStopPlayback();
        if(separateYoutube&&youtube&&youtube.isPlaying()){youtube.stop();if(youtubeVisible)youtube.show();}
      },
      getSource:function(){return options.getProjectorSource?options.getProjectorSource():(lastSource===undefined?options.source:lastSource);},
      getFields:function(){return options.getProjectorFields?options.getProjectorFields():(wiki&&wiki.getTiddler&&wiki.getTiddler(musicTitle)||{}).fields||{};},
      seekABC:function(ms){return !videoClock&&!mediaSelected()&&options.onSeek&&options.onSeek(ms);},
      getPerformanceTimeline:function(){return videoClock||(options.getPerformanceTimeline&&options.getPerformanceTimeline());},
      getTransportState:function(){return videoClock?videoPosition():(options.getTransportState?options.getTransportState():{});}
    });
    var youtube=(hasRecording?MiniRecording.mount(youtubeList,{wiki:wiki,title:musicTitle,
      getMeasureCount:function(){return chart.measures.length;},
      getPickup:writtenPickup,
      getBeatsPerMeasure:function(){
        var groups=/^M:\s*\(([\d+ ]+)\)\s*\/\s*\d+/m.exec(String(options.getChordSource?options.getChordSource():options.source||''));
        if(groups)return Math.max(1,Math.min(12,groups[1].split('+').length));
        var meter=/^M:\s*(\d+)\s*\/\s*(\d+)/m.exec(String(options.getChordSource?options.getChordSource():options.source||''));
        return meter?Math.max(1,Math.min(12,Number(meter[1]))):4;
      },
      getPerformanceOrder:function(){
        try{
          if(!options.ABC||!options.source)return [];
          var plan=require('$:/plugins/huwiki/abc/repeat-plan.js').build(options.ABC,
            String(options.getChordSource?options.getChordSource():options.source),{});
          var count=chart.measures.length;
          if(plan&&Array.isArray(plan.order)&&plan.order.length&&
             (!count||plan.written.length===count))return plan.order.map(function(i){return i+1;});
        }catch(error){ /* The manual bar picker remains available when the source has uncertain repeats. */ }
        return [];
      },
      onTime:recordingTime,
      onSyncChanged:function(marks){lastRecordingScoreBar=null;latestRecordingSync=marks.slice();updateSyncBadge();if(options.onRecordingSyncChanged)options.onRecordingSyncChanged(marks);},
      onAlignmentChanged:function(){updateSyncBadge();},
      // The sync-start button controls the complete workflow: start from
      // zero, then expose the score immediately instead of making the
      // musician waste the intro reopening/collapsing controls.
      onSyncStart:function(){setCollapsed(true);},
      onState:function(playing){updatePlayback(playing,true);},
      onPlay:function(){if((currentlyPlaying||currentlyPreparing)&&options.onStopPlayback)options.onStopPlayback();}
    }):driveRecording?mountDriveRecording():mountVideo(youtubeList)),youtubeVisible=false,videoVisible=false;
    var videoPlayer=separateYoutube?mountVideo(videoList):null;
    function mountDriveRecording(){
      var player, url, pending, requested=false, generation=0, failed=false, playAttempt=0, starting=false;
      var audio=elAudio();
      var message=node('p','huwabc-mini-recording-status');
      message.setAttribute('role','status');
      function elAudio(){
        var element=node('audio','huwabc-mini-recording-audio');
        element.controls=true;element.preload='none';element.setAttribute('playsinline','');
        return element;
      }
      function notify(){
        if(mediaChoice()==='recording')updatePlayback(!audio.paused,true);
      }
      ['play','pause','ended'].forEach(function(event){audio.addEventListener(event,notify);});
      audio.addEventListener('play',function(){
        if((currentlyPlaying||currentlyPreparing)&&options.onStopPlayback)options.onStopPlayback();
      });
      function fallback(){
        setCollapsed(false);
        if(!player)player=require('$:/plugins/huwiki/repertoire/recording-player.js').mount(youtubeList,{recording:driveRecording,title:caption});
      }
      function reveal(){
        if(typeof win.tiddlyDockReadAudio!=='function'||failed||audio.parentNode)return;
        youtubeList.appendChild(audio);youtubeList.appendChild(message);
      }
      function start(){
        var attempt=++playAttempt;
        starting=true;
        notify();
        audio.play().then(function(){
          if(attempt!==playAttempt)return;
          starting=false;
          notify();
        },function(){
          if(attempt!==playAttempt)return;
          starting=false;
          message.textContent=word('Tryk Afspil igen for at starte optagelsen.','Press Play again to start the recording.');
          setCollapsed(false);
          notify();
        });
      }
      function toggle(){
        var cached=win.tiddlyDockCachedAudio&&win.tiddlyDockCachedAudio(driveRecording.id);
        if(cached&&failed){
          failed=false;
          if(player){player.destroy();player=null;}
        }
        if(typeof win.tiddlyDockReadAudio!=='function'||failed){fallback();return true;}
        reveal();
        if(starting){stop();return true;}
        if(url){if(audio.paused)start();else audio.pause();return true;}
        if(pending){requested=!requested;notify();return true;}
        if(cached){
          url=win.URL.createObjectURL(cached);audio.src=url;message.textContent='';
          start();
          return true;
        }
        requested=true;
        message.textContent=word('Henter lyd fra Drev …','Loading audio from Drive …');
        var token=generation;
        pending=Promise.resolve().then(function(){return win.tiddlyDockReadAudio(driveRecording.id);}).then(function(blob){
          if(token!==generation)return;
          url=win.URL.createObjectURL(blob);audio.src=url;message.textContent='';
          if(requested&&mediaChoice()==='recording')start();
        }).catch(function(){
          if(token!==generation)return;
          failed=true;message.textContent=word('Direkte lyd er ikke tilgængelig. Brug Drev-afspilleren.','Direct audio is unavailable. Use the Drive player.');
          if(requested&&mediaChoice()==='recording')fallback();
        }).finally(function(){if(token===generation){pending=null;requested=false;notify();}});
        notify();
        return true;
      }
      function stop(){
        requested=false;starting=false;playAttempt++;audio.pause();notify();
        if(player){player.destroy();player=null;}
      }
      return {setLoop:function(value){audio.loop=!!value;},toggle:toggle,show:reveal,hide:stop,refresh:function(){},
        isPreparing:function(){return starting||!!pending&&requested;},
        isPlaying:function(){return !audio.paused&&!audio.ended;},stop:stop,destroy:function(){
          generation++;stop();audio.removeAttribute('src');if(url)win.URL.revokeObjectURL(url);
        }};
    }
    function mountVideo(host){
      return MiniYoutube.mount(host,{wiki:wiki,title:musicTitle,
        ownVideo:ownVideo?{label:word('▶ Vis videoen i wikien','▶ Show the video in the wiki'),show:function(){chooseTab('recording');}}:null,
        onProject:function(clip,time){
          var result=projector.openYoutube(clip,time);
          if(result===true&&(currentlyPlaying||currentlyPreparing)&&options.onStopPlayback)options.onStopPlayback();
          return result;
        },
        onState:function(playing){if(mediaChoice()==='youtube')updatePlayback(playing,true);if(!closed)syncVideoClock();},
        onPlay:function(){if((currentlyPlaying||currentlyPreparing)&&options.onStopPlayback)options.onStopPlayback();}
      });
    }
    function syncYoutube(){
      var want=(hasRecording||mediaSelected()&&mediaChoice()===mediaTab)&&visibleRequested&&!closed;
      if(want!==youtubeVisible){youtubeVisible=want;if(want)youtube.show();else youtube.hide();}
      var wantVideo=videoPlayer&&mediaChoice()==='youtube'&&visibleRequested&&!closed;
      if(videoPlayer&&wantVideo!==videoVisible){videoVisible=wantVideo;if(wantVideo)videoPlayer.show();else videoPlayer.hide();}
    }
    var roomRow=node('label','huwabc-mini-mixer-reverb');
    var roomLabel=word('Rumklang','Reverb');
    roomRow.appendChild(node('span','',roomLabel));
    var roomSlider=node('input','huwabc-mini-mixer-slider');
    roomSlider.type='range';roomSlider.min='0';roomSlider.max='100';roomSlider.step='1';
    roomSlider.setAttribute('aria-label',roomLabel);
    var roomValue=node('output','huwabc-mini-mixer-output');
    roomRow.appendChild(roomSlider);roomRow.appendChild(roomValue);content.appendChild(roomRow);
    roomSlider.addEventListener('input',function(){changeBacking('reverb',Number(roomSlider.value),false);});
    roomSlider.addEventListener('change',function(){changeBacking('reverb',Number(roomSlider.value),true);});
    var info = node('div','huwabc-mini-mixer-info');content.appendChild(info);
     // Minimal chord zoom; controls use the existing footer, not a new toolbar.
     var chordFontConfig='$:/config/huwiki/abc/chord-font-size';
     var chordFontSize=Number(wiki&&wiki.getTiddlerText&&wiki.getTiddlerText(chordFontConfig,'10'))||10;
     var zoomOut=node('button','huwabc-mini-mixer-zoom','−'),zoomIn=node('button','huwabc-mini-mixer-zoom','+');
     zoomOut.type=zoomIn.type='button';
     zoomOut.title=word('Mindre akkorder','Smaller chords');zoomOut.setAttribute('aria-label',zoomOut.title);
     zoomIn.title=word('Større akkorder','Larger chords');zoomIn.setAttribute('aria-label',zoomIn.title);
     function setChordFontSize(value,persist){
       chordFontSize=Math.max(8,Math.min(15,Math.round(Number(value)||10)));
       chordList.style.setProperty('--huwabc-chord-font-size',chordFontSize+'px');
       chordList.style.setProperty('--huwabc-chord-cell-min',Math.round(chordFontSize*9.2)+'px');
       zoomOut.disabled=chordFontSize===8;zoomIn.disabled=chordFontSize===15;
       if(persist&&wiki&&wiki.addTiddler){wiki.addTiddler(new $tw.Tiddler({title:chordFontConfig,text:String(chordFontSize)}));}
       if(activeChord>=0&&selectedTab==='chords')ensureChordVisible(chordNodes[activeChord]);
     }
     zoomOut.addEventListener('click',function(e){e.stopPropagation();setChordFontSize(chordFontSize-1,true);});
     zoomIn.addEventListener('click',function(e){e.stopPropagation();setChordFontSize(chordFontSize+1,true);});
     setChordFontSize(chordFontSize,false);
    function updatePlayback(value,video){
      if(!video&&value&&mediaSelected())chooseTab('voices');
      if(!video)currentlyPlaying=!!value;
      var shown=mediaSelected()?activeMedia().isPlaying():hasRecording&&youtube.isPlaying()||currentlyPlaying;playSymbol.textContent=shown?'⏸':'▶';
      play.title=word(shown?'Pause':'Afspil',shown?'Pause':'Play')+(mediaSelected()?' · '+(mediaChoice()==='recording'?recordingLabel:'YouTube'):'');
      play.setAttribute('aria-label',caption+' · '+play.title);
      play.setAttribute('aria-pressed',String(shown));
      if(options.onTransportState)options.onTransportState(shown,mediaSelected()||hasRecording&&youtube.isPlaying());
      var media=mediaSelected()?activeMedia():null;
      var busy=media?!!(media.isPreparing&&media.isPreparing()):currentlyPreparing;
      PlaybackFeedback.update(play,busy,{language:isDanish?'da':'en',caption:caption});
      if(inlineHost&&inlineHost.showPlaybackState)inlineHost.showPlaybackState(shown,busy);
      if(transport){if(mediaChoice()!=='recording'&&transport.setMediaBeat)transport.setMediaBeat(null);transport.setMediaActive(mediaSelected()||hasRecording&&(options.videoOnly&&selectedTab==='chords'||youtube.isPlaying()));}
    }
    function updatePreparing(value){
      currentlyPreparing=!!value;
      updatePlayback(currentlyPlaying,true);
    }
    function togglePlayback(){
      Array.prototype.forEach.call(doc.querySelectorAll('.huwrep-note-settings[open]'),function(menu){menu.open=false;});
      if(mediaSelected())return activeMedia().toggle();
      if(options.videoOnly&&hasRecording&&selectedTab==='chords')return youtube.toggle();
      if(hasRecording&&youtube.isPlaying())youtube.stop();
      if(options.videoOnly)return false;
      if(typeof options.onTogglePlayback==='function')options.onTogglePlayback();
      return true;
    }
    function toggleNotation(){
      if(mediaSelected()||selectedTab==='chords')chooseTab('voices');
      return togglePlayback();
    }
    play.addEventListener('click',function(e){e.stopPropagation();togglePlayback();});
    function updateLoop(){
      if(options.getLoop)looping=!!options.getLoop();
      var media=mediaSelected()||options.videoOnly?activeMedia():null;
      loop.hidden=media?!media.setLoop:!options.onLoop;
      [youtube,videoPlayer].forEach(function(player){if(player&&player.setLoop)player.setLoop(looping);});
      loop.title=looping?word('Gentag er slået til','Loop is on'):word('Gentag, når musikken slutter','Loop the music');
      loop.setAttribute('aria-label',word('Gentag','Loop')+' · '+caption);loop.setAttribute('aria-pressed',String(looping));
    }
    loop.addEventListener('click',function(e){e.stopPropagation();looping=!looping;if(options.onLoop)options.onLoop(looping);updateLoop();});
    updateLoop();
    updatePlayback(options.getPlaying&&options.getPlaying());
    updatePreparing(options.getPreparing&&options.getPreparing());
    function updateSyncBadge(){
      var armed=!!(hasRecording&&youtube&&youtube.isAligning&&youtube.isAligning());
      syncBadge.hidden=!(armed&&collapsed&&visibleRequested&&!closed);
      if(!syncBadge.hidden){
       syncBadge.textContent='T/Y aktiv · '+(youtube.cues?youtube.cues().length:0);
       syncBadge.title='T og Y registreres, mens mixeren er foldet sammen. Fold ud for at gemme HTML-filen.';
      }
    }
    function setCollapsed(value){
      if(value)closeSoundPicker(false);
      collapsed=!!value;content.hidden=collapsed;count.hidden=collapsed;
      panel.classList.toggle('huwabc-mini-mixer--collapsed',collapsed);
      title.setAttribute('aria-expanded',String(!collapsed));
      title.title=word(collapsed?'Fold mixer ud':'Fold mixer sammen',collapsed?'Expand mixer':'Collapse mixer');
      applyHeight();
      syncYoutube();updateSyncBadge();
      if(floating)clamp();saveState();
    }
    title.addEventListener('click',function(e){
      if(skipTitleClick){skipTitleClick=false;e.preventDefault();return;}
      if(inlineHost&&inlineHost.requestMixerToggle){inlineHost.requestMixerToggle(collapsed);return;}
      setCollapsed(!collapsed);
    });

    function sidebarVisible(){return canDock&&sidebarAvailable(doc,wiki);}

    var lastReportedVisible;
    function isVisible() { return !closed && visibleRequested && (inlineHost&&inlineHost.isConnected || floating || sidebarVisible()); }
    function syncVisibility() {
      panel.hidden = !isVisible();
      syncYoutube();updateSyncBadge();
      if (lastReportedVisible !== !panel.hidden) {
        lastReportedVisible = !panel.hidden;
        if (typeof options.onVisibilityChange === 'function') options.onVisibilityChange(!panel.hidden, floating);
      }
    }
    function clamp() {
      var rect = panel.getBoundingClientRect(), width = rect.width || 330, height = rect.height || 280;
      x = Math.max(4, Math.min(x, Math.max(4, win.innerWidth - Math.min(width,win.innerWidth) - 4)));
      y = Math.max(4, Math.min(y, Math.max(4, win.innerHeight - Math.min(height,win.innerHeight) - 4)));
      panel.style.left = Math.round(x) + 'px';panel.style.top = Math.round(y) + 'px';
    }
    function floatingParent() {
      var native=doc.fullscreenElement||doc.webkitFullscreenElement;
      if(native)return native;
      var anchor=floatingAnchor&&floatingAnchor.closest&&floatingAnchor.closest('.huwabc-fullscreen-surface');
      var own=options.host.closest&&options.host.closest('.huwabc-fullscreen-surface');
      var retained=panel.parentNode&&panel.parentNode.classList&&panel.parentNode.classList.contains('huwabc-fullscreen-surface')?panel.parentNode:null;
      return anchor||own||retained||doc.querySelector('.huwabc-fullscreen-surface')||doc.body;
    }
    function movePanel(parent,before) {
      before=before||null;
      if(before===panel||panel.parentNode===parent&&panel.nextSibling===before)return;
      // An ordinary remove/reinsert reloads an iframe and disconnects its API.
      if(panel.isConnected&&parent.isConnected&&typeof parent.moveBefore==='function'){
        try{parent.moveBefore(panel,before);return;}catch(ignore){}
      }
      var media=activeMedia();var resume=media&&media.checkpoint&&media.checkpoint();
      parent.insertBefore(panel,before);
      if(resume&&media.restoreAfterMove)media.restoreAfterMove(resume);
    }
    function placeFloating() {
      movePanel(floatingParent(),null);
    }
    function onFullscreenChange() {
      if(closed||!floating)return;
      placeFloating();clamp();
    }
    function layout(nextFloating) {
      if(inlineHost&&inlineHost.isConnected&&!nextFloating){
        floating=false;
        panel.classList.remove('huwabc-mini-mixer--floating');
        ['position','left','top','maxHeight','overflow','zIndex'].forEach(function(prop){panel.style[prop]='';});
        movePanel(inlineHost,null);
        toggleDock.hidden=false;
        toggleDock.classList.add('gw-playlist-detach');
        if(!toggleDock.firstElementChild)toggleDock.replaceChildren(icon(doc,'detach'));
        toggleDock.title=word('Frigør mixeren, så den kan flyttes','Detach and move mixer');
        toggleDock.setAttribute('aria-label',toggleDock.title);
        header.title='';
        close.hidden=true;
        applyHeight();syncVisibility();return;
      }
      toggleDock.classList.remove('gw-playlist-detach');
      close.hidden=false;
      floating = !canDock || !!nextFloating || !sidebarVisible();
      panel.classList.toggle('huwabc-mini-mixer--floating',floating);
      if (floating) {
        panel.style.position = 'fixed';panel.style.maxHeight='';panel.style.overflow='';panel.style.zIndex='10100';
        placeFloating();
        clamp();
      } else {
        panel.style.position = '';panel.style.left = '';panel.style.top = '';panel.style.zIndex='';var dockTop=(dockHeader||sidebar).getBoundingClientRect().bottom;panel.style.maxHeight=Math.max(160,win.innerHeight-dockTop-24)+'px';panel.style.overflow='auto';
        if (dockHeader && dockHeader.parentNode === dock) movePanel(dock,dockHeader.nextSibling);
        else movePanel(dock,null);
      }
      toggleDock.hidden = !canDock && !(inlineHost&&inlineHost.isConnected);
      toggleDock.textContent = floating ? word('I sidepanel','Dock') : word('Frigør','Detach');
      toggleDock.title = floating ? word('Sæt mixeren tilbage i sidepanelet','Return mixer to sidebar') : word('Frigør mixeren, så den kan flyttes','Detach and move mixer');
      toggleDock.setAttribute('aria-label',toggleDock.title);
      header.title = floating ? word('Træk her for at flytte mixeren','Drag to move mixer') : '';
      applyHeight();syncVisibility();saveState();
    }
    function positionFromSidebar() {
      var box = panel.getBoundingClientRect();
      x = Math.max(4,Math.min(win.innerWidth-300,box.left||win.innerWidth-330));
      y = Math.max(4,Math.min(win.innerHeight-150,box.top||90));
    }
    function positionFromAnchor(anchor) {
      if (!anchor || !anchor.getBoundingClientRect) return;
      var r = anchor.getBoundingClientRect();
      x = Math.max(4,Math.min(win.innerWidth-335,r.left));
      y = Math.max(4,Math.min(win.innerHeight-330,r.bottom+7));
    }
    function revealDocked(anchor) {
      if(closed||!visibleRequested||floating||inlineHost&&inlineHost.isConnected)return;
      // A tall mixer may extend past the viewport *inside* the sidebar;
      // the dock is scrollable and must not undock over the notation.
      // Only a genuinely hidden/sidebar-offscreen state requires fallback.
      if(!sidebarVisible()){
        if(anchor)positionFromAnchor(anchor);else positionFromSidebar();
        layout(true);clamp();
      }
    }
    function show(opts) {
      opts = opts || {};
      if (closed) return;
      if(opts.anchor)floatingAnchor=opts.anchor;
      if (opts.anchor && !visibleRequested && !options.sidebarMixer) positionFromAnchor(opts.anchor);
      visibleRequested = true;
      if(inlineHost&&inlineHost.isConnected){layout(manuallyDetached);return;}
      var immersive=options.host.closest&&options.host.closest('.huwabc-fullscreen-surface');
      if(opts.floating){
        manuallyDetached=true;
        layout(true);
      }else if(!manuallyDetached&&!immersive&&floating&&sidebarVisible()){
        // The sidebar may have become visible after initial rendering.
        layout(false);
      }else if(!floating&&(!sidebarVisible()||immersive))layout(true);
      else syncVisibility();
      // WebKit can finish responsive sidebar layout after the tap. Verify the
      // panel itself, both now and after that layout, rather than its container.
      revealDocked(opts.anchor);
      win.requestAnimationFrame(function(){revealDocked(opts.anchor);});
      if (floating) {placeFloating();clamp();}
    }
    function hide() { if (closed) return;closeSoundPicker(false);visibleRequested = false;syncVisibility(); }
    function toggle(opts) {if (isVisible()) hide();else show(opts);}
    function setDetached(value){
      manuallyDetached=value;
      if(inlineHost&&inlineHost.mixerState)inlineHost.mixerState.mixerDetached=value;
    }
    function detach(){
      if(closed)return;
      if(!floating){
        var box=panel.getBoundingClientRect();
        positionFromSidebar();
        if(inlineHost&&inlineHost.isConnected){x=box.left-box.width-12;y=box.top;}
        else y=12;
      }
      setDetached(true);
      visibleRequested=true;
      layout(true);
    }
    toggleDock.addEventListener('click',function(event){
      event.stopPropagation();
      if(!floating){detach();return;}
      setDetached(false);
      layout(false);
    });
    close.addEventListener('click',function(){setDetached(false);hide();});
    function dockArea(){
      return inlineHost&&inlineHost.isConnected&&inlineHost.closest('.gw-playlist')||sidebar;
    }
    function onDock(e){
      var area=dockArea();if(!area||!e)return false;
      var b=area.getBoundingClientRect();
      return b.width>0&&b.height>0&&e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom;
    }
    header.style.cursor='grab';title.style.cursor='grab';
    function endDrag(e) {
      if (!dragging || e && e.pointerId !== dragging.id) return;
      var moved=dragging.moved;dragging=null;
      var area=dockArea();if(area)area.classList.remove('gw-return-target');
      if(moved&&floating&&e&&e.type==='pointerup'&&onDock(e)){setDetached(false);layout(false);}
      panel.classList.remove('huwabc-mini-mixer--dragging');
      doc.removeEventListener('selectstart',preventDragSelection,true);
      doc.removeEventListener('pointermove',dragMove,true);
      doc.removeEventListener('pointerup',endDrag,true);
      doc.removeEventListener('pointercancel',endDrag,true);
      if(moved){skipTitleClick=true;win.setTimeout(function(){skipTitleClick=false;},100);}
      saveState();
    }
    function dragMove(e) {
      if (!dragging || dragging.id !== e.pointerId) return;
      var dx=e.clientX-dragging.clientX,dy=e.clientY-dragging.clientY;
      if(!dragging.moved){
        if(Math.hypot(dx,dy)<(e.pointerType==='touch'?9:5))return;
        dragging.moved=true;
        var selection=doc.getSelection();if(selection)selection.removeAllRanges();
        if(!floating){
          // An explicit drag detaches the mixer until the musician docks it.
          setDetached(true);
          x=dragging.left;y=dragging.top;layout(true);
        }
        panel.classList.add('huwabc-mini-mixer--dragging');
      }
      var area=dockArea();if(area)area.classList.toggle('gw-return-target',onDock(e));
      x=dragging.left+dx;y=dragging.top+dy;
      clamp();e.preventDefault();
    }
    header.addEventListener('selectstart',function(e){e.preventDefault();});
    function preventDragSelection(e){e.preventDefault();}
    header.style.touchAction='none';
    header.style.userSelect='none';header.style.webkitUserSelect='none';
    title.style.userSelect='none';title.style.webkitUserSelect='none';
    header.addEventListener('pointerdown',function(e){
      if(e.button!==0)return;
      var clicked=e.target.closest&&e.target.closest('button');
      if(e.target!==header&&clicked!==title)return;
      var rect=panel.getBoundingClientRect();
      dragging={id:e.pointerId,left:floating?x:rect.left,top:floating?y:rect.top,
        clientX:e.clientX,clientY:e.clientY,moved:false};
      doc.addEventListener('selectstart',preventDragSelection,true);
      doc.addEventListener('pointermove',dragMove,true);
      doc.addEventListener('pointerup',endDrag,true);
      doc.addEventListener('pointercancel',endDrag,true);
    });
    header.tabIndex = 0;
    header.addEventListener('keydown',function(e){
      if (!floating || ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key)<0) return;
      var delta = e.shiftKey ? 48 : 12;
      if (e.key==='ArrowLeft') x-=delta;
      if (e.key==='ArrowRight') x+=delta;
      if (e.key==='ArrowUp') y-=delta;
      if (e.key==='ArrowDown') y+=delta;
      clamp();saveState();e.preventDefault();
    });
    function notify(next,persist) {
      current = Accompaniment.clean(next);
      refreshControls();
      if (typeof options.onPreview==='function') options.onPreview(current);
      if (persist && typeof options.onChange==='function') options.onChange(current);
    }
    function changeVoice(index,values,persist) {
      var next=Accompaniment.clean(current),key=String(index);
      var item=Object.assign({instrument:'inherit',volume:100,mode:'normal'},next.voiceSettings[key]);
      Object.keys(values).forEach(function(k){item[k]=values[k];});next.voiceSettings[key]=item;
      notify(next,persist);
    }
    function changeBacking(key,value,persist) {
      var next=Accompaniment.clean(current);next[key]=value;notify(next,persist);
    }
    function changeBackingMode(channel,mode,persist) {
      var next=Accompaniment.clean(current);
      next.backingModes[channel]=mode;
      if(channel==='metronome')next.metronome=mode!=='mute';
      else if(channel==='drone')next.droneEnabled=mode!=='mute';
      else if(mode!=='mute')next.enabled=true;
      notify(next,persist);
    }
    var soundPicker=null;
    function sourceProgram(voice){
      var source=options.voiceProgram&&options.voiceProgram(voice);
      return Number.isInteger(source)?source:voice.isPercussion?128:voice.program;
    }
    function effectiveProgram(voice) {
      var v=Routing.clean(current.voiceSettings)[String(voice.index)] || {};
      var program=v.instrument;
      if (program===undefined || program==='inherit') {
        if(options.voiceProgramForMix)return options.voiceProgramForMix(voice,current);
        var src=Routing.bassSource(current.bassSource)==='voice:'+voice.index?'source':current.melodyInstrument;
        program=typeof src==='number'&&!voice.isPercussion?src:sourceProgram(voice);
      }
      return program==='source'?sourceProgram(voice):program;
    }
    function programName(program){
      return program===128?word('Trommesæt','Drum kit'):VoiceControls.programName(options.ABC,program);
    }
    function closeSoundPicker(refocus){
      if(!soundPicker)return;
      var picker=soundPicker;soundPicker=null;
      picker.opener.setAttribute('aria-expanded','false');
      doc.removeEventListener('pointerdown',picker.outside,true);
      picker.releaseScroll();
      picker.select.remove();
      if(refocus&&picker.opener.isConnected)picker.opener.focus({preventScroll:true});
    }
    function programChoices(){
      return Array.from({length:128},function(_,i){return [i,programName(i)];});
    }
    function openSoundPicker(voice,opener){
      var source=sourceProgram(voice),program=effectiveProgram(voice);
      var choices=[['inherit',word('Følg mixeren','Follow mixer')],['source',word('Som noteret','As written')+' · '+programName(source)]].concat(programChoices());
      openPicker(opener,choices,program===128?'source':program,function(selected){
        changeVoice(voice.index,{instrument:selected},true);
      });
    }
    function openBackingPicker(opener,key){
      var config=current;
      if(current.style==='auto'&&(key==='bassInstrument'||key==='chordInstrument')){
        var t=wiki&&wiki.getTiddler&&wiki.getTiddler(musicTitle);
        config=Accompaniment.resolve(current,lastSource,t&&t.fields||{});
      }
      var choices;
      if(key==='droneTimbre'){
        choices=[['tanpura-recorded|sa-pa',word('Akustisk tanpura · Sa–Pa','Acoustic tanpura · Sa–Pa')],['tanpura-recorded|sa-ma',word('Akustisk tanpura · Sa–Ma','Acoustic tanpura · Sa–Ma')],['tanpura-samples|sa',word('Samplemix · Sa','Sample blend · Sa')],['tanpura-samples|sa-pa',word('Samplemix · Sa–Pa','Sample blend · Sa–Pa')],['tanpura-samples|sa-ma',word('Samplemix · Sa–Ma','Sample blend · Sa–Ma')],['shruti',word('Shruti box (syntetisk)','Shruti box (synth)')],['tanpura',word('Tanpura (syntetisk)','Tanpura (synth)')]];
        choices.unshift(['root-picker',word('Stemning · vælg Sa','Tuning · choose Sa')]);
        var selected=config.droneTimbre==='tanpura-recorded'||config.droneTimbre==='tanpura-samples'?config.droneTimbre+'|'+config.droneMode:config.droneTimbre;
        openPicker(opener,choices,selected,function(value){
          if(value==='root-picker'){
            openPicker(opener,Accompaniment.droneRoots,config.droneSa,function(sa){notify(Accompaniment.withBackingSound(current,'droneSa',sa),true);},word('Drone · grundtone','Drone · tonic'));return;
          }
          var parts=String(value).split('|'),next=Accompaniment.clean(current);
          next.droneTimbre=parts[0];if(parts[1])next.droneMode=parts[1];
          notify(next,true);
        });return;
      }
      else if(key==='metronomeSound'){
        var english={wood:'Wood block',click:'Dry click',hihat:'Hi-hat',bell:'Bell',shaker:'Shaker'};
        choices=Object.entries(Accompaniment.metronomeSounds).map(function(entry){return [entry[0],word(entry[1].label,english[entry[0]])];});
      }else if(key==='drumSound'){
        var sounds='Acoustic bass drum|Bass drum|Side stick|Acoustic snare|Hand clap|Electric snare|Low floor tom|Closed hi-hat|High floor tom|Pedal hi-hat|Low tom|Open hi-hat|Low-mid tom|Hi-mid tom|Crash cymbal 1|High tom|Ride cymbal 1|Chinese cymbal|Ride bell|Tambourine|Splash cymbal|Cowbell|Crash cymbal 2|Vibraslap|Ride cymbal 2|High bongo|Low bongo|Mute high conga|Open high conga|Low conga|High timbale|Low timbale|High agogo|Low agogo|Cabasa|Maracas|Short whistle|Long whistle|Short guiro|Long guiro|Claves|High wood block|Low wood block|Mute cuica|Open cuica|Mute triangle|Open triangle'.split('|');
        choices=[['kit',word('Trommesæt','Drum kit')]].concat(sounds.map(function(name,i){return [35+i,name];}));
      }else choices=programChoices();
      openPicker(opener,choices,config[key],function(value){
        notify(Accompaniment.withBackingSound(current,key,value),true);
      });
    }
    var bassFrom=null;
    function bassChoices(){
      return [['style',word('Akkorder og stil','Chords and style')]].concat(voices.filter(function(voice){return !voice.isPercussion&&!voice.silent;}).map(function(voice){
        var name=voice.name&&!/^V:\d+$/.test(voice.name)?voice.name:voices.length>1?word('stemme ','voice ')+(voice.index+1):word('noderne','the score');
        return ['voice:'+voice.index,word('Noteret: ','Notated: ')+name];
      }),[['none',word('Ingen bas','No bass')]]);
    }
    function refreshBassFrom(){
      if(!bassFrom)return;
      var choices=bassChoices();bassFrom.hidden=choices.length<3;if(bassFrom.hidden)return;
      var value=Routing.bassSource(current.bassSource),now=choices.find(function(c){return c[0]===value;})||choices[0];
      var text=word('Bas fra: ','Bass from: ')+now[1]+' ▾';if(bassFrom.textContent!==text)bassFrom.textContent=text;
    }
    function openPicker(opener,choices,value,onSelect,styleTitle){
      if(soundPicker&&soundPicker.opener===opener){closeSoundPicker(true);return;}
      closeSoundPicker(false);
      var menu=node('div','huwabc-mini-sound-picker huwabc-style-menu');
      menu.setAttribute('role','listbox');
      menu.setAttribute('aria-label',styleTitle||word('Instrumentlyd','Instrument sound')+' · '+opener.textContent);
      menu.style.overflowY='auto';
      menu.style.width=Math.min(410,Math.max(235,opener.offsetWidth),win.innerWidth-12)+'px';
      var buttons=choices.map(function(entry){
        var active=String(entry[0])===String(value),button=node('button','',entry[1]);
        button.type='button';button.tabIndex=active?0:-1;button.setAttribute('role','option');
        button.setAttribute('aria-selected',String(active));button.dataset.value=String(entry[0]);
        button.style.cssText='display:block;width:100%;min-height:36px;border:0;border-radius:4px;padding:8px 10px;color:inherit;text-align:left;cursor:pointer;font:inherit;background:'+(active?'#e7f1ea;font-weight:700':'transparent');
        button.addEventListener('click',function(){
          if(!soundPicker||soundPicker.select!==menu)return;
          closeSoundPicker(true);
          if(!active)onSelect(entry[0]);
        });
        menu.appendChild(button);return button;
      });
      function outside(event){if(!menu.contains(event.target)&&!opener.contains(event.target))closeSoundPicker(false);}
      soundPicker={select:menu,opener:opener,outside:outside,releaseScroll:require('$:/plugins/huwiki/abc/popup-behavior.js').bind(menu,{containScroll:true})};
      opener.setAttribute('aria-expanded','true');
      (doc.fullscreenElement||doc.webkitFullscreenElement||doc.body).appendChild(menu);
      var rect=opener.getBoundingClientRect();
      menu.style.maxHeight=Math.max(80,Math.min(win.innerHeight*.46,Math.max(rect.top,win.innerHeight-rect.bottom)-8))+'px';
      menu.style.left=Math.max(4,Math.min(rect.left,win.innerWidth-menu.offsetWidth-4))+'px';
      menu.style.top=Math.max(4,rect.bottom+menu.offsetHeight+4<=win.innerHeight?rect.bottom+2:rect.top-menu.offsetHeight-2)+'px';
      function focus(i){buttons.forEach(function(b,j){b.tabIndex=i===j?0:-1;});buttons[i].focus({preventScroll:true});buttons[i].scrollIntoView({block:'nearest'});}
      menu.addEventListener('keydown',function(event){
        if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeSoundPicker(true);return;}
        var currentIndex=buttons.indexOf(doc.activeElement);
        var index={ArrowUp:(currentIndex+buttons.length-1)%buttons.length,ArrowDown:(currentIndex+1)%buttons.length,Home:0,End:buttons.length-1}[event.key];
        if(!Number.isInteger(index))return;
        event.preventDefault();event.stopPropagation();focus(index);
      });
      menu.addEventListener('focusout',function(event){if(event.relatedTarget&&!menu.contains(event.relatedTarget))closeSoundPicker(false);});
      doc.addEventListener('pointerdown',outside,true);
      focus(Math.max(0,choices.findIndex(function(entry){return String(entry[0])===String(value);})));
    }
    var viewGroups=node('div','huwabc-mini-mixer-view-groups');
    viewGroups.setAttribute('role','group');viewGroups.setAttribute('aria-label',word('Partiturgrupper','Score groups'));
    var viewParts=node('div','huwabc-mini-mixer-view-parts');
    viewParts.setAttribute('role','group');viewParts.setAttribute('aria-label',word('Øvrige partiturstemmer','Other score parts'));
    function createViewButton(labelled) {
      var button=node('button','huwabc-mini-mixer-view');button.type='button';
      if(labelled)button.appendChild(node('span','huwabc-mini-mixer-view-name'));
      button.addEventListener('click',function(){
        options.cycleScoreView(button.dataset.viewKey);
        refreshScoreView();
        panel.querySelectorAll('details.huwabc-staff-groups[open],.huwabc-staff-groups details[open]').forEach(function(menu){menu.open=false;});
      });
      return button;
    }
    function updateViewButton(button,item,modes) {
      var mode=modes[item.key]||'normal',glyph=button.querySelector('svg');
      if(!glyph||button.dataset.viewMode!==mode){
        if(glyph)glyph.remove();
        button.insertBefore(icon(doc,mode),button.firstChild);
      }
      button.dataset.viewKey=item.key;button.dataset.viewMode=mode;
      var outsideView=mode==='normal'&&item.visible===false;
      button.classList.toggle('huwabc-mini-mixer-view--outside',outsideView);
      var name=button.querySelector('.huwabc-mini-mixer-view-name');
      if(name&&name.textContent!==item.label)name.textContent=item.label;
      var currentLabel={normal:word('Normal','Normal'),solo:word('Solo','Solo'),hidden:word('Skjult','Hidden')}[mode];
      var nextLabel={normal:word('Vis kun ','Show only ')+item.label,solo:word('Skjul ','Hide ')+item.label,hidden:word('Gendan normal visning','Restore normal view')}[mode];
      if(outsideView)currentLabel+=word(' (ikke vist)',' (out of view)');
      button.title=item.label+' · '+word('Nodevisning','Score view')+' · '+currentLabel+'. '+nextLabel;
      button.setAttribute('aria-label',button.title);
    }
    function updateViewList(box,items,modes,before) {
      if(!items.length){box.remove();box.textContent='';return;}
      if(!box.parentNode)list.insertBefore(box,before);
      items.forEach(function(item,i){
        var button=box.children[i];
        if(!button){button=createViewButton(true);box.appendChild(button);}
        updateViewButton(button,item,modes);
      });
      while(box.children.length>items.length)box.lastChild.remove();
    }
    function refreshScoreView() {
      var view=options.getScoreView&&options.cycleScoreView&&options.getScoreView();
      var modes=view&&view.modes||{},represented=new Set();
      rows.forEach(function(row){
        var item=view&&view.voices[row.voice.index];
        if(!item){
          if(row.eye){row.eye.remove();row.eye=null;}
          return;
        }
        represented.add(item.key);
        if(!row.eye){row.eye=createViewButton(false);row.actions.appendChild(row.eye);}
        updateViewButton(row.eye,item,modes);
      });
      var firstRow=rows.length?rows[0].row:null;
      var otherParts=(view&&view.parts||[]).filter(function(item){return !represented.has(item.key);});
      updateViewList(viewParts,otherParts,modes,firstRow);
      updateViewList(viewGroups,view&&view.groups||[],modes,viewParts.parentNode?viewParts:firstRow);
    }
    var groupEditor=null, editorGrouping;
    function mountGroupEditor(record) {
      if(groupEditor){groupEditor.destroy();groupEditor=null;}
      editorGrouping=record&&record.fields&&record.fields['abc-staff-groups'];
      if(options.videoOnly||!record||!record.fields||!record.fields['abc-source']||
          (options.host.closest&&options.host.closest('.huwrep-audio-only')))return;
      var grouping=require('$:/plugins/huwiki/abc/staff-groups.js');
      if(typeof grouping.mount!=='function')return;
      groupEditor=grouping.mount(list,{
        wiki:wiki,title:musicTitle,
        source:typeof options.groupingSource==='function'?options.groupingSource():undefined,
        onChange:function(){editorGrouping=wiki.getTiddler(musicTitle).fields['abc-staff-groups'];}
      });
      if(groupEditor)list.insertBefore(groupEditor.element,list.firstChild);
    }
    function rebuild(source) {
      closeSoundPicker(false);
      try {voices=Routing.describe(options.ABC,source||'')||[];} catch (_) {voices=[];}
      // Multi-voice instruments often print their name only on the first staff.
      var partLabels=[];
      if(voices.some(function(voice){return !voice.name||/^V:\d+$/.test(voice.name);})){
        try{require('$:/plugins/huwiki/abc/staff-groups.js').parse(source).units.forEach(function(unit){
          var shared=unit.voices.length>1&&unit.label!==unit.voices.join(' + ')?unit.label:'';
          unit.voices.forEach(function(){partLabels.push(shared);});
        });}catch(ignore){}
      }
      rows=[];list.textContent='';count.textContent=voices.length?'('+voices.length+')':'';
      voices.forEach(function(voice){
        var row=node('div','huwabc-mini-mixer-row');row.dataset.voiceIndex=String(voice.index);
        var label=node('span','huwabc-mini-mixer-name');label.appendChild(node('b','',String(voice.index+1)));
        var editable=!options.canChooseSound||options.canChooseSound(voice);
        var instr=node(editable?'button':'span','huwabc-mini-mixer-instrument');
        var name=options.voiceLabel&&options.voiceLabel(voice)||voice.name;
        var written=name&&!/^V:\d+$/.test(name)?name:partLabels[voice.index];
        // A voice without a name shows the sound that is heard, not the one in the score.
        instr.textContent=written||programName(effectiveProgram(voice));
        if(editable){
          instr.type='button';instr.setAttribute('aria-haspopup','listbox');instr.setAttribute('aria-expanded','false');
          instr.addEventListener('click',function(){openSoundPicker(voice,instr);});
        }
        label.appendChild(instr);row.appendChild(label);
        var sliderWrap=node('div','huwabc-mini-mixer-level');
        var slider=node('input','huwabc-mini-mixer-slider');slider.type='range';slider.min='0';slider.max='100';slider.step='1';
        slider.setAttribute('aria-label',word('Stemme ','Voice ')+(voice.index+1)+' · '+word('lydstyrke','volume'));
        var output=node('output','huwabc-mini-mixer-value');
        slider.addEventListener('input',function(){output.textContent=slider.value+'%';changeVoice(voice.index,{volume:Number(slider.value)},false);});
        slider.addEventListener('change',function(){changeVoice(voice.index,{volume:Number(slider.value)},true);});
        sliderWrap.appendChild(slider);sliderWrap.appendChild(output);row.appendChild(sliderWrap);
        var group=node('div','huwabc-mini-mixer-modes');
        var modeButton=node('button','huwabc-mini-mixer-mode huwabc-mini-mixer-mode--cycle','N ↻');modeButton.type='button';
        modeButton.addEventListener('click',function(){
          var saved=Routing.clean(current.voiceSettings)[String(voice.index)]||{mode:'normal'};
          changeVoice(voice.index,{mode:nextMode(saved.mode)},true);
        });
        group.appendChild(modeButton);
        var actions=node('div','huwabc-mini-mixer-channel-actions');
        actions.appendChild(group);row.appendChild(actions);list.appendChild(row);
        rows.push({voice:voice,written:written,row:row,slider:slider,output:output,instr:instr,modeButton:modeButton,actions:actions});
      });
      mountGroupEditor(wiki&&wiki.getTiddler&&wiki.getTiddler(musicTitle));
      if (!voices.length) list.appendChild(node('p','huwabc-mini-mixer-empty',word('Ingen noterede stemmer','No notated voices')));
      refreshScoreView();
      refreshControls();
    }
    var styleButton,styleLabel,styleCache,mixActions,engineLabel,engineState;
    function showEngine(state){
      if(!state)return;engineState=state;if(!engineLabel)return;
      var names={original:word('Originallyd · samples','Original samples'),fluid:'FluidSynth · SF3',tiny:'TinySynth'};
      var name=names[state.engine]||'';
      engineLabel.textContent=state.phase==='idle'&&state.mode==='auto'?word('Lyd · Automatisk','Sound · Auto'):
       (state.phase==='error'?word('Lydfejl · ','Audio error · '):state.phase==='loading'?word('Henter · ','Loading · '):'')+name;
      if(options.onEngineChange){engineLabel.textContent+=' ▾';engineLabel.title=state.phase==='error'&&state.details?state.details:word('Vælg lydmotor','Choose audio engine');}
    }
    function openEnginePicker(){
      var choices=[['auto',word('Automatisk · samples online','Automatic · samples online')],['original',word('Originallyd · samples','Original samples')],['fluid','FluidSynth · SF3'],['tiny',word('TinySynth · indbygget/offline','TinySynth · built-in/offline')]];
      openPicker(engineLabel,choices,options.getEngineMode?options.getEngineMode():engineState&&engineState.mode||'auto',options.onEngineChange);
    }
    function styleChoiceKey(){return current.style==='swing'?'swing:'+current.feel:current.style;}
    var GROUPS=[['band','Pop og rock · band','Pop and rock · band'],['cajon','Akustisk','Acoustic'],['classic','Klassisk og filmmusik','Classical and film'],['jazz','Jazz og big band','Jazz and big band'],['world','Latin, tango og dans','Latin, tango and dance'],['india','Indien','India'],['simple','Enkle mønstre','Simple patterns']];
    function styleGroupKey(id){
      var own=Accompaniment.grooves&&Accompaniment.grooves[id];
      if(own)return own.kit==='bigband'?'jazz':own.kit||'band';
      if(id==='auto'||id==='custom')return '';
      if(/^india|^in-/.test(id))return 'india';if(/swing|jazz/.test(id))return 'jazz';if(/^(?:pop|calm|waltz|meter-follow|ungrouped)/.test(id))return 'simple';return 'world';
    }
    function styleGroup(id){var key=styleGroupKey(id),found=GROUPS.find(function(g){return g[0]===key;});return found?word(found[1],found[2]):'';}
    function styleInfo(){
      var source=lastSource||options.source||'',baseKey=current.style,key=styleChoiceKey();
      var song=wiki&&wiki.getTiddler&&wiki.getTiddler(musicTitle);
      if(styleCache&&styleCache.key===key&&styleCache.source===source&&styleCache.song===song)return styleCache;
      var presets=Accompaniment.styles,auto=Accompaniment.resolve({style:'auto'},source,song&&song.fields||{}).detectedStyle;
      var ids=Accompaniment.compatibleStyles(source).filter(function(k,i,list){return presets[k]&&list.indexOf(k)===i;});
      if(presets[baseKey]&&ids.indexOf(baseKey)<0)ids.push(baseKey);
      var choices=ids.flatMap(function(id){
        if(id!=='swing')return [[id,presets[id].label]];
        return [['swing:form',word('Jazz · Swing · formstyret','Jazz · Swing · follow form')],['swing:four',word('Jazz · Swing · walkingbas hele vejen','Jazz · Swing · walking bass throughout')],['swing:two',word('Jazz · Swing · 2-feel hele vejen','Jazz · Swing · two-feel throughout')]];
      });
      var order=function(entry){return GROUPS.findIndex(function(g){return g[0]===styleGroupKey(entry[0]);});};
      choices=choices.map(function(entry,i){return [entry,i];}).sort(function(a,b){return order(a[0])-order(b[0])||a[1]-b[1];}).map(function(x){return x[0];});
      var automatic=word('Automatisk','Automatic')+(presets[auto]?' · '+presets[auto].label:'');
      choices.unshift(['auto',automatic]);
      choices.push(['custom',word('Egen blanding','Custom mix')]);
      var label=choices.find(function(item){return item[0]===key;})||choices[0];
      return styleCache={source:source,key:key,song:song,choices:choices,label:label[1]};
    }
    function openStylePicker(){
      if(soundPicker&&soundPicker.opener===styleButton){closeSoundPicker(true);return;}
      closeSoundPicker(false);
      var info=styleInfo(),lastGroup=null,menu=node('div','huwabc-mini-sound-picker huwabc-style-menu');
      menu.setAttribute('role','menu');menu.setAttribute('aria-label',word('Akkompagnementsstil','Accompaniment style'));
      menu.style.overflowY='auto';
      menu.style.width=Math.min(410,Math.max(270,styleButton.parentNode.offsetWidth),win.innerWidth-12)+'px';
      var buttons=info.choices.map(function(entry){
        var active=entry[0]===styleChoiceKey(),button=node('button','',(active?'✓  ':'')+entry[1]);
        button.type='button';button.tabIndex=active?0:-1;button.setAttribute('role','menuitemradio');
        button.setAttribute('aria-checked',String(active));
        button.style.cssText='display:block;width:100%;border:0;border-radius:4px;padding:8px 10px;color:inherit;text-align:left;cursor:pointer;background:'+(active?'#e7f1ea;font-weight:700':'transparent');
        button.addEventListener('click',function(){
          closeSoundPicker(true);
          if(entry[0]!==styleChoiceKey())applyStyle(entry[0]);
        });
        // The list is long. A few headings make it quick to find a way round.
        var group=styleGroup(entry[0]);
        if(group&&group!==lastGroup){var heading=node('div','huwabc-style-group',group);heading.setAttribute('role','presentation');menu.appendChild(heading);}
        lastGroup=group||lastGroup;
        menu.appendChild(button);return button;
      });
      function outside(event){if(!menu.contains(event.target)&&!styleButton.contains(event.target))closeSoundPicker(false);}
      soundPicker={select:menu,opener:styleButton,outside:outside,releaseScroll:require('$:/plugins/huwiki/abc/popup-behavior.js').bind(menu,{containScroll:true})};
      styleButton.setAttribute('aria-expanded','true');
      (doc.fullscreenElement||doc.webkitFullscreenElement||doc.body).appendChild(menu);
      var rect=styleButton.getBoundingClientRect();
      menu.style.maxHeight=Math.min(win.innerHeight*.46,Math.max(rect.top,win.innerHeight-rect.bottom)-8)+'px';
      menu.style.left=Math.max(4,Math.min(rect.left,win.innerWidth-menu.offsetWidth-4))+'px';
      menu.style.top=Math.max(4,rect.bottom+menu.offsetHeight+4<=win.innerHeight?rect.bottom+2:rect.top-menu.offsetHeight-2)+'px';
      function focus(index){buttons.forEach(function(button,i){button.tabIndex=i===index?0:-1;});buttons[index].focus();}
      menu.addEventListener('keydown',function(event){
        if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeSoundPicker(true);return;}
        var currentIndex=buttons.indexOf(doc.activeElement);
        var index={ArrowUp:(currentIndex+buttons.length-1)%buttons.length,ArrowDown:(currentIndex+1)%buttons.length,Home:0,End:buttons.length-1}[event.key];
        if(!Number.isInteger(index))return;
        event.preventDefault();event.stopPropagation();focus(index);
      });
      menu.addEventListener('focusout',function(event){if(event.relatedTarget&&!menu.contains(event.relatedTarget))closeSoundPicker(false);});
      doc.addEventListener('pointerdown',outside,true);
      focus(Math.max(0,info.choices.findIndex(function(entry){return entry[0]===styleChoiceKey();})));
      function applyStyle(key){
        var t=wiki&&wiki.getTiddler&&wiki.getTiddler(musicTitle);
        var swingFeel=key.indexOf('swing:')===0?key.slice(6):null;
        var next=swingFeel&&current.style==='swing'?Accompaniment.clean(current):Accompaniment.withStyle(current,swingFeel?'swing':key,lastSource||options.source,t&&t.fields);
        if(swingFeel)next=Accompaniment.clean(Object.assign({},next,{feel:swingFeel}));
        if(options.onStyle)options.onStyle(next);else notify(next,true);
      }
    }
    function createBacking() {
      var master=node('div','huwabc-mini-mixer-master');
      var masterText=styleButton=node('button','huwabc-style-button');
      masterText.type='button';
      masterText.setAttribute('aria-haspopup','menu');masterText.setAttribute('aria-expanded','false');
      masterText.style.cssText='display:flex;align-items:center;gap:8px;flex:1 1 auto;min-width:0;background:transparent;color:inherit;border:0;text-align:left;padding:3px 1px;cursor:pointer;font:inherit;min-height:32px';
      var stack=node('span');stack.style.cssText='display:flex;flex-direction:column;align-items:stretch;min-width:0;flex:1;text-align:left;line-height:1.3';
      stack.appendChild(node('span','',word('Akkompagnement','Accompaniment')));
      styleLabel=node('span');styleLabel.style.cssText='font-size:12px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#266651';
      stack.appendChild(styleLabel);masterText.appendChild(stack);
      var caret=node('span','','▾');caret.setAttribute('aria-hidden','true');masterText.appendChild(caret);
      masterText.addEventListener('click',openStylePicker);
      masterText.addEventListener('keydown',function(e){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();openStylePicker();}});
      var masterSwitch=node('button','huwabc-mini-mixer-switch');masterSwitch.type='button';
      masterSwitch.addEventListener('click',function(){changeBacking('enabled',!current.enabled,true);});
      master.appendChild(masterText);master.appendChild(masterSwitch);backingList.appendChild(master);
      if(options.onStyle||options.onEngineChange){
        var line=node('div');line.style.cssText='display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:3px 6px;font-size:12px;color:#245447';
        engineLabel=node(options.onEngineChange?'button':'span');engineLabel.style.flex='1';line.appendChild(engineLabel);
        if(options.onEngineChange){
          engineLabel.type='button';engineLabel.style.cssText='flex:1;min-width:0;background:transparent;color:inherit;border:0;text-align:left;padding:6px 0;font:inherit;cursor:pointer';
          engineLabel.title=word('Vælg lydmotor','Choose audio engine');engineLabel.setAttribute('aria-haspopup','listbox');engineLabel.setAttribute('aria-expanded','false');
          engineLabel.addEventListener('click',openEnginePicker);
          engineLabel.addEventListener('keydown',function(e){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();openEnginePicker();}});
        }
        if(engineState)showEngine(engineState);
        if(options.onStyle){mixActions=node('span');line.appendChild(mixActions);
        [false,true].forEach(function(save){
          var action=node('button','',save?word('Gem mix','Save mix'):word('Fortryd','Revert'));
          action.type='button';action.style.cssText='border:1px solid #649788;border-radius:6px;padding:6px 9px;margin-left:4px;cursor:pointer;font-size:13px;'+(save?'background:#206f58;color:white':'background:white;color:#245447');
          action.addEventListener('click',function(){options.finishMix(save);});
          mixActions.appendChild(action);
        });}
        backingList.appendChild(line);
      }
      [['bassVolume','bass','Bas','Bass'],['chordVolume','chords','Akkorder','Chords'],
       ['drumVolume','drums','Slagtøj','Drums'],['metronomeVolume','metronome','Metronom','Metronome'],
       ['droneVolume','drone','Drone','Drone']].forEach(function(spec){
        var key=spec[0],channel=spec[1],row=node('div','huwabc-mini-mixer-backing-row');
        var soundKey={bass:'bassInstrument',chords:'chordInstrument',drums:'drumSound',metronome:'metronomeSound',drone:'droneTimbre'}[channel];
        var label=node('button','huwabc-mini-mixer-backing-name huwabc-mini-mixer-instrument',word(spec[2],spec[3]));
        label.type='button';label.setAttribute('aria-haspopup','listbox');label.setAttribute('aria-expanded','false');
        label.title=word('Skift instrumentlyd','Change instrument sound');
        label.addEventListener('click',function(){openBackingPicker(label,soundKey);});
        var sliderWrap=node('div','huwabc-mini-mixer-level');
        var slider=node('input','huwabc-mini-mixer-slider');slider.type='range';slider.min='0';slider.max='100';slider.step='1';
        slider.setAttribute('aria-label',word(spec[2],spec[3])+' · '+word('lydstyrke','volume'));
        var output=node('output','huwabc-mini-mixer-value');
        slider.addEventListener('input',function(){output.textContent=slider.value+'%';changeBacking(key,Number(slider.value),false);});
        slider.addEventListener('change',function(){changeBacking(key,Number(slider.value),true);});
        sliderWrap.appendChild(slider);sliderWrap.appendChild(output);
        row.appendChild(label);row.appendChild(sliderWrap);
        var group=node('div','huwabc-mini-mixer-modes');
        var modeButton=node('button','huwabc-mini-mixer-mode huwabc-mini-mixer-mode--cycle','N ↻');modeButton.type='button';
        modeButton.addEventListener('click',function(){
          changeBackingMode(channel,nextMode(current.backingModes[channel]),true);
        });
        group.appendChild(modeButton);
        row.appendChild(group);backingList.appendChild(row);
        if(channel==='bass'){
          // Who plays the bass: the style, or a notated voice.
          bassFrom=node('button','huwabc-mini-mixer-bass-from');bassFrom.type='button';bassFrom.hidden=true;
          bassFrom.setAttribute('aria-haspopup','listbox');bassFrom.setAttribute('aria-expanded','false');
          bassFrom.title=word('Vælg, om en noteret stemme skal overtage bassen','Choose whether a notated voice takes over the bass');
          bassFrom.addEventListener('click',function(){
            openPicker(bassFrom,bassChoices(),Routing.bassSource(current.bassSource),function(value){notify(Routing.chooseBass(current,value,voices),true);},word('Bas fra','Bass from'));
          });
          backingList.appendChild(bassFrom);
        }
        backingRows.push({key:key,channel:channel,row:row,slider:slider,output:output,modeButton:modeButton});
      });
      return masterSwitch;
    }
    // Sing-along sits above the instruments: it decides how the song runs.
    var singSwitch=null,singIntro=null,singEnding=null,singKey='';
    function singStateKey(state){var s=state&&state.sing;return s?[s.on,s.ready,s.hasIntro,s.open].join():'';}
    function introName(bars){return bars?bars+word(' takter',' bars'):word('Intet','None');}
    function createSing(){
      if(typeof options.onSingAlong!=='function')return;
      var row=node('div','huwabc-mini-mixer-sing'),name=node('span','huwabc-mini-mixer-sing-name',word('Intro','Intro')),about=node('small','',word('Fællessang: forspil, alle vers og slutakkord','Sing-along: introduction, all verses and a last chord'));
      // The first word says what is heard. The line below names the whole choice.
      about.style.cssText='display:block;font-size:11px;font-weight:400;opacity:.8';name.appendChild(about);
      name.title=word('Forspil, alle vers og en rigtig slutning','Introduction, every verse and a proper ending');
      singSwitch=node('button','huwabc-mini-mixer-switch');singSwitch.type='button';
      singSwitch.addEventListener('click',function(){var s=options.getTransportState().sing;options.onSingAlong(!(s&&s.on));refreshSing();});
      row.appendChild(name);row.appendChild(singSwitch);
      singIntro=node('button','huwabc-mini-mixer-sing-choice');singIntro.type='button';singIntro.setAttribute('aria-haspopup','listbox');singIntro.setAttribute('aria-expanded','false');
      singIntro.addEventListener('click',function(){
        openPicker(singIntro,[4,2,8,0].map(function(n){return [n,introName(n)];}),current.introBars===undefined?4:current.introBars,function(value){changeBacking('introBars',value,true);},word('Forspil','Introduction'));
      });
      singEnding=node('button','huwabc-mini-mixer-sing-choice');singEnding.type='button';
      singEnding.addEventListener('click',function(){changeBacking('tonicEnding',current.tonicEnding===false,true);});
      row.appendChild(singIntro);row.appendChild(singEnding);
      backingList.insertBefore(row,backingList.firstChild);
    }
    function refreshSing(state){
      if(!singSwitch)return;
      state=state||options.getTransportState();singKey=singStateKey(state);
      var s=state.sing||{};
      singSwitch.textContent=s.on?word('Til','On'):word('Fra','Off');singSwitch.setAttribute('aria-pressed',String(!!s.on));
      singSwitch.setAttribute('aria-label',word('Intro og fællessang','Intro and sing-along')+' · '+singSwitch.textContent);
      singIntro.hidden=!s.on||!s.ready;singIntro.disabled=!!s.hasIntro;
      singIntro.textContent=word('Intro: ','Intro: ')+(s.hasIntro?word('som noteret','as written'):introName(current.introBars===undefined?4:current.introBars)+' ▾');
      singIntro.title=s.hasIntro?word('Sangen har allerede et forspil','The song already has an introduction'):word('De sidste takter af melodien bruges som forspil','The last bars of the tune are used as an introduction');
      singEnding.hidden=!s.on||!s.ready||!s.open;
      singEnding.textContent=word('Slutning: ','Ending: ')+(current.tonicEnding===false?word('sidste akkord','last chord'):word('grundakkord','home chord'));
      singEnding.title=word('Sangen ender på en åben akkord. Her kan der spilles én ekstra takt på grundakkorden.','The song ends on an open chord. One extra bar on the home chord can be played.');
      singEnding.setAttribute('aria-pressed',String(current.tonicEnding!==false));
    }
    var masterSwitch=createBacking();createSing();
    // Musicians do not count a pickup. Bar 1 is the first whole bar.
    function barText(bar,lead){return bar>(lead||0)?word('Takt ','Bar ')+(bar-(lead||0)):word('Optakt','Pickup');}
    function writtenPickup(){
      try{var Planner=require('$:/plugins/huwiki/abc/repeat-plan.js');return options.ABC?Planner.pickup(Planner.build(options.ABC,String(options.getChordSource?options.getChordSource():options.source||''),{})):0;}catch(error){return 0;}
    }
    function performanceLabel(entry){
      return [(entry.section||''),barText(entry.bar,entry.pickup),entry.occurrence>1?entry.occurrence+word('. gang',' pass'):''].filter(Boolean).join(' · ');
    }
    function buildPerformanceGrid(model){
      performanceGrid=model;performanceRows=[];activePerformance=-1;var previous=null;
      model.entries.forEach(function(entry){
        if(!previous||entry.section!==previous.section||entry.occurrence!==previous.occurrence){
          var label=entry.section||(entry.occurrence>1?word('Gentagelse','Repeat'):'');
          if(label){
            var heading=node('button','huwabc-mini-mixer-section',label+(entry.occurrence>1?' · '+entry.occurrence+word('. gang',' pass'):''));heading.type='button';
            heading.title=word('Hop til ','Jump to ')+performanceLabel(entry);
            heading.addEventListener('click',function(){options.onSeek(entry.milliseconds);});chordList.appendChild(heading);
          }
        }
        previous=entry;
        var row=node('div','huwabc-mini-mixer-chordbar');row.dataset.bar=String(entry.bar);row.dataset.occurrence=String(entry.occurrence);row.dataset.performedIndex=String(entry.performedIndex);
        var number=node('button','huwabc-mini-mixer-barnum',entry.bar>(entry.pickup||0)?String(entry.bar-(entry.pickup||0)):'♪');number.type='button';number.title=performanceLabel(entry);number.setAttribute('aria-label',number.title);
        number.addEventListener('click',function(){options.onSeek(entry.milliseconds);});row.appendChild(number);
        var names=node('div','huwabc-mini-mixer-chordnames'),refs=entry.chords&&entry.chords.length?entry.chords:[{name:'—',milliseconds:entry.milliseconds}];
        refs.forEach(function(chord){
          var at=Number.isFinite(chord.milliseconds)?chord.milliseconds:entry.milliseconds;
          var name=node('button','huwabc-mini-mixer-chord',chord.name);name.type='button';name.dataset.milliseconds=String(at);name.title=performanceLabel(entry)+' · '+chord.name;name.setAttribute('aria-label',name.title);
          name.addEventListener('click',function(e){e.stopPropagation();options.onSeek(at);});names.appendChild(name);
        });
        row.appendChild(names);chordList.appendChild(row);performanceRows.push(row);
      });
    }
    function rebuildChords(source){
      chart=options.getChordChart?options.getChordChart():ChordChart.extract(options.ABC,options.getChordSource?options.getChordSource():source);chordList.textContent='';chordNodes=[];activeChord=-1;
      performanceGrid=null;performanceRows=[];activePerformance=-1;
      var performed=!hasRecording&&options.getPerformanceTimeline&&options.getPerformanceTimeline();
      if(performed&&(performed.warnings||[]).length){var warning=node('p','huwabc-mini-mixer-timeline-warning',performed.warnings.join(' · '));chordList.appendChild(warning);}
      if(performed&&performed.ok&&typeof options.onSeek==='function'){buildPerformanceGrid(performed);return;}
      var canNavigate=typeof options.onChordNavigate==='function'&&(!performed||performed.ok||hasRecording);
      var lead=writtenPickup();
      chart.measures.forEach(function(measure){
        var row=node('div','huwabc-mini-mixer-chordbar');
        row.setAttribute('data-bar',String(measure.number));
        row.appendChild(node('span','huwabc-mini-mixer-barnum',measure.number>lead?String(measure.number-lead):'♪'));
        var names=node('div','huwabc-mini-mixer-chordnames');
        measure.chords.forEach(function(c){
          var name=node(canNavigate?'button':'span','huwabc-mini-mixer-chord',c.name);if(canNavigate){name.type='button';name.style.cssText='border:0;cursor:pointer';name.setAttribute('aria-label',barText(measure.number,lead)+' · '+c.name);name.addEventListener('click',function(e){
            e.stopPropagation();
            // During alignment the musician can tap the actual chord/bar row.
            if(hasRecording&&youtube.isAligning&&youtube.isAligning()&&youtube.tapMeasure(measure.number))return;
            // Later, clicking the same bar seeks the recording; otherwise use ABC.
            if(hasRecording&&youtube.seekToMeasure&&youtube.seekToMeasure(measure.number,true))return;
            options.onChordNavigate(c);
          });}name.dataset.measure=measure.number;name.dataset.time=c.time;
          name.dataset.kind=c.kind||'chord';name.title=barText(measure.number,lead)+' · '+c.name;
          chordNodes[c.index]=name;names.appendChild(name);
        });
        row.appendChild(names);chordList.appendChild(row);
      });
      if(!chart.chords.length)chordList.appendChild(node('p','huwabc-mini-mixer-empty',word('Ingen becifringer i nummeret','No chord symbols in this tune')));
    }
    function updateEvent(event){
      if(performanceGrid&&event&&Number.isFinite(event.milliseconds)){updatePerformance(event.milliseconds);return;}
      var next=event&&Number.isFinite(event.musicalTime)?chart.chords.reduce(function(hit,c,i){return c.time<=event.musicalTime+.00001?i:hit;},-1):ChordChart.atEvent(chart,event);
      if(next<0||next===activeChord)return;
      if(chordNodes[activeChord]){
        chordNodes[activeChord].classList.remove('huwabc-mini-mixer-chord--active');
        chordNodes[activeChord].removeAttribute('aria-current');
      }
      activeChord=next;
      var item=chordNodes[next];if(!item)return;
      item.classList.add('huwabc-mini-mixer-chord--active');
      item.setAttribute('aria-current','true');
      if(selectedTab==='chords')ensureChordVisible(item);
    }
    function updatePerformance(ms){
      if(!performanceGrid)return;
      var entry=PerformanceTimeline.atTime(performanceGrid,ms),index=entry?entry.performedIndex:-1;
      if(activePerformance!==index){
        if(performanceRows[activePerformance]){performanceRows[activePerformance].classList.remove('huwabc-mini-mixer-chordbar--active');performanceRows[activePerformance].removeAttribute('aria-current');}
        activePerformance=index;
        var row=performanceRows[index];if(row){row.classList.add('huwabc-mini-mixer-chordbar--active');row.setAttribute('aria-current','true');if(selectedTab==='chords')ensureChordVisible(row.querySelector('button'));}
      }
      var active=performanceRows[index];if(!active)return;
      var buttons=Array.prototype.slice.call(active.querySelectorAll('.huwabc-mini-mixer-chord')),current=null;
      buttons.forEach(function(b){if(Number(b.dataset.milliseconds)<=ms+.01)current=b;});
      Array.prototype.forEach.call(chordList.querySelectorAll('.huwabc-mini-mixer-chord--active'),function(b){if(b!==current)b.classList.remove('huwabc-mini-mixer-chord--active');});
      if(current)current.classList.add('huwabc-mini-mixer-chord--active');
    }
    function updateTransport(){
      if(typeof options.getTransportState!=='function')return;
      var state=options.getTransportState();if(transport)transport.update(state);updateVerses(state);if(singKey!==singStateKey(state))refreshSing(state);if(performanceGrid)updatePerformance(state.position);
      if(projector&&!videoClock)projector.updateTransport(state);
    }
    function refreshPerformance(){if(closed)return;rebuildChords(lastSource);updateTransport();}
    function ensureChordVisible(item){
      if(!item||chordList.hidden||!chordList.clientHeight)return;
      var row=item.closest('.huwabc-mini-mixer-chordbar');
      if(!row)return;
      // offsetTop may refer to the panel instead of the scrolling chord list.
      // Rectangles share a viewport origin and remain correct for grid rows,
      // hidden sidebar transitions and a freely floating mixer.
      var viewport=chordList.getBoundingClientRect();
      var rect=row.getBoundingClientRect();
      var margin=Math.min(10,Math.floor(chordList.clientHeight/7));
      if(rect.top<viewport.top+margin){
        chordList.scrollTop+=rect.top-viewport.top-margin;
      }else if(rect.bottom>viewport.bottom-margin){
        chordList.scrollTop+=rect.bottom-viewport.bottom+margin;
      }
    }
    function nextMode(mode) {
      var order=['normal','solo','mute'];
      return order[(Math.max(0,order.indexOf(mode))+1)%3];
    }
    function setModeButton(button, mode, label) {
      mode=mode||'normal';
      button.dataset.mode=mode;
      button.textContent=({normal:'N',solo:'S',mute:'M'}[mode]||'N')+' ↻';
      button.title=word('Klik: Normal → Solo → Mute → Normal','Click: Normal → Solo → Mute → Normal');
      button.setAttribute('aria-label',label+' · '+mode+'. '+button.title);
    }
    function refreshInstrumentViews() {
      if(!notationList||closed)return;
      var scrollTop=notationList.scrollTop,active=doc.activeElement;
      var activePart=active&&notationList.contains(active)&&active.closest('.huwabc-mini-notation-part');
      var activeField=activePart&&['instrument','capo','transpose'].find(function(name){return active.classList.contains('huwabc-mini-notation-'+name);});
      var activeKey=activePart&&activePart.dataset.part;
      var open=new Set(Array.from(notationList.querySelectorAll('details[open]')).map(function(item){return item.dataset.part;}));
      var entries=options.getInstrumentViews()||[],profiles=require('$:/plugins/huwiki/abc/instrument-view.js').profiles||{};
      notationList.textContent='';
      if(options.onEditScore){
        var edit=node('button','huwabc-mini-notation-edit','✎');edit.type='button';
        edit.title=word('Redigér ABC-noder','Edit ABC notation');edit.setAttribute('aria-label',edit.title);
        edit.addEventListener('click',function(){options.onEditScore();});notationList.appendChild(edit);
      }
      entries.forEach(function(entry){
        var value=entry.value||{},card=node('details','huwabc-mini-notation-part'),summary=node('summary');
        card.dataset.part=entry.key;card.open=open.has(entry.key)||entries.length===1;
        summary.appendChild(node('span','huwabc-mini-notation-name',entry.label));
        var description=[];
        if(value.id&&value.id!=='source')description.push(profiles[value.id]?profiles[value.id].button:value.id);
        if(value.capo)description.push('Capo '+value.capo);
        if(value.transpose)description.push((value.transpose>0?'+':'')+value.transpose);
        summary.appendChild(node('small','huwabc-mini-notation-current',description.join(' · ')));card.appendChild(summary);
        if(entry.disabled){card.appendChild(node('p','huwabc-mini-mixer-empty',entry.hint||word('Slagtøj · ingen transponering','Percussion · no transposition')));notationList.appendChild(card);return;}
        var grid=node('div','huwabc-mini-notation-fields');card.appendChild(grid);
        function field(label,name,tag){var wrap=node('label'),select=node(tag||'select');wrap.appendChild(node('span','',label));select.className='huwabc-mini-notation-'+name;select.setAttribute('aria-label',entry.label+' · '+label);wrap.appendChild(select);grid.appendChild(wrap);return select;}
        function option(select,id,label){var o=node('option','',label);o.value=String(id);select.appendChild(o);}
        // Use the mixer's own listbox for pointer, touch and keyboard selection.
        var instrument=field(word('Instrumentnoder','Written instrument'),'instrument','button');
        var choices=[['source',word('Følg nodearket','Follow score')]].concat(Object.keys(profiles).map(function(id){return [id,profiles[id][isDanish?'labelDa':'labelEn']];}));
        var selected=choices.find(function(item){return item[0]===value.id;})||choices[0];
        instrument.type='button';instrument.value=selected[0];instrument.textContent=selected[1]+' ▾';
        instrument.setAttribute('aria-expanded','false');instrument.setAttribute('aria-haspopup','listbox');
        instrument.setAttribute('aria-label',instrument.getAttribute('aria-label')+' · '+selected[1]);
        instrument.style.cssText='width:100%;min-height:38px;text-align:left;border:1px solid #aac2b5;border-radius:5px;background:#fff;color:inherit;padding:5px 8px;font-size:13px;cursor:pointer;touch-action:manipulation';
        function showInstruments(){
          openPicker(instrument,choices,instrument.value,function(id){instrument.value=id;changed();},instrument.getAttribute('aria-label'));
        }
        instrument.addEventListener('click',showInstruments);
        instrument.addEventListener('keydown',function(e){
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();showInstruments();}
        });
        var capo=field('Capo','capo');option(capo,0,word('Fra','Off'));for(var fret=1;fret<=8;fret++)option(capo,fret,'Capo '+fret);capo.value=String(value.capo||0);
        var shift=field(word('Visning ±','Display ±'),'transpose');for(var semitone=-11;semitone<=11;semitone++)option(shift,semitone,semitone===0?'0':(semitone>0?'+':'')+semitone);shift.value=String(value.transpose||0);
        var error=node('p','huwabc-mini-notation-error');error.setAttribute('role','status');card.appendChild(error);
        function changed(){
          var next={id:instrument.value,capo:Number(capo.value),transpose:Number(shift.value)};
          try{var result=options.onInstrumentViewChange(entry.key,next);if(result&&typeof result.then==='function')result.then(refreshInstrumentViews,function(e){instrument.value=selected[0];error.textContent=e.message;});else refreshInstrumentViews();}
          catch(e){instrument.value=selected[0];error.textContent=e.message;}
        }
        [instrument,capo,shift].forEach(function(select){select.addEventListener('change',changed);});
        notationList.appendChild(card);
      });
      if(!entries.length)notationList.appendChild(node('p','huwabc-mini-mixer-empty',word('Ingen instrumentnoder i dette nummer.','No instrument notation in this tune.')));
      if(activeField){
        var replacement=Array.from(notationList.querySelectorAll('.huwabc-mini-notation-part')).find(function(item){return item.dataset.part===activeKey;});
        var field=replacement&&replacement.querySelector('.huwabc-mini-notation-'+activeField);
        if(field)field.focus({preventScroll:true});
      }
      notationList.scrollTop=scrollTop;
    }
    function chooseTab(tab) {
      closeSoundPicker(false);
      var nextTab=tabNames.indexOf(tab)>=0?tab:'voices';
      // Stop ABC while its tab is still selected: cancelling preparation can
      // synchronously report the previous playing state before Stop completes.
      if(mediaSelected()&&nextTab!=='projector'&&nextTab!==mediaChoice())activeMedia().stop();
      if(/^(youtube|recording)$/.test(nextTab)&&(currentlyPlaying||currentlyPreparing||options.getPlaying&&options.getPlaying()||options.getPreparing&&options.getPreparing())){if(options.onStopPlayback)options.onStopPlayback();}
      if(nextTab==='projector'&&selectedTab!=='projector')projectorMediaMode=mediaSelected()?mediaChoice():hasRecording&&(options.videoOnly&&selectedTab==='chords'||youtube.isPlaying())?'recording':'';
      selectedTab=nextTab;
      if(inlineHost&&inlineHost.mixerState)inlineHost.mixerState.mixerTab=selectedTab;
      var backing=selectedTab==='accompaniment',chords=selectedTab==='chords',video=/^(youtube|recording)$/.test(selectedTab),notation=selectedTab==='notation',projection=selectedTab==='projector';
      panel.classList.toggle('huwabc-mini-mixer--projector',projection);
      list.hidden=backing||chords||video||notation||projection;backingList.hidden=!backing;chordList.hidden=!chords;youtubeList.hidden=selectedTab!==mediaTab;if(videoList)videoList.hidden=selectedTab!=='youtube';projectorList.hidden=!projection;
      if(notationList){notationList.hidden=!notation;if(notation)refreshInstrumentViews();}
      roomRow.hidden=video||notation||projection||!!options.videoOnly;play.hidden=false;play.disabled=mediaSelected()?!canPlayMedia():!!options.videoOnly;
      tabs.forEach(function(tab,index){
        var active=selectedTab===tabNames[index];
        tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
      });
      syncYoutube();syncVideoClock();updatePlayback(currentlyPlaying,true);updateLoop();
      if(chords&&activeChord>=0)ensureChordVisible(chordNodes[activeChord]);
      if(chords&&performanceRows[activePerformance])ensureChordVisible(performanceRows[activePerformance].querySelector('button'));
      count.textContent=selectedTab==='voices'&&voices.length?'('+voices.length+')':'';
       if(chords){
         info.textContent='';info.classList.add('huwabc-mini-mixer-info--chord');
         info.appendChild(zoomOut);info.appendChild(zoomIn);
       }else if(video||notation||projection){info.classList.remove('huwabc-mini-mixer-info--chord');info.textContent=notation?word('Noder og udskrift · hvert instrument har sin egen visning','Notation and print · each instrument has its own view'):'';
       }else{
         info.classList.remove('huwabc-mini-mixer-info--chord');
         info.textContent=word('Tryk på N / S / M for at skifte · solo virker på tværs af faner',
          'Tap N / S / M to cycle · solo works across tabs');
       }
    }
    var selectTabBase=chooseTab;chooseTab=function(tab){selectTabBase(tab);if(floating)clamp();};
    function refreshControls() {
      roomSlider.value=String(current.reverb||0);roomValue.textContent=roomSlider.value+'%';
      var settings=Routing.clean(current.voiceSettings);
      var solos=Accompaniment.activeSolo(current);
      rows.forEach(function(r){
        var s=settings[String(r.voice.index)]||{volume:100,mode:'normal'};
        if (r.slider !== doc.activeElement || !r.slider.matches(':active')) r.slider.value=String(s.volume);
        r.output.textContent=s.volume+'%';var heard=programName(effectiveProgram(r.voice));r.instr.title=word('Instrumentlyd','Instrument sound')+' · '+heard;
        if(!r.written&&r.instr.textContent!==heard)r.instr.textContent=heard;
        setModeButton(r.modeButton,s.mode,word('Stemme ','Voice ')+(r.voice.index+1));
        var isBass=current.bassSource==='voice:'+r.voice.index;
        r.row.classList.toggle('huwabc-mini-mixer-row--silent',s.mode==='mute'||isBass&&current.backingModes.bass==='mute'||solos&&s.mode!=='solo'&&!(isBass&&current.backingModes.bass==='solo'));
        r.row.classList.toggle('huwabc-mini-mixer-row--solo',s.mode==='solo');
      });
      refreshBassFrom();refreshSing();
      if(mixActions)mixActions.hidden=!options.pendingMix();
      if(styleLabel){
        var display=styleInfo().label;
        if(styleLabel.textContent!==display)styleLabel.textContent=display;
        styleButton.title=word('Skift akkompagnementsstil','Change accompaniment style')+' · '+display;
        styleButton.setAttribute('aria-label',word('Akkompagnement','Accompaniment')+' · '+display);
      }
      masterSwitch.textContent=current.enabled?word('Til','On'):word('Fra','Off');
      masterSwitch.setAttribute('aria-pressed',String(current.enabled));
      masterSwitch.setAttribute('aria-label',word('Akkompagnement til eller fra','Toggle accompaniment'));
      backingRows.forEach(function(r){
        var amount=current[r.key],mode=current.backingModes[r.channel]||'normal';
        if (r.slider !== doc.activeElement || !r.slider.matches(':active')) r.slider.value=String(amount);
        r.output.textContent=amount+'%';
        var on=r.channel==='metronome'?current.metronome:r.channel==='drone'?current.droneEnabled:
          r.channel==='bass'&&current.bassSource.indexOf('voice:')===0?true:current.enabled;
        r.row.classList.toggle('huwabc-mini-mixer-backing-row--silent',!on||mode==='mute'||solos&&mode!=='solo');
        r.row.classList.toggle('huwabc-mini-mixer-backing-row--solo',mode==='solo'&&on);
        setModeButton(r.modeButton,mode,word('Kanal ','Channel ')+r.channel);
      });
    }
    function update(next,source) {
      if (closed) return;
      current=Accompaniment.clean(next||options.getConfig&&options.getConfig());
      if(options.getChordChart)rebuildChords(lastSource);
      if (source!==undefined && String(source)!==lastSource) {lastSource=String(source);rebuild(lastSource);rebuildChords(lastSource);}
      else refreshControls();
      if(projector)projector.refresh();
    }
    function onWikiChange(changes) {
      if(changes&&changes[musicTitle]&&groupEditor){
        var record=wiki.getTiddler(musicTitle);
        if(!record||record.fields['abc-staff-groups']!==editorGrouping)mountGroupEditor(record);
      }
      if (changes && changes['$:/state/sidebar']) {onResize();win.requestAnimationFrame(onResize);}
      if(changes&&(changes[musicTitle]||changes[(hasRecording?recordingInfo:MiniYoutube.video(wiki,musicTitle)).workTitle])){youtube.refresh();if(videoPlayer)videoPlayer.refresh();play.disabled=mediaSelected()?!canPlayMedia():!!options.videoOnly;}
    }
    function onResize(){
      if(!manuallyDetached&&floating&&sidebarVisible()&&!doc.fullscreenElement&&
         !(options.host.closest&&options.host.closest('.huwabc-fullscreen-surface')))layout(false);
      else if(floating)clamp();
      else if(visibleRequested&&!sidebarVisible())layout(true);
      else syncVisibility();
      applyHeight();
    }
    // The mixer is a persistent transport, not a dismiss-on-outside dialog.
    var dismissPopups=require('$:/plugins/huwiki/abc/popup-behavior.js').bind(panel,{containScroll:true,keepOpen:function(menu,target){
      // Collapsing the preceding instrument on pointerdown moves the next
      // summary away before pointerup, so its native click never opens it.
      return !!(notationList&&menu.classList.contains('huwabc-mini-notation-part')&&
        (notationList.contains(target)||soundPicker&&notationList.contains(soundPicker.opener)&&soundPicker.select.contains(target)));
    }});
    function onViewportScroll(){if(!closed&&visibleRequested&&!floating)revealDocked();}
    function tapScoreBar(event){
      if(!hasRecording||!youtube.isAligning||!youtube.isAligning())return;
      var cell=event.target&&event.target.closest&&event.target.closest('.huwabc-chord-overview-bar[data-bar]');
      if(!cell)return;
      var scoreRoot=options.host.closest&&options.host.closest('.huwrep-book,.huwabc-score')||options.host;
      if(scoreRoot.contains&&!scoreRoot.contains(cell))return;
      var bar=Number(cell.getAttribute('data-bar'));
      if(youtube.tapMeasure(bar)){event.preventDefault();event.stopPropagation();}
    }
    if(hasRecording)doc.addEventListener('click',tapScoreBar,true);
    function destroy() {
      if (closed) return;
      if(hasRecording)doc.removeEventListener('click',tapScoreBar,true);
      endResize();endDrag();positions.set(doc,{floating:floating,x:x,y:y});
      if(transport)transport.destroy();
      if(videoTimer!==null)clearInterval(videoTimer);if(projector)projector.destroy();
      closed=true;closeSoundPicker(false);dismissPopups();youtube.destroy();if(videoPlayer)videoPlayer.destroy();if (panel.parentNode) panel.parentNode.removeChild(panel);
      win.removeEventListener('resize',onResize);
      win.removeEventListener('scroll',onViewportScroll,true);
      doc.removeEventListener('fullscreenchange',onFullscreenChange);
      doc.removeEventListener('webkitfullscreenchange',onFullscreenChange);
      if (wiki && wiki.removeEventListener) wiki.removeEventListener('change',onWikiChange);
    }
    var lastSource=String(options.source||'');
    if(!options.videoOnly){rebuild(lastSource);rebuildChords(lastSource);}
    else{
      list.appendChild(node('p','huwabc-mini-mixer-empty',word('Dette nummer har ingen ABC-stemmer. YouTube kan stadig afspilles.','This tune has no ABC voices. YouTube is still available.')));
      backingList.appendChild(node('p','huwabc-mini-mixer-empty',word('Akkompagnement kræver en ABC-udgave af nummeret.','Accompaniment requires an ABC version of this tune.')));
      chordList.appendChild(node('p','huwabc-mini-mixer-empty',word('Akkordvisningen kræver becifringer i en ABC-udgave.','The chord view requires chord symbols in an ABC version.')));
    }
    chooseTab(options.videoOnly?mediaTab:options.initialTab||'voices');setCollapsed(collapsed);
    if (options.initialFloating && options.anchor && !Number.isFinite(initial.x)) positionFromAnchor(options.anchor);
    layout(floating);
    win.addEventListener('resize',onResize);
    win.addEventListener('scroll',onViewportScroll,{passive:true,capture:true});
    doc.addEventListener('fullscreenchange',onFullscreenChange);
    doc.addEventListener('webkitfullscreenchange',onFullscreenChange);
    if (wiki && wiki.addEventListener) wiki.addEventListener('change',onWikiChange);
    return {element:panel,showEngine:showEngine,update:update,refreshScoreView:refreshScoreView,refreshInstrumentViews:refreshInstrumentViews,destroy:destroy,redock:function(){setDetached(false);layout(false);},detach:detach,
      show:show,hide:hide,toggle:toggle,isVisible:isVisible,isFloating:function(){return floating;},updateTransport:updateTransport,refreshPerformance:refreshPerformance,
      tapRecordingWord:function(line,word){return !!(hasRecording&&youtube&&youtube.tapWord&&youtube.tapWord(line,word));},
      isVideoPlaying:function(){return mediaSelected()?activeMedia().isPlaying():hasRecording&&youtube.isPlaying();},
      seekRecording:function(bar,visit,progress){return !!(hasRecording&&mediaChoice()==='recording'&&youtube.seekToMeasure&&youtube.seekToMeasure(bar,false,visit,progress));},
      stopVideo:function(){youtube.stop();if(videoPlayer)videoPlayer.stop();if(mediaSelected())activeMedia().refresh();},togglePlayback:togglePlayback,toggleNotation:toggleNotation,
      isPlaying:function(){return mediaSelected()?activeMedia().isPlaying():hasRecording&&youtube.isPlaying()||currentlyPlaying;},
      setInlineHost:function(host,keepDetached){inlineHost=host;setDetached(!!keepDetached);layout(manuallyDetached);
        reorderGrip.hidden=!host||!host.bindMixerGrip;
        if(!reorderGrip.hidden)host.bindMixerGrip(reorderGrip);
      },refreshPlayback:function(){updatePlayback(currentlyPlaying,true);},selectTab:chooseTab,updateEvent:updateEvent,updatePlayback:updatePlayback,updatePreparing:updatePreparing,collapse:setCollapsed};
  }
  exports.sidebarAvailable=sidebarAvailable;
  exports.displayMusicTitle=displayMusicTitle;
  exports.mount=mount;
  exports.detachIcon=function(doc){return icon(doc,'detach');};
})();
