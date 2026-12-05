/*\
title: $:/plugins/huwiki/abc/score-hit.js
type: application/javascript
module-type: library
\*/
'use strict';

const glyphs = '.abcjs-note,.abcjs-rest,.abcjs-chord,[data-huwabc-tab-source]';
function classNumber(node, prefix) {
 const match = (node.getAttribute('class') || '').match(new RegExp('(?:^| )abcjs-' + prefix + '(\\d+)(?: |$)'));
 return match ? Number(match[1]) : null;
}
function glyphHit(tune, target) {
 const tab = target.getAttribute('data-huwabc-tab-source');
 if (tab !== null) return {target, sourceChar:Number(tab)};
 const selected = tune.findSelectableElement(target);
 const element = selected?.element?.absEl?.abcelem;
 return element?.el_type === 'note' ? {target, sourceChar:element.startChar, element} : null;
}

// The engraver gives every note and bar an absolute written measure class.
// Use the rendered bar lines so zoom, system wrapping and page spreads all
// use the same map, even when one voice has a whole-measure rest.
function measureAt(system, x, y) {
 const staffs = system.querySelectorAll('.abcjs-staff');
 if (!staffs.length) return null;
 const first = staffs[0].getBoundingClientRect();
 const last = staffs[staffs.length - 1].getBoundingClientRect();
 if (x < first.left || x > first.right || y < first.top - 3 || y > last.bottom + 3) return null;
 const voice = '.abcjs-v' + classNumber(staffs[0], 'v');
 const opening = system.querySelector('.abcjs-note' + voice + ',.abcjs-rest' + voice);
 if (!opening) return null;
 for (const item of system.querySelectorAll('.abcjs-staff-extra' + voice + ',.abcjs-note' + voice + ',.abcjs-rest' + voice)) {
  if (item === opening) break;
  if (x < item.getBoundingClientRect().right) return null;
 }
 // A leading repeat sign shares the first measure's class with its closing bar.
 const ends = new Map();
 for (const bar of system.querySelectorAll('.abcjs-bar' + voice)) {
  const measure = classNumber(bar, 'mm');
  if (measure !== null) ends.set(measure, bar.getBoundingClientRect().right);
 }
 for (const [measure, right] of ends) {
  if (x <= right) return measure;
 }
 const lastGlyph = Array.from(system.querySelectorAll('.abcjs-note' + voice + ',.abcjs-rest' + voice)).pop();
 return classNumber(lastGlyph, 'mm');
}

exports.find = function(tune, event) {
 const target = event.target, svg = target.closest('svg');
 if (!svg || !tune) return null;
 const glyph = target.closest(glyphs);
 if (glyph) {
  const hit = glyphHit(tune, glyph);
  if (hit) return hit;
 }
 const system = target.closest('.abcjs-staff-wrapper') || Array.from(svg.querySelectorAll('.abcjs-staff-wrapper')).find(node => {
  const r = node.getBoundingClientRect();
  return event.clientY >= r.top && event.clientY <= r.bottom;
 });
 if (!system) return null;
 const measure = measureAt(system, event.clientX, event.clientY);
 if (measure === null) return null;
 const first = system.querySelector('.abcjs-note.abcjs-mm' + measure + ',.abcjs-rest.abcjs-mm' + measure);
 return first ? {target:first, measure} : null;
};

exports.pageStart = function(pageElement) {
 const target = pageElement.querySelector('.abcjs-note,.abcjs-rest');
 if (!target) return null;
 const measure = classNumber(target, 'mm');
 return measure === null ? null : {target, measure};
};

function passAt(events, activeMs) {
 if (!Number.isFinite(activeMs) || activeMs <= 0) return 0;
 let current = null;
 for (const event of events) {
  if (event.milliseconds > activeMs) break;
  if (Number.isFinite(event.startChar)) current = event;
 }
 if (!current) return 0;
 return events.filter(event => event.milliseconds < current.milliseconds && includesChar(event, current.startChar)).length;
}
function includesChar(event, start) {
 return event.startChar === start || (event.startCharArray || []).includes(start);
}
function includesMeasure(tune, event, measure) {
 // Engraved bar classes are authoritative: a leading repeat bar can make
 // their numbering differ from both written and performed repeat indexes.
 const engraved = (event.elements || []).flat().filter(node => node?.getAttribute).map(node => classNumber(node, 'mm')).filter(value => value !== null);
 if (engraved.length) return engraved.includes(measure);
 const order = tune?._huwabcRepeatPlayback?.plan?.order;
 return (order ? order[event.measureNumber] : event.measureNumber) === measure;
}
exports.position = function(tune, hit, events, activeMs, qpm) {
 const matches = events.filter(event => event.type === 'event' && (hit.measure !== undefined ?
  includesMeasure(tune, event, hit.measure) && event.measureStart : includesChar(event, hit.sourceChar)));
 const pass = passAt(events, activeMs);
 if (matches.length) return matches[Math.min(pass, matches.length - 1)];
 // ABCJS folds tied continuations into an earlier cursor event. The performed
 // note still carries its own timestamps from the MIDI preparation.
 const element = hit.element || (tune?.findSelectableElement && hit.target ? glyphHit(tune, hit.target)?.element : null);
 const stamps = [].concat(element?.currentTrackMilliseconds ?? []).filter(Number.isFinite);
 if (!stamps.length) return null;
 const milliseconds = stamps[Math.min(pass, stamps.length - 1)] * tune.getBpm() / qpm;
 return {milliseconds, elements:[[hit.target]]};
};
