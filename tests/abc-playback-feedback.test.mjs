import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';

const popupBehavior={};runInNewContext(await readFile(new URL('../plugins/abc/src/popup-behavior.js',import.meta.url),'utf8'),{exports:popupBehavior});

const read=name=>readFile(new URL('../plugins/abc/src/'+name,import.meta.url),'utf8');
const code={feedback:await read('playback-feedback.js'),mixer:await read('floating-mixer.js'),minimal:await read('minimal-player.js'),youtube:await read('mini-youtube.js'),recording:await read('mini-recording.js'),tap:await read('recording-tap.js')};
function shared(){
 const doc=svgDocument(),win=doc.defaultView;
 Object.assign(win,{innerWidth:1280,innerHeight:900,sessionStorage:{getItem:()=>null,setItem(){}},addEventListener(){},removeEventListener(){},requestAnimationFrame(fn){fn();},getComputedStyle:()=>({display:'block',visibility:'visible'})});
 const feedback={};runInNewContext(code.feedback,{exports:feedback});
 const config={enabled:false,voiceSettings:{},backingModes:{},bassSource:'style',reverb:0,bassVolume:60,chordVolume:60,drumVolume:60,metronomeVolume:60,droneVolume:60};
 const accompaniment={resolve:v=>v,styles:{},compatibleStyles:()=>[],clean:v=>({...config,...v}),read:()=>({...config}),activeSolo:()=>false,createDrone:()=>({stop(){},start(){},configure(){}}),prepare:(_A,t)=>({tune:t}),liveConfigChange:()=>false};
 const youtube={};runInNewContext(code.youtube,{exports:youtube});
 const tap={};runInNewContext(code.tap,{exports:tap});
 const recording={};runInNewContext(code.recording,{exports:recording,require:id=>id.endsWith('/recording-tap.js')?tap:null});
 const modules={
  '$:/plugins/huwiki/abc/transport-controls.js':{mount:()=>({update(){},setMediaActive(){},destroy(){}})},
  '$:/plugins/huwiki/abc/performance-timeline.js':{build:()=>({ok:false})},
  '$:/plugins/huwiki/abc/projector.js':{mount:()=>({refresh(){},updateTransport(){},destroy(){}})},
  '$:/plugins/huwiki/abc/popup-behavior.js':popupBehavior,
  '$:/plugins/huwiki/abc/mini-youtube.js':youtube,
  '$:/plugins/huwiki/abc/mini-recording.js':recording,
  '$:/plugins/huwiki/abc/playback-feedback.js':feedback,
  '$:/plugins/huwiki/abc/voice-routing.js':{clean:v=>v||{},describe:()=>[],bassSource:v=>v},
  '$:/plugins/huwiki/abc/voice-controls.js':{},
  '$:/plugins/huwiki/abc/accompaniment.js':accompaniment,
  '$:/plugins/huwiki/abc/chord-chart.js':{extract:()=>({chords:[],measures:[],noteTimes:{}}),atEvent:()=>-1}
 };
 const mixer={};runInNewContext(code.mixer,{exports:mixer,require:id=>{assert.ok(modules[id],id);return modules[id];},document:doc,window:win});
 return {doc,win,feedback,mixer,modules,config};
}

test('transport feedback is immediate, reusable and localized, and preserves newer Pause labels',()=>{
 const {doc,feedback}=shared(),button=doc.createElement('button');doc.body.appendChild(button);
 button.setAttribute('aria-label','Play');button.setAttribute('title','Play');
 const normal=doc.createElement('span');normal.textContent='▶';button.appendChild(normal);
 feedback.update(button,true,{language:'en'});
 assert.equal(button.getAttribute('aria-busy'),'true');assert.equal(button.getAttribute('aria-label'),'Preparing …');
 assert.equal(button.querySelector('.huwabc-preparing-label').textContent,'Preparing …');
 assert.equal(button.querySelector('.huwabc-preparing-spinner').hidden,false);assert.equal(button.disabled,undefined);
 feedback.update(button,true,{language:'da'});
 assert.equal(button.querySelectorAll('.huwabc-preparing-spinner').length,1);
 assert.equal(button.getAttribute('aria-label'),'Gør klar …');
 button.setAttribute('aria-label','Pause');feedback.update(button,false,{language:'da'});
 assert.equal(button.getAttribute('aria-label'),'Pause');assert.equal(button.getAttribute('aria-busy'),null);
 assert.equal(button.querySelector('.huwabc-preparing-label').hidden,true);assert.equal(normal.textContent,'▶');
 feedback.update(button,true,{language:'en'});feedback.update(button,false,{language:'en'});
 assert.equal(button.getAttribute('aria-label'),'Pause');
});

