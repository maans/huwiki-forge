/* Native, self-contained story player. The same code runs in preview and publication. */
'use strict';

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function own(object, key) { return Object.prototype.hasOwnProperty.call(object, key); }
function conditionMatches(condition, variables) {
  if (!condition) return true;
  if (!own(variables, condition.variable)) return false;
  var left = variables[condition.variable], right = condition.value;
  switch (condition.operator) {
    case 'eq': return left === right;
    case 'neq': return left !== right;
    case 'gt': return typeof left === 'number' && typeof right === 'number' && left > right;
    case 'gte': return typeof left === 'number' && typeof right === 'number' && left >= right;
    case 'lt': return typeof left === 'number' && typeof right === 'number' && left < right;
    case 'lte': return typeof left === 'number' && typeof right === 'number' && left <= right;
    default: throw new Error('Unknown condition operator: ' + condition.operator);
  }
}
function createSession(project) {
  var scenes = new Map(project.passages.map(function (p) { return [p.id, p]; }));
  if (!scenes.has(project.start)) throw new Error('The starting scene is missing.');
  var states = [{current: project.start, variables: clone(project.variables || {}), visited: [project.start]}];
  function state() { return clone(states[states.length - 1]); }
  function visibleChoices() {
    var current = states[states.length - 1], scene = scenes.get(current.current);
    if (scene.ending) return [];
    return (scene.choices || []).filter(function (choice) { return conditionMatches(choice.condition, current.variables); });
  }
  function choose(id) {
    var selected = visibleChoices().find(function (choice) { return choice.id === id; });
    if (!selected) throw new Error('That choice is not available.');
    if (!scenes.has(selected.target)) throw new Error('The destination scene is missing.');
    var next = state();
    (selected.effects || []).forEach(function (effect) {
      if (!own(next.variables, effect.variable)) throw new Error('Unknown variable: ' + effect.variable);
      if (effect.operator === 'set') {
        if (typeof effect.value !== typeof next.variables[effect.variable]) throw new Error('Variable type mismatch.');
        next.variables[effect.variable] = effect.value;
      } else if (effect.operator === 'add') {
        if (typeof next.variables[effect.variable] !== 'number' || typeof effect.value !== 'number') throw new Error('Only numbers can be added.');
        var result = next.variables[effect.variable] + effect.value;
        if (!Number.isFinite(result)) throw new Error('The variable is outside its numeric range.');
        next.variables[effect.variable] = result;
      } else throw new Error('Unknown effect operator.');
    });
    next.current = selected.target;
    next.visited.push(selected.target);
    states.push(next);
    return state();
  }
  function restore(value) {
    if (!Array.isArray(value) || !value.length || value.length > 10000) throw new Error('Invalid reading position.');
    var checked = value.map(function (s) {
      if (!s || !scenes.has(s.current) || !s.variables || !Array.isArray(s.visited) || s.visited.some(function (id) { return !scenes.has(id); })) throw new Error('Invalid reading position.');
      var vars = {};
      Object.keys(project.variables || {}).forEach(function (key) {
        if (!own(s.variables, key) || typeof s.variables[key] !== typeof project.variables[key] || (typeof s.variables[key] === 'number' && !Number.isFinite(s.variables[key]))) throw new Error('Invalid saved variable.');
        Object.defineProperty(vars, key, {value:s.variables[key], enumerable:true, writable:true});
      });
      return {current:s.current,variables:vars,visited:s.visited.slice()};
    });
    states = checked;
    return state();
  }
  return {state:state, choices:visibleChoices, choose:choose, scene:function () { return scenes.get(state().current); }, back:function () { if (states.length > 1) states.pop(); return state(); }, canBack:function () { return states.length > 1; }, restart:function () { states = [{current:project.start,variables:clone(project.variables || {}),visited:[project.start]}]; return state(); }, snapshot:function () { return clone(states); }, restore:restore};
}
function escapeHtml(text) { return String(text == null ? '' : text).replace(/[&<>"']/g,function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function renderProse(text) {
  function inline(s) { return escapeHtml(s).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g,'$1<em>$2</em>'); }
  var out=[],paragraph=[];
  function flush() { if(paragraph.length) { out.push('<p>'+paragraph.map(inline).join('<br>')+'</p>');paragraph=[]; } }
  String(text || '').replace(/\r\n?/g,'\n').split('\n').forEach(function(line) {
    var heading=/^(#{1,3})\s+(.+)$/.exec(line);
    if(heading) { flush();var level=heading[1].length+1;out.push('<h'+level+'>'+inline(heading[2])+'</h'+level+'>'); }
    else if(!line.trim()) flush();else paragraph.push(line);
  });
  flush();return out.join('\n');
}
function runtime(project, api) {
  var da = /^da(?:-|$)/i.test(project.language), session = api.createSession(project), root = document.getElementById('story'), message = document.getElementById('reader-status');
  var classroom = !!(project.metadata && project.metadata.classroom === true);
  var cover = classroom && project.passages.find(function(p) { return !!p.image; });
  function word(a,b) { return da ? a : b; }
  function notify(text) { message.textContent = text; }
  function button(label, handler, parent, className) { var b = document.createElement('button'); b.type='button'; b.textContent=label; if(className)b.className=className; b.addEventListener('click',handler); parent.appendChild(b); return b; }
  if(classroom) {
    document.body.classList.add('classroom-reader');
    document.body.setAttribute('data-theme', /^(amber|teal|blue)$/.test(project.metadata.theme) ? project.metadata.theme : 'amber');
    var toolbar = document.querySelector('.reader-toolbar');
    document.getElementById('bookmark').hidden = true;
    document.getElementById('resume').hidden = true;
    if(toolbar && window.top === window && document.documentElement.requestFullscreen) {
      var full = button(word('Fuld skærm','Full screen'),function() {
        var request;
        try { request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }
        catch(error) { notify(word('Fuld skærm er ikke tilgængelig i denne browser.','Full screen is unavailable in this browser.')); }
        if(request && request.catch) request.catch(function() { notify(word('Browseren tillader ikke fuld skærm her.','This browser does not allow full screen here.')); });
      },toolbar,'reader-fullscreen');
      document.addEventListener('fullscreenchange',function() { full.textContent=document.fullscreenElement?word('Afslut fuld skærm','Exit full screen'):word('Fuld skærm','Full screen'); });
    }
  }
  var mediaFrame = null;
  function setMediaFullscreen(active) {
    if (!mediaFrame || mediaFrame.classList.contains('scene-media-expanded') === active) return;
    mediaFrame.classList.toggle('scene-media-expanded', active);
    if (window.parent !== window) window.parent.postMessage({type:'forge-animus-fullscreen', active:active}, '*');
  }
  window.addEventListener('message', function(event) {
    if (!mediaFrame || event.source !== mediaFrame.contentWindow) return;
    var data = event.data;
    if (data && data.type === 'forge-animus-fullscreen' && typeof data.active === 'boolean') setMediaFullscreen(data.active);
  });
  function render() {
    setMediaFullscreen(false);
    mediaFrame = null;
    root.replaceChildren();
    var scene = session.scene(), article = document.createElement('article'); article.className='scene'+(classroom?' classroom-scene':''); root.appendChild(article);
    var content=article;
    if(classroom) {
      if(cover || scene.image) {
        var visual=document.createElement('figure'); visual.className='scene-visual'; article.appendChild(visual);
        var artwork=document.createElement('img'); artwork.src=scene.image || cover.image; artwork.alt=project.title; artwork.className='scene-artwork'; visual.appendChild(artwork);
        var glow=document.createElement('span'); glow.className='scene-light'; glow.setAttribute('aria-hidden','true'); visual.appendChild(glow);
        var caption=document.createElement('figcaption'); caption.textContent=word('Én situation. Flere veje.','One situation. Several paths.'); visual.appendChild(caption);
      }
      content=document.createElement('div'); content.className='scene-content'; article.appendChild(content);
    }
    var overline = document.createElement('div'); overline.className='overline'; overline.textContent=project.title; content.appendChild(overline);
    if(classroom) { var step=document.createElement('span'); step.className='decision-step'; step.textContent=scene.ending?word('Efterspil','Afterwards'):word('Valg ','Choice ')+session.state().visited.length; overline.appendChild(step); }
    var heading=document.createElement('h1'); heading.textContent=scene.name; heading.tabIndex=-1; content.appendChild(heading);
    if (scene.image && !classroom) { var img=document.createElement('img'); img.src=scene.image; img.alt=scene.name; img.className='scene-image'; content.appendChild(img); }
    if (scene.mediaHtml) {
      if (scene.mediaHtml.includes('<style data-twister-animation>')) content.classList.add('scene-with-animation');
      var frame=document.createElement('iframe');
      frame.title=scene.name; frame.className='scene-media';
      frame.setAttribute('sandbox','allow-scripts allow-downloads');
      frame.setAttribute('allow','autoplay; fullscreen *'); frame.allowFullscreen=true;
      mediaFrame=frame; frame.srcdoc=scene.mediaHtml; content.appendChild(frame);
    }
    var prose=document.createElement('div'); prose.className='prose'; prose.innerHTML=api.renderProse(scene.text); content.appendChild(prose);
    if(classroom) Array.prototype.forEach.call(prose.querySelectorAll('p'),function(p) { if(/^(Tal sammen|Sammenlign|Drøft|Eftertanke|Talk together|Compare|Discuss|Reflect):/.test(p.textContent)) p.classList.add('discussion'); });
    var choices=document.createElement('nav'); choices.className='choices'; choices.setAttribute('aria-label',word('Dine valg','Your choices')); content.appendChild(choices);
    var visible=session.choices();
    visible.forEach(function (choice,index) {
      var b=button(choice.label,function () { try { session.choose(choice.id); notify(''); render(); } catch(error) { notify(error.message); } },choices,'choice');
      if(classroom) { var letter=document.createElement('span'); letter.className='choice-letter'; letter.textContent=String.fromCharCode(65+index); letter.setAttribute('aria-hidden','true'); b.setAttribute('aria-label',letter.textContent+'. '+choice.label); b.insertBefore(letter,b.firstChild); }
    });
    if (!visible.length) {
      var end=document.createElement('p');end.className='ending';end.textContent=scene.ending||!scene.choices.length?word(classroom?'Jeres vej ender her.':'Slut',classroom?'Your path ends here.':'The end'):word('Der er ingen tilgængelige valg her. Du kan gå tilbage.','There are no available choices here. You can go back.');content.appendChild(end);
      if(classroom && session.canBack()) button(word('Prøv et andet valg','Try a different choice'),function() { session.back();notify('');render(); },content,'try-another');
    }
    document.getElementById('back').disabled=!session.canBack();
    requestAnimationFrame(function () { heading.focus({preventScroll:true}); window.scrollTo({top:0,behavior:'auto'}); });
  }
  document.getElementById('back').onclick=function () {session.back();notify('');render();};
  document.getElementById('restart').onclick=function () {session.restart();notify('');render();};
  var checkpointKey='forge-story-position:'+project.id;
  document.getElementById('bookmark').onclick=function () {try {localStorage.setItem(checkpointKey,JSON.stringify({revision:project.revision,states:session.snapshot()}));notify(word('Din plads er gemt i denne browser.','Your place is saved in this browser.'));}catch(_) {notify(word('Browseren kan ikke gemme din plads her. Hent historien og åbn filen.','This browser cannot save your place here. Download and open the story file.'));}};
  document.getElementById('resume').onclick=function () {try {var raw=localStorage.getItem(checkpointKey);if(!raw){notify(word('Der er ingen gemt plads i denne browser.','There is no saved place in this browser.'));return;}var data=JSON.parse(raw);if(data.revision!==project.revision)throw new Error(word('Den gemte plads tilhører en anden udgave af historien.','The saved place belongs to another edition of the story.'));session.restore(data.states);render();notify(word('Du læser videre fra din gemte plads.','You have resumed from your saved place.'));}catch(error){notify(error.message);}};
  document.title=project.title;
  render();
}
exports.createSession=createSession;
exports.conditionMatches=conditionMatches;
exports.renderProse=renderProse;
exports.escapeHtml=escapeHtml;
exports.runtime=runtime;
exports.runtimeSource=function () { return ['var clone='+clone.toString()+';','var own='+own.toString()+';','var conditionMatches='+conditionMatches.toString()+';','var createSession='+createSession.toString()+';','var escapeHtml='+escapeHtml.toString()+';','var renderProse='+renderProse.toString()+';','('+runtime.toString()+')(PROJECT,{createSession:createSession,renderProse:renderProse});'].join('\n'); };
