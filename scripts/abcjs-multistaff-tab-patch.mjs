// Several staves over one guitar TAB: chosen voices, fixed fingering, capo parts, and
// two voices on a staff. Moved here from the Akustisk-Elektrisk wiki, which needed them
// for its duet scores (field abc-score-views).
const changes=[
 // A hidden staff has no TAB slot
 ["r[i].params.firstStaffOnly&&(r[i].params.suppress=!0)",
  "r[i]&&r[i].params.firstStaffOnly&&(r[i].params.suppress=!0)"],
 // The guitar under a wind part needs all its voices in TAB
 ["(g.staffs,T)&&(S=T.voices.length),d.voices=[]",
  "(g.staffs,T)&&(S=T.voices.length),e.params.huwAllVoices&&(S=T.voices.length),d.voices=[]"],
 // Written keys for a part with capo
 ["var o={_B:2,_E:9,_b:-10,_e:-3}[s.token]",
  "var o={_B:2,_E:9,_b:-10,_e:-3,_d:-1,d:-2,e:-4,f:-5,_g:-6,g:-7,_a:-8}[s.token]"],
 // No double distance above TAB with fixed fingering
 ["x=g.staffs[y],k=f+3-x.bottom-b;x.isTabStaff",
  "x=g.staffs[y],k=e.params.huwCompactTab?f+3:f+3-x.bottom-b;x.isTabStaff"],
 ["e.staff.specialY.chordLines=function(e){var t,r,n,a=[0],i=[0];",
  "e.staff.specialY.chordLines=function(e,h){var t,r,n,a=[0],i=[0];"],
 // A tuplet or an ending below the staff moves the TAB down. The system is then
 // taller too, or the next line's chords land in the TAB and the last page is cut off.
 ["g.staffs.splice(C,0,w),g.height+=f+3;",
  "g.staffs.splice(C,0,w),g.height+=e.params.huwCompactTab?f+3:Math.max(f+3,k+1)+3;"],
 // All parts on a staff share the chord lanes; keep the highest count
 ["{above:a.length,below:i.length}}(e.children),t=0;t<e.otherchildren.length",
  "{above:Math.max(a.length,h?h.above:0),below:i.length}}(e.children,e.staff.specialY.chordLines),t=0;t<e.otherchildren.length"],
 // Room for beams and grace stems under chord symbols
 ["i(c,l,\"lyricHeightAbove\"),i(c,l,\"chordHeightAbove\"",
  "i(c,l,\"lyricHeightAbove\"),c.specialY.chordHeightAbove&&(c.top+=2),i(c,l,\"chordHeightAbove\""],
 // Staccato outside a separate lower voice
 ["r>9&&d++;var m=n/2;\"center\"!==s.getSymbolAlign(p)",
  "r>9&&d++;\"staccato\"===t[f]&&\"down\"===l&&1===e.voicenumber&&2===e.voicetotal&&(d=a.bottom-1);var m=n/2;\"center\"!==s.getSymbolAlign(p)"],
 // A single short acciaccatura {/f/8} is struck just before the beat
 ["function I(e,t){var r,n=D(O(e.time),t);",
  "function I(e,t){var r,huwLead=0,n=D(O(e.time),t);"],
 ["e.elem&&(e.elem.midiGraceNotePitches=function",
  "e.elem&&r.length===1&&e.gracenotes[0].acciaccatura&&e.gracenotes[0].duration===1/64&&e.pitches&&e.pitches.length===1&&(function(prev){if(!prev||prev.cmd!==\"note\"||prev.instrument!==h||prev.pitch!==r[0].pitch||prev.duration<=1/64||Math.abs(prev.start+prev.duration-O(e.time))>.000001)return;huwLead=r[0].duration=1/64;prev.duration-=huwLead})(u[u.length-1]),e.elem&&(e.elem.midiGraceNotePitches=function"],
 ["}(r,O(e.time),2*n/3,h))),e.elem)",
  "}(r,O(e.time)-huwLead,2*n/3,h))),e.elem)"],
 ["e.gracenotes&&(T.duration=T.duration/2,T.start=T.start+T.duration)",
  "e.gracenotes&&!huwLead&&(T.duration=T.duration/2,T.start=T.start+T.duration)"],
];
export function patchMultiStaffTab(source){
 for(const [before,after] of changes){
  if(source.includes(after))continue;
  if(source.split(before).length!==2)throw Error('Unrecognized ABCJS code: '+before.slice(0,60));
  source=source.replace(before,()=>after);
 }
 return source;
}
