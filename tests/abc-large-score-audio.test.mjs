import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const abc = new URL('../plugins/abc/', import.meta.url);
const distribution = JSON.parse(readFileSync(new URL('dist/plugin.json', abc), 'utf8'));
const bundled = JSON.parse(distribution.text).tiddlers;
const prefix = '$:/plugins/huwiki/abc/';

function fixture() {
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
    noteOn(channel, pitch) { attacks.push({pitch, bus: this.chvol[channel].target}); }
    noteOff() {}
  }
  const levels = {'voice:0': 1, 'voice:1': .25};
  const replacements = {
    'tinysynth-core.js': Instrument,
    'tinysynth-renderer.js': {info: () => ({local: true})},
    'reserve-runtime.js': {},
    'accompaniment.js': {
      channelGain: (part, config) => config[part],
      createRoom: () => ({update() {}, dispose() {}}),
      createMixer: () => ({init() { originalStarts++; return Promise.resolve({}); }, stop() {}})
    }
  };
  function load(title) {
    const name = title.slice(prefix.length);
    if (Object.hasOwn(replacements, name)) return replacements[name];
    const module = {exports: {}};
    const code = name === 'audio-sequence.js' ? bundled[title].text : readFileSync(new URL('src/' + name, abc), 'utf8');
    runInNewContext(code, {
      module, exports: module.exports, require: load, setTimeout, clearTimeout,
      setInterval(fn) { ticks.add(fn); return fn; },
      clearInterval(fn) { ticks.delete(fn); }
    }, {filename: name});
    return module.exports;
  }
  const ABC = {synth: {activeAudioContext: () => ctx, registerAudioContext() {}}};
  const mixer = load(prefix + 'reserve-mixer.js').createMixer(ABC, () => levels);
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
  const f = fixture();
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
