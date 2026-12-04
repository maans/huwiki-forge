/*\
title: $:/plugins/huwiki/abc/sequence-channels.js
type: application/javascript
module-type: library
\*/
// Reuse a MIDI channel for tracks with the same instrument. Track identities and
// per-voice levels remain independent in the audio mixer.
exports.compact=function(tracks){
 const assignments=new Map();let next=0;
 for(const track of tracks)for(const e of track)if(e.cmd==='program'){
  const key=Number(e.instrument);
  if(assignments.has(key))continue;
  if(key===128)assignments.set(key,9);
  else{if(next===9)next++;if(next>15)throw new Error('Der er mere end 15 forskellige melodiske instrumentlyde.');assignments.set(key,next++);}
 }
 for(const track of tracks){let channel=0;for(const e of track){if(e.cmd==='program'){channel=assignments.get(Number(e.instrument));e.channel=channel;}else if(e.channel!==undefined)e.channel=channel;}}
 return new Set([9,...assignments.values()]);
};
