import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const abc = new URL('../plugins/abc/', import.meta.url);
const distribution = JSON.parse(readFileSync(new URL('dist/plugin.json', abc), 'utf8'));
const bundled = JSON.parse(distribution.text).tiddlers;
const prefix = '$:/plugins/huwiki/abc/';

function fixture(captureLiveNotes, {offline=true, engineMode='auto'}={}) {
  const ticks = new Set();
  const attacks = [];
  let originalStarts = 0;
  const audioNode = () => ({
    gain: {value: 1, setTargetAtTime(value) { this.value = value; }},
    connect(target) { this.target = target; },
    disconnect() { this.target = undefined; }
  });
  const ctx = {
    sampleRate: 48000, currentTime: 5, state: 'running', destination: {},
    createDynamicsCompressor: audioNode, createGain: audioNode,
    createBuffer() { assert.fail('A live score must not allocate full-length PCM'); }
  };
  class Instrument {
    setAudioContext() {
      this.rhythm = [];
      this.tuningF = [];
      this.chpan = [];
      this.chvol = Array.from({length: 16}, audioNode);
    }
    setProgram() {}
    allSoundOff() {}
    noteOn(channel, pitch, velocity, when) { attacks.push({pitch, when, bus: this.chvol[channel].target}); }
    noteOff() {}
  }
  const levels = {'voice:0': 1, 'voice:1': .25};
  const replacements = {
    'live-sample-mixer.js': {async create(abc,config,meta,notes){return {duration:meta.sequence.totalDuration*meta.secondsPerWhole,stats:{pcmBytes:4096,sampleCount:notes.length,scheduled:true},audioBuffers:[],stop(){}}}},
    'tinysynth-core.js': Instrument,
    'tinysynth-renderer.js': {info: () => ({local: true})},
    'reserve-runtime.js': {},
    'accompaniment.js': {
      channelGain: (part, config) => config[part],
      createRoom: () => ({update() {}, dispose() {}}),
      createMixer: () => ({init() { originalStarts++; return Promise.resolve({}); }, stop() {}})
    }
  };
  if(captureLiveNotes)replacements['large-score-synth.js']={create(abc,config,meta,notes){
    captureLiveNotes(notes);return {duration:meta.sequence.totalDuration*meta.secondsPerWhole,stop(){}};
  }};
  function load(title) {
    const name = title.slice(prefix.length);
    if (Object.hasOwn(replacements, name)) return replacements[name];
    const module = {exports: {}};
    const code = name === 'audio-sequence.js' ? bundled[title].text : readFileSync(new URL('src/' + name, abc), 'utf8');
    runInNewContext(code, {
      module, exports: module.exports, require: load, setTimeout, clearTimeout, navigator:{onLine:!offline},
      setInterval(fn) { ticks.add(fn); return fn; },
      clearInterval(fn) { ticks.delete(fn); }
    }, {filename: name});
    return module.exports;
  }
  const ABC = {synth: {activeAudioContext: () => ctx, registerAudioContext() {}}};
  const mixer = load(prefix + 'reserve-mixer.js').createMixer(ABC, () => levels, {engineMode});
  async function init(duration) {
    // Both written voices use the same saxophone, with overlapping notes.
    const tracks = [60, 64].map((pitch, index) => {
      const track = [
        {cmd: 'program', instrument: 65},
        {cmd: 'note', pitch, duration: 1, volume: 90, start: 0},
        {cmd: 'note', pitch, duration: 1, volume: 90, start: duration - 1}
      ];
      track.huwabcVoice = index;
      return track;
    });
    await mixer.init({sequence: {tracks, totalDuration: duration}, millisecondsPerMeasure: 1000});
  }
  return {mixer, init, ctx, ticks, attacks, levels, originalStarts: () => originalStarts};
}

test('small automatic scores still initialize the original sample engine', async () => {
  const f = fixture(undefined, {offline:false});
  await f.init(4);
  assert.equal(f.originalStarts(), 1);
  assert.equal(f.mixer.getState().engine, 'original');
  f.mixer.release();
  assert.equal(f.ticks.size, 0);
});

