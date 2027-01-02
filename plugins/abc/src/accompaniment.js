/*\
title: $:/plugins/huwiki/abc/accompaniment.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var notation=require('$:/plugins/huwiki/abc/notation.js');
var jazz=require('$:/plugins/huwiki/abc/jazz-engine.js');
var slowBallad=require('$:/plugins/huwiki/abc/slow-ballad.js');
var swingVoicings=require('$:/plugins/huwiki/abc/swing-voicings.js');
var balkan7=require('$:/plugins/huwiki/abc/balkan7.js');
var meterMap=require('$:/plugins/huwiki/abc/meter-map.js');
var meterArranger=require('$:/plugins/huwiki/abc/meter-arranger.js');
var groove=require('$:/plugins/huwiki/abc/groove-styles.js');
var percussionSounds=require('$:/plugins/huwiki/abc/percussion-sounds.js');
var voiceRouting=require('$:/plugins/huwiki/abc/voice-routing.js');
var repeatPlanModule=require('$:/plugins/huwiki/abc/repeat-plan.js');
var repeatPlayback=require('$:/plugins/huwiki/abc/repeat-playback.js');
var DroneSamples=require('$:/plugins/huwiki/abc/drone-samples.js');
var styles={
 pop:{label:'Pop',bass:'pulse',chords:'offbeat',drums:'pop',bassInstrument:33,chordInstrument:24},
 calm:{label:'Rolig',bass:'root',chords:'arpeggio',drums:'shaker',bassInstrument:32,chordInstrument:0},
 waltz:{label:'Vals',bass:'root',chords:'afterbeat',drums:'waltz',bassInstrument:32,chordInstrument:21},
 'score-swing':{label:'Swing · partiturets rytmeskråstreger',bass:'walking',chords:'jazzcomp',drums:'off',bassInstrument:32,chordInstrument:0},
 swing:{label:'Jazz · Swing',bass:'walking',chords:'jazzcomp',drums:'swing',bassInstrument:32,chordInstrument:0},
 bossa:{label:'Brasilien · Bossa nova (2 takter)',bass:'bossa',chords:'bossacomp',drums:'bossa',bassInstrument:32,chordInstrument:24},
 samba:{label:'Brasilien · Samba',bass:'bossa',chords:'bossacomp',drums:'samba',bassInstrument:32,chordInstrument:24},
 'bossa-samba':{label:'Brasilien · A bossa / B samba',bass:'bossa',chords:'bossacomp',drums:'samba',bassInstrument:32,chordInstrument:24},
 slowjazzballad:{label:'Jazz · Langsom ballade',bass:'balladroot',chords:'slowballadcomp',drums:'balladpulse',bassInstrument:32,chordInstrument:0},
 jazzballad:{label:'Jazz · Ballad',bass:'root',chords:'balladcomp',drums:'brush',bassInstrument:32,chordInstrument:0},
 'piazzolla-tango':{label:'Tango · Piazzolla (nuevo tango · 3+3+2)',bass:'tango332',chords:'tango332',drums:'off',bassInstrument:32,chordInstrument:0},
 jazzwaltz:{label:'Jazz · Jazz waltz (3/4)',bass:'walking',chords:'jazzcomp',drums:'jazzwaltz',bassInstrument:32,chordInstrument:0},
 'india-adi':{label:'Indien · Ādi-tāla · traditionel (melodi, drone og mridangam)',bass:'off',chords:'off',drums:'mridangam',bassInstrument:32,chordInstrument:104},
 'india-adi-energi':{label:'Indien · fusion · vestlig bas og akkorder (valgfrit)',bass:'pulse',chords:'beats',drums:'tabla',bassInstrument:32,chordInstrument:104},
 'india-rupaka':{label:'Indien · Rūpaka-tāla · traditionel (melodi, drone og mridangam)',bass:'off',chords:'off',drums:'mridangam',bassInstrument:32,chordInstrument:104}
};
Object.keys(balkan7.styles).forEach(function(key){var b=balkan7.styles[key];styles[key]={label:b.label,bass:key==='in-misrachapu'?'off':'balkan',chords:key==='in-misrachapu'?'off':'balkan',drums:key==='in-misrachapu'?'mridangam':'balkan',bassInstrument:b.bassInstrument,chordInstrument:b.chordInstrument};});
Object.assign(styles,meterArranger.styles,groove.presets());
var basses=[['groove','Stilens egen basfigur · leder til næste akkord'],['india-root','Kontrabas · grundtoner og akkordskift'],['balladroot','Ballade · lange bastoner ved akkordskift'],['tango332','Tango · 3+3+2 / marcato'],['written','Følg becifringernes bas · vekselbas'],['off','Ingen bas'],['root','Grundtone ved taktstart'],['alternate','Vekselbas · to anslag'],['pulse','Grundtonepuls · lejlighedsvis vekselbas'],['walking','Walking bass · næste akkord'],['bossa','Bossa · synkoperet bas'],['balkan','Balkan · asymmetrisk bas'],['nordic','Nordisk · vekselbas / gangrytme']];
var chords=[['groove','Stilens eget akkordmønster'],['india-harp','Harpe · diskrete brudte akkorder'],['popballadcomp','Popballade · akkordskift og halvtakt'],['slowballadcomp','Langsom ballade · hvilende akkorder'],['tango332','Tango · korte 3+3+2-anslag'],['off','Ingen akkorder'],['beats','På slagene'],['offbeat','Efterslag'],['afterbeat','Efter basslaget'],['arpeggio','Brudte akkorder'],['jazzcomp','Jazz · comp på/efter slag'],['bossacomp','Bossa · synkoper'],['balladcomp','Ballad · luftige voicings'],['balkan','Balkan · gruppestyret akkompagnement'],['nordic','Nordisk · efterslag efter stilen']];
var drums=[['groove','Stilens eget groove'],['groove-cajon','Stilens groove på cajon og rytmeæg'],['groove-kit','Stilens groove på trommesæt'],['lightpop','Let popballade · stortromme, kantslag og hi-hat'],['balladpulse','Langsom ballade · diskret hi-hat'],['tapan','Kopanitsa · tapan (GM: dyb tromme og pind)'],['off','Intet slagtøj'],['pop','Let pop · stortromme, lilletromme og hi-hat'],['waltz','Vals · stortromme og hi-hat'],['shaker','Shaker'],['percussion','Congas og shaker'],['tabla-theka','Tabla · Keharwa/Dadra (GM-tilnærmelse)'],['tabla','Tabla · GM-tilnærmelse'],['mridangam','Mridangam · GM-tilnærmelse'],['swing','Swing · ride og hi-hat'],['bossa','Bossa · surdo, rim og shaker'],['samba','Samba · surdo, tamborim, pandeiro, agogô'],['brush','Jazzballad · børster (MIDI)'],['jazzwaltz','Jazzvals · ride'],['balkan','Balkan · tapan / daouli / darbuka'],['nordic','Nordisk · let cajón (GM-tilnærmelse)']];
var melodyInstruments=[['source','Som noteret i ABC'],[0,'Klaver'],[4,'Elklaver'],[21,'Harmonika'],[24,'Lut · nylon-guitar (GM)'],[25,'Mandolin · stål-guitar (GM)'],[46,'Harpe · orkesterharpe (GM)'],[105,'Banjo'],[64,'Sopransaxofon'],[66,'Tenorsaxofon'],[72,'Sopranino · piccolo-tilnærmelse (GM)'],[26,'Jazzguitar'],[56,'Trompet'],[65,'Altsaxofon'],[66,'Tenorsaxofon'],[71,'Klarinet'],[73,'Fløjte'],[40,'Violin'],[104,'Sitar · GM']];
var bassInstruments=[[32,'Kontrabas'],[33,'Elbas · finger'],[34,'Elbas · plekter'],[35,'Båndløs bas'],[38,'Synthbas'],[42,'Cello'],[43,'Kontrabas · strøget'],[45,'Strygere · pizzicato'],[48,'Strygere'],[0,'Klaver']];
var chordInstruments=[[0,'Klaver'],[4,'Elklaver'],[24,'Guitar · nylon'],[25,'Mandolin · stål-guitar (GM)'],[27,'Elguitar · clean'],[28,'Elguitar · dæmpet'],[29,'Elguitar · overdrive'],[105,'Banjo'],[46,'Harpe (GM)'],[26,'Jazzguitar'],[16,'Orgel'],[19,'Kirkeorgel'],[21,'Harmonika'],[6,'Cembalo'],[8,'Celeste'],[48,'Strygere'],[45,'Strygere · pizzicato'],[52,'Kor']];
// General MIDI percussion notes. Changing the timbre does not alter score or tempo.
var metronomeSounds={
 wood:{label:'Træblok · høj/lav',accent:76,beat:77},
 click:{label:'Tørt klik · claves/kantslag',accent:75,beat:37},
 hihat:{label:'Hi-hat · åben/lukket',accent:46,beat:42},
 bell:{label:'Klokke · cowbell/ride',accent:56,beat:53},
 shaker:{label:'Shaker · maracas/cabasa',accent:70,beat:69}
};
function meterProfile(source){return meterArranger.profile(source);}
function plainStyles(source){
 var profile=meterProfile(source),m=profile.first,newStyles=meterArranger.compatible(profile);
 if(!m||!profile.parsed.every(meterArranger.supported))return [];
 if(profile.changes)return newStyles;
 if(m.num===7&&m.den===8)return balkan7.compatible(source).concat(['meter-follow']);
 if(m.explicit||m.num===11&&m.den===8||m.num===9&&m.den===8)return newStyles;
 var k=m.num+'/'+m.den,legacy=[];
 if(k==='4/4')legacy=['pop','calm','swing','score-swing','bossa','samba','bossa-samba','jazzballad','slowjazzballad','india-adi','india-adi-energi','piazzolla-tango'];
 else if(k==='3/4')legacy=['waltz','jazzwaltz','calm','india-rupaka'];
 else if(k==='2/4')legacy=['pop','calm','piazzolla-tango'];
 else if(k==='2/2')legacy=['piazzolla-tango'];
 else if(k==='6/8'||k==='12/8')legacy=['calm'];
 return legacy.concat(newStyles);
}
// The grooves stand first among equals: they fit all common metres, also when a
// song has half a bar more here and there.
function compatibleStyles(source){
 var list=plainStyles(source);return list.length?list.concat(groove.compatible(meterProfile(source))):list;
}
// A bass, chord or drum pattern that only a groove can play, in another style.
function withoutGroove(c){if(c.bass==='groove')c.bass='pulse';if(c.chords==='groove')c.chords='offbeat';if(/^groove/.test(c.drums))c.drums='pop';return c;}
function metronomePattern(meta,config,live){
 var c=clean(config),sounds=metronomeSounds[c.metronomeSound]||metronomeSounds.wood;
 var group=meta.meter.num===7&&meta.meter.den===8?balkan7.groupFor(c.style==='auto'?balkan7.autoStyle(meta.source,meta.fields):c.style,meta.source):null;
 var accents=group?group.reduce(function(a,g){a.push(a.length?a[a.length-1]+group[a.length-1]:0);return a;},[]):null;
 var step=meta.meter.den===8?3:2,pattern='',pitches=[],velocities=[];
 for(var tick=0;tick<meta.n;tick++){
  if(accents?!accents.includes(tick):tick%step!==0){pattern+='z';continue;}
  var emphasis=c.metronomeAccent&&tick===0;
  pattern+='d';pitches.push(emphasis?sounds.accent:sounds.beat);
  // In live mode loudness is handled by the mixer's GainNode. Keep accent audible.
  var secondary=accents&&tick!==0;velocities.push(live?(emphasis?116:secondary?88:95):Math.min(127,Math.max(0,Math.round(c.metronomeVolume*(emphasis?1.16:secondary?.80:c.metronomeAccent?0.95:1)))));
 }
 return pattern+' '+pitches.join(' ')+' '+velocities.join(' ');
}

function member(v,list,fallback){return list.some(function(p){return String(p[0])===String(v);})?v:fallback;}
var backingNames=['bass','chords','drums','metronome','drone'];
var backingBuses={bassVolume:'bass',chordVolume:'chords',drumVolume:'drums',metronomeVolume:'metronome',droneVolume:'drone'};
function backingModes(c){
 c=c||{};var saved=c.backingModes&&typeof c.backingModes==='object'&&!Array.isArray(c.backingModes)?c.backingModes:{};
 var result={};backingNames.forEach(function(key){
  var value=saved[key];
  result[key]=value==='mute'||value==='solo'||value==='normal'?value:'normal';
 });
 // Existing flags are still the public API for activating the practice tools.
 // Missing modes from older scores are migrated without turning either on.
 if(c.metronome!==true)result.metronome='mute';
 else if(result.metronome==='mute')result.metronome='normal';
 if(c.droneEnabled!==true)result.drone='mute';
 else if(result.drone==='mute')result.drone='normal';
 return result;
}
// Clean legacy values as well as numeric strings saved by HTML selects.
function soundNumber(value,low,high,fallback){
 if(typeof value!=='number' && !(typeof value==='string' && /^\d+$/.test(value)))return fallback;
 var n=Number(value);
 return Number.isInteger(n)&&n>=low&&n<=high?n:fallback;
}
function autoInstruments(config){
 var result={},saved=config.autoInstruments||{};
 ['bassInstrument','chordInstrument'].forEach(function(key){
  var n=soundNumber(saved[key],0,127,null);
  if(n!==null)result[key]=n;
 });
 return result;
}
function withBackingSound(c,key,value){
 var next=clean(c);
 next[key]=value;
 if(next.style==='auto'&&(key==='bassInstrument'||key==='chordInstrument'))next.autoInstruments[key]=value;
 return clean(next);
}
function selectStyle(config,key,source,fields){
 var next=clean(config),preset=styles[key];
 if(key==='custom'&&next.style==='auto'&&source)next=resolve(next,source,fields);
 if(preset){
  var oldModes=next.backingModes;
  Object.assign(next,preset);
  if(meterArranger.indianStyleName(key)){
   next.backingModes=Object.assign({},oldModes,preset.backingModes);
   ['droneVolume','drumVolume'].forEach(function(k){if(next[k]===0)next[k]=42;});
   if(key==='india-fusion'){if(next.bassVolume===0)next.bassVolume=55;if(next.chordVolume===0)next.chordVolume=35;}
  }
 }
 next.style=key;
 var resolved=key==='auto'&&source?resolve(next,source,fields):preset;
 if(resolved&&resolved.bass!=='off'&&next.bassSource==='none')next.bassSource='style';
 return clean(next);
}
function withStyle(current,key,source,fields){return selectStyle(current,key,source,fields);}
function clean(c){c=c||{};if(styles[c.style])c=Object.assign({},styles[c.style],c);var out={reverb:volume(c.reverb,0),backingModes:backingModes(c),droneEnabled:c.droneEnabled===true,droneVolume:volume(c.droneVolume,42),droneMode:choice(c.droneMode,['sa','sa-pa','sa-ma'],'sa-pa'),droneTimbre:choice(c.droneTimbre,['tanpura','shruti','tanpura-recorded','tanpura-samples'],'shruti'),droneSa:choice(String(c.droneSa===undefined?'auto':c.droneSa),['auto','0','1','2','3','4','5','6','7','8','9','10','11'],'auto'),enabled:c.enabled===true,metronome:c.metronome===true,metronomeVolume:volume(c.metronomeVolume,60),metronomeSound:metronomeSounds[c.metronomeSound]?c.metronomeSound:'wood',metronomeAccent:c.metronomeAccent!==false,style:(styles[c.style]||c.style==='custom'||c.style==='auto')?c.style:'auto',bass:member(c.bass,basses,'alternate'),chords:member(c.chords,chords,'offbeat'),drums:member(c.drums,drums,'pop'),melodyInstrument:member(c.melodyInstrument,melodyInstruments,'source'),bassInstrument:soundNumber(c.bassInstrument,0,127,33),chordInstrument:soundNumber(c.chordInstrument,0,127,24),drumSound:soundNumber(c.drumSound,35,81,'kit'),autoInstruments:autoInstruments(c),melodyVolume:volume(c.melodyVolume,100),bassVolume:volume(c.bassVolume,72),chordVolume:volume(c.chordVolume,48),drumVolume:volume(c.drumVolume,48),variation:volume(c.variation,35),seed:Number.isFinite(Number(c.seed))?Math.floor(Number(c.seed)):1,form:choice(c.form,['auto','AABA','ABAC','AAB','AB','BLUES','FREE','none'],'auto'),feel:choice(c.feel,['form','two','four'],'form'),bassSource:voiceRouting.bassSource(c.bassSource),voiceSettings:voiceRouting.clean(c.voiceSettings),repeatCounts:repeatPlanModule.clean(c.repeatCounts)};
 // Sing-along choices are only written when they differ from the usual.
 if([0,2,8].indexOf(c.introBars)>=0)out.introBars=c.introBars;if(c.tonicEnding===false)out.tonicEnding=false;
 return out;
}
function choice(v,choices,fallback){return choices.includes(v)?v:fallback;}
function volume(n,d){return Number.isFinite(Number(n))?Math.max(0,Math.min(100,Math.round(Number(n)))):d;}
// A guitar rhythm voice has a real mixer level, separate from note velocity.
// Keep parsed source profiles bounded: opening the mixer must not repeatedly
// sequence an entire chart just to choose its default level.
var guitarProfiles=[];
function guitarProfile(source,sequence,tune){
 var saved=guitarProfiles.find(function(item){return item.source===source;});if(saved)return saved;
 if(!tune){var ABC=require('$:/plugins/huwiki/abc/vendor/abcjs.js');tune=ABC.parseOnly(source)[0];if(!tune)return null;}
 if(!sequence)sequence=tune.setUpAudio({chordsOff:true});
 var profile={source:source,rhythm:rhythmChart(tune,{}),programs:(sequence.tracks||[]).map(function(track){
  var program=track.find(function(event){return event.cmd==='program'&&Number.isFinite(Number(event.instrument));})||track.find(function(event){return event.cmd==='note'&&Number.isFinite(Number(event.instrument));});
  return program?Number(program.instrument):0;
 })};guitarProfiles.push(profile);if(guitarProfiles.length>8)guitarProfiles.shift();return profile;
}
function guitarLevels(c,saved,source,fields,sequence,tune){
 fields=fields||{};source=String(source||'');saved=saved||{};
 if(!source||fields['abc-rhythm-playback']==='off')return c;
 var swing=c.style==='swing'||jazz.inferStyle(source,fields)==='swing'||/^Q:[^\r\n]*\bswing\b/im.test(source)||fields['abc-rhythm-style']==='freddie-green';
 if(!swing)return c;
 try{
  var profile=guitarProfile(source,sequence,tune);if(!profile||fields['abc-rhythm-playback']!=='written'&&!profile.rhythm)return c;
  profile.programs.forEach(function(program,index){
   var key=String(index),original=saved.voiceSettings&&saved.voiceSettings[key];
   if(original&&Object.prototype.hasOwnProperty.call(original,'volume')&&Number.isFinite(Number(original.volume)))return;
   if(c.bassSource==='voice:'+key)return;
   var setting=c.voiceSettings[key],selected=setting&&setting.instrument!=='inherit'?setting.instrument:c.melodyInstrument;
   var actual=selected!=='source'&&selected!=='inherit'&&Number.isFinite(Number(selected))?Number(selected):program;
   if([24,25,26,27,28].indexOf(actual)<0)return;
   c.voiceSettings[key]=Object.assign({instrument:'inherit',mode:'normal',muted:false},setting||{},{volume:50});
  });
 }catch(_ignore){}return c;
}
function read(fields){fields=fields||{};var saved;try{saved=JSON.parse(fields['abc-accompaniment']||'null');}catch(_){saved=null;}
 var meter=meterProfile(fields['abc-source']||'').first;
 if(saved&&saved.style==='swing'&&meter&&meter.num===3&&meter.den===4){saved=Object.assign({},saved,{style:'jazzwaltz'});if(saved.drums==='swing')saved.drums='jazzwaltz';}
 return guitarLevels(clean(saved),saved,fields['abc-source']||'',fields);}
function isIndianSource(source,fields){
 var metadata=(String(source||'').match(/^(?:T|R):[^\r\n]*/gmi)||[]).join(' ')+' '+String(fields&&fields['abc-rhythm']||'')+' '+String(fields&&fields['abc-style']||'')+' '+String(fields&&fields['abc-genre']||'');
 return /\b(?:raga|raag|konnakol|solkattu|mohanam|yaman|bhairav|indien|indian|carnatic|hindustani|adi\s*tala|rupaka|mi[sś]ra|c[āa]pu)\b/i.test(metadata);
}
function isNordicSource(source,fields){
 var metadata=(String(source||'').match(/^(?:T|R):[^\r\n]*/gmi)||[]).join(' ')+' '+String(fields&&fields['abc-genre']||'');
 return /\b(?:polka|polkett|brudmarch|brudmarsch|bruremarsj|brudemarsj|nordisk|svensk|swedish|danse)\b/i.test(metadata);
}
function isTraditionalIndian(style){return style==='india-adi'||style==='india-rupaka'||style==='in-misrachapu'||meterArranger.indianStyleName(style)&&style!=='india-fusion';}
// Counts written bars, so that a style can be proposed before anything is played.
function mostlyOneMeter(source){
 var key=source.search(/^K:/m),now=((source.slice(0,Math.max(0,key)).match(/^M:\s*([^\r\n]+)/m)||[])[1]||'4/4').trim(),sum={},all=0;
 source.slice(Math.max(0,key)).replace(/%[^\r\n]*/g,'').replace(/"[^"\r\n]*"/g,'').split(/\r?\n/).forEach(function(line){
  if(/^[A-LN-Za-z]:/.test(line))return;var m=/^M:\s*(.*)$/.exec(line);if(m){now=m[1].trim();return;}
  line.split(/(\[M:[^\]]*\]|\|+[\]:\d]*)/).forEach(function(x){var c=/^\[M:\s*([^\]]*)\]/.exec(x);if(c)now=c[1].trim();else if(/^\|/.test(x)){sum[now]=(sum[now]||0)+1;all++;}});
 });
 return Object.keys(sum).some(function(k){return sum[k]>=all*.7;});
}
function resolve(config,source,fields){var c=clean(config),initialMeter=meterProfile(source).first;
 if(c.style==='swing'&&initialMeter&&initialMeter.num===3&&initialMeter.den===4){c.style='jazzwaltz';if(c.drums==='swing')c.drums='jazzwaltz';}
 if(meterArranger.styles[c.style]){var preset=meterArranger.styles[c.style];['bass','chords','drums','bassInstrument','chordInstrument'].forEach(function(k){if(!config||config[k]===undefined)c[k]=preset[k];});}if(c.style==='auto'){
 var profile=meterProfile(source),m=profile.first;
 // One bar of another length does not make a swing tune or a bossa anything else.
 var wishes=profile.changes?jazz.inferStyle(source,fields):'',jazzWithOddBars=regularStyles.indexOf(wishes)>=0&&['pop','calm','waltz'].indexOf(wishes)<0&&!profile.parsed.some(function(x){return !x||x.groups;})&&!isIndianSource(source,fields)&&mostlyOneMeter(source);
 var choice=(isNordicSource(source,fields)&&m&&([2,4].indexOf(m.den)>=0))?meterArranger.autoStyle(source,fields):
    (profile.changes&&!jazzWithOddBars||m&&(m.num===9&&m.den===8||m.num===11&&m.den===8||m.explicit&&!(m.num===7&&m.den===8)))?meterArranger.autoStyle(source,fields):
    (m&&m.num===7&&m.den===8)?balkan7.autoStyle(source,fields):
    isIndianSource(source,fields)&&(m&&m.num===4&&m.den===4)?'india-adi':
    isIndianSource(source,fields)&&(m&&m.num===3&&m.den===4)?'india-rupaka':
    jazz.inferStyle(source,fields);
 // The words of the tune may ask for a groove, and a song in four with a short
 // bar now and then is still a song in four, not a dance in uneven time.
 if(choice==='pop'||choice==='meter-follow'||choice==='waltz'||choice==='calm'){
  var asked=[(String(source||'').match(/^R:\s*(.*)$/mi)||[])[1],fields&&fields['abc-rhythm'],fields&&fields['abc-style'],fields&&fields['abc-genre'],fields&&fields['repertoire-style'],fields&&fields['repertoire-genre']].join(' ');
  var wish=groove.infer(asked,profile);if(wish)choice=wish;
  else if(choice==='meter-follow'&&profile.changes&&!profile.parsed.some(function(m){return m&&m.groups;})&&groove.compatible(profile).indexOf('pop-8')>=0)choice='pop-8';
 }
 var p=styles[choice]||styles.pop;
 c=Object.assign({},c,{bass:p.bass,chords:p.chords,drums:p.drums,bassInstrument:p.bassInstrument,chordInstrument:p.chordInstrument},c.autoInstruments);
 c.detectedStyle=choice;
 }if(isTraditionalIndian(c.style==='auto'?c.detectedStyle:c.style)){c.bass='off';c.chords='off';}return groove.is(c.style==='auto'?c.detectedStyle:c.style)?c:withoutGroove(c);}
