/*\
title: $:/plugins/huwiki/abc/ensemble-reader.js
type: application/javascript
module-type: library
\*/
(function(root,factory){if(typeof exports==='object')Object.assign(exports,factory());else root.BigBandUI=factory();})(typeof window!=='undefined'?window:this,function(){
'use strict';
function mount(host,A,E,score,S,D,M,storage){const d=host.ownerDocument,original=JSON.parse(JSON.stringify(score)),storageKey='san-francisco-user-edits-v1';let barsPerSystem=4,pageView=window.innerWidth>=1000?"2":"1",pageZoom="width",desk=false,setDesk=()=>false,closeDesk=()=>{},page=0,player=null,audioGeneration=0,undoScore=null,loadError='',cursorPlayback=null,cursorFrame=0,visualEvents=[],visualBars=[],renderedFrom=1,lastCursorKey='',cursorLine=null,highlighted=[];
const store=storage||{load:()=>{const text=localStorage.getItem(storageKey);return text?JSON.parse(text):null;},save:p=>localStorage.setItem(storageKey,JSON.stringify(p))};
try{const patch=store.load();if(patch&&D)score=D.restore(original,patch);}catch(e){loadError='Gemte rettelser kunne ikke indlæses: '+e.message;}
let picked=new Set(score.parts.map(p=>p.id)),rhythmOverride=null,mixer=null,mixerIds=[],mixerConfig={},voiceLevels={},drone=null,practiceMix={},practiceLevels={},practiceRhythm=true,previousMode='concert',wasPracticing=false;const mixerSettingsTitle=storage?.mixerSettingsTitle||'San Francisco — mixerindstillinger';const mixerWiki=storage?.wiki||(M&&M.localWiki(score.title)),mixerTitle=storage?.mixerTitle||score.title;try{const saved=JSON.parse(mixerWiki?.getTiddlerText(mixerSettingsTitle,'null')||'null');if(saved){mixerConfig=saved.config||{};voiceLevels=saved.voices||{};}}catch(e){}
const PartNotation=storage?.partNotation,ScoreParts=storage?.scoreParts;
let partNotation=PartNotation?.read(mixerWiki,mixerTitle)||{};
function displaySource(config,preferences=partNotation){const source=E.generate(score,config);return PartNotation&&ScoreParts&&Object.keys(preferences).length?ScoreParts.notation(A,source,config.mode,PartNotation.voiceMap(score.parts,preferences)):source;}
function instrumentViews(){return PartNotation?PartNotation.rows(score.parts,partNotation):[];}
function changeInstrumentView(key,value){
 const part=score.parts.find(p=>key==='part:'+p.id);if(!part||!PartNotation||instrumentViews().find(row=>row.key===key).disabled)return;
 const proposed={...partNotation,[part.id]:PartNotation.clean(value)};
 displaySource({...config(),selection:[part.id]},proposed);
 partNotation=PartNotation.save(mixerWiki,mixerTitle,part.id,value);
 draw(true);if(host.dataset.audioState!=='playing'&&pendingChord)displayCursor(pendingChord.time,pendingChord.pass||1);mixer?.refreshScoreView?.();
}
function el(tag,text,parent){const n=d.createElement(tag);if(text)n.textContent=text;(parent||host).appendChild(n);return n;}
const css=el('style');css.textContent='.bb-score{font:16px/1.5 system-ui;color:#172d32;background:#fff;padding:22px;border:1px solid #d5dedc;border-radius:12px}.bb-score h2{margin:0 0 6px;font-size:26px}.bb-score .bb-tools{display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin:18px 0}.bb-score label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600}.bb-score label[hidden]{display:none}.bb-score select,.bb-score button,.bb-score input{font:inherit;padding:9px 12px;border:1px solid #91aaa7;border-radius:7px;background:white;color:#173c3e}.bb-score input[type=number]{width:90px}.bb-score .bb-picker{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}.bb-score .bb-picker label{flex-direction:row;align-items:center;font-weight:400}.bb-score .bb-picker fieldset{border:1px solid #d5dedc;border-radius:8px}.bb-score textarea{box-sizing:border-box;width:100%;font:14px/1.5 monospace;min-height:320px}.bb-score .bb-editor{margin:18px 0;padding:16px;background:#f3f7f5;border:1px solid #91aaa7;border-radius:8px}.bb-score .bb-editor[hidden]{display:none}.bb-score .bb-playback{padding-top:12px;border-top:1px solid #d5dedc}.bb-score button:disabled{opacity:.5}.bb-score .bb-notes{overflow:auto}.bb-score .bb-playing-note{fill:#c84314!important;stroke:#c84314!important}.bb-score .bb-cursor{stroke:#d44414;stroke-width:2;pointer-events:none;vector-effect:non-scaling-stroke}.huwabc-mini-mixer-chord[data-kind=instruction]{white-space:normal;overflow-wrap:anywhere;max-width:100%}.bb-score .bb-harmony{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:7px}.bb-score .bb-chord{padding:9px;border:1px solid #dce5e2;border-radius:6px;font-size:14px}.bb-score .bb-status{color:#765522;padding:10px;background:#fff8e9;border-radius:6px}.bb-score .bb-meta{font-size:14px;color:#52706b}@media print{.bb-tools,.bb-status,.bb-audio{display:none!important}.bb-score{border:0;padding:0}}';
host.classList.add('bb-score');el('h2',score.title);el('div','68 takter · 17 stemmer · Slow swing ♩ = 102',host).className='bb-meta';
el('p','Kildeudgaven er korrekturlæst mod alle 10 originalsider: 17 stemmer × 68 takter. En særskilt visuel gennemgang af samme assistent; ikke godkendelse af en anden musiker. Jazz · Swing er valgt som standard med den eksisterende Freddie Green-guitar, klavercomp og swingtrommer. I “Kun skrevne toner” er improvisationsstreger tavse. Trommeklangene er redaktionelle; fall og fermatforlængelse udføres ikke i lyden.',host).className='bb-status';
const questions=el('details');el('summary','Kildetvivl: '+(score.sourceQuestions||[]).length+' legatobuer',questions);el('p','Disse buer slutter mellem to nodehoveder i originalen. ABC følger foreløbigt andet nodehoved; tredje er også en mulig læsning. Toner og rytmer er uændrede.',questions);el('p',(score.sourceQuestions||[]).map(q=>q.part+' takt '+q.measure).join(' · '),questions);
const agreements=el('details');agreements.open=true;el('summary','Spilleaftaler · hele orkestret',agreements);el('p','C-gentagelsen (takt 37–52) gælder hele orkestret. Guitarstemmen er kilden til aftalen. Vælg antal gennemspilninger i alt; alle valgte stemmer gentager samlet. De oprindelige taktnumre bevares. Antallet er ikke fastlagt i kilden.',agreements);
const agreementTools=el('div','',agreements);agreementTools.className='bb-tools';
const bar=el('div');bar.className='bb-tools';
function choice(label,items,parent){const l=el('label',label,parent||bar),sel=el('select','',l);sel.setAttribute('aria-label',label);items.forEach(([value,text])=>{let o=el('option',text,sel);o.value=value;});return sel;}
const cPasses=choice('C · gennemspilninger i alt',Array.from({length:8},(_,i)=>[String(i+1),i?String(i+1)+' gange i alt':'1 gang — ingen gentagelse']),agreementTools);
el('p','Aftalen vises i nodernes overskrift samt ved C og slutningen af takt 52. Ved afspilning af et udsnit gentages kun de valgte takter inden for C; resten af udsnittet spilles én gang.',agreements);
const selection=choice('Stemme eller gruppe',[['all','Hele orkestret'],['custom','Frit stemmevalg'],['saxes','Saxofoner'],['trumpets','Trompeter'],['trombones','Basuner'],['rhythm','Rytmegruppe'],...score.parts.map(p=>[p.id,p.name])]);
let baseSelection='all';
function namedGroups(){return storage?.grouping?.groups?storage.grouping.groups():[];}
function syncNamedGroups(){const value=selection.value;for(const option of [...selection.options])if(option.dataset.staffGroup)option.remove();for(const group of namedGroups()){const option=el('option',group.name,selection);option.value=group.id;option.dataset.staffGroup='true';}selection.value=[...selection.options].some(o=>o.value===value)?value:'all';}
syncNamedGroups();
const rhythm=choice('Rytmegruppe',[['off','Fra'],['on','Til — vis og afspil'],['partial','Enkelte rytmeinstrumenter']]);rhythm.querySelector('option[value=partial]').disabled=true;
const mode=choice('Tonehøjde',[['concert','C-partitur'],['written','Skrevne stemmer']]);
const style=choice('Afspilningsstil',[['swing','Jazz · Swing — Freddie Green'],['written','Kun skrevne toner']]);
const styleInfo=el('div','Swing-stilen bruger de eksisterende guitar- og klavervoicings. Særlige akkordrytmer følges; fire almindelige fjerdedele giver fri klavercomp. Bassen følger altid basstemmen.');styleInfo.className='bb-meta';
const practiceBox=el('section');practiceBox.className='bb-practice';el('h3','Øv din stemme',practiceBox);
const practiceTools=el('div','',practiceBox);practiceTools.className='bb-tools';
const practiceMode=choice('Øvetilstand',[['normal','Almindeligt partitur'],['own','Egen stemme + metronom'],['section','Music Minus One · egen sektion'],['all','Music Minus One · hele orkestret'],['custom','Music Minus One · frit akkompagnement']],practiceTools);
const ownPart=choice('Min stemme',score.parts.map(p=>[p.id,p.name]),practiceTools);
const practiceMetro=choice('Øvemetronom',[['off','Fra'],['on','Til']],practiceTools);
const practiceInfo=el('p','',practiceBox);practiceInfo.className='bb-meta';practiceInfo.setAttribute('aria-live','polite');
el('p','Læs din egen skrevne stemme og vælg, hvem du vil høre. Rytmegruppe til/fra ændrer kun akkompagnementet under Music Minus One. Egen stemme er altid udeladt dér, også guitar- og klaverkomp. Øvevalgene gælder partiturlyden; YouTube kan ikke fjerne et instrument fra en optagelse.',practiceBox).className='bb-meta';
const bars=choice('Takter pr. side',[['auto','Automatisk efter stemmeantal'],['4','4'],['6','6'],['7','7'],['8','8'],['12','12'],['16','16'],['24','24'],['32','32'],['68','Alle 68']]);
const form=choice('Spring til formdel',[['1','Intro · takt 1–4'],['5','A · takt 5–20'],['21','B · takt 21–36'],['37','C · takt 37–52'],['53','D · takt 53–68']]);const nav=choice('Side',[]),prev=el('button','← Forrige',bar),next=el('button','Næste →',bar),download=el('button','Hent valgt ABC',bar);
const customize=el('button','Sammensæt stemmer',bar),editButton=el('button','Rediger viste stemmer',bar);
const picker=el('details');el('summary','Frit stemmevalg · kombinér grupper og enkelte instrumenter',picker);const pickerGrid=el('div','',picker);pickerGrid.className='bb-picker';const partChecks=new Map(),groupChecks=new Map();
function checkbox(text,parent,handler){const label=el('label','',parent),box=el('input','',label);box.type='checkbox';box.setAttribute('aria-label',text);el('span',text,label);box.onchange=handler;return box;}
for(const [id,title] of [['saxes','Saxofoner'],['trumpets','Trompeter'],['trombones','Basuner'],['rhythm','Rytmegruppe']]){const field=el('fieldset','',pickerGrid);el('legend',title,field);const group=checkbox('Hele gruppen: '+title,field,()=>{prepareCustom();for(const p of E.select(score,id))if(group.checked)picked.add(p.id);else picked.delete(p.id);rhythmOverride=null;selection.value=baseSelection='custom';if(isPracticing())practiceMode.value='custom';changedSelection();});groupChecks.set(id,group);for(const p of E.select(score,id)){const box=checkbox(p.name,field,()=>{prepareCustom();if(box.checked)picked.add(p.id);else picked.delete(p.id);rhythmOverride=null;selection.value=baseSelection='custom';if(isPracticing())practiceMode.value='custom';changedSelection();});partChecks.set(p.id,box);}}
function prepareCustom(){if(viewParts&&!isPracticing())picked=new Set(viewParts.map(p=>p.id));if(isPracticing()&&practiceMode.value!=='custom')picked=new Set(playParts().map(p=>p.id));}
customize.onclick=()=>{prepareCustom();picker.open=true;selection.value=baseSelection='custom';if(isPracticing()){practiceMode.value='custom';changedSelection();}picker.scrollIntoView({block:'nearest'});};
function isPracticing(){return practiceMode.value!=='normal';}
function ordered(parts){return storage?.grouping?.order?storage.grouping.order(parts):parts;}
const selectionStore=storage?.scoreSelection;
const previousView=selectionStore?.read?.(mixerWiki,mixerTitle);
const viewState=M?.visibility?.create(previousView?.modes);
if(previousView){
 const ids=new Set(score.parts.map(p=>p.id));
 const base=previousView.chosen||previousView.baseVoiceIds||previousView.voiceIds;
 const retained=base.filter(id=>ids.has(id));
 if(retained.length||!base.length)picked=new Set(retained);
 baseSelection=[...selection.options].some(o=>o.value===previousView.selection)?previousView.selection:'custom';
 mode.value=previousView.scoreMode;
 rhythmOverride=typeof previousView.rhythmOverride==='boolean'?previousView.rhythmOverride:null;
 if(previousView.practice&&ids.has(previousView.practice.own)&&[...practiceMode.options].some(o=>o.value===previousView.practice.mode)){
  practiceMode.value=previousView.practice.mode;
  ownPart.value=previousView.practice.own;
  practiceRhythm=previousView.practice.rhythm;
  previousMode=previousView.practice.previousMode;
  wasPracticing=true;
 }
}
function rememberSelection(){
 if(!selectionStore?.save)return;
 const modes=viewState?.modes||{};
 const voiceIds=selectedParts().map(p=>p.id);
 const practice=isPracticing()?{mode:practiceMode.value,own:ownPart.value,rhythm:practiceRhythm,previousMode}:null;
 const full=voiceIds.length===score.parts.length&&!Object.keys(modes).length&&baseSelection==='all'&&!practice&&mode.value==='concert';
 selectionStore.save(mixerWiki,mixerTitle,full?null:{
  voiceIds,scoreMode:mode.value,modes,baseVoiceIds:practice?[ownPart.value]:[...picked],
  selection:baseSelection,chosen:[...picked],rhythmOverride,practice
 });
}
let viewParts=null,viewGroups=[];
function updateViewGroups(){
 if(!viewState)return;
 viewGroups=namedGroups();
 if(!viewGroups.length&&!storage?.grouping?.hasSaved?.()){
  viewGroups=M.visibility.ensembleGroups(score.parts);
 }
 viewState.reconcile(score.parts,viewGroups);
 updateViewParts();
}
function updateViewParts(){
 viewParts=viewState&&Object.keys(viewState.modes).length?ordered(viewState.visible(score.parts,viewGroups)):null;
}
function selectedParts(){
 if(viewParts)return viewParts;
 return ordered(isPracticing()?score.parts.filter(p=>p.id===ownPart.value):score.parts.filter(p=>picked.has(p.id)));
}
function mixerScoreView(){
 const visible=new Set(selectedParts().map(part=>part.id));
 const partTarget=part=>({key:'part:'+part.id,label:part.name,visible:visible.has(part.id)});
 return {voices:mixerIds.map(id=>partTarget(score.parts.find(part=>part.id===id))),parts:score.parts.map(partTarget),groups:viewGroups.map(group=>({key:'group:'+group.name,label:group.name,visible:group.ids.some(id=>visible.has(id))})),modes:viewState.modes};
}
function cycleScoreView(key){
 const anchor=Number(host.dataset.playingMeasure)||Number(host.dataset.from)||1;
 viewState.cycle(key);
 updateViewParts();
 rememberSelection();
 page=Math.floor((anchor-1)/barCount());
 draw(true);
 mixer?.refreshScoreView();
}
updateViewGroups();
function playParts(){return ordered(E.practiceParts(score,{mode:practiceMode.value,own:ownPart.value,rhythm:practiceRhythm,picked:[...picked]}));}
function activeMix(){return isPracticing()?practiceMix:mixerConfig;}
function activeLevels(){return isPracticing()?practiceLevels:voiceLevels;}
function barCount(){return Math.min(68,barsPerPage()*visiblePageCount());}
function syncPicker(){const practicing=isPracticing(),custom=practiceMode.value==='custom';
 const shown=practicing&&!custom?new Set(playParts().map(p=>p.id)):viewParts&&!practicing?new Set(viewParts.map(p=>p.id)):picked;
 if(viewParts&&!practicing){
  const soloGroup=viewGroups.find(group=>viewState.modes['group:'+group.name]==='solo');
  const group=[soloGroup,...viewGroups].find(g=>g&&g.ids.length===shown.size&&g.ids.every(id=>shown.has(id)));
  selection.value=group?group.id:shown.size===score.parts.length?'all':shown.size===1?viewParts[0].id:'custom';
 }else{
  selection.value=[...selection.options].some(o=>o.value===baseSelection)?baseSelection:'custom';
 }
 for(const [id,box] of partChecks){box.disabled=practicing&&id===ownPart.value;box.checked=shown.has(id)&&!box.disabled;}
 for(const [id,box] of groupChecks){const members=E.select(score,id).filter(p=>!practicing||p.id!==ownPart.value),n=members.filter(p=>shown.has(p.id)).length;box.checked=n===members.length;box.indeterminate=n>0&&n<members.length;}
 const n=E.select(score,'rhythm').filter(p=>picked.has(p.id)).length;
 rhythm.value=practicing&&!custom?(practiceRhythm?'on':'off'):n===4?'on':n===0?'off':'partial';
 rhythm.disabled=practiceMode.value==='own';rhythm.querySelector('option[value=on]').textContent=practicing?'Til — afspil akkompagnement':'Til — vis og afspil';
 ownPart.disabled=!practicing;practiceMetro.disabled=!practicing;selection.disabled=practicing;practiceMetro.value=activeMix().metronome?'on':'off';
 const heard=playParts();host.dataset.practice=practiceMode.value;host.dataset.audioVoices=heard.map(p=>p.id).join(',');
 practiceInfo.textContent=practicing?'Vises: '+(viewParts?(viewParts.map(part=>part.name).join(', ')||'Ingen stemmer'):score.parts.find(part=>part.id===ownPart.value).name)+' · '+(mode.value==='written'?'skrevet stemme':'C-visning')+'. Høres: '+(heard.map(p=>p.name).join(', ')||'Ingen instrumenter')+(activeMix().metronome?' + metronom':'')+'.':(viewParts?'Vises: '+viewParts.length+' stemmer · Høres: '+heard.length+' stemmer.':'Almindeligt partitur: samme stemmevalg til noder og lyd.');
}
function changePractice(){if(mixer){mixer.stopVideo();mixer.selectTab('voices');}if(isPracticing()&&!wasPracticing){previousMode=mode.value;practiceRhythm=true;}if(isPracticing()){mode.value='written';practiceMix={...practiceMix,metronome:practiceMode.value==='own',droneEnabled:false,backingModes:{}};for(const id of Object.keys(practiceLevels))practiceLevels[id].mode='normal';if(practiceMode.value==='custom')picker.open=true;}else if(wasPracticing)mode.value=previousMode;wasPracticing=isPracticing();changedSelection();}
practiceMode.onchange=changePractice;ownPart.onchange=()=>{if(isPracticing())changePractice();};
practiceMetro.onchange=()=>{practiceMix={...practiceMix,metronome:practiceMetro.value==='on',backingModes:{...practiceMix.backingModes,metronome:practiceMetro.value==='on'?'normal':'mute'}};if(player?.setVolumes)player.setVolumes();syncMixer();syncPicker();};
function changedSelection(){viewState?.reset();viewParts=null;rememberSelection();const anchor=Number(host.dataset.from)||1;page=Math.floor((anchor-1)/barCount());draw();}
const editor=el('section');editor.className='bb-editor';editor.hidden=true;const editorTitle=el('h3','Rediger viste stemmer',editor);el('p','Ret ABC-noder, pauser, rytmer og buer for de valgte stemmer. Feltet indeholder alle 68 takter; forhåndsvisningen viser den side, du åbnede. Bevar overskrifter, formmærker, dynamik, becifringer og udførelsestegn. Brug Kontroller og vis før Gem.',editor);const code=el('textarea','',editor);code.setAttribute('aria-label','ABC for de valgte stemmer');code.spellcheck=false;const editorTools=el('div','',editor);editorTools.className='bb-tools';const previewButton=el('button','Kontroller og vis',editorTools),saveEdit=el('button','Gem rettelser i partituret',editorTools),cancelEdit=el('button','Annuller',editorTools),draftDownload=el('button','Hent ABC-kladde',editorTools),editStatus=el('p','',editor),editPreview=el('div','',editor);editStatus.setAttribute('aria-live','polite');let editConfig=null,editBaseline='',draftResult=null;
const revisionTools=el('div');revisionTools.className='bb-tools';const undoEdit=el('button','Fortryd seneste rettelse',revisionTools),exportEdits=el('button','Hent rettelser som fil',revisionTools),importEdits=el('button','Indlæs rettelser',revisionTools),editFile=el('input','',revisionTools);editFile.type='file';editFile.accept='.json';editFile.hidden=true;const revisionInfo=el('p');revisionInfo.className='bb-meta';
function downloadText(text,name,type='text/plain'){const url=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'})),a=el('a');a.href=url;a.download=name;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function checkEdit(){draftResult=D.update(A,E,score,editConfig,code.value,editBaseline);editPreview.replaceChildren();A.renderAbc(editPreview,E.generate(draftResult.score,editConfig),{responsive:'resize',staffwidth:1100});editStatus.textContent=draftResult.changes.length+' ændrede stemmetakter. Forhåndsvisning · takt '+editConfig.from+'–'+editConfig.to+'.';saveEdit.disabled=false;return draftResult;}
editButton.onclick=()=>{halt();editConfig=config();editBaseline=E.generate(score,{...editConfig,from:1,to:68,cPasses:1,barsPerLine:1,editing:true});code.value=editBaseline;editorTitle.textContent='Rediger: '+selectedParts().map(p=>p.name).join(' · ');editor.hidden=false;saveEdit.disabled=true;editStatus.textContent='Kladde — ændringer er ikke gemt.';editPreview.replaceChildren();draftResult=null;code.focus();const start=code.value.indexOf('% Takt '+editConfig.from+'\n');if(start>=0){code.setSelectionRange(start,start);code.scrollTop=code.value.slice(0,start).split('\n').length*21;}editor.scrollIntoView({block:'start'});};
code.oninput=()=>{saveEdit.disabled=true;draftResult=null;editStatus.textContent='Kladde ændret — tryk Kontroller og vis.';};previewButton.onclick=()=>{try{checkEdit();}catch(e){saveEdit.disabled=true;editStatus.textContent=e.message;editPreview.replaceChildren();}};
function commit(next){const check=new A.test.Parse();check.parse(E.generate(next,{mode:'written'}));if((check.getWarnings()||[]).length)throw Error('Rettelserne kunne ikke gengives sikkert.');const patch=D.patch(original,next);store.save(patch);undoScore=score;score=next;editor.hidden=true;draw();}
saveEdit.onclick=()=>{try{const result=checkEdit();commit(result.score);status.textContent='Gemt: '+result.changes.length+' ændrede stemmetakter. Alle visninger og afspilning bruger rettelserne.';}catch(e){editStatus.textContent='Ikke gemt: '+e.message;}};cancelEdit.onclick=()=>{editor.hidden=true;draftResult=null;};draftDownload.onclick=()=>downloadText(code.value,'san-francisco-nodekladde.abc');
undoEdit.onclick=()=>{if(!undoScore)return;try{const previous=undoScore;store.save(D.patch(original,previous));score=previous;undoScore=null;editor.hidden=true;draw();status.textContent='Seneste rettelse er fortrudt.';}catch(e){status.textContent='Kunne ikke fortryde: '+e.message;}};
exportEdits.onclick=()=>downloadText(JSON.stringify(D.patch(original,score),null,2),'san-francisco-rettelser.json','application/json');importEdits.onclick=()=>editFile.click();editFile.onchange=async()=>{try{if(editFile.files[0]){commit(D.restore(original,JSON.parse(await editFile.files[0].text())));status.textContent='Rettelser indlæst og gemt.';}}catch(e){status.textContent='Kunne ikke indlæse rettelser: '+e.message;}editFile.value='';};
const playbackBar=el('div');playbackBar.className='bb-tools bb-playback';
const playArea=choice('Afspilningsområde',[['page','Denne nodeside'],['range','Vælg taktinterval'],['intro','Intro · takt 1–4'],['A','A · takt 5–20'],['B','B · takt 21–36'],['C','C · takt 37–52'],['D','D · takt 53–68'],['all','Hele arrangementet · takt 1–68']],playbackBar);
playArea.value=E.playbackDefaults.playArea;
function barInput(label,value){const l=el('label',label,playbackBar),input=el('input','',l);input.type='number';input.min='1';input.max='68';input.step='1';input.value=String(value);input.setAttribute('aria-label',label);return input;}
const playFrom=barInput('Fra takt',1),playTo=barInput('Til og med takt',68),play=el('button','Afspil denne side',playbackBar),stop=el('button','Stop',playbackBar);
const performanceInfo=el('div');performanceInfo.className='bb-meta';performanceInfo.setAttribute('aria-live','polite');
el('div','Afspilningsområdet er uafhængigt af nodesiden og bruger de valgte stemmer, rytmegruppe og stil.').className='bb-meta';
el('div','C-partitur: Tenorsax vises med G-nøgle og 8 under; baritonsax med F-nøgle. Bas og guitar har også 8 under nøglen. 8 betyder, at klangen ligger en oktav under nodeplaceringen. Øvrige blæsere vises direkte klingende.').className='bb-meta';el('div','Form: Intro 1–4 · A 5–20 · B 21–36 · C 37–52 · D 53–68').className='bb-meta';el('div','Dynamik: trykte styrkegrader og crescendi er med. Afspilning bruger relative styrker; fp falder fra forte til piano, og crescendi ændrer også holdte toner.').className='bb-meta';const status=el('div');status.className='bb-meta';status.setAttribute('role','status');
const notationBadges=el('div');notationBadges.className='huwabc-notation-badges';notationBadges.hidden=true;notationBadges.setAttribute('aria-label','Viste stemmers nodeindstillinger');
function syncNotationBadges(){
 const active=PartNotation?.indicators?.(selectedParts(),partNotation)||[];
 notationBadges.textContent='';
 active.forEach(info=>{const badge=el('span',info.label,notationBadges);badge.className='huwabc-notation-badge';badge.dataset.part=info.key;});
 notationBadges.hidden=!active.length;
}
const notes=el('div');notes.className='bb-notes';const audioEl=el('div');audioEl.className='bb-audio';audioEl.style.display='none';el('h3','Becifringer og pedalbas · klaver · klingende');const harmony=el('div');harmony.className='bb-harmony';
function halt(){armedPosition=null;pendingChord=null;clearCursor();host.dataset.audioState='stopped';if(mixer&&!mixer.isVideoPlaying()){mixer.updatePreparing(false);mixer.updatePlayback(false);}if(drone){drone.stop();host.dataset.dronePlaying='false';}audioGeneration++;if(player){try{player.stop();}catch(e){}player=null;}play.disabled=false;}
function clearCursor(){if(cursorFrame)cancelAnimationFrame(cursorFrame);cursorFrame=0;cursorPlayback=null;for(const n of highlighted)n.classList.remove('bb-playing-note');highlighted=[];if(cursorLine)cursorLine.remove();cursorLine=null;lastCursorKey='';delete host.dataset.playingMeasure;delete host.dataset.playingBeat;delete host.dataset.playingPass;}
function barGeometry(tune,events=visualEvents){const result=[];for(const group of tune.engraver.staffgroups){let edge=group.startx||0,firstNote=Infinity;for(const voice of group.voices){for(const child of voice.children){if(child.abcelem?.el_type==='note'){firstNote=Math.min(firstNote,child.x);break;}if(child.abcelem?.el_type!=='bar')edge=Math.max(edge,child.x+(child.w||0));}}let left=Math.min(firstNote,edge+10);for(const child of group.voices[0].children){if(child.abcelem?.el_type!=='bar')continue;const index=result.length,event=events.find(e=>e.measureNumber===index)||events[0];result.push({left,right:Math.max(left+1,child.x),top:event?.top||0,height:event?.height||100,line:event?.line||0});left=child.x;}}return result;}
// Keep a chosen vertical position across single-system pages. Long pages must
// reveal the next musical system even after a manual scroll.
let followSuspended=false,manuallyTurned=false;
function followChoicesOpen(){return !!host.querySelector('.huwabc-ensemble-options[open]');}
function suspendFollowing(){if(host.dataset.audioState==='playing')followSuspended=true;}
function resumeFollowing(){followSuspended=false;manuallyTurned=false;if(cursorPlayback)cursorPlayback.system=null;}
function autoScrollCursor(rect,multiSystem){if(pageView==='flow')return;if(!multiSystem&&(followSuspended||followChoicesOpen()))return;const bounds=desk?host.getBoundingClientRect():{top:0,bottom:window.innerHeight};if(rect.top<bounds.top+65||rect.top>bounds.bottom-120){if(desk)host.scrollTop+=rect.top-bounds.top-65;else window.scrollTo({top:window.scrollY+rect.top-65,behavior:'instant'});}}
function manualScroll(e){if(e.target?.closest?.('.huwabc-mini-mixer'))return;if(desk&&!host.contains(e.target))return;suspendFollowing();}
function manualKeys(e){if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key)&&!e.target?.closest?.('input,textarea,select,button,[contenteditable=true]'))manualScroll(e);}
window.addEventListener('wheel',manualScroll,{passive:true,capture:true});window.addEventListener('touchmove',manualScroll,{passive:true,capture:true});window.addEventListener('keydown',manualKeys,true);
function manualPointer(e){const n=e.target;if(n===document.documentElement||n===document.body||n===host){const r=n.getBoundingClientRect();if(e.clientX>=r.right-20||e.clientY>=r.bottom-20)manualScroll(e);}}
window.addEventListener('pointerdown',manualPointer,true);
function disposeFollowing(){window.removeEventListener('wheel',manualScroll,true);window.removeEventListener('touchmove',manualScroll,true);window.removeEventListener('keydown',manualKeys,true);window.removeEventListener('pointerdown',manualPointer,true);}

let pendingChord=null,armedPosition=null;
const notePositions=new WeakMap();
function chordElapsed(plan,chord,pass){
 let elapsed=0,first=null;
 for(const span of plan){const length=span.to-span.from+1;if(chord.measure>=span.from&&chord.measure<=span.to){const at=(elapsed+chord.time-(span.from-1))*240/score.tempo;if(first===null)first=at;if(span.pass===pass)return at;}elapsed+=length;}
 return first;
}
function showChord(chord){
 page=Math.floor((chord.measure-1)/barCount());draw(true);resumeFollowing();
 const g=visualBars[chord.measure-renderedFrom],svg=g?.svg||notes.querySelector('svg');
 if(g&&svg){const r=svg.getBoundingClientRect(),scale=r.width/svg.viewBox.baseVal.width,top=r.top+g.top*scale;if(pageView==='flow')notes.scrollLeft=Math.max(0,(g.left+(g.right-g.left)*(chord.time%1))*scale-notes.clientWidth*.35);if(desk)host.scrollTop+=top-host.getBoundingClientRect().top-80;else window.scrollTo({top:window.scrollY+top-80,behavior:'instant'});}
 if(mixer)mixer.updateEvent({musicalTime:chord.time});
 host.dataset.selectedChordMeasure=chord.measure;host.dataset.selectedChordTime=chord.time;
}
function jumpToChord(chord){
 if(!Number.isFinite(chord.time)||chord.measure<1||chord.measure>68)return;
 armedPosition=null;
 const wasPlaying=['playing','loading'].includes(host.dataset.audioState),pass=Number(host.dataset.playingPass)||1;
 showChord(chord);
 if(player?.seekChord(chord,pass)){pendingChord=null;return;}
 // A click outside the selected playback excerpt starts a new excerpt at that
 // beat and continues through the arrangement; the range control reflects it.
 const c=playbackConfig();if(chord.measure<c.from||chord.measure>c.to){playArea.value='all';refreshPlayback();compactPlayLabel();}
 if(wasPlaying)startPlayback(chord);else{if(player)halt();pendingChord=chord;status.textContent='Klar fra takt '+chord.measure+' · slag '+(1+(chord.time%1)*4);}
}

function scoreClicked(event){
 // A double-click may begin at an already cued position. Its first click starts.
 if(event.detail===2&&!armedPosition)return;
 const svg=event.target.closest('svg');
 if(!svg||!playParts().length)return;
 let position=notePositions.get(event.target.closest('.abcjs-note,.abcjs-rest'));
 if(!position){
  const matrix=svg.getScreenCTM();if(!matrix)return;
  const point=svg.createSVGPoint();point.x=event.clientX;point.y=event.clientY;
  const {x,y}=point.matrixTransform(matrix.inverse());
  const index=visualBars.findIndex(g=>g.svg===svg&&x>=g.left&&x<=g.right&&y>=g.top&&y<=g.top+g.height);
  if(index<0)return;
  position={measure:renderedFrom+index,time:renderedFrom+index-1};
 }
 const selected={...position,pass:Number(host.dataset.playingPass)||1};
 if(armedPosition&&Math.abs(armedPosition.time-position.time)<1e-8){
  armedPosition=null;resumeFollowing();
  if(!mixer)ensureMixer();
  if(!player?.seekChord(selected,selected.pass,true))startPlayback(selected);
 }else cuePosition(selected);
}
function cuePosition(position){
 let range;
 try{range=playbackConfig();}catch(e){status.textContent=e.message;return;}
 if(mixer?.element.querySelector('[role=tab][id$="-youtube"][aria-selected=true]')){
  mixer.stopVideo();mixer.selectTab('voices');
 }
 if(player)player.pause();
 if(position.measure<range.from||position.measure>range.to){
  playArea.value='all';refreshPlayback();compactPlayLabel();range=playbackConfig();
 }
 const spans=E.performancePlan(range.from,range.to,range.cPasses).filter(span=>position.measure>=span.from&&position.measure<=span.to);
 const pass=(spans.find(span=>span.pass===position.pass)||spans[0])?.pass||1;
 position={...position,pass};
 if(!player?.seekChord(position,pass)){
  halt();pendingChord=position;
 }
 resumeFollowing();displayCursor(position.time,pass);
 armedPosition=position;
 status.textContent='Klar fra takt '+position.measure+' · slag '+(1+(position.time%1)*4);
 compactPlayLabel();
}
function selectPage(){
 const target=Number(nav.value),pass=Number(host.dataset.playingPass)||1;
 if(player)player.pause();
 page=target;draw(true);
 const measure=config().from;
 cuePosition({measure,time:measure-1,pass});
}

function followCursor(){
 const cp=cursorPlayback;if(!cp)return;
 paintCursor(cp,Math.max(cp.minimumElapsed||0,cp.ctx.currentTime-cp.when));
 cursorFrame=requestAnimationFrame(followCursor);
}
function paintCursor(cp,elapsed){const secPerBar=240/score.tempo;let passed=0,segment=cp.plan[cp.plan.length-1],within=0;
 for(const span of cp.plan){const length=(span.to-span.from+1)*secPerBar;if(elapsed<passed+length){segment=span;within=elapsed-passed;break;}passed+=length;within=(segment.to-segment.from+1)*secPerBar-.001;}
 // A division back from seconds can put an exact downbeat just below its bar.
 const sourcePosition=Math.min(segment.to-.000001,Math.round((segment.from-1+within/secPerBar)*1e9)/1e9);
 displayCursor(sourcePosition,segment.pass||1,cp);
 status.textContent='Afspiller · takt '+host.dataset.playingMeasure+' · slag '+(Math.floor((sourcePosition%1)*4)+1)+(segment.section?' · C, gang '+segment.pass+'/'+cp.c.cPasses:'')+' · '+cp.parts+' stemmer';
}
function displayCursor(time,pass,cp){
 const measure=Math.floor(time)+1,fraction=time%1,c=config();
 if(measure>=c.from&&measure<=c.to)manuallyTurned=false;
 else if(!manuallyTurned){page=Math.floor((measure-1)/barCount());draw(true);}
 const geometry=visualBars[measure-renderedFrom];
 if(geometry){
  const milliseconds=(time-(renderedFrom-1))*240000/score.tempo;
  let event=visualEvents[0];
  for(const e of visualEvents){if(e.milliseconds>milliseconds+.5)break;event=e;}
  if(event){
   const key=renderedFrom+':'+event.milliseconds+':'+pass;
   if(key!==lastCursorKey){
    for(const n of highlighted)n.classList.remove('bb-playing-note');
    highlighted=(event.elements||[]).flat().filter(n=>n?.classList);
    for(const n of highlighted)n.classList.add('bb-playing-note');
    lastCursorKey=key;
   }
  }
  if(!cursorLine||cursorLine.ownerSVGElement!==geometry.svg){
   cursorLine?.remove();cursorLine=d.createElementNS('http://www.w3.org/2000/svg','line');
   cursorLine.setAttribute('class','bb-cursor');geometry.svg.appendChild(cursorLine);
  }
  const anchors=geometry.anchors;
  const next=anchors.findIndex(a=>a.fraction>fraction);
  const left=anchors[Math.max(0,next-1)],right=anchors[next]||anchors[anchors.length-1];
  const x=left.x+(right.x-left.x)*(fraction-left.fraction)/(right.fraction-left.fraction);
  cursorLine.setAttribute('x1',x);cursorLine.setAttribute('x2',x);
  cursorLine.setAttribute('y1',geometry.top);cursorLine.setAttribute('y2',geometry.top+geometry.height);
  cursorLine.dataset.measure=measure;cursorLine.dataset.fraction=fraction;
  const system=renderedFrom+':'+geometry.line;
  if(cp&&cp.system!==system){cp.system=system;autoScrollCursor(cursorLine.getBoundingClientRect(),geometry.systemCount>1);}
 }else{
  for(const n of highlighted)n.classList.remove('bb-playing-note');
  highlighted=[];cursorLine?.remove();cursorLine=null;lastCursorKey='';
 }
 panHorizontal();mixer?.updateEvent({musicalTime:time});
 host.dataset.playingMeasure=measure;host.dataset.playingBeat=(fraction*4).toFixed(3);host.dataset.playingPass=pass;
}
function harmonySource(){const out=['X:1','T:Becifringer — klingende','M:4/4','L:1/4','Q:1/4='+score.tempo,'K:C'];let previous='';for(const m of score.parts.find(p=>p.id==='PNO').measures){const cs=m.chords.map(c=>({...c}));if(!cs.length||cs[0].beat>0)cs.unshift({beat:0,name:previous});const tokens=[];for(let i=0;i<cs.length;i++){const c=cs[i],duration=(cs[i+1]?.beat??4)-c.beat,n=duration===1?'':duration===.5?'/':Number.isInteger(duration)?String(duration):String(duration*2)+'/2';tokens.push((c.name?'"'+c.name+'"':'')+'z'+n);if(c.name)previous=c.name;}out.push(tokens.join(' ')+' |');}return out.join('\n');}
function defaultVoice(id){return {volume:E.playbackDefaults.volumes[id]??100,mode:'normal',instrument:'inherit'};}
function getMixConfig(){const ps=playParts(),voiceSettings={};ps.forEach((p,i)=>voiceSettings[i]=activeLevels()[p.id]||defaultVoice(p.id));const bass=ps.findIndex(p=>p.id==='BASS');return M.accompaniment.clean({enabled:style.value==='swing',style:'swing',bass:'off',chords:'jazzcomp',drums:'swing',bassVolume:100,chordVolume:100,drumVolume:100,melodyVolume:100,metronomeVolume:60,reverb:E.playbackDefaults.reverb,...activeMix(),enabled:style.value==='swing',voiceSettings,bassSource:bass<0?'none':'voice:'+bass});}
function mixGain(part,layer){const c=getMixConfig();if(layer==='metronome')return M.accompaniment.channelGain('metronomeVolume',c);const index=playParts().findIndex(p=>p.id===part.id),v=c.voiceSettings[index]||{volume:100,mode:'normal'};if(layer==='written')return M.accompaniment.channelGain('voice:'+index,c);const channel=part.id==='DR'?'drums':'chords',key=part.id==='DR'?'drumVolume':'chordVolume',mode=c.backingModes[channel];if(!c.enabled||v.mode==='mute'||mode==='mute'||M.accompaniment.activeSolo(c)&&v.mode!=='solo'&&mode!=='solo')return 0;return v.volume/100*c[key]/100;}
function syncDrone(manual){if(!M)return;if(!drone)drone=M.accompaniment.createDrone(getMixConfig,harmonySource);if((host.dataset.audioState==='playing'||manual||drone.isPlaying())&&getMixConfig().droneEnabled)drone.start();else drone.stop();drone.configure();host.dataset.dronePlaying=String(drone.isPlaying());}
function applyMixer(next,persist){const wasDroneEnabled=getMixConfig().droneEnabled,levels=activeLevels();mixerIds.forEach((id,i)=>levels[id]={...(next.voiceSettings[i]||{volume:100,mode:'normal'})});const nextConfig={...next};delete nextConfig.voiceSettings;if(isPracticing())practiceMix=nextConfig;else mixerConfig=nextConfig;style.value=next.enabled?'swing':'written';host.dataset.style=style.value;if(player){player.setVolumes();player.refreshInstruments();}syncDrone(next.droneEnabled&&!wasDroneEnabled);if(persist&&!isPracticing())mixerWiki.addTiddler({title:mixerSettingsTitle,type:'application/json',text:JSON.stringify({config:mixerConfig,voices:voiceLevels})});labelMixerVoices();syncPicker();}
function mixerPart(voice){return score.parts.find(part=>part.id===mixerIds[voice.index]);}
function inheritedProgram(part,config){
 // The melody override belongs to the written voices. A backing bass or
 // chord sound belongs only to independent accompaniment tracks.
 return part.id!=='BASS'&&part.program!==128&&Number.isInteger(config.melodyInstrument)?config.melodyInstrument:part.program;
}
function labelMixerVoices(){
 if(!mixer)return;
 const parts=playParts();
 for(const row of mixer.element.querySelectorAll('[data-voice-index]')){
  const part=parts[Number(row.dataset.voiceIndex)];
  if(!part)continue;
  row.dataset.part=part.id;
  row.querySelector('input[type=range]')?.setAttribute('aria-label',part.name+' · lydstyrke');
 }
}
function syncMixer(){if(!mixer)return;mixerIds=playParts().map(p=>p.id);if(!mixerIds.length&&!viewState){mixer.hide();return;}mixer.update(getMixConfig(),E.generate(score,{selection:mixerIds,mode:'concert',from:1,to:68}));labelMixerVoices();}
function ensureMixer(){if(mixer){syncMixer();return mixer;}if(!mixerWiki.getTiddler(mixerTitle))mixerWiki.addTiddler({title:mixerTitle,text:''});const clip=M.video(mixerWiki,mixerTitle);if(!clip.id&&E.playbackDefaults.youtube?.url){const t=mixerWiki.getTiddler(clip.workTitle),ref=E.playbackDefaults.youtube;mixerWiki.addTiddler({...t.fields,'repertoire-youtube':ref.url,'repertoire-youtube-title':ref.title,'repertoire-youtube-match':'provisional','repertoire-youtube-note':ref.note});}mixerIds=playParts().map(p=>p.id);mixer=M.mount({getScoreView:viewState?mixerScoreView:undefined,cycleScoreView:viewState?cycleScoreView:undefined,getInstrumentViews:PartNotation?instrumentViews:undefined,onInstrumentViewChange:PartNotation?changeInstrumentView:undefined,onEditScore:storage?.onEditScore,voiceLabel:voice=>mixerPart(voice)?.name||voice.name,voiceProgram:voice=>mixerPart(voice)?.program??voice.program,voiceProgramForMix:(voice,config)=>inheritedProgram(mixerPart(voice)||voice,config),groupingSource:storage?.grouping?.source,host,ABC:A,wiki:mixerWiki,title:mixerTitle,source:E.generate(score,{selection:mixerIds,mode:'concert',from:1,to:68}),getChordSource:harmonySource,getChordChart:()=>E.harmonyChart(score),onChordNavigate:jumpToChord,initiallyVisible:false,initialFloating:!storage?.sidebarMixer,sidebarMixer:!!storage?.sidebarMixer,anchor:play,getConfig:getMixConfig,onPreview:c=>applyMixer(c,false),onChange:c=>applyMixer(c,true),onTransportState:(playing,video)=>{if(storage?.compact)play.textContent=playing?'Pause':'Afspil';if(video&&playing&&storage?.beforePlay)storage.beforePlay();play.setAttribute('aria-pressed',String(playing));play.title=(playing?'Pause':'Afspil')+(video?' · YouTube':'');},getPlaying:()=>host.dataset.audioState==='playing',getPreparing:()=>host.dataset.audioState==='loading',onStopPlayback:()=>{halt();status.textContent='Afspilning stoppet.';},onTogglePlayback:()=>{
 if(player){
  if(player.paused&&host.dataset.audioState!=='loading')player.resume();else player.pause();
 }else if(host.dataset.audioState==='loading')halt();else startPlayback();
}});const info=el('p','Akkompagnement følger de valgte rytmestemmer. Bas er altid den skrevne basstemme. Akkorder og pedalbasanvisninger følger klaverstemmen. YouTube er en selvstændig optagelse uden Music Minus One og følger ikke partiturets taktvalg eller cursor.',mixer.element);info.style.cssText='font-size:11px;padding:4px 10px;margin:0';if(storage?.compact)info.remove();labelMixerVoices();return mixer;}
function config(){const n=barCount(),chosen=selectedParts(),withRhythm=chosen.some(p=>p.section!=='rhythm')&&chosen.some(p=>p.section==='rhythm');return {selection:chosen.map(p=>p.id),withRhythm,cPasses:Number(cPasses.value),mode:mode.value,from:page*n+1,to:Math.min(68,(page+1)*n),barsPerLine:Math.min(barsPerPage(),barsPerSystem)};}
function fileAction(kind,printContext){
 if(!storage?.fileAction)return false;
 if(!selectedParts().length){
  if(kind!=='print')return false;
  host.ownerDocument.defaultView.alert('Ingen synlige stemmer i '+mixerTitle+'.');
  return true;
 }
 const c=config();
 const exportConfig={...c,from:1,to:68},source=kind==='print'||kind==='abc'?displaySource(exportConfig):E.generate(score,exportConfig);
 storage.fileAction(kind,source,{...getMixConfig(),printContext,notationMode:c.mode,notationDescription:PartNotation?.description(selectedParts(),partNotation)||'',printLinesPerPage:Math.ceil(barsPerPage()/c.barsPerLine),voiceSettings:Object.fromEntries(selectedParts().map((p,i)=>[i,activeLevels()[p.id]||defaultVoice(p.id)]))},score,selectedParts().map(p=>p.id));
 return true;
}
function playbackConfig(){const c={...config(),selection:playParts().map(p=>p.id)},ranges={intro:[1,4],A:[5,20],B:[21,36],C:[37,52],D:[53,68],all:[1,68]};let r=playArea.value==='range'?[Number(playFrom.value),Number(playTo.value)]:ranges[playArea.value];if(!r)return c;
 if(!Number.isInteger(r[0])||!Number.isInteger(r[1])||r[0]<1||r[1]>68||r[0]>r[1])throw Error('Vælg hele taktnumre fra 1 til 68. Fra takt skal være før eller lig med slutningen.');return {...c,from:r[0],to:r[1]};}
function refreshPlayback(){const custom=playArea.value==='range';playFrom.parentElement.hidden=!custom;playTo.parentElement.hidden=!custom;playFrom.disabled=!custom;playTo.disabled=!custom;
 try{const c=playbackConfig();if(!playParts().length)throw Error('Vælg mindst én stemme til afspilning.');play.disabled=false;playFrom.setCustomValidity('');playTo.setCustomValidity('');host.dataset.playbackFrom=c.from;host.dataset.playbackTo=c.to;const plan=E.performancePlan(c.from,c.to,c.cPasses);host._bbPerformancePlan=plan;host.dataset.cPasses=c.cPasses;host.dataset.performedBars=plan.reduce((sum,s)=>sum+s.to-s.from+1,0);performanceInfo.textContent='Spilleforløb: '+plan.map(s=>'takt '+s.from+'–'+s.to+(s.section?' (C, gang '+s.pass+'/'+c.cPasses+')':'')).join(' → ')+' · '+host.dataset.performedBars+' takter i alt.';play.textContent=playArea.value==='page'?'Afspil denne side':playArea.value==='all'?'Afspil hele arrangementet':'Afspil takt '+c.from+'–'+c.to;}
 catch(e){play.disabled=true;play.textContent='Vælg gyldigt taktinterval';playTo.setCustomValidity(e.message);delete host.dataset.playbackFrom;delete host.dataset.playbackTo;delete host.dataset.performedBars;host._bbPerformancePlan=[];performanceInfo.textContent='';status.textContent=e.message;}}
function compactPlayLabel(){if(storage?.compact){play.title=play.textContent;play.textContent=host.dataset.audioState==='playing'?'Pause':'Afspil';}}
function changePlayback(){halt();refreshPlayback();compactPlayLabel();if(!play.disabled){const c=playbackConfig();status.textContent='Klar til afspilning · takt '+c.from+'–'+c.to+' · '+E.select(score,c.selection).length+' stemmer';}}
playArea.onchange=changePlayback;playFrom.oninput=changePlayback;playTo.oninput=changePlayback;
// A single reader owns both notation modes. Changing layout never recreates audio.
function barsPerPage(){const count=selectedParts().length;return bars.value==='auto'?(count>9?4:count>1?12:16):Number(bars.value);}
function visiblePageCount(){return ['stack','flow'].includes(pageView)?Math.ceil(68/barsPerPage()):Number(pageView);}
function resizePages(){
 const count=['stack','flow'].includes(pageView)?1:visiblePageCount();
 notes.style.display=pageView==='flow'?'block':'grid';notes.classList.toggle('bb-horizontal',pageView==='flow');notes.style.gridTemplateColumns='repeat('+count+',minmax(0,1fr))';notes.style.gap='12px';notes.style.alignItems='start';
 notes.style.maxHeight=pageView==='flow'?Math.max(240,window.innerHeight-180)+'px':'';
 const numericZoom=pageView!=='flow'&&Number(pageZoom)>0;
 notes.style.width=numericZoom?pageZoom+'%':'';
 notes.style.marginInline=numericZoom&&Number(pageZoom)<=100?'auto':'';
 let fit=Infinity;
 const pages=[...notes.querySelectorAll('.bb-reader-page')];
 for(const page of pages){page.style.width=pageView==='flow'?page.dataset.musicWidth+'px':'100%';const svg=page.querySelector('svg');if(svg){const vb=svg.viewBox.baseVal;if(pageView==='flow'){
   // ABCJS percentage padding uses the narrow viewport, not this wide strip.
   // Give its absolute SVG a full-height containing block so every staff exists.
   page.style.paddingBottom='0';page.style.height=(Number(page.dataset.musicWidth)*vb.height/vb.width)+'px';
  }fit=Math.min(fit,(Math.max(240,window.innerHeight-180))*vb.width/vb.height);}}
 for(const page of pages){page.style.maxWidth=pageZoom==='page'&&pageView!=='flow'?fit+'px':'';page.style.justifySelf='center';}
}
function indexPage(tune,from,bars){
 const anchors=bars.map(()=>new Map());
 const parts=(tune.engraver.staffgroups[0]?.voices||[]).map(voice=>score.parts.find(p=>p.name===voice.header||p.id===voice.header));
 for(const group of tune.engraver.staffgroups)for(const voice of group.voices){
  let previous=-1,fraction=0,previousAttack=0;
  for(const child of voice.children){
   if(child.abcelem?.el_type!=='note')continue;
   const index=child.counters?.measureTotal;
   if(!bars[index])continue;
   if(index!==previous){fraction=0;previousAttack=0;previous=index;}
   const measure=from+index;
   let onset=fraction;
   // Harmony between comping slashes is printed on a zero-duration ABC spacer.
   // Its beat comes from the part, independent of the spacer's engraving slot.
   if(child.abcelem.rest?.type==='spacer'&&child.abcelem.chord?.some(label=>label.position==='default')){
    const chords=parts[child.counters.voice]?.measures.find(m=>m.number===measure)?.chords||[];
    const anticipated=chords.find(c=>c.beat>previousAttack*4&&c.beat<fraction*4);
    if(anticipated){onset=anticipated.beat/4;previousAttack=onset;}
   }
   const position={measure,time:measure-1+onset};
   for(const element of child.elemset||[])notePositions.set(element,position);
   // Whole-measure rests may be engraved in the middle of a bar.
   if(!child.abcelem.rest&&fraction<1&&!anchors[index].has(fraction))anchors[index].set(fraction,child.x);
   if(child.duration>0)previousAttack=fraction;
   fraction+=child.duration;
  }
 }
 bars.forEach((bar,index)=>{
  const values=anchors[index];
  if(!values.has(0))values.set(0,bar.left);
  values.set(1,bar.right);
  bar.anchors=Array.from(values,([fraction,x])=>({fraction,x})).sort((a,b)=>a.fraction-b.fraction);
 });
}
function renderPages(c){
 visualEvents=[];visualBars=[];let firstTune=null;const source=displaySource(c),n=pageView==='flow'?68:barsPerPage();
 for(let from=c.from,index=0;from<=c.to;from+=n,index++){
  const page=el('div','',notes);page.className='bb-reader-page';page.dataset.from=from;page.dataset.to=Math.min(c.to,from+n-1);
  const part={...c,from,to:Number(page.dataset.to),fixedBars:pageView==='flow',barsPerLine:pageView==='flow'?68:Math.min(n,barsPerSystem)};
  const musicWidth=pageView==='flow'?Math.max(1100,notes.clientWidth)*17:1100;page.dataset.musicWidth=musicWidth;
  const tune=M.layout.render(A,page,displaySource(part),{staffwidth:musicWidth,shortNames:from>1?selectedParts().map(p=>p.id):null});tune.setTiming(score.tempo,0);
  const offset=(from-c.from)*240000/score.tempo;
  const localEvents=(tune.noteTimings||[]).filter(e=>e.type==='event');
  visualEvents.push(...localEvents.map(e=>({...e,milliseconds:e.milliseconds+offset})));
  const pageBars=barGeometry(tune,localEvents);indexPage(tune,from,pageBars);
  visualBars.push(...pageBars.map(g=>({...g,systemCount:tune.engraver.staffgroups.length,line:g.line+index*1000,svg:page.querySelector('svg')})));if(!firstTune)firstTune=tune;
 }
 resizePages();return {source,tune:firstTune};
}

function panHorizontal(){
 if(pageView!=='flow'||!cursorLine)return;
 const cursor=cursorLine.getBoundingClientRect(),viewport=notes.getBoundingClientRect();
 const left=notes.scrollLeft+cursor.left-viewport.left-notes.clientWidth*.35;
 notes.scrollLeft=Math.max(0,Math.min(notes.scrollWidth-notes.clientWidth,left));
}

let edgeTurns=null,scrollFrame=0,readingKey='';
function readingInfo(){
 const count=Math.ceil(68/barsPerPage());
 if(pageView==='flow'){
  const width=Math.max(1,notes.clientWidth),end=Math.max(0,notes.scrollWidth-width);
  // The last screenful may overlap its predecessor.
  const last=Math.ceil(end/width),current=notes.scrollLeft>=end-2?last:Math.floor((notes.scrollLeft+2)/width);
  return {page:current+1,count:last+1,shown:1,mode:'flow'};
 }
 if(pageView==='stack'){
  const top=(desk?host.getBoundingClientRect().top:0)+12;
  const sheets=Array.from(notes.children);
  let current=0;
  for(let i=1;i<sheets.length&&sheets[i].getBoundingClientRect().top<=top;i++)current=i;
  return {page:current+1,count:sheets.length,shown:1,mode:'stack'};
 }
 const shown=visiblePageCount();
 return {page:page*shown+1,count,shown,mode:shown===1?'single':'spread'};
}
function canStep(delta){const info=readingInfo();return info.count>0&&(delta<0?info.page>1:info.page+info.shown-1<info.count);}
function goToPage(index){
 const info=readingInfo();if(!info.count)return false;
 const target=Math.max(0,Math.min(info.count-1,index));suspendFollowing();
 if(pageView==='flow')notes.scrollLeft=target*notes.clientWidth;
 else if(pageView==='stack')notes.children[target]?.scrollIntoView({block:'start',behavior:'instant'});
 else{
  const next=Math.floor(target/info.shown);if(next===page)return true;
  const top=notes.getBoundingClientRect().top,limit=desk?host.getBoundingClientRect().top:0;
  // Leave the chosen sheet in place so the musician can tap a new entry.
  manuallyTurned=host.dataset.audioState==='playing';page=next;draw(manuallyTurned);
  if(top<limit-4)notes.scrollIntoView({block:'start',behavior:'instant'});
 }
 syncReading();return true;
}
function stepPage(delta){
 if(!canStep(delta))return false;
 const info=readingInfo();return goToPage(info.page-1+delta*info.shown);
}
function navigate(delta){return edgeTurns?edgeTurns.turn(delta):stepPage(delta);}
const readingPages={info:readingInfo,element:host,go:goToPage,next:()=>stepPage(1),previous:()=>stepPage(-1),isDesk:()=>desk,setDesk:value=>setDesk(value)};
function syncReading(){
 if(!edgeTurns)return;
 const info=readingInfo(),key=String(info.page),shown=String(info.shown);
 if(host.dataset.activePage!==key)host.dataset.activePage=key;
 if(host.dataset.pagesShown!==shown)host.dataset.pagesShown=shown;
 edgeTurns.refresh();
 const nextKey=[key,shown,info.count,info.mode].join('|');
 if(nextKey!==readingKey){readingKey=nextKey;storage?.bookNavigation?.ready?.();}
}
function readingScrolled(){
 if(scrollFrame||pageView!=='stack'&&pageView!=='flow')return;
 scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;syncReading();});
}
function draw(keepAudio){const heldViewport={y:window.scrollY,top:host.scrollTop,left:notes.scrollLeft};if(keepAudio!==true)halt();syncPicker();const total=Math.ceil(68/barCount());page=Math.max(0,Math.min(page,total-1));const c=config();syncNotationBadges();const patch=D?D.patch(original,score):{changes:[]};revisionInfo.textContent=loadError||(patch.changes.length?patch.changes.length+' brugerrettede stemmetakter — disse rettelser er ikke kildekontrolleret. '+(storage?'Gem også wiki-filen for at bevare rettelserne.':'Rettelser gemmes i denne browsers lokale lager; hent en rettelsesfil som sikkerhedskopi.'):'Ingen brugerrettelser.');undoEdit.disabled=!undoScore;exportEdits.disabled=!patch.changes.length;editButton.disabled=!selectedParts().length;download.disabled=!selectedParts().length;nav.replaceChildren();for(let i=0;i<total;i++){let o=el('option',((i*visiblePageCount()+1)===Math.min(Math.ceil(68/barsPerPage()),(i+1)*visiblePageCount())?String(i*visiblePageCount()+1):(i*visiblePageCount()+1)+'–'+Math.min(Math.ceil(68/barsPerPage()),(i+1)*visiblePageCount()))+' / '+Math.ceil(68/barsPerPage()),nav);o.value=String(i);}nav.value=String(page);prev.disabled=page===0;next.disabled=page===total-1;notes.replaceChildren();harmony.replaceChildren();host.dataset.voices=selectedParts().map(p=>p.id).join(',');host.dataset.from=c.from;host.dataset.to=c.to;if(!selectedParts().length){
 visualEvents=[];visualBars=[];highlighted=[];cursorLine=null;lastCursorKey='';
 status.textContent='Ingen stemmer vises.';refreshPlayback();compactPlayLabel();
 if(keepAudio!==true)syncMixer();syncReading();
 return;
}const {source,tune}=renderPages(c);renderedFrom=c.from;lastCursorKey='';cursorLine=null;host.dataset.from=c.from;host.dataset.to=c.to;host.dataset.voices=E.select(score,c.selection).map(p=>p.id).join(',');host.dataset.mode=c.mode;host.dataset.withRhythm=String(c.withRhythm);host.dataset.style=style.value;status.textContent=(pageView==='flow'?'Rullende linje':(visiblePageCount()>1?'Sider ':'Side ')+nav.options[nav.selectedIndex].textContent)+' · takt '+c.from+'–'+c.to+' · '+E.select(score,c.selection).length+' stemmer';
 const chart=E.harmonyChart(score);for(let m=c.from;m<=c.to;m++){let n=el('div','Takt '+m,harmony);n.className='bb-chord';const cs=chart.measures[m-1].chords;el('div',cs.length?cs.map(v=>v.name+' (slag '+(v.beat+1)+')').join(' · '):'—',n);}
 refreshPlayback();compactPlayLabel();if(keepAudio!==true)syncMixer();if(keepAudio===true){host.scrollTop=heldViewport.top;window.scrollTo({top:heldViewport.y,behavior:'instant'});if(pageView==='flow')notes.scrollLeft=heldViewport.left;}syncReading();return {source,tune};}
