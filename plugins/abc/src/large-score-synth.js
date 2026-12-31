/*\
title: $:/plugins/huwiki/abc/large-score-synth.js
type: application/javascript
module-type: library
\*/
'use strict';

const TinySynth = require('$:/plugins/huwiki/abc/tinysynth-core.js');
const Accompaniment = require('$:/plugins/huwiki/abc/accompaniment.js');
const Slides = require('$:/plugins/huwiki/abc/audio-sequence.js');

// Long scores use the bundled instruments in real time, without allocating a
// full-length stereo buffer per voice. Keep an independent gain for each part.
exports.create = function (ABC, getConfig, meta, notes, cancelled) {
  notes=Slides.collapseGlides(notes);
  const ctx = ABC.synth.activeAudioContext();
  const routes = new Map();
  const parts = [...new Set(notes.map(note => note.part))];
  const musicalDuration = meta.sequence.totalDuration * meta.secondsPerWhole;
  const events = notes.map(note => {
    const key = [note.part, note.program, note.cents].join('/');
    if (!routes.has(key)) {
      const index = routes.size % 15;
      // TinySynth reserves channel 9 in its melodic release envelopes.
      routes.set(key, {bank: Math.floor(routes.size / 15), channel: index < 9 ? index : index + 1, note});
    }
    return {note, route: routes.get(key)};
  });
  const banks = [];
  const gains = new Map();
  const expressionNodes = [];
  let timer, room, master, next = 0;
  const api = {
    duration: musicalDuration + 2, fadeLength: 2000,
    beatsPerMeasure: meta.beats, millisecondsPerMeasure: meta.ms, flattened: meta.sequence,
    audioBuffers: [], directSource: [], _huwikiParts: parts, isRunning: false,
    startTimeSec: undefined, pausedTimeSec: undefined,
    start, resume: start, pause, stop, seek, finished: stop, disposeMixer: stop,
    getIsRunning: () => api.isRunning, getAudioBuffer: () => undefined, setVolumes, scheduleAhead
  };

  function setVolumes() {
    const config = getConfig();
    for (const [part, node] of gains) {
      node.gain.setTargetAtTime(Accompaniment.channelGain(part, config), ctx.currentTime, .015);
    }
    if (room) room.update([...gains.values()], config.reverb / 100);
  }

  function openGraph(offset) {
    master = ctx.createDynamicsCompressor();
    master.connect(ctx.destination);
    room = Accompaniment.createRoom(ctx, master);
    const config = getConfig();
    for (const part of parts) {
      const gain = ctx.createGain();
      gain.gain.value = Accompaniment.channelGain(part, config);
      gain.connect(master);
      gains.set(part, gain);
    }
    const outputs = [];
    for (const {bank, channel, note} of routes.values()) {
      if (!banks[bank]) {
        const synth = new TinySynth({internalcontext: 0, useReverb: 0, quality: 1, voices: 128});
        banks.push(synth);
        synth.setAudioContext(ctx, master);
        synth.allSoundOff(0); // Discard the core's initialization note.
      }
      const synth = banks[bank];
      synth.rhythm[channel] = note.percussion ? 1 : 0;
      if (!note.percussion) {
        synth.setProgram(channel, note.program);
        synth.tuningF[channel] = Math.round(note.cents / 100 * 8192);
      }
      // Each route carries only this part, even when several saxes share the
      // same General MIDI instrument. The final compressor is shared.
      const output = synth.chpan[channel] || synth.chvol[channel];
      output.disconnect();
      outputs.push({output,part: note.part});
    }
    const when = ctx.currentTime;
    const inputs = new Map();
    for (const [part, fader] of gains) {
      const input = meta.sequence.huwabcExpression
        ? Accompaniment.expressionInput(ctx, fader, meta.sequence, part, meta.secondsPerWhole, when, offset, expressionNodes)
        : fader;
      inputs.set(part, input);
    }
    for (const route of outputs) route.output.connect(inputs.get(route.part));
    setVolumes();
    return when;
  }

  function stop() {
    const elapsed = api.isRunning ? ctx.currentTime - api.startTimeSec : (api.pausedTimeSec || 0);
    clearInterval(timer);
    api.isRunning = false;
    if (room) { room.dispose(); room = null; }
    if (master) { master.disconnect(); master = null; }
    gains.forEach(gain => gain.disconnect());
    gains.clear();
    for (const node of expressionNodes) node.disconnect();
    expressionNodes.length=0;
    for (const synth of banks) {
      clearInterval(synth.huwikiTimer);
      if (synth.actx) synth.stopMIDI();
      if (synth.lfo) { synth.lfo.stop(); synth.lfo.disconnect(); }
      if (synth.comp) synth.comp.disconnect();
      for (const node of synth.chpan || []) if (node) node.disconnect();
      for (const node of synth.chvol || []) node.disconnect();
    }
    banks.length = 0;
    api.startTimeSec = api.pausedTimeSec = undefined;
    return Math.max(0, Math.min(api.duration, elapsed));
  }

  function pause() {
    api.pausedTimeSec = stop();
    return api.pausedTimeSec;
  }

  function schedule(event, offset) {
    const {note, route} = event;
    if (note.end <= offset) return;
    const synth = banks[route.bank];
    const onset = Math.max(ctx.currentTime, api.startTimeSec + note.start);
    const end = api.startTimeSec + note.end;
    if (end <= onset) return;
    synth.noteOn(route.channel, note.pitch, note.velocity, onset);
    if(note.glideDuration>0&&note.glideCents&&!note.percussion){
      const held=Math.max(0,offset-note.start),remain=Math.max(0,note.glideDuration-held);
      const bend=note.glideCents*(note.hammer ? Number(remain>0) : remain/note.glideDuration);
      const voice=[...(synth.notetab||[])].reverse().find(n=>n.ch===route.channel&&n.n===note.pitch&&Math.abs(n.t-onset)<.005);
      if(voice)for(const oscillator of voice.o||[]){
        if(!oscillator.detune)continue;
        oscillator.detune.setValueAtTime(bend,onset);
        if(remain>0 && note.hammer)oscillator.detune.setValueAtTime(0,onset+remain);
        else if(remain>0)oscillator.detune.linearRampToValueAtTime(0,onset+remain);
      }
    }
    // Pair each release with its own attack before scheduling the next
    // occurrence of the same pitch.
    if (!note.percussion) synth.noteOff(route.channel, note.pitch, end);
  }

  // Web Audio can play queued attacks while a synchronous score engraving
  // occupies the main thread. The normal 35 ms timer retains its short queue.
  function scheduleAhead(seconds) {
    if (!api.isRunning) return;
    const position = ctx.currentTime - api.startTimeSec;
    while (next < events.length && events[next].note.start < position + seconds) {
      const event = events[next++];
      const synth = banks[event.route.bank];
      if (seconds > .15 && synth.notetab) {
        // TinySynth counts future attacks toward its polyphony limit. Allow
        // the extra queue without stealing notes that have yet to sound.
        synth.voices = Math.max(128, synth.notetab.length + 2);
      }
      schedule(event, position);
    }
    if (seconds > .15) for (const synth of banks) synth.voices = 128;
  }

  function tick() {
    if (!api.isRunning) return;
    if (cancelled && cancelled()) { stop(); return; }
    const position = ctx.currentTime - api.startTimeSec;
    if (position >= api.duration) {
      stop();
      if (api.onEnded) api.onEnded(api.callbackContext);
      return;
    }
    scheduleAhead(.15);
  }

  function start() {
    if (api.isRunning) return;
    if (cancelled && cancelled()) {
      const error = new Error('Afspilningen er annulleret.');
      error.name = 'AbortError';
      throw error;
    }
    const offset = api.pausedTimeSec || 0;
    try {
      const when = openGraph(offset);
      api.isRunning = true;
      api.startTimeSec = when - offset;
      api.pausedTimeSec = undefined;
      next = 0;
      // On resume or seek, tick skips ended notes and restarts held ones.
      timer = setInterval(tick, 35);
      tick();
      // Queue the pickup before the first score paint can delay the timer.
      scheduleAhead(2);
    } catch (error) {
      stop();
      throw error;
    }
  }

  function seek(value, units) {
    const seconds = units === 'seconds' ? value : units === 'beats'
      ? value * meta.ms / meta.beats / 1000 : value * musicalDuration;
    if (!Number.isFinite(seconds)) return;
    const resume = api.isRunning;
    stop();
    api.pausedTimeSec = Math.min(api.duration, Math.max(0, seconds));
    if (resume) start();
  }

  return api;
};
