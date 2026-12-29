// Monophonic trial only. One complete bar or more, quarter-note beat.
// swing is the position of the offbeat, 0.5 straight or e.g. 2/3 swung.
function pitch(n){
 const octave=Math.floor(n/12)-1;
 const letter=['C','^C','D','^D','E','F','^F','G','^G','A','^A','B'][n%12];
 // Explicit naturals cancel a preceding accidental in the same bar.
 return (letter.startsWith('^')?'':'=')+letter+(octave<4?',':"'").repeat(Math.abs(octave-4));
}
export function draft(events,{beats,bpm,swing,seconds}){
 if(![2,3,4].includes(beats)||!Number.isFinite(bpm)||bpm<30||bpm>240||
    !Number.isFinite(swing)||swing<0.5||swing>0.75||!Number.isFinite(seconds)||seconds<=0||seconds>60)
  throw Error('Invalid meter, tempo, swing or selection');
 const beat=60/bpm,width=beats*2,bars=Math.round(seconds/(beat*beats));
 if(!bars||Math.abs(seconds-bars*beat*beats)>1e-6)throw Error('Choose complete bars');
 const grid=Array.from({length:bars*width+1},(_,i)=>(Math.floor(i/2)+(i%2?swing:0))*beat);
 const nearest=t=>grid.reduce((a,v,i)=>Math.abs(v-t)<Math.abs(grid[a]-t)?i:a,0);
 const slots=grid.slice(1).map(()=>[]),issues=[],timing=[];
 for(const [index,note] of events.entries()){
  const {startTimeSeconds:t,durationSeconds:d,pitchMidi:m,amplitude:a}=note;
  if(!Number.isInteger(m)||m<21||m>108||!Number.isFinite(t)||!Number.isFinite(d)||t<0||d<=0||t+d>seconds||
    !Number.isFinite(a)||a<0.35){issues.push({index,reason:'check source'});continue;}
  const start=nearest(t),end=nearest(t+d);
  if(start>=end||Math.max(Math.abs(grid[start]-t),Math.abs(grid[end]-(t+d)))>beat*0.2){
   issues.push({index,reason:'timing uncertain'});continue;
  }
  for(let i=start;i<end;i++)slots[i].push(index);
  timing.push({index,start,end,seconds:[t,t+d]});
 }
 const lines=[];
 for(let bar=0;bar<bars;bar++){
  const out=[];
  for(let i=bar*width;i<(bar+1)*width;i++){
   const here=slots[i],id=here[0];
   if(here.length>1)issues.push({slot:i,reason:'overlap',events:here});
   const next=slots[i+1];
   out.push(here.length!==1?'z':pitch(events[id].pitchMidi)+(next?.length===1&&next[0]===id?'-':''));
  }
  if(out.length!==width)throw Error('Bar length');
  lines.push(out.join(' '));
 }
 return {abc:['X:1','T:Draft','M:'+beats+'/4','L:1/8','Q:1/4='+bpm,'K:C',lines.join(' | ')+' |]'].join('\n'),timing,issues};
}
