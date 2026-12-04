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
 if(source.includes(spacerCorrected))return source;
 if(source.split(spacerOriginal).length!==2)throw Error('Unrecognized ABCJS spacer timing code');
 return source.replace(spacerOriginal,spacerCorrected);
}
