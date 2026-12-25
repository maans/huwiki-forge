import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {initialDemoLanguage,createDemoBanner} from '../demo/i18n.mjs';

const require=createRequire(import.meta.url),tw=require('tiddlywiki').TiddlyWiki();
tw.boot.argv=['--output','.'];await new Promise(resolve=>tw.boot.boot(resolve));
const nextChange=()=>new Promise(resolve=>setImmediate(resolve));
const edition={id:'twister',name:'Twister Edition',display:{da:{name:'Twister · Historieværksted'},en:{name:'Twister · Story studio'}}};
function nativeWiki(language='da-DK'){
 const wiki=new tw.Wiki();
 wiki.addTiddler({title:'$:/language',text:'$:/languages/'+language});
 wiki.addTiddler({title:'Min historie',text:'Klassens ufærdige scene',custom:'Bevar mig'});
 return wiki;
}
function events(target={}){
 const listeners=new Map();
 return Object.assign(target,{
  addEventListener(type,listener){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(listener);},
  removeEventListener(type,listener){listeners.get(type)?.delete(listener);},
  emit(type,detail={}){for(const listener of listeners.get(type)||[])listener(detail);},
  listenerCount(type){return listeners.get(type)?.size||0;}
 });
}
function page(href='https://forge.test/demo/?edition=twister&lang=da&keep=yes#scene'){
 const elements=Object.fromEntries(['name','status','note','drive','customize','error'].map(id=>[id,{textContent:'',href:'',style:{}}]));
 const location={href},replacements=[];
 const history={state:{preserved:true},replaceState(state,title,url){replacements.push({state,title,url});location.href=url;}};
 const document={documentElement:{lang:''},title:'',getElementById:id=>elements[id]};
 return {document,location,history,elements,replacements};
}

test('demo startup chooses an explicit supported language before the browser preference',()=>{
 const href='https://forge.test/demo/';
 assert.equal(initialDemoLanguage(href+'?lang=en',{languages:['da-DK']}),'en');
 assert.equal(initialDemoLanguage(href+'?lang=DA',{languages:['en-GB']}),'da');
 assert.equal(initialDemoLanguage(href,{languages:['fr-FR','da-DK','en-GB']}),'da');
 assert.equal(initialDemoLanguage(href,{language:'en-US'}),'en');
 assert.equal(initialDemoLanguage(href,{language:'fr-FR'}),'en');
});

test('AbcMusicStudio follows normal Forge defaults but preserves an explicit French link',async()=>{
 const href='https://forge.test/demo/?edition=abcmusicstudio';
 assert.equal(initialDemoLanguage(href,{languages:['fr-FR']}),'en');
 assert.equal(initialDemoLanguage(href,{languages:['da-DK']}),'da');
 assert.equal(initialDemoLanguage(href+'&lang=en',{languages:['da-DK']}),'en');
 assert.equal(initialDemoLanguage(href+'&lang=fr',{languages:['da-DK']}),'fr');
 const ui=page(href+'&lang=da'),banner=createDemoBanner({...ui,language:'da'}),wiki=nativeWiki();
 banner.setEdition({id:'abcmusicstudio',name:'AbcMusicStudio'});banner.attachWiki(wiki);
 wiki.addTiddler({title:'$:/language',text:'$:/languages/fr-FR'});await nextChange();
 assert.equal(ui.document.documentElement.lang,'fr');
 assert.equal(new URL(ui.location.href).searchParams.get('lang'),'fr');
 assert.equal(new URL(ui.elements.customize.href).searchParams.get('lang'),'en');
 banner.detachWiki();
});

test('demo banner localizes building, ready and error states together with the edition and destination',async()=>{
 const ui=page(),banner=createDemoBanner({...ui,language:'da'}),wiki=nativeWiki();
 banner.setEdition(edition);banner.attachWiki(wiki);
 assert.equal(ui.elements.status.textContent,'Bygger demo…');
 banner.setState('error');
 wiki.addTiddler({title:'$:/language',text:'$:/languages/en-GB'});await nextChange();
 assert.equal(ui.elements.status.textContent,'Could not open demo');
 assert.equal(ui.elements.note.textContent,'Try this wiki here. Save it to Drive with your changes, or download it with TiddlyWiki’s Save button.');
 assert.equal(ui.elements.drive.textContent,'Save to Drive');assert.equal(ui.elements.drive.disabled,true);
 assert.equal(ui.elements.customize.textContent,'Customize & download');
 assert.equal(ui.elements.name.textContent,'Twister · Story studio');
 assert.equal(ui.document.title,'TiddlyWiki Forge · Twister · Story studio');
 assert.equal(ui.elements.customize.href,'https://forge.test/assembler/?edition=twister&lang=en');
 banner.setState('building');assert.equal(ui.elements.status.textContent,'Building demo…');
 banner.setState('ready');assert.equal(ui.elements.status.textContent,'Demo ready');assert.equal(ui.elements.drive.disabled,false);
 banner.detachWiki();
});

