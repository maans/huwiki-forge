/*\
title: $:/plugins/huwiki/abc/embedded-score-view.js
type: application/javascript
module-type: library
\*/
'use strict';

var Groups=require('$:/plugins/huwiki/abc/staff-groups.js');
var Parts=require('$:/plugins/huwiki/abc/score-parts.js');
var Visibility=require('$:/plugins/huwiki/abc/mixer-visibility.js');

// Excerpts use numbered voice IDs. Match them by staff order to the original
// score, whose instrument, grand-staff and group identities the mixer displays.
exports.create=function(originalSource,displayedSource,fields,wiki,title){
 var model,displayIDs;
 try{model=Groups.parse(originalSource);displayIDs=Groups.voiceOrder(displayedSource);}
 catch(ignore){return null;} // Uneditable legacy staff syntax can still be played.
 var implicit={id:'__single',voices:['__single'],label:fields.title||'1'};
 var units=model.units.length?model.units:[implicit];
 var originalIDs=units.flatMap(function(unit){return unit.voices;});
 if(!displayIDs.length&&units[0]===implicit)displayIDs=['__single'];
 if(originalIDs.length!==displayIDs.length)return null;
 var settings=Groups.initial(model,fields[Groups.FIELD]);
 var groups=Visibility.nativeGroups(wiki,fields)||settings.order.map(function(name){
  return {name:name,ids:units.filter(function(unit){return settings.assignments[unit.id]===name;}).map(function(unit){return unit.id;})};
 }).filter(function(group){return group.ids.length;});
 var memory=wiki&&require('$:/plugins/huwiki/abc/print-selection.js');
 var saved=memory&&memory.read(wiki,title);
 var state=Visibility.create(saved&&saved.modes);
 state.reconcile(units,groups);
 // The excerpt can renumber voices. Only original score IDs go into the saved view.
 var base=units;
 if(saved&&Array.isArray(saved.baseVoiceIds)){
  var ids=new Set(saved.baseVoiceIds);
  var valid=units.filter(function(unit){return ids.has(unit.id);});
  if(valid.length||!ids.size)base=valid;
 }
 function visible(){return Object.keys(state.modes).length?state.visible(units,groups):base;}
 var shown=visible();
 function scoreView(){
  var visible=new Set(shown.map(function(unit){return unit.id;}));
  var parts=units.map(function(unit){return {key:'part:'+unit.id,label:unit.label,visible:visible.has(unit.id)};});
  return {parts:parts,modes:state.modes,
   voices:units.flatMap(function(unit,index){return unit.voices.map(function(){return parts[index];});}),
   groups:groups.map(function(group){return {key:'group:'+group.name,label:group.name,visible:group.ids.some(function(id){return visible.has(id);})};})};
 }
 function cycle(key){
  state.cycle(key);shown=visible();
  if(memory){
   var stateToSave=Object.assign({scoreMode:'concert'},saved,{modes:state.modes,voiceIds:shown.flatMap(function(u){return u.voices;}),
    baseVoiceIds:base.flatMap(function(u){return u.voices;})});
   var normal=base.length===units.length&&!Object.keys(state.modes).length&&stateToSave.scoreMode!=='written';
   memory.save(wiki,title,normal?null:stateToSave);
  }
  return projection();
 }
 function projection(){
  if(shown.length===units.length)return null;
  var wanted=new Set(shown.flatMap(function(unit){return unit.voices;}));
  var ids=displayIDs.filter(function(_,index){return wanted.has(originalIDs[index]);});
  return {fields:fields,source:ids.length?Parts.select(displayedSource,ids):''};
 }
 return {getScoreView:scoreView,cycle:cycle,projection:projection};
};
