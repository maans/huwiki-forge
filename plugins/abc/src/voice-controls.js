/*\
title: $:/plugins/huwiki/abc/voice-controls.js
type: application/javascript
module-type: library
\*/
(function () {
  'use strict';

  var Routing = require('$:/plugins/huwiki/abc/voice-routing.js');
  var nextId = 0;
  // General MIDI programs are zero-based in ABCJS and in saved settings.
  var gmNames = [
    'Acoustic Grand Piano', 'Bright Acoustic Piano', 'Electric Grand Piano', 'Honky-tonk Piano',
    'Electric Piano 1', 'Electric Piano 2', 'Harpsichord', 'Clavinet',
    'Celesta', 'Glockenspiel', 'Music Box', 'Vibraphone', 'Marimba', 'Xylophone', 'Tubular Bells', 'Dulcimer',
    'Drawbar Organ', 'Percussive Organ', 'Rock Organ', 'Church Organ', 'Reed Organ', 'Accordion', 'Harmonica', 'Tango Accordion',
    'Acoustic Guitar (nylon)', 'Acoustic Guitar (steel)', 'Electric Guitar (jazz)', 'Electric Guitar (clean)',
    'Electric Guitar (muted)', 'Overdriven Guitar', 'Distortion Guitar', 'Guitar Harmonics',
    'Acoustic Bass', 'Electric Bass (finger)', 'Electric Bass (pick)', 'Fretless Bass', 'Slap Bass 1', 'Slap Bass 2', 'Synth Bass 1', 'Synth Bass 2',
    'Violin', 'Viola', 'Cello', 'Contrabass', 'Tremolo Strings', 'Pizzicato Strings', 'Orchestral Harp', 'Timpani',
    'String Ensemble 1', 'String Ensemble 2', 'Synth Strings 1', 'Synth Strings 2', 'Choir Aahs', 'Voice Oohs', 'Synth Voice', 'Orchestra Hit',
    'Trumpet', 'Trombone', 'Tuba', 'Muted Trumpet', 'French Horn', 'Brass Section', 'Synth Brass 1', 'Synth Brass 2',
    'Soprano Sax', 'Alto Sax', 'Tenor Sax', 'Baritone Sax', 'Oboe', 'English Horn', 'Bassoon', 'Clarinet',
    'Piccolo', 'Flute', 'Recorder', 'Pan Flute', 'Blown Bottle', 'Shakuhachi', 'Whistle', 'Ocarina',
    'Lead 1 (square)', 'Lead 2 (sawtooth)', 'Lead 3 (calliope)', 'Lead 4 (chiff)', 'Lead 5 (charang)', 'Lead 6 (voice)', 'Lead 7 (fifths)', 'Lead 8 (bass + lead)',
    'Pad 1 (new age)', 'Pad 2 (warm)', 'Pad 3 (polysynth)', 'Pad 4 (choir)', 'Pad 5 (bowed)', 'Pad 6 (metallic)', 'Pad 7 (halo)', 'Pad 8 (sweep)',
    'FX 1 (rain)', 'FX 2 (soundtrack)', 'FX 3 (crystal)', 'FX 4 (atmosphere)', 'FX 5 (brightness)', 'FX 6 (goblins)', 'FX 7 (echoes)', 'FX 8 (sci-fi)',
    'Sitar', 'Banjo', 'Shamisen', 'Koto', 'Kalimba', 'Bag Pipe', 'Fiddle', 'Shanai',
    'Tinkle Bell', 'Agogo', 'Steel Drums', 'Woodblock', 'Taiko Drum', 'Melodic Tom', 'Synth Drum', 'Reverse Cymbal',
    'Guitar Fret Noise', 'Breath Noise', 'Seashore', 'Bird Tweet', 'Telephone Ring', 'Helicopter', 'Applause', 'Gunshot'
  ];

  function copyConfig(config) {
    var next = Object.assign({}, config && typeof config === 'object' ? config : {});
    next.voiceSettings = Routing.clean(next.voiceSettings);
    return next;
  }

  function programName(ABC, index) {
    var names = ABC && ABC.synth && ABC.synth.instrumentIndexToName, found;
    try { found = typeof names === 'function' ? names(index) : names && names[index]; }
    catch (_) { found = null; }
    if (typeof found !== 'string' || !found.trim()) return gmNames[index];
    found = found.replace(/_/g, ' ').trim();
    return found.charAt(0).toUpperCase() + found.slice(1);
  }

  function mount(parent, ABC, source, getConfig, onChange, options) {
    var inline = !!(options && options.inline);
    var doc = parent && parent.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!doc || !parent || typeof parent.appendChild !== 'function') {
      return { element: null, update: function () {} };
    }
    var prefix = 'huwabc-voice-' + (++nextId) + '-', voices = [], parseFailed = false;
    var current = {}, rows = [], unavailableOption = null;

    function E(tag, className, text) {
      var node = doc.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }
    function option(select, value, text) {
      var item = E('option', '', text);
      item.value = String(value);
      select.appendChild(item);
      return item;
    }
    function label(control, text, container) {
      var node = E('label', 'huwabc-voice-label', text);
      node.setAttribute('for', control.id);
      container.appendChild(node);
      return node;
    }
    function read() {
      var value;
      try { value = typeof getConfig === 'function' ? getConfig() : getConfig; }
      catch (_) { value = null; }
      return copyConfig(value && typeof value === 'object' ? value : current);
    }
    function voiceSetting(config, index) {
      return Routing.clean(config.voiceSettings)[String(index)] || { instrument: 'inherit', volume: 100, mode: 'normal', muted: false };
    }
    function commit(change) {
      var next = read();
      change(next);
      current = next;
      update(next);
      if (typeof onChange === 'function') onChange(next);
    }
    function changeVoice(index, key, value) {
      commit(function (next) {
        var setting = Object.assign({}, voiceSetting(next, index));
        setting[key] = value;
        next.voiceSettings[String(index)] = setting;
      });
    }
    function previewVoice(index, key, value) {
      var next = read(), setting = Object.assign({}, voiceSetting(next, index));
      setting[key] = value;
      next.voiceSettings[String(index)] = setting;
      current = next;
      if (options && typeof options.onPreview === 'function') options.onPreview(next);
    }
    function voiceLabel(voice) {
      return 'Stemme ' + (voice.index + 1) + (voice.name ? ' · ' + voice.name : '');
    }

    var details = E(inline ? 'section' : 'details', 'huwabc-voice-controls' + (inline ? ' huwabc-voice-controls--inline' : ''));
    var heading = E(inline ? 'h3' : 'summary', 'huwabc-voice-summary', 'Noterede stemmer · instrumenter og lydstyrke');
    details.appendChild(heading);
    var body = E('div', 'huwabc-voice-body');
    details.appendChild(body);

    try {
      var described = Routing.describe(ABC, String(source || ''));
      if (Array.isArray(described)) voices = described.filter(function (voice) {
        return voice && Number.isInteger(voice.index) && voice.index >= 0;
      });
    } catch (_) { parseFailed = true; }

    if (inline) heading.textContent = 'Noterede stemmer (' + voices.length + ')';
    var bassField = E('div', 'huwabc-voice-field huwabc-voice-bass-field');
    var bassSelect = E('select', 'huwabc-voice-bass-select');
    bassSelect.id = prefix + 'bass-source';
    label(bassSelect, 'Bas fra', bassField);
    option(bassSelect, 'style', 'Becifringer og stilart');
    option(bassSelect, 'none', 'Ingen genereret bas');
    voices.forEach(function (voice) { option(bassSelect, 'voice:' + voice.index, voiceLabel(voice)); });
    bassSelect.addEventListener('change', function () {
      var selected = Routing.bassSource(bassSelect.value);
      commit(function (next) { Object.assign(next, Routing.chooseBass(next, selected, voices)); });
    });
    bassField.appendChild(bassSelect);
    var bassHint = E('p', 'huwabc-voice-hint');
    bassHint.id = prefix + 'bass-hint';
    bassSelect.setAttribute('aria-describedby', bassHint.id);
    bassField.appendChild(bassHint);
    if (!voices.length) {
      body.appendChild(E('p', 'huwabc-voice-empty huwabc-muted', parseFailed ?
        'Stemmerne kunne ikke læses. Kontrollér ABC-koden.' : 'Ingen noterede stemmer fundet i ABC-koden.'));
    } else if (!inline) {
      body.appendChild(E('p', 'huwabc-voice-hint', 'Lydstyrke, Mute og Solo virker under afspilning. Instrumentvalg gælder fra næste afspilning.'));
    }
    var list = E('div', 'huwabc-voice-list');
    body.appendChild(list);
    voices.forEach(function (voice) {
      var key = String(voice.index), row = E(inline ? 'div' : 'fieldset', 'huwabc-voice-row');
      row.setAttribute('data-voice-index', key);
      var legend = E(inline ? 'strong' : 'legend', 'huwabc-voice-name');
      legend.appendChild(E('span', '', 'Stemme'));
      legend.appendChild(doc.createTextNode(' ' + (voice.index + 1) + (voice.name ? ' · ' : '')));
      if (voice.name && (!inline || !/^V:\d+$/i.test(voice.name))) legend.appendChild(E('span', 'huwabc-voice-source-name', voice.name));
      var group = inline ? E('div', 'huwabc-voice-heading') : row;
      group.appendChild(legend);
      var role = E(inline ? 'span' : 'p', 'huwabc-voice-role');
      group.appendChild(role);
      if (inline) row.appendChild(group);
      var fields = E('div', 'huwabc-voice-fields');
      row.appendChild(fields);

      var instrumentField = E('div', 'huwabc-voice-field huwabc-voice-instrument-field');
      var instrument = E('select', 'huwabc-voice-instrument');
      instrument.id = prefix + key + '-instrument';
      label(instrument, 'Instrument', instrumentField);
      option(instrument, 'inherit', 'Følg mixerens instrument');
      option(instrument, 'source', 'Som noteret i ABC');
      for (var program = 0; program < 128; program++) option(instrument, program, programName(ABC, program));
      instrument.addEventListener('change', function () {
        var value = instrument.value;
        changeVoice(voice.index, 'instrument', value === 'source' || value === 'inherit' ? value : Number(value));
      });
      instrumentField.appendChild(instrument);
      fields.appendChild(instrumentField);

      var volumeField = E('div', 'huwabc-voice-field huwabc-voice-volume-field');
      var slider = E('input', 'huwabc-voice-volume');
      slider.type = 'range'; slider.min = '0'; slider.max = '100'; slider.step = '1';
      slider.id = prefix + key + '-volume';
      label(slider, 'Lydstyrke', volumeField);
      var volumeControls = E('div', 'huwabc-voice-volume-controls');
      var value = E('output', 'huwabc-voice-volume-value');
      value.setAttribute('for', slider.id);
      slider.addEventListener('input', function () { value.textContent = slider.value + '%'; previewVoice(voice.index, 'volume', Number(slider.value)); });
      slider.addEventListener('change', function () { changeVoice(voice.index, 'volume', Number(slider.value)); });
      volumeControls.appendChild(slider); volumeControls.appendChild(value);
      volumeField.appendChild(volumeControls);
      fields.appendChild(volumeField);

      var modes = E('div', 'huwabc-voice-modes');
      var modeButton = E('button', 'huwabc-voice-mode huwabc-voice-mode--cycle', 'N');
      modeButton.type = 'button';
      modeButton.addEventListener('click', function () {
        var order = ['normal','solo','mute'];
        var now = voiceSetting(read(),voice.index).mode || 'normal';
        changeVoice(voice.index, 'mode', order[(Math.max(0,order.indexOf(now))+1)%3]);
      });
      modes.appendChild(modeButton);
      fields.appendChild(modes);
      list.appendChild(row);
      rows.push({ index: voice.index, row: row, role: role, instrument: instrument, slider: slider, value: value, modeButton: modeButton });
    });
    if (inline && voices.length) body.appendChild(E('p','huwabc-voice-hint','Lydstyrke, Mute og Solo kan ændres mens musikken spiller. Instrumentvalg gælder fra næste afspilning.'));
    body.appendChild(bassField);

    function update(config) {
      current = config && typeof config === 'object' ? copyConfig(config) : read();
      var bass = Routing.bassSource(current.bassSource);
      var available = bass === 'style' || bass === 'none' || voices.some(function (voice) { return bass === 'voice:' + voice.index; });
      if (unavailableOption) { bassSelect.removeChild(unavailableOption); unavailableOption = null; }
      if (!available) {
        unavailableOption = option(bassSelect, bass, 'Den valgte basstemme findes ikke i nodearket');
        unavailableOption.disabled = true;
      }
      bassSelect.value = bass;
      bassHint.textContent = bass === 'style' ? 'Bassen følger becifringerne og stilens basmønster.' :
        bass === 'none' ? 'Stilens bas er slået fra. Noterede stemmer spiller stadig.' :
        available ? 'Den valgte stemme erstatter stilens bas og følger basmixeren. Du kan vælge dens eget instrument nedenfor.' :
        'Den valgte basstemme findes ikke i nodearket';
      rows.forEach(function (row) {
        var setting = voiceSetting(current, row.index), isBass = bass === 'voice:' + row.index;
        row.instrument.value = String(setting.instrument);
        row.slider.value = String(setting.volume);
        row.value.textContent = setting.volume + '%';
        var mode = setting.mode || 'normal', caption = {normal:'N',solo:'S',mute:'M'}[mode] || 'N';
        row.modeButton.textContent = caption + ' ↻';
        row.modeButton.dataset.mode = mode;
        row.modeButton.setAttribute('aria-label', 'Stemme '+(row.index+1)+' · '+({normal:'Normal',solo:'Solo',mute:'Mute'}[mode]||'Normal')+'. Skift: Normal → Solo → Mute');
        row.modeButton.title = 'Klik for at skifte · Normal → Solo → Mute → Normal';
        row.role.textContent = inline ? (isBass ? 'Basstemme' : '') : (isBass ? 'Basstemme · følger basmixeren' : 'Følger melodimixeren');
        row.row.className = 'huwabc-voice-row' + (isBass ? ' huwabc-voice-is-bass' : '') + (setting.mode === 'mute' ? ' huwabc-voice-is-muted' : '') + (setting.mode === 'solo' ? ' huwabc-voice-is-solo' : '');
      });
    }

    parent.appendChild(details);
    update();
    return { element: details, update: update };
  }

  exports.mount = mount;
  exports.programName = programName;
  exports.programName = programName;
})();
