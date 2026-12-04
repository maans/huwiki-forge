// Reserve chord lanes before above-staff instructions so "Tenor solo"
// stays above a continuous chord row, rather than displacing C/F9 upward.
const original="for(t=0;t<e.length;t++){for(r=0;r<e[t].children.length;r++)(n=e[t].children[r]).chordHeightAbove&&o(a,n);for(r=e[t].children.length-1;r>=0;r--)(n=e[t].children[r]).chordHeightBelow&&o(i,n)}";
const corrected="for(t=0;t<e.length;t++){for(r=0;r<e[t].children.length;r++)(n=e[t].children[r]).chordHeightAbove&&n.type!==\"text\"&&o(a,n);for(r=e[t].children.length-1;r>=0;r--)(n=e[t].children[r]).chordHeightBelow&&o(i,n)}for(t=0;t<e.length;t++)for(r=0;r<e[t].children.length;r++)(n=e[t].children[r]).chordHeightAbove&&n.type===\"text\"&&o(a,n);";
export function patchChordLanes(source){
 if(source.includes(corrected))return source;
 if(source.split(original).length!==2)throw Error('Unrecognized ABCJS chord lane assignment');
 return source.replace(original,corrected);
}

const spacerOriginal="var w=p*this.tripletmultiplier;e.rest&&\"multimeasure\"===e.rest.type&&(w=1)";
const spacerCorrected="var w=p*this.tripletmultiplier;e.rest&&\"spacer\"===e.rest.type&&(w=0);e.rest&&\"multimeasure\"===e.rest.type&&(w=1)";
export function patchSpacerTiming(source){
 if(source.includes(spacerCorrected))return patchRhythmicSpacing(source);
 if(source.split(spacerOriginal).length!==2)throw Error('Unrecognized ABCJS spacer timing code');
 return patchRhythmicSpacing(source.replace(spacerOriginal,spacerCorrected));
}

// Balance sparse ensemble pulse grids before beams and rest centering.
// This also applies to the shared PDF renderer; musical durations are intact.
export const regularizeRhythm = function(group){
 if(group.voices.length<2)return;
 const records=[],boundaries=new Set([0]),round=t=>Math.round(t*1e8)/1e8;
 group.voices.forEach((v,vi)=>{let time=0;v.children.forEach(e=>{records.push({e,time:round(time)});if(e.abcelem.el_type==='bar'&&vi===0)boundaries.add(round(time));time+=e.duration||0;});});
 const ends=[...boundaries].sort((a,b)=>a-b),shifts=new Map();let extra=0;
 for(let bi=1;bi<ends.length;bi++){
  const start=ends[bi-1],end=ends[bi],columns=new Map();
  for(const r of records)if(r.time>=start&&r.time<end&&r.e.duration>0&&r.e.abcelem.el_type==='note')columns.set(r.time,Math.max(columns.get(r.time)||-Infinity,r.e.x));
  const bars=records.filter(r=>r.time===end&&r.e.abcelem.el_type==='bar');if(!columns.size||!bars.length)continue;
  const points=[...columns].sort((a,b)=>a[0]-b[0]);points.push([end,Math.min(...bars.map(r=>r.e.x))]);
  // Dense melodic measures keep the engraver's optical spacing. Regularise
  // sparse pulse grids, where rests otherwise compress walking bass/comping.
  if(points.length<4||points.length>6||points.slice(1).some((p,i)=>p[0]-points[i][0]>.25+1e-7))continue;
  let unit=0;
  for(let i=1;i<points.length;i++){const dt=points[i][0]-points[i-1][0],dx=points[i][1]-points[i-1][1];if(dt>0&&dx>0)unit=Math.max(unit,dx/Math.sqrt(dt));}
  let delta=0;shifts.set(points[0][0],extra);
  for(let i=1;i<points.length;i++){const desired=unit*Math.sqrt(points[i][0]-points[i-1][0]),actual=points[i][1]-points[i-1][1];delta+=Math.max(0,desired-actual);shifts.set(points[i][0],extra+delta);}
  extra+=delta;
 }
 if(extra<1e-6)return 0;
 const keys=[...shifts.keys()].sort((a,b)=>a-b);
 for(const r of records){let shift=0;for(const t of keys){if(t>r.time)break;shift=shifts.get(t);}if(shift)r.e.setX(r.e.x+shift);}
 group.setWidth(group.w+extra);return extra;
};

export function patchRhythmicSpacing(source){
 const before='}return function(e){for(var t=0;t<e.length;t++)for(var r=e[t],n=1;';
 const after='}var rhythmicExtra=('+regularizeRhythm.toString()+')(n);return function(e){for(var t=0;t<e.length;t++)for(var r=e[t],n=1;';
 const oldWidth='n.w-l};function h';
 const newWidth='n.w-(rhythmicExtra?e.padding.left:l)};function h';
 if(source.includes(newWidth))return source;
 if(source.split(before).length!==2||source.split(oldWidth).length!==2)throw Error('Unrecognized ABCJS horizontal spacing code');
 return source.replace(before,after).replace(oldWidth,newWidth);
}
