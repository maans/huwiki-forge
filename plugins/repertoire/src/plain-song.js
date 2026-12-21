/*\
title: $:/plugins/huwiki/repertoire/plain-song.js
type: application/javascript
module-type: library
\*/
function plainSong(wiki,f,visited){
 if(!f)return [];
 visited=visited||new Set();
 if(f.title&&visited.has(f.title))return [];
 if(f.title)visited.add(f.title);
 var blocks=[];
 function add(label,lines){
  label=(label||'').split(' · ')[0].trim();
  var last=blocks[blocks.length-1];
  if(!last||last.label!==label){last={label:label,lines:[]};blocks.push(last)}
  last.lines.push(...lines);
 }
 function real(line){return typeof line==='string'&&line.trim()&&!/\[Indsæt/i.test(line)&&!/^(Indsats|Fælles melodi|Instrumental)$/i.test(line.trim());}
 function fromSlides(raw){
  blocks=[];
  try{
   var slides=JSON.parse(raw||'{}');
   (slides.slides||slides).forEach(function(s){
    if(s.instrumental)return;
    if(Array.isArray(s.columns)&&!s.lines?.length){
     for(let c of s.columns){let lines=(c.lines||[]).filter(real);if(lines.length)add(s.label+' – '+c.label,lines)}
    }
    if(Array.isArray(s.lines)&&s.lines.length&&s.lines.every(real))add(s.label,s.lines);
   });
  }catch(e){}
  return blocks;
 }
 function fromABC(fields,onlyWords){
  blocks=[];
  var label='',abc=fields['abc-source']||((fields.type==='text/vnd.abc')?fields.text:'')||'',above=fields['repertoire-sheet-format']==='chords';
  for(var l of abc.split('\n')){
   if(/^P:/.test(l)){label=l.slice(2).trim();if(above)label=label.replace(/^A[12]( igen)?$/,'Omkvæd').replace(/^B$/,'Vers 1');continue}
   if(/^[wW]:/.test(l)){
    let line=l.slice(2).replace(/[_*|]/g,' ').replace(/-\s*/g,'').replace(/~/g,' ').replace(/\s+/g,' ').trim();
    if(real(line)&&/[a-zæøå]/i.test(line))add(label,[line]);
   }else if(above&&!onlyWords){for(let m of l.matchAll(/"\^([^"]+)"/g))if(real(m[1]))add(label,[m[1]])}
  }
  return blocks;
 }
 // Explicit, authored school-wiki text retains its existing priority.
 var direct=f['repertoire-projector-slides-source'];
 var slides=fromSlides((direct&&wiki.getTiddlerText(direct))||f['repertoire-projector-slides']);
 if(slides.length)return slides;
 // Find the actual lyric-bearing arrangement, not the canonical rehearsal riff.
 var views=[];try{views=JSON.parse(f['repertoire-song-views']||'[]');if(!Array.isArray(views))views=[]}catch(e){}
 var preferred=f['repertoire-song-default-view'];
 var candidates=views.filter(v=>v&&(v.kind==='lyrics'||v.kind==='notation')).sort((a,b)=>
  (b.kind==='lyrics'?2:0)+(b.id===preferred?1:0)-(a.kind==='lyrics'?2:0)-(a.id===preferred?1:0));
 var sources=new Set();
 for(var view of candidates){
  var fields=view.abcSource?wiki.getTiddler(view.abcSource)?.fields:f;
  if(!fields||sources.has(fields.title))continue;
  sources.add(fields.title);
  var lyrics=fromABC(fields,true);if(lyrics.length)return lyrics;
 }
 if(!sources.has(f.title)){var local=fromABC(f,true);if(local.length)return local;}
 // Legacy chord sheets can store lyrics as above-staff annotations.
 for(var view of candidates.filter(v=>v.kind==='lyrics')){
  var fields=view.abcSource?wiki.getTiddler(view.abcSource)?.fields:f;
  if(fields){var lyrics=fromABC(fields,false);if(lyrics.length)return lyrics;}
 }
 var local=fromABC(f,false);if(local.length)return local;
 // Older multi-deck projector sources are a fallback when no notation has words.
 var refs=String(f['repertoire-projector-slide-sources']||'');
 var titles=Array.from(refs.matchAll(/\[\[([^\]]+)\]\]|([^\s\[\]]+)/g),m=>m[1]||m[2]);
 for(var title of titles){var lyrics=fromSlides(wiki.getTiddlerText(title));if(lyrics.length)return lyrics;}
 if(f.title&&f.text?.includes('|'+f.title+' – sangversion]]')){
  let alt=wiki.getTiddler(f.title+' – sangversion');if(alt)return plainSong(wiki,alt.fields,visited)
 }
 return [];
}
exports.read=plainSong;