// Affect only parsed playback data; the editable/exported ABC remains unchanged.
var managed=/^(?:gchord.*|bassprog|bassvol|chordprog|chordvol|drum|drumon|drumoff|drumbars)$/;
function strip(t){if(t.formatting&&t.formatting.midi)Object.keys(t.formatting.midi).forEach(function(k){if(managed.test(k))delete t.formatting.midi[k];});(t.lines||[]).forEach(function(l){(l.staff||[]).forEach(function(s){(s.voices||[]).forEach(function(v){for(var i=v.length-1;i>=0;i--)if(v[i].el_type==='midi'&&managed.test(v[i].cmd))v.splice(i,1);});});});return t;}
function info(t,source,fields){
 var m=t.getMeterFraction(),profile=meterProfile(source),tempoChange=false;
 (t.lines||[]).forEach(function(l){(l.staff||[]).forEach(function(s){(s.voices||[]).forEach(function(v){v.forEach(function(e){if(e.el_type==='tempo')tempoChange=true;});});});});
 var supported=profile.parsed.every(meterArranger.supported);
 var reason=supported?'':'Akkompagnement i denne taktart er under udvikling.';
 return {meter:m,n:m.num*8/m.den,source:source,fields:fields||{},profile:profile,supported:supported,tempoChange:tempoChange,message:reason};
}
function patterns(meta,c){var n=meta.n,compound=meta.meter.den===8,step=compound?3:2,second=compound?3:(n===6?4:Math.floor(n/4)*2);
 var bass=Array(n).fill('z'),chord=Array(n).fill('z');
 for(var i=0;i<n;i++){
  if(c.bass==='root'&&i===0||c.bass==='alternate'&&(i===0||i===second)||c.bass==='pulse'&&i%step===0||c.bass==='walking'&&i%1===0||c.bass==='bossa'&&(i===0||i===3||i===4||i===n-1))bass[i]='f';
  if(c.chords==='beats'&&i%step===0||c.chords==='offbeat'&&i%step===step-1||c.chords==='afterbeat'&&i>0&&i%step===0)chord[i]='c';
  if(c.chords==='arpeggio')chord[i]='GHIH'[i%4];
  if(c.chords==='jazzcomp'&&(n===6?(i===2||i===4):(i===2||i===5||i===n-1)))chord[i]='c';
  if(c.chords==='bossacomp'&&(i===0||i===3||i===6))chord[i]='c';
  if(c.chords==='balladcomp'&&(i===0||i===second))chord[i]='c';
 }
 var layers=[];
 function layer(pitch,when,vel){var hits=[],vols=[],str='';for(var j=0;j<n;j++){if(when(j)){str+='d';hits.push(pitch);vols.push(Math.round(c.drumVolume*(vel?vel(j):1)));}else str+='z';}if(hits.length)layers.push(str+' '+hits.join(' ')+' '+vols.join(' '));}
 if(c.drums==='pop'||c.drums==='waltz'){layer(36,function(i){return i===0||(c.drums==='pop'&&i===second);});if(c.drums==='pop')layer(38,function(i){return i%4===2;});layer(42,function(i){return c.drums==='pop'||i%step===0;},function(i){return i%step===0?.7:.45;});}
 if(c.drums==='shaker'||c.drums==='percussion')layer(70,function(){return true;},function(i){return i%step===0?.85:.5;});
 if(c.drums==='tabla'||c.drums==='tabla-theka'){
  // General MIDI hand-drum approximation to tabla bols (not acoustic tabla).
  layer(64,function(i){return i===0||i===second;},function(i){return i===0?.95:.72;});
  layer(60,function(i){return i>0&&i%step===0;},function(){return .60;});
  layer(61,function(i){return i%step===step-1;},function(){return .32;});
 }
 if(c.drums==='mridangam'){
  // Pedagogic Carnatic tala pulse: alternate bass and treble hand-drums, no western kit.
  layer(64,function(i){return i===0||(n>5&&i===second);},function(i){return i===0?.90:.66;});
  layer(63,function(i){return i%step===0&&i>0;},function(){return .62;});
  layer(62,function(i){return i%step===step-1;},function(){return .35;});
 }
 if(c.drums==='percussion'){layer(64,function(i){return i===0||i===second;});layer(63,function(i){return i===step-1||i===n-1;},function(){return .8;});}
 if(c.drums==='swing'||c.drums==='jazzwaltz'||c.drums==='brush'){
  layer(51,function(i){return i%2===0||(c.drums==='swing'&&(i===3||i===n-1));},function(i){return i%2===0?.60:.28;});
  layer(44,function(i){return i===2||(n>=8&&i===6);},function(){return .7;});
  if(c.drums==='brush')layer(38,function(i){return i===2||i===6;},function(){return .18;});
 }
 if(c.drums==='bossa'){
  layer(36,function(i){return i===0||i===4;},function(){return .56;});
  layer(37,function(i){return i===3||i===6;},function(){return .60;});
  layer(42,function(i){return i%2===0||i===3||i===7;},function(){return .32;});
 }
 return {bass:bass.join(''),chord:chord.join(''),drums:layers};}
