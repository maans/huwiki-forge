/*\
title: $:/plugins/huwiki/abc/projector-lyrics-editor.js
type: application/javascript
module-type: widget
\*/
(function(){
'use strict';
var Widget=require('$:/core/modules/widgets/widget.js').widget;
var I18n=require('$:/plugins/huwiki/abc/i18n.js');
var inlineField='repertoire-projector-slides';

function read(value){
 try{
  var data=JSON.parse(value),slides=Array.isArray(data)?data:data&&data.slides;
  return Array.isArray(slides)?{data:data,slides:slides}:null;
 }catch(ignore){return null;}
}
function hasLines(slide){
 return !!slide&&Array.isArray(slide.lines)&&slide.lines.length>0&&slide.lines.every(function(line){return typeof line==='string';});
}
function voiceColumns(slide){
 var columns=slide&&slide.columns;
 return Array.isArray(columns)&&(columns.length===2||columns.length===3||columns.length===4)&&columns.every(function(column){
  return hasLines(column)&&typeof column.label==='string';
 })?columns:null;
}
function mountReader(host,wiki,title){
 var project=read(wiki.getTiddlerText(title)),doc=host.ownerDocument,danish=I18n.language(wiki)==='da';
 var article=doc.createElement('div');article.className='huwabc-projector-lyrics-reader';
 function verse(parent,lines){
  var paragraph=doc.createElement('p');paragraph.textContent=lines.join('\n');parent.appendChild(paragraph);
 }
 (project?project.slides:[]).forEach(function(slide,index){
  var columns=voiceColumns(slide);
  if(!columns&&!hasLines(slide))return;
  var section=doc.createElement('section'),heading=doc.createElement('h3');
  heading.textContent=slide.label||(danish?'Afsnit ':'Section ')+(index+1);
  section.appendChild(heading);article.appendChild(section);
  if(!columns){verse(section,slide.lines);return;}
  var grid=doc.createElement('div');grid.className='huwabc-lyrics-voice-grid';grid.style.setProperty('--huwabc-choir-columns',String(columns.length));section.appendChild(grid);
  columns.forEach(function(column){
   var part=doc.createElement('div'),label=doc.createElement('h4');
   label.textContent=column.label;part.appendChild(label);verse(part,column.lines);grid.appendChild(part);
  });
 });
 if(!article.firstChild){
  article.textContent=danish?'Der er ingen sanglinjer at vise.':'There are no lyric lines to display.';
 }
 host.appendChild(article);
}
function mount(host,wiki,title,field,folded){
 var raw=wiki.getTiddler(title)?.fields[field],project=read(raw);
 if(!project||!project.slides.some(function(slide){return hasLines(slide)||voiceColumns(slide);}))return null;
 var doc=host.ownerDocument,danish=I18n.language(wiki)==='da';
 function tr(da,en){return danish?da:en;}
 function node(tag,value){
  var el=doc.createElement(tag);if(value!==undefined)el.textContent=value;return el;
 }
 var heading=tr('Projektortekst','Projector lyrics');
 var section=node(folded?'details':'section');section.className='huwabc-projector-lyrics-editor';
 section.appendChild(node(folded?'summary':'h3',heading));
 var body=node('div');body.className='huwabc-projector-lyrics-fields';
 var status=node('p');status.setAttribute('role','status');
 var multipart=project.slides.some(voiceColumns);
 body.append(node('p',multipart?tr(
  'Ret sanglinjerne i hver stemmes kolonne.',
  'Edit each part in its own column.'
 ):tr(
  'Ret ordene linje for linje. Hver linje beholder sin placering i musikken.',
  'Edit the words one line at a time. Each line keeps its position in the music.'
 )),status);
 var changedLabel=tr('Teksten er ændret i kladden.','The lyrics have changed in the draft.');
 function lineEditors(parent,lines,voice){
  lines.forEach(function(line,lineIndex){
   var label=node('label'),name=tr('Linje ','Line ')+(lineIndex+1),input=node('textarea');
   input.rows=2;input.value=line;input.spellcheck=true;
   if(voice)input.setAttribute('aria-label',voice+' · '+name);
   else label.appendChild(node('span',name));
   label.appendChild(input);parent.appendChild(label);
   input.addEventListener('input',function(event){
    if(event.isComposing)return;
    saveLine();
   });
   input.addEventListener('compositionend',saveLine);
   function saveLine(){
    var current=wiki.getTiddler(title);
    if(!current||current.fields[field]!==raw){
     status.textContent=tr('Kladden er ændret et andet sted. Åbn editoren igen.','The draft changed elsewhere. Reopen the editor.');
     return;
    }
    var next=input.value.replace(/\s*[\r\n]+\s*/g,' ');
    if(input.value!==next)input.value=next;
    if(!next.trim()&&!lines.some(function(value,other){return other!==lineIndex&&value.trim();})){
     status.textContent=voice?tr('Stemmen skal have mindst én linje med tekst i afsnittet.','The part needs at least one line of text in this section.'):
      tr('Et slide skal have mindst én linje med tekst.','A slide needs at least one line of text.');
     return;
    }
    if(lines[lineIndex]===next){status.textContent='';return;}
    lines[lineIndex]=next;
    raw=JSON.stringify(project.data);
    wiki.addTiddler(new $tw.Tiddler(current,{[field]:raw}));
    status.textContent=changedLabel;
   }
  });
 }
 project.slides.forEach(function(slide,index){
  var columns=voiceColumns(slide);
  if(!columns&&!hasLines(slide))return;
  var group=node('fieldset');
  group.appendChild(node('legend',slide.label||tr('Afsnit ','Section ')+(index+1)));
  body.appendChild(group);
  if(!columns){lineEditors(group,slide.lines);return;}
  var grid=node('div');grid.className='huwabc-lyrics-voice-grid';grid.style.setProperty('--huwabc-choir-columns',String(columns.length));group.appendChild(grid);
  columns.forEach(function(column){
   var part=node('div');part.appendChild(node('h4',column.label));grid.appendChild(part);
   lineEditors(part,column.lines,column.label);
  });
 });
 section.appendChild(body);
 host.appendChild(section);
 return section;
}
function LyricsEditor(parseTreeNode,options){this.initialise(parseTreeNode,options);}
LyricsEditor.prototype=new Widget();
LyricsEditor.prototype.render=function(parent,next){
 this.parentDomNode=parent;this.computeAttributes();this.execute();
 var host=this.document.createElement('div');
 parent.insertBefore(host,next);this.domNodes.push(host);
 this.title=this.getVariable('currentTiddler');
 this.readOnly=this.getAttribute('mode')==='read';
 if(this.readOnly)mountReader(host,this.wiki,this.title);
 else if(!mount(host,this.wiki,this.title,'text',false)){
  host.textContent=I18n.language(this.wiki)==='da'?'Der er ingen sanglinjer at redigere.':'There are no lyric lines to edit.';
 }
};
LyricsEditor.prototype.refresh=function(changedTiddlers){
 if(this.computeAttributes().mode||this.readOnly&&changedTiddlers[this.title]){
  this.refreshSelf();return true;
 }
 return false;
};
exports['huwabc-projector-lyrics-editor']=LyricsEditor;
exports.mountInline=function(host,wiki,title){return mount(host,wiki,title,inlineField,true);};
})();
