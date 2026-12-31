/* Twister's API for the separately named, build-time SitePublisher adapter.
 * Insert this snippet inside the pinned upstream IIFE, replacing its startup
 * registration, and wrap that source in a factory receiving Object.create($tw).
 * Thus $tw below is module-local, never the application's live global object.
 * It must not be installed under the original plugin namespace.
 * The existing publisher UI and source files remain unchanged.
 */
// Only the explicit, ordered source titles are selected. No tag/list expansion,
// publisher UI, source writes or downloads occur. SVG preparation may retain the
// original compiler's siteDrawingPending error and promise contract.
exports.buildSite=function(entries,opts,wiki){
 if(!Array.isArray(entries)||!entries.length)throw new Error("SitePublisher: select at least one explicit source title.");
 var previousWiki=$tw.wiki,hadOwnWiki=Object.prototype.hasOwnProperty.call($tw,"wiki"),originalWiki=wiki||previousWiki,denied=null;
 if(!originalWiki||typeof originalWiki.getTiddler!=="function")throw new Error("SitePublisher: a source wiki is required.");
 var installedPublisher=originalWiki.getTiddler("$:/plugins/huwiki/site-publisher");
 if(installedPublisher&&!/^0\.1\.(?:19|[2-9]\d)(?:-|$)/.test(installedPublisher.fields.version))
  throw new Error("Twister's publication adapter requires SitePublisher 0.1.19 or a later 0.1 version; review and update the Twister adapter before using this installed publisher version.");
 function restricted(t){
  if(!t)return false;
  var f=t.fields||{},tags=namesOf(f.tags);
  function yes(value){return value===true||/^(?:yes|true|1)$/i.test(String(value||"").trim());}
  return Object.prototype.hasOwnProperty.call(f,"draft.of")||Object.prototype.hasOwnProperty.call(f,"draft.title")||
   yes(f.private)||yes(f["pedia-private"])||yes(f["story-private"])||
   /^no$/i.test(String(f.publish||"").trim())||tags.indexOf("$:/tags/Private")>=0;
 }
 function allowedTiddler(title){
  var t=originalWiki.getTiddler(title);
  if(restricted(t)){
   denied=new Error("SitePublisher: source or dependency is private, a draft or marked publish:no: "+title);
   throw denied;
  }
  return t;
 }
 var selected=entries.map(function(entry){
  var title=typeof entry==="string"?entry:entry&&entry.title;
  if(typeof title!=="string"||!title.trim())throw new Error("SitePublisher: every source needs an explicit title.");
  var t=allowedTiddler(title);
  if(!t)throw new Error("SitePublisher: source tiddler is missing: "+title);
  return {title:title};
 });
 if(opts!==undefined&&opts!==null&&(typeof opts!=="object"||Array.isArray(opts)))throw new Error("SitePublisher: options must be an object.");
 opts=opts||{};
 // Methods retain this facade as their receiver. Fresh caches and disabled
 // indexers prevent dynamic filters from retaining the unrestricted wiki.
 var publicationWiki=Object.create(originalWiki);
 publicationWiki.getTiddler=allowedTiddler;
 publicationWiki.caches=Object.create(null);publicationWiki.globalCache=Object.create(null);
 publicationWiki.filterCache=Object.create(null);publicationWiki.filterCacheCount=0;
 publicationWiki.getIndexer=function(){return null;};
 ["each","eachShadow","eachTiddlerPlusShadows","eachShadowPlusTiddlers"].forEach(function(method){
  if(typeof originalWiki[method]!=="function")return;
  publicationWiki[method]=function(callback){originalWiki[method](function(t,title){if(!restricted(t))callback(t,title);});};
 });
 ["allTitles","allShadowTitles"].forEach(function(method){
  if(typeof originalWiki[method]!=="function")return;
  publicationWiki[method]=function(){return originalWiki[method]().filter(function(title){return !restricted(originalWiki.getTiddler(title));});};
 });
 ["addTiddler","addTiddlers","deleteTiddler","setText","setTiddlerData"].forEach(function(method){
  publicationWiki[method]=function(){denied=new Error("SitePublisher: publication cannot modify source tiddlers.");throw denied;};
 });
 $tw.wiki=publicationWiki;
 try{
  var lang=opts.lang===undefined?wikiLanguage():String(opts.lang);
  if(!/^(?:da|en)(?:[-_][a-z0-9]+)*$/i.test(lang))throw new Error("SitePublisher: language must be Danish or English.");
  var settings={
   title:opts.title===undefined?"":String(opts.title),
   showTitle:opts.showTitle!==false,startDesk:opts.startDesk!==false,
   startView:opts.startView,lang:/^da/i.test(lang)?"da":"en",
   layout:opts.layout===undefined?"auto":String(opts.layout),
   instrumentId:opts.instrumentId===undefined?"c":String(opts.instrumentId)
  };
  var result=makeSite(selected,settings);
  // Widgets may catch rendering errors. Do not return their partial output
  // after a forbidden dependency read or an attempted source write.
  if(denied)throw denied;
  return result;
 }finally{if(hadOwnWiki)$tw.wiki=previousWiki;else delete $tw.wiki;}
};
