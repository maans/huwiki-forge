/*\
title: $:/plugins/huwiki/abc/ensemble.js
type: application/javascript
module-type: library
\*/
/* Native ABC reader integration for an explicitly attached ensemble model. */
'use strict';
const Grouping=require('$:/plugins/huwiki/abc/staff-groups.js');
const E=require('$:/plugins/huwiki/abc/ensemble-engine.js');
const D=require('$:/plugins/huwiki/abc/ensemble-edit.js');
const UI=require('$:/plugins/huwiki/abc/ensemble-reader.js');
const S=require('$:/plugins/huwiki/abc/ensemble-swing.js');
const M=require('$:/plugins/huwiki/abc/ensemble-mixer.js');
const Playback=require('$:/plugins/huwiki/abc/playback.js');
const Shortcuts=require('$:/plugins/huwiki/abc/keyboard-shortcuts.js');
const PartNotation=require('$:/plugins/huwiki/abc/part-notation.js');
const ScoreParts=require('$:/plugins/huwiki/abc/score-parts.js');
exports.mount=function(widget,body,ABC,tiddler,source){
 const wiki=widget.wiki,title=tiddler.fields.title,dataTitle=tiddler.fields['abc-ensemble-data'];
 if(!dataTitle)return null;
 const base=JSON.parse(tiddler.fields['abc-ensemble-data-inline']||wiki.getTiddlerText(dataTitle,'null'));
 if(!base||base.profile!=='san-francisco-68-v1')throw Error('Partiturdata mangler eller har et ukendt format.');
 const patchTitle=tiddler.fields['abc-ensemble-edits']||title+' — noderettelser',mixTitle=title+' — mixerindstillinger';
 let saved=JSON.parse(wiki.getTiddlerText(patchTitle,tiddler.fields['abc-ensemble-initial-edits']||'null')),current=saved?D.restore(base,saved):base;
 // A native ABC draft is authoritative. Reconcile supported edits before using
 // structured playback; never silently play stale notes after native editing.
 const groupSource=value=>{const fields=wiki.getTiddler?wiki.getTiddler(title)?.fields||tiddler.fields:tiddler.fields;return fields['abc-staff-groups']?Grouping.apply(value,fields['abc-staff-groups']):value;};
 const canonical=E.generate(current,{mode:'written'});
 // Accept earlier generated headers (flat or bracketed without barline joins)
 // without mistaking a presentation change for an edit to the saved notes.
 const unjoinedCanonical=canonical.replace(/^%%score .*$/m,line=>line.replace(/ \| /g,' '));
 const legacyCanonical=canonical.replace(/^%%score .*$/m,'%%score '+E.select(current,'all').map(p=>p.id).join(' '));
 const header=value=>(value.match(/^%%score .*$/m)||[])[0];
 const baseline=[canonical,unjoinedCanonical,legacyCanonical].map(groupSource).find(candidate=>header(candidate)===header(source))||canonical;
 if(source!==baseline){
  const result=D.update(ABC,E,current,{selection:'all',mode:'written'},source,baseline);
  current=result.score;saved=D.patch(base,current);
  wiki.addTiddler({title:patchTitle,type:'application/json',text:JSON.stringify(saved)});
 }
 const engine=Object.assign({},E,{playbackDefaults:base.playbackDefaults||E.playbackDefaults,generate:(score,options)=>groupSource(E.generate(score,Object.assign({},options,{hideSoloRhythm:!options||!options.editing})))});
 let session,disposed=false,expectedSource=source;
 const owner={huwikiStop:()=>session?.stop()};Playback.register(owner);
 const store={scoreClick:require('$:/plugins/huwiki/abc/score-click.js'),pageTurn:require('$:/plugins/huwiki/abc/page-turn.js'),bookNavigation:widget._bookNavigation,scoreSelection:require('$:/plugins/huwiki/abc/print-selection.js'),controls:require('$:/plugins/huwiki/abc/reader-controls.js'),grouping:{hasSaved:()=>!!wiki.getTiddler(title)?.fields[Grouping.FIELD],groups:()=>{const fields=wiki.getTiddler(title).fields;if(!fields[Grouping.FIELD])return [];const state=Grouping.initial(Grouping.parse(E.generate(current,{mode:'written'})),fields[Grouping.FIELD]);return state.order.map(name=>({id:'group:'+name,name,ids:current.parts.filter(p=>state.assignments[p.id]===name).map(p=>p.id)})).filter(group=>group.ids.length);},order:parts=>{if(parts.length<2)return parts;const ids=Grouping.voiceOrder(groupSource(E.generate(current,{mode:'written',selection:parts.map(p=>p.id)})));return parts.slice().sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));},source:()=>E.generate(current,{mode:'written'}),mount:host=>Grouping.mount(host,{wiki,title,source:E.generate(current,{mode:'written'})})},wiki,mixerTitle:title,mixerSettingsTitle:mixTitle,compact:true,sidebarMixer:!widget._scoreView.embedded&&!widget._scoreView.range,
  partNotation:PartNotation,scoreParts:ScoreParts,onEditScore:()=>widget.dispatchEvent({type:'tm-edit-tiddler',param:title,tiddlerTitle:title}),
  beforePlay:()=>Playback.start(owner),fileAction:(kind,source,config,score,ids)=>require('$:/plugins/huwiki/abc/ensemble-files.js').run(kind,{widget,ABC,tiddler:wiki.getTiddler(title),source,config:{...config,printContext:config.printContext||widget._printContext},score,ids}),load:()=>saved,
  save:patch=>{saved=patch;const score=D.restore(base,patch),t=wiki.getTiddler(title);wiki.addTiddler({title:patchTitle,type:'application/json',text:JSON.stringify(patch)});const raw=E.generate(score,{mode:'written'});expectedSource=groupSource(raw);wiki.addTiddler(new $tw.Tiddler(t,{'abc-source':raw}));}
 };
 try{session=UI.mount(body,ABC,engine,base,S,D,M,store);}catch(e){Playback.unregister(owner);throw e;}
 widget._readingPages=session.readingPages;widget._bookNavigation?.ready?.();
 const unbind=Shortcuts.register(body,{Space:()=>{session.togglePlayback();return true;},Escape:()=>{if(session.isDesk())session.toggleDesk();else session.stop();return true;},Stand:()=>session.toggleDesk(),ArrowLeft:()=>session.nextPage(-1),ArrowRight:()=>session.nextPage(1),PageDown:()=>session.nextPage(1),PageUp:()=>session.nextPage(-1),Home:()=>session.firstPage()},{ownsTarget:target=>session.ownsTarget(target)});
 const observer=new MutationObserver(()=>{if(!body.isConnected)destroy();});observer.observe(body.ownerDocument.body,{childList:true,subtree:true});
 function destroy(){if(disposed)return;disposed=true;if(widget._readingPages===session.readingPages)delete widget._readingPages;observer.disconnect();unbind();Playback.unregister(owner);session.destroy();}
 return {updateGrouping:()=>{expectedSource=groupSource(wiki.getTiddler(title).fields['abc-source']);session.draw(true);},acceptsSource:value=>value===expectedSource,destroy,openMixer:session.openMixer,openPrintPreview:session.openPrintPreview,update:()=>{},updateConfig:()=>{},session,source:E.generate(current,{mode:'written'})};
};

