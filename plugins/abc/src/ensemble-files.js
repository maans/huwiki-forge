/*\
title: $:/plugins/huwiki/abc/ensemble-files.js
type: application/javascript
module-type: library
\*/
'use strict';
const Tools=require('$:/plugins/huwiki/abc/loader.js');
const Pages=require('$:/plugins/huwiki/abc/page-view.js');
const Layout=require('$:/plugins/huwiki/abc/ensemble-layout.js');
const Font=require('$:/plugins/huwiki/abc/jazz-font.js');
const Accompaniment=require('$:/plugins/huwiki/abc/accompaniment.js');
const Sheet=require('$:/plugins/huwiki/abc/sheet-layout.js');
// File tools reuse the plugin's existing exporters. They create no player or mixer.
exports.run=function(kind,{widget,ABC,tiddler,source,config,score,ids}){
 const wiki=widget.wiki,title=tiddler.fields.title,doc=widget.document;
 if(kind==='abc'){Tools.download(source,Tools.fileName(title)+'.abc','text/vnd.abc;charset=utf-8');return;}
 if(kind==='midi'){
  const midi=require('$:/plugins/huwiki/abc/ensemble-midi.js').build(ABC,score,ids,config);
  Tools.download(midi,Tools.fileName(title)+'.mid','audio/midi');return;
 }
 if(kind==='print'){
  const holder=doc.createElement('div');holder.style.cssText='position:absolute;left:-20000px;top:0;width:1100px';doc.body.appendChild(holder);
  const root=doc.createElement('div');holder.appendChild(root);let pager;
  try{const scale=Sheet.noteScale(tiddler.fields),tune=Layout.render(ABC,root,source,{oneSvgPerLine:true,staffwidth:1100/scale,scale});
   // A multi-instrument score has its own notation mode. Do not label its
   // written saxophone/trumpet parts with the global single-instrument profile.
   const label=(config.notationDescription?'Individuel nodevisning':config.notationMode==='written'?'Skrevne stemmer':'C-partitur · klingende')+(config.notationDescription?' · '+config.notationDescription:'');
   const instrumentView={notationStatus:()=>label,printLabel:()=>label};
   const context={...config.printContext,noteScale:Math.round(scale*100),onNoteScale:value=>{wiki.setText(title,'abc-print-note-scale',undefined,String(value));exports.run('print',{widget,ABC,tiddler:wiki.getTiddler(title),source,config,score,ids});}};
   pager=Pages.mount(root,{wiki,title,audio:false,instrumentView});pager.layout(tune,{...tiddler.fields,'abc-lines-per-page':config.printLinesPerPage});pager.openPrintPreview(Font.css(),null,context);
  }finally{if(pager)pager.destroy();holder.remove();}return;
 }
 if(kind==='cues'){wiki.setText('$:/temp/huwiki/abc/cue-selection','text',undefined,title);widget.dispatchEvent({type:'tm-navigate',navigateTo:'Stiknoder',navigateFromNode:widget,navigateFromTitle:title});return;}
 if(kind==='editor'){widget.dispatchEvent({type:'tm-edit-tiddler',param:title,tiddlerTitle:title});return;}
 if(kind==='site'){
  const publisher=require('$:/plugins/huwiki/abc/site-publisher.js'),share=require('$:/plugins/huwiki/abc/site-share.js');
  const choices={siteHeading:wiki.getTiddlerText('$:/config/huwiki/abc/site-heading','TiddlyWiki Musik Edition'),showSiteHeading:true};
  const build=(c,preview)=>publisher.build(wiki,source,tiddler.fields,title,{...(preview?{baseUrl:doc.baseURI,preview:true}:{}),...c});
  share.previewHtml(build(choices,true),Tools.fileName(title)+'-site.html',()=>{},Tools.download,{language:'da',...choices,previewHtml:c=>build(c,true),downloadHtml:c=>build(c,false)});
 }
};

