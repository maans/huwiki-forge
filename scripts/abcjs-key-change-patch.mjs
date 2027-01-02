// ABCJS 6.7.2 keeps the written key and transposes it at every new line. An inline
// [K:] stored the transposed key instead, so with a capo or a transposing
// instrument the next line was transposed once more (C with capo 3 became F#
// instead of A). A K: line in the tune showed the untransposed key. Keep the
// written key in both cases, show the transposed one, and draw cancelling
// naturals once. Without transposition only the repeated naturals change.
const parse=[
 'var v,b=i.deepCopyKey(r.key),y=!s&&r.globalTranspose?-r.globalTranspose:0;if(s&&(v=r.globalTransposeOrigKeySig),r.key=i.deepCopyKey(i.standardKey(p,u.token,d,y)),s&&(r.globalTransposeOrigKeySig=v),r.key.mode=f,b&&!1!==r.keywarn){for(var x,k=0;k<r.key.accidentals.length;k++)for(x=0;x<b.accidentals.length;x++)b.accidentals[x].note&&r.key.accidentals[k].note.toLowerCase()',
 'var v,b=i.deepCopyKey(r.key),y=r.globalTranspose?-r.globalTranspose:0,shown=null;if(b&&y)b=i.shownKey(b);if(y&&!s)shown=i.deepCopyKey(i.standardKey(p,u.token,d,0));r.key=i.deepCopyKey(i.standardKey(p,u.token,d,y));if(y&&s){shown=i.deepCopyKey(i.standardKey(p,u.token,d,0));r.targetKey=shown}shown=shown||r.key;if(r.key.mode=f,b&&!1!==r.keywarn){for(var x,k=0;k<shown.accidentals.length;k++)for(x=0;x<b.accidentals.length;x++)b.accidentals[x].note&&shown.accidentals[k].note.toLowerCase()'
];
const helper=[
 'i.fixKey=function(e,t){var r=Object.assign({},t);return i.addPosToKey(e,r),r};',
 'i.shownKey=function(e){if(!r.globalTranspose||!e||!e.root||"none"===e.root||/^HP$/i.test(e.root))return e;var t=i.standardKey(e.root+(e.acc||"")+(e.mode||""),e.root,e.acc||"",0);return t&&t.accidentals?Object.assign({},e,i.deepCopyKey(t),{mode:e.mode}):e},i.fixKey=function(e,t){var r=Object.assign({},i.shownKey(t));return i.addPosToKey(e,r),r};'
];
const inline=[
 'v.foundKey&&o.hasBeginMusic()&&o.appendStartingElement("key",f,p,i.fixKey(r.clef,r.key)),[d-c+1+u]',
 'v.foundKey&&o.hasBeginMusic()&&(o.appendStartingElement("key",f,p,i.fixKey(r.clef,r.key)),delete r.key.impliedNaturals),[d-c+1+u]'
];
export function patchKeyChanges(source){
 for(const [before,after] of [parse,helper,inline]){
  if(source.includes(after))continue;
  if(source.split(before).length!==2)throw Error('Unrecognized ABCJS key change code: '+before.slice(0,60));
  source=source.replace(before,()=>after);
 }
 return source;
}
