/*\
title: $:/plugins/huwiki/abc/chord-overview.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var ChordChart=require('$:/plugins/huwiki/abc/chord-chart.js');
var Recording=require('$:/plugins/huwiki/abc/mini-recording.js');
function readArray(value){
 try{var arr=JSON.parse(String(value||'[]'));return Array.isArray(arr)?arr:[];}catch(ignore){return [];}
}
function transcript(fields){
 fields=fields||{};
 return readArray(fields['repertoire-audio-lyrics']).map(function(item){
  return {start:Number(item.start),end:Number(item.end),text:String(item.text||'').trim()};
 }).filter(function(x){return Number.isFinite(x.start)&&x.start>=0&&Number.isFinite(x.end)&&x.end>x.start&&x.text;})
 .sort(function(a,b){return a.start-b.start;});
}
function transcription(fields,measures){
 var rows=transcript(fields),marks=Recording.cues(fields&&fields['repertoire-audio-sync']),order=readArray(fields&&fields['repertoire-audio-order']);
 var groups=Recording.takes?Recording.takes(fields&&fields['repertoire-audio-takes']):[];
 var byMeasure={},unplaced=[];
 rows.forEach(function(line){
  var takeIndex=groups.length&&Recording.takeIndexAtTime?Recording.takeIndexAtTime(groups,line.start):-1;
  if(groups.length&&takeIndex<0){unplaced.push(line);return;}
  // Two complete recordings share the written chart but never share clock
  // anchors across the silent break.
  var within=groups.length?marks.filter(function(mark){
   var selected=groups[takeIndex];
   return mark.take!==undefined?Number(mark.take)===selected.id:
      mark.time>=selected.start&&mark.time<selected.end;
  }):marks;
  var bar=within.length>=2?Recording.measureAtTime(within,line.start,order):null;
  if(!bar||bar>measures.length){unplaced.push(line);return;}
  if(!byMeasure[bar])byMeasure[bar]=[];
  // Keep different verses and repeated passes; avoid duplicate ASR phrases.
  if(byMeasure[bar].indexOf(line.text)<0)byMeasure[bar].push(line.text);
 });
 return {byMeasure:byMeasure,unplaced:unplaced,hasSync:marks.length>=2,
  lines:rows,wordAnchors:Recording.downbeatWordAnchors?
   Recording.downbeatWordAnchors(marks,rows):[]};
}

// A full-song overview for chord-only tunes. The original ABCJS score and its
// event timing stay mounted; only their screen presentation is replaced.
function scanWrittenStructure(source){
 var parts=[],bars={},count=0,inside=false;
 function bar(n){return bars[n]||(bars[n]={number:n,startRepeat:false,endRepeat:false,double:false,ending:''});}
 String(source||'').split(/\r?\n/).forEach(function(raw){
  var line=raw.replace(/%.*$/,'').replace(/"[^"]*"/g,'');
  if(/^\s*K:/.test(line)){inside=true;return;}
  if(!inside||!line.trim())return;
  var part=/^\s*P:\s*(.+?)\s*$/.exec(line);
  if(part){parts.push({name:part[1],start:count+1});return;}
  if(/^\s*[A-Za-z]:/.test(line))return;
  var volta=/^\s*\[(\d+(?:\s*,\s*\d+)*)/.exec(line);
  if(volta)bar(count+1).ending=volta[1];
  var matches=line.match(/\|:|:\||\|\]|\|\||\|/g)||[];
  matches.forEach(function(token){
   if(token==='|:')bar(count+1).startRepeat=true;
   else {
    count++;
    var meta=bar(count);
    if(token===':|')meta.endRepeat=true;
    if(token==='||'||token==='|]')meta.double=true;
   }
  });
 });
 return {parts:parts,bars:bars,written:count};
}
function describe(ABC,source,barsPerLine,fields){
 var chart=ChordChart.extract(ABC,source),perLine=Math.max(1,Math.min(8,Number(barsPerLine)||4));
 var lyrics=transcription(fields,chart.measures||[]),structure=scanWrittenStructure(source);
 var rows=[],measures=chart.measures||[],parts=structure.parts;
 for(var i=0;i<measures.length;){
  var first=measures[i].number,part=null,nextPart=Infinity;
  for(var k=0;k<parts.length;k++){
   if(parts[k].start<=first)part=parts[k];
   else {nextPart=parts[k].start;break;}
  }
  var rowBars=[],limit=Math.min(measures.length,i+perLine);
  for(var j=i;j<limit&&measures[j].number<nextPart;j++){
   var m=measures[j],bar=structure.bars[m.number]||{};
   rowBars.push({number:m.number,ending:bar.ending||'',double:!!bar.double,
    startRepeat:!!bar.startRepeat,endRepeat:!!bar.endRepeat,
    lyrics:(lyrics.byMeasure[m.number]||[]).slice(0,4),
    chords:(m.chords||[]).map(function(c){
     return {name:c.name,index:c.index,startChar:c.startChar};
    })});
  }
  if(!rowBars.length){i++;continue;}
  var name=part&&part.name||String(rows.length+1),last=rowBars[rowBars.length-1];
  rows.push({name:name,startRepeat:!!rowBars[0].startRepeat,endRepeat:!!last.endRepeat,
   doubleTime:!!(fields&&fields['abc-double-time-section']===name),
   bars:rowBars});
  i+=rowBars.length;
 }
 return {chart:chart,rows:rows,transcription:lyrics,structure:structure};
}
function mount(paper,opts){
 opts=opts||{};var doc=paper.ownerDocument||document;
 var model=describe(opts.ABC,opts.source,opts.barsPerLine,opts.fields),active=null,buttons=[];
 function node(tag,cls,value){var result=doc.createElement(tag);result.className=cls;if(value!==undefined)result.textContent=value;return result;}
 var root=node('div','huwabc-chord-overview');root.setAttribute('role','group');root.setAttribute('aria-label','Hele becifringsarket');
 // A singer-songwriter sheet is the default when lyric lines exist.
 // Chords appear above actual words; the slash-bar chart remains available
 // without placing prose inside its chord cells.
 var lyricRows=model.transcription.lines||[],wordAnchors=model.transcription.wordAnchors||[],repaintWords=null;
 // A transcript belongs in one full-width lyric view, never repeated in bars.
 // Even a legacy chord-format song must not hide the recording's lyrics.
 var showAsLyrics=lyricRows.length>0;
 var singer=null,rhythmContainer=null,viewControls=null,viewMode=showAsLyrics?'lyrics':'chords';
 if(showAsLyrics){
  // Let musicians switch views without editing or copying the transcript.
  viewControls=node('div','huwabc-song-view-controls');
  var lyricButton=node('button','huwabc-song-view-button','Sangtekst + akkorder');
  var chartButton=node('button','huwabc-song-view-button','Akkordoverblik');
  lyricButton.type='button';chartButton.type='button';
  viewControls.appendChild(lyricButton);viewControls.appendChild(chartButton);
  root.appendChild(viewControls);
  function chooseView(next){
   viewMode=next==='chords'?'chords':'lyrics';
   if(singer)singer.style.display=viewMode==='lyrics'?'':'none';
   if(rhythmContainer)rhythmContainer.open=viewMode==='chords';
   lyricButton.setAttribute('aria-pressed',String(viewMode==='lyrics'));
   chartButton.setAttribute('aria-pressed',String(viewMode==='chords'));
  }
  lyricButton.addEventListener('click',function(){chooseView('lyrics');});
  chartButton.addEventListener('click',function(){chooseView('chords');});
 }
 if(lyricRows.length){
  singer=node('section','huwabc-chord-overview-text huwabc-song-lyrics');
  singer.setAttribute('aria-label','Sangtekst med akkorder over ord');
  singer.appendChild(node('div','huwabc-song-lyrics-label','Sangtekst · optagelse'));
  var lyricList=node('div','huwabc-chord-overview-text-lines huwabc-song-lyrics-lines');
  var chordByBar={};(model.chart.measures||[]).forEach(function(bar){
   if(bar.chords&&bar.chords.length)chordByBar[bar.number]=bar.chords[0].name;
  });
  repaintWords=function(nextAnchors){
   lyricList.textContent='';wordAnchors=nextAnchors||[];
   lyricRows.forEach(function(line,lineIndex){
   var p=node('p','huwabc-chord-overview-text-line huwabc-song-lyrics-line');
   p.setAttribute('data-lyric-line',String(lineIndex));
   var tokens=String(line.text||'').match(/\s+|\S+/g)||[],wordIndex=0;
   tokens.forEach(function(token){
    if(/^\s+$/.test(token)){p.appendChild(doc.createTextNode(token));return;}
    var at=wordIndex++;
    var marks=wordAnchors.filter(function(m){return m.lyricLine===lineIndex&&m.lyricWord===at&&chordByBar[m.measure];});
    marks.sort(function(a,b){return Number(!!b.confirmed)-Number(!!a.confirmed);});
    var span=node('span','huwabc-song-word');span.setAttribute('data-word-index',String(at));
    // The full-size song sheet is itself the downbeat editor. One click
    // connects the chosen lyric word to T (first beat), no extra tap on Y.
    if(typeof opts.onWordTap==='function'){
     span.setAttribute('role','button');span.setAttribute('tabindex','0');
     span.setAttribute('title','Knyt ordet til taktens 1-slag');
     span.addEventListener('click',function(){opts.onWordTap(lineIndex,at);});
     span.addEventListener('keydown',function(event){
      if(event.key==='Enter'||event.key===' '){event.preventDefault();opts.onWordTap(lineIndex,at);}
     });
    }
    if(marks.length){
     var chord=node('span','huwabc-song-chord',chordByBar[marks[0].measure]);
     chord.setAttribute('title',marks[0].confirmed?'Bekræftet ord på 1-slaget':'Anslået ordplacering – skal kontrolleres');
     if(!marks[0].confirmed)chord.classList.add('huwabc-song-chord--estimated');
     span.appendChild(chord);
    }
    span.appendChild(doc.createTextNode(token));p.appendChild(span);
   });
   lyricList.appendChild(p);
   });
  };
  repaintWords(wordAnchors);
  singer.appendChild(lyricList);root.appendChild(singer);
 }
 rhythmContainer=showAsLyrics?node('details','huwabc-chord-overview-rhythm'):root;
 if(showAsLyrics){
  rhythmContainer.appendChild(node('summary','huwabc-chord-overview-rhythm-title','Taktark · akkorder og slag'));
  root.appendChild(rhythmContainer);
  chooseView('lyrics');
 }
 model.rows.forEach(function(row,i){
  var section=node('section','huwabc-chord-overview-row');
  section.setAttribute('data-part',row.name);
  var title=node('div','huwabc-chord-overview-part');
  title.appendChild(node('strong','huwabc-chord-overview-part-label',row.name));
  if(row.doubleTime)title.appendChild(node('span','huwabc-chord-overview-feel','Dobbelt tempo'));
  section.appendChild(title);
  var line=node('div','huwabc-chord-overview-line');
  if(row.startRepeat)line.appendChild(node('span','huwabc-chord-overview-repeat huwabc-chord-overview-repeat-start','|:'));
  var bars=node('div','huwabc-chord-overview-bars');
  bars.style.setProperty('--huwabc-bar-count',String(row.bars.length));
  row.bars.forEach(function(bar){
   var cell=node('div','huwabc-chord-overview-bar');cell.setAttribute('data-bar',String(bar.number));
   if(bar.ending)cell.appendChild(node('span','huwabc-chord-overview-volta',bar.ending+'.'));
   var chords=node('div','huwabc-chord-overview-chords');
   chords.style.setProperty('--huwabc-chord-count',String(Math.max(1,bar.chords.length)));
   bar.chords.forEach(function(chord){
    var b=node('button','huwabc-chord-overview-chord',chord.name);b.type='button';
    b.setAttribute('data-chord-index',String(chord.index));
    if(Number.isFinite(chord.startChar))b.setAttribute('data-huwabc-source-char',String(chord.startChar));
    b.setAttribute('aria-label',row.name+', takt '+bar.number+', '+chord.name);
    buttons[chord.index]=b;chords.appendChild(b);
   });
   cell.appendChild(chords);
   var pulse=node('div','huwabc-chord-overview-pulse');
   pulse.setAttribute('aria-hidden','true');
   for(var beat=1;beat<=4;beat++)pulse.appendChild(node('span','huwabc-chord-overview-slash','/'));
   cell.appendChild(pulse);
   if(bar.double)cell.appendChild(node('span','huwabc-chord-overview-internal-bar','‖'));
   if(bar.endRepeat&&bar!==row.bars[row.bars.length-1])cell.appendChild(node('span','huwabc-chord-overview-internal-bar',':|'));
   if(bar.startRepeat&&bar!==row.bars[0])cell.appendChild(node('span','huwabc-chord-overview-internal-bar','|:'));
   bars.appendChild(cell);
  });
  line.appendChild(bars);
  if(row.endRepeat)line.appendChild(node('span','huwabc-chord-overview-repeat huwabc-chord-overview-repeat-end',':|'));
  section.appendChild(line);
  rhythmContainer.appendChild(section);
 });
 paper.appendChild(root);
 function clear(){
  if(active)active.classList.remove('huwabc-chord-overview-current');
  active=null;
 }
 function follow(event){
  var at=ChordChart.atEvent(model.chart,event);
  var target=buttons[at];if(!target)return null;
  if(active!==target){clear();active=target;target.classList.add('huwabc-chord-overview-current');}
  return target;
 }
 return {root:root,model:model,clear:clear,follow:follow,
  refreshWords:function(marks){
   if(repaintWords&&Recording.downbeatWordAnchors)
    repaintWords(Recording.downbeatWordAnchors(marks,lyricRows));
  },
  destroy:function(){clear();if(root.parentNode)root.parentNode.removeChild(root);}};
}
exports.describe=describe;
exports.mount=mount;
})();