/*\
title: $:/plugins/huwiki/abc/projector.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var ChordOverview=require('$:/plugins/huwiki/abc/chord-overview.js');
var Sources=require('$:/plugins/huwiki/abc/projector-sources.js');
var STATE_TITLE='$:/temp/huwabc/projector';
var WINDOW_ID='huwabc-music-projector';
var WINDOW_TEMPLATE='$:/plugins/huwiki/abc/projector-window';
var owners=new WeakMap(),serial=0;
function english(language){return /^(?:en(?:-|$)|\$:\/languages\/en(?:-|$))/i.test(String(language||''));}
function text(value){return typeof value==='string'?value:'';}
function integer(value){var n=Number(value);return Number.isInteger(n)&&n>0?n:null;}
function hasSourceChar(value){return !!value&&Object.prototype.hasOwnProperty.call(value,'sourceChar');}
function sourceChar(value){return Number.isInteger(value)&&value>=0?value:null;}
function readText(wiki,title){return wiki&&typeof wiki.getTiddlerText==='function'?wiki.getTiddlerText(title,''):'';}
function httpsUrl(value){
 value=text(value).trim();
 if(!/^https:\/\//i.test(value))return '';
 try{var url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch(ignore){return '';}
}
function imageUrl(value){
 value=text(value).trim();
 return httpsUrl(value)||(/^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z0-9+/=\s]+$/i.test(value)?value:'');
}
function timelineValid(timeline){
 if(!timeline||!timeline.ok||!Array.isArray(timeline.entries)||!timeline.entries.length||!(timeline.duration>0))return false;
 var previous=-1,seen=Object.create(null);
 return timeline.entries.every(function(entry){
  if(!entry||!integer(entry.bar)||!integer(entry.occurrence)||!Number.isFinite(entry.milliseconds)||entry.milliseconds<0||entry.milliseconds<=previous||entry.milliseconds>=timeline.duration)return false;
  var key=entry.bar+':'+entry.occurrence;if(seen[key])return false;
  seen[key]=true;previous=entry.milliseconds;return true;
 });
}
function anchorSlides(slides,timeline){
 if(!timelineValid(timeline))return false;
 var anchors=Object.create(null),previous=-1;
 timeline.entries.forEach(function(entry,index){anchors[entry.bar+':'+entry.occurrence]={entry:entry,end:index+1<timeline.entries.length?timeline.entries[index+1].milliseconds:timeline.duration};});
 function resolve(cue){
  var found=anchors[cue.bar+':'+cue.occurrence];if(!found)return null;
  if(!hasSourceChar(cue)){
   if(cue.barFraction===undefined)return found.entry.milliseconds;
   if(!Number.isFinite(cue.barFraction)||cue.barFraction<0||cue.barFraction>=1)return null;
   // An authored sectional pickup is positioned within the performed bar.
   return found.entry.milliseconds+cue.barFraction*(found.end-found.entry.milliseconds);
  }
  var character=sourceChar(cue.sourceChar);if(character===null)return null;
  // The prepared transport already contains the exact note onsets, including
  // tempo changes and repeated visits. Never interpolate a lyric within a bar.
  var events=(found.entry.timingEvents||[]).filter(function(event){
   return event&&(event.startChar===character||(event.startCharArray||[]).indexOf(character)>=0);
  });
  if(events.length!==1)return null;
  var when=events[0].milliseconds;
  return Number.isFinite(when)&&when>=found.entry.milliseconds&&when<found.end?when:null;
 }
 function clearAnchors(){slides.forEach(function(slide){slide.startMilliseconds=null;slide.endMilliseconds=null;slide.lineCues=[];});}
 var valid=slides.length>0&&slides.every(function(slide){
  var when=resolve(slide);
  if(when===null||when<=previous)return false;
  slide.startMilliseconds=when;previous=when;return true;
 });
 if(!valid){clearAnchors();return false;}
 var invalidNoteCue=false;
 slides.forEach(function(slide,index){
  slide.endMilliseconds=index+1<slides.length?slides[index+1].startMilliseconds:timeline.duration;
  var cues=slide.lineAnchors||[],last=-1;
  var valid=cues.length===slide.lines.length&&cues.every(function(cue,i){
   var when=resolve(cue);
   if(cue.line!==i||when===null||when<slide.startMilliseconds||when>=slide.endMilliseconds||when<=last)return false;
   cue.startMilliseconds=when;last=when;return true;
  });
  if(!valid&&cues.some(hasSourceChar))invalidNoteCue=true;
  slide.lineCues=valid?cues.map(function(cue,i){return {line:cue.line,startMilliseconds:cue.startMilliseconds,endMilliseconds:i+1<cues.length?cues[i+1].startMilliseconds:slide.endMilliseconds};}):[];
 });
 if(invalidNoteCue){clearAnchors();return false;}
 return true;
}
function emptySlide(id,label,lines,bar,occurrence){
 return {id:id,label:label,lines:lines,image:'',alt:'',bar:bar||null,occurrence:occurrence||null,startMilliseconds:null,endMilliseconds:null};
}
function customSlides(value,deck,isEnglish,source){
 var parsed;
 try{parsed=JSON.parse(value);}catch(ignore){deck.warnings.push(isEnglish?'The selected slide source is not valid JSON.':'Den valgte slidekilde er ikke gyldig JSON.');return;}
 var items=Array.isArray(parsed)?parsed:parsed&&parsed.slides;
 if(!Array.isArray(items)){deck.warnings.push(isEnglish?'The selected source must contain a slides array.':'Den valgte kilde skal indeholde en liste med slides.');return;}
 if(parsed&&!Array.isArray(parsed)&&text(parsed.label).trim())deck.versionLabel=parsed.label.trim();
 // Character positions belong to one precise ABC source. An optional source
 // snapshot prevents stale positions from following different notes after an
 // edit or a source transposition; the text remains available as manual slides.
 if(parsed&&!Array.isArray(parsed)&&Object.prototype.hasOwnProperty.call(parsed,'sourceAbc')&&
  (typeof parsed.sourceAbc!=='string'||parsed.sourceAbc.replace(/\r\n?/g,'\n')!==String(source||'').replace(/\r\n?/g,'\n'))){
  deck.anchorSourceMismatch=true;
  deck.warnings.push(isEnglish?'Manual slides: these note anchors belong to a different ABC source.':'Manuelle slides: disse noteankre tilhører en anden ABC-kilde.');
 }
 var ids=Object.create(null);
 items.forEach(function(item,index){
  if(!item||typeof item!=='object'||Array.isArray(item)){deck.warnings.push((isEnglish?'Invalid slide ':'Ugyldigt slide ')+(index+1)+'.');return;}
  var lines=Array.isArray(item.lines)&&item.lines.every(function(line){return typeof line==='string';})?item.lines.slice():
   typeof item.text==='string'?item.text.replace(/\r\n?/g,'\n').split('\n'):[];
  lines=lines.reduce(function(all,line){return all.concat(line.replace(/\r\n?/g,'\n').split('\n'));},[]);
  var columns=Array.isArray(item.columns)&&(item.columns.length===2||item.columns.length===3||item.columns.length===4)&&item.columns.every(function(column){
   return column&&typeof column.label==='string'&&Array.isArray(column.lines)&&column.lines.some(function(line){return typeof line==='string'&&line.trim();})&&column.lines.every(function(line){return typeof line==='string';});
  })?item.columns.map(function(column){return {label:column.label,lines:column.lines.slice()};}):null;
  var image=imageUrl(item.image),id=text(item.id).trim()||'slide-'+(index+1);
  if(item.image&&!image)deck.warnings.push((isEnglish?'Unsupported image on slide ':'Billedformatet er ikke tilladt på slide ')+(index+1)+'.');
  if(!image&&!columns&&!lines.some(function(line){return line.trim();})){deck.warnings.push((isEnglish?'Empty slide ':'Tomt slide ')+(index+1)+'.');return;}
  if(ids[id])id+='-'+(index+1);ids[id]=true;
  var slide=emptySlide(id,text(item.label).trim()||'Slide '+(index+1),lines,integer(item.bar),integer(item.occurrence));
  if(hasSourceChar(item))slide.sourceChar=sourceChar(item.sourceChar);
  if(Array.isArray(item.lineAnchors))slide.lineAnchors=item.lineAnchors.map(function(cue){
   var anchor={line:Number(cue&&cue.line),bar:integer(cue&&cue.bar),occurrence:integer(cue&&cue.occurrence)};
   if(hasSourceChar(cue))anchor.sourceChar=sourceChar(cue.sourceChar);
   if(cue&&Object.prototype.hasOwnProperty.call(cue,'barFraction'))anchor.barFraction=cue.barFraction;
   return anchor;
  });
  if(columns)slide.columns=columns;
  if(Object.prototype.hasOwnProperty.call(item,'barFraction'))slide.barFraction=item.barFraction;
  slide.image=image;slide.alt=text(item.alt);deck.slides.push(slide);
 });
}
function pauseSlide(fields,title,isEnglish){
 return {id:'pause',label:title||'',lines:[text(fields&&fields['repertoire-projector-pause-title']).trim()||(isEnglish?'Pause':'Pause'),text(fields&&fields['repertoire-projector-pause-text']).trim()||(isEnglish?'We will sing again shortly':'Vi synger videre om lidt')],pause:true};
}
var activeSet='$:/temp/huwiki/repertoire/active-setlist';
function programChoices(wiki,title,en){
 if(!wiki||!wiki.allTitles||!wiki.getTiddlerList)return [];
 var model;
 try{model=require('$:/plugins/huwiki/repertoire/model.js');}catch(ignore){return [];}
 if(!model||!model.collections)return [];
 var active=readText(wiki,activeSet),sets=[],books=[];
 model.collections(wiki).forEach(function(record){
  var f=record.fields,ref=f.title,book=f['repertoire-kind']==='orchestra';
  var heading=book?(en?'Full repertoire':'Hele repertoiret')+' · '+(Sources.fields(wiki,ref).name||ref):f.name||ref;
  var entries=model.entries(wiki,ref),names=entries.map(function(id){return text(Sources.fields(wiki,id)['music-title']).trim();}).filter(Boolean);
  if(!names.length)return;
  var item={id:'program:'+ref,kind:'program',ref:ref,heading:heading,entries:entries,names:names,
    group:en?'Programme':'Program',label:heading,priority:ref===active?0:names.indexOf(title)>=0?1:2};
  (book?books:sets).push(item);
 });
 sets.sort(function(a,b){return a.priority-b.priority;});
 return sets.concat(books);
}
function programDeck(deck,item){
 var n=item.names.length,pages=Math.ceil(n/6),count;
 deck.title=item.heading;deck.sourceKind='program';deck.sourceLabel=item.heading;deck.sourceRef=item.ref;
 for(var start=0;start<n;start+=count){
  count=Math.ceil((n-start)/(pages-deck.slides.length));
  var lines=item.names.slice(start,start+count).map(function(name,i){return (start+i+1)+'.  '+name;});
  var label=item.heading+(pages>1?'  ·  '+(deck.slides.length+1)+' / '+pages:'');
  var slide=emptySlide('program-'+start,label,lines);slide.songLines=true;slide.program=true;deck.slides.push(slide);
 }
 return deck;
}
// For a single-voice lyric score with one sung line per written system, derive
// the projector from parsed syllables and exact source-tagged playback events.
// No duplicate transcript or estimated recording-clock offsets are needed.
function abcSungDeck(options,deck,isEnglish){
 var source=String(options.source||'').replace(/\r\n?/g,'\n'),timeline=options.timeline,tune,plan;
 if(!/^\s*w:/m.test(source)||!options.ABC)return null;
 try{var tunes=options.ABC.parseOnly(source);if(tunes.length!==1)return null;tune=tunes[0];
  if(tune.warnings&&tune.warnings.length)return null;
  plan=require('$:/plugins/huwiki/abc/repeat-plan.js').collect(tune);
 }catch(e){return null;}
 if(!plan||plan.voices.length!==1||!plan.voices[0].measures.length)return null;
 var barByChar=Object.create(null),rows=[],section='',ambiguous=false;
 plan.voices[0].measures.forEach(function(measure,i){measure.events.forEach(function(event){
  if(event.el_type==='note'&&Number.isInteger(event.startChar)&&event.startChar>=0)barByChar[event.startChar]=i+1;
 });});
 (tune.lines||[]).forEach(function(line){
  var st=line.staff&&line.staff[0],voice=st&&st.voices&&st.voices[0];if(!voice)return;
  var sung=[],label=section;
  voice.forEach(function(n){
   if(n.el_type==='part'){section=String(n.title||'').trim();label=section;}
   if(n.el_type!=='note'||!n.pitches||!n.lyric)return;
   if(n.lyric.length!==1){ambiguous=true;return;}
   var l=n.lyric[0];if(l&&text(l.syllable).trim())sung.push({note:n,lyric:l});
  });
  if(!sung.length)return;
  var char=sung[0].note.startChar,bar=barByChar[char];
  if(!bar){ambiguous=true;return;}
  var phrase='';
  sung.forEach(function(item){var l=item.lyric;phrase+=l.syllable+(l.divider==='-'?'':' ');});
  rows.push({bar:bar,sourceChar:char,label:label|| (isEnglish?'Lyrics':'Sangtekst'),phrase:phrase.trim()});
 });
 if(ambiguous||!rows.length)return null;
 // Editable screen text is keyed to the original sung notes, not an
 // estimated clock. Keep automatic repeat and tempo handling intact.
 var editable,editFields=options.fields||{},editRef=editFields['repertoire-projector-slides-source'];
 try{editable=editRef&&JSON.parse(readText(options.wiki,editRef));}catch(ignore){}
 if(editable&&editable.sourceAbc===source&&Array.isArray(editable.slides)){
  var edits=Object.create(null);
  editable.slides.forEach(function(slide){(slide.lineAnchors||[]).forEach(function(anchor){
   var line=slide.lines&&slide.lines[anchor.line];
   if(typeof line==='string'&&Number.isInteger(anchor.sourceChar))edits[anchor.sourceChar]=line;
  });});
  rows.forEach(function(row){if(Object.prototype.hasOwnProperty.call(edits,row.sourceChar))row.phrase=edits[row.sourceChar];});
 }
 var timed=timelineValid(timeline),perBar=Object.create(null),items=[];
 rows.forEach(function(row){(perBar[row.bar]||(perBar[row.bar]=[])).push(row);});
 if(timed){
  timeline.entries.forEach(function(entry){
   (perBar[entry.bar]||[]).forEach(function(row){
    var hits=(entry.timingEvents||[]).filter(function(e){return e.startChar===row.sourceChar||(e.startCharArray||[]).indexOf(row.sourceChar)>=0;});
    if(hits.length!==1){ambiguous=true;return;}
    items.push(Object.assign({},row,{occurrence:entry.occurrence,when:hits[0].milliseconds}));
   });
  });
  items.sort(function(a,b){return a.when-b.when;});
  if(ambiguous||!items.length){timed=false;items=[];}
 }
 if(!timed)items=rows.map(function(row){return Object.assign({},row,{occurrence:1});});
 var slides=[],slide=null,last=null;
 items.forEach(function(row){
  if(!slide||slide.lines.length>=4||row.label!==last.label||row.bar<last.bar||row.occurrence!==last.occurrence){
   slide=emptySlide('abc-'+row.bar+'-'+row.sourceChar+'-'+row.occurrence,row.label,[],row.bar,row.occurrence);
   slide.sourceChar=row.sourceChar;slide.lineAnchors=[];slide.songLines=true;slides.push(slide);
  }
  slide.lineAnchors.push({line:slide.lines.length,bar:row.bar,occurrence:row.occurrence,sourceChar:row.sourceChar});
  slide.lines.push(row.phrase);last=row;
 });
 deck.sourceKind='abc-lyrics';deck.sourceLabel=isEnglish?'Lyrics from ABC':'Tekst fra ABC';deck.slides=slides;
 deck.followable=timed&&anchorSlides(slides,timeline);
 if(!deck.followable)deck.warnings.push(isEnglish?'Lyrics will follow when the ABC timing is ready.':'Teksten følger, når ABC-afspillerens tidslinje er klar.');
 return deck;
}
function timedLyrics(deck){
 return !!(deck.followable&&deck.slides.length&&deck.slides.every(function(slide){
  return !slide.image&&!slide.pdfTitle&&!slide.pdfUrl&&slide.lines.length>0&&
   (slide.lines.length===1||(slide.lineCues||[]).length===slide.lines.length);
 }));
}
function textOnly(deck){
 return deck.slides.length>0&&deck.slides.every(function(slide){
  return !slide.image&&slide.lines.length>0;
 });
}
function buildDeck(options){
 options=options||{};
 var fields=options.fields||{},isEnglish=english(options.language),timeline=options.timeline;
 var deck={title:text(options.title)||text(fields.title),sourceKind:'chord-sheet',sourceLabel:isEnglish?'Text from the chord sheet':'Tekst fra akkordarket',versionLabel:'',sourceRef:'',slides:[],warnings:[],followable:false};
 if(/^program:/.test(options.sourceId||'')){
  var program=programChoices(options.wiki,deck.title,isEnglish).find(function(item){return item.id===options.sourceId;});
  return program?programDeck(deck,program):deck;
 }
 var choice=options.sourceId&&Sources.listSources(options.wiki,fields,deck.title,options.language).find(function(item){return item.id===options.sourceId;});
 if(choice&&choice.kind==='pdf')return Sources.pdfDeck(options.wiki,choice,deck.title,options.language);
 if(choice&&choice.kind==='pause')return Object.assign(deck,{sourceKind:'pause',sourceLabel:isEnglish?'Pause screen':'Pauseskærm',slides:[pauseSlide(fields,deck.title,isEnglish)]});
 if(choice&&choice.kind==='custom-reference')fields=Object.assign({},fields,{'repertoire-projector-slides':'','repertoire-projector-slides-source':choice.ref,'repertoire-projector-label':choice.label});
 if(options.sourceId==='text'&&fields['abc-projector-auto-lyrics']==='yes'){var sung=abcSungDeck(options,deck,isEnglish);if(sung)return sung;}
 // Preserve either storage format. Older authored decks carry bar/occurrence
 // anchors without a schema; accept them only if every sung line can follow.
 if(options.sourceId==='text'&&(fields['repertoire-projector-slides']||fields['repertoire-projector-slides-source'])){
  var sung=buildDeck(Object.assign({},options,{sourceId:'custom'}));
  if(timedLyrics(sung)){
   sung.sourceLabel=isEnglish?'ABC lyrics':'Tekst fra akkordarket · følger ABC';
   return sung;
  }
 }
 if(options.sourceId==='text')fields=Object.assign({},fields,{'repertoire-projector-slides':'','repertoire-projector-slides-source':''});
 var inline=text(fields['repertoire-projector-slides']).trim(),reference=text(fields['repertoire-projector-slides-source']).trim();
 if(inline||reference){
  deck.sourceKind=inline?'custom-inline':'custom-tiddler';deck.sourceRef=inline?'':reference;
  deck.versionLabel=text(fields['repertoire-projector-label']).trim();
  customSlides(inline||readText(options.wiki,reference),deck,isEnglish,options.source);
  deck.sourceLabel=[isEnglish?'Own slides':'Egne slides',deck.versionLabel,deck.sourceRef].filter(Boolean).join(' · ');
  deck.followable=!deck.anchorSourceMismatch&&anchorSlides(deck.slides,timeline);
  if(deck.slides.length&&!deck.slides.every(function(slide){return !!slide.columns;})&&!deck.followable&&!deck.anchorSourceMismatch)deck.warnings.push(isEnglish?'Manual slides: the slide and line anchors must match the prepared music timeline exactly.':'Manuelle slides: slide- og linjeankrene skal passe præcist til musikkens klargjorte tidslinje.');
  return deck;
 }
 var resolved=Object.assign({},fields),draftRef=text(fields['repertoire-lyrics-draft-source']).trim();
 if(!resolved['repertoire-lyrics-draft']&&draftRef)resolved['repertoire-lyrics-draft']=readText(options.wiki,draftRef);
 var model;
 try{model=ChordOverview.describe(options.ABC,String(options.source||''),4,resolved);}catch(ignore){
  model={rows:[]};
 }
 var section=-1,lastLabel=null;
 var rows=(model.rows||[]).map(function(row,index){
  var named=!!row.name&&!/^\d+$/.test(row.name),label=named?row.name:(isEnglish?'Section ':'Afsnit ')+row.name;
  if(!named||row.name!==lastLabel)section++;
  lastLabel=named?row.name:null;
  return {index:index,section:section,label:label,
   bars:(row.bars||[]).map(function(bar){return {bar:bar.number,line:(bar.annotations||[]).join(' ').trim()};})};
 }).filter(function(row){return row.bars.some(function(bar){return bar.line;});});
 // A lyric annotation in a song sheet is a sung phrase. The printed
 // number of bars per staff is independent of its line and stanza breaks.
 if(rows.length&&fields['repertoire-sheet-format']==='chords'&&model.annotationMode){
  var indexed=Object.create(null),written=[],groups=[],part=null;
  rows.forEach(function(r){r.bars.forEach(function(b){
   indexed[b.bar]={section:r.section,label:r.label,line:b.line};
   written.push({bar:b.bar,occurrence:1});
  });});
  var timed=timelineValid(timeline);
  (timed?timeline.entries:written).forEach(function(e){
   var m=indexed[e.bar];if(!m)return;
   if(!part||m.section!==part.section||e.bar<=part.lastBar){
    part={section:m.section,label:m.label,items:[]};groups.push(part);
   }
   part.lastBar=e.bar;
   if(m.line)part.items.push({text:m.line,bar:e.bar,occurrence:e.occurrence});
  });
  groups.forEach(function(g){
   var items=g.items,blocks=[];
   // Four-line stanzas stay together. For a long refrain, keep a
   // six-line first half and the five-line answer on separate slides.
   for(var offset=0;offset<items.length;){
    var remaining=items.length-offset;
    var take=remaining<=6?remaining:remaining===11?6:4;
    blocks.push(items.slice(offset,offset+take));offset+=take;
   }
   blocks.forEach(function(block,k){
    var first=block[0],label=g.label;
    if(first.occurrence>1)label+=' · '+(isEnglish?'pass '+first.occurrence:first.occurrence+'. gang');
    if(blocks.length>1)label+=' · '+(k+1)+'/'+blocks.length;
    var slide=emptySlide('section-'+g.section+'-bar-'+first.bar+'-visit-'+first.occurrence,label,block.map(function(b){return b.text;}),first.bar,first.occurrence);
    slide.songLines=true;
    slide.lineAnchors=block.map(function(b,i){return {line:i,bar:b.bar,occurrence:b.occurrence};});
    deck.slides.push(slide);
   });
  });
  deck.followable=timed&&anchorSlides(deck.slides,timeline);
 }else if(rows.length){
  var rowByBar=Object.create(null);
  rows.forEach(function(row){row.bars.forEach(function(bar){rowByBar[bar.bar]={row:row,line:bar.line};});});
  if(timelineValid(timeline)){
   // Follow the performed visits, including repeats and volta jumps. Text
   // from bars not visited on this pass must not leak into its slide.
   var group=null;
   timeline.entries.forEach(function(entry){
    var match=rowByBar[entry.bar];
    if(!match){group=null;return;}
    if(!group||group.section!==match.row.section||entry.bar<=group.lastBar||
       (match.line&&group.row!==match.row.index&&group.slide.lines.length>=4)){
     var occurrence=entry.occurrence;
     var label=match.row.label+(occurrence>1?' · '+(isEnglish?'pass '+occurrence:occurrence+'. gang'):'');
     var slide=emptySlide('section-'+match.row.section+'-bar-'+entry.bar+'-visit-'+entry.occurrence,label,[],entry.bar,entry.occurrence);
     slide.lineAnchors=[];
     deck.slides.push(slide);group={section:match.row.section,row:null,lastBar:entry.bar,slide:slide};
    }
    group.lastBar=entry.bar;
    if(match.line){
     if(group.row!==match.row.index){
      group.row=match.row.index;group.slide.lines.push(match.line);
      group.slide.lineAnchors.push({line:group.slide.lines.length-1,bar:entry.bar,occurrence:entry.occurrence});
     }else group.slide.lines[group.slide.lines.length-1]+=' '+match.line;
    }
   });
   deck.slides=deck.slides.filter(function(slide){return slide.lines.length;});
   deck.followable=anchorSlides(deck.slides,timeline);
  }
  if(!deck.slides.length){
   rows.forEach(function(row){
    var previous=deck.slides[deck.slides.length-1];
    if(!previous||previous.section!==row.section){previous=emptySlide('section-'+row.section,row.label,[],row.bars[0].bar,1);previous.section=row.section;deck.slides.push(previous);}
    previous.lines.push(row.bars.filter(function(bar){return bar.line;}).map(function(bar){return bar.line;}).join(' '));
   });
  }
 }else{
  // byMeasure merges/deduplicates takes. The original ordered lines retain
  // every verse. Recording/draft timestamps are NOT ABC transport anchors.
  var lines=(model.transcription&&model.transcription.lines||[]).map(function(line){return text(line.text);}).filter(function(line){return line.trim();});
  if(lines.length){
   deck.sourceKind='lyrics-draft';deck.sourceRef=draftRef;
   deck.sourceLabel=[isEnglish?'Existing lyric draft':'Eksisterende tekstkladde',draftRef].filter(Boolean).join(' · ');
   for(var i=0;i<lines.length;i+=4)deck.slides.push(emptySlide('text-'+i,(isEnglish?'Text ':'Tekst ')+(Math.floor(i/4)+1),lines.slice(i,i+4)));
  }
 }
 if(!deck.slides.length){
  var abcLines=String(options.source||fields['abc-source']||'').split(/\r?\n/).filter(function(line){return /^\s*[wW]:/.test(line);}).map(function(line){
   return line.replace(/^\s*[wW]:\s*/,'').replace(/\s*%.*/,'').replace(/[*_|]/g,' ').replace(/~+/g,' ').replace(/([^\s])-+\s+(?=\S)/g,'$1').replace(/\s+/g,' ').trim();
  }).filter(Boolean);
  for(var j=0;j<abcLines.length;j+=4)deck.slides.push(emptySlide('verse-'+j,(isEnglish?'Lyrics ':'Sangtekst ')+(1+j/4),abcLines.slice(j,j+4)));
 }
 if(options.sourceId==='text'&&!timedLyrics(deck)){
  deck.slides=[];deck.followable=false;
  deck.warnings.push(isEnglish?'No song text is synced to this performance.':'Ingen sangtekst er synkroniseret med denne afspilning.');
  return deck;
 }
 if(!deck.slides.length)deck.warnings.push(isEnglish?'No projector text in this source. Add your own slides or select a lyric source.':'Ingen projektortekst i denne kilde. Tilføj egne slides eller vælg en tekstkilde.');
 else if(!deck.followable)deck.warnings.push(isEnglish?'Manual slides: this text has no reliable anchors in the prepared music timeline.':'Manuelle slides: teksten har ingen sikre ankre i musikkens klargjorte tidslinje.');
 return deck;
}
function renderSlide(host,slide,options){
 options=options||{};var doc=host.ownerDocument,isEnglish=english(options.language);
 if(options.pause)slide=options.pauseSlide||pauseSlide({},options.title||'',isEnglish);
 if(host.firstChild&&host.firstChild._songFit)host.firstChild._songFit.disconnect();
 while(host.firstChild)host.removeChild(host.firstChild);
 var frame=doc.createElement('div');frame.className='huwabc-projector-slide'+(options.blank?' is-blank':'')+(slide&&slide.pause?' is-pause':'');
 frame.setAttribute('role','group');frame.setAttribute('aria-label',options.blank?(isEnglish?'Black screen':'Sort skærm'):slide&&slide.label||'Slide');
 if(slide)frame.setAttribute('data-projector-slide-id',text(slide.id));
 host.appendChild(frame);
 if(options.blank)return frame;
 if(!slide){var empty=doc.createElement('div');empty.className='huwabc-projector-empty';empty.textContent=isEnglish?'No slide selected':'Intet slide valgt';frame.appendChild(empty);return frame;}
 if(typeof slide.scoreImage==='string'&&slide.scoreImage.indexOf('data:image/svg+xml;charset=utf-8,')===0){
  var score=doc.createElement('img');score.src=slide.scoreImage;score.alt=slide.label;
  frame.style.background='#fff';frame.style.padding='0';frame.style.position='relative';
  score.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:white';
  frame.appendChild(score);
  if(slide.scoreHeight>0){
   var overlay=doc.createElementNS('http://www.w3.org/2000/svg','svg');
   overlay.setAttribute('viewBox','0 0 1024 '+Number(slide.scoreHeight));
   overlay.setAttribute('aria-hidden','true');
   overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
   var marker=doc.createElementNS('http://www.w3.org/2000/svg','line');
   marker.setAttribute('class','huwabc-projector-cursor');marker.setAttribute('stroke','#11805c');
   marker.setAttribute('stroke-width','3');marker.setAttribute('vector-effect','non-scaling-stroke');
   overlay.appendChild(marker);frame.appendChild(overlay);moveMarker(marker,slide.cursor);
  }
  return frame;
 }
 var label=doc.createElement('div');label.className='huwabc-projector-slide-label';label.textContent=text(slide.label);frame.appendChild(label);
 var content=doc.createElement('div');content.className='huwabc-projector-slide-content';frame.appendChild(content);
 if(slide.columns){
  frame.classList.add('is-choir-columns');
  content.classList.add('huwabc-projector-choir');
  content.style.setProperty('--huwabc-choir-columns',String(slide.columns.length));
  var ctx=doc.createElement('canvas').getContext('2d'),widest=1,maxLines=1;
  if(ctx)ctx.font='600 100px system-ui, sans-serif';
  slide.columns.forEach(function(column){
   maxLines=Math.max(maxLines,column.lines.length);
   column.lines.forEach(function(line){
    widest=Math.max(widest,ctx?ctx.measureText(line).width/100:line.length*.56);
   });
   var section=doc.createElement('section'),heading=doc.createElement('h2');
   heading.textContent=column.label;section.appendChild(heading);
   column.lines.forEach(function(line){
    var row=doc.createElement('div');
    if(slide.columns.length===4){
     var n=section.children.length-1;
     row.style.lineHeight='1.45';row.style.whiteSpace='nowrap';
     if(n===options.activeLine&&!options.pause){row.className='is-active';row.setAttribute('aria-current','true');row.style.backgroundColor='#ffdc76';row.style.color='#161624';row.style.fontWeight='700';}
     else if(line==='–')row.style.opacity='.45';
    }
    row.textContent=line||' ';section.appendChild(row);
   });
   content.appendChild(section);
  });
  content.style.setProperty('--huwabc-choir-rows',String(maxLines+1));
  frame.style.setProperty('--huwabc-projector-type',Math.min(3.2,(75/slide.columns.length)/widest,39/(1.35*(maxLines+1.5))).toFixed(2)+'cqw');
  return frame;
 }
 var safeImage=slide.imageTitle?Sources.imageSource(options.wiki,slide.imageTitle,slide.assetVersion):imageUrl(slide.image);
 if(safeImage){var image=doc.createElement('img');image.src=safeImage;image.alt=text(slide.alt);image.className='huwabc-projector-image';content.appendChild(image);}
 else if(slide.pdfTitle||slide.pdfUrl){
  var pdf=Sources.pdfSource(options.wiki,slide.pdfTitle,slide.pdfUrl,slide.assetVersion);
  if(pdf){
   var drive=Sources.drivePreview(pdf);
   if(drive){
    var viewer=doc.createElement('iframe');viewer.src=drive;viewer.className='huwabc-projector-pdf huwabc-projector-drive';viewer.title=slide.label||'PDF';viewer.allowFullscreen=true;content.appendChild(viewer);
   }else{
    var object=doc.createElement('object');object.type='application/pdf';object.className='huwabc-projector-pdf';object.data=pdf+'#page='+Math.max(1,Number(slide.pdfPage)||1)+'&view=Fit&toolbar=0&navpanes=0';
    object.setAttribute('aria-label',slide.label||'PDF');object.tabIndex=-1;
    var fallback=doc.createElement('div');fallback.className='huwabc-projector-empty';fallback.textContent=isEnglish?'This browser cannot display this PDF inline. Select a PDF with page images.':'Browseren kan ikke vise denne PDF indlejret. Vælg en PDF med sidebilleder.';object.appendChild(fallback);content.appendChild(object);
   }
  }
 }
 else{
  var lines=Array.isArray(slide.lines)?slide.lines.filter(function(line){return typeof line==='string';}):[];
  var longest=lines.reduce(function(n,line){return Math.max(n,line.length);},0);
  var size=Math.max(1.7,Math.min(5.8,29/Math.max(4,lines.length),180/Math.max(25,longest)));
  if(slide.songLines&&lines.length){
   // Determine relative type size even before the popup attaches its DOM.
   // Both preview and audience view share the same 16:9 coordinate system.
   frame.classList.add('is-song');
   if(slide.program){
    label.style.color='#ffdc76';label.style.fontSize=Math.min(2.6,132/slide.label.length)+'cqw';
    label.style.textAlign='center';label.style.fontWeight='600';
    content.style.fontVariantNumeric='tabular-nums';
   }
   var ctx=doc.createElement('canvas').getContext('2d');
   if(ctx){
    ctx.font='600 100px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    var widest=lines.reduce(function(w,line){return Math.max(w,ctx.measureText(line).width/100);},1);
    size=Math.min(9,90/widest,43/(1.28*lines.length));
    var gap=lines.length>1?Math.max(0,Math.min(size*.68,(43-size*1.25*lines.length)/(lines.length-1))):0;
    frame.style.setProperty('--sanghu-line-gap',gap.toFixed(3)+'cqw');
   }
  }
  frame.style.setProperty('--huwabc-projector-type',size.toFixed(2)+'cqw');
  var marked=Number.isInteger(options.activeLine)&&options.activeLine>=0&&!options.pause;
  lines.forEach(function(line,i){var item=doc.createElement('div');item.className='huwabc-projector-line'+(marked?(i===options.activeLine?' is-active':i<options.activeLine?' is-past':' is-future'):'');item.textContent=line||'\u00a0';if(marked&&i===options.activeLine)item.setAttribute('aria-current','true');content.appendChild(item);});
  if(slide.songLines&&lines.length){
   // The next-slide thumbnail can be smaller than the browser minimum
   // font size. Measure its actual glyphs once it has a layout box.
   if(slide.program){
    var rows=Array.from(content.children);
    rows.forEach(function(row){row.style.textAlign='left';});
    if(ctx)rows.forEach(function(row){row.style.width=(widest+.35)+'em';});
   }
   function fitSong(){
    if(!content.clientWidth)return;
    var children=Array.from(content.children);
    var widest=Math.max(1,...children.map(function(e){return e.offsetWidth;}));
    var total=children.reduce(function(h,e){return h+e.getBoundingClientRect().height;},0);
    var scale=Math.min(1,content.clientWidth*.985/widest);
    content.style.setProperty('--sanghu-fit',String(scale));
    if(children.length>1){
     var gap=parseFloat(frame.style.getPropertyValue('--sanghu-line-gap'))*frame.clientWidth/100;
     content.style.rowGap=Math.min(gap,Math.max(0,(content.clientHeight-total-2)/(children.length-1)))+'px';
    }
   }
   if(doc.defaultView&&doc.defaultView.ResizeObserver){
    var observer=new doc.defaultView.ResizeObserver(fitSong);observer.observe(frame);
    frame._songFit=observer;
   }
   fitSong();
  }
 }
 return frame;
}
function readState(wiki,title){
 try{var state=JSON.parse(readText(wiki,title||STATE_TITLE)||'null');return state&&Array.isArray(state.slides)&&Number.isInteger(state.index)?state:null;}catch(ignore){return null;}
}
function slideAt(deck,position){
 if(!deck.followable||!Number.isFinite(position))return -1;
 // Keep the first lyric ready during an instrumental introduction, including
 // after a seek back from a later verse. Manual slides never use this lookup.
 var index=0;
 for(var i=0;i<deck.slides.length;i++){if(deck.slides[i].startMilliseconds<=position)index=i;else break;}
 return index;
}
function lineAt(slide,position){
 if(!slide||!Array.isArray(slide.lineCues)||!Number.isFinite(position))return -1;
 var index=-1;slide.lineCues.forEach(function(cue){if(cue.startMilliseconds<=position&&position<cue.endMilliseconds)index=cue.line;});return index;
}
var sourceFields=['title','abc-projector-auto-lyrics','abc-chord-lyrics','repertoire-projector-slides','repertoire-projector-slides-source','repertoire-projector-slide-sources','repertoire-projector-label','repertoire-audio-lyrics','repertoire-lyrics-draft','repertoire-lyrics-draft-source','repertoire-pdf','repertoire-guitar-pdf','repertoire-score-pdf','repertoire-work-title','repertoire-projector-pause-title','repertoire-projector-pause-text'];
// Capture the rendered notation only. SVG stays in an image context, never live HTML.
function scorePages(root){
 if(!root||!root.querySelectorAll)return [];
 var pages=Array.from(root.querySelectorAll('.huwabc-pages-track > .huwabc-page'));
 function systems(page,selector){
  return Array.from(page.querySelectorAll(selector)).filter(function(svg){
   var box=svg.viewBox&&svg.viewBox.baseVal;
   return !svg.ownerSVGElement&&box&&box.width>0&&box.height>0;
  });
 }
 if(pages.length)return pages.map(function(page){return systems(page,'.huwabc-system-block > svg');}).filter(function(row){return row.length;});
 var all=systems(root,'.huwabc-paper svg,svg.abcjs-svg');
 return all.length?[all]:[];
}
function moveMarker(marker,cue){
 if(!marker)return;
 marker.style.display=cue?'':'none';
 if(cue)['x1','x2','y1','y2'].forEach(function(key){marker.setAttribute(key,String(Number(cue[key])));});
}
var cursorSelector='.huwabc-minimal-cursor,.huwabc-follow-line';
function scoreSlides(pages,en){
 return pages.map(function(systems,i){
  var doc=systems[0].ownerDocument,svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),y=12;
  svg.setAttribute('color','#111');
  systems.forEach(function(system){
   var box=system.viewBox.baseVal,height=1000*box.height/box.width,copy=system.cloneNode(true);
   Array.from(copy.querySelectorAll(cursorSelector)).forEach(function(node){node.remove();});
   copy.removeAttribute('style');copy.setAttribute('width','1000');copy.setAttribute('height',String(height));
   copy.setAttribute('x','12');copy.setAttribute('y',String(y));copy.setAttribute('overflow','visible');
   svg.appendChild(copy);y+=height;
  });
  svg.setAttribute('viewBox','0 0 1024 '+(y+12));
  return {id:'score-'+i,label:(en?'Score · Page ':'Noder · Side ')+(i+1),lines:[],
   scoreHeight:y+12,scoreImage:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))};
 });
}
function mount(host,options){
 options=options||{};
 var wiki=options.wiki||(typeof $tw!=='undefined'?$tw.wiki:null),doc=host.ownerDocument,isEnglish=english(options.language);
 var shared=wiki&&owners.get(wiki);if(!shared){shared={owner:null};if(wiki)owners.set(wiki,shared);}
 var owner='projector-'+(++serial),destroyed=false,deck=null,index=0,activeLine=-1,mode='follow',blank=false,paused=false,pauseCard=null,lastSourceKey=null,lastTimeline=null,lastState=null,error='',changedSource=false,sourceId='',choices=[],sourceRevision=0,lastCatalog='';
 var watchedTitles=Object.create(null),activeTitles=Object.create(null),eventBus=typeof $tw!=='undefined'?$tw.eventBus:null;
 function node(tag,className,value){var n=doc.createElement(tag);n.className=className;if(value!==undefined)n.textContent=value;return n;}
 var panel=node('section','huwabc-projector-panel');host.appendChild(panel);
 var toolbar=node('div','huwabc-projector-toolbar');panel.appendChild(toolbar);
 var sourceChoice=node('label','huwabc-projector-content-label'),sourceSelect=node('select','huwabc-projector-source-select');
 sourceSelect.setAttribute('data-projector-action','source');sourceSelect.setAttribute('aria-label',isEnglish?'Projector content':'Projektorindhold');sourceChoice.appendChild(sourceSelect);
 var source=node('p','huwabc-projector-source'),external=node('a','huwabc-projector-external'),active=node('p','huwabc-projector-active');
 source.hidden=true;
 external.target='_blank';external.rel='noopener noreferrer';external.hidden=true;
 var currentLabel=node('div','huwabc-projector-preview-label'),current=node('div','huwabc-projector-preview-current');
 // The preview is part of the working UI, not an off-screen decoration.
 // Keep its status visible even when the projector window is closed.
 current.tabIndex=0;current.setAttribute('aria-label',isEnglish?'Slide preview; arrow keys change slides':'Forhåndsvisning; piletaster skifter slide');
 var controls=node('div','huwabc-projector-controls'),navigation=node('div','huwabc-projector-navigation');
 function button(action,label,parent){var b=node('button','huwabc-projector-'+action,label);b.type='button';b.setAttribute('data-projector-action',action);parent.appendChild(b);return b;}
 var show=button('show',isEnglish?'Open window':'Åbn vindue',controls);
 var pause=button('pause',isEnglish?'Pause screen':'Pauseskærm',controls);pause.setAttribute('aria-pressed','false');
 var black=button('blank',isEnglish?'Black screen':'Sort skærm',controls);black.setAttribute('aria-pressed','false');
 var previous=button('previous',isEnglish?'Previous':'Forrige',navigation),select=node('select','huwabc-projector-select');
 select.setAttribute('data-projector-action','select');select.setAttribute('aria-label',isEnglish?'Choose slide':'Vælg slide');navigation.appendChild(select);
 var pageInput=node('input','huwabc-projector-page');pageInput.type='number';pageInput.inputMode='numeric';pageInput.min='1';pageInput.step='1';pageInput.value='1';pageInput.hidden=true;pageInput.setAttribute('data-projector-action','page');pageInput.setAttribute('aria-label',isEnglish?'PDF page':'PDF-side');navigation.appendChild(pageInput);
 var next=button('next',isEnglish?'Next':'Næste',navigation);
 var follow=button('follow',isEnglish?'Follow again':'Følg igen',controls);
 var status=node('p','huwabc-projector-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 var warnings=node('p','huwabc-projector-warnings'),nextLabel=node('div','huwabc-projector-preview-label',isEnglish?'Next slide':'Næste slide'),nextPreview=node('div','huwabc-projector-preview-next');
 var topRow=node('div','huwabc-projector-top');topRow.appendChild(sourceChoice);topRow.appendChild(show);topRow.appendChild(pause);
 // On iPads the projector panel is inside the narrow, scrollable mixer.
 // Put the CURRENT slide immediately below the source picker; placing it
 // after navigation and controls hid it below the fold.
 toolbar.appendChild(topRow);
 [active,currentLabel,current,status,navigation,controls,warnings,source,external,nextLabel,nextPreview].forEach(function(n){panel.appendChild(n);});
 function owns(){return shared.owner===owner;}
 function windowOpen(){var win=typeof $tw!=='undefined'&&$tw.windows&&$tw.windows[WINDOW_ID];return !!(win&&!win.closed);}
 function getState(){try{return options.getTransportState?options.getTransportState():lastState||{};}catch(ignore){return {};}}
 function getTimeline(){try{return options.getPerformanceTimeline?options.getPerformanceTimeline():null;}catch(ignore){return null;}}
 var scoreObserver=null,systemsByPage=[];
 function scoreMode(){return deck&&deck.sourceKind==='score';}
 function watchScore(pages){
  if(scoreObserver)scoreObserver.disconnect();
  systemsByPage=scoreMode()?pages:[];
  if(!scoreMode()||!doc.defaultView||!doc.defaultView.MutationObserver)return;
  scoreObserver=new doc.defaultView.MutationObserver(function(records){
   if(destroyed||mode!=='follow'||!scoreMode())return;
   var relevant=records.some(function(r){
    if(r.type==='attributes')return r.target.classList.contains('huwabc-page');
    return [r.addedNodes,r.removedNodes].some(function(list){
     return Array.from(list).some(function(n){return n.matches&&n.matches(cursorSelector);});
    });
   });
   if(!relevant)return;
   var before=index;syncScore();
   if(before!==index){publish();paint();return;}
   // Move the existing overlay without serializing every page for each note.
   var cue=deck.slides[index].cursor;
   moveMarker(current.querySelector('.huwabc-projector-cursor'),cue);
   if(owns()&&windowOpen())try{
    moveMarker($tw.windows[WINDOW_ID].document.querySelector('.huwabc-projector-output .huwabc-projector-cursor'),cue);
   }catch(ignore){}
  });
  scoreObserver.observe(options.scoreHost,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
 }
 // Project directly from the performed ABC events, even with a hidden local score.
 var scoreClock=null;
 function timedScore(){
  if(!lastTimeline||!lastTimeline.ok||!lastState||!Number.isFinite(lastState.position))return false;
  if(!scoreClock||scoreClock.timeline!==lastTimeline||scoreClock.pages!==systemsByPage){
   var positions=new Map(),notes=[];
   systemsByPage.forEach(function(group,p){
    var y=12;
    group.forEach(function(svg){
     var box=svg.viewBox.baseVal,scale=1000/box.width;
     positions.set(svg,{page:p,y:y,box:box,scale:scale});
     y+=box.height*scale;
    });
   });
   lastTimeline.entries.forEach(function(entry){
    (entry.timingEvents||[]).forEach(function(ev){
     var node=(ev.elements||[]).flat(Infinity).find(function(n){return n&&positions.has(n.ownerSVGElement);});
     if(!node)return;
     var pos=positions.get(node.ownerSVGElement),box=pos.box;
     var left=Number(ev.left);
     if(!Number.isFinite(left))try{left=node.getBBox().x;}catch(ignore){left=box.x;}
     var x=12+Math.max(0,Math.min(box.width,left-box.x))*pos.scale;
     notes.push({ms:ev.milliseconds,page:pos.page,cursor:{x1:x,x2:x,y1:pos.y+2,y2:pos.y+box.height*pos.scale-2}});
    });
   });
   scoreClock={timeline:lastTimeline,pages:systemsByPage,notes:notes};
  }
  var list=scoreClock.notes;if(!list.length)return false;
  var lo=0,hi=list.length;
  while(lo<hi){var mid=(lo+hi)>>1;if(list[mid].ms<=lastState.position+.01)lo=mid+1;else hi=mid;}
  var hit=list[Math.max(0,lo-1)];
  if(!deck.slides[hit.page])return false;
  if(index!==hit.page&&deck.slides[index])delete deck.slides[index].cursor;
  index=hit.page;deck.slides[index].cursor=hit.cursor;
  return true;
 }
 function syncScore(){
  if(!scoreMode()||mode!=='follow'||!systemsByPage.length)return;
  if(timedScore())return;
  var line=options.scoreHost.querySelector(cursorSelector),svg=line&&line.ownerSVGElement;
  var page=systemsByPage.findIndex(function(group){return group.indexOf(svg)>=0;});
  delete deck.slides[index].cursor;
  if(page<0){
   var activePage=systemsByPage.findIndex(function(group){return group[0].closest('.huwabc-page-active');});
   if(activePage>=0)index=activePage;
   return;
  }
  index=page;
  var y=12,group=systemsByPage[page];
  for(var i=0;group[i]!==svg;i++){var v=group[i].viewBox.baseVal;y+=1000*v.height/v.width;}
  var box=svg.viewBox.baseVal,scale=1000/box.width,cue={};
  ['x1','x2','y1','y2'].forEach(function(k){
   var horizontal=k[0]==='x';
   cue[k]=(horizontal?12:y)+(Number(line.getAttribute(k))-(horizontal?box.x:box.y))*scale;
  });
  deck.slides[index].cursor=cue;
 }
 function followReady(){return scoreMode()?!!scoreObserver:!!(deck&&deck.followable&&(!lastState||lastState.available!==false));}
 function writeState(state){
  if(!wiki||typeof wiki.addTiddler!=='function')throw new Error(isEnglish?'This wiki cannot update the projector.':'Denne wiki kan ikke opdatere projektoren.');
  var value=JSON.stringify(state);if(readText(wiki,STATE_TITLE)===value)return;
  var fields={title:STATE_TITLE,type:'application/json',text:value};
  wiki.addTiddler(typeof $tw!=='undefined'&&$tw.Tiddler?new $tw.Tiddler(fields):fields);
 }
 function publish(){
  if(!owns()||!deck)return false;
  try{writeState({version:2,owner:owner,title:deck.title,sourceKind:deck.sourceKind,sourceLabel:deck.sourceLabel,slides:deck.slides,index:index,activeLine:activeLine,mode:mode,blank:blank,pause:paused,pauseSlide:pauseCard,language:options.language||'da'});return true;}
  catch(e){error=e.message||String(e);return false;}
 }
 function release(){
  if(!owns())return;
  shared.resume=deck&&deck.followable&&mode==='follow'&&windowOpen()&& !blank&&!paused?{title:deck.title,source:sourceId}:null;
  shared.owner=null;
  var state=readState(wiki);
  if(state&&state.owner===owner){state.owner='';state.mode='manual';try{writeState(state);}catch(ignore){}}
 }
 function paint(){
  if(destroyed||!deck)return;
  source.textContent=deck.sourceLabel;
  var output=readState(wiki),open=windowOpen(),other=output&&output.title&&!owns();
  active.textContent=other?(open?(isEnglish?'On screen: ':'På skærmen: '):(isEnglish?'Last projector song (window closed): ':'Seneste projektorsang (vinduet er lukket): '))+output.title:'';active.hidden=!other;
  currentLabel.textContent=owns()&&open?(isEnglish?'On screen':'På skærmen'):(isEnglish?'Prepared':'Klargjort');
  currentLabel.title=deck.title;current.setAttribute('aria-label',(isEnglish?'Slide preview: ':'Forhåndsvisning: ')+deck.title);
  show.textContent=open?(isEnglish?'Show in window':'Vis i vindue'):(isEnglish?'Open window':'Åbn vindue');
  show.title=isEnglish?'Show this content in a separate projector window':'Vis dette indhold i et separat projektorvindue';
  sourceSelect.value=sourceId;
  select.value=String(index);
  renderSlide(current,deck.slides[index],{wiki:wiki,blank:blank,pause:paused,pauseSlide:pauseCard,title:deck.title,activeLine:activeLine,language:options.language});
  renderSlide(nextPreview,deck.slides[index+1],{wiki:wiki,language:options.language});
  nextLabel.hidden=nextPreview.hidden=paused||deck.manualDocument||index+1>=deck.slides.length;
  var page=deck.manualDocument&&deck.slides[0]?deck.slides[0].pdfPage:0;
  previous.disabled=deck.manualDocument?page<=1:index<=0;next.disabled=deck.manualDocument?!!deck.pageCount&&page>=deck.pageCount:index>=deck.slides.length-1;
  previous.hidden=next.hidden=!!deck.externalViewer;
  select.hidden=!!deck.manualDocument;pageInput.hidden=!deck.manualDocument||!!deck.externalViewer;
  if(deck.manualDocument){pageInput.value=String(page);if(deck.pageCount)pageInput.max=String(deck.pageCount);else pageInput.removeAttribute('max');}
  select.disabled=!deck.slides.length;show.disabled=!deck.slides.length&&!paused&&!blank;
  var synced=deck.followable&&!scoreMode()&&typeof options.seekABC==='function';
  follow.disabled=!followReady();follow.hidden=!followReady()||(!synced&&mode==='follow');
  follow.textContent=synced?(isEnglish?'Follow ABC':'Følg ABC'):(isEnglish?'Follow again':'Følg igen');
  follow.setAttribute('aria-pressed',String(mode==='follow'&&followReady()));
  if(synced&&followReady()&&deck.slides[index]&&!blank&&!paused){
   var cues=deck.slides[index].lineCues||[];
   current.querySelectorAll('.huwabc-projector-line').forEach(function(line,i){
    if(!cues[i])return;
    line.style.cursor='pointer';line.title=isEnglish?'Go to this line in the score':'Hop til linjen i ABC-noderne';
    line.setAttribute('role','button');line.tabIndex=0;
    function jump(e){
     if(e.type==='keydown'&&e.key!=='Enter'&&e.key!==' ')return;
     e.preventDefault();e.stopPropagation();
     if(options.seekABC(cues[i].startMilliseconds))resume();
    }
    line.addEventListener('click',jump);line.addEventListener('keydown',jump);
   });
  }
  black.setAttribute('aria-pressed',String(blank));
  pause.setAttribute('aria-pressed',String(paused));pause.textContent=paused?(isEnglish?'Resume display':'Vis indhold igen'):(isEnglish?'Pause screen':'Pauseskærm');
  black.textContent=blank?(isEnglish?'Restore slide':'Vis slide igen'):(isEnglish?'Black screen':'Sort skærm');
  var following=mode==='follow'&&followReady();
  var detail=following?(isEnglish?'Follows music':'Følger musikken'):(isEnglish?'Manual':'Manuel');
  if(following&&!scoreMode()&&activeLine>=0)detail+=' · '+(isEnglish?'Line ':'Linje ')+(activeLine+1);
  if(blank)detail+=' · '+(isEnglish?'Black screen':'Sort skærm');
  else if(paused)detail+=' · '+(isEnglish?'Pause screen':'Pauseskærm');
  if(deck.externalViewer)detail+=' · '+(isEnglish?'Google Drive viewer':'Google Drev-viser');
  else if(deck.manualDocument)detail+=' · '+(isEnglish?'Page ':'Side ')+page+(deck.pageCount?' / '+deck.pageCount:'');
  else if(deck.slides.length)detail+=' · '+(index+1)+' / '+deck.slides.length;
  if(output&&!open)detail+=' · '+(isEnglish?'Projector window closed':'Projektorvinduet er lukket');
  if(changedSource)detail+=' · '+(isEnglish?'Source changed. Choose Show to send it.':'Kilden er ændret. Vælg Vis for at sende den ud.');
  status.textContent=error||currentLabel.textContent+' · '+detail;status.classList.toggle('is-error',!!error);
  warnings.textContent=deck.warnings.join(' ');warnings.hidden=!warnings.textContent;
 }
 function selectionOptions(){
  while(select.firstChild)select.removeChild(select.firstChild);
  deck.slides.forEach(function(slide,i){var option=doc.createElement('option');option.value=String(i);option.textContent=(i+1)+'. '+slide.label;select.appendChild(option);});
 }
 function contentOptions(){
  var key=JSON.stringify(choices.map(function(item){return [item.id,item.label,item.group];}));if(key===lastCatalog)return;lastCatalog=key;
  while(sourceSelect.firstChild)sourceSelect.removeChild(sourceSelect.firstChild);
  var groups=Object.create(null);
  choices.forEach(function(item){var group=groups[item.group];if(!group){group=doc.createElement('optgroup');group.label=item.group;groups[item.group]=group;sourceSelect.appendChild(group);}var option=doc.createElement('option');option.value=item.id;option.textContent=item.label;group.appendChild(option);});
 }
 function refresh(){
  if(destroyed)return;
  var fields={},sourceValue=String(options.source||''),timeline=getTimeline();
  try{fields=options.getFields?options.getFields()||{}:(wiki&&wiki.getTiddler&&wiki.getTiddler(options.title)||{}).fields||{};
   if(options.getSource)sourceValue=String(options.getSource()||'');
  }catch(e){error=isEnglish?'The song source could not be refreshed.':'Sangkilden kunne ikke opdateres.';paint();return;}
  choices=Sources.listSources(wiki,fields,options.title||fields.title,options.language);
  var lyricsDeck=buildDeck({wiki:wiki,ABC:options.ABC,title:options.title||fields.title,source:sourceValue,fields:fields,timeline:timeline,language:options.language,sourceId:'text'});
  choices=choices.filter(function(item){
   if(item.id==='text')return lyricsDeck.sourceKind==='abc-lyrics'?lyricsDeck.slides.length>0:timedLyrics(lyricsDeck);
   if(item.kind!=='custom'&&item.kind!=='custom-reference')return true;
   var custom=buildDeck({wiki:wiki,ABC:options.ABC,title:options.title||fields.title,source:sourceValue,fields:fields,timeline:timeline,language:options.language,sourceId:item.id});
   return custom.slides.length>0&&(!textOnly(custom)||timedLyrics(custom));
  });

  if(lyricsDeck.sourceKind==='abc-lyrics')choices=choices.map(function(item){return item.id==='text'?Object.assign({},item,{label:lyricsDeck.sourceLabel}):item;});
  var driveId=String(fields['repertoire-drive-id']||'').trim();
  if(/^[A-Za-z0-9_-]{10,200}$/.test(driveId))choices.splice(1,0,{id:'drive:'+driveId,kind:'drive',group:isEnglish?'Song':'Nummeret',label:(isEnglish?'Recording · ':'Optagelse · ')+(fields['repertoire-drive-filename']||fields.title)});
  var programs=programChoices(wiki,options.title||fields.title,isEnglish);
  var clip=options.getVideo&&options.getVideo();
  if(clip&&clip.id)choices.splice(1,0,{id:'youtube:'+clip.id,kind:'youtube',group:isEnglish?'Song':'Nummeret',label:clip.title+' · YouTube'});
  var pages=scorePages(options.scoreHost);
  if(pages.length)choices.unshift({id:'score',kind:'score',group:isEnglish?'Song':'Nummeret',label:isEnglish?'Sheet music':'Noder'});
  choices.splice(1,0,...programs);contentOptions();
  // Pick a useful first preview. Many imported chord-only songs have NO
  // lyric annotations, but do have their own printable score PDF.
  // Never default to an unrelated PDF from another repertoire song.
  if(!sourceId||!choices.some(function(choice){return choice.id===sourceId;})){
   var ownPdf=choices.find(function(choice){return choice.kind==='pdf'&&choice.ref===text(fields['repertoire-pdf']);});
   var fallback=choices.find(function(choice){return choice.id==='text';})||
    choices.find(function(choice){return choice.id==='custom';})||ownPdf||
    choices.find(function(choice){return choice.kind==='score'||choice.kind==='pdf'||choice.kind==='program';})||
    choices.find(function(choice){return choice.id==='pause';})||choices[0];
   sourceId=fallback?fallback.id:'text';
  }
  var selected=choices.find(function(choice){return choice.id===sourceId;});
  pauseCard=pauseSlide(fields,options.title||fields.title,isEnglish);
  watchedTitles=Object.create(null);
  activeTitles=Object.create(null);
  [options.title,fields.title,fields['repertoire-projector-slides-source'],fields['repertoire-lyrics-draft-source']].forEach(function(title){if(title)watchedTitles[String(title)]=true;});
  Object.keys(watchedTitles).forEach(function(title){activeTitles[title]=true;});
  choices.forEach(function(choice){if(choice.ref)watchedTitles[choice.ref]=true;});
  watchedTitles[activeSet]=true;
  programs.forEach(function(p){p.entries.forEach(function(id){watchedTitles[id]=true;});});
  if(selected&&selected.ref)activeTitles[selected.ref]=true;
  if(selected&&selected.kind==='pdf')Sources.pageTitles(wiki,selected.ref).forEach(function(title){watchedTitles[title]=true;activeTitles[title]=true;});
  var refs=[fields['repertoire-projector-slides-source'],fields['repertoire-lyrics-draft-source']].map(function(ref){return ref?readText(wiki,String(ref)):'';});
  var sourceKey=JSON.stringify([sourceValue,sourceFields.map(function(name){return fields[name]||'';}),refs,sourceId,sourceRevision,selected&&selected.names]);
  var changed=lastSourceKey!==null&&sourceKey!==lastSourceKey;
  var url=httpsUrl(fields['repertoire-projector-external-url']);
  external.hidden=!url;external.removeAttribute('href');
  if(url){external.href=url;external.textContent=text(fields['repertoire-projector-external-label']).trim()||(isEnglish?'Open external slide source':'Åbn ekstern slidekilde');}
  if(!deck||sourceKey!==lastSourceKey||timeline!==lastTimeline){
   if(changed&&owns()){release();changedSource=true;}
   var old=deck,oldId=old&&old.slides[index]&&old.slides[index].id;
   var nextDeck=sourceId==='score'?{title:options.title||fields.title,sourceKind:'score',sourceLabel:selected.label,warnings:[],followable:false,slides:scoreSlides(pages,isEnglish)}:sourceId==='text'?lyricsDeck:selected&&selected.kind==='drive'?{title:fields.title,sourceKind:'drive',sourceLabel:selected.label,warnings:[],followable:false,slides:[{id:selected.id,label:selected.label,lines:[fields.title,selected.label],driveId:driveId}]}:selected&&selected.kind==='youtube'?{title:clip.title,sourceKind:'youtube',sourceLabel:'YouTube',warnings:[],followable:false,slides:[{id:selected.id,label:clip.title,lines:[clip.title,'YouTube'],youtubeId:clip.id,start:clip.start}]}:buildDeck({wiki:wiki,ABC:options.ABC,title:options.title||fields.title,source:sourceValue,fields:fields,timeline:timeline,language:options.language,sourceId:sourceId});
   // An unavailable clock freezes the existing performed deck. It must not
   // replace a repeated verse with a guessed written-order slide mid-song.
   if(old&&!changed&&old.followable&&!timelineValid(timeline))nextDeck=Object.assign({},old,{followable:false,warnings:nextDeck.warnings});
   deck=nextDeck;lastSourceKey=sourceKey;lastTimeline=timeline;
   index=changed?0:Math.max(0,deck.slides.findIndex(function(slide){return slide.id===oldId;}));
   if(changed){mode='follow';blank=false;paused=false;}
   selectionOptions();
   lastState=getState();
   watchScore(pages);
   if(scoreMode())syncScore();
   else if(mode==='follow'&&followReady()){var at=slideAt(deck,Number(lastState.position));if(at>=0)index=at;}
   activeLine=mode==='follow'&&followReady()?lineAt(deck.slides[index],Number(lastState.position)):-1;
   if(owns())publish();
  }
  paint();
 }
 function choose(nextIndex){
  if(destroyed||!deck||!deck.slides.length)return;
  var target=Math.max(0,Math.min(deck.slides.length-1,Number(nextIndex)||0));
  // Lyrics anchored to the performed ABC timeline share its transport.
  // Non-synchronised sources and score/PDF/program slides keep manual navigation.
  var slide=deck.slides[target];
  if(!scoreMode()&&deck.followable&&followReady()&&typeof options.seekABC==='function'&&Number.isFinite(slide.startMilliseconds)){
   if(options.seekABC(slide.startMilliseconds)){resume();return;}
  }
  if(scoreMode())delete deck.slides[index].cursor;
  index=target;mode='manual';activeLine=-1;error='';publish();paint();
 }
 function pageTo(value){
  if(!deck||!deck.manualDocument||deck.externalViewer||!deck.slides[0])return;
  var page=Math.max(1,Math.floor(Number(value)||1));if(deck.pageCount)page=Math.min(deck.pageCount,page);
  deck.slides[0].pdfPage=page;deck.slides[0].label=(isEnglish?'Page ':'Side ')+page+(deck.pageCount?' / '+deck.pageCount:'');mode='manual';activeLine=-1;error='';publish();paint();
 }
 function open(){
  if(destroyed||!deck||!deck.slides.length&&!paused&&!blank)return;
  error='';
  if(!wiki||typeof wiki.addTiddler!=='function'||typeof $tw==='undefined'||!$tw.rootWidget||typeof $tw.rootWidget.dispatchEvent!=='function'){
   error=isEnglish?'The projector window is unavailable in this view.':'Projektorvinduet er ikke tilgængeligt i denne visning.';paint();return;
  }
  try{
   $tw.rootWidget.dispatchEvent({type:'tm-open-window',param:STATE_TITLE,tiddlerTitle:options.title,paramObject:{windowID:WINDOW_ID,template:WINDOW_TEMPLATE,windowTitle:isEnglish?'Music projector':'Musikprojektor',width:'1280',height:'720'}});
   var win=$tw.windows&&$tw.windows[WINDOW_ID];
   if(!win||win.closed)throw new Error(isEnglish?'The projector window was blocked. Allow pop-up windows and try Show again.':'Projektorvinduet blev blokeret. Tillad popupvinduer og prøv Vis igen.');
   var previousOwner=shared.owner;shared.resume=null;shared.owner=owner;
   if(publish()){
    changedSource=false;
    if((deck.sourceKind==='youtube'||deck.sourceKind==='drive')&&options.stopLocal)options.stopLocal();
    if(deck.sourceKind==='youtube'&&options.onYoutubeSource)options.onYoutubeSource();
   }else shared.owner=previousOwner;
  }catch(e){error=e.message||String(e);}
  paint();
 }
 function resume(){
  if(!deck)return;
  lastState=getState();if(!followReady()){paint();return;}
  if(!owns()&&windowOpen()&&deck.followable){
   var output=readState(wiki);
   if(output&&output.title===deck.title&&!output.blank&&!output.pause&&output.sourceKind===deck.sourceKind){
    shared.owner=owner;shared.resume=null;changedSource=false;
   }
  }
  mode='follow';error='';if(scoreMode()){syncScore();publish();paint();return;}var at=slideAt(deck,Number(lastState.position));if(at>=0)index=at;activeLine=lineAt(deck.slides[index],Number(lastState.position));publish();paint();
 }
 function toggleBlack(){blank=!blank;error='';publish();paint();}
 function togglePause(){paused=!paused;blank=false;error='';publish();paint();}
 function changeSource(){
  var requested=sourceSelect.value,clip=options.getVideo&&options.getVideo(),live=owns()&&windowOpen();
  if(clip&&clip.id&&requested==='youtube:'+clip.id){
   var pos=options.videoPosition&&options.videoPosition();
   openYoutube(clip,pos?pos.time:clip.start);return;
  }
  sourceId=requested;error='';refresh();
  if(requested.indexOf('drive:')===0||live){blank=false;paused=false;open();}
 }
 function keydown(event){
  if(event.altKey||event.ctrlKey||event.metaKey||!event.target)return;
  var tag=String(event.target.tagName||'').toLowerCase();
  if(tag==='select'||tag==='input'||tag==='textarea'||event.target.isContentEditable)return;
  var amount=null;
  if(event.key==='ArrowRight'||event.key==='PageDown')amount=index+1;
  if(event.key==='ArrowLeft'||event.key==='PageUp')amount=index-1;
  if(event.key==='Home')amount=0;
  if(event.key==='End')amount=deck.slides.length-1;
  if(amount!==null){event.preventDefault();event.stopPropagation();if(deck.manualDocument){if(event.key==='Home')pageTo(1);else if(event.key==='End'){if(deck.pageCount)pageTo(deck.pageCount);}else pageTo(deck.slides[0].pdfPage+(event.key==='ArrowLeft'||event.key==='PageUp'?-1:1));}else choose(amount);}
 }
 function onChange(changes){
  if(destroyed)return;
  if(Object.keys(watchedTitles).some(function(title){return !!changes[title];})){if(Object.keys(activeTitles).some(function(title){return !!changes[title]&&title!==options.title;}))sourceRevision++;refresh();}
  else if(Object.keys(changes).some(function(title){var f=Sources.fields(wiki,title);return f.type==='application/pdf'||['setlist','orchestra','orchestra-item'].indexOf(f['repertoire-kind'])>=0;}))refresh();
  else if(changes[STATE_TITLE])paint();
 }
 function onWindow(event){if(!destroyed&&event&&event.windowID===WINDOW_ID)paint();}
 function onPrevious(){if(deck.manualDocument)pageTo(deck.slides[0].pdfPage-1);else choose(index-1);}function onNext(){if(deck.manualDocument)pageTo(deck.slides[0].pdfPage+1);else choose(index+1);}function onSelect(){choose(Number(select.value));}function onPage(){pageTo(pageInput.value);}
 show.addEventListener('click',open);previous.addEventListener('click',onPrevious);next.addEventListener('click',onNext);
 select.addEventListener('change',onSelect);follow.addEventListener('click',resume);black.addEventListener('click',toggleBlack);
 sourceSelect.addEventListener('change',changeSource);pause.addEventListener('click',togglePause);pageInput.addEventListener('change',onPage);
 current.addEventListener('keydown',keydown);navigation.addEventListener('keydown',keydown);controls.addEventListener('keydown',keydown);
 if(wiki&&typeof wiki.addEventListener==='function')wiki.addEventListener('change',onChange);
 if(eventBus&&typeof eventBus.on==='function'){eventBus.on('window:opened',onWindow);eventBus.on('window:closed',onWindow);}
 refresh();
 function openYoutube(clip,time){
  sourceId='youtube:'+clip.id;refresh();
  if(!deck||!deck.slides[0]||deck.slides[0].youtubeId!==clip.id)return false;
  deck.slides[0].signedPlayer=!options.youtubeLogin||options.youtubeLogin();deck.slides[0].start=Math.max(0,Math.floor(time)||0);blank=false;paused=false;open();
  return error||owns()&&windowOpen();
 }
 return {element:panel,refresh:refresh,openYoutube:openYoutube,updateTransport:function(state){
  if(destroyed)return;
  var wasReady=followReady();
  if(getTimeline()!==lastTimeline)refresh();
  lastState=state||getState();
  if(scoreMode()){
   if(mode!=='follow')return;
   var prior=index,oldMark=deck.slides[index]&&deck.slides[index].cursor;
   syncScore();
   if(index!==prior){publish();paint();}
   else if(deck.slides[index]&&oldMark!==deck.slides[index].cursor){
    var marker=deck.slides[index].cursor;
    moveMarker(current.querySelector('.huwabc-projector-cursor'),marker);
    if(owns()&&windowOpen())try{
     moveMarker($tw.windows[WINDOW_ID].document.querySelector('.huwabc-projector-output .huwabc-projector-cursor'),marker);
    }catch(ignore){}
   }
   return;
  }
  // Restore an open lyric projection after the same song moves between readers.
  var carry=shared.resume;
  if(!shared.owner&&carry&&deck&&deck.title===carry.title&&sourceId===carry.source&&
     windowOpen()&&lastState.playing&&mode==='follow'&&followReady()){
   shared.owner=owner;shared.resume=null;changedSource=false;
   index=Math.max(0,slideAt(deck,Number(lastState.position)));
   activeLine=lineAt(deck.slides[index],Number(lastState.position));publish();paint();
  }
  if(mode==='follow'&&followReady()){
   var at=slideAt(deck,Number(lastState.position)),line=lineAt(deck.slides[at>=0?at:index],Number(lastState.position));if(at>=0&&(at!==index||line!==activeLine)){index=at;activeLine=line;publish();paint();return;}
  }
  if(wasReady!==followReady())paint();
 },destroy:function(){
  if(destroyed)return;release();destroyed=true;if(scoreObserver)scoreObserver.disconnect();
  if(wiki&&typeof wiki.removeEventListener==='function')wiki.removeEventListener('change',onChange);
  if(eventBus&&typeof eventBus.off==='function'){eventBus.off('window:opened',onWindow);eventBus.off('window:closed',onWindow);}
  show.removeEventListener('click',open);previous.removeEventListener('click',onPrevious);next.removeEventListener('click',onNext);
  select.removeEventListener('change',onSelect);follow.removeEventListener('click',resume);black.removeEventListener('click',toggleBlack);
  sourceSelect.removeEventListener('change',changeSource);pause.removeEventListener('click',togglePause);pageInput.removeEventListener('change',onPage);
  current.removeEventListener('keydown',keydown);navigation.removeEventListener('keydown',keydown);controls.removeEventListener('keydown',keydown);
  if(panel.parentNode)panel.parentNode.removeChild(panel);
 }};
}
exports.STATE_TITLE=STATE_TITLE;exports.WINDOW_ID=WINDOW_ID;exports.WINDOW_TEMPLATE=WINDOW_TEMPLATE;
exports.buildDeck=buildDeck;exports.timedLyrics=timedLyrics;exports.renderSlide=renderSlide;exports.readState=readState;exports.mount=mount;exports.lineAt=lineAt;
})();
