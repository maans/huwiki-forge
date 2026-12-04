/*\
title: $:/plugins/huwiki/abc/ensemble-edit.js
type: application/javascript
module-type: library
\*/
(function(root,factory){if(typeof exports==='object')Object.assign(exports,factory());else root.BigBandEdit=factory();})(typeof window!=='undefined'?window:this,function(){
'use strict';
const copy=x=>JSON.parse(JSON.stringify(x));
function parse(A,source,parts){const parser=new A.test.Parse();parser.parse(source);if((parser.getWarnings()||[]).length)throw Error('ABC-fejl: '+parser.getWarnings().join(' · ').replace(/<[^>]*>/g,''));const tune=parser.getTune(),out=parts.map(()=>[]),pending=parts.map(()=>[]),trackIndices=[],switches=[];source.replace(/(?:^V:\s*|\[V:\s*)([^\s\]]+)[^\n\]]*/gm,(text,id,at)=>{switches.push({id,at});return text;});
 for(const line of tune.lines)if(line.staff){if(line.staff.length!==parts.length)throw Error('Bevar de valgte stemmer og deres V:-linjer.');line.staff.forEach((staff,displayIndex)=>{const event=staff.voices.flat().find(e=>e.el_type==='note'&&Number.isInteger(e.startChar)),id=event?switches.filter(v=>v.at<=event.startChar).at(-1)?.id:null,pi=id?parts.findIndex(p=>p.id===id):displayIndex;if(pi<0)throw Error('Ukendt stemme i nodeudsnittet.');trackIndices[pi]=displayIndex;if(staff.voices.length!==1)throw Error('Flere understemmer på samme system understøttes ikke her.');for(const e of staff.voices[0]){if(e.el_type==='bar'){if(!['bar_thin','bar_thin_thin','bar_thin_thick'].includes(e.type))throw Error('Repetitioner styres under Spilleaftaler.');out[pi].push(pending[pi]);pending[pi]=[];}else if(e.el_type==='note')pending[pi].push(e);else if(!['midi','key','clef','part','meter','tempo'].includes(e.el_type))throw Error('Denne ABC-konstruktion understøttes ikke i partitureditoren: '+e.el_type);}});}
 if(out.some((bars,i)=>bars.length!==68||pending[i].length))throw Error('Bevar alle 68 takter i hver valgt stemme.');return {tune,bars:out,trackIndices};}
function fixed(source){return source.split('\n').filter(l=>/^(?:[A-Za-z]:|%%)/.test(l)).join('\n')+'\n'+(source.match(/\[(?:K|V|P|M|L|Q):[^\]]*\]/g)||[]).join('\n');}
function tidy(x){return JSON.parse(JSON.stringify(x,(k,v)=>['startChar','endChar','barNumber','verticalPos','startBeam','endBeam'].includes(k)?undefined:v));}
function marks(events){return events.flatMap(e=>[...(e.chord||[]).map(c=>['text',c.position,c.name]),...(e.decoration||[]).map(d=>['decoration',d])]);}
function update(A,E,score,config,source,baseline){const parts=E.select(score,config.selection);if(fixed(source)!==fixed(baseline))throw Error('Bevar overskrifter, instrumenter, tonearter, formmærker og MIDI-indstillinger. Ret kun selve noderne.');const before=parse(A,baseline,parts),after=parse(A,source,parts),neutral=parse(A,source,parts);
 // ABCJS supplies sounding pitches, with its own accidental and clef rules.
 // Remove ties and ornaments only in this throwaway analysis, so each written
 // notehead has an individual MIDI onset to map back to the score model.
 for(const line of neutral.tune.lines)for(const st of line.staff||[])for(const voice of st.voices)for(const e of voice)if(e.el_type==='note'){if(e.gracenotes)throw Error('Forslagsnoder kan ikke gemmes i denne editor endnu.');e.decoration=[];for(const p of e.pitches||[]){delete p.startTie;delete p.endTie;delete p.startSlur;delete p.endSlur;}}
 const sequence=neutral.tune.setUpAudio({chordsOff:true}),next=copy(score),changes=[];
 for(let pi=0;pi<parts.length;pi++){const part=parts[pi],target=next.parts.find(p=>p.id===part.id),notes=sequence.tracks[neutral.trackIndices[pi]].filter(e=>e.cmd==='note');
  for(let mi=0;mi<68;mi++){const original=before.bars[pi][mi],events=after.bars[pi][mi];if(JSON.stringify(tidy(original))===JSON.stringify(tidy(events)))continue;
   if(JSON.stringify(marks(original))!==JSON.stringify(marks(events)))throw Error(part.name+' takt '+(mi+1)+': Bevar dynamik, becifringer, tekst og udførelsestegn i denne editor. Toner, pauser, rytmer og buer kan redigeres.');
   const m=copy(part.measures[mi]),decoded=[];let beat=0,mult=1,beam=0,beamId=0;
   for(const e of events){if(e.rest?.type==='spacer')continue;if(e.startTriplet){if(e.startTriplet!==3||Math.abs(e.duration-.125)>1e-8)throw Error('Kun ottendedelstrioler understøttes her.');mult=e.tripletMultiplier;}
    if(e.style&&!['rhythm','x','harmonic','normal'].includes(e.style))throw Error('Ukendt nodehovedtype.');
    const duration=e.duration*4*mult;if(!(duration>0)||beat+duration>4+1e-6)throw Error(part.name+' takt '+(mi+1)+': Takten skal indeholde præcis fire fjerdedelsslag.');
    const kind=e.rest?'rest':e.style==='rhythm'?'slash':'note',pitches=e.pitches||[],at=notes.filter(n=>Math.abs(n.start-(mi+beat/4))<1e-6).sort((a,b)=>a.pitch-b.pitch),sorted=pitches.slice().sort((a,b)=>a.pitch-b.pitch);
    if(kind==='note'&&at.length!==pitches.length)throw Error(part.name+' takt '+(mi+1)+' slag '+(beat+1)+': Nodehøjderne kunne ikke kobles sikkert til afspilningen.');
    if(e.startBeam)beam=++beamId;
    for(let i=0;i<(kind==='note'?sorted.length:1);i++){const p=sorted[i],event={kind,beat,duration,annotations:[],effects:[],accidental:null,slurStart:0,slurEnd:0,beam:beam?[mi,beam]:null,x:null,y:null};
     for(const dec of e.decoration||[]){if(['slide','mordent','glissando(','glissando)'].includes(dec))event.effects.push(dec);else if(!['crescendo(','crescendo)','diminuendo(','diminuendo)'].includes(dec))event.annotations.push(dec);}
     for(const c of e.chord||[]){if(c.position==='below'&&c.name==='fp')event.annotations.push('fp');if(c.position==='below'&&c.name==='fall')event.effects.push('fall');if(c.position==='above'&&c.name==='Rulle')event.effects.push('trem3');}
     if(e.style==='x')event.effects.push('style=x');if(mult!==1){event.tuplet=true;event.tupletStart=!!e.startTriplet;}
     if(kind==='note'){const ds={AS1:-5,AS2:-5,TS1:-1,TS2:-1,BS:-12,TP1:-1,TP2:-1,TP3:-1,TP4:-1},d=p.pitch+28-(config.mode==='concert'?(ds[part.id]||0):0),octave=Math.floor(d/7),step='CDEFGAB'[(d%7+7)%7],natural=12*(octave+1)+{C:0,D:2,E:4,F:5,G:7,A:9,B:11}[step],midi=at[i].pitch;
      Object.assign(event,{step,octave,midi,alter:part.id==='DR'?0:midi-part.shift-natural,accidental:p.accidental||null,tie:!!p.startTie,slurStart:(p.startSlur||[]).length,slurEnd:(p.endSlur||[]).length});if(Math.abs(event.alter)>2)throw Error('Fortegnet kunne ikke omsættes sikkert.');const ranges={AS1:[49,81],AS2:[49,81],TS1:[44,76],TS2:[44,76],BS:[36,68],TP1:[52,82],TP2:[52,82],TP3:[52,82],TP4:[52,82],TB1:[40,72],TB2:[40,72],TB3:[40,72],TB4:[40,72],GTR:[40,83],PNO:[21,108],BASS:[28,67]},r=ranges[part.id];if(r&&(midi<r[0]||midi>r[1]))throw Error(part.name+' takt '+(mi+1)+': Tonen er uden for instrumentets normale referenceområde.');
     }else Object.assign(event,{step:'B',octave:4,alter:0});decoded.push(event);
    }
    beat+=duration;if(e.endTriplet)mult=1;if(e.endBeam)beam=0;
   }
   if(Math.abs(beat-4)>1e-6)throw Error(part.name+' takt '+(mi+1)+': Takten har '+beat+' fjerdedelsslag; der skal være 4.');m.events=decoded;m.edited=true;target.measures[mi]=m;changes.push({part:part.id,measure:mi+1});
  }
 }
 next.userEdits={date:new Date().toISOString(),changes};return {score:next,changes};}