test('oversized automatic scores stream independent voices and release the live scheduler', async () => {
  const f = fixture(), mixer = f.mixer;
  await f.init(400);
  await mixer.prime();
  assert.equal(f.originalStarts(), 0);
  assert.equal(mixer.getState().reason, 'large-score');
  assert.equal(mixer.audioBuffers.length, 0);
  mixer.start();
  assert.deepEqual(f.attacks.map(attack => attack.pitch), [60, 64], 'only the current notes are scheduled');
  const [first, second] = f.attacks.map(attack => attack.bus);
  assert.notEqual(first, second);
  assert.deepEqual([first.gain.value, second.gain.value], [1, .25]);
  f.levels['voice:0'] = 0;
  mixer.setVolumes();
  assert.deepEqual([first.gain.value, second.gain.value], [0, .25], 'one saxophone can be muted');

  f.ctx.currentTime += .5;
  assert.equal(mixer.pause(), .5);
  assert.equal(f.ticks.size, 0);
  assert.equal(mixer.getIsRunning(), false);
  mixer.resume();
  assert.equal(mixer.startTimeSec, f.ctx.currentTime - .5);
  mixer.seek(399, 'seconds');
  assert.deepEqual(f.attacks.slice(-2).map(attack => attack.pitch), [60, 64]);
  assert.equal(mixer.startTimeSec, f.ctx.currentTime - 399);
  mixer.release();
  assert.equal(f.ticks.size, 0);
  assert.equal(mixer.getIsRunning(), false);
  assert.equal(f.attacks.at(-1).bus.target, undefined);
});

test('live score queues future notes once across a blocking engraving and disconnects them on pause', async () => {
  const f = fixture();
  await f.init(400);
  await f.mixer.prime();
  f.mixer.seek(395, 'seconds');
  f.mixer.scheduleAhead(8);
  assert.equal(f.attacks.length, 0);
  f.mixer.start();
  assert.equal(f.attacks.length, 0);
  f.mixer.scheduleAhead(8);
  f.mixer.scheduleAhead(8);
  assert.deepEqual(f.attacks.map(a => [a.pitch, a.when]), [[60, 9], [64, 9]]);
  f.ctx.currentTime += 5;
  for (const tick of f.ticks) tick();
  assert.equal(f.attacks.length, 2);
  f.mixer.pause();
  assert.ok(f.attacks.every(a => !a.bus.target));
  f.mixer.release();
});

test('reserve swing uses the native ABCJS attacks and releases once, including pickups and tuplets', async()=>{
 const sequence={totalDuration:1400,tracks:[[
   {cmd:'program',instrument:65},
   ...[0,.125,.25,.375,.5,.5,.625,.6875,.75,.833333,.916667].map((start,i)=>({cmd:'note',pitch:60+i,duration:.125,volume:84,start})),
 ]]};
 for(const [den,pickup,swing] of [[4,0,66],[4,.125,66],[8,0,75],[4,0,50],[2,0,66]]){
   let got;const f=fixture(notes=>{got=Array.from(notes,n=>[n.pitch,n.start,n.end]);});
   const meter={num:den,den},visual={getMeterFraction:()=>meter,getPickupLength:()=>pickup,getBeatsPerMeasure:()=>4,setUpAudio:()=>sequence};
   const params={visualObj:visual,millisecondsPerMeasure:1000,options:{swing}};
   await f.mixer.init(params);await f.mixer.prime();f.mixer.release();
   const lib={exports:{}};
   runInNewContext(bundled[prefix+'vendor/abcjs.js'].text,{module:lib,exports:lib.exports,window:{abcjsAudioContext:f.ctx}});
   const native=new lib.exports.synth.CreateSynth();
   Object.assign(native,{flattened:sequence,options:{swing},meterFraction:meter,pickupLength:pickup,meterSize:1,fadeLength:0,millisecondsPerMeasure:1000,audioBufferPossible:true});
   let expected;
   const captured=new Error('Captured the native note map before PCM rendering');
   native.sequenceCallback=tracks=>{expected=Array.from(tracks[0],n=>[n.pitch,n.start,n.end]);throw captured;};
   await assert.rejects(native.prime(),error=>error===captured);
   assert.deepEqual(got,expected);
   if(den===4&&pickup===0&&swing===66)assert.deepEqual(got[1],[61,.165,.25]);
 }
});

test('oversized automatic online scores stream the original sample bank', async () => {
  const f=fixture(undefined,{offline:false});
  await f.init(400); await f.mixer.prime();
  assert.equal(f.mixer.getState().engine,'original');
  assert.equal(f.mixer.getState().reason,'live-samples');
  assert.equal(f.mixer.getState().pcmBytes,4096);
  assert.equal(f.mixer.audioBuffers.length,0);
  f.mixer.release();
});
test('TinySynth remains a manual choice online for large scores', async () => {
  const f=fixture(undefined,{offline:false,engineMode:'tiny'});
  await f.init(400); await f.mixer.prime();
  assert.equal(f.mixer.getState().engine,'tiny');
  f.mixer.release();
});

