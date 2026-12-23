/*\
title: $:/plugins/huwiki/abc/score-reader.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var Controls=require('$:/plugins/huwiki/abc/reader-controls.js'),G=require('$:/plugins/huwiki/abc/staff-groups.js'),Parts=require('$:/plugins/huwiki/abc/score-parts.js');
var Visibility=require('$:/plugins/huwiki/abc/mixer-visibility.js');
var PrintSelection=require('$:/plugins/huwiki/abc/print-selection.js');
var PartNotation=require('$:/plugins/huwiki/abc/part-notation.js');
var Player=require('$:/plugins/huwiki/abc/minimal-player.js'),Planner=require('$:/plugins/huwiki/abc/repeat-plan.js'),Pages=require('$:/plugins/huwiki/abc/page-view.js'),Font=require('$:/plugins/huwiki/abc/jazz-font.js'),Sheet=require('$:/plugins/huwiki/abc/sheet-layout.js'),Tools=require('$:/plugins/huwiki/abc/loader.js');
exports.mount=function(widget,host,ABC,tiddler,source){
 var wiki=widget.wiki,title=tiddler.fields.title,d=host.ownerDocument,win=d.defaultView,fields=tiddler.fields,base=source,ui=Controls.create(host),closed=false,player=null,displayed='',displayIDs=[],fullIDs=[],units=[],groupState,total=1;
 var audible=null,shown=null,sections=[],viewState;
 // Leave capo and TAB unset so Tabs.view reads the score's own settings on every refresh.
 var instrumentView=require('$:/plugins/huwiki/abc/instrument-view.js').create({id:'c'});
 var describeInstrument=instrumentView.printDescription;
 instrumentView.printDescription=function(wiki,concert,written){
  if(fields['abc-tabs']!=='yes')return describeInstrument(wiki,concert,written);
  var config=require('$:/plugins/huwiki/abc/tabs.js').read(fields);
  return [notationLabel(),config.capo?'Capo '+config.capo:'','TAB',config.tuning].filter(Boolean).join(' · ');
 };
 var partNotation=fields['abc-grip-capo']?{}:PartNotation.read(wiki,title);
 var deskState=false,fullscreen=require('$:/plugins/huwiki/abc/fullscreen.js').mount({host:host,onExit:function(){setDesk(false);}});
 function setDesk(value){deskState=!!value;host.classList.toggle('huwabc-ensemble-desk',deskState);if(deskState)fullscreen.enter(false);else fullscreen.exit();desk.textContent=deskState?'Tilbage':'Nodepult';if(deskState&&player&&player.controller&&player.controller.isStarted)player.openMixer();}
 var previous=widget._scoreReaderState&&widget._scoreReaderState.title===title?widget._scoreReaderState:{};
 var saved=PrintSelection.read(wiki,title);
 var chosen=new Set(saved?saved.chosen||[]:previous.chosen||[]),selection=saved?saved.selection||'all':previous.selection||'all';
 var useSource=fields['abc-reader-use-source']==='yes'&&fields['abc-bars-per-line']==='source';var lines=previous.lines||(useSource?'source':4),bars=previous.bars||'auto',mode=saved?saved.scoreMode||'concert':previous.mode||'concert',view=previous.view||(win.innerWidth>=1000?'2':'1'),zoom=previous.zoom||'width',checks=[];
 viewState=Visibility.create(saved?saved.modes:previous.viewModes);
 function el(tag,text,parent){var n=d.createElement(tag);if(text)n.textContent=text;if(parent)parent.appendChild(n);return n;}
 var playSlot=el('div','',ui.controls),desk=ui.button('Nodepult',ui.controls,function(){setDesk(!deskState);});
 var noteButton=ui.button('♯',ui.controls,function(){
  if(noteButton.hidden)return;
  var wasOnly=ui.options.classList.contains('huwabc-single-notation-only')&&!!ui.options.open;
  if(wasOnly){
   if(ui.optionsButton)ui.optionsButton.click();else ui.options.open=false;
   ui.options.classList.remove('huwabc-single-notation-only');
  }else{
   if(!ui.options.open){if(ui.optionsButton)ui.optionsButton.click();else ui.options.open=true;}
   ui.options.classList.add('huwabc-single-notation-only');
   if(noteInstrument&&typeof noteInstrument.focus==='function')noteInstrument.focus({preventScroll:true});
  }
  noteButton.setAttribute('aria-expanded',String(!wasOnly&&!!ui.options.open));
 });noteButton.className='huwabc-single-notation-button';noteButton.setAttribute('aria-label','Nodeindstillinger · vist instrument');noteButton.setAttribute('title','Nodeindstillinger · toneart, capo og blæserstemning');noteButton.setAttribute('aria-expanded','false');noteButton.hidden=true;

 var lineSelect=ui.choice('Takter pr. linje',[['2','2 pr. linje'],['4','4 pr. linje'],['6','6 pr. linje'],['8','8 pr. linje']]);if(useSource){var op=el('option','Kildens linjeskift',lineSelect);op.value='source';}lineSelect.value=String(lines);
 var barSelect=ui.choice('Takter pr. side',[['auto','Auto · takter pr. side']].concat([4,6,7,8,12,16,24,32].map(function(n){return [String(n),n+' pr. side'];})));barSelect.value=String(bars);
 var viewSelect=ui.choice('Visning',ui.specs.pages);viewSelect.value=view;var zoomSelect=ui.choice('Zoom',ui.specs.zoom);zoomSelect.value=zoom;
 var prev=ui.button('← Forrige',ui.pageTools,function(){player.pager.previous();}),pageSelect=ui.choice('Side',[],ui.pageTools),next=ui.button('Næste →',ui.pageTools,function(){player.pager.next();});
 var print=ui.button('',ui.controls,function(){openPrint();});print.className='huwabc-ensemble-print-score';print.setAttribute('aria-label','Udskriv');print.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6z"/><path d="M17 11h1"/></svg>';
 var noteFields=el('section','',ui.options);noteFields.className='huwabc-single-notation-fields';noteFields.hidden=true;
 var noteTitle=el('strong','',noteFields);
 function noteField(label,name){
  var wrap=el('label','',noteFields);wrap.className='huwabc-single-notation-field';
  el('span',label,wrap);var select=el('select','',wrap);select.className='huwabc-single-notation-'+name;
  select.setAttribute('aria-label',label);return select;
 }
 function noteOption(select,value,label){var option=el('option',label,select);option.value=String(value);}
 var noteInstrument=noteField('Instrumentnoder','instrument'),noteCapo=noteField('Capo','capo'),noteTranspose=noteField('Visning ±','transpose');
 var noteProfiles=require('$:/plugins/huwiki/abc/instrument-view.js').profiles||{};
 noteOption(noteInstrument,'source','Følg nodearket');
 Object.keys(noteProfiles).forEach(function(id){noteOption(noteInstrument,id,noteProfiles[id].labelDa||noteProfiles[id].button||id);});
 noteOption(noteCapo,0,'Capo fra');for(var capoIndex=1;capoIndex<=8;capoIndex++)noteOption(noteCapo,capoIndex,'Capo '+capoIndex);
 for(var shift=-11;shift<=11;shift++)noteOption(noteTranspose,shift,shift>0?'+'+shift:String(shift));
 function applyNoteFields(){
  if(!shown||shown.parts.length!==1)return;
  var row=instrumentViews().find(function(item){return item.key==='part:'+shown.parts[0].id;});
  if(row&&!row.disabled)changeInstrumentView(row.key,{id:noteInstrument.value,capo:Number(noteCapo.value),transpose:Number(noteTranspose.value)});
 }
 [noteInstrument,noteCapo,noteTranspose].forEach(function(select){select.addEventListener('change',applyNoteFields);});
 var noteStyle=el('style','',host);
  // The notation indicator belongs to the existing toolbar area, never a new row above paper.
  // Keep the music sheet's A4 page geometry independent of the indicator.
 noteStyle.textContent='.huwabc-score-reader .huwabc-single-notation-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;align-items:end;margin:0 0 7px;padding:8px;border:1px solid #c5d6cc;border-radius:8px;background:#edf5ee}.huwabc-score-reader .huwabc-single-notation-fields strong{grid-column:1/-1;font-size:12px}.huwabc-score-reader .huwabc-single-notation-field{display:flex;flex-direction:column;gap:3px;min-width:0;font-size:11px}.huwabc-score-reader .huwabc-single-notation-field select{min-width:0;width:100%;max-width:100%;font-size:12px}.huwabc-score-reader .huwabc-single-notation-fields[hidden]{display:none!important}.huwabc-score-reader .huwabc-ensemble-options.huwabc-single-notation-only>:not(.huwabc-single-notation-fields){display:none!important}@media(max-width:600px){.huwabc-score-reader .huwabc-single-notation-fields{grid-template-columns:1fr 1fr}.huwabc-score-reader .huwabc-single-notation-field:first-of-type{grid-column:1/-1}}';
 noteStyle.textContent+='\n.huwabc-score-reader .huwabc-notation-badges{display:inline-flex!important;align-items:center;gap:4px;min-width:0;max-width:180px;overflow:hidden;white-space:nowrap;margin:0;padding:0;border:0;background:transparent}.huwabc-score-reader .huwabc-notation-badges[hidden]{display:none!important}.huwabc-score-reader .huwabc-notation-badge{display:inline-block;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:1px 5px;font:500 10px/1.3 system-ui,sans-serif;border:1px solid #c7d7ce;border-radius:4px;background:transparent;color:#36564b}.huwabc-score-reader .huwabc-single-notation-button[hidden]{display:none!important}';
 var choices=el('div','',ui.options);choices.className='bb-tools';var partSelect=ui.choice('Stemme eller gruppe',[],choices),rhythm=ui.choice('Rytmegruppe',[['off','Fra'],['on','Til — vis og afspil']],choices);rhythm.value=saved&&saved.rhythm==='on'?'on':'off';
 var pitch=ui.choice('Tonehøjde',[['concert','C-partitur'],['written','Skrevne stemmer']],choices);pitch.value=mode;
 var custom=el('details','',ui.options);el('summary','Frit stemmevalg',custom);var pickList=el('div','',custom);pickList.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:5px';
 ui.button('Sammensæt stemmer',choices,function(){custom.open=true;});
 ui.button('Rediger viste stemmer',choices,function(){widget.dispatchEvent({type:'tm-edit-tiddler',param:title,tiddlerTitle:title});});
 var groupHost=el('div','',ui.options),groupUI=null;
 var files=el('details','',ui.options);el('summary','Rettelser og filer',files);var actions=el('div','',files);actions.className='bb-tools';ui.button('Gem PDF',actions,function(){openPrint();});ui.button('Hent valgt ABC',actions,function(){Tools.download(displayed,Tools.fileName(title)+'.abc','text/vnd.abc;charset=utf-8');});ui.button('Åbn nodeeditor',actions,function(){widget.dispatchEvent({type:'tm-edit-tiddler',param:title,tiddlerTitle:title});});
 if(ui.optionsButton)ui.optionsButton.addEventListener('click',function(){
  ui.options.classList.remove('huwabc-single-notation-only');noteButton.setAttribute('aria-expanded','false');
 });
 ui.options.addEventListener('toggle',function(){
  noteButton.setAttribute('aria-expanded',String(!!ui.options.open&&ui.options.classList.contains('huwabc-single-notation-only')));
 });
 var notationBadges=el('div','',ui.controls);notationBadges.className='huwabc-notation-badges';notationBadges.hidden=true;notationBadges.setAttribute('aria-label','Viste stemmers nodeindstillinger');
 var notes=el('div','',host);notes.className='huwabc-generic-notes';var status=el('p','',host);status.style.cssText='font-size:12px;margin:6px 12px';status.setAttribute('role','status');ui.finish();
  // The only-visible-staff notation button must never vanish in the scrolling quick tools.
  ui.controls.appendChild(noteButton);
  var unbind=Controls.bind(host,ui.controls,ui.options,ui.optionsButton,widget._bookNavigation);
 function remember(){widget._scoreReaderState={title:title,chosen:Array.from(chosen),selection:selection,viewModes:Object.assign({},viewState.modes),lines:lines,bars:bars,mode:mode,view:view,zoom:zoom};}
 function saveSelection(){
  if(!audible||!shown)return;
  var state={modes:viewState.modes,voiceIds:shown.ids,baseVoiceIds:audible.ids,scoreMode:mode,
   selection:selection,chosen:Array.from(chosen),rhythm:rhythm.value};
  PrintSelection.save(wiki,title,mode==='concert'&&selection==='all'&&!Object.keys(state.modes).length?null:state);
 }
 function drawChoice(){if(draw())saveSelection();}
 function describe(){
  var model=G.parse(base);units=model.units.length?model.units:[{id:'__single',voices:['__single'],label:title,group:''}];fullIDs=model.units.length?G.voiceOrder(base):['__single'];groupState=G.initial(model,fields[G.FIELD]);
  sections=Visibility.nativeGroups(wiki,fields)||groupState.order.map(function(name){
   return {name:name,ids:units.filter(function(u){return groupState.assignments[u.id]===name;}).map(function(u){return u.id;})};
  }).filter(function(group){return group.ids.length;});
  if(saved&&Array.isArray(saved.baseVoiceIds)){
   var nativeSection=sections.find(function(group){return group.id&&group.id===selection;});
   if(nativeSection)selection='group:'+nativeSection.name;
   else if(units.some(function(unit){return unit.id===selection;}))selection='part:'+selection;
   var baseIds=new Set(saved.baseVoiceIds);
   if(saved.practice||typeof saved.rhythmOverride==='boolean'||!saved.selection){
    chosen=new Set(units.filter(function(unit){return baseIds.has(unit.id);}).map(function(unit){return unit.id;}));
    selection=chosen.size&&chosen.size<units.length?'custom':'all';
   }
   if(selection==='custom'&&!units.some(function(unit){return chosen.has(unit.id);}))selection='all';
  }
  saved=null;
  viewState.reconcile(units,sections);
  var parsed=Planner.collect(ABC.parseOnly(base)[0]);total=Math.max(1,...parsed.voices.map(function(v){return v.measures.length;}));
  var options=[['all','Hele orkestret'],['custom','Frit stemmevalg']];sections.forEach(function(group){options.push(['group:'+group.name,group.name]);});units.forEach(function(u){options.push(['part:'+u.id,u.label]);});
  partSelect.textContent='';options.forEach(function(pair){var o=el('option',pair[1],partSelect);o.value=pair[0];});if(!options.some(function(pair){return pair[0]===selection;}))selection='all';partSelect.value=selection;
  pickList.textContent='';checks=[];units.forEach(function(u){var label=el('label','',pickList);label.style.cssText='display:flex;align-items:center;gap:6px';var check=el('input','',label);check.type='checkbox';check.setAttribute('aria-label',u.label);el('span',u.label,label);check.addEventListener('change',function(){viewState.reset();selection=partSelect.value='custom';chosen=new Set(checks.filter(function(item){return item.check.checked;}).map(function(item){return item.id;}));drawChoice();});checks.push({id:u.id,check:check});});
  if(groupUI)groupUI.destroy();groupUI=G.mount(groupHost,{wiki:wiki,title:title});
 }
 function selected(){var name=selection,section=sections.find(function(group){return name==='group:'+group.name;});var own=units.filter(function(u){return name==='all'||name==='custom'&&chosen.has(u.id)||name==='part:'+u.id||section&&section.ids.includes(u.id);});if(rhythm.value==='on')units.forEach(function(u){if(/piano|klaver|guitar|tromm|drum|\bbas\b|\bbass\b/i.test(u.label)&&own.indexOf(u)<0)own.push(u);});return own;}
 function viewFields(selectedIDs,count){var f=Object.assign({},fields),n=bars==='auto'?(count>9?4:count>1?12:16):Number(bars);f['abc-bars-per-line']=String(lines);f['abc-lines-per-page']=String(view==='flow'?1:lines==='source'&&bars==='auto'?(Number(fields['abc-lines-per-page'])||0):bars==='auto'?0:Math.max(1,Math.ceil(n/(lines==='source'?4:lines))));var config=JSON.parse(fields['abc-accompaniment']||'{}');f['abc-accompaniment']=JSON.stringify(G.remap(config,fullIDs,selectedIDs));
  if(config.style==='score-swing')f.scoreSwingSource=base;
  return f;}
 function scoreFor(parts,notation){
  var ids=parts.flatMap(function(u){return u.voices;}),projected='';
  if(ids.length){
   projected=Parts.notation(ABC,units[0].id==='__single'?base:Parts.select(base,ids),mode,notation&&PartNotation.voiceMap(units,notation));
   if(units[0].id!=='__single')ids=G.voiceOrder(projected);
  }
  return {parts:parts,ids:ids,source:projected,fields:viewFields(ids,parts.length)};
 }
 function instrumentViews(){return PartNotation.rows(units,partNotation,base);}
 function syncSingleNotation(){
  var row=shown&&shown.parts.length===1?instrumentViews().find(function(item){return item.key==='part:'+shown.parts[0].id;}):null;
  if(row&&row.disabled)row=null;
  noteButton.hidden=!row;noteButton.style.display=row?'inline-flex':'none';noteFields.hidden=!row;
  if(!row){
   if(ui.options.classList.contains('huwabc-single-notation-only')){
    ui.options.classList.remove('huwabc-single-notation-only');ui.options.open=false;
    if(ui.optionsButton)ui.optionsButton.setAttribute('aria-expanded','false');
   }
   noteButton.setAttribute('aria-expanded','false');return;
  }
  noteTitle.textContent=row.label+' · nodeindstillinger';
  noteInstrument.value=row.value.id||'source';
  noteCapo.value=String(row.value.capo||0);
  noteTranspose.value=String(row.value.transpose||0);
 }
  function changeInstrumentView(key,value){
  var unit=units.find(function(u){return key==='part:'+u.id;});if(!unit||instrumentViews().find(function(row){return row.key===key;}).disabled)return;
  var proposed=Object.assign({},partNotation);proposed[unit.id]=PartNotation.clean(value);
  // Validate the engraving before storing it. A notation-only projection
  // leaves the sounding tune, current playback position and mix untouched.
  var next=scoreFor(shown.parts,proposed);
  partNotation=PartNotation.save(wiki,title,unit.id,value);shown=next;
  player.setScoreView(shown);syncSelection();player.refreshScoreView();
 }
 function editScore(){widget.dispatchEvent({type:'tm-edit-tiddler',param:title,tiddlerTitle:title});}
 function scoreView(){
  var visibleIDs=new Set(shown.parts.map(function(u){return u.id;}));
  var parts=units.map(function(u){return {key:'part:'+u.id,label:u.label,visible:visibleIDs.has(u.id)};});
  return {parts:parts,groups:sections.map(function(g){return {key:'group:'+g.name,label:g.name,visible:g.ids.some(function(id){return visibleIDs.has(id);})};}),modes:viewState.modes,
   voices:audible.ids.map(function(id){return parts[units.findIndex(function(u){return u.voices.includes(id);})];})};
 }
 function showing(){
  if(!Object.keys(viewState.modes).length&&!Object.keys(partNotation).length)return audible;
  return scoreFor(Object.keys(viewState.modes).length?viewState.visible(units,sections):audible.parts,partNotation);
 }
 function notationLabel(){return shown&&Object.keys(PartNotation.voiceMap(shown.parts,partNotation)).length?'Individuel nodevisning':mode==='written'?'Skrevne stemmer':'C-partitur';}
 function syncNotationBadges(){
  var indicators=shown&&PartNotation.indicators?PartNotation.indicators(shown.parts,partNotation):[];
  notationBadges.textContent='';
  indicators.forEach(function(info){var capo=/\bCapo\s+(\d+)/.exec(info.label),short=String(info.name||'').trim()+(capo?' · Capo '+capo[1]:' · ♯');var badge=el('span',short,notationBadges);badge.className='huwabc-notation-badge';badge.dataset.part=info.key;badge.title=info.label;badge.setAttribute('aria-label',info.label);});
  notationBadges.hidden=!indicators.length;
 }
 function syncSelection(){
  var ids=new Set(shown.parts.map(function(u){return u.id;})),partOption=selection;
  if(shown!==audible){
   var solo=Object.keys(viewState.modes).find(function(key){return viewState.modes[key]==='solo';});
   var group=sections.find(function(g){return g.ids.length===ids.size&&g.ids.every(function(id){return ids.has(id);});});
   partOption=solo&&solo.startsWith('group:')&&group&&solo==='group:'+group.name?solo:
    ids.size===units.length?'all':ids.size===1?'part:'+shown.parts[0].id:group?'group:'+group.name:'custom';
  }
  partSelect.value=partOption;checks.forEach(function(item){item.check.checked=ids.has(item.id);});
  displayed=shown.source;displayIDs=shown.ids;host.dataset.voices=displayIDs.join(',');
  status.textContent=shown.parts.length+' instrumenter · '+notationLabel();
  print.disabled=!displayed;syncSingleNotation();syncNotationBadges();remember();sync();
 }
 function cycleScoreView(key){
  viewState.cycle(key);shown=showing();
  player.setScoreView(shown===audible?null:shown);
  syncSelection();player.refreshScoreView();saveSelection();
 }
 function draw(){
  if(closed)return;try{
   var parts=selected();
   if(!parts.length){status.textContent='Vælg mindst én stemme.';return;}
   audible=scoreFor(parts);shown=showing();
   var f=audible.fields,nextSource=audible.source,projection=shown===audible?null:shown;
   if(player)player.update(f,nextSource,{score:true,audio:true,projection:projection});else{
    player=Player.mount(notes,{bookNavigation:widget._bookNavigation,ABC:ABC,instrumentView:instrumentView,source:nextSource,fields:f,wiki:wiki,paged:true,compactReader:true,showTitle:true,audio:widget._scoreView.audio!==false,controlsHost:playSlot,shortcutHost:host,mixerButton:true,mixerTitle:title,sidebarMixer:!widget._scoreView.embedded,
     getScoreView:scoreView,cycleScoreView:cycleScoreView,groupingSource:function(){return G.raw(fields)||base;},
     getInstrumentViews:instrumentViews,onInstrumentViewChange:changeInstrumentView,onEditScore:editScore,
     onDesk:function(){setDesk(!deskState);return true;},isDesk:function(){return deskState;},floatingMixer:function(){return deskState;},
     onPlaying:function(playing){host.dataset.audioState=playing?'playing':'stopped';},
     onMixerChange:function(next){var current=wiki.getTiddler(title),old=JSON.parse(current.fields['abc-accompaniment']||'{}'),mapped=G.remap(next,audible.ids,fullIDs);if(next.bassSource==='none'&&/^voice:/.test(old.bassSource||'')&&audible.ids.indexOf(fullIDs[Number(old.bassSource.slice(6))])<0)mapped.bassSource=old.bassSource;mapped.voiceSettings=Object.assign({},old.voiceSettings,mapped.voiceSettings);wiki.setText(title,'abc-accompaniment',undefined,JSON.stringify(Object.assign({},old,mapped)));}});
    widget._pager=player.pager;widget._readingPages=Object.assign({},player.pager,{isDesk:function(){return deskState;},setDesk:setDesk});player.pager.setView({'1':'single','2':'spread','3':'three','4':'four',stack:'stack',flow:'flow'}[view]);player.pager.setZoom(zoom);if(projection)player.setScoreView(projection);widget._bookNavigation?.ready?.();
   }
   syncSelection();player.refreshScoreView();return true;
  }catch(error){status.textContent=error.message;}
 }
 var navigationKey='';
 function sync(){if(!player||!player.pager)return;var info=player.pager.info(),key=info.count+':'+info.page;if(key!==navigationKey){navigationKey=key;pageSelect.textContent='';for(var i=0;i<info.count;i++){var o=el('option',(i+1)+' / '+info.count,pageSelect);o.value=String(i);}pageSelect.value=String(info.page-1);}prev.disabled=info.page<=1;next.disabled=info.page+info.shown-1>=info.count;desk.textContent=deskState?'Tilbage':'Nodepult';barSelect.parentElement.hidden=view==='flow';lineSelect.parentElement.hidden=view==='flow';zoomSelect.parentElement.hidden=view==='flow';ui.pageTools.hidden=view==='flow';}
 function openPrint(context){
  // The active chart or laid-out TAB pages already contain the selected fingering.
  // Rendering the bare ABC again here would discard those layers.
  if(player&&player.openPrintPreview)return player.openPrintPreview(context||widget._printContext);
  if(fields['abc-tabs']==='yes'&&player&&player.pager&&player.pager.openPrintPreview)
   return player.pager.openPrintPreview(Font.css(),null,context||widget._printContext);
  if(!displayed){
   if(!shown||shown.parts.length)return false;
   win.alert('Ingen synlige stemmer i '+title+'.');return true;
  }
  var holder=el('div','',d.body);holder.style.cssText='position:absolute;left:-20000px;top:0;width:1100px';var paper=el('div','',holder),pager;
  try{var f=viewFields(displayIDs,shown.parts.length),saved=wiki.getTiddler(title),scale=Sheet.noteScale(saved?saved.fields:f),options=Object.assign({oneSvgPerLine:true,add_classes:true,responsive:'resize',staffwidth:1100/scale,scale:scale},Sheet.options(ABC,displayed,f));var tune=ABC.renderAbc(paper,displayed,options)[0],label=notationLabel(),description=PartNotation.description(shown.parts,partNotation);if(description)label+=' · '+description;pager=Pages.mount(paper,{wiki:wiki,title:title,audio:false,instrumentView:Object.assign({},instrumentView,{printDescription:function(){return label;}})});pager.layout(tune,f);var ctx=Object.assign({},context||widget._printContext||{},{noteScale:Math.round(scale*100),onNoteScale:function(value){wiki.setText(title,'abc-print-note-scale',undefined,String(value));openPrint(context);}});return pager.openPrintPreview(Font.css(),label,ctx);}finally{if(pager)pager.destroy();holder.remove();}
 }
 partSelect.addEventListener('change',function(){selection=partSelect.value;rhythm.value='off';viewState.reset();drawChoice();});rhythm.addEventListener('change',function(){viewState.reset();drawChoice();});pitch.addEventListener('change',function(){mode=pitch.value;drawChoice();});lineSelect.addEventListener('change',function(){lines=lineSelect.value==='source'?'source':Number(lineSelect.value);draw();});barSelect.addEventListener('change',function(){bars=barSelect.value;draw();});
 viewSelect.addEventListener('change',function(){view=viewSelect.value;player.pager.setView({'1':'single','2':'spread','3':'three','4':'four',stack:'stack',flow:'flow'}[view]);draw();});zoomSelect.addEventListener('change',function(){zoom=zoomSelect.value;player.pager.setZoom(zoom);remember();});pageSelect.addEventListener('change',function(){player.pager.selectPage(Number(pageSelect.value));});
 describe();draw();var observer=new win.MutationObserver(sync);if(player&&player.pager)observer.observe(player.pager.element,{attributes:true,attributeFilter:['data-page-mode','data-page-zoom','data-pages-shown','data-active-page']});
 return {element:host,pager:player&&player.pager,getMiniMixer:function(){return player&&player.getMiniMixer();},openMixer:function(anchor){return player.openMixer(anchor);},openPrintPreview:openPrint,update:function(next,raw,plan){fields=next;base=raw;plan=plan||{score:true};if(plan.source||plan.score||plan.controls){describe();draw();}else if(audible)player.update(viewFields(audible.ids,audible.parts.length),audible.source,plan);},updateConfig:function(next){player.updateConfig(next);},destroy:function(){if(closed)return;closed=true;delete widget._readingPages;observer.disconnect();unbind();setDesk(false);fullscreen.destroy();if(groupUI)groupUI.destroy();if(player)player.destroy();}};
};
})();