// Printing uses the same structured score and native edits as the interactive
// ensemble, rather than relabelling its saved written ABC as concert pitch.
exports.printSource=function(ABC,wiki,tiddler,source,mode,voiceIds){
 const title=tiddler.fields.title,base=JSON.parse(tiddler.fields['abc-ensemble-data-inline']||wiki.getTiddlerText(tiddler.fields['abc-ensemble-data'],'null'));
 if(!base||base.profile!=='san-francisco-68-v1')throw Error('Partiturdata mangler eller har et ukendt format.');
 const saved=JSON.parse(wiki.getTiddlerText(tiddler.fields['abc-ensemble-edits']||title+' — noderettelser',tiddler.fields['abc-ensemble-initial-edits']||'null'));
 let current=saved?D.restore(base,saved):base;
 const group=value=>tiddler.fields['abc-staff-groups']?Grouping.apply(value,tiddler.fields['abc-staff-groups']):value;
 const canonical=E.generate(current,{mode:'written'});
 const unjoined=canonical.replace(/^%%score .*$/m,line=>line.replace(/ \| /g,' '));
 const legacy=canonical.replace(/^%%score .*$/m,'%%score '+E.select(current,'all').map(p=>p.id).join(' '));
 const header=value=>(value.match(/^%%score .*$/m)||[])[0];
 const baseline=[canonical,unjoined,legacy].map(group).find(value=>header(value)===header(source))||canonical;
 if(source!==baseline)current=D.update(ABC,E,current,{selection:'all',mode:'written'},source,baseline).score;
 const scoreMode=mode==='written'?'written':'concert',generated=group(E.generate(current,{selection:voiceIds||'all',mode:scoreMode,barsPerLine:Number(tiddler.fields['abc-bars-per-line'])||8,fixedBars:true,hideSoloRhythm:true}));
 const preferences=PartNotation.read(wiki,title);
 return Object.keys(preferences).length?ScoreParts.notation(ABC,generated,scoreMode,PartNotation.voiceMap(current.parts,preferences)):generated;
};
