/*\
title: $:/plugins/huwiki/story-studio/library.js
type: application/javascript
module-type: library
\*/
"use strict";

var model = require("$:/plugins/huwiki/story-studio/model.js");
var BASE = "$:/plugins/huwiki/story-studio/";
var CATALOG_TITLE = BASE + "library/catalog";
// Optional packages add their stories in separate tiddlers. Installing or trying
// one never replaces the classroom stories that belong to Story Studio.
var PACKAGE_CATALOGS = [CATALOG_TITLE + "/story-library", CATALOG_TITLE + "/story-english"];
var CATALOG_SCHEMA = "forge-story-library-1";
var SAVED_PREFIX = "$:/data/huwiki/story-studio/library/";
var BOOKMARK_SCHEMA = "forge-story-library-bookmark-1";
var BOOKMARK_TAG = "$:/tags/huwiki/story-studio/library";
var own = function(value, key) { return Object.prototype.hasOwnProperty.call(value, key); };

function fields(tiddler) { return tiddler && (tiddler.fields || tiddler); }
function text(value, limit) { return typeof value === "string" ? value.slice(0, limit || 1000) : ""; }
function safeUrl(value) {
  if(typeof value !== "string" || value.length > 8192 || /[\u0000-\u0020\u007f\\]/.test(value)) return "";
  // Links are opened normally, never interpreted as wiki text or script. Do
  // not accept relative, credential-bearing, data, or javascript URLs.
  if(!/^https?:\/\/(?:\[[a-f\d:.]+\]|[^\s/?#@:]+)(?::\d+)?(?:[/?#][^\s]*)?$/i.test(value)) return "";
  return value;
}
function validId(id) { return typeof id === "string" && /^(?:ifdb|example):[a-z\d][a-z\d-]{0,127}$/i.test(id); }
function normalizeEntry(entry) {
  if(!entry || typeof entry !== "object" || Array.isArray(entry) || !validId(entry.id)) throw new Error("Invalid story-library entry ID.");
  if(entry.source !== "ifdb" && entry.source !== "example") throw new Error("Invalid story-library source.");
  if(entry.id.slice(0, entry.id.indexOf(":")) !== entry.source) throw new Error("Story-library entry ID does not match its source.");
  var title = text(entry.title, 1000), url = safeUrl(entry.url);
  if(!title.trim()) throw new Error("A story-library entry needs a title.");
  if(!url) throw new Error("A story-library entry needs an HTTP or HTTPS source link.");
  var result = {
    id:entry.id, title:title, author:text(entry.author, 2000), url:url,
    source:entry.source, system:text(entry.system, 200), published:text(entry.published, 40),
    rating:typeof entry.rating === "number" && Number.isFinite(entry.rating) && entry.rating >= 0 && entry.rating <= 5 ? entry.rating : null,
    ratingCount:typeof entry.ratingCount === "number" && Number.isSafeInteger(entry.ratingCount) && entry.ratingCount >= 0 ? entry.ratingCount : 0,
    minutes:typeof entry.minutes === "number" && Number.isFinite(entry.minutes) && entry.minutes > 0 ? entry.minutes : null
  };
  ["language", "license", "edition"].forEach(function(key) {
    if(typeof entry[key] === "string") result[key] = text(entry[key], key === "license" ? 5000 : 200);
  });
  if(["text", "chapbook", "itch"].indexOf(entry.adaptation) !== -1) result.adaptation = entry.adaptation;
  ["sourceUrl", "licenseUrl"].forEach(function(key) {
    var url = safeUrl(entry[key]);
    if(url) result[key] = url;
  });
  if(entry.source === "example" && validId(entry.ifdbId) && entry.ifdbId.startsWith("ifdb:")) result.ifdbId = entry.ifdbId;
  if(entry.rights === "same-license" || entry.rights === "noncommercial") result.rights = entry.rights;
  if(entry.source === "example" && typeof entry.example === "string" && /^[a-z\d][a-z\d-]{0,63}$/.test(entry.example)) result.example = entry.example;
  return result;
}
function canImport(wiki, entry) {
  if(!entry || entry.source !== "example" || !entry.example || !entry.license) return false;
  return !!(wiki.getTiddlerText(BASE + "library/files/" + entry.example, "") ||
    wiki.getTiddlerText(BASE + "library/examples/" + entry.example, ""));
}
function readCatalog(wiki) {
  var parts = [CATALOG_TITLE].concat(PACKAGE_CATALOGS).map(function(title) { return wiki.getTiddlerText(title, ""); }).filter(Boolean).map(function(raw) {
    var part = JSON.parse(raw);
    if(!part || part.schema !== CATALOG_SCHEMA || !Array.isArray(part.entries)) throw new Error("Unsupported story-library catalog.");
    return part;
  });
  if(!parts.length) return {schema:CATALOG_SCHEMA, updated:"", count:0, source:{name:"IFDB", url:"https://ifdb.org/", query:"system:Twine"}, entries:[]};
  var value = Object.assign({}, parts[0], {entries:[].concat.apply([], parts.map(function(part) { return part.entries; }))});
  var ids = Object.create(null);
  var entries = value.entries.map(function(entry) {
    var normalized = normalizeEntry(entry);
    if(own(ids, normalized.id)) throw new Error("Duplicate story-library entry: " + normalized.id);
    ids[normalized.id] = true;
    return normalized;
  });
  var source = value.source || {};
  return {
    schema:CATALOG_SCHEMA, updated:text(value.updated, 40), count:entries.filter(function(entry) { return entry.source === "ifdb"; }).length,
    source:{name:text(source.name, 200), url:safeUrl(source.url), query:text(source.query, 500), license:text(source.license, 500), licenseUrl:safeUrl(source.licenseUrl), attribution:text(source.attribution, 500)},
    entries:entries
  };
}
function fold(value) {
  var result = String(value || "").toLocaleLowerCase();
  if(result.normalize) result = result.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  // Scandinavian letters do not all decompose to their Latin base letters.
  return result.replace(/æ/g, "ae").replace(/ø/g, "o").replace(/œ/g, "oe").replace(/ß/g, "ss");
}
function compareText(a, b) { a = fold(a); b = fold(b); return a < b ? -1 : a > b ? 1 : 0; }
function byTitle(a, b) { return compareText(a.title, b.title) || compareText(a.author, b.author) || compareText(a.id, b.id); }
function positiveInt(value, fallback, maximum) {
  var number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.max(1, Math.min(Math.floor(number), maximum || Number.MAX_SAFE_INTEGER)) : fallback;
}
function search(entries, options, savedIds) {
  options = options || {};
  var words = fold(options.query).trim().split(/\s+/).filter(Boolean);
  var saved = Object.create(null);
  if(savedIds && typeof savedIds.forEach === "function") savedIds.forEach(function(id) { saved[String(id)] = true; });
  var selected = entries.filter(function(entry) {
    if(options.source === "ready") {
      if(!entry.example) return false;
    } else if(options.source && options.source !== "all" && entry.source !== options.source) return false;
    if(options.savedOnly && !own(saved, entry.id)) return false;
    if(options.language && entry.language !== options.language) return false;
    if(options.format && !entry.system.toLowerCase().startsWith(options.format)) return false;
    if(!words.length) return true;
    var haystack = fold([entry.title, entry.author, entry.system, entry.language, entry.license].filter(Boolean).join(" "));
    return words.every(function(word) { return haystack.indexOf(word) !== -1; });
  });
  if(!options.source || options.source === "all") {
    var linked = new Set(selected.map(function(entry) { return entry.ifdbId; }).filter(Boolean));
    selected = selected.filter(function(entry) { return !linked.has(entry.id); });
  }
  selected.sort(function(a, b) {
    if(options.sort === "year") {
      var first = /^\d{4}(?:-\d\d(?:-\d\d)?)?$/.test(a.published || "") ? a.published : "";
      var second = /^\d{4}(?:-\d\d(?:-\d\d)?)?$/.test(b.published || "") ? b.published : "";
      if(first !== second) return first > second ? -1 : 1;
    } else if(options.sort === "rating") {
      var ar = typeof a.rating === "number" ? a.rating : -1;
      var br = typeof b.rating === "number" ? b.rating : -1;
      if(ar !== br) return br - ar;
      if(a.ratingCount !== b.ratingCount) return (b.ratingCount || 0) - (a.ratingCount || 0);
    }
    return byTitle(a, b);
  });
  var pageSize = positiveInt(options.pageSize, 18, 100);
  var pages = Math.max(1, Math.ceil(selected.length / pageSize));
  var page = Math.min(positiveInt(options.page, 1), pages);
  return {entries:selected.slice((page - 1) * pageSize, page * pageSize), total:selected.length, page:page, pages:pages};
}
function savedTitle(id) {
  if(!validId(id)) throw new Error("Invalid story-library entry ID.");
  return SAVED_PREFIX + encodeURIComponent(id);
}
function ownedBookmark(tiddler, title, id) {
  var row = fields(tiddler);
  if(!row || row.type !== "application/json" || row["forge-story-library"] !== "bookmark" || !validId(row["forge-library-id"])) return null;
  if(row.title !== title || title !== savedTitle(row["forge-library-id"]) || (id && row["forge-library-id"] !== id)) return null;
  try {
    var data = JSON.parse(row.text);
    if(!data || data.schema !== BOOKMARK_SCHEMA || !data.entry || data.entry.id !== row["forge-library-id"]) return null;
    return normalizeEntry(data.entry);
  } catch(error) { return null; }
}
function listSaved(wiki) {
  var result = [];
  wiki.each(function(tiddler, title) {
    var row = fields(tiddler);
    title = title || (row && row.title);
    if(typeof title !== "string" || title.indexOf(SAVED_PREFIX) !== 0) return;
    var entry = ownedBookmark(row, title);
    if(entry) result.push(entry);
  });
  return result.sort(byTitle);
}
function isSaved(wiki, id) {
  if(!validId(id)) return false;
  var title = savedTitle(id);
  return !!ownedBookmark(wiki.getTiddler(title), title, id);
}
function saveEntry(wiki, entry) {
  var normalized = normalizeEntry(entry), title = savedTitle(normalized.id);
  var previous = fields(wiki.getTiddler(title));
  if(previous && !ownedBookmark(previous, title, normalized.id)) throw new Error("An unrelated or damaged tiddler already uses this library path: " + title);
  var tags = previous && previous.tags;
  tags = Array.isArray(tags) ? tags.slice() : [BOOKMARK_TAG];
  if(tags.indexOf(BOOKMARK_TAG) < 0) tags.push(BOOKMARK_TAG);
  var row = Object.assign({}, previous || {}, {
    title:title, caption:normalized.title, type:"application/json", tags:tags,
    "forge-story-library":"bookmark", "forge-library-id":normalized.id,
    text:JSON.stringify({schema:BOOKMARK_SCHEMA, entry:normalized}, null, 2)
  });
  wiki.addTiddler(row);
  return title;
}
function removeEntry(wiki, id) {
  var title = savedTitle(id), existing = wiki.getTiddler(title);
  if(!existing) return false;
  if(!ownedBookmark(existing, title, id)) throw new Error("An unrelated or damaged tiddler uses this library path: " + title);
  wiki.deleteTiddler(title);
  return true;
}
function exampleProject(wiki, id) {
  id = String(id || "").replace(/^example:/, "");
  if(!/^[a-z\d][a-z\d-]{0,63}$/.test(id)) throw new Error("Invalid story-library example ID.");
  var raw = wiki.getTiddlerText(BASE + "library/examples/" + id, "");
  if(!raw) throw new Error("This story example is not included in the wiki.");
  var rows = JSON.parse(raw), store = Object.create(null), heads = [];
  if(!Array.isArray(rows)) throw new Error("Invalid story-library example.");
  rows.forEach(function(row) {
    if(!row || typeof row.title !== "string" || own(store, row.title)) throw new Error("Invalid or duplicate example tiddler.");
    store[row.title] = {fields:row};
    if(row["forge-story-role"] === "story") heads.push(row.title);
  });
  if(heads.length !== 1) throw new Error("A library example must contain exactly one story.");
  // Read only from this isolated facade. Importing never installs the source
  // rows or executes their retained Twine runtime in the live editor wiki.
  return model.fromWiki({getTiddler:function(title) { return store[title]; }}, heads[0]);
}

exports.BASE = BASE;
exports.CATALOG_TITLE = CATALOG_TITLE;
exports.PACKAGE_CATALOGS = PACKAGE_CATALOGS;
exports.CATALOG_SCHEMA = CATALOG_SCHEMA;
exports.SAVED_PREFIX = SAVED_PREFIX;
exports.BOOKMARK_SCHEMA = BOOKMARK_SCHEMA;
exports.safeUrl = safeUrl;
exports.normalizeEntry = normalizeEntry;
exports.canImport = canImport;
exports.readCatalog = readCatalog;
exports.search = search;
exports.savedTitle = savedTitle;
exports.listSaved = listSaved;
exports.isSaved = isSaved;
exports.saveEntry = saveEntry;
exports.removeEntry = removeEntry;
exports.exampleProject = exampleProject;