form.onchange=()=>{page=Math.floor((Number(form.value)-1)/barCount());draw();};selection.onchange=()=>{baseSelection=selection.value;if(selection.value!=='custom'){const group=namedGroups().find(g=>g.id===selection.value);picked=new Set(group?group.ids:E.select(score,selection.value).map(p=>p.id));if(rhythmOverride!==null)for(const p of E.select(score,'rhythm'))if(rhythmOverride)picked.add(p.id);else picked.delete(p.id);}else picker.open=true;changedSelection();};cPasses.onchange=draw;rhythm.onchange=()=>{if(isPracticing()&&practiceMode.value!=='custom'){practiceRhythm=rhythm.value==='on';changedSelection();return;}rhythmOverride=rhythm.value==='on';for(const p of E.select(score,'rhythm'))if(rhythmOverride)picked.add(p.id);else picked.delete(p.id);changedSelection();};style.onchange=draw;mode.onchange=()=>{rememberSelection();draw();};bars.onchange=()=>{page=0;draw();};nav.onchange=selectPage;prev.onclick=()=>{page--;draw();};next.onclick=()=>{page++;draw();};stop.onclick=()=>{if(mixer)mixer.stopVideo();halt();status.textContent='Afspilning stoppet.';refreshPlayback();compactPlayLabel();};
async function startPlayback(position=pendingChord){resumeFollowing();if(storage?.beforePlay)storage.beforePlay();halt();pendingChord=position;const ticket=audioGeneration;play.disabled=true;host.dataset.audioState='loading';if(mixer)mixer.updatePreparing(true);status.textContent='Indlæser instrumentlyde og dynamik…';try{const c=playbackConfig(),ctx=A.synth.activeAudioContext()||new (window.AudioContext||window.webkitAudioContext)();A.synth.registerAudioContext(ctx);if(position)displayCursor(position.time,position.pass||1);await ctx.resume();if(ticket!==audioGeneration)return;const selected=E.select(score,c.selection),plan=E.performancePlan(c.from,c.to,c.cPasses),secPerBar=240/score.tempo,unique=[...new Map(plan.map(s=>[s.from+':'+s.to,s])).values()],scale=1/Math.sqrt(Math.max(1,selected.length));
 const cleanSource=source=>source.replace(/!(?:slide|mordent|trem3|glissando\(|glissando\))!/g,'').replace(/!(?:ppp|pp|p|mp|mf|f|ff|fff|<\(|<\)|>\(|>\))!/g,'');
 async function render(sequence,fade){const synth=new A.synth.CreateSynth();const loaded=await synth.init({audioContext:ctx,millisecondsPerMeasure:240000/score.tempo,sequence,options:{chordsOff:true,soundFontUrl:'https://paulrosen.github.io/midi-js-soundfonts/FluidR3_GM/',fadeLength:fade}});if(loaded?.error?.length)throw Error('En instrumentlyd kunne ikke indlæses. Prøv igen.');if(ticket!==audioGeneration)return null;await synth.prime();return synth.getAudioBuffer();}
 const metronome={id:'METRO',name:'Metronom',measures:[]};
 const audioParts=[...selected,metronome];
 function programFor(part){
  if(part===metronome)return getMixConfig().metronomeSound;
  // The rhythm section plays its own notated instrument, including swing
  // figures generated from that part's slashes. The metronome is independent.
  const patch=activeLevels()[part.id]?.instrument;
  return Number.isInteger(patch)?patch:patch==='source'?part.program:inheritedProgram(part,activeMix());
 }
 const renderedPrograms=new Map(audioParts.map(part=>[part.id,programFor(part)])),pendingPrograms=new Map();
 async function renderMetronome(sound){
  const sounds=M.accompaniment.metronomeSounds[sound];
  const spans=await Promise.all(unique.map(async span=>{
   const count=span.to-span.from+1,track=[{cmd:'program',channel:9,instrument:128}];
   for(let m=0;m<count;m++)for(let beat=0;beat<4;beat++){
    track.push({cmd:'note',instrument:128,pitch:beat===0?sounds.accent:sounds.beat,start:m+beat/4,duration:.125,volume:beat===0?116:95,gap:0});
   }
   return {...span,buffer:await render({tempo:score.tempo,totalDuration:count,tracks:[track]},35)};
  }));
  return [{part:metronome,layer:'metronome',spans}];
 }
 async function renderPart(part,program){
  if(part===metronome)return renderMetronome(program);
  const layers=['GTR','PNO','DR'].includes(part.id)?['written','generated']:['written'];
  const spans=await Promise.all(unique.map(async span=>{
   const parser=new A.test.Parse();
   parser.parse(cleanSource(E.generate(score,{...c,...span,cPasses:1,selection:part.id,mode:'concert'})));
   const sequence=S.arrange(score,part,parser.getTune().setUpAudio({chordsOff:true}),span.from,span.to);
   if(program!==part.program){
    for(const track of sequence.tracks)for(const event of track){
     if(event.cmd==='program'||event.cmd==='note'){
      event.instrument=program;
      if(event.channel===9)event.channel=0;
     }
    }
   }
   const buffers={};
   for(const layer of layers){
    const seq={...sequence,tracks:sequence.tracks.map(t=>t.filter(e=>e.cmd!=='note'||(layer==='generated'?!!e.huwabcGenerated:!e.huwabcGenerated)))};
    buffers[layer]=await render(seq,part.id==='GTR'&&layer==='generated'?35:200);
   }
   return {...span,buffers};
  }));
  return layers.map(layer=>({part,layer,spans:spans.map(s=>({...s,buffer:s.buffers[layer]}))}));
 }
 const items=(await Promise.all(audioParts.map(part=>renderPart(part,renderedPrograms.get(part.id))))).flat();
 if(ticket!==audioGeneration)return;let sources=[],buses=[],room=null,batch=0,startedAt=0,pausedAt=0;const performedDuration=plan.reduce((sum,s)=>sum+(s.to-s.from+1)*secPerBar,0);
 function kill(){batch++;for(const source of sources){try{source.stop();source.disconnect();source._bbGain.disconnect();}catch(e){}}sources=[];for(const bus of buses)bus.node.disconnect();buses=[];if(room)room.dispose();room=null;}
 function setVolumes(){for(const bus of buses)bus.node.gain.setTargetAtTime(mixGain(bus.part,bus.layer),ctx.currentTime,.015);if(room)room.update(buses.map(b=>b.node),getMixConfig().reverb/100);host._bbMixBuses=buses;host._bbMixState=buses.map(b=>({part:b.part.id,layer:b.layer,value:mixGain(b.part,b.layer)}));}
 function refreshInstruments(){
  for(const part of audioParts){
   const program=programFor(part);
   if(renderedPrograms.get(part.id)===program||pendingPrograms.get(part.id)?.program===program)continue;
   const request={program};
   pendingPrograms.set(part.id,request);
   renderPart(part,program).then(layers=>{
    if(ticket!==audioGeneration||pendingPrograms.get(part.id)!==request||programFor(part)!==program||!player)return;
    for(const layer of layers)items.find(item=>item.part.id===part.id&&item.layer===layer.layer).spans=layer.spans;
    renderedPrograms.set(part.id,program);
    // Other parts keep the same playback clock, including across C-section repeats.
    if(!player.paused){
     const now=Math.max(startedAt+pausedAt,ctx.currentTime),elapsed=now-startedAt;
     if(elapsed<performedDuration)launch(elapsed,now);
    }else finishResume();
   }).catch(error=>{
    if(ticket===audioGeneration&&pendingPrograms.get(part.id)===request&&programFor(part)===program){
     if(player?.paused&&host.dataset.audioState==='loading')player.pause();
     status.textContent='Instrumentlyden kunne ikke skiftes: '+error.message;
    }
   }).finally(()=>{if(pendingPrograms.get(part.id)===request)pendingPrograms.delete(part.id);});
  }
  finishResume();
 }
 function finishResume(){
  if(player?.paused&&host.dataset.audioState==='loading'&&audioParts.every(part=>renderedPrograms.get(part.id)===programFor(part))){
   launch(Math.min(pausedAt,performedDuration-.001));
  }
 }
 function resume(){
  armedPosition=null;resumeFollowing();
  host.dataset.audioState='loading';
  if(mixer)mixer.updatePreparing(true);
  status.textContent='Indlæser instrumentlyde…';
  refreshInstruments();
 }
 function launch(elapsed,when=ctx.currentTime+.08){armedPosition=null;if(cursorFrame)cancelAnimationFrame(cursorFrame);cursorFrame=0;kill();const thisBatch=batch;startedAt=when-elapsed;pausedAt=elapsed;const schedule=new Map();room=M.accompaniment.createRoom(ctx);
  for(const item of items){const bus=ctx.createGain();bus.gain.value=mixGain(item.part,item.layer);bus.connect(ctx.destination);buses.push({part:item.part,layer:item.layer,node:bus});const points=item.layer==='metronome'?[{time:0,value:1,kind:'set'}]:E.dynamics(item.part,score.tempo);let walked=0,segments=[];
   for(let i=0;i<plan.length;i++){const span=plan[i],length=(span.to-span.from+1)*secPerBar,start=walked;walked+=length;if(walked<=elapsed)continue;const buffer=item.spans.find(s=>s.from===span.from&&s.to===span.to)?.buffer;if(!buffer)throw Error('En instrumentlyd mangler.');const skip=Math.max(0,elapsed-start),at=when+Math.max(0,start-elapsed),source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffer;source.connect(gain);source._bbGain=gain;gain.connect(bus);const offset=(span.from-1)*secPerBar+skip;E.scheduleGain(gain.gain,points,offset,at,length-skip,scale*(item.part.id==='GTR'?.5:1));source.start(at,skip);if(i<plan.length-1)source.stop(at+length-skip);sources.push(source);segments.push({...span,offset,when:at,duration:length-skip,bufferDuration:buffer.duration});}
   if(item.layer==='written')schedule.set(item.part.id,{part:item.part.id,points,offset:(c.from-1)*secPerBar,duration:(c.to-c.from+1)*secPerBar,performedDuration,segments,bufferDuration:segments.length===1?segments[0].bufferDuration:undefined,gain:item.part.id==='GTR'?.5:1,style:style.value});
  }
  host._bbAudioSchedule=[...schedule.values()];setVolumes();host.dataset.audioState='playing';player.paused=false;if(mixer){mixer.updatePreparing(false);mixer.updatePlayback(true);}syncDrone();let ended=0;for(const source of sources)source.onended=()=>{ended++;if(ticket===audioGeneration&&batch===thisBatch&&ended===sources.length){host.dataset.audioState='stopped';player=null;clearCursor();if(drone){drone.stop();host.dataset.dronePlaying='false';}if(mixer)mixer.updatePlayback(false);status.textContent='Afspilning færdig · takt '+c.from+'–'+c.to;const oldRoom=room;setTimeout(()=>oldRoom?.dispose(),1500);}};cursorPlayback={ctx,when:startedAt,minimumElapsed:elapsed,plan,c,parts:selected.length,system:null};followCursor();play.disabled=false;
 }
 player={paused:false,setVolumes,refreshInstruments,stop:kill,seekChord:(chord,pass,startPlaying=false)=>{const at=chordElapsed(plan,chord,pass);if(at===null)return false;if(player.paused&&startPlaying){pausedAt=at;displayCursor(chord.time,pass);resume();}else if(player.paused){pausedAt=at;host.dataset.playingMeasure=chord.measure;host.dataset.playingBeat=((chord.time%1)*4).toFixed(3);status.textContent="Pause · takt "+chord.measure;}else launch(at);return true;},pause:()=>{
  if(!player.paused){
   pausedAt=Math.max(pausedAt,ctx.currentTime-startedAt);
   kill();if(cursorFrame)cancelAnimationFrame(cursorFrame);cursorFrame=0;
   if(cursorPlayback)paintCursor(cursorPlayback,pausedAt);
  }
  host.dataset.audioState='paused';player.paused=true;
  if(drone){drone.stop();host.dataset.dronePlaying='false';}
  if(mixer){mixer.updatePreparing(false);mixer.updatePlayback(false);}
  status.textContent='Pause · takt '+(host.dataset.playingMeasure||c.from);
 },resume};const initial=pendingChord?chordElapsed(plan,pendingChord,pendingChord.pass||1):0;pendingChord=null;launch(initial??0);refreshInstruments();
 }catch(err){if(ticket===audioGeneration){halt();status.textContent='Afspilning kunne ikke starte: '+err.message;play.disabled=false;}}}
