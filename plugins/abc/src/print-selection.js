/*\
title: $:/plugins/huwiki/abc/print-selection.js
type: application/javascript
module-type: library
\*/
'use strict';

var Groups = require('$:/plugins/huwiki/abc/staff-groups.js');
var Visibility = require('$:/plugins/huwiki/abc/mixer-visibility.js');
var fallback = new WeakMap();

function key(title) {
  // GitHub Pages serves the same wiki with and without index.html. Release
  // queries and open tiddlers in the fragment must also share its preferences.
  var path = typeof window !== 'undefined' && window.location ? window.location.pathname : '';
  return 'huwiki.abc.score-view.v1:' + JSON.stringify([path.replace(/\/index\.html?$/i, '/'), title]);
}

function voiceList(list) {
  return Array.isArray(list) && list.every(function(id) { return typeof id === 'string'; });
}

function valid(value) {
  return value && voiceList(value.voiceIds) &&
    (value.chosen === undefined || voiceList(value.chosen)) &&
    (value.baseVoiceIds === undefined || voiceList(value.baseVoiceIds)) &&
    (value.scoreMode === 'written' || value.scoreMode === 'concert');
}

function read(wiki, title) {
  if (!wiki || !title) return null;
  var id = key(title), memory = fallback.get(wiki);
  try {
    var json = memory && memory.has(id) ? memory.get(id) : window.localStorage.getItem(id);
    var state = JSON.parse(json);
    return valid(state) ? state : null;
  } catch (ignore) { return null; }
}

function save(wiki, title, state) {
  if (!wiki || !title || (state !== null && !valid(state))) return;
  var id = key(title), value = state === null ? null : JSON.stringify(state);
  var memory = fallback.get(wiki);
  try {
    if (value === null) window.localStorage.removeItem(id);
    else window.localStorage.setItem(id, value);
    if (memory) memory.delete(id);
  } catch (ignore) {
    // Even with browser storage disabled the current wiki remembers closed
    // pieces. A failed removal must also mask any obsolete stored value.
    if (!memory) { memory = new Map(); fallback.set(wiki, memory); }
    memory.set(id, value);
  }
}

function resolve(wiki, title, source) {
  var state = read(wiki, title);
  if (!state) return null;
  var record = wiki.getTiddler(title), fields = record && record.fields || {};
  var result = {voiceIds:state.voiceIds, scoreMode:state.scoreMode};
  var raw = source || Groups.raw(fields);
  if (!raw) return result;
  var model;
  try { model = Groups.parse(raw); } catch (ignore) { return result; }
  if (!model.units.length) return result; // Single implicit ABC voice.
  var layout = Groups.initial(model, fields[Groups.FIELD]);
  var groups = Visibility.nativeGroups(wiki, fields) || layout.order.map(function(name) {
    return {name:name, ids:model.units.filter(function(unit) {
      return layout.assignments[unit.id] === name;
    }).map(function(unit) { return unit.id; })};
  });
  var view = Visibility.create(state.modes);
  var wanted = state.voiceIds;
  if (Object.keys(view.modes).length) {
    view.reconcile(model.units, groups);
    if (Object.keys(view.modes).length) {
      result.voiceIds = view.visible(model.units, groups).flatMap(function(unit) { return unit.voices; });
      return result;
    }
    wanted = state.baseVoiceIds || state.voiceIds;
  }
  var available = model.units.flatMap(function(unit) { return unit.voices; });
  result.voiceIds = available.filter(function(id) { return wanted.includes(id); });
  // A replaced arrangement can have entirely different voice IDs. A stale
  // selection is distinct from deliberately hiding every instrument.
  if (wanted.length && !result.voiceIds.length) return null;
  return result;
}

exports.read = read;
exports.save = save;
exports.resolve = resolve;