test('a mixer opened during preparation shows the same state while collapsed, docked or floating',()=>{
 const {doc,mixer}=shared(),sidebar=doc.createElement('div');sidebar.className='tc-sidebar-scrollable';
 const wrapper=doc.createElement('div'),header=doc.createElement('div');header.className='tc-sidebar-header';header.box={x:900,y:30,width:300,height:80};
 wrapper.appendChild(header);sidebar.appendChild(wrapper);doc.body.appendChild(sidebar);
 // SVG fixture DOM exposes children; the browser exposes firstElementChild.
 Object.defineProperty(sidebar,'firstElementChild',{get:()=>wrapper});
 const wiki={getTiddlerText:(_id,fallback)=>fallback,getTiddler:()=>null},host=doc.createElement('section');doc.body.appendChild(host);
 let toggles=0;
 const panel=mixer.mount({host,ABC:{},wiki,title:'Test tune',getPreparing:()=>true,onTogglePlayback(){toggles++;}});
 const play=panel.element.querySelector('.huwabc-mini-mixer-play');
 assert.equal(play.getAttribute('aria-busy'),'true');assert.equal(play.querySelector('.huwabc-preparing-label').textContent,'Gør klar …');
 assert.equal(play.getAttribute('aria-label'),'Test tune · Gør klar …');
 panel.collapse(true);assert.equal(play.getAttribute('aria-busy'),'true');assert.equal(play.closest('.huwabc-mini-mixer-content'),null);
 panel.show({floating:true});panel.redock();assert.equal(play.getAttribute('aria-busy'),'true');
 play.click();assert.equal(toggles,1,'busy clicks still reach the guarded controller');
 panel.updatePlayback(true);assert.equal(play.getAttribute('aria-busy'),'true','ready/start ordering cannot clear preparation');
 panel.updatePreparing(false);assert.equal(play.getAttribute('aria-busy'),null);assert.equal(play.getAttribute('aria-label'),'Test tune · Pause');
 panel.destroy();
});

test('View buttons for parts and groups cycle independently of audio and keep hidden parts reachable',()=>{
 const {doc,mixer,modules}=shared(),host=doc.createElement('div');doc.body.appendChild(host);
 const piano={key:'part:RH',label:'Klaver'},bass={key:'part:B',label:'Bas',visible:false},rhythm={key:'group:Rytme',label:'Rytme'};
 const view={voices:[piano,piano],parts:[piano,bass],groups:[rhythm],modes:{}};
 modules['$:/plugins/huwiki/abc/voice-routing.js'].describe=()=>[0,1].map(index=>({name:'Klaver',index,program:0}));
 modules['$:/plugins/huwiki/abc/voice-controls.js'].programName=()=>'Acoustic Grand Piano';
 let soundChanges=0;
 const panel=mixer.mount({host,ABC:{},title:'Test',getScoreView:()=>view,
  onPreview(){soundChanges++;},onChange(){soundChanges++;},
  cycleScoreView(key){view.modes[key]=({normal:'solo',solo:'hidden',hidden:'normal'})[view.modes[key]||'normal'];}
 });
 const buttons=panel.element.querySelectorAll('.huwabc-mini-mixer-view');
 assert.equal(buttons.length,4,'two sound rows, one group and one additional part');
 const actualPiano=buttons.filter(b=>b.dataset.viewKey===piano.key);
 const group=buttons.find(b=>b.dataset.viewKey===rhythm.key),bassButton=buttons.find(b=>b.dataset.viewKey===bass.key);
 assert.equal(group.textContent,'Rytme');assert.equal(bassButton.textContent,'Bas');
 assert.equal(bassButton.classList.contains('huwabc-mini-mixer-view--outside'),true);
 assert.equal(bassButton.closest('.huwabc-mini-mixer-view-parts')!==null,true);
 for(const mode of ['solo','hidden','normal']){
  actualPiano[0].click();assert.ok(actualPiano.every(button=>button.dataset.viewMode===mode));
  assert.equal(group.dataset.viewMode,'normal');
 }
 group.focus();group.click();assert.equal(doc.activeElement,group);
 assert.deepEqual([group.dataset.viewMode,actualPiano[0].dataset.viewMode],['solo','normal']);
 assert.ok(panel.element.querySelectorAll('.huwabc-mini-mixer-mode').every(b=>b.dataset.mode==='normal'));
 assert.equal(soundChanges,0);
 view.groups=[];panel.refreshScoreView();assert.equal(group.isConnected,false);
 bassButton.click();assert.equal(bassButton.dataset.viewMode,'solo');
 panel.destroy();
});