test('the actual demo follows native wiki language changes without rebuilding or losing a draft',async()=>{
 const ui=page(),window=events(),wiki=nativeWiki(),builds=[],urls=[];
 let frameSrc='',assignments=0,assigned;
 const hasFrame=new Promise(resolve=>{assigned=resolve;});
 const frame=events({style:{},classList:{remove(){}},contentWindow:{$tw:{wiki}}});
 Object.defineProperty(frame,'src',{get:()=>frameSrc,set:value=>{frameSrc=value;assignments++;assigned();}});
 ui.elements.wiki=frame;
 class DemoURL extends URL{
  static createObjectURL(){const url='blob:https://forge.test/assembled-wiki';urls.push(url);return url;}
  static revokeObjectURL(url){urls.splice(urls.indexOf(url),1);}
 }
 const source=(await readFile(new URL('../demo/demo.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'');
 const context={...ui,window,navigator:{languages:['da-DK']},URL:DemoURL,Blob,
  initialDemoLanguage,createDemoBanner,createDriveSaver(){},
  loadChoices:async()=>({editions:[edition]}),resolveEditionId:(_choices,id)=>id,
  loadOfficialCore:async()=>({html:'<!doctype html>'}),
  composeWiki:async options=>{builds.push(options);return {manifest:{id:options.editionId},tiddlers:[]};},
  assembleHtml:()=>'<html>Complete editable wiki</html>'
 };
 runInNewContext(source,context);await hasFrame;
 const draft=JSON.stringify(wiki.getTiddler('Min historie').fields),originalSrc=frame.src;
 assert.equal(builds.length,1);assert.equal(builds[0].language,'da-DK');
 frame.emit('load');await nextChange();
 assert.equal(ui.elements.status.textContent,'Demo klar');
 assert.equal(frame.style.display,'block');

 wiki.addTiddler({title:'$:/language',text:'$:/languages/en-GB'});await nextChange();
 assert.equal(ui.document.documentElement.lang,'en');
 assert.equal(ui.elements.status.textContent,'Demo ready');
 assert.equal(ui.elements.name.textContent,'Twister · Story studio');
 assert.equal(new URL(ui.elements.customize.href).searchParams.get('lang'),'en');
 assert.equal(ui.location.href,'https://forge.test/demo/?edition=twister&lang=en&keep=yes#scene');
 assert.deepEqual(ui.history.state,{preserved:true});

 wiki.addTiddler({title:'$:/language',text:'$:/languages/da-DK'});await nextChange();
 assert.equal(ui.document.documentElement.lang,'da');
 assert.equal(ui.elements.status.textContent,'Demo klar');
 assert.equal(ui.elements.customize.textContent,'Tilpas og hent');
 assert.equal(new URL(ui.elements.customize.href).searchParams.get('lang'),'da');
 assert.equal(new URL(ui.location.href).searchParams.get('lang'),'da');
 assert.equal(assignments,1,'Changing language never reassigns iframe.src');
 assert.equal(frame.src,originalSrc);assert.equal(builds.length,1,'The wiki is assembled only once');
 assert.equal(JSON.stringify(wiki.getTiddler('Min historie').fields),draft,'The current story is not rewritten or replaced');

 window.emit('pagehide',{persisted:true});
 assert.equal(frame.listenerCount('load'),0);
 wiki.addTiddler({title:'$:/language',text:'$:/languages/en-GB'});await nextChange();
 assert.equal(ui.elements.status.textContent,'Demo klar','A detached wiki no longer updates its old banner');
 window.emit('pageshow',{persisted:true});
 assert.equal(frame.listenerCount('load'),1);assert.equal(ui.elements.status.textContent,'Demo ready');
 assert.equal(frame.src,originalSrc);assert.equal(urls.length,1,'A back-forward cached page retains its Blob URL');

 const replacement=nativeWiki('da-DK');frame.contentWindow={$tw:{wiki:replacement}};frame.emit('load');await nextChange();
 assert.equal(ui.elements.status.textContent,'Demo klar');
 wiki.addTiddler({title:'$:/language',text:'$:/languages/da-DK'});await nextChange();
 wiki.addTiddler({title:'$:/language',text:'$:/languages/en-GB'});await nextChange();
 assert.equal(ui.elements.status.textContent,'Demo klar','Replacing the frame detaches the old wiki observer');
 window.emit('pagehide',{persisted:false});
 assert.equal(frame.listenerCount('load'),0);assert.equal(urls.length,0);
 replacement.addTiddler({title:'$:/language',text:'$:/languages/en-GB'});await nextChange();
 assert.equal(ui.elements.status.textContent,'Demo klar');
});
