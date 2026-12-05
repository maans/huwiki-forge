/*\
title: $:/plugins/huwiki/abc/source-assist.js
type: application/javascript
module-type: library
\*/
(function(){'use strict';
function escape(s){return s.replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function span(k,s){return '<span class="abc-code-'+k+'">'+escape(s)+'</span>';}
// A persistent selection drawn behind the transparent textarea. Native textarea
// selection becomes invisible as soon as the floating editor receives focus.
// Use UTF-16 JavaScript offsets from the ABC editor model, never text matching.
function normalizeRanges(ranges,length){
 var entries=Array.isArray(ranges)?ranges:ranges?[ranges]:[];
 return entries.map(function(r){
  var a=Number(r&&r.start),b=Number(r&&r.end);
  if(!Number.isFinite(a)||!Number.isFinite(b))return null;
  a=Math.min(length,Math.max(0,Math.floor(a)));
  b=Math.min(length,Math.max(a,Math.floor(b)));
  return {start:a,end:b};
 }).filter(Boolean).sort(function(a,b){return a.start-b.start||a.end-b.end;});
}
function highlight(source,selection){
 source=String(source||'');var ranges=normalizeRanges(selection,source.length),used={};
 function caret(at){
  var show=ranges.some(function(r){return r.start===at&&r.end===at;});
  if(!show||used[at])return '';
  used[at]=true;return '<span class="huwabc-source-insertion" aria-hidden="true"></span>';
 }
 function render(kind,part,at){
  if(!part)return caret(at);
  var cuts=[at,at+part.length];
  ranges.forEach(function(r){
   if(r.start>at&&r.start<at+part.length)cuts.push(r.start);
   if(r.end>at&&r.end<at+part.length)cuts.push(r.end);
  });
  cuts.sort(function(a,b){return a-b;});
  var out='';
  for(var i=0;i<cuts.length-1;i++){
   var from=cuts[i],to=cuts[i+1];if(from===to)continue;
   out+=caret(from);
   var raw=part.slice(from-at,to-at),html=kind?span(kind,raw):escape(raw);
   if(ranges.some(function(r){return r.start<to&&r.end>from}))html='<span class="huwabc-source-match">'+html+'</span>';
   out+=html;
  }
  return out+caret(at+part.length);
 }
 var lines=source.split('\n'),offset=0,output=[];
 lines.forEach(function(line){
  var base=offset;
  if(/^\s*%/.test(line))output.push(render('comment',line,base));
  else if(/^w:/.test(line))output.push(render('lyric',line,base));
  else if(/^[A-Za-z]:/.test(line))output.push(render('header',line.slice(0,2),base)+render(null,line.slice(2),base+2));
  else{
   var re=/(?:"(?:\\.|[^"\\])*")|%.*$|!?[\^_=]*[A-Ga-g][,']*\d*(?:\/\d*)?|[|:\[\](){}]|\bz\d*\b/g;
   var out='',last=0,m;
   while((m=re.exec(line))){
    out+=render(null,line.slice(last,m.index),base+last);
    out+=render(m[0][0]==='"'?'chord':m[0][0]==='%'?'comment':/[A-Ga-gz]/.test(m[0])?'note':'symbol',m[0],base+m.index);
    last=re.lastIndex;
   }
   output.push(out+render(null,line.slice(last),base+last));
  }
  offset+=line.length+1;
 });
 return output.join('\n')+'\n';
}
var headers=[['X:1','Nummer'],['T:','Titel'],['C:','Komponist'],['M:4/4','Taktart'],['L:1/8','Standard nodelængde'],['Q:1/4=100','Tempo'],['K:C','Toneart'],['V:1 clef=treble','Stemme'],['w:','Sangtekst under noderne']];
var directives=[['%%MIDI program 0','Instrument: klaver'],['%%score (1 2)','To stemmer på samme system'],['%%staffsep 60','Afstand mellem systemer'],['%%vocalfont Helvetica 12','Sangtekstens skrifttype']];
var basics=[['[CEG]','Akkord: tre samtidige toner'],['(3CDE','Triol'],['z4','Pause'],['|','Taktstreg'],['|: C D E F :|','Gentagelse'],['^C','Kryds'],['_B','B: sænket H'],['=F','Opløsningstegn'],['"C"','Becifring'],['C-C','Bindebue']];
function suggestions(source,pos,force){var start=source.lastIndexOf('\n',pos-1)+1,line=source.slice(start,pos),options=[],from=start;
 if(/^K:\s*/.test(line)){from=start+line.match(/^K:\s*/)[0].length;options=['C','G','D','A','E','F','Bb','Eb','Am','Em','Dm','G dor','D mix'].map(function(x){return [x,'Toneart'];});}
 else if(/^M:\s*/.test(line)){from=start+line.match(/^M:\s*/)[0].length;options=['4/4','3/4','2/4','6/8','9/8','12/8'].map(function(x){return [x,'Taktart'];});}
 else if(/^L:\s*/.test(line)){from=start+line.match(/^L:\s*/)[0].length;options=['1/4','1/8','1/16','1/2'].map(function(x){return [x,'Standard nodelængde'];});}
 else if(/^%/.test(line))options=directives;
 else if(/^[A-Za-z]?$/.test(line))options=headers;
 else {var chord=/"([^"\n]*)$/.exec(line);if(chord&&line.split('"').length%2===0){from=start+chord.index;options=['C','Cm','C7','Cmaj7','Dm','Dm7','G','G7','Am','F','Bb'].map(function(x){return ['"'+x+'"','Becifring'];});}else if(force){from=pos;options=basics;} }
 var prefix=source.slice(from,pos).toLowerCase();return options.filter(function(p){return !prefix||p[0].toLowerCase().startsWith(prefix);}).slice(0,10).map(function(p){return {text:p[0],label:p[1],from:from,to:pos};});}
