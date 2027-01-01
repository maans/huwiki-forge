/*\
title: $:/plugins/huwiki/abc/reserve-mixer.js
type: application/javascript
module-type: library
\*/
(function () {
'use strict';
var Accompaniment = require('$:/plugins/huwiki/abc/accompaniment.js');
var Sequence = require('$:/plugins/huwiki/abc/audio-sequence.js');
var Runtime = require('$:/plugins/huwiki/abc/reserve-runtime.js');
var LiveSampleMixer = require('$:/plugins/huwiki/abc/live-sample-mixer.js');
var LargeScoreSynth = require('$:/plugins/huwiki/abc/large-score-synth.js');
var TinyRenderer = require('$:/plugins/huwiki/abc/tinysynth-renderer.js');
var originalLibraries = new WeakMap(), previews = new Set();
var DEFAULT_FONT = 'https://paulrosen.github.io/midi-js-soundfonts/abcjs/';

function abortError() { var e = new Error('Lydforberedelsen blev afbrudt.'); e.name = 'AbortError'; e.code = 'cancelled'; return e; }
function timedError() { var e = new Error('Det oprindelige samplebibliotek svarede ikke i tide.'); e.code = 'original-timeout'; return e; }
function rejectIfCancelled(check) { if (check()) throw abortError(); }
function waitFor(promise, check, milliseconds, timeoutFactory) {
  return new Promise(function (resolve, reject) {
    var done = false, timer, poll;
    function finish(error, result) { if (done) return; done = true; clearTimeout(timer); clearInterval(poll); error ? reject(error) : resolve(result); }
    timer = setTimeout(function () { finish((timeoutFactory || timedError)()); }, Math.max(1, milliseconds));
    poll = setInterval(function () { if (check()) finish(abortError()); }, 35);
    Promise.resolve(promise).then(function (v) { try { rejectIfCancelled(check); finish(null, v); } catch (e) { finish(e); } }, function (e) { finish(e); });
    if (check()) finish(abortError());
  });
}
function timeout(value, fallback) { value = Number(value); return Number.isFinite(value) && value >= 50 ? value : fallback; }
function mainContext(ABC) { var c = ABC.synth.activeAudioContext(); if (!c) throw new Error('Lydkonteksten er ikke klar. Tryk på Afspil.'); return c; }
function freshOriginal(ABC, options) {
  var record = originalLibraries.get(ABC);
  if (!record) { record = { current: ABC, failed: false }; originalLibraries.set(ABC, record); }
  if (record.failed) {
    var make = options.createOriginalABC || ABC.huwikiCreateAudioLibrary;
    if (!make) {
      try { make = require('$:/plugins/huwiki/abc/loader.js').createAudioLibrary; } catch (_) {}
    }
    if (make) { record.current = make(); record.failed = false; }
  }
  var context = mainContext(ABC);
  record.current.synth.registerAudioContext(context);
  return record.current;
}
function markFailed(ABC, usedABC) { var record = originalLibraries.get(ABC); if (record && record.current === usedABC) record.failed = true; }
function cloneSequence(sequence) {
  var copy = Object.assign({}, sequence);
  copy.tracks = sequence.tracks.map(function(track){
    var key = track.huwabcVoice !== undefined ? 'voice:' + track.huwabcVoice : track.huwabcPart || 'melodyVolume';
    var points = sequence.huwabcExpression && sequence.huwabcExpression[key];
    var copied = track.map(function(event){
      var note = Object.assign({},event);
      if(points && points.length && event.volume > 0 && event.huwabcDryVelocity !== undefined) note.volume = event.huwabcDryVelocity;
      return note;
    });
    if(track.huwabcPart) copied.huwabcPart = track.huwabcPart;
    if(track.huwabcVoice !== undefined) copied.huwabcVoice = track.huwabcVoice;
    return copied;
  });
  return copy;
}
function capture(params, extend) {
  var v = params.visualObj, o = params.options || {};
  var sequence = v ? v.setUpAudio(o) : params.sequence;
  if (!sequence || !Array.isArray(sequence.tracks)) throw new Error('Musiksekvensen mangler.');
  // Sound before and after the song (sing-along). The score keeps its clock.
  var extra = extend ? extend(sequence) : null;
  if (extra) sequence = extra.sequence;
  var meter = v ? v.getMeterFraction() : { num: 1, den: 1 };
  var meterSize = meter.den ? meter.num / meter.den : 1;
  var ms = params.millisecondsPerMeasure || (v ? v.millisecondsPerMeasure(sequence.tempo) : 1000);
  if (!(ms > 0) || !(meterSize > 0) || !Number.isFinite(sequence.totalDuration)) throw new Error('Musikkens tempo eller længde er ugyldig.');
  var swing=Number(o.swing),pickup=v&&!o.drumIntro&&typeof v.getPickupLength==='function'?v.getPickupLength():0;
  if (extra) pickup += extra.lead;
  var captured = alignSwingExpression(cloneSequence(sequence),swing,meter.den,pickup), initParams = Object.assign({}, params);
  if (v) {
    // Prepare MIDI timing on the real visual object once, then give both
    // engines the same immutable musical events. No source is rewritten.
    var proxy = Object.create(v); proxy.setUpAudio = function () { return cloneSequence(captured); };
    if (extra) proxy.getPickupLength = function () { return pickup; };
    initParams.visualObj = proxy;
  } else initParams.sequence = cloneSequence(captured);
  return { extra: extra, sequence: captured, initParams: initParams, swing: swing, meterDen: meter.den, pickup: pickup, ms: ms, meterSize: meterSize, beats: v ? v.getBeatsPerMeasure() : 4, visualObj: v, secondsPerWhole: ms / 1000 / meterSize };
}
function exceedsBufferBudget(meta, rate, budget) {
  var groups = new Set(['melodyVolume']);
  meta.sequence.tracks.forEach(function (track) {
    groups.add(track.huwabcVoice !== undefined ? 'voice:' + track.huwabcVoice : track.huwabcPart || 'melodyVolume');
  });
  var frames = Math.ceil((meta.sequence.totalDuration * meta.secondsPerWhole + 2) * rate);
  return frames * 2 * Float32Array.BYTES_PER_ELEMENT * groups.size > budget;
}
// ABCJS applies swing after setUpAudio, when its sample synth primes the
// note map. The reserve synths consume the same note map in whole-note units.
function groupedNotes(meta,onSwing) {
  if(!(meta.swing>50)||(meta.meterDen!==4&&meta.meterDen!==8))return Sequence.notesFromSequence(meta.sequence,meta.secondsPerWhole);
  var notes=Sequence.notesFromSequence(meta.sequence,1),tracks=meta.sequence.tracks.map(function(){return [];});
  notes.forEach(function(note){tracks[note.trackIndex].push(note);});
  var beat=1/meta.meterDen,half=beat/2,shift=half*(Math.min(meta.swing,75)/50-1);
  tracks.forEach(function(track){
    var pickup=meta.pickup;

  // Swing distinct attacks as units, including every note of a chord.
  var eps=0.0000011, prev=-1;
  for(var first=0,after;first<track.length;first=after){
    var at=track[first].start;
    for(after=first+1;after<track.length&&Math.abs(track[after].start-at)<eps;after++){}
    var step=Math.round((at-pickup)/half);
    if(step%2!==0&&Math.abs(at-pickup-step*half)<eps&&
       (prev<0||track[prev].start<=at-half+eps)&&
       (after===track.length||track[after].start>=at+half-eps)){
      for(var k=first;k<after;k++){
        track[k].start=at+shift;
        if(onSwing)onSwing(track[k].part,at,shift);
      }
      for(var k=prev;k>=0&&k<first;k++){
        if(Math.abs(track[k].end-at)<eps)track[k].end=at+shift;
      }
    }
    prev=first;
  }
  });
  notes.forEach(function(note){note.start*=meta.secondsPerWhole;note.end*=meta.secondsPerWhole;});
  return notes.sort(function(a,b){return a.start-b.start||a.trackIndex-b.trackIndex||a.pitch-b.pitch;});
}
// Expression is written at score positions; its attacks and short fp releases
// follow the actual note when ABCJS delays an isolated swing eighth.
function alignSwingExpression(sequence,swing,meterDen,pickup) {
  if(!sequence.huwabcExpression||sequence.huwabcSwingExpression||!(swing>50)||(meterDen!==4&&meterDen!==8))return sequence;
  var shifts=new Map(),curves={};
  groupedNotes({sequence:sequence,swing:swing,meterDen:meterDen,pickup:pickup,secondsPerWhole:1},function(part,onset,delay){
    if(!shifts.has(part))shifts.set(part,new Map());
    shifts.get(part).set(Math.round(onset*100000),delay);
  });
  Object.keys(sequence.huwabcExpression).forEach(function(part){
    var delays=shifts.get(part),points=sequence.huwabcExpression[part];
    curves[part]=!delays?points:points.map(function(p){
      var anchor=p.anchor===undefined?p.time:p.anchor,delay=delays.get(Math.round(anchor*100000));
      return delay?Object.assign({},p,{time:p.time+delay}):p;
    }).sort(function(a,b){return a.time-b.time;});
  });
  return Object.assign({},sequence,{huwabcExpression:curves,huwabcSwingExpression:true});
}
async function validateOriginal(buffer, meta, cancelled) {
  var notes = groupedNotes(meta), parts = ['melodyVolume'];
  meta.sequence.tracks.forEach(function (t) { var k = t.huwabcVoice !== undefined ? 'voice:' + t.huwabcVoice : (t.huwabcPart || 'melodyVolume'); if (parts.indexOf(k) < 0) parts.push(k); });
  var required = new Set(notes.map(function (n) { return n.part; }));
  var stats={parts:[]};
  if (!notes.length) return stats;
  if (!buffer.audioBuffers || buffer.audioBuffers.length !== parts.length) throw new Error('Det oprindelige samplebibliotek leverede ikke alle stemmer.');
  for (var b = 0; b < buffer.audioBuffers.length; b++) {
    var audio = buffer.audioBuffers[b], nonzero = false, peak=0;
    if (!audio || !audio.length) throw new Error('En lydstemme kunne ikke dannes.');
    for (var c = 0; c < audio.numberOfChannels; c++) {
      var data = audio.getChannelData(c);
      for (var i = 0; i < data.length; i++) {
        if (!Number.isFinite(data[i])) throw new Error('Det oprindelige samplebibliotek gav ugyldige lyddata.');
        if (Math.abs(data[i]) > 1e-9) nonzero = true;
        peak=Math.max(peak,Math.abs(data[i]));
        if ((i & 262143) === 0) { rejectIfCancelled(cancelled); await new Promise(function (resolve) { setTimeout(resolve, 0); }); }
      }
    }
    if (required.has(parts[b]) && !nonzero) throw new Error('Det oprindelige samplebibliotek gav tavs lyd i en nødvendig stemme.');
    stats.parts.push({part:parts[b],peak:peak});
  }
  return stats;
}
function createFluidBuffer(ABC, getConfig, meta, buffers, headroom, cancelled) {
  var synth = new ABC.synth.CreateSynth(), gains = [], expressionNodes = [], keys = Object.keys(buffers);
  var ctx = mainContext(ABC), room, rawStop = synth.stop, rawStart = synth.start, rawSeek = synth.seek, run=0;
  synth.audioBufferPossible = true; synth.flattened = meta.sequence;
  synth.millisecondsPerMeasure = meta.ms; synth.meterSize = meta.meterSize; synth.beatsPerMeasure = meta.beats;
  synth.fadeLength = 2000; synth.duration = meta.sequence.totalDuration * meta.secondsPerWhole + 2;
  synth.audioBuffers = keys.map(function (k) { return buffers[k]; });
  function level(key) { return Accompaniment.channelGain(key, getConfig()) * headroom; }
  synth.setVolumes = function () { if (room) room.update(gains, getConfig().reverb / 100); gains.forEach(function (g, i) { g.gain.setTargetAtTime(level(keys[i]), ctx.currentTime, .015); }); };
  synth.disposeMixer = function () { if (room) {room.dispose(); room = null;} gains.forEach(function (g) { try { g.disconnect(); } catch (_) {} }); gains = []; expressionNodes.forEach(function(g){g.disconnect();});expressionNodes=[]; };
  synth._kickOffSound = function (seconds) {
    rejectIfCancelled(cancelled);
    synth.stop(); synth.isRunning = true;
    var at = ctx.currentTime, offset = Math.min(Math.max(0, seconds || 0), Math.max(0, synth.duration - 1 / ctx.sampleRate));
    synth.directSource = synth.audioBuffers.map(function (buffer, i) {
      var gain = ctx.createGain(), source = ctx.createBufferSource();
      gain.gain.value = level(keys[i]); gain.connect(ctx.destination); gains.push(gain);
      source.buffer = buffer;
      var input=meta.sequence.huwabcExpression?Accompaniment.expressionInput(ctx,gain,meta.sequence,keys[i],meta.secondsPerWhole,at,offset,expressionNodes):gain;
      source.connect(input); source.start(at, offset); return source;
    });
    room = Accompaniment.createRoom(ctx); room.update(gains, getConfig().reverb / 100);
    if (synth.onEnded && synth.directSource[0]) {var stamp=run,first=synth.directSource[0];first.onended = function () { if(stamp===run&&synth.isRunning&&synth.directSource[0]===first)synth.onEnded(synth.callbackContext); };}
  };
  synth.start = function () { rejectIfCancelled(cancelled); return rawStart.call(synth); };
  synth.seek = function (position, units) {
    var wasRunning = synth.isRunning;
    var result = rawSeek.call(synth, position, units);
    // Keep subsequent pause/resume relative to the new seek position.
    if (wasRunning) synth.startTimeSec = ctx.currentTime - (synth.pausedTimeSec || 0);
    return result;
  };
  synth.stop = function () {run++;(synth.directSource||[]).forEach(function(source){source.onended=null;});var n = rawStop.call(synth); synth.disposeMixer(); return n; };
  synth._huwikiParts = keys; synth._huwikiHeadroom = headroom;
  return synth;
}

function createMixer(ABC, getConfig, options) {
  options = options || {}; getConfig = getConfig || function () { return {}; };
  var generation = 0, forced = false, inner = null, originalABC = null, meta = null, initPromise = null;
  var job = null, state = { engine: 'original', phase: 'idle', reason: null, local: false, details: null };
  var pcmBudget = Number(options.maxPcmBytes) || 256 * 1024 * 1024;
  var runtime = options.runtime || Runtime, lastParams = null;
  function status(change) {
    state = Object.assign({}, state, change);
    if (typeof options.onStatus === 'function' && !(options.isCancelled && options.isCancelled())) options.onStatus(Object.assign({}, state));
  }
  function mode() {
    if (forced || (typeof options.forceReserve === 'function' ? options.forceReserve() : options.forceReserve === true)) return 'fluid';
    var value = typeof options.engineMode === 'function' ? options.engineMode() : options.engineMode;
    if(!value && options.wiki && options.wiki.getTiddlerText)value=options.wiki.getTiddlerText('$:/config/huwiki/abc/audio-engine-mode','auto');
    return ['auto','original','fluid','tiny'].indexOf(value) >= 0 ? value : 'auto';
  }
  function offline() { return typeof navigator !== 'undefined' && navigator.onLine === false; }
  function mayAutoTiny(current) { return current.mode === 'auto' && current.offline; }
  function stopInner() { if (inner) { try { inner.stop(); } catch (_) {} if (inner.disposeMixer) inner.disposeMixer(); } }
  function isCancelled(token) { return token !== generation || !!(options.isCancelled && options.isCancelled()); }
  function setupJob() {
    var token = ++generation;
    return { token: token, cancelled: function () { return isCancelled(token); }, deadline: Date.now() + (offline() ? timeout(options.offlineOriginalTimeoutMs, 4000) : timeout(options.originalTimeoutMs, 15000)), error: null, selectedFluid: false, selectedTiny: false, mode: mode(), offline: offline() };
  }
  async function selectFluid(current, reason) {
    rejectIfCancelled(current.cancelled); current.selectedFluid = true;
    stopInner(); inner = null;
    status({ engine: 'fluid', phase: 'loading', reason: reason, details: current.error ? String(current.error.message || current.error) : null });
    return { cached: [], loaded: [], error: [], reserve: true, reason: reason };
  }
  async function selectTiny(current, reason) {
    rejectIfCancelled(current.cancelled); current.selectedTiny=true;
    stopInner(); inner=null;
    status({engine:'tiny',phase:'loading',reason:reason,details:current.error?String(current.error.message||current.error):null,local:true});
    return {cached:[],loaded:[],error:[],reserve:true,reason:reason};
  }
  function begin(params) {
    stopInner(); lastParams=params; job=setupJob(); var current=job;
    meta=capture(params,options.extend);current.meta=meta;current.params=params;
    var requested=current.mode;
    status({engine:requested==='auto'?'original':requested,mode:requested,phase:'loading',reason:requested==='auto'?null:'manual',details:null,stats:null,resourceInfo:null,pcmBytes:null,progress:0});
    // Large scores use the same samplebank in real time, not full-song stems.
    if (meta.sequence.huwabcGlides||exceedsBufferBudget(meta, mainContext(ABC).sampleRate, pcmBudget)) {
      if (requested==='tiny' || requested==='auto' && current.offline) {
        current.live = true;
        return selectTiny(current,'large-score');
      }
      if (requested==='auto'||requested==='original') {
        current.liveSamples=true;
        status({engine:'original',phase:'loading',reason:'live-samples'});
        return {cached:[],loaded:[],error:[],reason:'live-samples'};
      }
    }
    if (requested==='fluid') return selectFluid(current,'manual');
    if (requested==='tiny') return selectTiny(current,'manual');
    // Try the original samples even when offline: cached soundfonts may work.
    // For buffered scores, online sample errors fall back to FluidSynth.
    originalABC=freshOriginal(ABC,options);
    var usedABC=originalABC,candidate=Accompaniment.createMixer(usedABC,getConfig);inner=candidate;
    var args=Object.assign({},meta.initParams),debug=args.debugCallback;
    args.options=Object.assign({},args.options||{});
    if(!args.options.soundFontUrl)args.options.soundFontUrl=options.wiki&&options.wiki.getTiddlerText?options.wiki.getTiddlerText('$:/config/huwiki/abc/soundfont',DEFAULT_FONT).trim():DEFAULT_FONT;
    args.audioContext=mainContext(ABC);
    args.debugCallback=function(message){if(debug)debug(message);if(/^loadBatch catch /.test(String(message)))current.error=new Error(String(message).replace(/^loadBatch catch /,''));};
    return waitFor(candidate.init(args),current.cancelled,Math.max(1,current.deadline-Date.now())).then(function(result){
      if(current.error||result&&result.error&&result.error.length)throw current.error||new Error('Nødvendige samples kunne ikke indlæses: '+result.error.slice(0,3).join(', '));
      return result;
    }).catch(function(e){
      if(e.name==='AbortError'||current.cancelled())throw abortError();
      current.error=e;markFailed(ABC,usedABC);
      if(requested==='original')throw e;
      return selectFluid(current,'sample-error');
    });
  }
  async function primeFluid(current) {
    rejectIfCancelled(current.cancelled);
    var currentMeta = current.meta;
    var ctx = mainContext(ABC), notes = groupedNotes(currentMeta), duration = currentMeta.sequence.totalDuration * currentMeta.secondsPerWhole + 2;
    var parts = new Set(notes.map(function (n) { return n.part; }));
    var renderRate=Math.min(ctx.sampleRate,Math.floor(pcmBudget/(duration*8*Math.max(1,parts.size))));
    renderRate=renderRate>=ctx.sampleRate?ctx.sampleRate:renderRate>=32000?32000:renderRate>=24000?24000:renderRate>=22050?22050:renderRate>=16000?16000:0;
    var estimate = Math.ceil(duration * (renderRate||ctx.sampleRate)) * 2 * 4 * Math.max(1, parts.size);
    if (estimate > pcmBudget) { var tooLarge = new Error('Reservelyden kræver for meget hukommelse i denne testversion (' + Math.ceil(estimate / 1048576) + ' MiB lyddata). Brug et kortere nodeark eller et højere øvetempo.'); tooLarge.code = 'reserve-memory-limit'; throw tooLarge; }
    // AudioBuffers can be created at a different rate from the playback
    // AudioContext. Keep the renderer's strict rate check aligned with the
    // requested render rate, while using the real context as allocator.
    var renderContext=renderRate===ctx.sampleRate?ctx:{sampleRate:renderRate,createBuffer:ctx.createBuffer.bind(ctx)};
    var buffers, renderer, bound = 0;
    if (notes.length) {
      renderer = await waitFor(runtime.getRenderer(renderContext, Object.assign({}, options, { cancelled: current.cancelled })), current.cancelled, timeout(options.reserveTimeoutMs, 60000), function () { var e = new Error('Reservelyden kunne ikke indlæses i tide.'); e.code = 'reserve-timeout'; return e; });
      rejectIfCancelled(current.cancelled);
      buffers = await renderer.render(notes, duration, renderContext, { cancelled: current.cancelled, onProgress: function (value) { if (!current.cancelled()) status({ progress: value.fraction }); } });
      (renderer.stats.parts || []).forEach(function (p) { bound += p.peak; });
    } else { buffers = { melodyVolume: ctx.createBuffer(2, Math.max(1, Math.ceil(duration * ctx.sampleRate)), ctx.sampleRate) }; }
    rejectIfCancelled(current.cancelled);
    inner = createFluidBuffer(ABC, getConfig, currentMeta, buffers, bound > .9 ? .9 / bound : 1, function () { return !!(options.isCancelled && options.isCancelled()); });
    // Native loop and Stop/restart reuse the PCM. Cancellation only cancels
    // preparation; new start calls are guarded through the outer mixer below.
    inner.onEnded = current.params.options && current.params.options.onEnded;
    inner.callbackContext = current.params.options && current.params.options.callbackContext;
    var info = runtime.info ? runtime.info() : { local: true };
    status({ engine: 'fluid', phase: 'ready', local: info.local, progress: 1, resourceInfo: info, pcmBytes: estimate, stats: renderer ? JSON.parse(JSON.stringify(renderer.stats)) : null });
    return { status: ctx.state, duration: inner.duration, reserve: true };
  }
  async function primeTiny(current) {
    rejectIfCancelled(current.cancelled);
    var currentMeta=current.meta,ctx=mainContext(ABC),notes=groupedNotes(currentMeta);
    var duration=currentMeta.sequence.totalDuration*currentMeta.secondsPerWhole+2;
    // TinySynth is an emergency fallback, not a high-resolution sample bank.
    // Use 24 kHz PCM to halve memory/time versus 48 kHz iPad audio.
    var renderRate=Math.min(24000,ctx.sampleRate);
    var parts=new Set(notes.map(function(n){return n.part;}));
    var estimate=Math.ceil(duration*renderRate)*2*4*Math.max(1,parts.size);
    if(estimate>pcmBudget){var tooLarge=new Error('TinySynth kræver for meget hukommelse ('+Math.ceil(estimate/1048576)+' MiB). Prøv et kortere nodeark.');tooLarge.code='tiny-memory-limit';throw tooLarge;}
    var peaks=Object.create(null);
    var buffers=await waitFor(TinyRenderer.render(notes,duration,{sampleRate:renderRate},{
      cancelled:current.cancelled,onProgress:function(progress){
        if(!current.cancelled()){peaks[progress.part]=progress.peak;status({progress:progress.fraction});}
      }
    }),current.cancelled,timeout(options.tinyTimeoutMs,90000),function(){var e=new Error('TinySynth kunne ikke klargøre lydsporet i tide.');e.code='tiny-timeout';return e;});
    rejectIfCancelled(current.cancelled);
    var bound=Object.values(peaks).reduce(function(total,value){return total+value;},0);
    inner=createFluidBuffer(ABC,getConfig,currentMeta,buffers,bound>.9?.9/bound:1,function(){return !!(options.isCancelled&&options.isCancelled());});
    inner.onEnded=current.params.options&&current.params.options.onEnded;
    inner.callbackContext=current.params.options&&current.params.options.callbackContext;
    status({engine:'tiny',phase:'ready',local:true,progress:1,resourceInfo:TinyRenderer.info(),pcmBytes:estimate,details:null});
    return {status:ctx.state,duration:inner.duration,reserve:true};
  }
  var api = {};
  api.init = function (params) {
    try { initPromise=Promise.resolve(begin(params)); } catch(e){initPromise=Promise.reject(e);}
    return initPromise;
  };
  api.prime = async function () {
    if(!job||!initPromise)throw new Error('Afspilleren er ikke forberedt.');
    var current=job;
    try {
      await initPromise;rejectIfCancelled(current.cancelled);
      if(current.liveSamples){
        try {
          var live=await waitFor(LiveSampleMixer.create(ABC,getConfig,current.meta,groupedNotes(current.meta),{
            soundFontUrl:options.wiki&&options.wiki.getTiddlerText?options.wiki.getTiddlerText('$:/config/huwiki/abc/soundfont',DEFAULT_FONT).trim():DEFAULT_FONT,
            cancelled:function(){return current.cancelled()||current.sampleCancelled;},
            onProgress:function(progress){if(!current.cancelled())status({progress:progress});}
          }),current.cancelled,timeout(options.liveSampleTimeoutMs,current.mode==='auto'?15000:120000),function(){current.sampleCancelled=true;return new Error('Samplebiblioteket kunne ikke klargøres i tide.');});
          rejectIfCancelled(current.cancelled);
          inner=live;
          inner.onEnded=current.params.options&&current.params.options.onEnded;
          inner.callbackContext=current.params.options&&current.params.options.callbackContext;
          status({engine:'original',phase:'ready',reason:'live-samples',progress:1,local:false,pcmBytes:live.stats.pcmBytes,stats:live.stats});
          return {status:mainContext(ABC).state,duration:inner.duration};
        }catch(e){
          current.sampleCancelled=true;
          if(e.name==='AbortError'||current.cancelled()||current.mode==='original')throw e;
          // A single missing instrument must not silence an entire live score.
          // Preserve per-voice mixing, slides and hammer-ons in the local engine.
          current.error=e;current.live=true;
          await selectTiny(current,'sample-error');
        }
      }
      if(!current.selectedFluid&&!current.selectedTiny){
        var candidate=inner,usedABC=originalABC;
        try {
          var result=await waitFor(candidate.prime(),current.cancelled,Math.max(1,current.deadline-Date.now()));
          var stats=await validateOriginal(candidate,current.meta,current.cancelled);rejectIfCancelled(current.cancelled);
          status({engine:'original',phase:'ready',reason:null,local:current.offline,details:null,progress:1,stats:stats});
          return result;
        }catch(e){
          if(e.name==='AbortError'||current.cancelled())throw abortError();
          current.error=e;markFailed(ABC,usedABC);
          if(current.mode==='original')throw e;
          await selectFluid(current,'sample-error');
        }
      }
      if (current.live) {
        inner = LargeScoreSynth.create(ABC, getConfig, current.meta, groupedNotes(current.meta), current.cancelled);
        inner.onEnded = current.params.options && current.params.options.onEnded;
        inner.callbackContext = current.params.options && current.params.options.callbackContext;
        status({ engine: 'tiny', phase: 'ready', local: true, progress: 1, resourceInfo: TinyRenderer.info() });
        return { status: mainContext(ABC).state, duration: inner.duration, reserve: true };
      }
      if(current.selectedTiny)return await primeTiny(current);
      try {return await primeFluid(current);}
      catch(e){
        if(e.name==='AbortError'||current.cancelled())throw abortError();
        if(!mayAutoTiny(current))throw e;
        current.error=e;
        await selectTiny(current,'offline-fluid-unavailable');
        return await primeTiny(current);
      }
    }catch(e){
      if(e.name!=='AbortError'&&!current.cancelled())status({phase:'error',details:String(e.message||e)});
      throw e;
    }
  };
  api.cancel = function () { ++generation; stopInner(); if (state.phase === 'loading') status({ phase: 'cancelled' }); };
  api.stop = function () { var elapsed; if (inner) elapsed = inner.stop(); if (state.phase === 'loading') api.cancel(); return elapsed; };
  api.disposeMixer = function () { if (state.phase === 'loading') api.cancel(); if (inner && inner.disposeMixer) inner.disposeMixer(); };
  api.release = function () { api.cancel(); if (inner) inner.audioBuffers = []; inner = null; meta = null; initPromise = null; };
  api.start = function () { if (!inner || state.phase !== 'ready' || options.isCancelled && options.isCancelled()) throw abortError(); return inner.start(); };
  api.pause = function () { if (state.phase === 'loading') { api.cancel(); return; } if (inner) return inner.pause(); };
  api.resume = api.start;
  // The player counts from the song's first note. Any introduction lies before
  // zero and the closing chord after the song, in the same prepared sound.
  function extra() { return meta && meta.extra || null; }
  function leadSeconds() { var e = extra(); return e ? e.lead * meta.secondsPerWhole : 0; }
  api.seek = function (position, units) {
    if (!inner || state.phase !== 'ready') return;
    if (!extra() && !options.extend) return inner.seek(position, units);
    var seconds = units === 'seconds' ? position : units === 'beats' ? position * meta.ms / meta.beats / 1000 : position * (extra() ? extra().song : meta.sequence.totalDuration) * meta.secondsPerWhole;
    if (!Number.isFinite(seconds)) return;
    // Back at the very beginning, the next Play includes the introduction.
    var running = inner.isRunning, target = seconds <= 0 && !running ? 0 : Math.max(0, leadSeconds() + seconds), result = inner.seek(target, 'seconds');
    // ABCJS keeps its old starting point when a playing sound is moved.
    if (running && inner.isRunning) { var began = mainContext(ABC).currentTime - target; if (Math.abs(began - inner.startTimeSec) > .05) inner.startTimeSec = began; }
    return result;
  };
  api.leadSeconds = leadSeconds;
  api.songPosition = function () {
    if (!inner) return 0;
    var at = inner.isRunning && Number.isFinite(inner.startTimeSec) ? mainContext(ABC).currentTime - inner.startTimeSec : inner.pausedTimeSec || 0;
    return at - leadSeconds();
  };
  api.closing = function () { var e = extra(); return e && e.tail ? { follows: e.follows, at: e.tailAt * meta.secondsPerWhole, seconds: e.tail * meta.secondsPerWhole, wait: (e.tailAt + e.tail - e.song) * meta.secondsPerWhole, ring: (e.tailAt - e.song) * meta.secondsPerWhole } : null; };
  api.seekClosing = function () { var c = api.closing(); if (c && inner) inner.seek(leadSeconds() + c.at, 'seconds'); return c; };
  api.finished = function () { if (inner) return inner.finished(); };
  api.setVolumes = function () { if (inner && inner.setVolumes) inner.setVolumes(); };
  api.scheduleAhead = function (seconds) { if (inner && inner.scheduleAhead) inner.scheduleAhead(seconds); };
  api.download = function () { if (inner && inner.download) return inner.download(); };
  api.getAudioBuffer = function () { return inner && inner.getAudioBuffer(); };
  api.getIsRunning = function () { return !!(inner && inner.getIsRunning()); };
  api.getState = function () {
    var ctx=mainContext(ABC),config=getConfig(),keys=inner&&inner._huwikiParts||[];
    return Object.assign({},state,{output:{context:ctx.state,running:!!(inner&&inner.isRunning),channels:keys.map(function(key){return {part:key,gain:Accompaniment.channelGain(key,config)};})}});
  };
  api.setForceReserve = function(value){forced=!!value;api.cancel();state.phase='idle';return forced;};
  api.retryOriginal = function () { return api.setForceReserve(false); };
  api.audition = function (notes, tune, more) {return audition(ABC,notes,tune,Object.assign({},options,more||{},{getConfig:getConfig,engineMode:mode(),forceReserve:false}));};
  ['duration', 'fadeLength', 'audioBuffers', 'flattened', 'directSource', 'isRunning', 'pausedTimeSec', 'startTimeSec', 'millisecondsPerMeasure', 'beatsPerMeasure'].forEach(function (key) { Object.defineProperty(api, key, { enumerable: true, get: function () {
    var value = inner && inner[key];
    if (!Number.isFinite(value) || !extra()) return value;
    if (key === 'duration') return extra().song * meta.secondsPerWhole + 2;
    if (key === 'pausedTimeSec') return Math.max(0, value - leadSeconds());
    if (key === 'startTimeSec') return value + leadSeconds();
    return value;
  } }); });
  return api;
}

function normalizePreview(notes) {
  return (notes || []).map(function (n) { return typeof n === 'number' ? { pitch: n } : n; }).filter(function (n) { return n && Number.isFinite(Number(n.pitch)); }).map(function (n) {
    var velocity = Number(n.volume);
    return { pitch: Math.max(0, Math.min(127, Math.round(Number(n.pitch)))), instrument: Math.max(0, Math.min(128, Math.round(Number(n.instrument) || 0))), volume: Math.max(1, Math.min(127, Number.isFinite(velocity) ? velocity : 84)), duration: Math.max(.075, Math.min(.5, Number(n.durationInMeasures || n.duration) || .25)), cents: Number(n.cents) || 0, part: /^(?:voice:\d+|bassVolume|chordVolume|drumVolume|metronomeVolume)$/.test(String(n.huwabcPreviewPart||''))?String(n.huwabcPreviewPart):null };
  });
}
function stopAuditions() { Array.from(previews).forEach(function (preview) { preview.cancel(); preview.release(); }); previews.clear(); }
async function audition(ABC, notes, tune, options) {
  options = options || {}; var pitches = normalizePreview(notes); if (!pitches.length) return false;
  stopAuditions();
  var ctx = mainContext(ABC), ms = tune && tune.millisecondsPerMeasure ? Number(tune.millisecondsPerMeasure()) : 2000;
  if (!Number.isFinite(ms) || ms < 100 || ms > 15000) ms = 2000;
  var tracks = pitches.map(function (p) { var duration = Math.min(p.duration, 1150 / ms),track=[{ cmd: 'program', channel: p.instrument === 128 ? 9 : 0, instrument: p.instrument }, { cmd: 'note', start: 0, duration: duration, pitch: p.pitch, volume: p.volume, instrument: p.instrument, cents: p.cents, gap: 0 }];if(p.part&&p.part.indexOf('voice:')===0)track.huwabcVoice=p.part.slice(6);else if(p.part)track.huwabcPart=p.part;return track; });
  var sequence = { tracks: tracks, totalDuration: Math.max.apply(null, tracks.map(function (t) { return t[1].duration; })), tempo: 120 };
  var mixer = createMixer(ABC, options.getConfig || function () { return { melodyVolume: 100 }; }, options), finished = false, cleanupTimer;
  function done() { if (finished) return; finished = true; clearTimeout(cleanupTimer); previews.delete(mixer); mixer.release(); }
  previews.add(mixer);
  try {
    if (ctx.resume) await ctx.resume();
    if (!previews.has(mixer) || options.isCancelled && options.isCancelled()) throw abortError();
    var font = options.soundFontUrl || (options.wiki && options.wiki.getTiddlerText ? options.wiki.getTiddlerText('$:/config/huwiki/abc/soundfont', DEFAULT_FONT) : DEFAULT_FONT);
    await mixer.init({ sequence: sequence, millisecondsPerMeasure: ms, audioContext: ctx, options: { soundFontUrl: font, onEnded: done } });
    await mixer.prime();
    if (!previews.has(mixer) || options.isCancelled && options.isCancelled()) throw abortError();
    mixer.start(); cleanupTimer = setTimeout(done, ((mixer.duration || 2) + .15) * 1000);
    return true;
  } catch (e) { done(); throw e; }
}
exports.alignSwingExpression = alignSwingExpression;
exports.createMixer = createMixer;
exports.audition = audition;
exports.stopAuditions = stopAuditions;
exports.DEFAULT_FONT = DEFAULT_FONT;
})();