// Instrument clefs and capo alter only engraving. Copy the concert audio's
// timing/pitch annotations onto the corresponding displayed notes for seeking.
function rhythmHeads(tune,clear){
 var found=false;
 (tune.lines||[]).forEach(function(line){(line.staff||[]).forEach(function(staff){(staff.voices||[]).forEach(function(voice){voice.forEach(function(event){
  if(event.style==='rhythm'){found=true;if(clear)delete event.style;}
 });});});});
 return found;
}
function rhythmChart(tune,fields){
 var mode=fields&&fields['abc-rhythm-playback'];
 if(mode==='written')return true;
 if(mode==='off')return false;
 var rhythm=false,melody=false;
 (tune.lines||[]).forEach(function(line){(line.staff||[]).forEach(function(staff){(staff.voices||[]).forEach(function(voice){voice.forEach(function(event){
  if(event.el_type!=='note'||!event.pitches||!event.pitches.length)return;
  if(event.style==='rhythm')rhythm=true;
  else if(event.pitches.length===1)melody=true;
 });});});});
 return rhythm&&!melody;
}
function notatedAudio(tune,setUpAudio,options,trackCount,writtenRhythm){
 // ABCJS needs chord recognition to voice written rhythm heads. Suppress its
 // automatic backing pattern instead, retaining the written attacks, ties,
 // dynamics and instrument on their original voice tracks.
 var audio=setUpAudio.call(tune,writtenRhythm?Object.assign({},options,{chordsOff:false,gchord:'z',bassvol:0,chordvol:0}):options);
 audio.tracks=audio.tracks.slice(0,trackCount);
 return audio;
}
function concertAudio(tune,raw,options,trackCount,writtenRhythm){
 var audio=notatedAudio(raw,raw.setUpAudio,options,trackCount,writtenRhythm),played=repeatPlanModule.collect(raw),shown=repeatPlanModule.collect(tune);
 var timing=['currentTrackWholeNotes','currentTrackMilliseconds','midiPitches','midiGraceNotePitches'];
 function notes(voice){return voice.measures.flatMap(function(m){return m.events.filter(function(e){return e.el_type==='note';});});}
 shown.voices.forEach(function(voice,index){
  if(!played.voices[index])return;
  var from=notes(played.voices[index]),to=notes(voice);if(from.length!==to.length)return;
  to.forEach(function(event,i){timing.forEach(function(key){delete event[key];if(from[i][key]!==undefined)event[key]=from[i][key];});});
 });
 return audio;
}
// A clicked rhythm head must audition the same arranged notes as Play.
// ABCJS otherwise leaves its original chord realization on midiPitches.
function stampRhythmAuditions(tune,sequence){
 repeatPlanModule.collect(tune).voices.forEach(function(voice,index){
  var notes=(sequence.tracks[index]||[]).filter(function(n){return n.cmd==='note'&&n.volume>0;}).slice().sort(function(a,b){return a.start-b.start||a.pitch-b.pitch;});
  voice.measures.forEach(function(measure){measure.events.forEach(function(event){
   if(event.el_type!=='note'||event.style!=='rhythm')return;
   var starts=Array.isArray(event.currentTrackWholeNotes)?event.currentTrackWholeNotes:[event.currentTrackWholeNotes],when=starts.find(Number.isFinite);
   if(!Number.isFinite(when))return;
   var lo=0,hi=notes.length;
   while(lo<hi){var mid=(lo+hi)>>1;if(notes[mid].start<when-.004)lo=mid+1;else hi=mid;}
   event.midiPitches=[];
   for(var at=lo;at<notes.length&&Math.abs(notes[at].start-when)<.004;at++)event.midiPitches.push(Object.assign({},notes[at],{huwabcPreviewPart:'voice:'+index}));
   event.huwabcRhythmVoiced=true;
  });});
 });
}
function rhythmAudition(tune,sourceChar){
 if(!tune||!Number.isFinite(sourceChar))return null;
 var found=null;
 repeatPlanModule.collect(tune).voices.some(function(voice){return voice.measures.some(function(measure){return measure.events.some(function(event){
  if(event.el_type==='note'&&event.huwabcRhythmVoiced&&event.startChar===sourceChar){found=(event.midiPitches||[]).map(function(n){return Object.assign({},n);});return true;}return false;
 });});});return found;
}
// Four-to-the-bar rhythm charts leave piano comping free. Written pushes,
// stops and held figures replace only those bars with the chart's real attacks.
function writtenPianoRhythm(ABC,source,c,baseCount,repeatPlan,hits,bars,preferredVoice){
 var reference=strip(ABC.parseOnly(source)[0]);repeatPlayback.install(reference,repeatPlan);
 var sourceAudio=notatedAudio(reference,reference.setUpAudio,{},baseCount,true),audio=voiceRouting.apply(sourceAudio,c,true),voices=[];
 (audio.tracks||[]).forEach(function(track,index){
  var mask=hits[index]||[];if(!mask.length)return;
  // The chart's written guitar role survives a mixer timbre change.
  var sourceGuitar=(sourceAudio.tracks[index]||[]).some(function(event){return (event.cmd==='program'||event.cmd==='note')&&[24,25,26,27,28].indexOf(Number(event.instrument))>=0;});
  var starts=new Set(mask.map(function(hit){return hit.start.toFixed(6);})),groups=[];
  track.filter(function(note){return note.cmd==='note'&&note.volume>0&&(sourceGuitar||[24,25,26,27,28].indexOf(Number(note.instrument))>=0)&&starts.has(note.start.toFixed(6));}).sort(function(a,b){return a.start-b.start;}).forEach(function(note){
   var group=groups[groups.length-1];if(!group||Math.abs(group.start-note.start)>.00002){group={start:note.start,duration:0};groups.push(group);}group.duration=Math.max(group.duration,Number(note.duration)||0);
  });if(groups.length)voices.push({index:index,groups:groups});
 });
 var voice=voices.find(function(v){return v.index===preferredVoice;})||voices[0];if(!voice)return null;
 return (bars||[]).map(function(bar){
  var attacks=voice.groups.filter(function(group){return group.start>=bar.start-.00002&&group.start<bar.end-.00002;});
  var regular=bar.meter.num===4&&bar.meter.den===4&&Math.abs(bar.duration-1)<.00002&&attacks.length===4&&attacks.every(function(hit,index){return Math.abs(hit.start-bar.start-index/4)<.00002&&Math.abs(hit.duration-.25)<.00002;});
  return {start:bar.start,end:bar.end,follow:!regular,attacks:attacks};
 });
}
function followWrittenPiano(events,seeds,rhythm,end){
 if(!rhythm)return events;
 var seedGroups=[];
 seeds.slice().sort(function(a,b){return a.start-b.start||a.pitch-b.pitch;}).forEach(function(note){var group=seedGroups[seedGroups.length-1];if(!group||Math.abs(group.start-note.start)>.00002){group={start:note.start,notes:[]};seedGroups.push(group);}group.notes.push(note);});
 var output=events.filter(function(note){return !rhythm.some(function(bar){return bar.follow&&note.start>=bar.start-.00002&&note.start<bar.end-.00002;});});
 rhythm.forEach(function(bar){if(!bar.follow)return;bar.attacks.forEach(function(hit){
  var lo=0,hi=seedGroups.length-1,index=-1;while(lo<=hi){var mid=(lo+hi)>>1;if(seedGroups[mid].start<=hit.start+.00002){index=mid;lo=mid+1;}else hi=mid-1;}
  var group=seedGroups[Math.max(0,index)];if(!group)return;
  var duration=Math.min(hit.duration,end-hit.start);if(!(duration>.00002))return;
  group.notes.forEach(function(note){output.push(Object.assign({},note,{start:hit.start,duration:duration,huwabcHarmonyStart:hit.start,huwabcWrittenRhythm:true}));});
 });});return output.sort(function(a,b){return a.start-b.start||a.pitch-b.pitch;});
}
// Resolve harmony roles from the performed score, not ABCJS's stateful f pattern.
var cadenceEps=.00002;
function harmonicAt(chords,time){var lo=0,hi=chords.length-1,found=null;while(lo<=hi){var mid=(lo+hi)>>1;if(chords[mid].start<=time+cadenceEps){found=chords[mid];lo=mid+1;}else hi=mid-1;}return found;}
function pitchesAt(notes,time,after){var lo=0,hi=notes.length-1,found=-1;while(lo<=hi){var mid=(lo+hi)>>1;if(notes[mid].start<time-cadenceEps){lo=mid+1;}else{found=mid;hi=mid-1;}}if(found<0)return [];var pos=notes[found].start;if(!after&&Math.abs(pos-time)>cadenceEps)return [];var result=[];for(var i=found;i<notes.length&&Math.abs(notes[i].start-pos)<cadenceEps;i++)result.push(notes[i]);return result;}
function chordPitchClass(letter,acc){return (({C:0,D:2,E:4,F:5,G:7,A:9,B:11,H:11}[letter.toUpperCase()]||0)+(acc==='#'?1:acc==='b'?-1:0)+12)%12;}
function slashInterval(h){var m=h&&/^([A-H])([#b]?)[^/]*\/([A-H])([#b]?)$/i.exec(h.name);return m?(chordPitchClass(m[3],m[4])-chordPitchClass(m[1],m[2])+12)%12:null;}
function noHarmony(h){return h&&/^(?:N\.?\s*C\.?|no\s*chord|tacet|break)$/i.test(h.name.trim());}
function chordRoot(h){return h&&/^[A-GH](?:#|b)?(?:$|[0-9mMajdDisaAuUgG+o°ø(\/\s-])/i.test(h.name)&&!noHarmony(h);}
function bassRegister(pitch,near){var choices=[];for(var p=28;p<=52;p++)if((p-pitch)%12===0)choices.push(p);return choices.sort(function(a,b){return Math.abs(a-near)-Math.abs(b-near)||a-b;})[0]||pitch;}
function explicitPulse(notes,seeds,clock){var bars=clock.bars||[],chords=clock.chords||[],barIndex=0,previous=null,phase=0;
 return notes.slice().sort(function(a,b){return a.start-b.start;}).map(function(note){
  while(barIndex+1<bars.length&&bars[barIndex+1].start<=note.start+cadenceEps){barIndex++;previous=null;phase=0;}
  var h=harmonicAt(chords,note.start),roots=pitchesAt(seeds,note.start,false);if(!chordRoot(h)||!roots.length)return note;
  if(!previous||previous.name!==h.name)phase=0;
  // Two root-only bars, then two alternating bars. Always re-establish the root on a chord change.
  var fifth=barIndex%4>=2&&phase%2===1,interval=slashInterval(h),pitch=roots[0].pitch+(interval!==null?interval:fifth?jazz.chordFifth(h.name):0);
  previous=h;phase++;return Object.assign({},note,{pitch:bassRegister(pitch,note.pitch),volume:fifth&&interval===null?Math.max(1,Math.round(note.volume*.86)):note.volume});
 });
}
function finishHarmony(parts,clock,roots,voicings){var bars=clock.bars||[],harmony=clock.chords||[];if(!bars.length||!harmony.length)return;
 var bar=bars[bars.length-1],end=bar.end,h=harmonicAt(harmony,end-cadenceEps*2);if(!chordRoot(h))return;
 var start=Math.max(bar.start,h.start),length=end-start;if(length<=cadenceEps)return;
 var root=pitchesAt(roots,start,true),voicing=pitchesAt(voicings,start,true);
 if(root.length&&root[0].start>=end-cadenceEps)root=[];if(voicing.length&&voicing[0].start>=end-cadenceEps)voicing=[];
 var harmonic=parts.some(function(p){return p.name==='Bas'&&root.length||p.name==='Akkorder'&&voicing.length;});if(!harmonic)return;
 function before(notes){return notes.filter(function(n){return n.start<start-cadenceEps;}).map(function(n){return Object.assign({},n,{duration:Math.min(n.duration,start-n.start)});}).filter(function(n){return n.duration>cadenceEps;});}
 parts.forEach(function(p){var tail=p.notes[p.notes.length-1];if(!tail)return;
  if(p.name==='Bas'&&root.length){var interval=slashInterval(h);p.notes=before(p.notes).concat([Object.assign({},tail,{start:start,duration:length*.96,gap:0,pitch:bassRegister(root[0].pitch+(interval===null?0:interval),tail.pitch),volume:Math.max(1,tail.volume)})]);}
  if(p.name==='Akkorder'&&voicing.length){p.notes=before(p.notes).concat(voicing.map(function(n){return Object.assign({},n,{start:start,duration:length*.96,gap:0});}));}
  if(p.name==='Slagtøj'){var hit=p.notes.filter(function(n){return n.start>=bar.start-cadenceEps&&n.start<=start+cadenceEps;}).find(function(n){return n.pitch===35||n.pitch===36;})||p.notes.find(function(n){return Math.abs(n.start-start)<cadenceEps;});p.notes=before(p.notes);if(hit)p.notes.push(Object.assign({},hit,{start:start,duration:Math.min(.10,length),gap:0}));}
 });
}


var END_EPS=.00002;
function pc(p){return ((p%12)+12)%12;}
function endingRegister(p,min,max,near){
 var best=null;for(var n=min;n<=max;n++)if(pc(n)===pc(p)&&(best===null||Math.abs(n-near)<Math.abs(best-near)))best=n;
 return best===null?Math.round(p):best;
}
function finalTonic(raw,repeatPlan){
 var collection=repeatPlanModule.collect(raw),voice=collection.voices[collection.selected];
 var index=repeatPlan.order[repeatPlan.order.length-1],measure=voice&&voice.measures[index],key=measure&&measure.header.key||raw.getKeySignature();
 var transpose=Number(raw.formatting&&raw.formatting.midi&&raw.formatting.midi.transpose&&raw.formatting.midi.transpose[0])||0;
 if(voice&&measure){
  voice.measures.slice(0,index+1).forEach(function(bar){bar.events.forEach(function(event){
   if(bar===measure&&event.el_type==='key')key=event;
   if(event.el_type==='midi'&&event.cmd==='transpose'&&event.params.length)transpose=Number(event.params[0])||0;
  });});
 }
 var root=key&&({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[key.root];
 if(!Number.isFinite(root))return null;
 var mode=String(key.mode||'').toLowerCase(),minor=/^(m$|min|dor|phr|aeo|loc)/.test(mode);
 return {pc:pc(root+(key.acc==='#'?1:key.acc==='b'?-1:0)+transpose),third:minor?3:4,fifth:/^loc/.test(mode)?6:7};
}
function endWindow(raw,rawBase,repeatPlan,playedTimeline,meta){
 var end=Number(rawBase.totalDuration)||0;
 var last=playedTimeline&&playedTimeline.bars[playedTimeline.bars.length-1];
 var index=repeatPlan.order[repeatPlan.order.length-1],notated=repeatPlan.written[index];
 var measure=last&&last.meter||meta.profile.parsed[meta.profile.parsed.length-1]||meta.meter;
 var group=measure.groups&&measure.groups[measure.groups.length-1]||(measure.den===8&&measure.num%3===0?3:1);
 var lastLength=last&&last.duration||notated&&notated.duration||measure.num/measure.den;
 var beat=Math.min(lastLength,group/measure.den,end);
 return end>END_EPS&&beat>END_EPS?{start:end-beat,end:end,duration:beat}:null;
}
function endingNotes(notes,bus,window,tonic){
 if(!notes.length||!window||bus!=='Slagtøj'&&!tonic)return notes;
 var last=notes.reduce(function(best,n){return !best||n.start>best.start? n:best;},null);
 // Use only an already enabled layer. Retain all earlier events, clipping a
 // sustained note at the closing attack. No timing is added to the score.
 var previous=notes.filter(function(n){return n.start<window.start-END_EPS;}).map(function(n){
  return n.start+n.duration>window.start?Object.assign({},n,{duration:window.start-n.start,gap:0}):n;
 });
 var vol=Math.max(1,Math.min(127,Math.round(Number(last.volume)||75)));
 var pitches;
 if(bus==='Lag')return previous;
 if(bus==='Bas'||bus==='Baslag')pitches=[endingRegister(tonic.pc,36,55,last.pitch)];
 else if(bus==='Akkorder'){
  var root=endingRegister(tonic.pc,48,59,54);
  pitches=[root,root+tonic.third,root+tonic.fifth];
 }else{
  var recent=notes.filter(function(n){return n.start>=window.start-1-END_EPS;});
  if(!recent.length)recent=notes.slice(-8);
  pitches=[Math.min.apply(null,recent.map(function(n){return n.pitch;}))];
 }
 var closing=pitches.map(function(pitch){return {cmd:'note',start:window.start,pitch:pitch,duration:window.duration*(bus==='Slagtøj'?.65:1),gap:0,volume:vol,instrument:last.instrument,huwabcEnding:true};});
 return previous.concat(closing).sort(function(a,b){return a.start-b.start||a.pitch-b.pitch;});
}
// ABCJS starts a whole new drum bar at every bar line, also when a verse ends
// with a short bar and the next begins with a pickup. The two patterns then
// sound on top of each other. Lay the plain bar out again: a short bar and the
// pickup after it share one.
function evenBeat(notes,plan,full){
 var eps=.0001,durations=plan.order.map(function(i){return plan.written[i].duration;});
 if(!notes.length||!durations.slice(1).some(function(d){return d<full-eps;}))return notes;
 var units=[],at=0;
 for(var i=0;i<durations.length;i++){
  var length=durations[i],start=at;at+=length;
  if(!i&&length<full-eps)continue;
  if(length<full-eps&&i+1<durations.length&&Math.abs(length+durations[i+1]-full)<eps){length=full;at=start+full;i++;}
  units.push({start:start,length:length});
 }
 var model=units.find(function(u){return Math.abs(u.length-full)<eps;});if(!model)return notes;
 var pattern=notes.filter(function(n){return n.start>=model.start-eps&&n.start<model.start+full-eps;});
 if(!pattern.length||units.some(function(u){return u.length>full+eps;}))return notes;
 return units.flatMap(function(u){return pattern.filter(function(n){return n.start-model.start<u.length-eps;}).map(function(n){
  var offset=n.start-model.start;return Object.assign({},n,{start:u.start+offset,duration:Math.min(n.duration,u.length-offset)});
 });});
}
// ---- New tempo along the way ---------------------------------------------
// The band is arranged at one steady tempo and then moved to the real clock.
// Positions in the source stay the same, so sections and chords still match.
function steadyTempo(source){
 var key=source.search(/^K:/m);if(key<0)return source;
 return source.slice(0,key)+source.slice(key).replace(/\[Q:[^\]\r\n]*\]/g,function(x){return ' '.repeat(x.length);}).replace(/^Q:/gm,'%:');
}
function noteTimes(tune){
 var out=[];repeatPlanModule.collect(tune).voices.forEach(function(voice){voice.measures.forEach(function(m){m.events.forEach(function(e){
  if(e.el_type!=='note')return;var at=Array.isArray(e.currentTrackWholeNotes)?e.currentTrackWholeNotes:[e.currentTrackWholeNotes];
  out.push(at.filter(Number.isFinite));
 });});});return out;
}
// Every note is known on both clocks. Between two notes the tempo is steady.
function tempoClock(steady,real,steadyEnd,realEnd){
 var a=noteTimes(steady),b=noteTimes(real),points=[{at:0,time:0}];
 a.forEach(function(list,i){if(b[i]&&b[i].length===list.length)list.forEach(function(at,j){points.push({at:at,time:b[i][j]});});});
 points.push({at:steadyEnd,time:realEnd});
 points=points.sort(function(x,y){return x.at-y.at||x.time-y.time;}).filter(function(x,i,all){return !i||x.at>all[i-1].at+.00002;});
 function time(at){
  var lo=0,hi=points.length-1;while(lo<hi-1){var mid=(lo+hi)>>1;if(points[mid].at<=at)lo=mid;else hi=mid;}
  var x=points[lo],y=points[hi];return hi===lo||y.at===x.at?x.time+at-x.at:x.time+(at-x.at)*(y.time-x.time)/(y.at-x.at);
 }
 return {time:time,note:function(n){var start=time(n.start);return Object.assign({},n,{start:start,duration:Math.max(0,time(n.start+n.duration)-start)});}};
}
// ---- A bar of another length now and then --------------------------------
// A song in four with one bar of two is still a song in four. The chosen style
// plays whole bars of the main meter, and a short bar takes what it has room for.
var regularStyles=['pop','calm','waltz','jazzwaltz','swing','bossa','samba','bossa-samba','jazzballad','slowjazzballad','piazzolla-tango'];
function regularBars(timeline){
 var played={},total=0,key=function(m){return m.num+'/'+m.den;};
 if(timeline.bars.some(function(b){return b.meter.groups;}))return null;
 timeline.bars.forEach(function(b){var k=key(b.meter);played[k]=played[k]||{meter:b.meter,time:0};played[k].time+=b.duration;total+=b.duration;});
 var main=Object.keys(played).map(function(k){return played[k];}).sort(function(a,b){return b.time-a.time;})[0];
 if(!main||main.time<total*.7)return null;
 var full=main.meter.num/main.meter.den,bars=[],lead=0,eps=.0001,list=timeline.bars;
 for(var i=0;i<list.length;i++){
  var b=list[i],length=b.duration,next=list[i+1];
  if(!i&&next&&key(b.meter)===key(main.meter)&&length<full-eps){lead=length;continue;}
  // The end of a verse and the pickup after it share one bar.
  if(length<full-eps&&next&&key(b.meter)===key(next.meter)&&Math.abs(length+next.duration-full)<eps){length=full;i++;}
  for(var at=0;at<length-eps;at+=full)bars.push({index:b.index,start:b.start+at,length:Math.min(full,length-at)});
 }
 return {meter:main.meter,full:full,lead:lead,bars:bars};
}
function regularSource(source,timeline,plan,form){
 var key=source.search(/^K:[^\r\n]*/m),head=source.slice(0,key).split(/\r?\n/).filter(function(l){return /^(?:X|T|C|R|Q):|^%%MIDI\s+transpose\b/i.test(l);});
 // Transposition may also stand below the key.
 var later=source.slice(key).match(/^%%MIDI\s+transpose[^\r\n]*/mi);if(later)head.push(later[0]);
 if(!/^X:/.test(head[0]||''))head.unshift('X:1');
 var lines=[],chords=timeline.chords,eps=.0001,marks=form&&form.sections.length>1?form.sections:[],mark=0;
 function bar(start,length,room){
  var inside=chords.filter(function(c){return c.start>=start-eps&&c.start<start+length-eps;}).map(function(c){return {at:Math.max(0,Math.round((c.start-start)*192)),name:String(c.name).replace(/"/g,'')};}),out='',end=Math.round(room*192);
  if(!inside.length||inside[0].at>0)inside.unshift({at:0,name:''});
  inside.forEach(function(c,i){var size=(i+1<inside.length?inside[i+1].at:end)-c.at;if(size>0)out+=(c.name?'"'+c.name+'"':'')+'z'+size;});return out;
 }
 if(plan.lead)lines.push(bar(0,plan.lead,plan.lead)+' |');
 plan.bars.forEach(function(b){
  while(mark<marks.length&&marks[mark].start<=b.index){if(/^[A-Z]$/i.test(marks[mark].id))lines.push('P:'+marks[mark].id);mark++;}
  lines.push(bar(b.start,b.length,plan.full)+' |');
 });
 return head.concat(['M:'+plan.meter.num+'/'+plan.meter.den,'L:1/192',source.slice(key).match(/^K:[^\r\n]*/)[0]],lines).join('\n')+'\n';
}
function regularParts(ABC,source,c,live,fields,timeline,analysis,styleName){
 var plan=regularBars(timeline);if(!plan)return null;
 var even=regularSource(source,timeline,plan,analysis),own=Object.assign({},fields,{'abc-ending-mode':'none','abc-rhythm-playback':'off'});
 delete own['abc-accompaniment-start-bar'];
 var made=prepare(ABC,ABC.parseOnly(even)[0],even,Object.assign({},c,{style:styleName,bassSource:'style',repeatCounts:{}}),live,own);
 if(made.message)return null;
 return made.parts.map(function(part){return Object.assign({},part,{notes:part.notes.flatMap(function(n){
  if(n.start<plan.lead-.0005)return [n];
  // A laid-back note may fall a hair before its bar line.
  var at=n.start-plan.lead,i=Math.min(plan.bars.length-1,Math.floor(at/plan.full+.001)),bar=plan.bars[i],inside=Math.max(0,at-i*plan.full);
  if(!bar||inside>=bar.length-.0005)return [];
  var held=bar.length<plan.full-.0001?Math.min(n.duration,bar.length-inside):n.duration;
  return [Object.assign({},n,{start:bar.start+inside,duration:held})];
 })});});
}
function prepare(ABC,tune,source,config,live,fields){
 var c=resolve(config,source,fields);if(live){c.enabled=true;c.bassVolume=c.chordVolume=c.drumVolume=100;}var repeatPlan=repeatPlanModule.build(ABC,source,c.repeatCounts),raw=strip(ABC.parseOnly(source)[0]);repeatPlayback.install(raw,repeatPlan);var meta=info(raw,source,fields),rawBase=raw.setUpAudio({chordsOff:true}),baseCount=rawBase.tracks.length,backings=[];
 var expression=/^% MuseScore expression$/m.test(source)?require('$:/plugins/huwiki/abc/score-expression.js'):null;
 var voicePlans=expression&&expression.compile(raw,source);
 if(expression)rawBase.tracks.forEach(function(track,i){expression.apply(track,voicePlans[i],false);});
 c=guitarLevels(c,config,source,fields,rawBase,raw);
 var arranged=null;
 if(meta.tempoChange&&meta.supported){
  var steady=steadyTempo(source),steadyTune=strip(ABC.parseOnly(steady)[0]);repeatPlayback.install(steadyTune,repeatPlan);
  var steadyBase=steadyTune.setUpAudio({chordsOff:true}),clock=tempoClock(steadyTune,raw,steadyBase.totalDuration,rawBase.totalDuration);
  arranged=prepare(ABC,ABC.parseOnly(steady)[0],steady,config,live,fields);
  backings=arranged.parts.map(function(part){return Object.assign({},part,{notes:part.notes.map(clock.note)});});
  meta.message=arranged.message;
 }
 // With the band already arranged, nothing more is generated below.
 var generating=meta.supported&&!arranged;
 // Notated voices remain independent of the accompaniment switch. A selected
 // score bass replaces generated bass; its original timing and pitches survive.
 var melodySource=raw;
 if(tune._huwabcLowerTreble){
  melodySource=notation.lowerTreble(strip(ABC.parseOnly(source)[0]));
  repeatPlayback.install(melodySource,repeatPlan);
 }
 var writtenRhythm=c.style!=='score-swing'&&rhythmChart(raw,fields);
 var missingBass=c.bassSource.indexOf('voice:')===0&&voiceRouting.selectedBass(c,baseCount)<0;
 if(c.bassSource!=='style'&&c.style!=='score-swing')c.bass='off';
 var styleName=c.style==='auto'?c.detectedStyle:c.style;
 var writtenSwing=writtenRhythm&&(styleName==='swing'||jazz.inferStyle(source,fields)==='swing'||/^Q:[^\r\n]*\bswing\b/im.test(source)||fields&&fields['abc-rhythm-style']==='freddie-green');
 var swingPlan=null,writtenHits=[];
 var slashSwing=styleName==='score-swing',scoreLayers=[];
 if(generating&&(styleName==='swing'||writtenSwing)&&!slashSwing){
  var swingTimeline=meterMap.build(ABC,raw,source,rawBase);
  swingPlan=swingVoicings.plan(swingTimeline.chords,{bars:swingTimeline.bars,transpose:raw.formatting&&raw.formatting.midi&&raw.formatting.midi.transpose&&raw.formatting.midi.transpose[0]});
  // Capture unfolded positions and source transpositions before another audio pass resets them.
  var swingVoices=repeatPlanModule.collect(raw).voices;
  var swingTiming=swingVoices.map(function(voice){
   var transpose=swingPlan.transpose;
   return voice.measures.flatMap(function(measure){return measure.events.flatMap(function(e){
    if(e.el_type==='midi'&&e.cmd==='transpose')transpose=Number(e.params[0])||0;
    if(e.el_type!=='note')return [];
    var starts=Array.isArray(e.currentTrackWholeNotes)?e.currentTrackWholeNotes:[e.currentTrackWholeNotes];
    return starts.filter(Number.isFinite).map(function(start){return {start:start,duration:e.duration,rhythm:e.style==='rhythm',transpose:transpose};});
   });}).sort(function(a,b){return a.start-b.start;});
  });
  var harmonyVoice=swingVoices.findIndex(function(voice){return voice.measures.some(function(measure){return measure.events.some(function(e){return (e.chord||[]).some(function(ch){return !ch.position||ch.position==='default';});});});});
  swingPlan.shifts=swingTiming[Math.max(0,harmonyVoice)]||[];
  if(writtenSwing)writtenHits=swingTiming.map(function(timing){return timing.filter(function(hit){return hit.rhythm;});});
 }
 var grooving=groove.is(styleName)&&groove.compatible(meta.profile).indexOf(styleName)>=0;
 if(groove.is(styleName)&&!grooving)withoutGroove(c);
 var useTimeline=grooving||meta.profile.changes||meta.profile.parsed.every(meterArranger.indianMeter)&&(c.bass==='india-root'||c.chords==='india-harp'||c.drums==='tabla-theka')||!!meterArranger.styles[styleName]||meta.profile.first&&meta.profile.first.explicit&&!(meta.meter.num===7&&meta.meter.den===8);
 var timeline=null,arrangedBars=[],regular=null;
 if(generating&&useTimeline){
  try{timeline=meterMap.build(ABC,raw,source,rawBase);}
  catch(error){generating=false;meta.message=error.message;}
 }
 var pat=generating&&!useTimeline?patterns(meta,c):null;
 if(slashSwing&&generating&&!useTimeline)timeline=meterMap.build(ABC,raw,source,rawBase);
 // These grooves need actual unfolded bars for pickups, voltas and N.C.
 // So does every style when the music begins with a pickup: beat one is the
 // first beat of the first whole bar.
 var wholeBar=meta.meter.num/meta.meter.den,opensWithPickup=repeatPlan.written.length>1&&repeatPlan.written[0].duration<wholeBar-.00002;
 var danceTimeline=!useTimeline&&(opensWithPickup||['pulse','alternate'].includes(c.bass)||styleName==='slowjazzballad'||c.bass==='balladroot'||c.chords==='slowballadcomp'||c.chords==='popballadcomp'||c.drums==='balladpulse'||styleName==='jazzwaltz'||c.drums==='jazzwaltz'||styleName==='piazzolla-tango'||c.bass==='tango332'||c.chords==='tango332')?meterMap.build(ABC,raw,source,rawBase):null;
 var playedTimeline=timeline||swingTimeline||danceTimeline;
 var beatOne=opensWithPickup?repeatPlan.written[0].duration:0;
 // Chord charts can contain only rests. Their duration still defines the
 // complete form, even when the notated melody has no sounding MIDI notes.
 var durationBars=Math.ceil((Number(rawBase.totalDuration)||0)/(meta.meter.num/meta.meter.den)-.0001);
 var barCount=playedTimeline?playedTimeline.bars.length:Math.max(durationBars,jazz.calcBars(rawBase.tracks.flat(),meta.meter)),analysis=jazz.form(source,barCount,meta.meter,c.form,playedTimeline&&playedTimeline.bars);
 if(playedTimeline)analysis.chords=playedTimeline.chords;
 // The bass needs the chord names for its fifths and for a written slash bass.
 else if(!analysis.chords&&c.enabled&&generating){try{analysis.chords=meterMap.build(ABC,raw,source,rawBase).chords;}catch(ignore){}}
 var jazzStyle=['swing','bossa','samba','bossa-samba','jazzballad','jazzwaltz'].includes(styleName)?styleName:null;
 var isBrazil=['bossa','samba','bossa-samba'].includes(styleName);var grooveConfig=Object.assign({},c,{feel:styleName==='swing'||styleName==='jazzballad'?c.feel:'four',swing:styleName==='swing',tempo:rawBase.tempo});
 function generated(options){var t=strip(ABC.parseOnly(source)[0]);rhythmHeads(t,true);repeatPlayback.install(t,repeatPlan);return t.setUpAudio(options).tracks.slice(baseCount).flatMap(function(tr){return tr.filter(function(e){return e.cmd==='note'&&e.volume>0;}).map(function(e){return Object.assign({},e,{pitch:Number(e.pitch),volume:Number(e.volume)});});});}
 function add(name,instrument,notes){
  if(!notes.length)return;
  if(name==='Slagtøj'&&c.drumSound!=='kit')notes=notes.map(function(note){return Object.assign({},note,{pitch:c.drumSound});});
  backings.push({name:name,instrument:instrument,notes:notes});
 }
 // The chord-symbol bass mode also works with existing fixed-meter styles.
 // Replace only their bass; retain their established comping and percussion.
 var writtenBass=null;
 if(generating&&!useTimeline&&c.enabled&&['written','pulse','alternate'].includes(c.bass)){
  try{
   var writtenTimeline=playedTimeline||meterMap.build(ABC,raw,source,rawBase);
   writtenBass=meterArranger.generate(styleName,writtenTimeline,analysis,Object.assign({},c,{chords:'off',drums:'off',metronome:false}),source,fields,
    generated({gchord:'G'.repeat(meta.n),chordprog:c.bassInstrument,chordvol:100,bassvol:0}),[],false,metronomeSounds).bass;
  }catch(error){generating=false;meta.message=error.message;}
 }
 if(useTimeline&&generating&&timeline&&meta.profile.changes&&!grooving&&!writtenRhythm&&regularStyles.indexOf(styleName)>=0&&(c.enabled||c.metronome||live)){
  // An unusual tune still has the plain pulse of its meters to fall back on.
  try{regular=regularParts(ABC,source,c,live,fields,timeline,analysis,styleName);}catch(ignore){regular=null;}
 }
 if(slashSwing){
  if(generating&&c.enabled&&timeline&&timeline.bars.every(b=>b.meter.num===4&&b.meter.den===4)){
   var swingEngine=require('$:/plugins/huwiki/abc/score-swing.js'),score=fields?.scoreSwingSource||source;
   var swingConfig=Object.assign({},c,{swingPercent:Math.min(75,Math.max(50,Number(fields?.['abc-swing'])||66))});
   scoreLayers=swingEngine.forSelection(ABC,source,score,swingConfig,function(){
    if(score===source)return swingEngine.arrange(raw,rawBase,source,timeline,analysis,swingConfig);
    var full=strip(ABC.parseOnly(score)[0]);
    repeatPlayback.install(full,repeatPlanModule.build(ABC,score,c.repeatCounts));
    var audio=full.setUpAudio({chordsOff:true}),clock=meterMap.build(ABC,full,score,audio);
    if(expression){
     var fullPlans=expression.compile(full,score);
     audio.tracks.forEach(function(track,i){expression.apply(track,fullPlans[i],false);});
    }
    var form=jazz.form(score,clock.bars.length,full.getMeterFraction(),c.form,clock.bars);
    return swingEngine.arrange(full,audio,score,clock,form,swingConfig);
   }).filter(function(layer){return layer.bus==='bass'?c.bass!=='off'&&c.bassSource!=='none':c.chords!=='off';});
  }
 }else if(regular){
  regular.forEach(function(part){if(part.notes.length)backings.push(part);});
 }else if(generating&&useTimeline){
  var allowed=meterArranger.compatible(meta.profile);
  if(meterArranger.styles[styleName]&&allowed.indexOf(styleName)<0)styleName='meter-follow';
  var maxTicks=Math.max.apply(null,timeline.bars.map(function(b){return Math.ceil(b.meter.num*8/b.meter.den);}));
  // G requests the chord root, not ABCJS's automatically alternating f bass.
  // This avoids applying a second fifth, and preserves transposition/slash bass.
  var parts=meterArranger.generate(styleName,timeline,analysis,c,source,fields,
   c.enabled&&c.bass!=='off'?generated({gchord:'G'.repeat(maxTicks),chordprog:c.bassInstrument,chordvol:100,bassvol:0}):[],
   c.enabled&&c.chords!=='off'?generated({gchord:'c'.repeat(maxTicks),chordprog:c.chordInstrument,chordvol:100,bassvol:0}):[],live,metronomeSounds);
  var band=null;
  if(grooving){
   // The groove plays what is left to it. Another pattern chosen in the mixer
   // comes from the arranger, as in any other style.
   band=groove.generate(styleName,timeline,analysis,c,source);
   if(c.bass==='groove')parts.bass=band.bass;if(c.chords==='groove')parts.chords=band.chords;if(/^groove/.test(c.drums))parts.drums=band.drums;
  }
  // Strings, horns and other instruments beside the bass and the chords.
  if(band)band.layers.forEach(function(layer){add(layer.bass?'Baslag':'Lag',layer.instrument,layer.notes);});
  add('Bas',c.bassInstrument,parts.bass);add('Akkorder',c.chordInstrument,grooving&&c.chords==='groove'?parts.chords:jazz.voiceLead(parts.chords));add('Slagtøj',128,parts.drums);add('Metronom',128,parts.metronome);arrangedBars=parts.bars;
 }else if(c.enabled&&generating){
  if(writtenBass&&!regular)add('Bas',c.bassInstrument,writtenBass);
  if(meta.meter.num===7&&meta.meter.den===8){
   var balkanStyle=balkan7.styles[styleName]?styleName:balkan7.autoStyle(source,fields);
   var balkanParts=balkan7.generate(balkanStyle,analysis,grooveConfig,source,
    c.bass!=='off'&&!['written','pulse','alternate'].includes(c.bass)&&c.bassVolume?generated({gchord:'G'.repeat(7),chordprog:c.bassInstrument,chordvol:c.bassVolume,bassvol:0}):[],
    c.chords!=='off'&&c.chordVolume?generated({gchord:'c'.repeat(7),chordprog:c.chordInstrument,chordvol:c.chordVolume,bassvol:0}):[]);
   if(c.bass!=='off'&&!['written','pulse','alternate'].includes(c.bass)&&c.bassVolume)add('Bas',c.bassInstrument,balkanParts.bass);
   if(c.chords!=='off'&&c.chordVolume)add('Akkorder',c.chordInstrument,jazz.voiceLead(balkanParts.chords));
   if(c.drums!=='off'&&c.drumVolume)add('Slagtøj',128,balkanParts.drums);
  } else {
  if(c.bass!=='off'&&!['written','pulse','alternate'].includes(c.bass)&&c.bassVolume){var bassNotes=generated({gchord:pat.bass,bassprog:c.bassInstrument,bassvol:c.bassVolume,chordvol:0});
   if(c.bass==='balladroot')bassNotes=slowBallad.bass(generated({gchord:'G'.repeat(meta.n),chordprog:c.bassInstrument,chordvol:c.bassVolume,bassvol:0}),playedTimeline,grooveConfig);
   if(c.bass==='tango332')bassNotes=jazz.tangoBass(generated({gchord:'G'.repeat(meta.n),chordprog:c.bassInstrument,chordvol:c.bassVolume,bassvol:0}),meta.meter,analysis,grooveConfig,source);
   if(c.bass==='walking')bassNotes=jazz.walk(generated({gchord:'G'.repeat(meta.n),chordprog:c.bassInstrument,chordvol:c.bassVolume,bassvol:0}),meta.meter,analysis,grooveConfig);
   if(isBrazil&&c.bass==='bossa')bassNotes=jazz.brazilBass(generated({gchord:'G'.repeat(meta.n),chordprog:c.bassInstrument,chordvol:c.bassVolume,bassvol:0}),meta.meter,analysis,grooveConfig,styleName);
   add('Bas',c.bassInstrument,bassNotes);}
  if(c.chords!=='off'&&c.chordVolume){
   var activeComp=c.chords==='slowballadcomp'||c.chords==='tango332'||c.chords==='jazzcomp'||c.chords==='bossacomp'||c.chords==='balladcomp';
   var compStyle=c.chords==='bossacomp'?'bossa':c.chords==='balladcomp'?'jazzballad':styleName==='jazzwaltz'?'jazzwaltz':'swing';
   var chordNotes=generated({gchord:activeComp?'c'.repeat(meta.n):pat.chord,chordprog:c.chordInstrument,chordvol:c.chordVolume,bassvol:0});
   // Preserve the selected source harmony across anticipations and timing variation.
   if(styleName==='swing'&&swingPlan)chordNotes.forEach(function(e){e.huwabcHarmonyStart=e.start;});
   var chordSeeds=chordNotes;
   if(c.chords==='slowballadcomp')chordNotes=slowBallad.chords(jazz.voiceLead(chordNotes),playedTimeline,grooveConfig);
   else if(c.chords==='tango332')chordNotes=jazz.tangoComp(chordNotes,meta.meter,analysis,grooveConfig,source);
   else if(isBrazil&&c.chords==='bossacomp')chordNotes=jazz.brazilComp(chordNotes,meta.meter,analysis,grooveConfig,styleName,source);
   else if(activeComp)chordNotes=jazz.comp(chordNotes,meta.meter,analysis,grooveConfig,compStyle,source);
   if(styleName==='swing'&&writtenSwing&&swingPlan&&c.chordInstrument>=0&&c.chordInstrument<=7&&c.chords!=='arpeggio'){
    var writtenComp=writtenPianoRhythm(ABC,source,c,baseCount,repeatPlan,writtenHits,swingTimeline.bars,harmonyVoice);
    chordNotes=followWrittenPiano(chordNotes,chordSeeds,writtenComp,rawBase.totalDuration);
   }
   if(styleName==='swing'&&swingPlan&&c.chords!=='arpeggio')chordNotes=swingVoicings.voice(chordNotes,swingPlan,{guitar:[24,25,26,27,28].includes(c.chordInstrument),pulse:c.chords==='beats'});
   else if(c.chords!=='arpeggio'&&c.chords!=='slowballadcomp')chordNotes=jazz.voiceLead(chordNotes);
   if(compStyle==='swing'&&activeComp&&c.chords!=='tango332'&&c.chords!=='slowballadcomp')chordNotes=chordNotes.filter(function(e){
    if(e.huwabcWrittenRhythm)return e.duration>.00002;
    if(Math.abs(((e.start-beatOne)*8%2+2)%2-1)<.010)e.start+=.038;
    var bar=playedTimeline&&playedTimeline.bars.find(function(b){return e.start>=b.start-.00002&&e.start<b.end-.00002;});
    var end=bar?bar.end:rawBase.totalDuration;
    (analysis.chords||[]).some(function(ch){if(ch.start>e.start+.00002){end=Math.min(end,ch.start);return true;}return false;});
    e.duration=Math.min(e.duration,end-e.start);return e.duration>.00002;
   });
   add('Akkorder',c.chordInstrument,chordNotes);}
  if(c.drums!=='off'&&c.drumVolume){var drumNotes=evenBeat(pat.drums.flatMap(function(p){return generated({chordsOff:true,drum:p});}),repeatPlan,meta.meter.num/meta.meter.den).sort(function(a,b){return a.start-b.start||a.pitch-b.pitch;});
    if(c.drums==='balladpulse')drumNotes=slowBallad.drums(playedTimeline,grooveConfig);
    else if(styleName==='swing'&&c.drums==='swing')drumNotes=jazz.swingDrums(meta.meter,analysis,grooveConfig,source);
    else if(c.drums==='jazzwaltz')drumNotes=jazz.jazzWaltzDrums(meta.meter,analysis,grooveConfig,source);
    else if(isBrazil)drumNotes=jazz.brazilDrums(meta.meter,analysis,grooveConfig,styleName,source);
    else if(jazzStyle)drumNotes=jazz.drumDynamics(drumNotes,meta.meter,analysis,grooveConfig,source);
    add('Slagtøj',128,drumNotes);}
  }
 }
 if(generating&&!useTimeline&&(live||c.metronome)){
  add('Metronom',128,evenBeat(generated({chordsOff:true,drum:metronomePattern(meta,c,live)}),repeatPlan,meta.meter.num/meta.meter.den));
 }
 var endingMode=fields&&fields['abc-ending-mode']||
  (typeof $tw!=='undefined'&&$tw.wiki&&$tw.wiki.getTiddlerText('$:/config/huwiki/abc/EndingMode','none'))||'none';
 // A traditional/fusion Indian rhythm keeps its own closing cycle and
 // written harmony rather than forcing a Western cadence.
 if(meterArranger.indianStyleName(styleName)||c.drums==='tabla-theka'||c.bass==='india-root')endingMode='none';
 // A real ending is applied only to generated harmony, never to the written score,
 // a deliberately unaccompanied style, or a terminal N.C. No extra playback bars.
 if(endingMode==='written'&&c.enabled&&generating&&!slashSwing&&backings.some(function(p){return p.name==='Bas'||p.name==='Akkorder';})){
  try{
   var closingClock=playedTimeline||meterMap.build(ABC,raw,source,rawBase);
   var closingTicks=Math.max(1,Math.ceil(meta.n),...closingClock.bars.map(function(b){return Math.ceil(b.meter.num*8/b.meter.den);}));
   var closingRoots=generated({gchord:'G'.repeat(closingTicks),chordprog:c.bassInstrument,chordvol:100,bassvol:0}).sort(function(a,b){return a.start-b.start;});
   var closingChords=backings.some(function(p){return p.name==='Akkorder';})?generated({gchord:'c'.repeat(closingTicks),chordprog:c.chordInstrument,chordvol:c.chordVolume,bassvol:0}).sort(function(a,b){return a.start-b.start||a.pitch-b.pitch;}):[];
   // ABCJS's fixed-meter generator can inherit the previous harmony into explicit N.C. passages.
   var silence=(closingClock.chords||[]).filter(noHarmony);
   if(silence.length)backings.forEach(function(p){if(p.name!=='Bas'&&p.name!=='Akkorder')return;p.notes=p.notes.filter(function(n){return !noHarmony(harmonicAt(closingClock.chords,n.start));}).map(function(n){var next=silence.find(function(h){return h.start>n.start+cadenceEps;});return next&&n.start+n.duration>next.start?Object.assign({},n,{duration:next.start-n.start}):n;}).filter(function(n){return n.duration>cadenceEps;});});
   finishHarmony(backings,closingClock,closingRoots,closingChords);
  }catch(ignore){/* Existing backing remains usable when its score has no reliable harmony timing. */}
 }
 // The opening bars may already carry their own written accompaniment.
 // Count performed visits, so the generated players wait through repetitions.
 var startBar=Number(fields&&fields['abc-accompaniment-start-bar']);
 if(!arranged&&Number.isInteger(startBar)&&startBar>1&&startBar<=repeatPlan.written.length){
  var first=repeatPlan.order.findIndex(function(index){return index>=startBar-1;});
  if(first>0){
   var startAt=repeatPlan.order.slice(0,first).reduce(function(time,index){
    return time+repeatPlan.written[index].duration;
   },0);
   backings=backings.filter(function(part){
    if(part.name==='Metronom')return true;
    part.notes=part.notes.filter(function(note){return note.start>=startAt-.00002;});
    return part.notes.length>0;
   });
  }
 }
 // Resolve on the tonic of the last performed key. Do not manufacture
 // harmony for percussion-only or deliberately silent arrangements.
 var ending=null;
 if(endingMode==='tonic'&&generating&&c.enabled){
  var closingWindow=endWindow(raw,rawBase,repeatPlan,playedTimeline,meta),tonic=finalTonic(raw,repeatPlan);
  var closingTimeline=playedTimeline;
  if(!closingTimeline){try{closingTimeline=meterMap.build(ABC,raw,source,rawBase);}catch(ignore){}}
  var lastHarmony=closingTimeline&&closingTimeline.chords&&closingTimeline.chords[closingTimeline.chords.length-1];
  var explicitSilence=lastHarmony&&/^(?:N\.?\s*C\.?|no\s*chord|tacet|break)$/i.test(lastHarmony.name.trim());
  if(closingWindow&&!explicitSilence){
   backings.forEach(function(part){if(part.name!=='Metronom')part.notes=endingNotes(part.notes,part.name,closingWindow,tonic);});
   // The score-swing mode may be playing a real written final part.
   // Change generated slash accompaniment only if it actually reaches the
   // final beat and contains no overlapping written notes in that voice.
   scoreLayers=scoreLayers.map(function(layer){
    var written=(rawBase.tracks[layer.index]||[]).some(function(n){return n.cmd==='note'&&n.volume>0&&n.start<closingWindow.end-END_EPS&&n.start+n.duration>closingWindow.start+END_EPS;});
    var active=layer.events.some(function(n){return n.start<closingWindow.end-END_EPS&&n.start+n.duration>closingWindow.start+END_EPS;});
    return written||!active?layer:Object.assign({},layer,{events:endingNotes(layer.events,layer.bus==='bass'?'Bas':'Akkorder',closingWindow,tonic)});
   });
   ending={start:closingWindow.start,end:closingWindow.end,tonic:tonic};
  }
 }
 // Restore only our previous arrangement decorator. The repeat decorator is
 // independently idempotent and must remain the underlying timing authority.
 if(tune._huwabcArrangementBase)tune.setUpAudio=tune._huwabcArrangementBase;
 strip(tune);repeatPlayback.install(tune,repeatPlan);var original=tune.setUpAudio;
 Object.defineProperty(tune,'_huwabcArrangementBase',{value:original,writable:true,configurable:true});
 delete tune.noteTimings;
 tune.setUpAudio=function(options){var audioOptions=Object.assign({},options,{chordsOff:true,drum:'',drumIntro:0}),sequence=tune._huwabcNotationProjected||tune.visualTranspose?concertAudio(tune,melodySource,audioOptions,baseCount,writtenRhythm):notatedAudio(tune,original,audioOptions,baseCount,writtenRhythm);
  if(expression)sequence.tracks.forEach(function(track,i){expression.apply(track,voicePlans[i],false);});
  var routing=c;
  if(c.bassSource.indexOf('voice:')===0)routing=Object.assign({},c,{bassInstrument:'source'});
  var base=voiceRouting.apply(sequence,routing,live);
  require('$:/plugins/huwiki/abc/audio-sequence.js').markGlides(base,source);
  if(expression){
   base.huwabcExpression={};
   base.tracks.forEach(function(track,i){
    var points=voicePlans[i]&&voicePlans[i].points;
    if(points&&points.length)base.huwabcExpression['voice:'+track.huwabcVoice]=points;
   });
  }
  if(writtenSwing&&swingPlan){base=swingVoicings.written(base,writtenHits,swingPlan);stampRhythmAuditions(tune,base);}
  for(const layer of scoreLayers){
   const dry=base.tracks[layer.index],program=dry.find(e=>e.cmd==='program');
   if(!program)continue;
   const key='score:'+layer.bus+':'+layer.index,gain=live?1:channelGain(key,c);
   const track=[Object.assign({},program),...layer.events.map(n=>Object.assign({},n,{instrument:program.instrument,volume:Math.round(n.volume*gain)}))];
   if(expression){
    expression.apply(track,voicePlans[layer.index],true);
    if(voicePlans[layer.index].points.length)base.huwabcExpression[key]=voicePlans[layer.index].points;
   }
   track.huwabcPart=key;base.tracks.push(track);
  }
  var used=require('$:/plugins/huwiki/abc/sequence-channels.js').compact(base.tracks);
  backings.forEach(function(part){var channel=9;if(part.instrument!==128){for(channel=0;channel<16&&(channel===9||used.has(channel));channel++);if(channel===16&&/lag$/i.test(part.name))return;if(channel===16)throw new Error('Der er ikke flere ledige MIDI-kanaler til akkompagnement.');used.add(channel);}var track=[{cmd:'text',type:'name',text:part.name},{cmd:'program',channel:channel,instrument:part.instrument}].concat(part.notes.map(function(n){return Object.assign({},n,{instrument:part.instrument});}));track.huwabcPart={Bas:'bassVolume',Baslag:'bassVolume',Akkorder:'chordVolume',Lag:'chordVolume','Slagtøj':'drumVolume',Metronom:'metronomeVolume'}[part.name];base.tracks.push(track);});return base;};
 return {tune:tune,message:[missingBass?'Den valgte basstemme findes ikke længere. Vælg bassens kilde igen.':'',c.enabled&&styleName==='ungrouped-11'?'Vælg en 11/8-stil eller angiv grupperingen i M:-feltet.':(c.enabled||c.metronome)?meta.message:''].filter(Boolean).join(' '),parts:backings,form:arranged?arranged.form:analysis,detectedStyle:styleName,timeline:timeline,bars:arrangedBars,warnings:(arranged?arranged.warnings:timeline?timeline.warnings:[]).concat(repeatPlan.warnings),repeatPlan:repeatPlan,ending:arranged&&arranged.ending?{start:clock.time(arranged.ending.start),end:clock.time(arranged.ending.end),tonic:arranged.ending.tonic}:ending};
}
// Independent WebAudio drone. It never reads chord symbols and therefore holds Sa
// through chord and form changes. Recorded loops, sample-built loops and legacy synths
// use the same gain/solo/reverb and transport lifecycle.
var currentDrone=null;
var saNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
var droneModes=[['sa','Sa'],['sa-pa','Sa – Pa'],['sa-ma','Sa – Ma']];
var droneTimbres=[['tanpura-recorded','Akustisk tanpura · optagelse (Sa–Pa / Sa–Ma)'],['tanpura-samples','Tanpura · samplemix'],['tanpura','Tanpura · plukkede strenge (syntetisk)'],['shruti','Shruti box · bælginstrument (syntetisk)']];
var droneRoots=[['auto','Følg K: (ABC-toneart)']].concat(saNames.map(function(x,i){return [String(i),x];}));
function droneTonic(source,setting){
 if(setting!=='auto'&&/^(?:[0-9]|1[01])$/.test(String(setting)))return Number(setting);
 var key=(String(source||'').match(/^K:\s*([A-Ga-g])([#b]?)/m)||[]);
 if(!key[1])return 0;
 var value={C:0,D:2,E:4,F:5,G:7,A:9,B:11}[key[1].toUpperCase()];
 return (value+(key[2]==='#'?1:key[2]==='b'?-1:0)+12)%12;
}
function createDrone(getConfig,getSource,getAudioContext){
 var audio=null,ownsAudio=false,master=null,droneRoom=null,interval=null,playing=false,signature='',pluckIndex=0,activeOscillators=[],sampleRequest=null,sampleStatus='idle';
 function config(){return clean(getConfig());}
 function tuning(c){
  var tonic=48+droneTonic(getSource(),c.droneSa),pitches=c.droneMode==='sa-pa'?[tonic+7,tonic,tonic,tonic-12]:c.droneMode==='sa-ma'?[tonic+5,tonic,tonic,tonic-12]:[tonic,tonic,tonic-12,tonic];
  return {tonic:tonic,pitches:pitches};
 }
 function isSample(c){return c.droneTimbre==='tanpura-recorded'||c.droneTimbre==='tanpura-samples';}
 function scale(){return .8;}
 function freq(midi){return 440*Math.pow(2,(midi-69)/12);}
 function signatureFor(c){return [droneTonic(getSource(),c.droneSa),c.droneMode,c.droneTimbre].join('|');}
 function schedulePluck(){
  if(!playing||!audio||!master)return;
  var c=config(),notes=tuning(c).pitches,at=audio.currentTime+.02,pitch=notes[pluckIndex++%notes.length];
  var envelope=audio.createGain(),filter=audio.createBiquadFilter();
  filter.type='lowpass';filter.frequency.setValueAtTime(2900,at);filter.frequency.exponentialRampToValueAtTime(1050,at+3.7);
  envelope.gain.setValueAtTime(.0001,at);envelope.gain.exponentialRampToValueAtTime(.22,at+.016);
  envelope.gain.exponentialRampToValueAtTime(.0001,at+3.9);
  filter.connect(envelope);envelope.connect(master);
  // Plucked-string harmonics and a softly buzzing jawari-like attack; synthetic approximation.
  var voices=activeOscillators,remaining=5;
  [[1,'sawtooth',.36,-1.4],[1,'triangle',.56,1.4],[2,'sine',.30,-1.0],[3,'sine',.20,.8],[5,'sine',.11,0]].forEach(function(part){
   var osc=audio.createOscillator(),g=audio.createGain();osc.type=part[1];osc.frequency.value=freq(pitch)*part[0];osc.detune.value=part[3];g.gain.value=part[2];
   osc.connect(g);g.connect(filter);voices.push(osc);
   osc.onended=function(){var i=voices.indexOf(osc);if(i>=0)voices.splice(i,1);osc.disconnect();g.disconnect();if(--remaining===0){filter.disconnect();envelope.disconnect();}};
   osc.start(at);osc.stop(at+3.92);
  });
 }
 function makeShruti(c){
  var pitches=tuning(c).pitches.filter(function(p,i,a){return a.indexOf(p)===i;});
  pitches.forEach(function(pitch,i){
   // Reed-like odd/even harmonics, plus gentle cyclic bellows pressure on each voice.
   var g=audio.createGain(),filter=audio.createBiquadFilter();
   g.gain.value=i===0?.068:.048;
   filter.type='lowpass';filter.frequency.value=1800;filter.Q.value=.55;filter.connect(g);g.connect(master);
   [[1,'sawtooth',.58,-1],[1,'triangle',.38,1.1],[2,'sine',.17,0]].forEach(function(part){
    var osc=audio.createOscillator(),vg=audio.createGain();osc.type=part[1];osc.frequency.value=freq(pitch)*part[0];osc.detune.value=part[3];vg.gain.value=part[2];
    osc.connect(vg);vg.connect(filter);osc.start();activeOscillators.push(osc);
   });
   var pump=audio.createOscillator(),amount=audio.createGain();pump.type='sine';pump.frequency.value=.29+i*.018;amount.gain.value=.014;
   pump.connect(amount);amount.connect(g.gain);pump.start();activeOscillators.push(pump);
  });
 }
 function stop(keepContext){
  if(sampleRequest){if(sampleRequest.abort)sampleRequest.abort();sampleRequest=null;}sampleStatus='idle';
  if(interval!==null){clearInterval(interval);interval=null;}
  playing=false;signature='';if(droneRoom){droneRoom.dispose();droneRoom=null;}
  var old=audio,g=master,close=ownsAudio&&!keepContext;audio=null;ownsAudio=false;master=null;
  if(currentDrone===api)currentDrone=null;
  if(old){
   var when=old.currentTime;
   try{if(g){g.gain.cancelScheduledValues(when);g.gain.setTargetAtTime(0,when,.025);}}catch(_ignore){}
   activeOscillators.forEach(function(osc){try{osc.stop(when+.12);}catch(_ignore){}});
   setTimeout(function(){try{if(g)g.disconnect();if(close)old.close().catch(function(){});}catch(_ignore){}},200);
  }
  activeOscillators=[];
 }
 function start(reuse){
  var c=config(),Audio=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext);
  if(!c.droneEnabled)return false;
  if(playing){configure();return true;}
  if(currentDrone&&currentDrone!==api)currentDrone.stop();
  try{
   // Reuse the running transport context. Opening another context from an
   // asynchronous playback callback can leave it suspended (notably Safari).
   var shared=reuse&&reuse.ctx||getAudioContext&&getAudioContext();
   if(shared&&shared.state!=='closed'){audio=shared;ownsAudio=!!(reuse&&reuse.owned);}
   else{if(!Audio)return false;audio=new Audio();ownsAudio=true;}
   master=audio.createGain();master.gain.value=Math.max(0,channelGain('droneVolume',c))*scale(c);
   master.connect(audio.destination);droneRoom=createRoom(audio);droneRoom.update([master],c.reverb/100);playing=true;signature=signatureFor(c);pluckIndex=0;currentDrone=api;
   // Resume inside the user gesture, before asynchronous asset decoding (iPad).
   if(audio.resume&&audio.state!=='running')audio.resume().catch(function(error){if(typeof console!=='undefined')console.warn('ABC drone: audio could not resume.',error);});
   if(isSample(c)){
    var ctx=audio,request=typeof AbortController==='function'?new AbortController():{},sig=signature;
    sampleRequest=request;sampleStatus='loading';
    DroneSamples.prepare(ctx,droneTonic(getSource(),c.droneSa),c.droneMode,c.droneTimbre,request.signal).then(function(data){
     if(!playing||audio!==ctx||sampleRequest!==request||signature!==sig)return;
     activeOscillators.push(DroneSamples.play(ctx,data,master));sampleStatus=data.kind;
    }).catch(function(error){
     if(!playing||audio!==ctx||sampleRequest!==request||signature!==sig)return;
     sampleStatus='fallback';master.gain.setTargetAtTime(channelGain('droneVolume',config())*scale(config()),ctx.currentTime,.02);
     if(typeof console!=='undefined')console.warn('ABC drone: sample could not be loaded; using synthesized tanpura.',error);
     schedulePluck();interval=setInterval(schedulePluck,1050);
    });
   }else if(c.droneTimbre==='shruti')makeShruti(c);else{schedulePluck();interval=setInterval(schedulePluck,1050);}
   return true;
  }catch(error){if(typeof console!=='undefined')console.warn('ABC drone: audio could not start.',error);stop();return false;}
 }
 function configure(){
  if(!playing)return;
  var c=config();
  if(!c.droneEnabled){stop();return;}
  if(signature!==signatureFor(c)){var reuse={ctx:audio,owned:ownsAudio};stop(true);start(reuse);return;}
  if(master&&audio){droneRoom.update([master],c.reverb/100);try{master.gain.setTargetAtTime(channelGain('droneVolume',c)*scale(c),audio.currentTime,.02);}catch(_ignore){}}
 }
 var api={start:start,stop:stop,configure:configure,isPlaying:function(){return playing;},status:function(){return sampleStatus;},destroy:stop};
 return api;
}

function E(tag,text){var e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
function mount(parent,fields,onChange,opened,viewState,onLive){
 viewState=viewState||{};
 if(currentDrone)currentDrone.stop(); // Switching to a new score must not leave the former drone sounding.
 var c=read(fields),drone=createDrone(function(){return c;},function(){return fields['abc-source']||'';}),box=E('section');box.className='huwabc-tabs-tools huwabc-accompaniment';box.setAttribute('aria-label','Akkompagnement og mixer');
 var controls={},outputs={},mixLabels={},channelWraps={},voicePanel=null,repeatPanel=null;
 var switches=E('div');switches.className='huwabc-player-switches';box.appendChild(switches);
 var l=E('label');l.className='huwabc-tabs-toggle';var enabled=E('input');enabled.type='checkbox';enabled.checked=c.enabled;l.appendChild(enabled);l.appendChild(E('span','Akkompagnement'));switches.appendChild(l);
 var ml=E('label');ml.className='huwabc-tabs-toggle';var metronome=E('input');metronome.type='checkbox';ml.appendChild(metronome);ml.appendChild(E('span','Metronom'));switches.appendChild(ml);
 var droneButton=E('button','Start drone');droneButton.type='button';droneButton.className='huwabc-btn huwabc-drone-toggle';switches.appendChild(droneButton);
 droneButton.addEventListener('click',function(){
  if(drone.isPlaying()){c.droneEnabled=false;c.backingModes.drone='mute';drone.stop();}
  else{c.droneEnabled=true;c.backingModes.drone='normal';if(!drone.start()){c.droneEnabled=false;c.backingModes.drone='mute';}}
  sync();emit(true);
 });
 metronome.addEventListener('change',function(){
  c.metronome=metronome.checked;c.backingModes.metronome=c.metronome?'normal':'mute';sync();emit(true);
 });
 var mixerToggle=E('button','Vis mixer og instrumenter');mixerToggle.type='button';mixerToggle.className='huwabc-btn huwabc-mixer-toggle';mixerToggle.setAttribute('aria-expanded','false');box.appendChild(mixerToggle);
 var mixer=E('div');mixer.className='huwabc-mixer';mixer.hidden=!viewState.mixer;mixer.setAttribute('role','group');mixer.setAttribute('aria-label','Mixer · lydstyrker og instrumenter');box.appendChild(mixer);
 // Open the one mixer to see all notated voices. Backing channels live in a compact lower fold.
 var voiceHost=E('div');voiceHost.className='huwabc-mixer-voices';mixer.appendChild(voiceHost);
 var accompChannels=E('details');accompChannels.className='huwabc-accomp-channels';accompChannels.setAttribute('data-huwabc-panel','channels');accompChannels.open=!!viewState.channels;
 accompChannels.appendChild(E('summary','Akkompagnement · øvrige lydkanaler'));
 var accompGrid=E('div');accompGrid.className='huwabc-accomp-channels-grid';accompChannels.appendChild(accompGrid);mixer.appendChild(accompChannels);
 mixerToggle.addEventListener('click',function(){mixer.hidden=!mixer.hidden;mixerToggle.textContent=mixer.hidden?'Vis mixer og instrumenter':'Skjul mixer og instrumenter';mixerToggle.setAttribute('aria-expanded',String(!mixer.hidden));});
 [['Melodi','melodyVolume'],['Bas','bassVolume'],['Akkorder','chordVolume'],['Trommer','drumVolume'],['Metronom','metronomeVolume'],['Drone','droneVolume']].forEach(function(p){
  var wrap=E('div');wrap.className='huwabc-mix-channel';
  var label=E('label');label.className='huwabc-mix-volume';var head=E('span',p[0]);var out=E('output');head.appendChild(out);label.appendChild(head);
  var slider=E('input');slider.type='range';slider.min=0;slider.max=100;slider.step=1;slider.setAttribute('aria-label',p[0]+' · lydstyrke');label.appendChild(slider);wrap.appendChild(label);accompGrid.appendChild(wrap);controls[p[1]]=slider;outputs[p[1]]=out;mixLabels[p[1]]=wrap;channelWraps[p[1]]=wrap;
  slider.addEventListener('input',function(){c[p[1]]=volume(slider.value,100);sync();emit(true);});
 });
 function editableConfig(){if(c.style==='auto'){c=resolve(c,fields['abc-source']||'',fields);c.style=c.detectedStyle;delete c.detectedStyle;}}
 function soundSelect(title,key,list,channel){var label=E('label');label.className='huwabc-mix-setting';label.appendChild(E('span',title));var sel=E('select');sel.className='huwabc-select';sel.setAttribute('aria-label',title);list.forEach(function(item){var opt=E('option',item[1]);opt.value=item[0];sel.appendChild(opt);});label.appendChild(sel);channelWraps[channel].appendChild(label);controls[key]=sel;sel.addEventListener('change',function(){if(key==='drums')editableConfig();c=withBackingSound(c,key,sel.value);if(key.indexOf('drone')===0)drone.configure();sync();emit(key.indexOf('drone')===0);});return sel;}
 soundSelect('Instrument','melodyInstrument',melodyInstruments,'melodyVolume');
 function backingPrograms(favorites){
  var voiceControls=require('$:/plugins/huwiki/abc/voice-controls.js');
  var used=new Set(favorites.map(function(entry){return entry[0];}));
  var options=favorites.slice();
  for(var i=0;i<128;i++)if(!used.has(i))options.push([i,voiceControls.programName(null,i)]);
  return options;
 }
 soundSelect('Instrument','bassInstrument',backingPrograms(bassInstruments),'bassVolume');
 soundSelect('Instrument','chordInstrument',backingPrograms(chordInstruments),'chordVolume');
 soundSelect('Rytme / percussion','drums',drums,'drumVolume');
 var metroSoundOptions=Object.keys(metronomeSounds).map(function(k){return [k,metronomeSounds[k].label];});
 soundSelect('Sa / grundtone','droneSa',droneRoots,'droneVolume');
 soundSelect('Droneinterval','droneMode',droneModes,'droneVolume');
 soundSelect('Droneklang','droneTimbre',droneTimbres,'droneVolume');
 var metroSound=soundSelect('Metronomlyd','metronomeSound',metroSoundOptions,'metronomeVolume');
 var metroAccentLabel=E('label');metroAccentLabel.className='huwabc-tabs-toggle huwabc-metro-accent';var metroAccent=E('input');metroAccent.type='checkbox';metroAccentLabel.appendChild(metroAccent);metroAccentLabel.appendChild(E('span','Beton første slag'));channelWraps.metronomeVolume.appendChild(metroAccentLabel);
 metroAccent.addEventListener('change',function(){c.metronomeAccent=metroAccent.checked;sync();emit();});
 var details=E('details');details.setAttribute('data-huwabc-panel','accompaniment');details.open=!!opened;details.appendChild(E('summary','Akkompagnement · konfigurator'));box.appendChild(details);var grid=E('div');grid.className='huwabc-form-grid';details.appendChild(grid);
 function field(label,key,list){var wrap=E('label');wrap.className='huwabc-field';wrap.appendChild(E('span',label));var s=E('select');s.className='huwabc-select';list.forEach(function(p){var o=E('option',p[1]);o.value=p[0];s.appendChild(o);});s.value=c[key];wrap.appendChild(s);grid.appendChild(wrap);controls[key]=s;s.addEventListener('change',function(){if(key==='bass'||key==='chords')editableConfig();if(key==='style')c=selectStyle(c,s.value);else{c[key]=s.value;c=clean(c);}drone.configure();sync();emit();});}
 var allowedStyles=compatibleStyles(fields['abc-source']||'');if(styles[c.style]&&allowedStyles.indexOf(c.style)<0)allowedStyles.push(c.style);
 field('Stil','style',[['auto','Automatisk efter ABC-kildens R: / genre']].concat(allowedStyles.map(function(k){return [k,styles[k].label];})).concat([['custom','Egen blanding · eksperimentel']]));
 if(!allowedStyles.length){var meterNotice=E('p','Denne taktart eller et taktartsskift kræver en senere version af akkompagnementsmotoren. Vi undgår at tilbyde inkompatible stilarter.');meterNotice.className='huwabc-muted';grid.appendChild(meterNotice);}
 field('Form','form',[['auto','Automatisk (P:, gentagelser, taktantal)'],['AABA','AABA – 32-takters sang'],['ABAC','ABAC – kontrasterende afslutning'],['AAB','AAB – gentaget A, derefter B'],['AB','AB – to dele'],['BLUES','Blues – 12 takter'],['FREE','Fri form – ét afsnit'],['none','Ingen formautomatik']]);
 field('Bas og trommer · feel','feel',[['form','Efter form og tempo: A=2, B=4'],['two','2-feel hele vejen'],['four','4-feel hele vejen']]);
 field('Basmønster','bass',basses);field('Akkordmønster','chords',chords);
 var indianHint=E('p','Traditionel indisk musik bruger melodi, fast drone og slagtøj. Bas/akkorder er slået fra i de traditionelle stilarter. Vælg fusion eller Egen blanding for vestlige akkorder.');indianHint.className='huwabc-muted';grid.appendChild(indianHint);
 var variationLabel=E('label');variationLabel.className='huwabc-field huwabc-variation';variationLabel.appendChild(E('span','Variation · sandsynlighed pr. frase/takt'));var variation=E('input');variation.type='range';variation.min='0';variation.max='100';variation.step='5';var variationOutput=E('output');variation.setAttribute('aria-label','Variation i procent');variationLabel.appendChild(variation);variationLabel.appendChild(variationOutput);grid.appendChild(variationLabel);
 variation.addEventListener('change',function(){c.variation=volume(variation.value,35);sync();emit();});variation.addEventListener('input',function(){variationOutput.textContent=variation.value+' %';});
 var reroll=E('button','Nyt arrangement');reroll.type='button';reroll.className='huwabc-btn';reroll.title='Lav en ny gentagelig variation med samme indstillinger';details.appendChild(reroll);reroll.addEventListener('click',function(){c.seed=(c.seed||0)+1;sync();emit();});
 var formInfo=E('p');formInfo.className='huwabc-muted huwabc-form-info';details.appendChild(formInfo);
 var hint=E('p');details.appendChild(hint);details.appendChild(E('p','Bas og akkorder følger becifringerne. Slagtøj kan spille alene. Mixeren ændrer lydstyrken under afspilning; dine valg gemmes med nodearket.'));
 function sync(){if(voicePanel)voicePanel.update(c);if(repeatPanel)repeatPanel.update(c);enabled.checked=c.enabled;metronome.checked=c.metronome;metroSound.value=c.metronomeSound;metroAccent.checked=c.metronomeAccent;variation.value=c.variation;variationOutput.textContent=c.variation+' %';Object.keys(controls).forEach(function(k){controls[k].value=c[k];});Object.keys(outputs).forEach(function(k){outputs[k].textContent=c[k]+' %';mixLabels[k].hidden=false;});droneButton.textContent=drone.isPlaying()?'Stop drone':'Start drone';droneButton.setAttribute('aria-pressed',String(drone.isPlaying()));hint.textContent=(c.enabled?'Akkompagnement er slået til.':'Akkompagnement er slået fra.')+(c.style==='auto'?' Automatisk forslag: '+(styles[resolve({style:'auto'},fields['abc-source']||'',fields).detectedStyle]||styles.pop).label+'.':'');}
 function emit(live){onChange({'abc-accompaniment':JSON.stringify(c)},details.open,{live:!!live,view:{mixer:!mixer.hidden,channels:!!accompChannels.open,repeats:!!(repeatPanel&&repeatPanel.element&&repeatPanel.element.open)}});}
 try{voicePanel=mountVoices(voiceHost,require('$:/plugins/huwiki/abc/vendor/abcjs.js'),fields['abc-source']||'',function(){return c;},function(next){c=clean(next);sync();emit(true);},{inline:true,onPreview:function(next){c=clean(next);drone.configure();if(typeof onLive==='function')onLive(c);}});}
 catch(error){var voiceNotice=E('p','Stemmerne kunne ikke læses. Kontrollér ABC-kilden.');voiceNotice.className='huwabc-muted';voiceHost.appendChild(voiceNotice);}
 // No extra fold: the six written parts are visible directly in the mixer.
 var repeatHost=E('div');box.appendChild(repeatHost);repeatPanel=mountRepeats(repeatHost,require('$:/plugins/huwiki/abc/vendor/abcjs.js'),fields['abc-source']||'',function(){return c;},function(next){c=clean(next);sync();emit(false);});
 if(repeatPanel&&repeatPanel.element){repeatPanel.element.open=!!viewState.repeats;repeatPanel.element.setAttribute('data-huwabc-panel','repeats');}
 mixerToggle.textContent=mixer.hidden?'Vis mixer og instrumenter':'Skjul mixer og instrumenter';mixerToggle.setAttribute('aria-expanded',String(!mixer.hidden));
 enabled.addEventListener('change',function(){c.enabled=enabled.checked;sync();emit();});sync();parent.appendChild(box);return {config:function(){return c;},details:details,element:box,setForm:function(info){if(info)formInfo.textContent='Registreret form: '+info.type+' · '+info.bars+' takter · '+info.reason+' ('+info.confidence+').';},setConfig:function(next,persist){
  c=clean(next);drone.configure();sync();if(typeof onLive==='function')onLive(c);
  if(persist)emit(true);
 },update:function(nextFields){
 var sourceChanged=(fields['abc-source']||'')!==(nextFields['abc-source']||'');
 fields=nextFields;c=read(fields);
 if(sourceChanged){
  var repeatOpen=!!(repeatPanel&&repeatPanel.element&&repeatPanel.element.open);
  voiceHost.textContent='';repeatHost.textContent='';
  try{voicePanel=mountVoices(voiceHost,require('$:/plugins/huwiki/abc/vendor/abcjs.js'),fields['abc-source']||'',function(){return c;},function(next){c=clean(next);sync();emit(true);},{inline:true,onPreview:function(next){c=clean(next);drone.configure();if(typeof onLive==='function')onLive(c);}});}catch(ignore){voicePanel=null;}
  repeatPanel=mountRepeats(repeatHost,require('$:/plugins/huwiki/abc/vendor/abcjs.js'),fields['abc-source']||'',function(){return c;},function(next){c=clean(next);sync();emit(false);});
  if(repeatPanel&&repeatPanel.element){repeatPanel.element.open=repeatOpen;repeatPanel.element.setAttribute('data-huwabc-panel','repeats');}
  var allowed=compatibleStyles(fields['abc-source']||'');if(styles[c.style]&&allowed.indexOf(c.style)<0)allowed.push(c.style);
  controls.style.textContent='';
  [['auto','Automatisk efter ABC-kildens R: / genre']].concat(allowed.map(function(k){return [k,styles[k].label];})).concat([['custom','Egen blanding · eksperimentel']]).forEach(function(pair){var opt=E('option',pair[1]);opt.value=pair[0];controls.style.appendChild(opt);});
 }
 drone.configure();sync();
},startDrone:function(){if(c.droneEnabled&&drone.start())sync();},stopDrone:function(){drone.stop();sync();},destroy:function(){drone.destroy();}};
}
// A volume, mute or solo change never rebuilds the score or running sound.
// An instrument change still requires regenerating samples on next playback.
function liveVoices(a,b){
 var left=voiceRouting.clean(a),right=voiceRouting.clean(b);
 var keys=new Set(Object.keys(left).concat(Object.keys(right)));
 return Array.from(keys).every(function(key){
  return (left[key] ? left[key].instrument : 'inherit') === (right[key] ? right[key].instrument : 'inherit');
 });
}
function liveKey(k,a,b){
 return k==='reverb'||/Volume$/.test(k)||k==='enabled'||k==='metronome'||k==='backingModes'||k.indexOf('drone')===0||
  (k==='voiceSettings'&&liveVoices(a.voiceSettings,b.voiceSettings))||JSON.stringify(a[k])===JSON.stringify(b[k]);
}
function liveConfigChange(before,after){
 var a=clean(before),b=clean(after);
 return Object.keys(Object.assign({},a,b)).every(function(k){return liveKey(k,a,b);});
}
function onlyVolumes(before,after){
 var a=Object.assign({},before),b=Object.assign({},after);
 delete a['abc-accompaniment'];delete b['abc-accompaniment'];
 var keys=Object.keys(a);
 if(keys.length!==Object.keys(b).length||keys.some(function(k){return JSON.stringify(a[k])!==JSON.stringify(b[k]);}))return false;
 var ca=read(before),cb=read(after);
 return Object.keys(Object.assign({},ca,cb)).every(function(k){return liveKey(k,ca,cb);});
}
// A Solo is global across notated voices, style bass/chords/drums and the
// metronome/drone. A master-disabled generated part cannot silence everything
// by keeping a stale Solo selected. Written bass uses its original voice bus.
function activeSolo(c){
 var v=voiceRouting.clean(c.voiceSettings),m=c.backingModes||backingModes(c);
 if(Object.keys(v).some(function(k){return v[k].mode==='solo';}))return true;
 return backingNames.some(function(k){
  if(m[k]!=='solo')return false;
  if(k==='metronome')return c.metronome;
  if(k==='drone')return c.droneEnabled;
  if(k==='bass')return c.bassSource!=='none'&&(c.bassSource!=='style'||c.enabled);
  return c.enabled;
 });
}
function channelGain(key,config){
 var c=clean(config),voices=c.voiceSettings,m=c.backingModes;
 var solo=activeSolo(c);
 if(key.indexOf('voice:')===0){
  var index=key.slice(6),v=voices[index]||{mode:'normal',volume:100};
  var routedBass=c.bassSource===key;
  if(v.mode==='mute'||routedBass&&m.bass==='mute')return 0;
  if(solo&&v.mode!=='solo'&&!(routedBass&&m.bass==='solo'))return 0;
  return v.volume/100*c[routedBass?'bassVolume':'melodyVolume']/100;
 }
 var scoreLayer=/^score:(bass|chords):(\d+)$/.exec(key);
 if(scoreLayer){
  var bus=scoreLayer[1],voice=voices[scoreLayer[2]]||{mode:'normal',volume:100};
  if(!c.enabled||voice.mode==='mute'||m[bus]==='mute'||(solo&&voice.mode!=='solo'&&m[bus]!=='solo'))return 0;
  return c.melodyVolume/100*voice.volume/100*c[bus==='bass'?'bassVolume':'chordVolume']/100;
 }
 var channel=backingBuses[key],mode=m[channel]||'normal';
 if(channel){
  if(mode==='mute'||solo&&mode!=='solo')return 0;
  if(channel==='metronome'&&!c.metronome||channel==='drone'&&!c.droneEnabled)return 0;
  if((channel==='bass'||channel==='chords'||channel==='drums')&&!c.enabled)return 0;
 }
 var amount=Number(c[key]);return Number.isFinite(amount)?amount/100:1;
}
// abcjs 6.7.2 normally combines every instrument into one buffer. Render equal-length
// stems, then route each through its own GainNode on one shared playback clock.
// Dry stems stay reusable. All sends in a mixer share one stereo room.
var impulses = new Map();
var roomSeconds = 1.9;
function roomImpulse(ctx) {
 var rate = ctx.sampleRate;
 if (impulses.has(rate)) return impulses.get(rate);
 var buffer = ctx.createBuffer(2, Math.ceil(rate * roomSeconds), rate);
 for (var channel = 0; channel < 2; channel++) {
  var data = buffer.getChannelData(channel), seed = 3197 + channel;
  for (var i = Math.round(rate * .023); i < data.length; i++) {
   seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
   data[i] = (seed / 2147483648 - 1) * .24 * Math.exp(-4.6 * i / rate);
  }
  [.029,.047,.071,.103].forEach(function(delay, index) {
   data[Math.round(rate * (delay + channel * .003))] += .9 / (index + 1);
  });
  // Unit-energy IR: 100% produces a clearly audible room at any sample rate.
  var energy=0;for(var j=0;j<data.length;j++)energy+=data[j]*data[j];
  var gain=.9/Math.sqrt(energy||1);for(var k=0;k<data.length;k++)data[k]*=gain;
 }
 impulses.set(rate, buffer);
 return buffer;
}
function createRoom(ctx, destination) {
 var convolver, wet, connected = new Set();
 function input() {
  if (!convolver && ctx && ctx.createConvolver) {
   convolver = ctx.createConvolver(); convolver.normalize=false; convolver.buffer = roomImpulse(ctx);
   wet = ctx.createGain(); wet.gain.value = 1;
   convolver.connect(wet); wet.connect(destination || ctx.destination);
  }
  return convolver;
 }
 return {
  input: input,
  update: function(sources, amount) {
   amount = Math.min(1, Math.max(0, Number(amount) || 0));
   if (!wet) {
    if (!amount || !sources.length || !input()) return;
    wet.gain.value=amount;
   }
   sources.forEach(function(source) {
    if (!connected.has(source)) {source.connect(convolver); connected.add(source);}
   });
   wet.gain.setTargetAtTime(amount, ctx.currentTime, .018);
  },
  dispose: function() {
   if (convolver) {connected.forEach(function(source){try{source.disconnect(convolver);}catch(_ignore){}});convolver.disconnect(); wet.disconnect();}
   connected.clear(); convolver = wet = null;
  }
 };
}
exports.createRoom=createRoom;
exports.roomSeconds=roomSeconds;
// Place written dynamics before the independent mixer fader. Seeking into a
// held note starts the curve at that position, including its remaining ramp.
function expressionInput(ctx,destination,sequence,key,secondsPerWhole,when,offset,nodes){
 var points=sequence.huwabcExpression&&sequence.huwabcExpression[key];
 if(!points||!points.length)return destination;
 var gain=ctx.createGain();
 require('$:/plugins/huwiki/abc/score-expression.js').schedule(gain.gain,points,secondsPerWhole,when,offset);
 gain.connect(destination);nodes.push(gain);return gain;
}
exports.expressionInput=expressionInput;

function layOwn(buffer,events,secondsPerWhole){
 var rate=buffer.sampleRate,sides=[];for(var c=0;c<buffer.numberOfChannels;c++)sides.push(buffer.getChannelData(c));
 events.forEach(function(e){
  var data=percussionSounds.samples(e.huwabcSound,rate),at=Math.round(e.start*secondsPerWhole*rate),level=.42*e.volume/96;
  sides.forEach(function(out){for(var i=0,n=Math.min(data.length,out.length-at);i<n;i++)out[at+i]+=data[i]*level;});
 });
}
function createMixer(ABC,getConfig){
 var synth=new ABC.synth.CreateSynth(),prime=synth.prime,stop=synth.stop,gains=[],expressionNodes=[],keys=[],room=null;
 synth.stop=function(){
  (synth.directSource||[]).forEach(function(source){source.onended=null;});
  return stop.apply(synth,arguments);
 };
 synth.prime=async function(){var full=synth.flattened,groups={melodyVolume:[]},buffers=[],result;
  if(full.huwabcExpression&&!full.huwabcSwingExpression&&synth.options?.swing>50){
   full=require('$:/plugins/huwiki/abc/reserve-mixer.js').alignSwingExpression(full,synth.options.swing,synth.meterFraction?.den,synth.options.drumIntro?0:synth.pickupLength||0);
  }
  full.tracks.forEach(function(t){var key=t.huwabcVoice!==undefined?'voice:'+t.huwabcVoice:(t.huwabcPart||'melodyVolume');var points=full.huwabcExpression&&full.huwabcExpression[key];
   var events=points&&points.length?t.map(function(e){return e.huwabcDryVelocity===undefined||!(e.volume>0)?e:Object.assign({},e,{volume:e.huwabcDryVelocity});}):t;
   (groups[key]||(groups[key]=[])).push(events);});keys=Object.keys(groups);
  try{for(var i=0;i<keys.length;i++){// Cajon and egg shaker are made in the browser and laid into the same buffer.
   // Under ABCJS's own swing the times move inside the library: then the nearest
   // General MIDI drum plays instead.
   var own=synth.options&&synth.options.swing>50?[]:groups[keys[i]].flatMap(function(t){return t.filter(function(e){return e.cmd==='note'&&e.volume>0&&percussionSounds.has(e.huwabcSound);});});
   var mine=new Set(own);
   synth.flattened=Object.assign({},full,{tracks:own.length?groups[keys[i]].map(function(t){return t.map(function(e){return mine.has(e)?Object.assign({},e,{volume:0}):e;});}):groups[keys[i]]});
   result=await prime.call(synth);if(own.length&&synth.audioBuffers[0])layOwn(synth.audioBuffers[0],own,synth.millisecondsPerMeasure/1000/synth.meterSize);buffers.push(synth.audioBuffers[0]);}synth.audioBuffers=buffers.filter(Boolean);return result;}finally{synth.flattened=full;}
 };
 synth.setVolumes=function(){var ctx=ABC.synth.activeAudioContext();if(!ctx)return;if(room)room.update(gains,getConfig().reverb/100);gains.forEach(function(g,i){g.gain.setTargetAtTime(channelGain(keys[i],getConfig()),ctx.currentTime,.015);});};
 synth.disposeMixer=function(){if(room){room.dispose();room=null;}expressionNodes.forEach(function(g){g.disconnect();});expressionNodes=[];gains.forEach(function(g){g.disconnect();});gains=[];};
 synth._kickOffSound=function(seconds){var ctx=ABC.synth.activeAudioContext();synth.stop();synth.disposeMixer();synth.isRunning=true;
  var when=ctx.currentTime,secondsPerWhole=synth.millisecondsPerMeasure/1000/synth.meterSize;
  synth.directSource=synth.audioBuffers.map(function(buffer,i){
   var gain=ctx.createGain();gain.gain.value=channelGain(keys[i],getConfig());gain.connect(ctx.destination);gains.push(gain);
   var source=ctx.createBufferSource();source.buffer=buffer;
   source.connect(expressionInput(ctx,gain,synth.flattened,keys[i],secondsPerWhole,when,seconds||0,expressionNodes));
   return source;
  });
  room=createRoom(ctx);room.update(gains,getConfig().reverb/100);
  synth.directSource.forEach(function(source){source.start(when,seconds);});
  var current=synth.directSource[0];
  if(synth.onEnded&&current)current.onended=function(){
   if(synth.isRunning&&synth.directSource[0]===current)synth.onEnded(synth.callbackContext);
  };
 };
 return synth;
}
function mountVoices(parent,ABC,source,getConfig,onChange,options){return require('$:/plugins/huwiki/abc/voice-controls.js').mount(parent,ABC,source,getConfig,onChange,options);}
function mountRepeats(parent,ABC,source,getConfig,onChange){return require('$:/plugins/huwiki/abc/repeat-controls.js').mount(parent,ABC,source,getConfig,onChange);}
exports.finalTonic=finalTonic;exports.rhythmAudition=rhythmAudition;exports.mountRepeats=mountRepeats;exports.repeatPlan=repeatPlanModule;exports.mountVoices=mountVoices;exports.voiceRouting=voiceRouting;exports.basses=basses;exports.chords=chords;exports.drums=drums;
exports.withStyle=withStyle;exports.grooves=groove.styles;exports.selectStyle=selectStyle;exports.withBackingSound=withBackingSound;exports.channelGain=channelGain;exports.activeSolo=activeSolo;exports.backingModes=backingModes;exports.liveConfigChange=liveConfigChange;exports.createDrone=createDrone;exports.droneModes=droneModes;exports.droneTimbres=droneTimbres;exports.droneRoots=droneRoots;exports.createMixer=createMixer;exports.onlyVolumes=onlyVolumes;exports.clean=clean;exports.resolve=resolve;exports.read=read;exports.styles=styles;exports.metronomeSounds=metronomeSounds;exports.metronomePattern=metronomePattern;exports.prepare=prepare;exports.mount=mount;exports.patterns=patterns;exports.info=info;exports.meterProfile=meterProfile;exports.compatibleStyles=compatibleStyles;
})();
