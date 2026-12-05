/*\
title: $:/plugins/huwiki/abc/mixer-visibility.js
type: application/javascript
module-type: library
\*/
'use strict';

// An ensemble without a custom grouping uses the same section names in its
// structured reader, ordinary ABC reader and embedded excerpts.
exports.ensembleGroups = function(parts) {
 var labels = {saxes:'Saxofoner', trumpets:'Trompeter', trombones:'Basuner', rhythm:'Rytmegruppe'};
 return Object.keys(labels).map(function(section) {
  return {id:section, name:labels[section], ids:parts.filter(function(part) {
   return part.section === section;
  }).map(function(part) { return part.id; })};
 }).filter(function(group) { return group.ids.length; });
};

exports.nativeGroups = function(wiki, fields) {
 if (!fields['abc-ensemble-data'] || fields['abc-staff-groups']) return null;
 try {
  var data = fields['abc-ensemble-data-inline'] || wiki.getTiddlerText(fields['abc-ensemble-data'], '');
  var score = JSON.parse(data);
  return score && Array.isArray(score.parts) ? exports.ensembleGroups(score.parts) : null;
 } catch (ignore) { return null; }
};

// Keys identify written parts, including all staves of a multi-staff instrument.
// The audible mix and the reader's underlying part selection remain independent.
exports.create = function(saved) {
 var modes = Object.create(null);
 Object.keys(saved || {}).forEach(function(key) {
  if (saved[key] === 'solo' || saved[key] === 'hidden') modes[key] = saved[key];
 });
 function reset() { Object.keys(modes).forEach(function(key) { delete modes[key]; }); }
 function reconcile(units, groups) {
  var valid = new Set(units.map(function(u) { return 'part:' + u.id; }));
  groups.forEach(function(g) { if (g.ids.length) valid.add('group:' + g.name); });
  Object.keys(modes).forEach(function(key) { if (!valid.has(key)) delete modes[key]; });
 }
 function cycle(key) {
  if (modes[key] === 'hidden') delete modes[key];
  else if (modes[key] === 'solo') modes[key] = 'hidden';
  else {
   Object.keys(modes).forEach(function(other) { if (modes[other] === 'solo') delete modes[other]; });
   modes[key] = 'solo';
  }
 }
 function visible(units, groups) {
  var solo = Object.keys(modes).find(function(key) { return modes[key] === 'solo'; });
  var group = groups.find(function(g) { return solo === 'group:' + g.name; });
  var hidden = new Set();
  groups.forEach(function(g) {
   if (modes['group:' + g.name] === 'hidden') g.ids.forEach(function(id) { hidden.add(id); });
  });
  return units.filter(function(u) {
   var key = 'part:' + u.id;
   // An instrument solo also works if its section was previously hidden.
   if (solo === key) return true;
   if (solo && (!group || !group.ids.includes(u.id))) return false;
   return modes[key] !== 'hidden' && !hidden.has(u.id);
  });
 }
 return {modes:modes, reset:reset, cycle:cycle, reconcile:reconcile, visible:visible};
};

// Reserve enough real-time audio for a redraw on this device. Buffered sample
// playback is already independent of the browser's layout and needs no queue.
exports.prepareRedraw = function(controller, renderMs) {
 var buffer = controller && controller.midiBuffer;
 if (buffer && buffer.scheduleAhead) buffer.scheduleAhead(Math.min(30, 2 + 2 * renderMs / 1000));
};

// A filtered engraving may omit both notes and voices that drive the audio
// timer. Find the last visible onset on the same performed timeline, including
// repeat passes and changes to the practice tempo.
exports.timeline = function(audioTune, displayTune) {
 if (!displayTune) return function() { return null; };
 var playback = audioTune && audioTune._huwabcRepeatPlayback;
 if (playback && playback.plan) require('$:/plugins/huwiki/abc/repeat-playback.js').install(displayTune, playback.plan);
 var tempo, events;
 return function(milliseconds, qpm) {
  if (!events || qpm !== tempo) {
   tempo = qpm;
   events = displayTune.setTiming(qpm, 0).filter(function(event) { return event.type === 'event'; });
  }
  var low = 0, high = events.length;
  while (low < high) {
   var middle = Math.floor((low + high) / 2);
   if (events[middle].milliseconds <= milliseconds + .5) low = middle + 1;
   else high = middle;
  }
  return low ? events[low - 1] : null;
 };
};