function fingerprint(s){let h=2166136261;for(const c of JSON.stringify(s.parts))h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0).toString(16);}
function patch(original,current){const changes=[];for(let pi=0;pi<original.parts.length;pi++)for(let mi=0;mi<68;mi++)if(JSON.stringify(original.parts[pi].measures[mi])!==JSON.stringify(current.parts[pi].measures[mi]))changes.push({part:original.parts[pi].id,measure:mi+1,value:current.parts[pi].measures[mi]});return {version:1,title:original.title,sourceId:fingerprint(original),changes};}
function restore(original,patch){if(patch.version!==1||patch.title!==original.title||patch.sourceId!==fingerprint(original)||!Array.isArray(patch.changes))throw Error('Rettelserne hører ikke til dette partitur.');const result=copy(original);for(const c of patch.changes){const p=result.parts.find(p=>p.id===c.part);if(!p||!Number.isInteger(c.measure)||c.measure<1||c.measure>68||c.value.number!==c.measure||!Array.isArray(c.value.events))throw Error('Ugyldig rettelsesfil.');let end=0;const groups=new Map();for(const e of c.value.events){if(!['note','rest','slash'].includes(e.kind)||!Number.isFinite(e.beat)||!Number.isFinite(e.duration)||e.duration<=0||!Array.isArray(e.annotations)||!Array.isArray(e.effects||[]))throw Error('Ugyldige nodehændelser i rettelsesfilen.');if(e.kind==='note'&&(!Number.isInteger(e.midi)||e.midi<0||e.midi>127||!'CDEFGAB'.includes(e.step)||!Number.isInteger(e.octave)||!Number.isInteger(e.alter)))throw Error('Ugyldig tone i rettelsesfilen.');if(groups.has(e.beat)&&Math.abs(groups.get(e.beat)-e.duration)>1e-6)throw Error('Uens akkordlængder i rettelsesfilen.');groups.set(e.beat,e.duration);}for(const [beat,duration] of [...groups].sort((a,b)=>a[0]-b[0])){if(Math.abs(beat-end)>1e-6)throw Error('Ugyldig taktlængde i rettelsesfilen.');end+=duration;}if(Math.abs(end-4)>1e-6)throw Error('Takten skal have fire slag.');p.measures[c.measure-1]={...p.measures[c.measure-1],events:copy(c.value.events),edited:true};}return result;}
return {update,patch,restore};
});
