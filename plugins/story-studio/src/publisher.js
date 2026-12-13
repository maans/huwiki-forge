'use strict';
var model = require('$:/plugins/huwiki/story-studio/model.js');
var interop = require('$:/plugins/huwiki/story-studio/interop.js');
var reader = require('$:/plugins/huwiki/story-studio/reader.js');
function copy(value) { return JSON.parse(JSON.stringify(value)); }
function safeJson(value) { return JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029'); }
function sourceAllowed(tiddler) {
  if (!tiddler) return false;
  var f = tiddler.fields, tags = Array.isArray(f.tags) ? f.tags : String(f.tags || '').split(/\s+/);
  function yes(value) { return value === true || /^(?:yes|true|1)$/i.test(String(value || '').trim()); }
  return !Object.prototype.hasOwnProperty.call(f,'draft.of') && !Object.prototype.hasOwnProperty.call(f,'draft.title') && !yes(f.private) && !yes(f['pedia-private']) && !yes(f['story-private']) && !/^no$/i.test(String(f.publish || '').trim()) && tags.indexOf('$:/tags/Private') < 0 && !/^\$:/.test(f.title);
}
function tagsOf(f) { return Array.isArray(f.tags) ? f.tags : String(f.tags || '').split(/\s+/); }
exports.listSources = function (wiki) {
  var rows=[];
  wiki.each(function (t) {
    if (!sourceAllowed(t)) return;
    var f=t.fields, tags=tagsOf(f), type='tiddler';
    if (f['forge-story-id'] || /^Story\//.test(f.title) || /^Story · /.test(f.title)) return;
    if (tags.indexOf('HUWiki-Præsentation') >= 0) type='slideshow';
    else if (tags.indexOf('AniMusProjects') >= 0 || /<\$musical-stage\b/.test(f.text || '')) type='animus';
    else if (f.type && f.type !== 'text/vnd.tiddlywiki' && f.type !== 'text/plain' && !/^image\//.test(f.type)) return;
    else if (tags.indexOf('HUWiki-Slideshow-Design') >= 0 || /\/(Layout|Styles|Actions)$/.test(f.title)) return;
    rows.push({type:type,title:f.title,label:(f.caption || f.title) + (type === 'animus' ? ' · AniMus' : type === 'slideshow' ? ' · Slideshow' : '')});
  });
  return rows.sort(function (a,b) { return a.label.localeCompare(b.label); });
};
function mountEmbeddedAnimation(autoplay) {
  var player = document.querySelector('.huw-site-animus[data-animus-ready]');
  if (!player) return;
  var full = player.querySelector('.huw-animus-fullscreen');
  var enterLabel = full.textContent;
  var exitLabel = /^da/i.test(document.documentElement.lang) ? '✕ Luk fuld skærm' : '✕ Exit full screen';
  function setExpanded(active) {
    full.setAttribute('aria-pressed', String(active));
    full.textContent = active ? exitLabel : enterLabel;
    window.parent.postMessage({type:'forge-animus-fullscreen', active:active}, '*');
  }
  // The reader expands its own frames. Native fullscreen in a nested sandbox
  // can fail or exit again as the enclosing frames resize.
  full.addEventListener('click', function(event) {
    event.stopImmediatePropagation();
    setExpanded(full.getAttribute('aria-pressed') !== 'true');
  }, true);
  player.addEventListener('keydown', function(event) {
    if (event.key === 'Escape' && full.getAttribute('aria-pressed') === 'true') {
      event.preventDefault();
      setExpanded(false);
    }
  });
  if (autoplay && player.getAttribute('data-playing') !== 'true') {
    var play = player.querySelector('.huw-animus-play');
    if (play) play.click();
  }
}
var embeddedAnimationCss = [
  'html,body{height:100%;margin:0;overflow:hidden;background:#080a10}',
  'body>.top,body>#focus-exit,.layout>#chapters{display:none!important}',
  'body>.layout,.layout>main,#article-view.husp-performance,#article-view.husp-performance>.prose{height:100%;width:100%;min-height:0;max-width:none;margin:0;padding:0;overflow:hidden}',
  '#article-view .huw-site-animus{position:absolute;inset:0;display:grid;grid-template-rows:minmax(0,1fr) auto auto;width:100%;height:100%;margin:0;border:0;border-radius:0}',
  '#article-view .huw-animus-stage{display:block;height:100%;min-height:0;aspect-ratio:auto}',
  '#article-view .huw-animus-stage>svg{width:100%;height:100%}',
  '#article-view .huw-animus-status{line-height:1.35}'
].join('\n');
function mediaHtml(source, wiki, language) {
  var t=wiki.getTiddler(source.title);
  if (!sourceAllowed(t)) throw new Error('Indholdet mangler eller er markeret privat / source is missing or private: '+source.title);
  if (source.type === 'slideshow') {
    var P=typeof window !== 'undefined' && window.HUWikiSlideshowPackage, S=typeof window !== 'undefined' && window.HUWikiSlideshowSite;
    if (!P || !S) throw new Error('Tilføj Slideshow og PasteUp for at bruge præsentationen / add Slideshow and PasteUp.');
    var pack=P.collectFrom(wiki,P.readDeck(source.title,wiki),source.title,{});
    (pack.data.tiddlers || []).forEach(function(f) { if (!sourceAllowed({fields:f})) throw new Error('Præsentationen henviser til privat indhold / slideshow references private content: '+f.title); });
    return S.html(pack);
  }
  if (/<\$graph(?=\.|\s|\/?>)/.test(t.fields.text || '')) throw new Error('Et grafkort kan ikke indlejres som læserscene endnu / a graph is not a supported reader scene.');
  var publisher;
  try { publisher=require('$:/plugins/huwiki/story-studio/site-adapter.js'); } catch (_) {}
  if (!publisher || typeof publisher.buildSite !== 'function') throw new Error('Twisters udgivelsesadapter mangler / Twister publication adapter is missing.');
  var html = publisher.buildSite([{title:source.title}],{title:source.title,lang:language,showTitle:false,startView:'performance',layout:'default'},wiki);
  if (source.type !== 'animus') return html;
  var autoplay = t.fields['twister-autoplay'] === 'yes';
  return html.replace('</head>', '<style data-twister-animation>'+embeddedAnimationCss+'</style></head>')
    .replace('</body>', '<script>('+mountEmbeddedAnimation.toString()+')('+autoplay+');</script></body>');
}
exports.prepareProject = function (project, wiki) {
  var prepared = model.normalize(project), cache=Object.create(null);
  prepared.passages.forEach(function (p) {
    if (!p.source || !p.source.title) return;
    var key=p.source.type+'\u0000'+p.source.title;
    if (!wiki || !wiki.getTiddler(p.source.title)) {
      if (p.mediaHtml) return;
      throw new Error('Scenens kilde mangler / scene source is missing: '+p.source.title);
    }
    if (!Object.prototype.hasOwnProperty.call(cache,key)) cache[key]=mediaHtml(p.source,wiki,prepared.language);
    p.mediaHtml=cache[key];
  });
  return prepared;
};
function check(project) {
  var errors=model.validate(project).filter(function (x) { return x.level==='error'; });
  if (errors.length) throw new Error(errors.map(function (x) { return x.message; }).join('\n'));
}
function publicProject(project) {
  var clean={schema:'forge-story-1',id:project.id,title:project.title,author:project.author || '',description:project.description || '',language:project.language,mode:'forge',format:'Forge',formatVersion:'1.0.0',start:project.start,variables:copy(project.variables || {}),notes:'',stylesheet:'',script:'',metadata:{ifid:(project.metadata && typeof project.metadata.ifid === 'string' && project.metadata.ifid) || project.id.toUpperCase()},passages:project.passages.map(function (p) {
    var output={id:p.id,name:p.name,text:p.text || '',tags:(p.tags || []).slice(),x:p.x,y:p.y,ending:!!p.ending,image:p.image || '',choices:(p.choices || []).map(function(c){return {id:c.id,label:c.label,target:c.target,condition:c.condition?{variable:c.condition.variable,operator:c.condition.operator,value:c.condition.value}:null,effects:(c.effects || []).map(function(e){return {variable:e.variable,operator:e.operator,value:e.value};})};})};
    if (p.mediaHtml) output.mediaHtml=p.mediaHtml;
    return output;
  })};
  if(project.metadata && project.metadata.classroom === true) {
    clean.metadata.classroom = true;
    clean.metadata.theme = /^(amber|teal|blue)$/.test(project.metadata.theme || '') ? project.metadata.theme : 'amber';
  }
  var text=JSON.stringify(clean), hash=2166136261;
  for(var i=0;i<text.length;i++) hash=Math.imul(hash ^ text.charCodeAt(i),16777619);
  clean.revision=(hash>>>0).toString(16);
  return clean;
}
exports.publicProject=publicProject;
exports.publish = function (project, wiki) {
  var p=exports.prepareProject(project,wiki);
  if(p.mode==='twine') return exports.publishTwine(p,wiki);
  check(p);
  var clean=publicProject(p), da=/^da(?:-|$)/i.test(p.language);
  var css=wiki && wiki.getTiddlerText('$:/plugins/huwiki/story-studio/reader.css','');
  if(!css) throw new Error('Story reader stylesheet is missing.');
  var labels=da?['Tilbage','Start forfra','Gem min plads','Fortsæt læsning']:['Back','Restart','Save my place','Resume reading'];
  var buttons=['back','restart','bookmark','resume'].map(function(id,i){return '<button type="button" id="'+id+'">'+labels[i]+'</button>';}).join('');
  return '<!doctype html>\n<html lang="'+reader.escapeHtml(p.language)+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="generator" content="Forge Story Studio 0.5.0"><title>'+reader.escapeHtml(p.title)+'</title><style>'+css.replace(/<\/style/gi,'<\\/style')+'</style></head><body><header class="reader-toolbar">'+buttons+'</header><p id="reader-status" role="status" aria-live="polite"></p><main id="story"></main><footer class="reader-credit">'+reader.escapeHtml(p.author || '')+'</footer><script type="application/json" id="forge-story-data">'+safeJson(clean)+'</script><script type="application/json" id="forge-story-license">'+safeJson(wiki.getTiddlerText('$:/plugins/huwiki/story-studio/LICENSE',''))+'</script><script>var PROJECT=JSON.parse(document.getElementById("forge-story-data").textContent);\n'+reader.runtimeSource().replace(/<\/script/gi,'<\\/script')+'\n</script></body></html>';
};
function formats(wiki) {
  var found=[];
  var each=typeof wiki.eachTiddlerPlusShadows==='function'?wiki.eachTiddlerPlusShadows.bind(wiki):wiki.each.bind(wiki);
  each(function (t) {
    if (t.fields.title.indexOf('$:/plugins/huwiki/story-formats/')!==0) return;
    try {var f=JSON.parse(t.fields.text);if(f&&typeof f.source==='string'&&f.name&&f.version)found.push(f);}catch(_){}
  });
  return found;
}
exports.formats=formats;
exports.publishTwine = function (project, wiki) {
  var p=exports.prepareProject(project,wiki);
  check(p);
  var data=interop.exportTwineData(p);
  var template=p.mode==='twine' && p.metadata && p.metadata.htmlTemplate;
  if (template) {
    if(template.indexOf('__FORGE_TWINE_STORY_DATA__')<0) throw new Error('The imported HTML runtime is missing its story-data marker.');
    return template.replace('__FORGE_TWINE_STORY_DATA__',function(){return data;});
  }
  var name=p.mode==='twine'?p.format:'SugarCube', version=p.mode==='twine'?p.formatVersion:'2.37.3';
  var candidates=formats(wiki).filter(function (f) { return f.name.toLowerCase()===String(name).toLowerCase(); });
  var format=candidates.find(function (f) { return f.version===version; });
  if (!version && candidates.length===1) format=candidates[0];
  if (!format) throw new Error('Afspilleren mangler / story format is unavailable: '+name+' '+(version || '')+'. Importér historiens udgivne HTML for at bevare dens originale afspiller / import its published HTML to keep the original runtime.');
  var output=format.source.replace(/\{\{(STORY_NAME|STORY_DATA)\}\}/g,function(_,key){return key==='STORY_NAME'?reader.escapeHtml(p.title):data;});
  var notice='<script type="application/json" id="forge-story-format-license">'+safeJson({name:format.name,version:format.version,license:format.license,notice:format.licenseText || ''})+'</script>';
  var bodyEnd=output.toLowerCase().lastIndexOf('</body>');
  return bodyEnd>=0?output.slice(0,bodyEnd)+notice+output.slice(bodyEnd):output+'\n'+notice;
};
