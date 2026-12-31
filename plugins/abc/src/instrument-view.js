/*\
title: $:/plugins/huwiki/abc/instrument-view.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// The original ABC and every audio/accompaniment path stay at concert pitch.
// Standalone ABC keeps its session preference. Repertoire readers create their
// own view so one song's capo/key/TAB never changes another song's notation.
var I18n=require('$:/plugins/huwiki/abc/i18n.js');
var profiles={
 c:{id:'c',button:'C',labelDa:'C · klingende',labelEn:'C · concert pitch',printDa:'C · klingende noder',printEn:'C · concert pitch',semitones:0},
 bb:{id:'bb',button:'B♭',labelDa:'B♭ · sopransax',labelEn:'B♭ · soprano sax',printDa:'B♭ · sopransaxofon',printEn:'B♭ · soprano saxophone',semitones:2},
 eb:{id:'eb',button:'E♭',labelDa:'E♭ · sopranino',labelEn:'E♭ · sopranino',printDa:'E♭ · sopraninosaxofon',printEn:'E♭ · sopranino saxophone',semitones:-3},
 ebalto:{id:'ebalto',button:'E♭ alto',labelDa:'E♭ · altsaxofon',labelEn:'E♭ · alto saxophone',printDa:'E♭ · altsaxofon',printEn:'E♭ · alto saxophone',semitones:9}
};
function profile(id,button,da,en,semitones){profiles[id]={id:id,button:button,labelDa:da,labelEn:en,printDa:da,printEn:en,semitones:semitones};}
profile('bbwind','B♭ kl./tp.','B♭ · trompet / klarinet','B♭ · trumpet / clarinet',2);
profile('tenor','B♭ tenor','B♭ · tenorsax / basklarinet','B♭ · tenor sax / bass clarinet',14);
profile('baritone','E♭ bari','E♭ · barytonsax','E♭ · baritone sax',21);
profile('horn','F','F · horn / engelskhorn','F · horn / cor anglais',7);
profile('aclarinet','A','A · klarinet','A · clarinet',3);
profile('dwind','D','D · trompet','D · trumpet',-2);
profile('gflute','G','G · altfløjte','G · alto flute',5);
profile('piccolo','C piccolo','C · piccolo','C · piccolo',-12);
profile('bassflute','C bas','C · basfløjte','C · bass flute',12);
var order=Object.keys(profiles);
var strings=[['guitar','Guitar','Guitar'],['guitareb','Guitar · E♭','Guitar · E♭'],['ukulele','Ukulele · low G','Ukulele · low G'],['tenorbanjo','Tenorbanjo · CGDA','Tenor banjo · CGDA'],['irishbanjo','Tenorbanjo · GDAE','Tenor banjo · GDAE'],['mandolin','Mandolin','Mandolin'],['banjo5','5-strenget banjo · gDGBD','5-string banjo · gDGBD'],['charango','Charango · GCEAE','Charango · GCEAE']];
var registerInstruments=['guitar','guitareb','tenorbanjo','irishbanjo','banjo5'];
var stringOptions=[];
strings.forEach(function(s){
 stringOptions.push(s);
 if(registerInstruments.includes(s[0]))stringOptions.push([s[0]+'-low',s[1]+' · oktav ned',s[2]+' · octave down']);
});
function create(initial,onSave){
 initial=initial||{};
 var active=profiles[initial.id]?initial.id:'c',subscribers=[],preferences={capo:null,tab:null,transpose:0};
 if(Number.isInteger(initial.capo)&&initial.capo>=0&&initial.capo<=8)preferences.capo=initial.capo;
 if(Number.isInteger(initial.transpose)&&initial.transpose>=-11&&initial.transpose<=11)preferences.transpose=initial.transpose;
 if(initial.tab==='off'||stringOptions.some(function(s){return s[0]===initial.tab;}))preferences.tab=initial.tab;
function snapshot(){return {id:active,capo:preferences.capo,tab:preferences.tab,transpose:preferences.transpose};}
function setNotation(value){
 value=value||{};var before=JSON.stringify(snapshot());
 if(profiles[value.id])active=value.id;
 if(Number.isInteger(value.capo)&&value.capo>=0&&value.capo<=8)preferences.capo=value.capo;
 if(Number.isInteger(value.transpose)&&value.transpose>=-11&&value.transpose<=11)preferences.transpose=value.transpose;
 if(value.tab==='off'||stringOptions.some(function(item){return item[0]===value.tab;}))preferences.tab=value.tab;
 if(JSON.stringify(snapshot())===before)return false;
 notifyAll();return true;
}
function current(){return Object.assign({},profiles[active],{semitones:profiles[active].semitones-(preferences.capo||0)+preferences.transpose,transpose:preferences.transpose,capo:preferences.capo,tab:preferences.tab});}
function notifyAll(){if(onSave)onSave(snapshot());subscribers.slice().forEach(function(fn){fn();});}
function setCapo(value){value=Number(value);if(!Number.isInteger(value)||value<0||value>8||preferences.capo===value)return false;preferences.capo=value;notifyAll();return true;}
function setTranspose(value){value=Number(value);if(!Number.isInteger(value)||value < -11||value > 11||value===preferences.transpose)return false;preferences.transpose=value;notifyAll();return true;}
function setTab(value){if(value!=='off'&&!stringOptions.some(function(s){return s[0]===value;})||preferences.tab===value)return false;preferences.tab=value;notifyAll();return true;}
function language(wiki){try{return I18n.language(wiki)==='en'?'en':'da';}catch(ignore){return 'da';}}
function label(profile,lang,kind){return profile[(kind==='print'?'print':'label')+(lang==='en'?'En':'Da')];}
function change(id){if(!profiles[id]||id===active)return false;active=id;notifyAll();return true;}
function mount(host,options){
 options=options||{};
 var d=host.ownerDocument||document,lang=function(){return language(options.wiki);};
 var group=d.createElement('div');group.className='huwabc-instrument-group';group.setAttribute('role','group');
 var legend=d.createElement('span');legend.className='huwabc-instrument-legend';group.appendChild(legend);
 var buttons=d.createElement('div');buttons.className='huwabc-instrument-buttons';group.appendChild(buttons);
 function select(cls,aria){var n=d.createElement('select');n.className='huwabc-instrument-select '+cls;n.setAttribute('aria-label',aria);buttons.appendChild(n);return n;}
 function option(select,value,text){var n=d.createElement('option');n.value=value;n.textContent=text;select.appendChild(n);return n;}
 var writtenKey=options.key?select('huwabc-key-select','Vist toneart'):null;
 var instrument=select('huwabc-written-select','Instrumentnoder'),capo=select('huwabc-capo-select','Capo'),tab=select('huwabc-tab-select','Tabulatur');
 if(writtenKey)writtenKey.addEventListener('change',function(){setTranspose(writtenKey.value);});
 instrument.addEventListener('change',function(){change(instrument.value);});
 capo.addEventListener('change',function(){setCapo(capo.value);});
 tab.addEventListener('change',function(){setTab(tab.value);});
 var hint=d.createElement('span');hint.className='huwabc-instrument-hint';group.appendChild(hint);
 host.appendChild(group);
 function sync(){
  var english=lang()==='en',name=english?'Written notes':'Noder';
  legend.textContent=name+':';group.setAttribute('aria-label',english?'Instrument notation':'Instrumentnoder');
  instrument.textContent='';capo.textContent='';tab.textContent='';
  if(writtenKey){
   writtenKey.textContent='';
   var key=/^([A-G])([#b]?)(m(?!ix)|min)?/i.exec(String(options.key)),names=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
   var pitch=key?{C:0,D:2,E:4,F:5,G:7,A:9,B:11}[key[1].toUpperCase()]+(key[2]==='#'?1:key[2]==='b'?-1:0):null;
   for(var shift=-11;shift<=11;shift++){
    var semitones=profiles[active].semitones-(preferences.capo||0)+shift;
    var keyLabel=pitch===null?(shift>0?'+':'')+shift+' '+(english?'semitones':'halvtoner'):names[((pitch+semitones)%12+12)%12]+(key[3]?'m':'')+' ('+(shift>0?'+':'')+shift+')';
    option(writtenKey,shift,shift===0?(english?'Notes: ':'Noder: ')+keyLabel:keyLabel);
   }
   writtenKey.value=String(preferences.transpose);writtenKey.setAttribute('aria-label',english?'Displayed key':'Vist toneart');
  }
  order.forEach(function(id){option(instrument,id,id===active?profiles[id].button:label(profiles[id],lang()));});
  option(capo,0,english?'Capo · off':'Capo · fra');
  for(var fret=1;fret<=8;fret++)option(capo,fret,'Capo '+fret);
  option(tab,'off',english?'Tab · off':'Tab · fra');
  stringOptions.forEach(function(s){
   if(options.fixedRegister&&/-low$/.test(s[0]))return;
   var suffix=options.ebCapo&&s[0]==='guitareb'?' · capo 1':'';
   option(tab,s[0],'Tab · '+s[english?2:1]+suffix);
  });
  instrument.value=active;capo.value=String(preferences.capo||0);tab.value=preferences.tab||'off';
  instrument.title=label(profiles[active],lang());
  instrument.style.width=Math.max(72,Math.min(170,profiles[active].button.length*8+38))+'px';
  capo.style.width='112px';
  var tabChoice=stringOptions.find(function(s){return s[0]===preferences.tab;});
  tab.style.width=(tabChoice?Math.min(245,Math.max(150,tabChoice[english?2:1].length*7+77)):96)+'px';
  if(options.ebCapo&&preferences.tab==='guitareb')tab.style.width='218px';
  instrument.setAttribute('aria-label',english?'Written instrument':'Instrumentnoder');
  tab.setAttribute('aria-label',english?'Tablature instrument':'Tabulaturinstrument');
  [instrument,capo,tab].forEach(function(n){n.setAttribute('data-active',String(n.value!=='c'&&n.value!=='0'&&n.value!=='off'));});
  hint.textContent=/-low$/.test(preferences.tab)?(english?'Treble melody sounds one octave lower':'Melodien i G-nøgle klinger en oktav dybere'):english?'Audio: concert pitch · ABC unchanged':'Lyd: klingende C · ABC uændret';
 }
 function notify(){sync();if(options.onChange)options.onChange(current());}
 subscribers.push(notify);sync();
 return {element:group,sync:sync,destroy:function(){var at=subscribers.indexOf(notify);if(at!==-1)subscribers.splice(at,1);if(group.parentNode)group.parentNode.removeChild(group);}};
}
// The written harmonies can be transposed in the SVG but clicking them must
// still audition sounding/concert pitches, not the transposed chord spelling.
function soundingPitches(pitches){return (pitches||[]).map(function(p){return p-current().semitones;});}
// Passive mode listener: Normal never needs to mount the instrument buttons.
function observe(callback){
 if(typeof callback!=="function")return function(){};
 subscribers.push(callback);
 return function(){var at=subscribers.indexOf(callback);if(at>=0)subscribers.splice(at,1);};
}
var view={observe:observe,setTranspose:setTranspose,setCapo:setCapo,setTab:setTab,setNotation:setNotation,
 current:current,change:change,mount:mount,soundingPitches:soundingPitches,snapshot:snapshot,profiles:profiles};
function keyName(k){return k&&k.root?k.root+(k.acc||'').replace(/#/g,'♯').replace(/b/g,'♭')+(k.mode==='m'?'m':k.mode?' '+k.mode:''):'';}
view.notationStatus=function(wiki,concert,written){
 var v=current(),a=keyName(concert),b=keyName(written);if(!v.semitones||!a||!b)return '';
 var parts=[],en=language(wiki)==='en';
 if(active!=='c')parts.push(profiles[active].button);
 if(v.capo)parts.push('Capo '+v.capo);
 if(v.transpose)parts.push((v.transpose>0?'+':'')+v.transpose);
 parts.push((en?'Notes: ':'Noder: ')+b,(en?'Sounds: ':'Klinger: ')+a);
 return parts.join(' · ');
};
view.printLabel=function(wiki){return (active==='c'&&preferences.capo?(language(wiki)==='en'?'Capo shapes':'Capogreb'):label(current(),language(wiki),'print'))+(preferences.capo?' · Capo '+preferences.capo:'')+(preferences.transpose?' · '+(preferences.transpose>0?'+':'')+preferences.transpose:'')+(preferences.tab&&preferences.tab!=='off'?' · Tab · '+stringOptions.find(function(s){return s[0]===preferences.tab;})[language(wiki)==='en'?2:1]:'');};
view.printDescription=function(wiki,concert,written){
 var en=language(wiki)==='en',v=current(),parts=[label(v,language(wiki),'print')],a=keyName(concert),b=keyName(written);
 if(b)parts.push((en?'Notes: ':'Noder: ')+b);
 if(a)parts.push((en?'Sounds: ':'Klinger: ')+a);
 parts.push(v.capo?'Capo '+v.capo:en?'Capo off':'Capo fra');
 var tab=stringOptions.find(function(s){return s[0]===v.tab;});
 parts.push(tab?'Tab · '+tab[en?2:1]:en?'Tab off':'Tab fra');
 return parts.join(' · ');
};
return view;
}
Object.assign(exports,create());exports.create=create;
})();