function mount(area){var parent=area.parentNode,wrap=document.createElement('div');wrap.className='huwabc-source-editor';var pre=document.createElement('pre');pre.setAttribute('aria-hidden','true');parent.insertBefore(wrap,area);wrap.appendChild(pre);wrap.appendChild(area);area.setAttribute('autocapitalize','off');area.setAttribute('autocomplete','off');var bar=document.createElement('div');bar.className='huwabc-source-help';var help=document.createElement('button');help.type='button';help.className='huwabc-btn';help.textContent='ABC-forslag';bar.appendChild(help);var legend=document.createElement('span');legend.textContent='Ctrl+mellemrum · vælg med ↓ og Enter · Esc lukker';bar.appendChild(legend);parent.appendChild(bar);var list=document.createElement('div');list.className='huwabc-source-suggestions';list.setAttribute('role','listbox');list.setAttribute('aria-label','ABC-forslag');list.hidden=true;parent.appendChild(list);var items=[],active=-1,sourceRanges=[];
 var paintedSource=null,paintedRanges='',sourceLines=[];
 function syncScroll(){pre.scrollTop=area.scrollTop;pre.scrollLeft=area.scrollLeft;}
 function paint(){
  var source=area.value,ranges=normalizeRanges(sourceRanges,source.length),signature=JSON.stringify(ranges);
  var changed=source!==paintedSource;
  if(changed){
   pre.textContent='';var offset=0;
   sourceLines=source.split('\n').map(function(text){
    var node=document.createElement('span');node.className='huwabc-source-line';pre.appendChild(node);
    var line={text:text,start:offset,end:offset+text.length,node:node,selection:null};offset+=text.length+1;return line;
   });
  }
  // Keep the score's colored DOM. A new selection changes only its previous
  // and next source lines, rather than reparsing thousands of syntax spans.
  if(changed||signature!==paintedRanges){
   sourceLines.forEach(function(line){
    var local=ranges.filter(function(r){
     return r.start===r.end?r.start>=line.start&&r.start<=line.end:
      line.end>line.start&&r.start<line.end&&r.end>line.start;
    }).map(function(r){return {start:Math.max(0,r.start-line.start),end:Math.min(line.text.length,r.end-line.start)};});
    var key=JSON.stringify(local);
    if(key!==line.selection){line.node.innerHTML=highlight(line.text,local);line.selection=key;}
   });
   paintedSource=source;paintedRanges=signature;
  }
  syncScroll();
 }
 function setSelection(ranges){sourceRanges=normalizeRanges(ranges,area.value.length);paint();}
 function clearSelection(){setSelection(null);}
 function selectionBounds(){
  var mark=pre.querySelector('.huwabc-source-match,.huwabc-source-insertion');if(!mark)return null;
  var fragments=mark.getClientRects(),r=fragments[0]||mark.getBoundingClientRect();
  if(!r.width&&!r.height)return null;
  var p=pre.getBoundingClientRect(),x=pre.scrollLeft-p.left,y=pre.scrollTop-p.top;
  return {top:r.top+y,bottom:r.bottom+y,left:r.left+x,right:r.right+x};
 }
 function close(){list.hidden=true;active=-1;area.setAttribute('aria-expanded','false');}
 function mark(){Array.from(list.children).forEach(function(b,i){b.classList.toggle('active',i===active);b.setAttribute('aria-selected',String(i===active));});}
 function apply(i){var s=items[i];if(!s)return;var end=s.to;if(s.text.endsWith('"')&&area.value[end]==='"')end++;area.setRangeText(s.text,s.from,end,'end');close();area.focus({preventScroll:true});area.dispatchEvent(new Event('input',{bubbles:true}));close();}
 function suggest(force){if(force)area.setSelectionRange(area.selectionEnd,area.selectionEnd);if(area.selectionStart!==area.selectionEnd){close();return;}items=suggestions(area.value,area.selectionStart,force);list.textContent='';active=-1;items.forEach(function(s,i){var b=document.createElement('button');b.type='button';b.setAttribute('role','option');b.textContent=s.text+' — '+s.label;b.onmousedown=function(e){e.preventDefault();};b.onclick=function(){apply(i);};list.appendChild(b);});list.hidden=!items.length;area.setAttribute('aria-expanded',String(!!items.length));}
 area.addEventListener('input',function(e){paint();if(!e.isComposing)suggest(false);});area.addEventListener('scroll',syncScroll);area.addEventListener('keydown',function(e){if(e.isComposing)return;if(e.ctrlKey&&e.code==='Space'){e.preventDefault();e.stopPropagation();suggest(true);return;}if(list.hidden)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();active=(active+(e.key==='ArrowDown'?1:items.length-1)+items.length)%items.length;mark();}else if((e.key==='Enter'||e.key==='Tab')&&active>=0){e.preventDefault();e.stopPropagation();apply(active);}},true);help.onclick=function(){area.focus({preventScroll:true});suggest(true);};area.addEventListener('blur',function(){setTimeout(function(){if(document.activeElement!==area&&!list.contains(document.activeElement))close();},150);});paint();return {update:paint,setSelection:setSelection,clearSelection:clearSelection,selectionBounds:selectionBounds};}
exports.highlight=highlight;exports.suggestions=suggestions;exports.mount=mount;
})();
