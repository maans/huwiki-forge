/*\
title: $:/plugins/huwiki/repertoire/model.js
type: application/javascript
module-type: library
\*/
(function() {
"use strict";
// A piece is stored only once. An orchestra item points at that piece; a
// setlist points at orchestra items. Neither copies the original score.
var KIND="repertoire-kind", ROOT="Repertoire";
var SongViews={choices:function(){return [];}};
try{if(typeof require==="function"){var views=require("$:/plugins/huwiki/abc/song-views.js");if(views&&views.choices)SongViews=views;}}catch(ignore){}
var Recordings=null;try{if(typeof require==="function")Recordings=require("$:/plugins/huwiki/abc/mini-recording.js");}catch(ignore){}
// With an older ABC Musik, files on Drive are used as before.
var DriveFile=null;try{if(typeof require==="function")DriveFile=require("$:/plugins/huwiki/abc/drive-file.js");}catch(ignore){}
if(!DriveFile||!DriveFile.uses)DriveFile={uses:function(){return false;},ready:function(){return null;},eager:function(){return false;},size:function(){return 0;}};
function normalized(s) {return String(s||"").trim().replace(/\s+/g," ");}
function all(wiki) {return wiki.allTitles().map(function(title){return wiki.getTiddler(title);}).filter(Boolean);}
function byKind(wiki,kind) {return all(wiki).filter(function(t){return t.fields[KIND]===kind;});}
// Without a modified date a tiddler is missing from the wiki's own "Recent" list.
function modification(wiki){return wiki.getModificationFields?wiki.getModificationFields():{};}
function create(wiki,fields){wiki.addTiddler(new $tw.Tiddler(wiki.getCreationFields(),modification(wiki),fields));}
function update(wiki,tiddler,fields){wiki.addTiddler(new $tw.Tiddler(tiddler,modification(wiki),fields));}
function orchestras(wiki){return byKind(wiki,"orchestra").sort(function(a,b){return (a.fields.name||a.fields.title).localeCompare(b.fields.name||b.fields.title);});}
function orchestra(wiki,name){
 name=normalized(name);if(!name)throw Error("Skriv orkestrets navn.");
 var old=orchestras(wiki).find(function(t){return (t.fields.name||"").toLocaleLowerCase()===name.toLocaleLowerCase();});
 if(old)return old.fields.title;
 var title=ROOT+"/Orkestre/"+encodeURIComponent(name);
 if(wiki.tiddlerExists(title))throw Error("Orkestrets id bruges allerede.");
 create(wiki,{title:title,"repertoire-kind":"orchestra",name:name,text:""});
 return title;
}
function parseTitles(text){
 var seen=Object.create(null);
 return String(text||"").split(/\r?\n/).map(function(line){
  return normalized(line.replace(/^\s*(?:[•*–-]|\d+[.)])\s+/,"").split("\t")[0]);
 }).filter(function(s){if(!s)return false;var k=s.toLocaleLowerCase();if(seen[k])return false;seen[k]=true;return true;});
}
function category(tiddler){
 var f=tiddler&&tiddler.fields||tiddler||{};
 return String(f["repertoire-category"]||"").toLowerCase()==="leadsheet"||String(f["repertoire-has-leadsheet"]||"").toLowerCase()==="yes"?"leadsheet":"";
}
function work(wiki,value){
 var t=typeof value==="string"?wiki.getTiddler(value):value;
 if(t&&t.fields[KIND]==="orchestra-item")t=wiki.getTiddler(t.fields["music-title"]);
 return t;
}
function abcAvailable(t){var f=t&&t.fields||{};return typeof f["abc-source"]==="string"&&!!f["abc-source"].trim()||f.type==="text/vnd.abc"&&!!String(f.text||"").trim();}
function pdfReference(wiki,value){var ref=String(value||""),asset=ref&&wiki.getTiddler(ref);if(asset&&asset.fields.type==="application/pdf"&&!asset.fields._canonical_uri&&String(asset.fields.text||"").trim())return require("$:/plugins/huwiki/abc/embedded-pdf.js").reference(wiki,ref);return asset?String(asset.fields._canonical_uri||""):ref;}
function configuredRole(wiki){return wiki.getTiddlerText?String(wiki.getTiddlerText("$:/config/maans/repertoire/default-source-role","")||""):"";}
var viewLabels={lyrics:"Tekst med akkorder",chords:"Akkordskema",notation:"Noder (ABC)",leadsheet:"Leadsheet (ABC)",guitar:"Guitar (PDF)","chord-stabs":"Guitar · chord stabs (ABC)",score:"Partitur (PDF)",abc:"ABC",pdf:"PDF",recording:"Optagelse",youtube:"YouTube"};
// Reuse existing media references. A Drive preview is constructed from its ID;
// the saved iframe markup is never inserted into the musician's reader.
function driveRecording(value){
 var text=String(value||'').trim().replace(/&amp;/gi,'&'),match,id='',resourceKey='';
 if(!/^https:\/\/drive\.google\.com\//i.test(text))return null;
 if((match=/^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,200})(?:\/(?:view|preview))?\/?(?:[?#]|$)/i.exec(text)))id=match[1];
 else if(/^https:\/\/drive\.google\.com\/(?:open|uc)\?/i.test(text)&&(match=/[?&]id=([A-Za-z0-9_-]{10,200})(?:[&#]|$)/.exec(text)))id=match[1];
 if(!id)return null;
 if((match=/[?&]resourcekey=([A-Za-z0-9_-]{1,200})(?:[&#]|$)/i.exec(text)))resourceKey=match[1];
 return {id:id,resourceKey:resourceKey};
}
// Google's own page for a file is no address that a player can open.
function drivePage(src){return /^https:\/\/drive\.google\.com\/file\/d\//i.test(src)?driveRecording(src):null;}
function audioSource(value){
 var src=String(value||'').trim();
 if(/[\u0000-\u001f\u007f\\]/.test(src))return '';
 if(/^https:\/\/[^\s\/?#@]+(?:[\/?#]|$)/i.test(src)||/^\.\//.test(src)||/^\/(?!\/)/.test(src))return src;
 if(/^data:audio\/[a-z0-9.+-]+;base64,[a-z0-9+/=\s]+$/i.test(src))return src;
 return '';
}
function recordingVersions(text,currentId,raw){
 text=String(text||'');
 var section=/<section\b[^>]*\bclass\s*=\s*(?:"[^"]*\bolav-drive-versions\b[^"]*"|'[^']*\bolav-drive-versions\b[^']*')[^>]*>([\s\S]*?)<\/section>/i.exec(text),out=[],seen=Object.create(null),match,regions=section?section[1]:'';
 function add(title,url){
  var ref=driveRecording(url);if(!ref||ref.id===currentId||seen[ref.id])return;seen[ref.id]=true;
  out.push({title:String(title||'Anden optagelse'),url:'https://drive.google.com/file/d/'+ref.id+'/view'+(ref.resourceKey?'?resourcekey='+ref.resourceKey:'')});
 }
 var entries;try{entries=typeof raw==='string'?JSON.parse(raw):raw;}catch(ignore){}
 if(Array.isArray(entries))entries.forEach(function(entry){if(entry&&typeof entry==='object')add(entry.title,entry.url);});
 var originals=/<p\b[^>]*\bclass\s*=\s*(?:"[^"]*\bolav-drive-alt\b[^"]*"|'[^']*\bolav-drive-alt\b[^']*')[^>]*>([\s\S]*?)<\/p>/gi;
 while((match=originals.exec(text)))regions+='\n'+match[1];
 if(!regions)return out;
 var links=/<a\b[^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>([\s\S]*?)<\/a>/gi;
 while((match=links.exec(regions))){
  var title=match[3].replace(/<[^>]*>/g,'').replace(/&(?:amp|lt|gt|quot|apos);/gi,function(entity){return {'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"}[entity.toLowerCase()];}).trim();
  add(title,match[1]||match[2]);
 }
 return out;
}
function recording(wiki,value,seen){
 var t=work(wiki,value),f=t&&t.fields||{},title=String(f['repertoire-audio-title']||f.caption||f.title||''),sourceTitle=f.title||'';
 seen=seen||Object.create(null);if(!t||seen[sourceTitle])return null;seen[sourceTitle]=true;
 var explicit=String(f['repertoire-audio']||'').trim(),local=audioSource(f['repertoire-audio-local']);
 if(local&&!/^\.\//.test(local))local='';
 function versions(currentId,inherited){
  var list=recordingVersions(f.text,currentId,f['repertoire-audio-versions']);
  return inherited&&inherited.length?recordingVersions('',currentId,list.concat(inherited)):list;
 }
 function nativeVersions(inherited){
  var list=versions('',inherited),id=String(f['repertoire-drive-id']||'').trim();
  if(explicit&&f['repertoire-drive-filename']&&/^[A-Za-z0-9_-]{10,200}$/.test(id)&&!list.some(function(v){return driveRecording(v.url).id===id;})){
   var match=/<iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(String(f.text||'')),ref=match&&driveRecording(match[1]||match[2]);
   list.push({title:'Optagelse på Google Drev',url:'https://drive.google.com/file/d/'+id+'/view'+(ref&&ref.id===id&&ref.resourceKey?'?resourcekey='+ref.resourceKey:'')});
  }
  return list;
 }
 function drive(ref){
  if(!ref)return null;
  var base='https://drive.google.com/file/d/'+ref.id,query=ref.resourceKey?'?resourcekey='+ref.resourceKey:'';
  return {kind:'drive',id:ref.id,resourceKey:ref.resourceKey||'',src:base+'/preview'+query,title:title,openUrl:base+'/view'+query,sourceTitle:sourceTitle,versions:versions(ref.id)};
 }
 function audio(src){return src?{kind:'audio',src:src,localSrc:local,title:title,openUrl:src,sourceTitle:sourceTitle,versions:nativeVersions()}:null;}
 if(explicit){
  var explicitDrive=driveRecording(explicit);if(explicitDrive)return drive(explicitDrive);var direct=audioSource(explicit);if(direct)return audio(direct);
  var asset=wiki.getTiddler(explicit),own=asset&&Recordings&&Recordings.media&&Recordings.media(wiki,explicit);
  if(own)return Object.assign(drive(drivePage(own.src))||audio(own.src),{mediaType:own.mediaType},own.file?{file:own.file}:{});
  var linked=asset&&recording(wiki,asset,seen);
  if(linked)return Object.assign({},linked,{title:String(f['repertoire-audio-title']||linked.title||title),localSrc:local||linked.localSrc||'',versions:linked.kind==='audio'?nativeVersions(linked.versions):versions(linked.id,linked.versions)});
 }
 var mime=String(f['av-mime']||f['attachment-mime']||f.type||'').toLowerCase();
 var filename=String(f['repertoire-drive-filename']||f['attachment-name']||f.caption||f.title||'');
 var isAudio=/^audio\//.test(mime)||f['attachment-kind']==='audio'||/\.(?:mp3|m4a|m4b|aac|wav|wave|ogg|oga|opus|flac|aiff?|wma)$/i.test(filename)||/<section\b[^>]*\bclass\s*=\s*(?:"[^"]*\bolav-drive-audio\b[^"]*"|'[^']*\bolav-drive-audio\b[^']*')/i.test(String(f.text||''));
 if(isAudio){
  var onDrive=f['drive-file-id']&&f._canonical_uri&&!f.text?{file:f.title}:{};
  var embedded=/<iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(String(f.text||''));
  var ref=driveRecording(f['av-url']||f['attachment-url']||f._canonical_uri)||embedded&&driveRecording(embedded[1]||embedded[2]),id=String(f['repertoire-drive-id']||f['av-file-id']||f['attachment-id']||'').trim();
  if(/^[A-Za-z0-9_-]{10,200}$/.test(id))return drive({id:id,resourceKey:ref&&ref.id===id?ref.resourceKey:''});
  if(ref)return Object.assign(drive(ref),onDrive);
  var src=audioSource(f._canonical_uri||f['av-url']||f['attachment-url']);
  if(src)return Object.assign(audio(src),onDrive);
  if(/^audio\//.test(f.type||'')){
   var data=String(f.text||'').trim();
   if(/^data:audio\//i.test(data))return audio(audioSource(data));
   if(data&&/^[A-Za-z0-9+/=\s]+$/.test(data))return audio('data:'+f.type+';base64,'+data.replace(/\s/g,''));
  }
 }
 return local?audio(local):null;
}
// Sound and film can also be ordinary tiddlers tagged with the title of the tune, like its
// other views. The order is TiddlyWiki's own for tags; caption is the name shown.
function taggedMedia(wiki,value,kind){
 var t=work(wiki,value),title=t&&t.fields.title;
 if(!title||!wiki.getTiddlersWithTag||!Recordings||!Recordings.media)return [];
 return wiki.getTiddlersWithTag(title).map(function(name){
  var m=wiki.getTiddler(name),f=m&&m.fields;if(!f||f['draft.of']||name===title)return null;
  var found=Recordings.media(wiki,name);if(!found||found.mediaType!==kind)return null;
  var ref=drivePage(found.src);
  return {kind:ref?'drive':'audio',id:ref?ref.id:'',src:ref?driveVideoURL(ref,true):found.src,file:found.file||'',mediaType:kind,sourceTitle:name,
   label:String(f.caption||'')||(name.indexOf(title+' · ')===0?name.slice(title.length+3):name)};
 }).filter(Boolean);
}
// Accept only a single YouTube video, never arbitrary iframe HTML or hosts.
function youtubeId(value){
 var text=String(value||'').trim(),match;
 if(/^[A-Za-z0-9_-]{11}$/.test(text))return text;
 if((match=/^https?:\/\/(?:www\.)?youtu\.be\/([A-Za-z0-9_-]{11})(?:[?#]|$)/i.exec(text)))return match[1];
 if((match=/^https?:\/\/(?:(?:www|m|music)\.)?youtube\.com\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})(?:[?#]|$)/i.exec(text)))return match[1];
 if(/^https?:\/\/(?:(?:www|m|music)\.)?youtube\.com\/watch\?/i.test(text)&&(match=/[?&]v=([A-Za-z0-9_-]{11})(?:[&#]|$)/.exec(text)))return match[1];
 return '';
}
function video(wiki,value){
 var t=work(wiki,value),f=t&&t.fields||{},id=youtubeId(f['repertoire-youtube']);
 return {id:id,title:String(f['repertoire-youtube-title']||''),match:String(f['repertoire-youtube-match']||''),note:String(f['repertoire-youtube-note']||''),source:String(f['repertoire-youtube-source']||''),start:Math.max(0,parseInt(f['repertoire-youtube-start'],10)||0)};
}
function setVideo(wiki,title,url){
 var t=work(wiki,title);if(!t)throw Error('Nummeret findes ikke.');
 var id=youtubeId(url);if(String(url||'').trim()&&!id)throw Error('Indsæt et gyldigt link til én YouTube-video.');
 update(wiki,t,{'repertoire-youtube':id?'https://www.youtube.com/watch?v='+id:'','repertoire-youtube-match':id?'manual':'','repertoire-youtube-title':'','repertoire-youtube-note':'','repertoire-youtube-source':'','repertoire-youtube-start':''});
}
// A rehearsal video is a per-song presentation, not a replacement for audio or YouTube.
function driveVideos(wiki,value){
 var t=work(wiki,value),f=t&&t.fields||{},clips;try{clips=JSON.parse(f['repertoire-rehearsal-videos']||'[]');}catch(ignore){return [];}
 if(!Array.isArray(clips))return [];
 var seen=Object.create(null);
 return clips.filter(function(clip){if(!clip||!(/^[A-Za-z0-9_-]{10,200}$/).test(String(clip.id||''))||seen[clip.id])return false;seen[clip.id]=true;return true;});
}
function validDriveId(id){return /^[A-Za-z0-9_-]{10,200}$/.test(String(id||''));}
function videoAspect(aspect){return /^(?:[1-9]\d{0,2})\s*\/\s*(?:[1-9]\d{0,2})$/.test(String(aspect||''))?String(aspect):'16/9';}
function driveVideoURL(clip,preview){
 var key=/^[A-Za-z0-9_-]{1,200}$/.test(String(clip.resourceKey||''))?'?resourcekey='+clip.resourceKey:'';
 return 'https://drive.google.com/file/d/'+clip.id+(preview?'/preview':'/view')+key;
}
function setDriveVideos(wiki,value,lines){
 var t=work(wiki,value);if(!t)throw Error('Nummeret findes ikke.');
 var previous=driveVideos(wiki,t),seen=Object.create(null),clips=[];
 String(lines||'').split(/\r?\n/).forEach(function(line){
  line=line.trim();if(!line)return;
  var parts=line.split('|').map(function(x){return x.trim();});
  if(parts.length>5)throw Error('Brug navn | original | MP4 | format | sekunder.');
  var label=parts.length>1?parts[0]:'',url=parts.length>1?parts[1]:parts[0],ref=driveRecording(url);
  if(!ref)throw Error('Indsæt et gyldigt Google Drev-fillink, ét pr. linje.');
  if(seen[ref.id])throw Error('Samme videolink er allerede angivet.');
  seen[ref.id]=true;
  var old=previous.find(function(clip){return clip.id===ref.id;})||{},next=Object.assign({},old,{id:ref.id,resourceKey:ref.resourceKey,label:label||old.label||'Video på Drev'});
  if(parts.length>=3){
   var optimized=parts[2]&&driveRecording(parts[2]);
   if(parts[2]&&!optimized)throw Error('Indsæt et gyldigt link til den optimerede MP4-fil.');
   if(optimized){next.mp4Id=optimized.id;next.mp4ResourceKey=optimized.resourceKey;}else{delete next.mp4Id;delete next.mp4ResourceKey;}
  }
  if(parts.length>=4){if(parts[3]&&!/^[1-9]\d{0,2}\s*\/\s*[1-9]\d{0,2}$/.test(parts[3]))throw Error('Format skal f.eks. være 9/16 eller 16/9.');if(parts[3])next.aspect=parts[3];else delete next.aspect;}
  if(parts.length>=5){if(parts[4]&&(!isFinite(Number(parts[4]))||Number(parts[4])<=0))throw Error('Varighed skal angives i sekunder.');if(parts[4])next.durationSeconds=Number(parts[4]);else delete next.durationSeconds;}
  clips.push(next);
 });
 update(wiki,t,{'repertoire-rehearsal-videos':JSON.stringify(clips)});
}
function rehearsalViews(wiki,t,f){
 return driveVideos(wiki,t).map(function(clip){
  var label=String(clip.label||'Video på Drev');
  return {role:'rehearsal-video-'+clip.id,label:label,format:'recording',abc:false,pdf:'',sourceTitle:f.title||'',recording:{kind:'drive',mediaType:'video',mp4Id:validDriveId(clip.mp4Id)?clip.mp4Id:clip.id,mp4ResourceKey:validDriveId(clip.mp4Id)?clip.mp4ResourceKey||"":clip.resourceKey||"",aspect:videoAspect(clip.aspect),id:clip.id,resourceKey:clip.resourceKey||'',src:driveVideoURL(clip,true),openUrl:driveVideoURL(clip,false),title:label,sourceTitle:f.title||'',note:[clip.date,clip.location].filter(Boolean).join(' · '),versions:[]}};
 });
}
function availableViews(wiki,value){
 var t=work(wiki,value),f=t&&t.fields||{},out=[],defaultRole=configuredRole(wiki),generic=pdfReference(wiki,f["repertoire-pdf"]||(f.type==="application/pdf"?f._canonical_uri:""));
 // Several visual forms can share one canonical ABC and one song identity.
 // The view id is a presentation preference, never a new repertoire entry.
 if(f["repertoire-song-views"]){
  var selected=SongViews.choices(wiki,f);
  selected.forEach(function(view){
   var arrangement=SongViews.resolve(wiki,f,view);
   var pdf=view.kind==="pdf"?pdfReference(wiki,view.source):"";
   if(view.kind==="pdf"&&!pdf)return;
   out.push({role:view.id,label:view.label,format:view.kind==="pdf"?"pdf":"abc",abc:view.kind!=="pdf",pdf:pdf,
    sourceTitle:arrangement.sourceTitle,workTitle:f.title||"",abcSourceTitle:arrangement.sourceTitle,
    songSourceError:arrangement.error,playable:!arrangement.error,abcLabel:view.label,songView:view.id,songKind:view.kind});
  });
  var take=recording(wiki,t);if(take)out.push({role:"recording",label:"Optagelse",format:"recording",abc:false,pdf:"",sourceTitle:f.title||"",recording:take});
  var videoChoice=video(wiki,t);if(videoChoice.id)out.push({role:"youtube",label:"YouTube",format:"youtube",abc:false,pdf:"",sourceTitle:f.title||"",video:videoChoice});
  out=out.concat(rehearsalViews(wiki,t,f));
  if(out.length)return out;
 }
 var guitar=pdfReference(wiki,f["repertoire-guitar-pdf"])||(defaultRole!=="score"&&defaultRole!==""?generic:""),score=pdfReference(wiki,f["repertoire-score-pdf"])||(defaultRole==="score"?generic:"");
 var leadRef=String(f["repertoire-leadsheet-source"]||""),lead=leadRef&&wiki.getTiddler(leadRef),stabsRef=String(f["repertoire-chord-stabs-source"]||""),stabs=stabsRef&&wiki.getTiddler(stabsRef);
 var scoreRef=String(f["repertoire-score-source"]||""),scoreAbc=scoreRef&&wiki.getTiddler(scoreRef);
 var canonicalLead=abcAvailable(t)&&!leadRef&&category(t)==="leadsheet"&&f["repertoire-sheet-format"]!=="chords"&&!/guitar|chord.?stab/i.test(f["repertoire-abc-label"]||"");
 function add(role,record,pdf,scoreAbcView){
  var label=role==="leadsheet"||role==="chord-stabs"?String(record&&record.fields["repertoire-abc-label"]||f["repertoire-abc-label"]||viewLabels[role]):role==="pdf"?String(record&&record.fields["repertoire-pdf-label"]||f["repertoire-pdf-label"]||viewLabels[role]):viewLabels[role];
  out.push({role:role,label:role==="abc"&&(scoreAbcView||f["abc-ensemble-data"])?"Partitur (ABC)":label,format:pdf?"pdf":"abc",abc:!pdf,pdf:pdf||"",sourceTitle:record&&record.fields.title||f.title||"",abcLabel:role==="leadsheet"||role==="chord-stabs"?label:String(f["repertoire-abc-label"]||"ABC")});
 }
 if(abcAvailable(lead))add("leadsheet",lead);else if(canonicalLead)add("leadsheet",t);
 if(guitar)add("guitar",t,guitar);
 if(abcAvailable(stabs))add("chord-stabs",stabs);else if(abcAvailable(t)&&!canonicalLead)add(guitar||defaultRole==="guitar"||f["repertoire-sheet-format"]==="chords"||f["repertoire-source-role"]==="chord-stabs"?"chord-stabs":"abc",t);
 if(abcAvailable(scoreAbc)){
  out=out.filter(function(v){return v.role!=="abc";});
  add("abc",scoreAbc,"",true);
 }else if(f["abc-ensemble-data"]&&abcAvailable(t)&&!out.some(function(v){return v.role==="abc";}))add("abc",t);
 SongViews.choices(wiki,f).filter(function(view){return view.kind==='bass'||view.kind==='grips';}).forEach(function(view){
  var arrangement=SongViews.resolve(wiki,f,view);
  out.push({role:view.id,label:view.label,format:'abc',abc:true,pdf:'',sourceTitle:arrangement.sourceTitle,abcSourceTitle:arrangement.sourceTitle,workTitle:f.title||'',songView:view.id,songKind:view.kind,playable:!arrangement.error,songSourceError:arrangement.error});
 });
 if(score)add("score",t,score);
 if(generic&&!guitar&&!score)add("pdf",t,generic);
 var take=recording(wiki,t);if(take)out.push({role:"recording",label:"Optagelse",format:"recording",abc:false,pdf:"",sourceTitle:f.title||"",recording:take});
 var clip=video(wiki,t);if(clip.id)out.push({role:"youtube",label:"YouTube",format:"youtube",abc:false,pdf:"",sourceTitle:f.title||"",video:clip});
 return out.concat(rehearsalViews(wiki,t,f));
}
function notation(wiki,value){
 var t=work(wiki,value),f=t&&t.fields||{},views=availableViews(wiki,t),pdf=views.find(function(v){return !!v.pdf;}),take=views.find(function(v){return v.role==='recording';});
 return {abc:views.some(function(v){return v.abc;}),pdf:pdf&&pdf.pdf||"",recording:take&&take.recording||null,category:category(t),abcLabel:String(f["repertoire-abc-label"]||"ABC")};
}
function sourceFormat(role){return !role?'':/^rehearsal-video-/.test(role)?'recording':/^(youtube|recording)$/.test(role)?role:/^(guitar|score|pdf)$/.test(role)?'pdf':'abc';}
function readingPreferenceTitle(setlistTitle){return '$:/temp/huwiki/repertoire/presentation/'+encodeURIComponent(setlistTitle||'');}
// Reading choices are native temporary state: they neither dirty the wiki nor
// become shared defaults when a musician later saves actual musical changes.
function knownView(wiki,set,title,role){
 return Object.prototype.hasOwnProperty.call(viewLabels,role)||(title?[title]:entries(wiki,set)).some(function(id){return availableViews(wiki,id).some(function(v){return v.role===role;});});
}
function readingPreferences(wiki,setlistTitle){
 var result={items:Object.create(null)},t=setlistTitle&&wiki.getTiddler(readingPreferenceTitle(setlistTitle)),data;
 try{data=JSON.parse(t&&t.fields.text||'{}');}catch(ignore){return result;}
 if(!data||typeof data!=='object'||Array.isArray(data))return result;
 if(data.role&&knownView(wiki,setlistTitle,null,data.role))result.role=data.role;
 if(data.items&&typeof data.items==='object'&&!Array.isArray(data.items))Object.keys(data.items).forEach(function(title){
  var role=data.items[title];if(role===''||knownView(wiki,setlistTitle,title,role))result.items[title]=role;
 });
 return result;
}
function writeReadingPreferences(wiki,setlistTitle,value){
 var title=readingPreferenceTitle(setlistTitle),text=JSON.stringify(value),old=wiki.getTiddler(title);
 if(old&&old.fields.text===text)return;
 wiki.addTiddler(new $tw.Tiddler({title:title,type:'application/json',text:text}));
}
function setReadingPresentation(wiki,setlistTitle,itemTitle,role){
 if(role&&!knownView(wiki,setlistTitle,itemTitle,role))throw Error('Ukendt nodevisning.');
 if(!wiki.getTiddler(setlistTitle))throw Error('Vælg en nodemappe eller sætliste.');
 var preference=readingPreferences(wiki,setlistTitle);
 if(itemTitle){
  if(entries(wiki,setlistTitle).indexOf(itemTitle)<0)throw Error('Nummeret findes ikke i denne nodemappe.');
  // An empty local choice follows the folder without deleting a saved exception.
  preference.items[itemTitle]=role||'';
 }else if(role)preference.role=role;
 else delete preference.role;
 writeReadingPreferences(wiki,setlistTitle,preference);
}
function clearReadingPreference(wiki,setlistTitle,itemTitle){
 if(!wiki.getTiddler(readingPreferenceTitle(setlistTitle)))return;
 var preference=readingPreferences(wiki,setlistTitle);
 if(itemTitle)delete preference.items[itemTitle];else delete preference.role;
 writeReadingPreferences(wiki,setlistTitle,preference);
}
function presentation(wiki,setlistTitle,itemTitle){
 var item=wiki.getTiddler(itemTitle),t=work(wiki,item),f=t&&t.fields||{},itemFields=item&&item.fields||{},set=wiki.getTiddler(setlistTitle),setFields=set&&set.fields||{},override=overrides(set)[itemTitle]||{};
 var reading=readingPreferences(wiki,setlistTitle);
 if(reading.role)setFields=Object.assign({},setFields,{'repertoire-source-role':reading.role,'repertoire-sheet-format':sourceFormat(reading.role)});
 if(Object.prototype.hasOwnProperty.call(reading.items,itemTitle))override=Object.assign({},override,{sourceRole:reading.items[itemTitle],sheetFormat:sourceFormat(reading.items[itemTitle])});
 var role=override.sourceRole||setFields["repertoire-source-role"]||itemFields["repertoire-source-role"]||f["repertoire-source-role"]||f["repertoire-song-default-view"]||configuredRole(wiki);
 var format=override.sheetFormat||setFields["repertoire-sheet-format"]||itemFields["repertoire-sheet-format"]||f["repertoire-sheet-format"]||"";if(format==="chords")format="abc";
 var views=availableViews(wiki,t),selected=role?views.find(function(v){return v.role===role;}):null;
 if(!role){selected=views.find(function(v){return format?v.format===format:v.abc;})||(!format?views[0]:null);role=selected&&selected.role||"";}
 // A folder preference must not hide music that exists in another edition.
 // Keep the saved preference so the next song can use its requested source.
 var requestedRole=role,preferredFormat=format||(/^(guitar|score|pdf)$/.test(role)?"pdf":/^(lyrics|chords|notation|leadsheet|chord-stabs|abc)$/.test(role)?"abc":"");
 if(!selected&&!/^(youtube|recording)$/.test(role)&&!/^(youtube|recording)$/.test(format)){
  var notationViews=views.filter(function(v){return v.abc||v.pdf;});
  var counterpart=role==='guitar'?'chord-stabs':role==='score'?'abc':'';
  selected=notationViews.find(function(v){return counterpart&&v.role===counterpart;})||
   notationViews.find(function(v){return preferredFormat&&v.format===preferredFormat;})||
   notationViews.find(function(v){return v.role==='leadsheet';})||notationViews[0]||views.find(function(v){return v.role==='recording';})||null;
 }

 return Object.assign({abc:false,pdf:"",sourceTitle:"",role:role,format:format||(/^(youtube|recording)$/.test(role)?role:/^(guitar|score|pdf)$/.test(role)?"pdf":"abc"),label:viewLabels[role]||"Noder",category:category(t),missing:!selected,fallbackFrom:selected&&requestedRole&&selected.role!==requestedRole?requestedRole:""},selected||{});
}
function setPresentation(wiki,setlistTitle,itemTitle,role){
 var set=wiki.getTiddler(setlistTitle);if(!set)throw Error("Vælg en nodemappe eller sætliste.");
 var candidates=itemTitle?availableViews(wiki,itemTitle):entries(wiki,setlistTitle).reduce(function(list,title){return list.concat(availableViews(wiki,title));},[]);
 var selected=candidates.find(function(view){return view.role===role;});
 if(role&&!Object.prototype.hasOwnProperty.call(viewLabels,role)&&!selected)throw Error("Ukendt nodevisning.");
 var format=selected?selected.format:role==="youtube"?"youtube":/^(guitar|score|pdf)$/.test(role)?"pdf":"abc";
 if(!itemTitle){update(wiki,set,{"repertoire-source-role":role,"repertoire-sheet-format":role?format:""});clearReadingPreference(wiki,setlistTitle,null);return;}
 if(entries(wiki,setlistTitle).indexOf(itemTitle)<0)throw Error("Nummeret findes ikke i denne nodemappe.");
 var changes=overrides(set),next=Object.assign({},changes[itemTitle]||{});
 if(role){next.sourceRole=role;next.sheetFormat=format;}else{delete next.sourceRole;delete next.sheetFormat;}
 if(Object.keys(next).length)changes[itemTitle]=next;else delete changes[itemTitle];
 update(wiki,set,{"repertoire-overrides":JSON.stringify(changes)});
 clearReadingPreference(wiki,setlistTitle,itemTitle);
}
function matches(wiki,value,filters){
 var n=notation(wiki,value);filters=filters||{};
 return (!filters.category||filters.category==="all"||n.category===filters.category)&&
  (!filters.format||filters.format==="all"||filters.format==="abc"&&n.abc||filters.format==="pdf"&&!!n.pdf||filters.format==="recording"&&!!n.recording);
}
function setCategory(wiki,title,value){
 var t=wiki.getTiddler(title);if(!t)throw Error("Melodien findes ikke.");
 if(value!==""&&value!=="leadsheet")throw Error("Ukendt nodekategori.");
 update(wiki,t,{"repertoire-category":value,"repertoire-has-leadsheet":value==="leadsheet"?"yes":""});
}
function songs(wiki){
 return all(wiki).filter(function(t){
  var f=t.fields;if(f["repertoire-work-title"]||/^(orchestra|orchestra-item|setlist)$/.test(f[KIND]||""))return false;var n=notation(wiki,t);return f[KIND]==="piece"||n.abc||!!n.pdf||n.recording||f.type==="application/pdf"||
   typeof f["repertoire-image"]==="string"||(f.tags||[]).indexOf("RepertoireMelodi")>=0;
 }).sort(function(a,b){return a.fields.title.localeCompare(b.fields.title);});
}
function addPiece(wiki,title){
 title=normalized(title);if(!title)throw Error("En melodi skal have en titel.");
 // Do not alter a source score (including ABC and image tiddlers) on import.
 if(wiki.tiddlerExists(title))return {title:title,created:false};
 create(wiki,{title:title,"repertoire-kind":"piece",tags:["RepertoireMelodi"],text:""});
 return {title:title,created:true};
}
function items(wiki,orchestraTitle){
 return byKind(wiki,"orchestra-item").filter(function(t){return t.fields["orchestra-title"]===orchestraTitle;})
  .sort(function(a,b){return (a.fields["music-title"]||"").localeCompare(b.fields["music-title"]||"");});
}
function itemTitle(orchestraTitle,musicTitle){return ROOT+"/Poster/"+encodeURIComponent(orchestraTitle)+"/"+encodeURIComponent(musicTitle);}
function addItem(wiki,orchestraTitle,musicTitle){
 if(!wiki.tiddlerExists(orchestraTitle))throw Error("Orkestret findes ikke.");
 if(!wiki.tiddlerExists(musicTitle))throw Error("Melodien findes ikke.");
 var title=itemTitle(orchestraTitle,musicTitle);
 if(wiki.tiddlerExists(title))return {title:title,created:false};
 create(wiki,{title:title,"repertoire-kind":"orchestra-item","orchestra-title":orchestraTitle,
  "music-title":musicTitle,"repertoire-key":"","repertoire-tempo":"","repertoire-form":"","repertoire-instrumentation":"","repertoire-cues":"",text:""});
 return {title:title,created:true};
}
function importTitles(wiki,orchestraTitle,text){
 var names=parseTitles(text),createdPieces=0,createdItems=0,existingPieces=0;
 names.forEach(function(name){
  var p=addPiece(wiki,name);if(p.created)createdPieces++;else existingPieces++;
  if(addItem(wiki,orchestraTitle,p.title).created)createdItems++;
 });
 return {titles:names.length,createdPieces:createdPieces,existingPieces:existingPieces,createdItems:createdItems};
}
function setlists(wiki,orchestraTitle){
 return byKind(wiki,"setlist").filter(function(t){return t.fields["orchestra-title"]===orchestraTitle;})
  .sort(function(a,b){return (a.fields.name||a.fields.title).localeCompare(b.fields.name||b.fields.title);});
}
// The day of a setlist as YYYY-MM-DD: its own date field, or a date written in its name (04.01.2027, 4/1-2027, 2027-01-04).
function setlistDate(set){
 var fields=set&&set.fields||{},own=String(fields["repertoire-event-date"]||"").trim(),name=String(fields.name||""),m;
 if(own)return own;
 function day(y,mo,d){return +mo>=1&&+mo<=12&&+d>=1&&+d<=31?y+"-"+("0"+(+mo)).slice(-2)+"-"+("0"+(+d)).slice(-2):"";}
 if((m=/(?:^|\D)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(name)))return day(m[1],m[2],m[3]);
 if((m=/(?:^|\D)(\d{1,2})[.\/]\s?(\d{1,2})[.\/ -]\s?(\d{4})(?!\d)/.exec(name)))return day(m[3],m[2],m[1]);
 return "";
}
// Newest day first; setlists without a day follow in alphabetical order.
function setlistsByDate(wiki,orchestraTitle){
 return setlists(wiki,orchestraTitle).map(function(set,index){return {set:set,date:setlistDate(set),index:index};})
  .sort(function(a,b){return b.date.localeCompare(a.date)||a.index-b.index;}).map(function(row){return row.set;});
}
function createSetlist(wiki,orchestraTitle,name){
 name=normalized(name);if(!name)throw Error("Skriv sætlistens navn.");
 if(!wiki.tiddlerExists(orchestraTitle))throw Error("Orkestret findes ikke.");
 var old=setlists(wiki,orchestraTitle).find(function(t){return (t.fields.name||"").toLocaleLowerCase()===name.toLocaleLowerCase();});
 if(old)return old.fields.title;
 var title=ROOT+"/Saetlister/"+encodeURIComponent(orchestraTitle)+"/"+encodeURIComponent(name);
 if(wiki.tiddlerExists(title))throw Error("Sætlistens id bruges allerede.");
 create(wiki,{title:title,"repertoire-kind":"setlist","orchestra-title":orchestraTitle,
  name:name,list:"","repertoire-overrides":"{}",text:""});
 return title;
}
// An orchestra is also a read-only collection of its entire repertoire.
// No synthetic setlist or duplicate music tiddlers are stored in the wiki.
function collection(wiki,title){
 var t=wiki.getTiddler(title);if(!t)return null;
 if(t.fields[KIND]!=="orchestra")return t;
 return {fields:Object.assign({},t.fields,{name:"Hele repertoiret","orchestra-title":title})};
}
function collections(wiki){return orchestras(wiki).flatMap(function(o){return setlists(wiki,o.fields.title).concat([collection(wiki,o.fields.title)]);});}
function entries(wiki,setlistTitle){
 var t=wiki.getTiddler(setlistTitle);
 if(t&&t.fields[KIND]==="orchestra")return items(wiki,setlistTitle).map(function(item){return item.fields.title;});
 return wiki.getTiddlerList(setlistTitle,"list")||[];
}
function setEntries(wiki,setlistTitle,titles){
 var list=wiki.getTiddler(setlistTitle);if(!list||list.fields[KIND]!=="setlist")throw Error("Sætlisten findes ikke.");
 var allowed=Object.create(null);
 items(wiki,list.fields["orchestra-title"]).forEach(function(t){allowed[t.fields.title]=true;});
 var seen=Object.create(null),safe=[];
 titles.forEach(function(title){if(allowed[title]&&!seen[title]){seen[title]=true;safe.push(title);}});
 update(wiki,list,{list:$tw.utils.stringifyList(safe)});
 return safe;
}
function addEntry(wiki,setlistTitle,item){return setEntries(wiki,setlistTitle,entries(wiki,setlistTitle).concat([item]));}
function overrides(setlist){
 try{var data=JSON.parse(setlist&&setlist.fields["repertoire-overrides"]||"{}");
  return data&&typeof data==="object"&&!Array.isArray(data)?data:{};
 }catch(_e){return {};}
}
// Written notation belongs to this entry, independently of concert agreements.
function notationPreferenceTitle(wiki,itemTitle){
 var song=work(wiki,itemTitle);
 return '$:/config/huwiki/repertoire/notation/'+encodeURIComponent(song?song.fields.title:itemTitle);
}
function songNotationSettings(wiki,title){
 var saved=wiki.getTiddler(title);
 try{
  var value=JSON.parse(saved&&saved.fields.text||'{}');
  return value&&typeof value==='object'&&!Array.isArray(value)?value:{};
 }catch(ignore){return {};}
}
function sharedCapo(wiki){return wiki.getTiddlerText&&wiki.getTiddlerText('$:/config/huwiki/repertoire/CapoScope','set')==='song';}
function notationSettings(wiki,setlistTitle,itemTitle){
 var song=songNotationSettings(wiki,notationPreferenceTitle(wiki,itemTitle));
 var set=wiki.getTiddler(setlistTitle||'');
 if(!set)return song;
 var record=overrides(set)[itemTitle],value=record&&record.notation;
 var notation=value&&typeof value==='object'&&!Array.isArray(value)?Object.assign({},value):{};
 // Only capo follows the song across sets. Legacy per-set values remain
 // available until a shared capo is saved.
 if(sharedCapo(wiki)&&Number.isInteger(song.capo))notation.capo=song.capo;
 return notation;
}
function setNotationSettings(wiki,setlistTitle,itemTitle,value){
 var title=notationPreferenceTitle(wiki,itemTitle),previous=wiki.getTiddler(title);
 var set=wiki.getTiddler(setlistTitle||''),shared=value;
 if(set){
  if(entries(wiki,setlistTitle).indexOf(itemTitle)<0)throw Error('Nummeret findes ikke i denne nodemappe.');
  var changes=overrides(set),next=Object.assign({},changes[itemTitle]||{});
  var local=Object.assign({},value);
  if(sharedCapo(wiki))delete local.capo;
  next.notation=local;changes[itemTitle]=next;
  update(wiki,set,{'repertoire-overrides':JSON.stringify(changes)});
  if(!sharedCapo(wiki))return;
  shared=Object.assign(songNotationSettings(wiki,title),{capo:value.capo});
 }
 wiki.addTiddler(new $tw.Tiddler(previous,{title:title,type:'application/json',text:JSON.stringify(shared)}));
}
exports.notationSettings=notationSettings;exports.setNotationSettings=setNotationSettings;
// Read the score header without modifying the original music tiddler.
// A K: field describes the notated key signature; do not guess a concert key from the title.
function sourceAgreement(wiki,itemTitle,setlistTitle,selected){
 var item=wiki.getTiddler(itemTitle),canonical=work(wiki,item),chosen=selected||presentation(wiki,setlistTitle,itemTitle);
 var source=chosen.abcSourceTitle?wiki.getTiddler(chosen.abcSourceTitle):abcAvailable(canonical)?canonical:wiki.getTiddler(chosen.sourceTitle);
 if(!chosen.abcSourceTitle&&!abcAvailable(source)){var first=availableViews(wiki,canonical).find(function(v){return v.abc;});source=first&&wiki.getTiddler(first.sourceTitle);}
 var fields=chosen.abcSourceTitle?source&&source.fields||{}:canonical&&canonical.fields||{};
 var sourceTitle=source&&source.fields.title||chosen.abcSourceTitle||canonical&&canonical.fields.title||'',external=!!(chosen.abcSourceTitle&&canonical&&sourceTitle!==canonical.fields.title);
 var abc=source&&(source.fields["abc-source"]||"");
 if(!abc&&source&&source.fields.type==="text/vnd.abc")abc=source.fields.text||"";
 var key="",tempo="",lines=String(abc||"").split(/\r?\n/);
 for(var i=0;i<lines.length;i++){
  var line=lines[i],q=/^\s*Q:\s*(.*?)\s*$/.exec(line),k=/^\s*K:\s*(.*?)\s*$/.exec(line);
  if(q&&!tempo)tempo=q[1];
  if(k){key=(k[1].match(/^\S+/)||[])[0]||"";break;}
 }
 key=fields["repertoire-key"]||fields["abc-key"]||key;tempo=fields["repertoire-tempo"]||fields["abc-tempo"]||tempo;
 if(!fields["repertoire-key"]&&/^%%MIDI\s+transpose\s/m.test(abc)){
  var live=require("$:/plugins/huwiki/repertoire/live-score.js"),offset=live.soundingOffset(abc);
  if(offset)return Object.assign({key:live.shiftKey(key,offset),writtenKey:key,tempo:tempo},external?{sourceTitle:sourceTitle,external:true}:{});
 }
 return Object.assign({key:key,tempo:tempo},external?{sourceTitle:sourceTitle,external:true}:{});
}
function baseline(wiki,itemTitle,setlistTitle,selected){
 var item=wiki.getTiddler(itemTitle),f=item&&item.fields||{},source=sourceAgreement(wiki,itemTitle,setlistTitle,selected);
 // A piece's own defaults describe its original arrangement. Explicit
 // orchestra/set agreements remain intentional choices for the performance.
 var scoped=f[KIND]==='orchestra-item'||!source.external;
 return {key:scoped&&f["repertoire-key"]||source.key,tempo:scoped&&f["repertoire-tempo"]||source.tempo,
  form:f["repertoire-form"]||"",instrumentation:f["repertoire-instrumentation"]||"",notationAgreement:f["repertoire-notation-agreement"]||"",cues:f["repertoire-cues"]||""};
}
function effective(wiki,setlistTitle,itemTitle,selected){
 var details=baseline(wiki,itemTitle,setlistTitle,selected),setlist=wiki.getTiddler(setlistTitle);
 var override=setlist&&overrides(setlist)[itemTitle]||{};
 Object.keys(override).forEach(function(k){
  if(!Object.prototype.hasOwnProperty.call(details,k))return;
  // Older repertoire files stored empty key/tempo overrides even when no override was intended.
  if((k==="key"||k==="tempo")&&!override[k])return;
  details[k]=override[k];
 });
 return details;
}
// A tune has one tempo. Its leadsheet, chord sheet and agreements repeat it; when
// it changes, every copy that said the same follows. What differed on purpose stays:
// another arrangement's own tempo, or one agreed for a single setlist.
function tempoChanged(wiki,title,before,after){
 var Tempo=require("$:/plugins/huwiki/abc/tempo.js"),piece=wiki.getTiddler(title),touched=[];if(!piece||!after)return touched;
 var companion=piece.fields["repertoire-work-title"]||"",songTitle=companion||title,wanted=Tempo.parse(after);
 var old=[before];if(!companion)old.push(piece.fields["repertoire-tempo"],piece.fields["abc-tempo"]);
 old=old.filter(Boolean).map(Tempo.parse);
 function was(value){var t=Tempo.parse(value);return !!value&&old.some(function(o){return o.text===t.text||o.rate&&Math.abs(o.rate-t.rate)<.01;});}
 function save(t,fields){update(wiki,t,fields);touched.push(t.fields.title);}
 if(!companion){
  var own={};["repertoire-tempo","abc-tempo"].forEach(function(name){if(piece.fields[name]&&piece.fields[name]!==after)own[name]=after;});
  if(Object.keys(own).length)save(piece,own);
  all(wiki).forEach(function(t){
   var f=t.fields,q=f["repertoire-work-title"]===title&&f.title!==title&&f["abc-source"]?Tempo.header(f["abc-source"]):"";
   if(!q||!was(q)||!Tempo.parse(q).rate||!wanted.rate)return;
   var next=Tempo.write(f["abc-source"],{ratio:wanted.rate/Tempo.parse(q).rate,bpm:wanted.number,unit:wanted.unit}),changes={"abc-source":next};
   if(f["abc-tempo"]&&was(f["abc-tempo"]))changes["abc-tempo"]=Tempo.header(next);
   if(next!==f["abc-source"])save(t,changes);
  });
 }
 var used=byKind(wiki,"orchestra-item").filter(function(t){return t.fields["music-title"]===songTitle;}),ids=used.map(function(t){return t.fields.title;});
 used.forEach(function(t){
  // An empty field follows the score. With one orchestra there is only one tempo to mean.
  var tempo=t.fields["repertoire-tempo"];if(tempo&&(was(tempo)||!companion&&used.length===1))save(t,{"repertoire-tempo":""});
 });
 byKind(wiki,"setlist").forEach(function(set){
  var changes=overrides(set),dirty=false;
  ids.forEach(function(id){if(changes[id]&&changes[id].tempo&&was(changes[id].tempo)){changes[id]=Object.assign({},changes[id]);delete changes[id].tempo;dirty=true;if(!Object.keys(changes[id]).length)delete changes[id];}});
  if(dirty)save(set,{"repertoire-overrides":JSON.stringify(changes)});
 });
 return touched;
}
// The tempo chosen in the mixer while playing from a book. A tempo agreed for this
// set alone is changed there; otherwise it is the tempo of the tune.
function saveTempo(wiki,setlistTitle,itemTitle,sourceTitle,change){
 var Tempo=require("$:/plugins/huwiki/abc/tempo.js"),set=wiki.getTiddler(setlistTitle),played=effective(wiki,setlistTitle,itemTitle).tempo;
 var agreed=set&&set.fields[KIND]==="setlist"&&(overrides(set)[itemTitle]||{}).tempo;
 var unit=({0.125:"1/8",0.25:"1/4",0.375:"3/8",0.5:"1/2"})[change.unit]||"1/4",next=Tempo.parse(played).rate?Tempo.scaled(played,change.ratio):unit+"="+Math.round(change.bpm);
 if(agreed){
  var changes=overrides(set);changes[itemTitle]=Object.assign({},changes[itemTitle],{tempo:next});
  update(wiki,set,{"repertoire-overrides":JSON.stringify(changes)});return [setlistTitle];
 }
 var t=wiki.getTiddler(sourceTitle),q=t&&t.fields["abc-source"]?Tempo.header(t.fields["abc-source"]):"",song=work(wiki,itemTitle);
 // An alternative sheet with the tune's own tempo is the same tune.
 if(t&&song&&t.fields["repertoire-work-title"]===song.fields.title&&song.fields["abc-source"]){
  var songQ=Tempo.header(song.fields["abc-source"]);if(!q||Math.abs(Tempo.parse(songQ).rate-Tempo.parse(q).rate)<.01){t=song;q=songQ;}
 }
 if(!t)return [];
 var wanted=Tempo.parse(next),now=Tempo.parse(q);
 return Tempo.saveTo(wiki,t.fields.title,{ratio:now.rate?wanted.rate/now.rate:1,bpm:change.bpm,unit:change.unit});
}
exports.tempoChanged=tempoChanged;exports.saveTempo=saveTempo;
function saveArrangement(wiki,itemTitle,setlistTitle,values,scope){
 var item=wiki.getTiddler(itemTitle);if(!item||item.fields[KIND]!=="orchestra-item")throw Error("Repertoirepost mangler.");
 var source=sourceAgreement(wiki,itemTitle,setlistTitle),base=baseline(wiki,itemTitle,setlistTitle),details={
  key:normalized(values.key)||base.key,tempo:normalized(values.tempo)||base.tempo,
  form:String(values.form||"").trim(),instrumentation:String(values.instrumentation||"").trim(),notationAgreement:String(values.notationAgreement||"").trim(),cues:String(values.cues||"").trim()
 };
 if(scope==="orchestra"){
  // An unchanged value keeps following the score instead of freezing a copy of its header.
  update(wiki,item,{"repertoire-key":details.key===source.key?"":details.key,
   "repertoire-tempo":details.tempo===source.tempo?"":details.tempo,
   "repertoire-form":details.form,"repertoire-instrumentation":details.instrumentation,"repertoire-notation-agreement":details.notationAgreement,"repertoire-cues":details.cues});
 }else if(scope==="setlist"){
  var list=wiki.getTiddler(setlistTitle);
  if(!list||list.fields["orchestra-title"]!==item.fields["orchestra-title"]||entries(wiki,setlistTitle).indexOf(itemTitle)<0)
   throw Error("Vælg en sætliste med denne melodi.");
  var changes=overrides(list),delta={};
  ["sourceRole","sheetFormat","notation"].forEach(function(field){if(changes[itemTitle]&&changes[itemTitle][field])delta[field]=changes[itemTitle][field];});
  ["key","tempo","form","instrumentation","notationAgreement","cues"].forEach(function(field){
   if(details[field]!==base[field])delta[field]=details[field];
  });
  if(Object.keys(delta).length)changes[itemTitle]=delta;
  else delete changes[itemTitle];
  update(wiki,list,{"repertoire-overrides":JSON.stringify(changes)});
 }else throw Error("Ukendt lagringstype.");
 return details;
}
exports.orchestras=orchestras;
exports.orchestra=orchestra;
exports.readingPreferences=readingPreferences;exports.readingPreferenceTitle=readingPreferenceTitle;exports.setReadingPresentation=setReadingPresentation;
exports.videoAspect=videoAspect;exports.validDriveId=validDriveId;exports.driveVideos=driveVideos;exports.driveVideoURL=driveVideoURL;exports.setDriveVideos=setDriveVideos;exports.recording=recording;exports.taggedMedia=taggedMedia;exports.driveFile=DriveFile;exports.youtubeId=youtubeId;exports.video=video;exports.setVideo=setVideo;exports.presentation=presentation;exports.availableViews=availableViews;exports.setPresentation=setPresentation;exports.viewLabels=viewLabels;exports.songs=songs;exports.category=category;exports.notation=notation;exports.matches=matches;exports.setCategory=setCategory;
exports.parseTitles=parseTitles;
exports.addPiece=addPiece;
exports.items=items;
exports.addItem=addItem;
exports.importTitles=importTitles;
exports.setlists=setlists;exports.setlistDate=setlistDate;exports.setlistsByDate=setlistsByDate;
exports.createSetlist=createSetlist;
exports.entries=entries;
exports.collection=collection;exports.collections=collections;
function readSetOrder(wiki,title){
 var set=wiki.getTiddler(title);
 if(!set||set.fields["repertoire-kind"]!=="setlist")return null;
 return {items:entries(wiki,title),fields:Object.fromEntries(Object.entries(set.fields).filter(function(pair){return !["list","modified","modifier"].includes(pair[0]);}).map(function(pair){return [pair[0],JSON.stringify(pair[1])];}))}
}
function isSetReorder(previous,next){
 if(!previous||!next||previous.items.length!==next.items.length||
    !next.items.some(function(item,i){return item!==previous.items[i];}))return false;
 var members=new Set(previous.items);
 if(members.size!==next.items.length||!next.items.every(function(item){return members.delete(item);}))return false;
 var keys=Object.keys(previous.fields);
 return keys.length===Object.keys(next.fields).length&&keys.every(function(key){return previous.fields[key]===next.fields[key];});
}
exports.readSetOrder=readSetOrder;exports.isSetReorder=isSetReorder;
exports.setEntries=setEntries;
exports.addEntry=addEntry;
exports.sourceAgreement=sourceAgreement;
exports.baseline=baseline;
exports.effective=effective;
exports.saveArrangement=saveArrangement;
})();
