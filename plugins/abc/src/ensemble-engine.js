/*\
title: $:/plugins/huwiki/abc/ensemble-engine.js
type: application/javascript
module-type: library
\*/
(function(root,factory){if(typeof exports==='object')Object.assign(exports,factory());else root.BigBandScore=factory();})(typeof window!=='undefined'?window:this,function(){
'use strict';
const playbackDefaults={playArea:"all",reverb:0,volumes:{},youtube:{}};
function length(q){let n=q*4;const nearest=Math.round(n);if(Math.abs(n-nearest)<1e-7)n=nearest;return n===4?'':n===2?'/':n===1?'/4':n===3?'3/4':n===6?'3/2':n===8?'2':n===12?'3':n===16?'4':fraction(q);}
function fraction(q){let den=1;while(Math.abs(q*den-Math.round(q*den))>1e-8&&den<1024)den*=2;if(Math.abs(q*den-Math.round(q*den))>1e-8)throw Error('Denne nodelængde kan ikke gengives sikkert.');const num=Math.round(q*den);return den===1?String(num):(num===1?'':String(num))+'/'+den;}
function abcPitch(step,oct,alter){return (alter===0?'=':alter>0?'^'.repeat(alter):'_'.repeat(-alter))+(oct>=5?step.toLowerCase()+"'".repeat(oct-5):step+','.repeat(4-oct));}
function pitch(e,p,mode){if(p.id==='DR')return abcPitch(e.step,e.octave,0).slice(1);if(mode==='written'||p.id==='BASS'||p.id==='GTR')return abcPitch(e.step,e.octave,e.alter);const ds={AS1:-5,AS2:-5,TS1:-8,TS2:-8,BS:-12,TP1:-1,TP2:-1,TP3:-1,TP4:-1,GTR:-7,BASS:-7};const lift=['TS1','TS2'].includes(p.id)?12:0;let idx=lift/12*7+e.octave*7+'CDEFGAB'.indexOf(e.step)+(ds[p.id]||0),oct=Math.floor(idx/7),step='CDEFGAB'[(idx%7+7)%7];const natural=12*(oct+1)+{C:0,D:2,E:4,F:5,G:7,A:9,B:11}[step];return abcPitch(step,oct,e.midi+lift-natural);}
function chord(name,shift){if(!shift)return name;const names=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];return name.replace(/(^|\/)([A-G])([b#]?)/g,function(_,pre,step,acc){let v={C:0,D:2,E:4,F:5,G:7,A:9,B:11}[step]+(acc==='#'?1:acc==='b'?-1:0);return pre+names[(v+shift+120)%12];});}
function select(score,selection){if(!selection||selection==='all')return score.parts;if(Array.isArray(selection))return score.parts.filter(p=>selection.includes(p.id));return score.parts.filter(p=>p.id===selection||p.section===selection);}
// Group adjacent visible parts. Join barlines only within wind sections;
// rhythm instruments retain separate barlines to leave room for chord symbols.
function staffGroups(parts){
 const groups=[];
 for(const part of parts){const previous=groups[groups.length-1];
  if(previous&&part.section&&previous[0].section===part.section)previous.push(part);else groups.push([part]);
 }
 return groups.map(group=>{
  const join=['saxes','trumpets','trombones'].includes(group[0].section)?' | ':' ';
  return group.length>1?'['+group.map(p=>p.id).join(join)+']':group[0].id;
 }).join(' ');
}
function notation(p,mode,from){
 // The small 8 is the sole octave playback instruction; do not combine it
 // with another -12 MIDI transpose. Written Bb/Eb parts keep their transposition.
 if(p.id==='BASS'||p.id==='GTR')return {clef:p.clef+'-8',transpose:0};
 if(mode==='concert'&&['TS1','TS2'].includes(p.id))return {clef:'treble-8',transpose:0};
 if(mode==='concert'&&p.id==='BS')return {clef:'bass',transpose:0};
 return {clef:p.id==='PNO'&&from===4?'bass':p.clef,transpose:mode==='written'?p.shift:0};
}
// Original measure numbers stay stable; the performance order is separate.
function performancePlan(from,to,cPasses){
 const count=cPasses===undefined?1:Number(cPasses);
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to>68||from>to)throw Error('Ugyldigt taktudsnit.');
 if(!Number.isInteger(count)||count<1||count>8)throw Error('Vælg 1–8 gennemspilninger af C.');
 if(count===1||to<37||from>52)return [{from,to,pass:1}];
 const plan=[];if(from<37)plan.push({from,to:36,pass:1});
 for(let pass=1;pass<=count;pass++)plan.push({from:Math.max(from,37),to:Math.min(to,52),pass,section:'C'});
 if(to>52)plan.push({from:53,to,pass:1});return plan;
}
function generate(score,options){options=options||{};const ps=select(score,options.selection),mode=options.mode||'concert',from=options.from||1,to=Math.min(68,options.to||68);if(!ps.length)throw Error('Vælg mindst én stemme.');if(from<1||from>to)throw Error('Ugyldigt taktudsnit.');let out=['X:1','% PROOFREAD 2026-12-03: all 1156 part-measures visually compared with original PDF.','% Same-assistant separate visual pass, not a second human review. See report for engraving/playback limits.','T:'+score.title,'T:'+(mode==='written'?'Skrevne stemmer':'C-partitur')+' · takt '+from+'–'+to,'M:4/4','L:1/4','Q:"Slow swing" 1/4=102','%%score '+staffGroups(ps),'%%MIDI gchordoff','U:s=!style=rhythm!','U:h=!style=harmonic!','%%barnumbers 1','%%partsbox 1','%%setbarnb '+from,'%%annotationfont Times-Italic 12'];
if(Number(options.cPasses)>1)out.splice(5,0,'T:Spilleaftale — hele orkestret: C (takt 37–52) spilles '+options.cPasses+' gange i alt');
for(const p of ps){const n=notation(p,mode,from);out.push('V:'+p.id+' name="'+p.name+'" snm="'+p.id+'" clef='+n.clef+(n.transpose?' transpose='+n.transpose:''));}
out.push('K:C');
for(const p of ps){out.push('V:'+p.id,'[K:'+(mode==='written'?p.key:'C')+']','%%MIDI program '+(p.program===128?0:p.program));if(p.id==='DR'){out.push('%%MIDI channel 10','%%percmap F 36','%%percmap e 38','%%percmap d 47','%%percmap c 45','%%percmap f 50','%%percmap g 49');}
 let line=[];
 for(const m of p.measures.filter(m=>m.number>=from&&m.number<=to)){
  // Rehearsal marks own the next system in every part. In particular, an
  // eight-bar layout must not leave the section boundary inside one voice's
  // extra horizontal space for its part label. This changes line breaks only.
  if(!options.fixedBars&&score.rehearsals[m.number]&&line.length){out.push(line.join(' '));line=[];}
  if(options.editing)out.push('% Takt '+m.number);
  const memory={};function notePrint(n){const raw=pitch(n,p,mode);if(p.id==='DR')return raw;const match=raw.match(/^([_=^]+)([A-Ga-g][,']*)$/),note=match[2],acc=match[1],key=mode==='written'?p.key:'C',defaultAcc=(key==='A'?'FCG':key==='D'?'FC':'').includes(note[0].toUpperCase())?'^':'=',before=Object.hasOwn(memory,note)?memory[note]:defaultAcc;memory[note]=acc;return (before===acc&&n.accidental===null?'':acc)+note;}let tokens=[];if(p.id==='PNO'&&m.number===4)tokens.push('[K:C clef=bass]');if(p.id===ps[0].id&&m.number===from)tokens.push('"^Takt '+from+'"');if(score.rehearsals[m.number]&&p.id===ps[0].id)tokens.unshift('[P:'+score.rehearsals[m.number]+']');if(m.hairpin)tokens.push(m.hairpin==='crescendo'?'!<(!':'!>(!');
  if(Number(options.cPasses)>1&&p.id===ps[0].id&&m.number===37)tokens.push('"^Aftale: hele orkestret, C '+options.cPasses+' gange i alt"');
  if(Number(options.cPasses)>1&&p.id===ps[0].id&&m.number===52)tokens.push('"^Efter denne takt: til C; sidste gang videre"');
  if(p.section==='trumpets'&&m.number===1)tokens.push('"^In hat"');
  if(p.section==='trumpets'&&m.number===4)tokens.push('"^Bucket"');
  for(const text of m.texts||[])tokens.push('"^'+text+'"');
  if(p.section==='trumpets'&&m.number===51)tokens.push('"^Open"');
  if(p.id==='PNO'&&m.number===1)tokens.push('"^Piano solo — pedal G"');
  if(p.id==='TS1'&&m.number===36)tokens.push('"^Solo"');
  if(['GTR','PNO'].includes(p.id)&&m.number===66)tokens.push('"^Piano only"');
  const groups=[];for(const e of m.events){const g=groups[groups.length-1];if(g&&Math.abs(g[0].beat-e.beat)<1e-7)g.push(e);else groups.push([e]);}
  for(let gi=0;gi<groups.length;gi++){
   const g=groups[gi],e=g[0];
   if(['GTR','PNO'].includes(p.id)||(p.id==='TS1'&&m.number>=37&&m.number<=51))for(const c of m.chords.filter(c=>Math.abs(c.beat-e.beat)<1e-7))tokens.push('"'+chord(c.name,mode==='written'&&p.id==='TS1'?2:0)+'"');
   if(e.tuplet&&(e.tupletStart===true||(e.tupletStart===undefined&&gi%3===0)))tokens.push('(3');
   let dur=length(e.tuplet?.5:e.duration),v='';
   if(e.kind==='rest')v=e.annotations.map(a=>'!'+a+'!').join('')+'z'+dur;
   else if(e.kind==='slash')v=e.annotations.map(a=>'!'+a+'!').join('')+(options.hideSoloRhythm&&p.id==='TS1'?'x':'sB')+dur;
   else {const effects=(e.effects||[]).map(a=>a==='fall'?'"_fall"':a==='trem3'?'"^Rulle"':a==='glissando('?'"^Glissando"!glissando(!':'!'+a+'!').join('');const pre=effects+'('.repeat(e.slurStart||0)+e.annotations.map(a=>a==='fp'?'"_fp"':a==='staccato'?'.':'!'+a+'!').join('');v=pre+(g.length>1?'['+g.map(n=>notePrint(n)).join('')+']':notePrint(e))+dur+(e.tie&&!(m.number===to&&gi===groups.length-1)?'-':'')+')'.repeat(e.slurEnd||0);}
   const prev=gi?groups[gi-1][0]:null;if(prev&&e.beam&&prev.beam&&JSON.stringify(e.beam)===JSON.stringify(prev.beam)&&!e.tuplet)tokens[tokens.length-1]+=v;else tokens.push(v);
   // Preserve the printed quarter-note comping slash; place the anticipated harmony after it.
   if(['GTR','PNO'].includes(p.id))for(const c of m.chords.filter(c=>c.beat>e.beat+1e-7&&c.beat<e.beat+e.duration-1e-7))tokens.push('y "'+c.name+'"y');
  }
  if(m.hairpin)tokens.push(m.hairpin==='crescendo'?'!<)!y':'!>)!y');
  // Restore the piano's treble clef before the closing double bar, as printed.
  if(p.id==='PNO'&&m.number===4)tokens.push('[K:C clef=treble]');
  line.push(tokens.join(' ')+' '+(m.number===68?'|]':[4,20,36,52].includes(m.number)?'||':'|'));
  if(line.length===(options.barsPerLine||4)||m.number===to){out.push(line.join(' '));line=[];}
 }
}
return out.join('\n')+'\n';}
function audioSource(source){ // Slash symbols and the piano-only guitar cue have no prescribed pitches.
 return source.replace(/sB(\d+(?:\/\d+)?|\/\d*)?/g,(_,n)=>'z'+(n||''));
}
function dynamics(part,tempo){const sec=60/tempo,changes=[],levels={ppp:.18,pp:.25,p:.35,mp:.5,mf:.7,f:1,ff:1.2,fff:1.4};let value=.5;const points=[{time:0,value,kind:'set',source:'initial estimate'}];
for(const m of part.measures){for(const e of m.events)for(const a of e.annotations||[])if(Object.hasOwn(levels,a)||a==='fp')changes.push({time:((m.number-1)*4+e.beat)*sec,kind:a});if(m.hairpin)changes.push({time:(m.number-1)*4*sec,kind:m.hairpin,duration:4*sec});}
changes.sort((a,b)=>a.time-b.time);for(const c of changes){if(c.kind==='fp'){points.push({time:c.time,value:1,kind:'set',source:'fp attack'},{time:c.time+.12,value:.35,kind:'linear',source:'fp release'});value=.35;}else if(c.kind==='crescendo'||c.kind==='diminuendo'){points.push({time:c.time,value,kind:'set',source:c.kind});value=Math.min(1.2,Math.max(.15,value*(c.kind==='crescendo'?2:.5)));points.push({time:c.time+c.duration,value,kind:'linear',source:c.kind});}else{value=levels[c.kind];points.push({time:c.time,value,kind:'set',source:c.kind});}}
return points.sort((a,b)=>a.time-b.time);}
function envelopeAt(points,time){let prev=points[0];for(let i=1;i<points.length;i++){const p=points[i];if(p.time>time){if(p.kind==='linear'&&p.time>prev.time)return prev.value+(p.value-prev.value)*(time-prev.time)/(p.time-prev.time);return prev.value;}prev=p;}return prev.value;}
function scheduleGain(param,points,offset,when,duration,scale){param.setValueAtTime(envelopeAt(points,offset)*scale,when);for(const p of points)if(p.time>offset&&p.time<=offset+duration){const t=when+p.time-offset;if(p.kind==='linear')param.linearRampToValueAtTime(p.value*scale,t);else param.setValueAtTime(p.value*scale,t);}const next=points.find(p=>p.time>offset+duration);if(next?.kind==='linear')param.linearRampToValueAtTime(envelopeAt(points,offset+duration)*scale,when+duration);}
// The displayed part and the audible ensemble are independent in practice mode.
function practiceParts(score,options={}){
 const {mode='normal',own='AS1',rhythm=true,picked=[]}=options;
 if(mode==='normal')return score.parts.filter(p=>picked.includes(p.id));
 const player=score.parts.find(p=>p.id===own);if(!player)throw Error('Ukendt øvestemme.');
 if(mode==='own')return [player];
 return score.parts.filter(p=>p.id!==own&&(mode==='custom'?picked.includes(p.id):
   p.section==='rhythm'?rhythm:mode==='all'||p.section===player.section));
}
// Pedal indications are source instructions, never invented triad symbols.
function harmonyChart(score){
 const chart={chords:[],measures:[],noteTimes:{},source:'PNO'};
 const piano=score.parts.find(p=>p.id==='PNO');let previous='';
 for(const m of piano.measures){let entries=m.chords.map(c=>({...c,kind:'chord'}));
  if(m.number<=3)entries=[{beat:0,name:'Pedal G · klaversolo',kind:'instruction'}];
  else if(m.number===4&&!entries.length)entries=m.events.map(e=>({beat:e.beat,name:e.kind==='rest'?'Pause':e.kind==='note'?e.step+(e.alter===-1?'♭':e.alter===1?'♯':'')+e.octave+' (bastone)':'Klaveranvisning',kind:'instruction'}));
  else if(!entries.length&&previous)entries=[{beat:0,name:previous,kind:'continued'}];
  const row={number:m.number,chords:[]};for(const e of entries){const c={...e,index:chart.chords.length,measure:m.number,time:m.number-1+e.beat/4};chart.chords.push(c);row.chords.push(c);if(e.kind==='chord')previous=e.name;}
  chart.measures.push(row);
 }return chart;
}
return {playbackDefaults,practiceParts,harmonyChart,performancePlan,generate,select,chord,pitch,notation,audioSource,dynamics,envelopeAt,scheduleGain};
});