function openMixer(){const mini=ensureMixer();mini.show({anchor:play,floating:desk||!storage?.sidebarMixer});mini.collapse(false);return mini;}
play.onclick=()=>{const mini=openMixer();mini.collapse(false);if(mini.element.querySelector('.huwabc-mini-mixer-play').disabled){status.textContent='Tilføj et YouTube-link i mixeren for at afspille video.';return;}mini.togglePlayback();};

download.onclick=()=>{const c=config(),blob=new Blob([displaySource(c)],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='san-francisco-'+selection.value+(c.withRhythm?'-med-rytmegruppe':'')+'-'+c.mode+'.abc';a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);};
// Compact controls share the existing play button. A small reveal affordance
// stays available to touch and keyboard users when the row fades out.
function setupToolbar(controls,options,optionsButton){
 const reveal=el('button','⋯');reveal.type='button';reveal.className='bb-reveal-controls';reveal.setAttribute('aria-label','Vis betjening');reveal.title='Vis betjening';reveal.hidden=true;
 let timer=0,selecting=false,keyboard=false;
 function hide(){if(options.open||selecting||keyboard&&controls.contains(d.activeElement))return;controls.classList.add('bb-controls-hidden');controls.setAttribute('aria-hidden','true');controls.inert=true;reveal.hidden=false;}
 function show(){clearTimeout(timer);controls.classList.remove('bb-controls-hidden');controls.removeAttribute('aria-hidden');controls.inert=false;reveal.hidden=true;timer=setTimeout(hide,3000);}
 function closeOptions(focus){options.open=false;optionsButton.setAttribute('aria-expanded','false');if(focus)optionsButton.focus({preventScroll:true});show();}
 optionsButton.onclick=()=>{options.open=!options.open;optionsButton.setAttribute('aria-expanded',String(options.open));show();};
 function outside(e){if(options.open&&!options.contains(e.target)&&!optionsButton.contains(e.target))closeOptions(false);}
 function escape(e){if(e.key==='Escape'&&options.open){e.preventDefault();e.stopImmediatePropagation();closeOptions(true);}}
 reveal.onclick=()=>{show();controls.querySelector('button').focus({preventScroll:true});};
 function nearTop(e){if(e.target===reveal||!host.contains(e.target))return;const r=host.getBoundingClientRect();if(e.clientY>=Math.max(0,r.top)&&e.clientY<Math.max(0,r.top)+48)show();}
 function key(e){if(e.key==='Tab'){keyboard=true;show();}}
 function pointer(e){keyboard=false;if(controls.contains(e.target)){selecting=e.target.tagName==='SELECT';show();}}
 function done(){if(controls.inert)return;selecting=false;show();}
 controls.addEventListener('change',done);controls.addEventListener('focusout',done);controls.addEventListener('focusin',show);
 options.addEventListener('focusin',show);options.addEventListener('change',show);
 d.addEventListener('pointerdown',outside);d.addEventListener('keydown',escape,true);
 host.addEventListener('pointermove',nearTop);host.addEventListener('pointerdown',pointer);host.addEventListener('keydown',key);
 const observer=new MutationObserver(()=>{if(host.dataset.audioState==='playing')show();});observer.observe(host,{attributes:true,attributeFilter:['data-audio-state']});
 show();return ()=>{clearTimeout(timer);observer.disconnect();controls.removeEventListener('change',done);controls.removeEventListener('focusout',done);controls.removeEventListener('focusin',show);options.removeEventListener('focusin',show);options.removeEventListener('change',show);d.removeEventListener('pointerdown',outside);d.removeEventListener('keydown',escape,true);host.removeEventListener('pointermove',nearTop);host.removeEventListener('pointerdown',pointer);host.removeEventListener('keydown',key);reveal.remove();};
}

