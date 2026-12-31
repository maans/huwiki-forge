/*\
title: $:/plugins/huwiki/abc/audio-sequence.js
type: application/javascript
module-type: library
\*/
/* Shared ABC audio-sequence helpers. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HULabCore = api;
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  const PARTS = ['melodyVolume', 'bassVolume', 'chordVolume', 'drumVolume', 'metronomeVolume'];

  // Match ABCJS 6.7.2 create-note-map's duration/gap rounding. The candidate
  // gets identical musical on/off times; its own sample envelopes are retained.
  function notesFromSequence(sequence, secondsPerWhole) {
    const result = [];
    let currentInstrument = 0;
    sequence.tracks.forEach((track, trackIndex) => {
      track.forEach(event => {
        if (event.cmd === 'program') currentInstrument = event.instrument;
        if (event.cmd !== 'note' || !(event.duration > 0) || !(event.volume > 0)) return;
        const gap = Math.min(event.gap || 0, event.duration * 2 / 3);
        const startWhole = Math.round(event.start * 1e6) / 1e6;
        const endWhole = Math.round((event.start + event.duration - gap) * 1e6) / 1e6;
        const program = Number(event.instrument === undefined ? currentInstrument : event.instrument);
        result.push({
          start: startWhole * secondsPerWhole,
          end: endWhole * secondsPerWhole,
          pitch: Number(event.pitch), velocity: Math.max(1, Math.min(127, Math.round(event.volume))),
          program, percussion: program === 128, cents: Number(event.cents || 0),
          part: track.huwabcVoice !== undefined ? 'voice:' + track.huwabcVoice : (track.huwabcPart || 'melodyVolume'), trackIndex,
          startChar: event.startChar, endChar: event.endChar,
          ...(event.huwabcSound?{sound:event.huwabcSound}:{}),
          ...(event.huwabcGlideSource?{glideSource:event.huwabcGlideSource}:{}),
          ...(event.huwabcHammer?{hammer:true}:{}),
          ...(event.huwabcGlideTarget?{glideTarget:event.huwabcGlideTarget}:{})
        });
      });
    });
    return result.sort((a, b) => a.start - b.start || a.trackIndex - b.trackIndex || a.pitch - b.pitch);
  }


  function markGlides(sequence, source) {
    if (typeof source !== 'string' || (!source.includes('!glissando(!') && !source.includes('"^H"'))) return sequence;
    let id = 0;
    for (const track of sequence.tracks) {
      const events = track.filter(e=>e.cmd==='note'&&e.volume>0&&e.duration>0&&Number.isFinite(e.startChar)).sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
      const text=e=>source.slice(e.startChar,e.endChar);
      for(let i=0;i+1<events.length;i++){
        const a=events[i], b=events[i+1];
        // An explicitly slurred guitar hammer-on has a discrete pitch change
        // with no second pick. Keep ordinary slurs and H/P ornaments intact.
        const hammer=/"\^H"\s*\(/.test(text(a)) && text(b).includes(')') &&
          a.instrument>=24 && a.instrument<=31 && b.pitch>a.pitch;
        if(!hammer && (!text(a).includes('!glissando(!')||!text(b).includes('!glissando)!')))continue;
        if(a.instrument!==b.instrument||a.instrument===128||a.pitch===b.pitch||Math.abs(a.pitch-b.pitch)>12)continue;
        if(Math.abs(a.start+a.duration-b.start)>.002||b.start-a.start<.007)continue;
        if((i>0&&Math.abs(events[i-1].start-a.start)<.00001)||(i+2<events.length&&Math.abs(events[i+2].start-b.start)<.00001))continue;
        if(a.huwabcGlideTarget||a.huwabcGlideSource||b.huwabcGlideTarget||b.huwabcGlideSource)continue;
        if(hammer)b.huwabcHammer=true;
        a.huwabcGlideSource=++id;b.huwabcGlideTarget=id;i++;
      }
    }
    if(id)sequence.huwabcGlides=id;
    return sequence;
  }
  // Real-time engines join the pair into one attack on the destination
  // sample/oscillator, pitch-shifted from the source note. Fluid/MIDI keep
  // the original two written tones. Work on copies, not the score timing.
  function collapseGlides(notes) {
    const from = new Map(), to = new Map();
    for(const n of notes){if(n.glideSource)from.set(n.glideSource,n);if(n.glideTarget)to.set(n.glideTarget,n);}
    const skip = new Set(), joined = new Map();
    for(const [id,a] of from){
      const b=to.get(id);
      if(!b||a.trackIndex!==b.trackIndex||b.start<=a.start||b.end<=b.start||Math.abs(a.pitch-b.pitch)>12)continue;
      skip.add(a);
      joined.set(b,Object.assign({},b,{start:a.start,glideDuration:b.start-a.start,
        glideCents:(a.pitch-b.pitch)*100+(a.cents||0)-(b.cents||0),velocity:a.velocity}));
    }
    return notes.filter(n=>!skip.has(n)).map(n=>joined.get(n)||n).sort((a,b)=>a.start-b.start||a.trackIndex-b.trackIndex||a.pitch-b.pitch);
  }
  function glideRate(cents, delta, duration, elapsed, hammer) {
    if(hammer)return Math.pow(2,(cents+(elapsed<duration?delta:0))/1200);
    const base=Math.pow(2,cents/1200), fraction=duration>0?Math.max(0,Math.min(1,elapsed/duration)):1;
    return base*Math.pow(2,delta*(1-fraction)/1200);
  }
  // Integral of the exponential playback-rate ramp: resume/seek from the
  // correct point in the pitched sample rather than restarting the slide.
  function glideOffset(cents, delta, duration, elapsed, hammer) {
    elapsed=Math.max(0,elapsed);
    const base=Math.pow(2,cents/1200);
    if(!(duration>0)||!delta)return elapsed*base;
    const a=Math.min(elapsed,duration), k=Math.log(2)*delta/1200, r=base*Math.exp(k);
    if(hammer)return r*a+base*(elapsed-a);
    return r*(-Math.expm1(-k*a/duration))/(k/duration)+base*(elapsed-a);
  }

  function clipSequence(sequence, endWhole) {
    const out = Object.assign({}, sequence, { totalDuration: Math.min(sequence.totalDuration, endWhole) });
    out.tracks = sequence.tracks.map(track => {
      const clipped = track.filter(event => event.cmd !== 'note' || event.start < endWhole).map(event => {
        if (event.cmd !== 'note') return Object.assign({}, event);
        return Object.assign({}, event, { duration: Math.max(0, Math.min(event.duration, endWhole - event.start)) });
      });
      if (track.huwabcPart) clipped.huwabcPart = track.huwabcPart;
      if (track.huwabcVoice !== undefined) clipped.huwabcVoice = track.huwabcVoice;
      return clipped;
    });
    return out;
  }

  function allocateChannels(notes) {
    const assignments = new Map();
    let next = 0;
    for (const n of notes) {
      if (!Number.isInteger(n.pitch) || n.pitch < 0 || n.pitch > 127) throw new Error('Ugyldig MIDI-tone: ' + n.pitch);
      if (!Number.isInteger(n.program) || n.program < 0 || n.program > 128) throw new Error('Ugyldigt program: ' + n.program);
      const key = n.percussion ? 'drums' : n.program + ':' + n.cents;
      if (assignments.has(key)) continue;
      if (n.percussion) assignments.set(key, 9);
      else {
        if (next === 9) next++;
        if (next > 15) throw new Error('Forsøget kræver mere end 15 melodiske MIDI-kanaler.');
        assignments.set(key, next++);
      }
    }
    return assignments;
  }

  function createEvents(notes, sampleRate) {
    const channels = allocateChannels(notes);
    const events = [];
    notes.forEach((note, id) => {
      const channel = channels.get(note.percussion ? 'drums' : note.program + ':' + note.cents);
      const startFrame = Math.max(0, Math.round(note.start * sampleRate));
      events.push({ frame: startFrame, on: true, channel, note, id });
      events.push({ frame: Math.max(startFrame + 1, Math.round(note.end * sampleRate)), on: false, channel, note, id });
    });
    // At an exact boundary release the old note before the new attack.
    events.sort((a, b) => a.frame - b.frame || Number(a.on) - Number(b.on) || a.id - b.id);
    return { channels, events };
  }

  function meterGroups(source, meter) {
    const text = (String(source).match(/^M:\s*([^\r\n%]+)/m) || [])[1] || '';
    const explicit = text.match(/\(?\s*(\d+(?:\s*\+\s*\d+)+)\s*\)?\s*\/\s*(\d+)/);
    if (explicit) return explicit[1].split('+').map(Number);
    const num = Number(meter.num), den = Number(meter.den);
    if (den === 8 && num === 7) return [3, 2, 2];
    if (den === 8 && num === 9) return [3, 3, 3];
    if (den === 8 && num === 6) return [3, 3];
    return Array.from({ length: Math.max(1, num) }, () => 1);
  }

  function countInPlan(source, meter, secondsPerWhole, bars, pickupWhole) {
    const groups = meterGroups(source, meter);
    const units = Number(meter.num), unitSeconds = secondsPerWhole / Number(meter.den);
    const barSeconds = units * unitSeconds;
    const pickup = Math.max(0, Number(pickupWhole) || 0) * secondsPerWhole;
    // One complete bar, then enough of the next bar for the pickup to land
    // before beat one. No change is made to the source or its event times.
    const delay = bars > 0 ? bars * barSeconds + (pickup > 0 ? Math.max(0, barSeconds - pickup) : 0) : 0;
    const accents = new Set([0]);
    let sum = 0; groups.forEach(n => { accents.add(sum); sum += n; });
    const beats = [];
    for (let k = 0; k * unitSeconds < delay - 1e-6; k++) {
      const inBar = k % units;
      beats.push({ at: k * unitSeconds, accent: inBar === 0 ? 2 : accents.has(inBar) ? 1 : 0, unit: inBar + 1 });
    }
    return { delay, beats, barSeconds, groups, pickupSeconds: pickup };
  }

  function bufferStats(buffers, gains, commonFrames) {
    const keys = Object.keys(buffers);
    if (!keys.length) return { rms: 0, peak: 0, frames: 0, pcmBytes: 0 };
    const frames = Math.max(Number(commonFrames)||0, ...keys.map(k => buffers[k].length));
    let sum = 0, peak = 0;
    const channels = keys.map(k => [buffers[k].getChannelData(0), buffers[k].getChannelData(Math.min(1, buffers[k].numberOfChannels - 1))]);
    for (let i = 0; i < frames; i++) {
      let l = 0, r = 0;
      for (let j = 0; j < keys.length; j++) {
        const g = gains[keys[j]] === undefined ? 1 : gains[keys[j]];
        if (i < channels[j][0].length) { l += channels[j][0][i] * g; r += channels[j][1][i] * g; }
      }
      sum += l * l + r * r; peak = Math.max(peak, Math.abs(l), Math.abs(r));
    }
    return { rms: Math.sqrt(sum / Math.max(1, frames * 2)), peak, frames,
      pcmBytes: keys.reduce((n, k) => n + buffers[k].length * buffers[k].numberOfChannels * 4, 0) };
  }

  function matchLevels(a, b) {
    if (!(a.rms > 0) || !(b.rms > 0)) throw new Error('En lydvej er tavs; sammenligningen kan ikke niveaujusteres.');
    // Approximate RMS matching, explicitly not an equal-loudness/LUFS claim.
    const target = Math.min(a.rms, b.rms);
    const trims = { A: target / a.rms, B: target / b.rms };
    const peak = Math.max(a.peak * trims.A, b.peak * trims.B);
    const headroom = peak > 0.85 ? 0.85 / peak : 1;
    return { A: trims.A * headroom, B: trims.B * headroom, targetRms: target * headroom };
  }

  return { PARTS, notesFromSequence, markGlides, collapseGlides, glideRate, glideOffset, clipSequence, allocateChannels, createEvents, meterGroups, countInPlan, bufferStats, matchLevels };
});
