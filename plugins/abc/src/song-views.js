/*\
title: $:/plugins/huwiki/abc/song-views.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var Assets=require('$:/plugins/huwiki/abc/projector-sources.js');
function value(text){return typeof text==='string'?text.trim():'';}
function readList(text){try{var list=JSON.parse(text||'[]');return Array.isArray(list)?list:[];}catch(ignore){return [];}}
function playbackShift(fields){var shift=Number(fields&&fields['abc-playback-transpose']);return Number.isInteger(shift)&&shift>=-24&&shift<=24?shift:0;}
function sourceKey(source,fields){
 var key=/^K:\s*([A-Ga-g])([#b]?)([^\s\r\n]*)/m.exec(String(source||''))||/^([A-Ga-g])([#b]?)(.*)$/.exec(value(fields&&fields['abc-key']));
 if(!key)return null;var root=key[1].toUpperCase(),pc={C:0,D:2,E:4,F:5,G:7,A:9,B:11}[root]+(key[2]==='#'?1:key[2]==='b'?-1:0);
 return {pc:(pc+12)%12,label:root+key[2]+key[3],mode:key[3]};
}
function keyStatus(source,fields,choice){
 var shift=playbackShift(fields),capo=Number(fields&&fields['repertoire-capo']),key=sourceKey(source,fields);
 if(!key||!shift&&!(capo>0))return '';
 var names=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
 var parts=['Greb '+key.label];if(Number.isInteger(capo)&&capo>0)parts.push('Capo '+capo);
 parts.push('Klinger '+names[(key.pc+shift+24)%12]+key.mode);
 if(choice&&choice.kind==='pdf'&&choice.key)parts.push('PDF-noder '+choice.key);
 return parts.join(' · ');
}
function soundingConfig(config,fields,source){
 var shift=playbackShift(fields);if(!shift)return config;
 var key=sourceKey(source,fields),selected=config.droneSa;
 var root=selected!=='auto'&&/^(?:[0-9]|1[01])$/.test(String(selected))?Number(selected):key?key.pc:0;
 return Object.assign({},config,{droneSa:String((root+shift+24)%12)});
}
function shiftNotes(notes,shift){return (notes||[]).map(function(note){
 if(typeof note==='number')return Math.max(0,Math.min(127,note+shift));
 if(!note||!Number.isFinite(Number(note.pitch))||Number(note.instrument)===128||note.channel===9)return note;
 return Object.assign({},note,{pitch:Math.max(0,Math.min(127,Number(note.pitch)+shift))});
});}
function soundingAudio(tune,fields){
 if(!tune||typeof tune.setUpAudio!=='function')return;
 var shift=playbackShift(fields),base=tune.setUpAudio._huwabcSongPitchBase||tune.setUpAudio;
 if(!shift){tune.setUpAudio=base;return;}
 var decorated=function(options){
  var sequence=base.call(this,options),copy=Object.assign({},sequence);
  copy.tracks=(sequence.tracks||[]).map(function(track){
   var percussion=track.huwabcPart==='drumVolume'||track.huwabcPart==='metronomeVolume'||track.some(function(event){return event.cmd==='program'&&(Number(event.instrument)===128||event.channel===9);});
   var result=track.map(function(event){return !percussion&&event.cmd==='note'?shiftNotes([event],shift)[0]:event;});
   Object.keys(track).forEach(function(key){if(!/^\d+$/.test(key))result[key]=track[key];});return result;
  });return copy;
 };
 decorated._huwabcSongPitchBase=base;tune.setUpAudio=decorated;
}
// A score or PDF tagged with the tune's title is one more view of the tune. The order is
// TiddlyWiki's own for tags: the tune's list field decides. caption is the name in the menu.
function tagged(wiki,title){
 if(!title||!wiki||typeof wiki.getTiddlersWithTag!=='function')return [];
 return wiki.getTiddlersWithTag(title).map(function(name){
  var t=wiki.getTiddler(name),f=t&&t.fields;if(!f||f['draft.of']||name===title)return null;
  var pdf=f.type==='application/pdf',label=value(f.caption)||(name.indexOf(title+' · ')===0?name.slice(title.length+3):name);
  if(!pdf&&!abcSource(f))return null;
  return {id:('tag-'+name).slice(0,110),kind:pdf?'pdf':'notation',label:label,source:pdf?name:'',key:'',abcSource:pdf?'':name};
 }).filter(Boolean);
}
function choices(wiki,fields){
 fields=fields||{};var result=[],seen=Object.create(null),labels={lyrics:'Sangark · akkorder over teksten',chords:'Akkordskema · tekst over takterne',notation:'Noder (ABC)',bass:'Akkordark til bas',grips:'Akkordgreb',pdf:'PDF'};
 readList(fields['repertoire-song-views']).forEach(function(item){
  if(!item||typeof item!=='object'||!Object.prototype.hasOwnProperty.call(labels,item.kind))return;
  var id=value(item.id)||item.kind;if(seen[id]||id.length>120)return;seen[id]=true;
  result.push({id:id,kind:item.kind,label:value(item.label)||labels[item.kind],source:value(item.source),key:value(item.key),abcSource:value(item.abcSource)});
 });
 if(!result.length){
  var kind=fields['repertoire-sheet-format']==='chords'||fields['abc-chords-overview']==='yes'?'chords':'notation';
  result.push({id:kind,kind:kind,label:labels[kind],source:''});
  var pdfs=Object.create(null);
  ['repertoire-pdf','repertoire-guitar-pdf','repertoire-score-pdf'].forEach(function(key){
   var ref=value(fields[key]);if(!ref||pdfs[ref])return;pdfs[ref]=true;
   var f=Assets.fields(wiki,ref);result.push({id:result.length===1?'pdf':key,kind:'pdf',source:ref,label:value(fields[key+'-label'])||value(f.caption)||'PDF'});
  });
 }
 tagged(wiki,fields.title).forEach(function(view){
  if(result.some(function(v){return view.abcSource?v.abcSource===view.abcSource:v.source===view.source;}))return;
  var id=view.id,n=2;while(seen[id])id=view.id+'-'+n++;seen[id]=true;view.id=id;result.push(view);
 });
 if(!fields['abc-ensemble-data']&&!result.some(function(view){return view.kind==='bass';})&&
    /"[A-G][#b♯♭]?(?:[^"\r\n]*)"/.test(abcSource(fields))){
  var bassId='bass-chart';
  while(seen[bassId])bassId+='-abc';
  result.push({id:bassId,kind:'bass',label:labels.bass,source:''});
 }
 if(!fields['abc-ensemble-data']&&!result.some(function(view){return view.kind==='bass';})&&
    /"[A-G][#b♯♭]?(?:[^"\r\n]*)"/.test(abcSource(fields))){
  var bassId='bass-chart';
  while(seen[bassId])bassId+='-abc';
  result.push({id:bassId,kind:'bass',label:labels.bass,source:''});
 }
 if(!fields['abc-ensemble-data']&&!result.some(function(view){return view.kind==='grips';})){
  var chordSource=abcSource(fields),gripRef='';
  var hasChord=function(source){return /"[A-H][#b♯♭]?(?:[^"\r\n]*)"/.test(source);};
  if(!hasChord(chordSource)){
   var alternate=result.find(function(v){return v.kind!=='pdf'&&v.abcSource&&hasChord(abcSource(Assets.fields(wiki,v.abcSource)));});
   if(alternate){gripRef=alternate.abcSource;chordSource=abcSource(Assets.fields(wiki,gripRef));}
  }
  if(hasChord(chordSource)){
   var gripId='grips';while(seen[gripId])gripId+='-abc';
   result.push({id:gripId,kind:'grips',label:labels.grips,source:'',abcSource:gripRef});
  }
 }
 var esbNr=value(fields['esb-nr']),dgiNr=value(fields['dgi-nr']),nr=esbNr||dgiNr,ids=value(fields['esb-filer']).split(/\s+/).filter(function(id){return /^[a-zA-Z0-9_-]+$/.test(id);});
 if(nr&&!seen['esb-image'])result.push({id:'esb-image',kind:'pdf',label:ids.length?'Billede':'Billede · opslag mangler',source:ids.length?'https://drive.google.com/file/d/'+ids[0]+'/preview':'',esbNr:nr,esbIds:ids,songBook:esbNr?'Efterskolesangbogen':'DGI-sangbogen'});
 return result;
}
function abcSource(fields){
 fields=fields||{};
 if(typeof fields['abc-source']==='string'&&fields['abc-source'].trim())return fields['abc-source'];
 return fields.type==='text/vnd.abc'&&typeof fields.text==='string'?fields.text:'';
}
// A visual choice belongs to the song; its clock and notation belong to an
// arrangement. Never fill a missing linked arrangement with the song's ABC.
function resolve(wiki,canonical,choice,preparedSource){
 canonical=canonical||{};choice=choice||{};
 var canonicalTitle=value(canonical.title),sourceTitle=value(choice.abcSource)||canonicalTitle;
 var external=sourceTitle!==canonicalTitle,record=external&&wiki&&wiki.getTiddler?wiki.getTiddler(sourceTitle):null;
 var fields=external?record&&record.fields||{}:canonical;
 var source=!external&&preparedSource!==undefined?String(preparedSource):abcSource(fields);
 var error=source.trim()?'':'Nodekilden til denne visning er ikke tilgængelig.';
 return {canonicalTitle:canonicalTitle,sourceTitle:sourceTitle,viewId:choice.id||'',fields:fields,source:source,external:external,error:error,
  signature:JSON.stringify([sourceTitle,source,fields['abc-playback-transpose']||'',fields['repertoire-capo']||'',fields['abc-key']||''])};
}
function installStyle(host){
 var style=host.ownerDocument.createElement('style');style.textContent=
 '.huwabc-song-view-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0 14px;padding:8px 10px;border:1px solid #d5e0dc;border-radius:7px;background:#f5faf7;color:#203e34}.huwabc-song-view-toolbar label{font-size:13px;font-weight:600}.huwabc-song-view-toolbar select{max-width:100%;min-width:180px;flex:1;padding:8px 10px;border:1px solid #aebfb7;border-radius:5px;background:#fff;color:#203e34;font:inherit}.huwabc-song-view-toolbar[hidden],.huwabc-song-pdf[hidden]{display:none!important}.huwabc-song-grips-host[hidden]{display:none!important}.huwabc-song-grips-host{width:100%;min-width:0}.huwabc-grips-score-shell--background{position:absolute!important;left:-100000px!important;top:0!important;width:760px!important;visibility:hidden!important;pointer-events:none!important}.huwabc-song-views-player{position:relative}.huwabc-song-views-player .huwabc-minimal-paper.huwabc-song-paper--background{position:absolute!important;left:-100000px!important;top:0!important;width:760px!important;visibility:hidden!important;pointer-events:none!important}.huwabc-song-views-player .huwabc-chord-overview-source{position:absolute!important;left:-100000px!important;top:0!important;width:760px!important;display:block!important;visibility:hidden!important;pointer-events:none!important}.huwabc-song-pdf{width:100%;min-width:0}.huwabc-song-pdf-tools{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;margin:6px 0 12px;font:inherit}.huwabc-song-pdf-tools button,.huwabc-song-pdf-tools select{font:inherit;padding:7px 10px;background:#fff;color:#214b3d;border:1px solid #b5c9bf;border-radius:5px}.huwabc-song-pdf-pages{display:grid;grid-template-columns:repeat(var(--huwabc-pdf-shown,1),minmax(0,1fr));gap:10px;align-items:start}.huwabc-song-pdf-page{margin:0;min-width:0;background:#fff;border:1px solid #d2d8d5;box-shadow:0 2px 6px #0001}.huwabc-song-pdf-page img{display:block;width:100%;height:auto}.huwabc-song-pdf-page figcaption{font-size:12px;padding:4px 8px;text-align:right;color:#46554f}.huwabc-song-pdf-object{width:100%;height:75vh;min-height:440px;border:1px solid #cbd9d1;background:white}.huwabc-song-pdf-source{font-size:13px;margin:8px 0}.huwabc-song-pdf-source a{color:inherit}.huwabc-song-pdf-error{color:#942f26}.huwabc-song-pdf-tools button:focus-visible,.huwabc-song-pdf-tools select:focus-visible,.huwabc-song-view-toolbar select:focus-visible{outline:3px solid #2a765b;outline-offset:2px}';
 host.appendChild(style);return style;
}
function esbView(host,options){
 var doc=host.ownerDocument,c=options.choice,ids=c.esbIds,count=ids.length,page=Math.max(1,Math.min(count,Number(options.page)||1)),buttons=[],fitCleanup=null;
 function add(parent,tag,text){var el=doc.createElement(tag);el.textContent=text||'';parent.appendChild(el);return el;}
 var root=add(host,'div'),bar=add(root,'div',(c.songBook||'Efterskolesangbogen')+' · '+c.esbNr);
 root.className='esb-image-view';root.style.cssText='width:100%;min-width:0';
 bar.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px';
 if(count>1)ids.forEach(function(id,i){
  var b=add(bar,'button','Opslag '+(i+1));b.type='button';b.className='huwrep-button';b.onclick=function(){go(i);};buttons.push(b);
 });
 var link=add(bar,'a','Åbn i Drev'),body=add(root,'div');
 link.target='_blank';link.rel='noopener';link.hidden=!count;
 function paint(){
  if(fitCleanup){fitCleanup();fitCleanup=null;}body.textContent='';
  if(!count){body.textContent='Billedet mangler til dette nummer.';return;}
  buttons.forEach(function(b,i){b.setAttribute('aria-pressed',String(i===page-1));b.style.fontWeight=i===page-1?'bold':'normal';});
  var id=ids[page-1],url='https://drive.google.com/file/d/'+id,cut=c.songBook==='DGI-sangbogen'?null:options.wiki.getTiddler('$:/musik/esb-side/'+c.esbNr+'/'+id);
  var externalCut=cut&&Assets.drivePreview(cut.fields._canonical_uri);
  link.href=externalCut?externalCut.slice(0,-7)+'view':url+'/view';
  if(cut&&cut.fields.text&&!externalCut){
   var img=add(body,'img');img.alt=options.title;img.src='data:'+cut.fields.type+';base64,'+cut.fields.text;
   img.style.cssText='display:block;width:100%;height:auto;max-width:740px;margin:auto';
  }else{
   var frame=add(body,'iframe');frame.title=options.title+' · '+page;frame.src=externalCut||url+'/preview';frame.allow='fullscreen';frame.className='st-preview';
   frame.style.cssText='display:block;width:100%;height:auto;aspect-ratio:1.35;min-height:320px;border:0';if(externalCut||c.songBook==='DGI-sangbogen'){try{fitCleanup=require('$:/plugins/huwiki/abc/drive-fit.js').fit(frame,frame.src);}catch(ignore){frame.style.aspectRatio='0.707';}}
  }
  if(options.onState)options.onState(api.info());
 }
 function go(i){if(i<0||i>=count||page===i+1)return false;page=i+1;paint();return true;}
 var api={element:root,info:function(){return {page:page,count:count||1,shown:1,mode:'single',external:true,ready:!!count};},go:go,next:function(){return go(page);},previous:function(){return go(page-2);},setSpread:function(){},setFullscreen:function(){},openPrintPreview:function(){if(count)link.click();return !!count;},destroy:function(){if(fitCleanup)fitCleanup();root.remove();}};
 paint();return api;
}
function pdf(host,options){
 if(options.choice&&options.choice.esbIds)return esbView(host,options);
 options=options||{};var doc=host.ownerDocument,win=doc.defaultView,wiki=options.wiki,choice=options.choice||{},closed=false,page=1,spread=options.spread||'auto',url='',blobUrl='',figures=[],resize=null;
 var title=choice.source||'',field=Assets.fields(wiki,title),remote=Assets.https(title),pages=remote?[]:Assets.pageTitles(wiki,title);
 var valid=pages.length>0&&pages.every(function(name){return !!Assets.imageSource(wiki,name);});
 var count=valid?pages.length:(Number(field['repertoire-pdf-page-count'])||0),root=doc.createElement('section');root.className='huwabc-song-pdf';root.setAttribute('aria-label',choice.label||'PDF');host.appendChild(root);
 function node(tag,cls,text){var n=doc.createElement(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n;}
 function button(text,label,action){var n=node('button','',text);n.type='button';n.title=label;n.setAttribute('aria-label',label);n.addEventListener('click',action);return n;}
 url=Assets.pdfSource(wiki,remote?'':title,remote);
 var drive=/^https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/preview$/.test(url);
 if(drive){valid=false;count=0;}
 if(url.indexOf('data:application/pdf;base64,')===0&&win.URL&&win.URL.createObjectURL&&win.Blob){
  try{var binary=win.atob(url.slice(url.indexOf(',')+1)),bytes=new Uint8Array(binary.length);for(var n=0;n<binary.length;n++)bytes[n]=binary.charCodeAt(n);blobUrl=win.URL.createObjectURL(new win.Blob([bytes],{type:'application/pdf'}));url=blobUrl;}catch(ignore){}
 }
 var toolbar=node('div','huwabc-song-pdf-tools'),previous=button('‹','Forrige PDF-side',function(){go(page-shown()-1);}),next=button('›','Næste PDF-side',function(){go(page+shown()-1);}),position=node('output','huwabc-song-pdf-position'),layout=node('select','huwabc-song-pdf-layout');
 layout.setAttribute('aria-label','PDF-sider ved siden af hinanden');
 [['auto','Auto'],['1','1 side'],['2','2 sider']].forEach(function(pair){var option=node('option','',pair[1]);option.value=pair[0];layout.appendChild(option);});layout.value=String(spread);
 layout.addEventListener('change',function(){spread=layout.value;paint();});
 toolbar.appendChild(previous);toolbar.appendChild(position);toolbar.appendChild(next);toolbar.appendChild(layout);
 var paper=node('div','huwabc-song-pdf-pages');
 function shown(){return spread==='auto'?(host.clientWidth>=900?2:1):Number(spread)===2?2:1;}
 function notify(){if(options.onState)options.onState(api.info());}
 function paint(){
  if(closed||!valid)return;
  page=Math.max(1,Math.min(count,page));var number=shown(),last=Math.min(count,page+number-1);
  paper.style.setProperty('--huwabc-pdf-shown',String(Math.min(number,count)));
  figures.forEach(function(figure,index){figure.hidden=index<page-1||index>=last;});
  position.textContent=(page===last?'Side '+page:'Side '+page+'–'+last)+' / '+count;
  previous.disabled=page<=1;next.disabled=last>=count;notify();
 }
 function go(index){if(!valid||closed)return false;var target=Math.max(1,Math.min(count,Math.floor(Number(index)||0)+1));if(target===page)return false;page=target;paint();return true;}
 if(valid){
  root.appendChild(toolbar);root.appendChild(paper);
  pages.forEach(function(name,index){var figure=node('figure','huwabc-song-pdf-page'),img=node('img');img.src=Assets.imageSource(wiki,name);img.alt=(choice.label||'PDF')+' · side '+(index+1);img.loading=index<2?'eager':'lazy';figure.appendChild(img);figure.appendChild(node('figcaption','',String(index+1)));paper.appendChild(figure);figures.push(figure);});
 }else if(drive){
  var frame=node('iframe','huwabc-song-pdf-object');frame.src=url;frame.title=choice.label||'PDF';frame.allowFullscreen=true;root.appendChild(frame);var stopFit=require('$:/plugins/huwiki/abc/drive-fit.js').fit(frame,url);
 }else if(url){
  var object=node('object','huwabc-song-pdf-object');object.type='application/pdf';object.data=url;object.setAttribute('aria-label',choice.label||'PDF');root.appendChild(object);
 }else root.appendChild(node('p','huwabc-song-pdf-error','PDF-kilden er ikke tilgængelig. Vælg en anden visning.'));
 if(url){var source=node('p','huwabc-song-pdf-source'),link=node('a','','Åbn PDF');link.href=drive?url.slice(0,-7)+'view':url;link.target='_blank';link.rel='noopener';source.appendChild(link);root.appendChild(source);}
 var api={element:root,info:function(){return {page:page,count:count,shown:valid?Math.min(shown(),Math.max(1,count-page+1)):1,mode:valid&&shown()===2?'spread':'single',external:drive,ready:valid||!!url};},go:go,
  next:function(){return go(page+shown()-1);},previous:function(){return go(page-shown()-1);},setSpread:function(value){spread=Number(value)===2?2:Number(value)===1?1:'auto';layout.value=String(spread);paint();},setFullscreen:function(){},
  openPrintPreview:function(){if(!url||closed)return false;link.click();return true;},
  destroy:function(){if(closed)return;closed=true;if(stopFit)stopFit();if(resize)resize.disconnect();if(win)win.removeEventListener('resize',paint);if(blobUrl)win.URL.revokeObjectURL(blobUrl);root.remove();}
 };
 if(valid){page=Math.max(1,Math.min(count,Number(options.page)||1));if(win.ResizeObserver){resize=new win.ResizeObserver(paint);resize.observe(host);}else win.addEventListener('resize',paint);paint();}
 return api;
}
function condensedParts(src,all){
 var blocks=src.replace(/\r/g,'').split(/^P:\s*(?:Vers|Omkvæd)\s*\d+\s*$/gm);
 if(blocks.length!==7)return null;
 var header=blocks.shift().replace(/^%%(?:barnumbers|barsperstaff).*$/gm,'').trim()+'\n';
 var parts=blocks.map(function(block){return block.trim().split('\n').map(function(x){return x.trim();}).filter(Boolean);});
 function music(x){return x.filter(function(l){return !/^w:/.test(l);}).join('\n').replace(/\|\]$/,'||');}
 if(parts.some(function(p,i){return music(p)!==music(parts[i%2])||p.length!==parts[i%2].length;}))return null;
 var verse=[],chorus=parts[1].join('\n').replace(/\|\|$/,'|]');
 parts[0].forEach(function(line,i){verse.push(line);if(all&&/^w:/.test(line))verse.push(parts[2][i],parts[4][i]);});
 var v='P:Vers\n'+verse.join('\n'),c='P:Omkvæd\n'+chorus;
 if(all)return [header+v,header+c];
 return [0,2,4].map(function(i){
  return header+'P:Vers '+(1+i/2)+'\n'+parts[i].join('\n')+'\nP:Omkvæd\n'+parts[i+1].join('\n').replace(/\|\|$/,'|]');
 });
}
function notesOf(t){
 var notes=[];
 (t.lines||[]).forEach(function(l){if(l.staff)l.staff[0].voices[0].forEach(function(e){if(e.el_type==='note')notes.push(e);});});return notes;
}
// Exact strophic sources: keep the full written-out performance for transport,
// while showing only one verse's notation. Refuse any non-identical music.
function strophicParts(src,period){
 var lines=src.replace(/\r/g,'').split('\n'),header=[],groups=[],body=false;
 for(var i=0;i<lines.length;i++){
  var l=lines[i].trim();if(!l)continue;
  if(!body&&/^(?:[A-Za-z]:|%)/.test(l)){header.push(l);continue;}
  body=true;
  if(/^w:/.test(l)){if(!groups.length||groups[groups.length-1].length!==1)return null;groups[groups.length-1].push(l);}
  else if(/^[A-Za-z]:|^%/.test(l))return null;
  else groups.push([l]);
 }
 if(!period||groups.length<period*2||groups.length%period||groups.some(function(g){return g.length!==2;}))return null;
 function music(g){return g[0].replace(/\|\]$/,'|');}
 if(groups.some(function(g,i){return music(g)!==music(groups[i%period]);}))return null;
 var result=[];for(var off=0;off<groups.length;off+=period){
  var blocks=groups.slice(off,off+period).map(function(g,i){var line=music(g);if(i===period-1)line=line.replace(/\|$/,'|]');return line+'\n'+g[1];});
  result.push(header.join('\n')+'\n'+blocks.join('\n')+'\n');
 }
 return result;
}
exports.strophicParts=strophicParts;
// Consecutive, explicitly specified P: sections, retaining all written events.
// Rebuild only the header state (key, meter, tempo) at a page start.
function formParts(src,groups){
 var chunks=src.replace(/\r/g,'').split(/^(P:[^\n]+)\s*$/m),header=chunks.shift().trim(),sections=[];
 if(!Array.isArray(groups)||!groups.length||groups.some(function(n){return !Number.isInteger(n)||n<1;})||chunks.length!==2*groups.reduce(function(a,b){return a+b;},0))return null;
 for(var i=0;i<chunks.length;i+=2)sections.push(chunks[i]+'\n'+chunks[i+1].trim());
 var out=[],off=0,h=header;
 groups.forEach(function(n){
  var block=sections.slice(off,off+n).join('\n');out.push(h+'\n'+block+'\n');off+=n;
  // Source state changes across a group boundary, e.g. Malaga's modulation.
  var state=/^(K|M|L|Q):[^\n]*$|\[(K|M|L|Q):([^\]]+)\]/gm,hit;
  while((hit=state.exec(block))){
   var key=hit[1]||hit[2],line=hit[1]?hit[0]:key+':'+hit[3];
   var pattern=new RegExp('^'+key+':[^\n]*$','m');
   if(pattern.test(h))h=h.replace(pattern,line);else h+='\n'+line;
  }
 });
 return out;
}
function eventSignature(e){
 return JSON.stringify([e.duration,e.rest&&e.rest.type,(e.pitches||[]).map(function(p){return [p.pitch,p.accidental||'',!!p.startTie,!!p.endTie];}),(e.chord||[]).map(function(c){return [c.name,c.position];})]);
}
function verifiedFormParts(ABC,src,groups){
 var parts=formParts(src,groups);
 if(!parts)return null;
 var canonical=notesOf(ABC.parseOnly(src)[0]).map(eventSignature),variant=[];
 parts.forEach(function(p){variant=variant.concat(notesOf(ABC.parseOnly(p)[0]).map(eventSignature));});
 return canonical.length===variant.length&&canonical.every(function(e,i){return e===variant[i];})?parts:null;
}
exports.formParts=formParts;exports.verifiedFormParts=verifiedFormParts;
// The title, the systems and the closing text of one engraved sheet, with their place.
function groupsOf(svg){
 var first=svg.querySelector('.abcjs-staff-wrapper');if(!first)return [];
 return Array.from(first.parentNode.children).filter(function(n){return n.tagName.toLowerCase()==='g';}).map(function(node){
  var b={y:0,height:0};try{b=node.getBBox();}catch(ignore){}
  return {node:node,y:b.y,height:b.height,system:node.classList.contains('abcjs-staff-wrapper')};
 });
}
// Where a sheet is divided on paper: [top, …, bottom]. It stays on one page while the
// notes keep at least 70 % of the full width; otherwise it is cut between two systems.
function printCuts(svg,vb){
 var top=vb.y,end=vb.y+vb.height,full=1.42*vb.width,whole=[top,end];
 if(vb.height<=full/.7)return whole;
 var systems=groupsOf(svg).filter(function(g){return g.system&&g.height>0;});
 if(systems.length<2)return whole;
 var gaps=systems.slice(1).map(function(g,i){return (systems[i].y+systems[i].height+g.y)/2;});
 var count=Math.ceil(vb.height/full),cuts=[top];
 // Equal pages look calmer than one full page and a single line on the next.
 for(;count<=systems.length;count++){
  cuts=[top];
  for(var n=1;n<count;n++){
   var goal=top+(end-top)*n/count,last=cuts[cuts.length-1];
   var left=gaps.filter(function(y){return y>last;});if(!left.length)break;
   cuts.push(left.reduce(function(a,b){return Math.abs(b-goal)<Math.abs(a-goal)?b:a;}));
  }
  cuts.push(end);
  if(cuts.slice(1).every(function(y,i){return y-cuts[i]<=full/.85;}))return cuts;
 }
 return cuts;
}
exports.printCuts=printCuts;
function makeCondensed(host,ABC,src,all,instrument,wiki,title,onChange,spread,onManual,strophicPeriod,formGroups,mappedSpec){
 var doc=host.ownerDocument,root=doc.createElement('div'),page=0,arrays=[],pages=[],variants=[],active=0,events=[],indices={},parts=mappedSpec?mappedSpec.sources:formGroups?verifiedFormParts(ABC,src,formGroups):strophicPeriod?strophicParts(src,strophicPeriod):condensedParts(src,all),formActiveOnly=!!(formGroups&&wiki.getTiddler(title).fields["abc-form-active-only"]==="yes");
 if(!parts)return null;
 root.className='sanghu-scroll';root.tabIndex=0;root.setAttribute('aria-label','Noder · '+title);root.style.cssText='background:white;color:#192637;overflow:auto;max-height:72vh;min-height:0;min-width:0;width:100%;position:relative;overscroll-behavior:auto;touch-action:pan-y pinch-zoom;-webkit-overflow-scrolling:touch;padding:8px;box-sizing:border-box';
 if(spread)root.style.cssText+=';display:flex;gap:12px;align-items:flex-start;justify-content:center;';host.appendChild(root);
 var original=ABC.parseOnly(src)[0],key=original.getKeySignature();
 notesOf(original).forEach(function(e,i){indices[e.startChar]=i;});
 try{
 parts.forEach(function(text,index){
  var div=doc.createElement('div');root.appendChild(div);variants.push(div);if(mappedSpec||formGroups&&!formActiveOnly||all||index===0)pages.push(div);
  var inner=doc.createElement('div');div.appendChild(inner);div.style.lineHeight='0';
  var Tabs=require('$:/plugins/huwiki/abc/tabs.js');
  var tv=Tabs.view(wiki.getTiddler(title).fields,instrument),tc=tv.config;
  var tab=Tabs.options(ABC,text,tv.enabled,tc);
  var tune=ABC.renderAbc(inner,text,{tablature:tab.options,afterParsing:function(t){
   if((mappedSpec||formGroups||strophicPeriod)&&t.metaText){['title','subtitle','composer','author','notes','transcription','unalignedWords'].forEach(function(k){delete t.metaText[k];});}

   if(!tab.options.length)return;
   Tabs.notation.project(ABC,t,tc,true);
   t.tablatures=ABC.parseOnly(text,{visualTranspose:instrument.current().semitones,tablature:tab.options})[0].tablatures;
  },staffwidth:880,visualTranspose:instrument.current().semitones,add_classes:true,responsive:'resize',paddingtop:10,paddingbottom:10,format:{stretchlast:true,staffsep:62,gchordfont:'Helvetica 17 bold',vocalfont:'Times 16'}})[0];
  if(!tune||!div.querySelector('svg'))throw Error('ABC');
  if(tab.options.length){Tabs.finish(tune,tc);if(tc.rhythm)Tabs.rhythm(inner,tune,tc);}
  arrays.push(tune);
  var dom=div.querySelectorAll('.abcjs-note,.abcjs-rest');
  notesOf(tune).forEach(function(n,i){
   var els=n.abselem&&n.abselem.elemset||[];
   events.push({page:index,node:els.find(function(el){return el&&el.getBoundingClientRect&&el.ownerSVGElement;})||dom[i]});
  });
  div.hidden=!all&&index!==0;
  if(spread)div.style.cssText='line-height:0;min-width:0;flex:none;width:48%';
  else if(all&&index)div.style.borderTop='4px solid #e7ece8';
 });
 if(!events.length|| (mappedSpec?(!Array.isArray(mappedSpec.eventMap)||mappedSpec.eventMap.length!==notesOf(original).length||mappedSpec.eventMap.some(function(i){return !Number.isInteger(i)||i<0||i>=events.length;})):events.length*(all?3:1)!==notesOf(original).length))throw Error('form');
 }catch(e){root.remove();return null;}
 var win=doc.defaultView,frame=0,observer,closed=false;
 function layout(){
  frame=0;if(closed||!win||!root.clientWidth)return;
  var top=root.getBoundingClientRect().top,available=Math.max(160,win.innerHeight-Math.max(0,top)-18);
  root.style.maxHeight=available+'px';
  if(!spread)return;
  var width=root.clientWidth-16,height=available-22;
  var ratios=pages.map(function(p){var v=p.querySelector('.abcjs-note').ownerSVGElement.viewBox.baseVal;return v.height/v.width;});
  var pair=Math.min((width-12)/2,height/Math.max.apply(null,ratios));
  var stack=Math.min(width,(height-12)/(ratios[0]+ratios[1]));
  root.style.flexDirection=stack>pair?'column':'row';
  root.style.alignItems=stack>pair?'center':'flex-start';
  root.style.justifyContent=stack>pair?'flex-start':'center';
  pages.forEach(function(p){p.style.width=Math.floor(Math.max(pair,stack))+'px';});
 }
 function schedule(){if(!frame&&!closed)frame=win.requestAnimationFrame(layout);}
 function manual(){if(!spread&&onManual)onManual();}
 function current(){
  if(!all||spread)return;
  var i=root.scrollTop>0&&(root.scrollHeight-root.clientHeight-root.scrollTop<2||pages[1].offsetTop<root.scrollTop+root.clientHeight*.45)?1:0;
  if(i!==page){page=i;if(onChange)onChange();}
 }
 if(win){
  win.addEventListener('resize',schedule);win.addEventListener('scroll',schedule,true);
  root.addEventListener('scroll',current,{passive:true});
  ['wheel','touchmove'].forEach(function(k){root.addEventListener(k,manual,{passive:true});});
  if(win.ResizeObserver){observer=new win.ResizeObserver(schedule);observer.observe(host);observer.observe(root);}
  schedule();
 }
 function destroy(){
  closed=true;if(observer)observer.disconnect();
  if(win){win.removeEventListener('resize',schedule);win.removeEventListener('scroll',schedule,true);if(frame)win.cancelAnimationFrame(frame);}
  root.remove();
 }
 function go(i,automatic){
  if(mappedSpec||formGroups&&!formActiveOnly){
   i=Math.max(0,Math.min(pages.length-1,i));if(i===active)return false;if(!automatic)manual();variants[active].hidden=true;active=page=i;variants[active].hidden=false;root.scrollTop=0;if(onChange)onChange();return true;
  }
  if(!all||spread)return false;
  i=Math.max(0,Math.min(pages.length-1,i));
  if(!automatic){manual();root.scrollTop=i?pages[i].offsetTop:0;}
  if(i===page)return false;
  page=i;if(onChange)onChange();return true;
 }
 function locate(e,hold){
  var chars=[e.startChar].concat(e.startCharArray||[]),pos;
  for(var i=0;i<chars.length;i++)if(indices[chars[i]]!==undefined){pos=indices[chars[i]];break;}
  if(pos===undefined)return null;
  var hit=events[mappedSpec?mappedSpec.eventMap[pos]:pos%events.length];if(all){if(!hold)go(hit.page,true);}
  else if(!hold&&active!==hit.page){
   if(mappedSpec||formGroups&&!formActiveOnly)go(hit.page,true);else{variants[active].hidden=true;active=hit.page;variants[active].hidden=false;root.scrollTop=0;}
  }
  var n=hit.node;if(!n)return null;
  if(hold||spread)return n;var r=n.getBoundingClientRect(),box=root.getBoundingClientRect();
  if(r.bottom>box.bottom-48||r.top<box.top+10)root.scrollTop+=r.top-box.top-box.height*.35;
  return n;
 }
 function print(context){
  var label=instrument.printDescription(wiki,key,arrays[0].getKeySignature());
  var sheets=[];
  ((formActiveOnly||strophicPeriod)&&!all?[variants[active]]:pages).forEach(function(p){
   var source=p.querySelector('.abcjs-note').ownerSVGElement,vb=source.viewBox.baseVal,cuts=printCuts(source,vb);
   cuts.slice(1).forEach(function(bottom,index){
    var top=cuts[index],height=bottom-top,ratio=Math.min(1,1.42*vb.width/height);
    var sheet=doc.createElement('section'),body=doc.createElement('div'),block=doc.createElement('div'),svg=source.cloneNode(true);
    svg.querySelectorAll('.huwabc-minimal-cursor').forEach(function(n){n.remove();});
    svg.querySelectorAll('.huwabc-playing-note').forEach(function(n){n.classList.remove('huwabc-playing-note');});
    if(cuts.length>2){
     // The marks of the other pages must go: an SVG may draw outside its own frame.
     var drawn=groupsOf(source),copies=groupsOf(svg);
     drawn.forEach(function(g,n){var middle=g.y+g.height/2;if(middle<top||middle>bottom)copies[n].node.remove();});
    }
    svg.setAttribute('viewBox',[vb.x,top,vb.width,height].join(' '));
    // ABCJS places its responsive SVG absolutely. On paper it would then fill the
    // whole sheet, ignore the width below and be cut off at the bottom.
    svg.style.cssText='position:static;display:block;width:100%;height:auto';
    sheet.className='huwabc-page';body.className='huwabc-page-body';block.className='huwabc-system-block';
    body.style.width=(90*ratio)+'%';body.style.margin='0 auto';body.style.paddingTop='10mm';sheet.style.cssText='background:white;width:210mm;max-width:100%;aspect-ratio:210/297;box-sizing:border-box';
    sheet.appendChild(body);body.appendChild(block);block.appendChild(svg);sheets.push(sheet);
   });
  });
  return require('$:/plugins/huwiki/abc/print-export.js').open({doc:doc,title:title,context:context,language:'da',instrumentLabel:label,pages:sheets,geom:{width:210,height:297,margin:10}});
 }
 return {root:root,locate:locate,info:function(){return {page:page+1,shown:spread?2:1,count:pages.length,ready:true,mode:spread?'spread':'single'};},go:go,selectPage:go,next:function(){return go(page+1);},previous:function(){return go(page-1);},openPrintPreview:print,destroy:destroy};
}
exports.condensedParts=condensedParts;exports.makeCondensed=makeCondensed;

exports.choices=choices;exports.tagged=tagged;exports.resolve=resolve;exports.abcSource=abcSource;exports.installStyle=installStyle;exports.pdf=pdf;
exports.playbackShift=playbackShift;exports.keyStatus=keyStatus;exports.soundingConfig=soundingConfig;exports.shiftNotes=shiftNotes;exports.soundingAudio=soundingAudio;
})();
