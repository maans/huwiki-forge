import test from 'node:test';
import assert from 'node:assert/strict';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
// Every style in the mixer: what does the bass really play under each chord?
// Bossa, samba and the 7/8 dances once added a fifth to a fifth and played the ninth.
const load=await abcModules(),abc='$:/plugins/huwiki/abc/',ABC=load(abc+'vendor/abcjs.js'),Band=load(abc+'accompaniment.js');
const meters={'4/4':8,'2/4':4,'3/4':6,'2/2':8,'6/8':6,'9/8':9,'12/8':12,'7/8':7,'5/4':10,'11/8':11};
// root, written bass, chord tones
const chords={C:[0,0,[0,4,7]],Am:[9,9,[9,0,4]],F:[5,5,[5,9,0]],G7:[7,7,[7,11,2,5]],'C/E':[0,4,[0,4,7]],'Am/G':[9,7,[9,0,4,7]],'F/A':[5,9,[5,9,0]],'G7/B':[7,11,[7,11,2,5]],Bdim:[11,11,[11,2,5]],'F#dim7':[6,6,[6,9,0,3]],Bm7b5:[11,11,[11,2,5,9]],Caug:[0,0,[0,4,8]]};
const plain=['C','Am','F','G7'],slash=['C/E','Am/G','F/A','G7/B'],altered=['Bdim','F#dim7','Bm7b5','Caug'];
function bass(style,meter,names){
 const n=meters[meter],source=`X:1\nT:T\nM:${meter}\nL:1/8\nQ:1/4=110\nK:C\n${[...names,...names].map(x=>`"${x}"c${n}|`).join('')}]\n`;
 const part=Band.prepare(ABC,ABC.parseOnly(source)[0],source,{enabled:true,style,variation:0},false,{}).parts.find(p=>p.name==='Bas');
 return part&&part.notes.map(e=>{const bar=Math.floor(e.start/(n/8)+1e-4);return {bar,at:e.start/(n/8)-bar,pc:(e.pitch%12+12)%12,name:names[bar%4],next:bar<7?names[(bar+1)%4]:null};});
}
const offered=(style,meter)=>JSON.stringify(Band.compatibleStyles(`X:1\nM:${meter}\nL:1/8\nK:C\n"C"c${meters[meter]}|]`)).includes('"'+style+'"');
// Walking lines, riffs and baroque basses move through other notes on purpose.
const moving=style=>['swing','jazzwaltz'].includes(style)||!!Band.grooves[style];
let checked=0;
for(const style of Object.keys(Band.styles))for(const meter of Object.keys(meters))if(offered(style,meter))test(`${style} in ${meter}`,()=>{
 for(const names of [plain,slash,altered]){
  const notes=bass(style,meter,names);if(!notes||!notes.length)return;checked++;
  for(const note of notes){
   const [,written,tones]=chords[note.name],where=`${note.name} bar ${note.bar+1} at ${note.at.toFixed(2)}: ${note.pc}`;
   if(note.at<.01)assert.equal(note.pc,written,'beat one '+where);
   else if(!moving(style)&&!(note.at>.8&&note.next&&note.pc===chords[note.next][1]))assert.ok(tones.includes(note.pc),'a strange note under '+where);
  }
 }
});
for(const style of ['bossa','samba'])test(style+': root on one, fifth on three, and each pickup is the note it leads to',()=>{
 const notes=bass(style,'4/4',plain).filter(x=>x.bar===1).map(x=>[x.at,x.pc]);
 assert.deepEqual(notes.map(x=>Math.round(x[0]*8)),[0,3,4,7]);assert.deepEqual(notes.map(x=>x[1]),[9,4,4,5]);
});
test('the styles were in fact checked',()=>assert.ok(checked>250,String(checked)));