// Compact normal view: keep music first; move choices into a disclosure.
function compactLayout(){
 host.classList.add('huwabc-ensemble-reader');
 for(const n of [...host.children])if(![css,bar,picker,editor,revisionTools,revisionInfo,playbackBar,performanceInfo,status,notationBadges,notes,audioEl,agreements,questions,practiceBox,harmony].includes(n))n.remove();
 questions.remove();
 const common=storage?.controls?.create(host);
 const toolbar=common?common.toolbar:el('div');toolbar.className='huwabc-ensemble-toolbar';
 const controls=common?common.controls:el('div','',toolbar);controls.className='huwabc-ensemble-controls huwabc-minimal-controls';
 const options=common?common.options:el('details','',toolbar);options.className='huwabc-ensemble-options';
 if(!common){const summary=el('summary','Stemmer og øvning',options);summary.hidden=true;options.id='huwabc-ensemble-options-'+(++mount.panelId);options.setAttribute('role','region');options.setAttribute('aria-label','Stemmer og øvning');}
 const optionsButton=common?common.optionsButton:el('button','⋯');optionsButton.type='button';optionsButton.className='huwabc-ensemble-options-button';optionsButton.title='Stemmer og øvning';optionsButton.setAttribute('aria-label','Stemmer og øvning');optionsButton.setAttribute('aria-controls',options.id);optionsButton.setAttribute('aria-expanded','false');
 const pageTools=common?common.pageTools:el('div');pageTools.className='huwabc-ensemble-pages';
 play.setAttribute("aria-keyshortcuts","Shift+Space");
 controls.append(play);stop.remove();
 const deskButton=el('button','Nodepult',controls);deskButton.type='button';deskButton.setAttribute('aria-keyshortcuts','Shift+N');deskButton.onclick=()=>setDesk(!desk);
 const fullscreen=M.fullscreen({host,onExit:()=>setDesk(false)});let mixerWasFloating=true;
 setDesk=value=>{value=!!value;if(value===desk)return false;desk=value;host.classList.toggle('huwabc-ensemble-desk',desk);deskButton.textContent=desk?'Tilbage':'Nodepult';deskButton.setAttribute('aria-pressed',String(desk));if(desk){mixerWasFloating=mixer?mixer.isFloating():!storage?.sidebarMixer;fullscreen.enter(false);host.scrollTop=0;}else{fullscreen.exit();}if(mixer?.isVisible()){if(desk)mixer.show({anchor:play,floating:true});else if(!mixerWasFloating)mixer.redock();else mixer.show({anchor:play,floating:true});}resizePages();deskButton.focus({preventScroll:true});return true;};
 const deskEscape=e=>{if(desk&&e.key==='Escape'){e.preventDefault();e.stopPropagation();setDesk(false);}};host.addEventListener('keydown',deskEscape,true);
 window.addEventListener('resize',resizePages);
 let disposeToolbar=()=>{};
 closeDesk=()=>{disposeToolbar();window.removeEventListener('resize',resizePages);host.removeEventListener('keydown',deskEscape,true);setDesk(false);fullscreen.destroy();};
 // One score reader and one playback owner, also in desk mode.
 const lineChoice=choice('Takter pr. linje',[['2','2'],['4','4'],['6','6'],['8','8']],controls);lineChoice.value='4';for(const o of lineChoice.options)o.textContent=o.value+' pr. linje';
 lineChoice.onchange=()=>{const from=Number(host.dataset.from)||1;barsPerSystem=Number(lineChoice.value);if(barsPerPage()<barsPerSystem)bars.value=String(barsPerSystem);page=Math.floor((from-1)/barCount());draw(host.dataset.audioState==='playing');};
 controls.append(bars.parentElement);for(const o of bars.options)o.textContent=o.value==='auto'?'Auto · takter pr. side':o.value==='68'?'Alle 68 på én side':o.value+' pr. side';
 bars.title='Antal takter før næste nodeside. Alle 68 giver ét langt, rulleligt nodeark.';
 lineChoice.title='Maksimalt antal takter pr. nodelinje. Nye formdele begynder på en ny linje.';
 const pagesChoice=choice('Visning',[['1','Én side'],['2','To sider'],['3','Tre sider'],['4','Fire sider'],['stack','Sider under hinanden'],['flow','Rullende linje — vandret']],controls);pagesChoice.value=pageView;
 const zoomChoice=choice('Zoom',common?.specs?.zoom||[['width','Tilpas bredde','Fit width'],['page','Hele siden','Fit page']].concat(
  [25,33,50,67,75,80,90,100,125,150,200].map(function(n){return [String(n),n+' %'];})),controls);
 pagesChoice.onchange=()=>{const from=Number(host.dataset.from)||1;pageView=pagesChoice.value;bars.parentElement.hidden=pageView==='flow';lineChoice.parentElement.hidden=pageView==='flow';zoomChoice.parentElement.hidden=pageView==='flow';pageTools.hidden=pageView==='flow';page=Math.floor((from-1)/barCount());draw(host.dataset.audioState==='playing');};
 zoomChoice.onchange=()=>{pageZoom=zoomChoice.value;resizePages();};
 const quick=el('span','',controls);quick.className='huwabc-ensemble-summary';
 const updateQuick=()=>{quick.textContent=(isPracticing()?score.parts.find(part=>part.id===ownPart.value)?.name+' · '+(practiceMode.value==='own'?'egen stemme':'Music Minus One'):selectedParts().length===score.parts.length?'Hele orkestret':selectedParts().length+' stemmer')+' · '+(mode.value==='written'?'skrevet':'C-partitur');};
 host.addEventListener('change',updateQuick);updateQuick();
 const guide=el('div','',options);guide.className='bb-tools';guide.append(selection.parentElement,rhythm.parentElement,mode.parentElement,form.parentElement,customize,editButton,download);
 options.append(practiceBox,picker,playbackBar,agreements,revisionTools,revisionInfo);
 if(storage.grouping)storage.grouping.mount(options);
 // Retain instructions needed to make musical choices, remove provenance prose.
 practiceBox.querySelector('h3')?.remove();const practiceHelp=practiceBox.querySelectorAll('p');if(practiceHelp[1])practiceHelp[1].remove();
 agreements.open=false;for(const p of agreements.querySelectorAll('p'))p.remove();
 const styleTools=el('div','',options);styleTools.className='bb-tools';styleTools.append(style.parentElement);
 const files=el('details','',options);el('summary','Rettelser og filer',files);files.append(revisionTools,revisionInfo);
 if(storage.fileAction){const tools=el('div','',files);tools.className='bb-tools';for(const [kind,label] of [['print','Gem PDF'],['midi','MIDI'],['abc','Hent hele stemmevalget som ABC'],['editor','Åbn nodeeditor'],['cues','Stiknoder og stemmer'],['site','Site-afspiller']]){const button=el('button',label,tools);button.type='button';button.onclick=()=>{try{fileAction(kind);}catch(e){status.textContent='Kunne ikke åbne '+label+': '+e.message;}};}}

 bar.remove();pageTools.append(prev,nav.parentElement,next);
 const harmonyDetails=el('details');harmonyDetails.className='huwabc-ensemble-harmony';el('summary','Becifringer og pedalbas',harmonyDetails);harmonyDetails.append(harmony);
 const quickControls=common?common.quick:el('div','',controls);quickControls.className='huwabc-ensemble-quick';
 if(storage.fileAction){const print=el('button','',controls);print.setAttribute('aria-label','Udskriv');print.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6z"/><path d="M17 11h1"/></svg>';print.type='button';print.className='huwabc-ensemble-print-score';print.onclick=()=>fileAction('print');}
 if(common)common.finish();else{for(const child of [...controls.children])if(child!==quickControls)quickControls.append(child);quickControls.append(pageTools);controls.append(optionsButton);}
 host.append(toolbar,notationBadges,performanceInfo,editor,notes,status,harmonyDetails,audioEl);
 disposeToolbar=common?storage.controls.bind(host,controls,options,optionsButton,storage.bookNavigation):setupToolbar(controls,options,optionsButton);
 mode.onchange=()=>{rememberSelection();draw(host.dataset.audioState==='playing');};bars.onchange=()=>{const from=Number(host.dataset.from)||1;page=Math.floor((from-1)/barCount());draw(host.dataset.audioState==='playing');};form.onchange=()=>{suspendFollowing();page=Math.floor((Number(form.value)-1)/barCount());draw(host.dataset.audioState==='playing');};
 nav.onchange=selectPage;prev.onclick=()=>{suspendFollowing();page--;draw(host.dataset.audioState==='playing');};next.onclick=()=>{suspendFollowing();page++;draw(host.dataset.audioState==='playing');};
 const scoreFrame=host.closest('.huwabc-score');if(scoreFrame)scoreFrame.classList.add('huwabc-ensemble-frame');
 performanceInfo.classList.add('huwabc-ensemble-plan');
 css.textContent+='\n.huwabc-ensemble-reader.bb-score{padding:0;border:0;border-radius:0;background:transparent;color:inherit;font:inherit}.huwrep-book .huwabc-ensemble-print-score{display:none}.huwrep-book .huwabc-ensemble-desk .huwabc-ensemble-print-score{display:inline-flex}.huwabc-ensemble-toolbar{position:relative;z-index:4;margin:0}.huwabc-ensemble-controls{display:flex;align-items:center;gap:6px;flex-wrap:nowrap;padding:4px 8px;min-height:42px;margin:0;box-sizing:border-box;transition:opacity .2s,transform .2s}.huwabc-ensemble-quick{display:flex;align-items:center;gap:6px;flex:1 1 auto!important;min-width:0;overflow-x:auto;scrollbar-width:thin}.huwabc-ensemble-quick>*{flex-shrink:0}.huwabc-ensemble-controls>*{flex-shrink:0}.huwabc-ensemble-controls label{font-size:0;gap:0;display:block}.huwabc-ensemble-controls select{max-width:180px}.huwabc-ensemble-controls .huwabc-ensemble-summary{display:none}.bb-controls-hidden{opacity:0!important;pointer-events:none!important;transform:translateY(-8px);background:transparent!important;box-shadow:none!important}.bb-reveal-controls{position:absolute;right:10px;top:4px;z-index:6;min-width:30px;opacity:.65}.bb-reveal-controls[hidden]{display:none!important}.huwabc-ensemble-reader{position:relative}.huwabc-ensemble-reader button,.huwabc-ensemble-reader select,.huwabc-ensemble-reader input{font-size:12px;padding:6px 9px;border-color:#d1ddd7;border-radius:6px}.huwabc-ensemble-controls button:first-child{background:#286d58;color:#fff}.huwabc-ensemble-summary{font-size:11px;color:#52706b;margin-left:auto}.huwabc-ensemble-options{position:absolute;top:100%;left:8px;right:8px;z-index:5;box-sizing:border-box;margin:0;padding:10px 12px;border:1px solid #bdcfc6;border-radius:0 0 8px 8px;background:#f4faf7;color:#173c3e;box-shadow:0 10px 24px #172d3230;max-height:min(70dvh,calc(100dvh - 110px));overflow:auto;overscroll-behavior:contain}.huwabc-ensemble-options:not([open]){display:none}.huwabc-ensemble-options>summary[hidden]{display:none}.huwabc-ensemble-options-button{white-space:nowrap}.huwabc-ensemble-options-button[aria-expanded=true]{background:#dceee4}.huwabc-ensemble-options-button::after{content: ""}.huwabc-ensemble-options>summary{font-size:12px;font-weight:600;cursor:pointer}.huwabc-ensemble-options .bb-tools{margin:10px 0;gap:9px}.huwabc-ensemble-options p,.huwabc-ensemble-options .bb-meta{font-size:12px}.huwabc-ensemble-reader .bb-picker{grid-template-columns:repeat(auto-fit,minmax(170px,1fr));font-size:12px}.huwabc-ensemble-reader .bb-picker label{font-size:12px}.huwabc-ensemble-reader .bb-notes{background:#fff;margin:0 12px;min-width:0}.huwabc-ensemble-pages[hidden]{display:none!important}.bb-horizontal{overflow-x:auto!important;scroll-behavior:auto!important;overscroll-behavior-x:contain}.bb-horizontal .bb-reader-page{max-width:none!important}.huwabc-ensemble-pages{display:flex;justify-content:center;align-items:center;gap:6px;margin:0}.huwabc-ensemble-pages label{font-size:0}.huwabc-ensemble-pages select{font-size:12px}.huwabc-ensemble-reader>.bb-meta{font-size:11px;margin:4px 14px}.huwabc-ensemble-reader .huwabc-ensemble-plan{display:none}.huwabc-ensemble-harmony{margin:8px 14px;font-size:12px}.huwabc-ensemble-reader .bb-editor{margin:10px 12px}.huwabc-ensemble-reader .bb-editor p{font-size:12px}.huwabc-ensemble-frame{padding:0!important}.huwabc-ensemble-reader.huwabc-ensemble-desk{position:fixed;inset:0;z-index:10000;box-sizing:border-box;width:100vw;max-width:none;height:100dvh;margin:0;padding:8px;background:white;overflow:auto;overscroll-behavior:contain}.huwabc-ensemble-desk .bb-notes{margin:0}.huwabc-ensemble-desk .bb-reveal-controls{position:fixed;top:8px;right:10px}.huwabc-ensemble-desk .huwabc-ensemble-toolbar{position:sticky;top:-8px;background:white;z-index:4}.huwabc-ensemble-desk .huwabc-ensemble-controls{padding:4px;box-shadow:0 1px 0 #dce5e2}.huwabc-ensemble-desk .huwabc-ensemble-pages{margin:0 0 0 auto}.huwabc-ensemble-desk .huwabc-ensemble-summary{display:none}.huwabc-ensemble-desk .huwabc-ensemble-options{left:0;right:0;margin:0}.huwabc-ensemble-desk .huwabc-mini-mixer{z-index:10100}@media print{.huwabc-ensemble-toolbar,.bb-reveal-controls,.huwabc-ensemble-controls,.huwabc-ensemble-options,.huwabc-ensemble-pages,.huwabc-ensemble-reader>.bb-meta,.huwabc-ensemble-harmony{display:none!important}.huwabc-ensemble-reader .bb-notes{margin:0;overflow:visible}}';
}

if(storage?.compact)compactLayout();
const unbindScoreClick=storage?.scoreClick?.bind(notes,scoreClicked);
if(storage?.pageTurn){
 edgeTurns=storage.pageTurn.mount(host,notes,{canStep,ready:()=>readingInfo().count>0,step:stepPage,book:storage.bookNavigation,language:'da',swipe:()=>pageView!=='flow'&&!(Number(pageZoom)>100)});
 window.addEventListener('scroll',readingScrolled,true);window.addEventListener('resize',readingScrolled);
}
draw();return {readingPages,openMixer,openPrintPreview:context=>fileAction('print',context),ownsTarget:target=>!!mixer?.element.contains(target),isDesk:()=>desk,toggleDesk:()=>setDesk(!desk),togglePlayback:()=>play.click(),stop:()=>{if(mixer)mixer.stopVideo();halt();},nextPage:navigate,firstPage:()=>goToPage(0),destroy:()=>{unbindScoreClick?.();window.removeEventListener('scroll',readingScrolled,true);window.removeEventListener('resize',readingScrolled);if(scrollFrame)cancelAnimationFrame(scrollFrame);edgeTurns?.destroy();disposeFollowing();closeDesk();halt();if(mixer)mixer.destroy();if(drone)drone.destroy();},draw:function(keepAudio){syncNamedGroups();updateViewGroups();const result=draw(keepAudio);mixer?.refreshScoreView?.();return result;},config,playbackConfig};}
mount.panelId=0;
return {mount};
});


