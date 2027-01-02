import test from 'node:test';
import assert from 'node:assert/strict';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
// Capo 3 (-3) on a tune that goes from Cm to C: the major part is in A, with three sharps.
const ABC=(await abcModules())('$:/plugins/huwiki/abc/vendor/abcjs.js');
const keys=(body,shift)=>{const out=[];ABC.parseOnly('X:1\nM:4/4\nL:1/8\nK:Cm\n'+body,{visualTranspose:shift})[0].lines.forEach(l=>l.staff.forEach(s=>{const show=k=>k.root+(k.acc||'')+(k.mode||'')+' '+k.accidentals.filter(a=>a.acc!=='natural').length;out.push(show(s.key));s.voices.forEach(v=>v.forEach(e=>{if(e.el_type==='key')out.push('> '+show(e));}));}));return out;};
const ways={inline:'CDEF|[K:C]CDEF|\nCDEF|\nCDEF|\n','own line':'CDEF|\nK:C\nCDEF|\nCDEF|\n','start of line':'CDEF|\n[K:C]CDEF|\nCDEF|\n'};
for(const [name,body] of Object.entries(ways))for(const [shift,minor,major] of [[0,'Cm 3','C 0'],[-3,'Am 0','A 3'],[2,'Dm 1','D 2'],[9,'Am 0','A 3']])test(`${name}, ${shift} half steps`,()=>{
 const found=keys(body,shift);assert.equal(found[0],minor);assert.ok(found.length>2);for(const k of found.slice(1))assert.equal(k.replace('> ',''),major);
});
test('notes after the change are read in the new key',()=>{
 const notes=s=>{const o=[];ABC.parseOnly('X:1\nM:4/4\nL:1/8\nK:Cm\nE=E|[K:C]E_A|\nE_A|\n',{visualTranspose:s})[0].lines.forEach(l=>l.staff[0].voices[0].forEach(e=>{if(e.pitches)o.push((e.pitches[0].accidental||'')+e.pitches[0].pitch);}));return o;};
 // E becomes C sharp, in the key signature of A. A flat becomes F natural.
 assert.deepEqual(notes(-3).slice(2),['0','natural3','0','natural3']);
});