test('changing a lower instrument retains its open card, internal scroll and focused field through reentrant refresh',()=>{
 const {doc,mixer,modules}=shared(),host=doc.createElement('div');doc.body.appendChild(host);
 modules['$:/plugins/huwiki/abc/instrument-view.js']={profiles:{c:{button:'C',labelDa:'C',labelEn:'C'}}};
 const entries=['Flute','Piano','Guitar'].map(key=>({key,label:key,value:{id:'source',capo:0,transpose:0}}));
 const panel=mixer.mount({host,ABC:{},getInstrumentViews:()=>entries,onInstrumentViewChange(key,value){
  entries.find(entry=>entry.key===key).value=value;
  panel.refreshInstrumentViews(); // The full reader can refresh synchronously during its change callback.
 }});
 panel.selectTab('notation');
 const list=panel.element.querySelector('.huwabc-mini-mixer-notation');
 const lower=()=>list.querySelectorAll('.huwabc-mini-notation-part').find(card=>card.dataset.part==='Guitar');
 lower().open=true;
 const old=lower().querySelector('.huwabc-mini-notation-capo');old.focus();list.scrollTop=240;
 // Match the browser's focus loss and scroll clamping when its scrollable children are removed.
 const content=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(list),'textContent');
 Object.defineProperty(list,'textContent',{get(){return content.get.call(this);},set(value){
  const focused=this.contains(doc.activeElement);content.set.call(this,value);this.scrollTop=0;
  if(focused)doc.activeElement=doc.body;
 }});
 const create=doc.createElement;let focusOptions;
 doc.createElement=function(tag){const node=create(tag);if(tag==='select'){
  const focus=node.focus;node.focus=function(options){focusOptions=options;focus.call(this);};
 }return node;};
 old.value='2';old.dispatch('change');
 const current=lower().querySelector('.huwabc-mini-notation-capo');
 assert.equal(current.value,'2');assert.notEqual(current,old);assert.equal(old.isConnected,false);
 assert.equal(lower().open,true);assert.equal(list.scrollTop,240);
 assert.equal(doc.activeElement,current);assert.equal(focusOptions.preventScroll,true);
 assert.equal(entries[0].value.capo,0);assert.equal(entries[1].value.capo,0);
 panel.destroy();
});

