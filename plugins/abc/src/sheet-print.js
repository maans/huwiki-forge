/*\
title: $:/plugins/huwiki/abc/sheet-print.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var Print=require('$:/plugins/huwiki/abc/print-export.js');
var geometry={width:210,height:297,margin:0};
function el(doc,tag,cls){var node=doc.createElement(tag);node.className=cls;return node;}
function sheetPages(doc,title,rows,kind){
 var pages=[],svg,y,last='',held='',width=1080,height=1527,inner=956;
 function draw(tag,attrs,value){
  var e=doc.createElementNS('http://www.w3.org/2000/svg',tag);
  Object.keys(attrs).forEach(function(k){e.setAttribute(k,attrs[k]);});
  if(value)e.textContent=value;
  svg.appendChild(e);return e;
 }
 var measure=doc.createElement('canvas').getContext('2d');
 function len(str,size,bold){measure.font=(bold?'bold ':'')+size+'px Arial';return measure.measureText(str).width;}
 function txt(str,x,y,size,bold,limit){
  if(!str)return;
  var attrs={x:x,y:y,'font-size':size,'font-weight':bold?700:400,'font-family':'Arial, sans-serif'};
  if(limit&&len(str,size,bold)>limit){attrs.textLength=limit;attrs.lengthAdjust='spacingAndGlyphs';}
  draw('text',attrs,str);
 }
 function page(){
  var p=el(doc,'section','huwabc-page'),body=el(doc,'div','huwabc-page-body'),block=el(doc,'div','huwabc-system-block');
  p.appendChild(body);body.appendChild(block);pages.push(p);
  svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 '+width+' '+height);block.appendChild(svg);
  txt(title,62,81,35,true,830);txt(String(pages.length),975,81,19,false);
  draw('path',{d:'M62 103H1018',stroke:'#659387','stroke-width':2});y=120;last='';
 }
 page();
 rows.forEach(function(row,i){
  var lines=[[]],used=0,grid=kind==='chords',lineH=grid?79:62;
  if(!grid)row.bars.forEach(function(bar){(bar.segments||[]).forEach(function(seg){
   var chord=seg.names.join(' '),words=[seg.before,seg.text].filter(Boolean).join(' ');
   if(!words&&(!chord||held===chord))return;
   if(chord)held=chord;
   var w=Math.min(inner,Math.max(len(words,24,false),len(chord,22,true))+19);
   if(used+w>inner){lines.push([]);used=0;}
   lines[lines.length-1].push({x:used,w:w,chord:chord,words:words});used+=w;
  });});
  if(!grid&&!lines[0].length)return;
  var next=rows[i+1],reserve=last!==row.name&&next&&next.name===row.name?lineH:0;
  if(y+lineH+(last===row.name?0:42)+reserve>1458)page();
  if(last!==row.name){txt(row.name,62,y+29,22,true);y+=42;last=row.name;}
  if(grid){
   var cell=inner/Math.max(4,row.bars.length);
   row.bars.forEach(function(bar,j){
    var x=62+j*cell,k=j+1;while(k<row.bars.length&&!(row.bars[k].annotations||[]).length)k++;
    txt((bar.annotations||[]).join(' '),x+6,y+22,21,false,(k-j)*cell-12);
    draw('rect',{x:x,y:y+30,width:cell,height:40,fill:'none',stroke:'#acc4bb'});
    txt((bar.startRepeat?'|: ':'')+bar.chords.map(function(c){return c.name;}).join('   ')+(bar.endRepeat?' :|':''),x+7,y+58,23,true,cell-14);
   });y+=lineH;
  }else lines.forEach(function(line){
   if(y+lineH>1458){
    page();
    if(row.name){txt(row.name,62,y+29,22,true);y+=42;last=row.name;}
   }
   line.forEach(function(t){txt(t.chord,62+t.x,y+22,22,true,t.w-10);txt(t.words,62+t.x,y+50,24,false,t.w-10);});y+=lineH;
  });
 });
 return pages;
}

function bassPages(doc,title,model,key){
 var pages=[],page,svg,y,last;
 var width=1080,height=1527,left=62,inner=956,rowHeight=78;
 var measure=doc.createElement('canvas').getContext('2d');
 function draw(tag,attrs,label){
  var node=doc.createElementNS('http://www.w3.org/2000/svg',tag);
  Object.keys(attrs).forEach(function(k){node.setAttribute(k,attrs[k]);});
  if(label!==undefined)node.textContent=label;
  svg.appendChild(node);
 }
 function text(label,x,baseline,size,bold,limit){
  var attrs={x:x,y:baseline,'font-size':size,'font-weight':bold?700:400,'font-family':'Arial, sans-serif'};
  measure.font=(bold?'bold ':'')+size+'px Arial';
  if(limit&&measure.measureText(label).width>limit){attrs.textLength=limit;attrs.lengthAdjust='spacingAndGlyphs';}
  draw('text',attrs,label);
 }
 function nextPage(){
  page=el(doc,'section','huwabc-page');
  var body=el(doc,'div','huwabc-page-body'),system=el(doc,'div','huwabc-system-block');
  svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 '+width+' '+height);
  system.appendChild(svg);body.appendChild(system);page.appendChild(body);pages.push(page);
  text(title,left,74,40,true,inner);
  text('Akkordark til bas'+(key?' · '+key:''),left,109,24,false,inner);
  draw('line',{x1:left,x2:left+inner,y1:128,y2:128,stroke:'#879b9b','stroke-width':2});
  y=153;last=null;
 }
 nextPage();
 model.rows.forEach(function(row,i){
  var heading=row.name&&row.name!==last;
  var next=model.rows[i+1],reserve=heading&&next&&next.name===row.name?rowHeight:0;
  if(y+rowHeight+(heading?36:0)+reserve>1453){nextPage();heading=!!row.name;}
  if(heading){text(row.name,left,y+23,24,true,inner);y+=36;}
  last=row.name;
  var cell=inner/Math.max(4,row.bars.length);
  row.bars.forEach(function(bar,j){
   var x=left+j*cell, m=bar.chords.length;
   draw('rect',{x:x,y:y,width:cell,height:62,fill:'none',stroke:'#9baeb1'});
   var markings=[bar.number,bar.ending?bar.ending+'.':'',bar.startRepeat?'|:':'',bar.endRepeat?':|':'',bar.double&&!bar.endRepeat?'‖':''].filter(Boolean).join('   ');
   text(markings,x+8,y+18,15,false,cell-16);
   if(!m)return;
   // Give changes their approximate beat positions and keep long slash chords distinct.
   var size=m>5?21:25,gap=5;
   measure.font='bold '+size+'px Arial';
   var widths=bar.chords.map(function(chord){return measure.measureText(chord.name).width;});
   var total=widths.reduce(function(sum,w){return sum+w;},0),available=cell-16-gap*(m-1);
   var scale=total>0?Math.min(1,Math.max(1,available)/total):1;
   widths=widths.map(function(w){return w*scale;});
   var positions=bar.chords.map(function(chord,k){
    var desired=8+(cell-16)*Math.max(0,Math.min(1,chord.position??k/m));
    return desired;
   });
   for(var k=1;k<m;k++)positions[k]=Math.max(positions[k],positions[k-1]+widths[k-1]+gap);
   positions[m-1]=Math.min(positions[m-1],cell-8-widths[m-1]);
   for(var k=m-2;k>=0;k--)positions[k]=Math.min(positions[k],positions[k+1]-widths[k]-gap);
   bar.chords.forEach(function(chord,k){text(chord.name,x+positions[k],y+46,size,true,widths[k]);});
  });
  y+=rowHeight;
 });
 return pages;
}
function transcriptRows(model){
 var transcript=model.transcription,anchors=transcript.wordAnchors||[],chordByBar=new Map();
 (model.chart.measures||[]).forEach(function(bar){if(bar.chords.length)chordByBar.set(bar.number,bar.chords[0].name);});
 return transcript.lines.map(function(line,index){
  var segments=String(line.text||'').trim().split(/\s+/).filter(Boolean).map(function(word,i){
   var match=anchors.filter(function(anchor){
    return anchor.lyricLine===index&&anchor.lyricWord===i&&chordByBar.has(anchor.measure);
   }).sort(function(a,b){return Number(!!b.confirmed)-Number(!!a.confirmed);})[0];
   return {text:word,names:match?[chordByBar.get(match.measure)]:[]};
  });
  return {name:'',bars:[{segments:segments}]};
 });
}
function open(doc,options){
 var model=options.model,kind=options.kind,title=options.title,key=options.key||'';
 if(!model)return false;
 var rows=model.rows;
 if(kind==='lyrics'&&!model.annotationMode&&(model.transcription.lines||[]).length)rows=transcriptRows(model);
 else if(kind==='lyrics'&&!model.annotationMode)kind='chords';
 if(!rows.length)return false;
 var label=kind==='bass'?'Akkordark til bas':kind==='lyrics'?'Tekst med akkorder':'Akkordskema';
 var pages=kind==='bass'?bassPages(doc,title,model,key):sheetPages(doc,title,rows,kind);
 return Print.open({doc:doc,title:title+' · '+label,filename:title+' – '+label+(key?' – '+key:'')+'.pdf',
  pages:pages,geom:geometry,language:options.language,context:options.context});
}
exports.open=open;
exports.pages=sheetPages;
exports.geometry=geometry;
})();
