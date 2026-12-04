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

// Complete comping slash rows define symmetric beat cells before beam layout.
// All voices follow their time grid; the same calculation is used for PDF.
export const regularizeRhythm = function(group){
 const EPS=1e-7,round=t=>Math.round(t*1e8)/1e8,records=[],voices=[],boundaries=new Set([0]);
 group.voices.forEach((v,vi)=>{let time=0;const rows=[];v.children.forEach(e=>{const r={e,time:round(time),x:e.x};rows.push(r);records.push(r);if(e.abcelem.el_type==='bar'&&vi===0)boundaries.add(round(time));time+=e.duration||0;});voices.push(rows);});
 const ends=[...boundaries].sort((a,b)=>a-b);let carry=0,changed=false;
 for(let bi=1;bi<ends.length;bi++){
  const start=ends[bi-1],end=ends[bi],inside=records.filter(r=>r.time>=start&&r.time<end),closing=records.filter(r=>r.time===end&&r.e.abcelem.el_type==='bar');
  if(!closing.length)continue;
  const notes=inside.filter(r=>r.e.duration>0&&r.e.abcelem.el_type==='note');
  const row=voices.map(v=>v.filter(r=>r.time>=start&&r.time<end&&r.e.duration>0)).find(v=>v.length>=2&&v.every((r,i)=>r.e.abcelem.style==='rhythm'&&Math.abs(r.e.duration-v[0].e.duration)<EPS&&Math.abs(r.time-start-i*v[0].e.duration)<EPS)&&Math.abs(v.length*v[0].e.duration-(end-start))<EPS);
  if(!row){for(const r of inside)if(r.e.abcelem.el_type!=='bar')r.e.setX(r.x+carry);for(const r of closing)r.e.setX(r.x+carry);continue;}
  const count=row.length,step=row[0].e.duration,last=end-step;
  // Slash centres occupy the middle of equal beat cells. The final beat's
  // subdivisions fit between its slash and the closing bar, with real glyph
  // clearance determining the width of ALL cells rather than one local gap.
  const phase=time=>time>=end-EPS?count:time>last?count-.5+(time-last)/step*.5:.5+(time-start)/step;
  const opening=inside.filter(r=>r.time===start&&r.e.abcelem.el_type==='bar');
  let left=opening.length?Math.max(...opening.map(r=>r.x)):Math.max(group.startx||0,...inside.filter(r=>r.time===start&&r.e.type?.startsWith('staff-extra')).map(r=>r.x+r.e.w+(r.e.minspacing||0)));
  const right=Math.max(...closing.map(r=>r.x));let cell=Math.max(1,(right-left)/count);
  const first=notes.filter(r=>r.time===start);cell=Math.max(cell,...first.map(r=>2*(Math.max(0,-(r.e.extraw||0))+5)));
  for(const v of voices){const seq=v.filter(r=>r.time>=start&&r.time<end&&r.e.duration>0&&r.e.abcelem.el_type==='note');const bar=closing.find(r=>v.includes(r));if(bar)seq.push(bar);
   for(let i=1;i<seq.length;i++){const a=seq[i-1],b=seq[i],gap=phase(b.time)-phase(a.time);if(gap>EPS)cell=Math.max(cell,((a.e.w||0)+(a.e.minspacing||0)-Math.min(0,b.e.extraw||0))/gap);}
  }
  const width=count*cell,extra=Math.max(0,width-(right-left)),firstOld=Math.min(...first.map(r=>r.x));
  for(const r of inside){if(r.e.abcelem.el_type==='bar')continue;let x;
   if(r.e.abcelem.el_type==='note')x=left+carry+cell*phase(r.time);
   else if(r.time===start&&r.e.type?.startsWith('staff-extra'))x=r.x+carry;
   else x=r.x+carry+(left+cell*phase(r.time)-(r.time===start?firstOld:r.x));
   if(Math.abs(x-r.x)>EPS)changed=true;r.e.setX(x);
  }
  carry+=extra;for(const r of closing)r.e.setX(right+carry);
 }
 for(const r of records)if(r.time>=ends[ends.length-1]&&r.e.abcelem.el_type!=='bar')r.e.setX(r.x+carry);
 if(!changed&&!carry)return 0;group.setWidth(group.w+carry);return Math.max(carry,EPS);
};

export function patchRhythmicSpacing(source){
 const before='}return function(e){for(var t=0;t<e.length;t++)for(var r=e[t],n=1;';
 const after='}var rhythmicExtra=('+regularizeRhythm.toString()+')(n);return function(e){for(var t=0;t<e.length;t++)for(var r=e[t],n=1;';
 const oldWidth='n.w-l};function h';
 const newWidth='n.w-(rhythmicExtra?e.padding.left:l)};function h';
 if(source.includes(newWidth)){
  const marker='}var rhythmicExtra=(',end=')(n);return function(e){for(var t=0;t<e.length;t++)for(var r=e[t],n=1;';
  const a=source.indexOf(marker),b=source.indexOf(end,a);
  if(a<0||b<0)throw Error('Unrecognized previous rhythmic layout patch');
  return source.slice(0,a)+after+source.slice(b+end.length);
 }
 if(source.split(before).length!==2||source.split(oldWidth).length!==2)throw Error('Unrecognized ABCJS horizontal spacing code');
 return source.replace(before,after).replace(oldWidth,newWidth);
}