function minimalHarness({language='da',failure=false,embedded=false,mixerButton=true}={}){
 const h=shared(),{doc,modules}=h,host=doc.createElement('section');doc.body.appendChild(host);
 let release,reject,controls,controllerOptions,starts=0;
 const gate=new Promise((resolve,no)=>{release=resolve;reject=no;});
 const visual={setTiming:()=>[],millisecondsPerMeasure:()=>2000,getBeatsPerMeasure:()=>4,getBpm:()=>120,formatting:{},lines:[],getKeySignature:()=>({root:'C'}),setUpAudio:()=>({tracks:[]})};
 class Controller{
  engineMode(){return 'abc';}
  load(parent,cursor){controls=parent;this.cursor=cursor;const inline=doc.createElement('div');inline.className='abcjs-inline-audio';const button=doc.createElement('button');button.className='abcjs-midi-start';inline.appendChild(button);parent.appendChild(inline);this.control={pushPlay:value=>button.classList.toggle('abcjs-pushed',value)};button.addEventListener('click',()=>this.play().catch(()=>{}));}
  setTune(tune){this.visualObj=tune;return Promise.resolve();}
  setProgress(){}destroy(){}disable(){}
 }
 Object.assign(modules,{
  '$:/plugins/huwiki/abc/transport-follow.js':{mount:()=>({setPlaying(){},setEnabled(){},isEnabled:()=>false,follow(){},destroy(){}})},
  '$:/plugins/huwiki/abc/metronome.js':{configuration:c=>c,build:()=>null,atTime:()=>null},
  '$:/plugins/huwiki/abc/sing-along.js':{isOn:()=>false,setOn(){},changed:()=>false,analyse:()=>null,extend:()=>null},
  '$:/plugins/huwiki/abc/song-views.js':{choices:()=>[{kind:'notation',id:'notation'}],resolve:(_w,fields,choice,source)=>({fields,choice,source}),soundingConfig:c=>c,soundingAudio:v=>v},
  '$:/plugins/huwiki/abc/i18n.js':{language:()=>language,translate:v=>v,observe:()=>({destroy(){}})},
  '$:/plugins/huwiki/abc/audio-controller.js':{install(controller,_ABC,options){controllerOptions=options;let pending,cancelled=false;
   controller.play=()=>{if(pending)return pending;cancelled=false;options.onPreparing(true);controller.isPreparing=true;pending=gate.then(()=>{if(cancelled)return;if(failure)throw Error('No samples');controller.isStarted=true;controller.isPreparing=false;options.onPreparing(false);controller.control.pushPlay(true);controller.cursor.onStart();starts++;}).catch(error=>{controller.isPreparing=false;options.onPreparing(false);options.onError(error);}).finally(()=>{pending=null;});return pending;};
   controller.pause=()=>{cancelled=true;controller.isPreparing=false;options.onPreparing(false);options.onStop(false);};return controller;}},
  '$:/plugins/huwiki/abc/playback.js':{register(){},unregister(){},start(){},stopOne(c){c.pause();}},
  '$:/plugins/huwiki/abc/score-view.js':{swingValue:()=>0},
  '$:/plugins/huwiki/abc/tabs.js':{view:()=>({config:{},enabled:false}),options:()=>({options:[]}),notation:{project(){}}},
  '$:/plugins/huwiki/abc/jazz-font.js':{render:(_ABC,_jazz,fn)=>fn(),formatFonts:(_jazz,opts)=>opts},
  '$:/plugins/huwiki/abc/sheet-layout.js':{prepare(){},options:()=>({})},
  '$:/plugins/huwiki/abc/display-source.js':{presentation:s=>s},
  '$:/plugins/huwiki/abc/instrument-view.js':{current:()=>({semitones:0}),observe:()=>()=>{}},
  '$:/plugins/huwiki/abc/transposed-layout.js':{options:(_ABC,_box,_source,opts)=>opts},
  '$:/plugins/huwiki/abc/keyboard-shortcuts.js':{register:()=>()=>{},inputOwnsKey:()=>false},
  '$:/plugins/huwiki/abc/floating-mixer.js':h.mixer
 });
 const minimal={};runInNewContext(code.minimal,{exports:minimal,require:id=>modules[id]||{},document:doc,console});
 const ABC={parseOnly:()=>[visual],renderAbc:(_host,_source,options)=>{options.afterParsing(visual);return [visual];},synth:{supportsAudio:()=>true,SynthController:Controller}};
 const player=minimal.mount(host,{ABC,source:'X:1\nK:C\nC4|',fields:embedded?{'repertoire-song-views':'[]','repertoire-song-default-view':'chords'}:{},wiki:{getTiddlerText:(id,fallback)=>id==='$:/language'?language:fallback},embedded,mixerButton});
 const play=controls.querySelector('.abcjs-midi-start');play.click=function(){const event={target:play,preventDefault(){},stopImmediatePropagation(){this.stopped=true;}};for(const listener of controls.listeners.click||[])listener.fn(event);if(!event.stopped)play.dispatch('click',{bubbles:false});};
 return {...h,player,host,controls,get options(){return controllerOptions;},release,reject,starts:()=>starts};
}

test('embedded examples ignore song views and only expose a mixer when requested',()=>{
 const plain=minimalHarness({embedded:true,mixerButton:false});
 assert.equal(plain.controls.querySelector('.huwabc-mini-open'),null);
 assert.equal(plain.host.querySelector('.huwabc-song-view-select'),null);
 assert.equal(plain.player.getSongView(),'notation');
 assert.equal(plain.player.songViews().length,0);
 plain.player.destroy();
 for(const language of ['da','en']){
  const h=minimalHarness({embedded:true,language});
  const button=h.controls.querySelector('.abcjs-midi-start').nextSibling;
  assert.ok(button.classList.contains('huwabc-mini-open'));
  assert.equal(button.getAttribute('aria-label'),language==='da'?'Åbn mixer':'Open mixer');
  assert.equal(button.getAttribute('aria-expanded'),'false');
  assert.equal(h.doc.querySelector('.huwabc-mini-mixer'),null);
  button.click();
  const panel=h.doc.querySelector('.huwabc-mini-mixer');
  assert.equal(panel.hidden,false);
  assert.equal(panel.classList.contains('huwabc-mini-mixer--collapsed'),false);
  assert.equal(button.getAttribute('aria-label'),language==='da'?'Skjul mixer':'Hide mixer');
  assert.equal(button.getAttribute('aria-expanded'),'true');
  button.click();
  assert.equal(panel.hidden,true);
  assert.equal(button.getAttribute('aria-expanded'),'false');
  assert.ok(!h.player.controller.isPreparing&&!h.player.controller.isStarted);
  h.controls.querySelector('.abcjs-midi-start').click();
  assert.equal(panel.hidden,false);
  assert.equal(h.doc.querySelectorAll('.huwabc-mini-mixer').length,1);
  assert.equal(h.player.controller.isPreparing,true);
  h.player.destroy();
 }
});

test('minimal transport and a lazily opened mixer retain preparation until real playback starts',async()=>{
 const h=minimalHarness(),play=h.controls.querySelector('.abcjs-midi-start');
 play.click();assert.equal(play.getAttribute('aria-busy'),'true','same event turn');
 assert.equal(play.querySelector('.huwabc-preparing-label').textContent,'Gør klar …');
 h.options.onStatus({phase:'ready'});assert.equal(play.getAttribute('aria-busy'),'true','sample-ready is earlier than start');
 assert.equal(h.controls.querySelector('.huwabc-mini-open'),null);
 const mini=h.doc.querySelector('.huwabc-mini-mixer-play');assert.ok(mini);assert.equal(mini.getAttribute('aria-busy'),'true');
 mini.click();play.click();h.release();await Promise.resolve();await Promise.resolve();await Promise.resolve();
 assert.equal(h.starts(),1);assert.equal(play.getAttribute('aria-busy'),null);assert.equal(mini.getAttribute('aria-busy'),null);assert.equal(mini.getAttribute('aria-pressed'),'true');
 h.player.destroy();
});

test('failed preparation clears both transports and leaves a visible error',async()=>{
 const h=minimalHarness({language:'en',failure:true}),play=h.controls.querySelector('.abcjs-midi-start');
 play.click();assert.equal(h.controls.querySelector('.huwabc-mini-open'),null);
 const mini=h.doc.querySelector('.huwabc-mini-mixer-play');assert.equal(mini.querySelector('.huwabc-preparing-label').textContent,'Preparing …');
 h.release();for(let i=0;i<6;i++)await Promise.resolve();
 assert.equal(h.starts(),0);assert.equal(play.getAttribute('aria-busy'),null);assert.equal(mini.getAttribute('aria-busy'),null);
 const status=h.host.querySelector('.huwabc-minimal-status');assert.equal(status.hidden,false);assert.match(status.textContent,/No samples/);
 h.player.destroy();
});


test('stopping a pending request immediately clears visible preparation on both controls',async()=>{
 const h=minimalHarness(),play=h.controls.querySelector('.abcjs-midi-start');
 play.click();assert.equal(h.controls.querySelector('.huwabc-mini-open'),null);
 const mini=h.doc.querySelector('.huwabc-mini-mixer-play');
 h.player.controller.pause();
 assert.equal(play.getAttribute('aria-busy'),null);assert.equal(mini.getAttribute('aria-busy'),null);
 assert.equal(mini.getAttribute('aria-pressed'),'false');
 h.release();for(let i=0;i<6;i++)await Promise.resolve();assert.equal(h.starts(),0);
 h.player.destroy();
});


test('Opening an ABC score and its mixer does not request preparation or playback',async()=>{
 const h=minimalHarness();
 assert.equal(h.starts(),0);assert.equal(!!h.player.controller.isPreparing,false);
 assert.equal(h.doc.querySelector('.huwabc-mini-mixer'),null);
 h.player.openMixer(h.controls.querySelector('.abcjs-midi-start'));
 assert.ok(h.doc.querySelector('.huwabc-mini-mixer'));assert.equal(h.starts(),0);assert.equal(!!h.player.controller.isPreparing,false);
 h.release();for(let i=0;i<6;i++)await Promise.resolve();assert.equal(h.starts(),0);
 h.player.destroy();
});
