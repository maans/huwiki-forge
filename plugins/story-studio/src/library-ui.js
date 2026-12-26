/*\
title: $:/plugins/huwiki/story-studio/library-ui.js
type: application/javascript
module-type: library
\*/
"use strict";

var library = require("$:/plugins/huwiki/story-studio/library.js");
var model = require("$:/plugins/huwiki/story-studio/model.js");
var CLASSROOM_COLLECTION = "moralske-dilemmaer";
var CLASSROOM_IDS = new Set(["example:dilemma-doedshjaelp", "example:dilemma-doedshjaelp-en", "example:dilemma-vagten", "example:dilemma-vagten-en", "example:dilemma-dommeren", "example:dilemma-dommeren-en", "example:dilemma-laegen", "example:dilemma-laegen-en", "example:dilemma-redningsbaaden", "example:dilemma-redningsbaaden-en", "example:dilemma-pillen", "example:dilemma-pillen-en", "example:dilemma-returneringen", "example:dilemma-vennen", "example:dilemma-ulykken", "example:dilemma-returneringen-en", "example:dilemma-vennen-en", "example:dilemma-ulykken-en", "example:dilemma-robin-hood", "example:dilemma-robin-hood-en"]);

function inClassroom(id) {
  return CLASSROOM_IDS.has(id) || /^example:filosofi-(hulen|ringen|skibet|kaploebet)(-en)?$/.test(id);
}

// Story Studio itself carries only the Danish classroom stories. Until the
// catalogue package is added, its library omits sources and bookmarks.
exports.classroomOnly = function(wiki) {
  return wiki.getTiddlerText(library.BASE + "library/scope", "") === "classroom" && !wiki.getTiddlerText(library.PACKAGE_CATALOGS[0], "");
};
exports.hasEnglish = function(wiki) {
  return wiki.getTiddlerText(library.BASE + "library/scope", "") !== "classroom" || !!wiki.getTiddlerText(library.PACKAGE_CATALOGS[1], "");
};
exports.classroomState = function(language) {
  language = language === "en" ? "en" : "da";
  return {query:"", source:"all", language:language, uiLanguage:language, format:"forge", savedOnly:false, sort:"title", page:1, collection:CLASSROOM_COLLECTION};
};

// This pane belongs to the Story Studio widget. It keeps searches in memory;
// only an explicit bookmark action writes a persistent tiddler.
exports.render = function(owner, parent) {
  var classroomOnly = exports.classroomOnly(owner.wiki);
  var bilingual = exports.hasEnglish(owner.wiki);
  if(classroomOnly) owner._libraryState = Object.assign(exports.classroomState("da"), {language:bilingual ? (owner.da() ? "da" : "en") : ""});
  var state = owner._libraryState || {query:"", source:"all", language:"", format:"", savedOnly:false, sort:"title", page:1};
  var uiLanguage = owner.da() ? "da" : "en";
  if(!classroomOnly && state.collection === CLASSROOM_COLLECTION && state.uiLanguage !== uiLanguage) {
    state.language = uiLanguage; state.uiLanguage = uiLanguage; state.page = 1;
  }
  owner._libraryState = state;
  var destroyed = false;
  var cardBindings = [], renderedPageKey = "", classroomProjects = Object.create(null);
  var root = owner.el("section", "fs-library" + (classroomOnly ? " fs-library-only-classroom" + (bilingual ? " fs-library-bilingual" : "") : ""), null, parent);
  var tr = owner.tr.bind(owner);
  var catalog;
  try { catalog = library.readCatalog(owner.wiki); }
  catch(error) {
    var fault = owner.el("p", "fs-library-error", error.message || String(error), root);
    fault.setAttribute("role", "alert");
    return function() { destroyed = true; };
  }

  function link(parentNode, label, href, className) {
    var url = library.safeUrl(href);
    if(!url) return null;
    var anchor = owner.el("a", className || "fs-library-link", label, parentNode);
    anchor.href = url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.title = tr("Åbner i en ny fane", "Opens in a new tab");
    return anchor;
  }
  function errorMessage(error) {
    message.textContent = error && error.message || String(error);
    message.className = "fs-library-message fs-library-error";
    message.setAttribute("role", "alert");
  }
  function announce(text) {
    message.className = "fs-library-message";
    message.setAttribute("role", "status");
    message.textContent = text;
  }
  function ifdbSearchUrl() {
    // IFDB's free text precedes its structured search operator.
    return "https://ifdb.org/search?searchfor=" + encodeURIComponent((state.query.trim() ? state.query.trim() + " " : "") + "system:Twine") + "&sortby=ttl";
  }
  function focusSummary() { summary.focus(); }
  function classroomProject(entry) {
    if(!inClassroom(entry.id)) return null;
    if(Object.prototype.hasOwnProperty.call(classroomProjects, entry.id)) return classroomProjects[entry.id];
    var project = null;
    try {
      var source = library.exampleProject(owner.wiki, entry.example);
      if(source.metadata.classroom === true) project = source;
    } catch(_) { /* A missing local copy still keeps its source link available. */ }
    classroomProjects[entry.id] = project;
    return project;
  }
  function clearClassroom() {
    if(state.collection !== CLASSROOM_COLLECTION) return;
    state.collection = "";
    state.query = ""; state.source = "all"; state.language = ""; state.format = "";
    syncFilters();
  }
  function syncFilters() {
    searchInput.value = state.query;
    sourceSelect.value = state.source;
    languageSelect.value = state.language;
    formatSelect.value = state.format;
    sortSelect.value = state.sort;
  }
  function runExample(button, entry, tab) {
    button.disabled = true;
    Promise.resolve().then(function() {
      if(!destroyed) return tab === "preview" ? owner.previewLibraryExample(entry) : owner.importLibraryExample(entry, tab);
    }).catch(function(error) {
      if(!destroyed) errorMessage(error);
    }).finally(function() {
      if(!destroyed && button.isConnected) button.disabled = false;
    });
  }
  var intro = owner.el("div", "fs-library-intro", null, root);
  var introCopy = owner.el("div", "fs-library-intro-copy", null, intro);
  var introTitle = owner.el("h2", "", "", introCopy);
  var introLead = owner.el("p", "fs-library-lead", "", introCopy);
  var exampleButton = owner.button(intro, tr("Prøv et eksempel", "Try an example"), function() { owner.previewIntroStory(); }, "fs-secondary fs-library-example-button");
  var collectionLink = owner.el("p", "fs-library-collection-link", null, introCopy);
  link(collectionLink, tr("Åbn samlingen til klassen", "Open the classroom collection"), "https://forge.xn--mns-ula.dk/stories/dilemmas/" + (uiLanguage === "en" ? "en/" : ""));
  collectionLink.appendChild(owner.document.createTextNode(" · "));
  link(collectionLink, tr("Filosofi til klassen", "Classroom philosophy"), "https://forge.xn--mns-ula.dk/stories/filosofi/" + (uiLanguage === "en" ? "en/" : ""));

  var views = owner.el("nav", "fs-library-views", null, root);
  views.setAttribute("aria-label", tr("Bibliotekets visninger", "Library views"));
  var allButton = owner.button(views, tr("Udforsk", "Explore"), function() {
    clearClassroom();
    state.savedOnly = false;
    state.page = 1;
    renderResults(false);
  }, "fs-library-view");
  var classroomButton = owner.button(views, tr("Dilemmaer til klassen", "Classroom dilemmas"), function() {
    Object.assign(state, exports.classroomState(uiLanguage));
    syncFilters();
    renderResults(false);
  }, "fs-library-view");
  var savedButton = owner.button(views, "", function() {
    clearClassroom();
    state.savedOnly = true;
    state.page = 1;
    renderResults(false);
  }, "fs-library-view");

  var form = owner.el("form", "fs-library-search", null, root);
  form.setAttribute("role", "search");
  form.setAttribute("aria-label", tr("Søg i historiebiblioteket", "Search the story library"));
  var searchLabel = owner.el("label", "fs-field fs-library-query", null, form);
  owner.el("span", "fs-label", tr("Søg efter titel, forfatter eller format", "Search by title, author or format"), searchLabel);
  var searchInput = owner.el("input", "fs-input", null, searchLabel);
  searchInput.type = "search";
  searchInput.value = state.query;
  searchInput.maxLength = 240;
  searchInput.placeholder = tr("Hvad vil du læse?", "What would you like to read?");
  searchInput.addEventListener("input", function() {
    state.query = searchInput.value;
    state.page = 1;
    renderResults(false);
  });
  var sourceSelect = owner.select(form, tr("Kilde", "Source"), [
    {value:"all", label:tr("Alle kilder", "All sources")},
    {value:"ifdb", label:tr("Læs online · IFDB", "Read online · IFDB")},
    {value:"example", label:tr("Kilder med licens", "Sources with a license")},
    {value:"ready", label:tr("Kan importeres direkte", "Ready for direct import")}
  ], state.source, function(value) { state.source = value; state.page = 1; renderResults(false); });
  var languageSelect = owner.select(form, tr("Sprog", "Language"), [
    {value:"", label:tr("Alle sprog", "All languages")},
    {value:"da", label:tr("Dansk", "Danish")},
    {value:"en", label:tr("Engelsk", "English")},
    {value:"fr", label:tr("Fransk", "French")}
  ], state.language, function(value) { state.language = value; state.page = 1; renderResults(false); });
  var formatSelect = owner.select(form, tr("Format", "Format"), [
    {value:"", label:tr("Alle formater", "All formats")},
    {value:"forge", label:"Forge"},
    {value:"chapbook", label:"Chapbook"},
    {value:"harlowe", label:"Harlowe"},
    {value:"sugarcube", label:"SugarCube"}
  ], state.format, function(value) { state.format = value; state.page = 1; renderResults(false); });
  var sortSelect = owner.select(form, tr("Sortering", "Sort"), [
    {value:"title", label:tr("Titel A–Z", "Title A–Z")},
    {value:"year", label:tr("Nyeste først", "Newest first")},
    {value:"rating", label:tr("Bedømmelse", "Rating")}
  ], state.sort, function(value) { state.sort = value; state.page = 1; renderResults(false); });
  form.addEventListener("submit", function(event) { event.preventDefault(); renderResults(false); });

  var message = owner.el("p", "fs-library-message", "", root);
  message.setAttribute("role", "status");
  message.setAttribute("aria-live", "polite");
  var resultHead = owner.el("div", "fs-library-result-head", null, root);
  var summary = owner.el("h3", "fs-library-result-count", "", resultHead);
  summary.tabIndex = -1;
  summary.setAttribute("aria-live", "polite");
  summary.setAttribute("aria-atomic", "true");
  owner.el("span", "fs-library-offline", tr("Søgningen virker også offline", "Search works offline too"), resultHead);
  var results = owner.el("div", "fs-library-results", null, root);
  var pager = owner.el("nav", "fs-library-pager", null, root);
  pager.setAttribute("aria-label", tr("Resultatsider", "Result pages"));

  var footer = owner.el("footer", "fs-library-footer", null, root);
  var snapshot = owner.el("p", "fs-library-snapshot", "", footer);
  var date = /^\d{4}-\d{2}-\d{2}/.test(catalog.updated || "") ? catalog.updated.slice(0, 10) : "";
  snapshot.appendChild(owner.document.createTextNode(tr("Katalog fra ", "Catalog from ")));
  link(snapshot, "IFDB", "https://ifdb.org/");
  snapshot.appendChild(owner.document.createTextNode((date ? tr(" · hentet ", " · retrieved ") + date : "") + tr(". Gem wiki for at beholde dine bogmærker og importerede historier.", ". Save the wiki to keep your bookmarks and imported stories.")));
  if(catalog.source && catalog.source.license) {
    var credit = owner.el("p", "fs-library-credit", null, footer);
    credit.appendChild(owner.document.createTextNode(tr("Katalogdata: IFDB-bidragydere · ", "Catalog data: IFDB contributors · ")));
    link(credit, catalog.source.license, catalog.source.licenseUrl);
  }
  var sources = owner.el("div", "fs-library-sources", null, footer);
  owner.el("span", "", tr("Søg videre på nettet:", "Explore online:"), sources);
  var liveSearch = link(sources, "IFDB", ifdbSearchUrl());
  link(sources, "itch.io · Twine", "https://itch.io/games/made-with-twine");
  link(sources, tr("IF Archive · kilder", "IF Archive · sources"), "https://ifarchive.org/indexes/if-archive/games/source/twine/");

  function renderCard(entry, savedIds) {
    var canImport = library.canImport(owner.wiki, entry);
    var classroom = inClassroom(entry.id), project = classroomProject(entry);
    var card = owner.el("article", "fs-library-card" + (entry.source === "example" ? " fs-library-example" : "") + (classroom ? " fs-library-classroom" : ""), null, results);
    var artwork = project && project.passages.length ? project.passages[0].image : "";
    if(/^data:image\/(?:png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/=\r\n]+$/.test(artwork) || model.isRemoteImageUrl(artwork)) {
      var cover = owner.el("img", "fs-library-cover", null, card);
      cover.alt = "";
      cover.loading = "lazy";
      cover.decoding = "async";
      // Linked artwork is unavailable offline; the card still works without it.
      cover.onerror = function() { this.remove(); };
      cover.src = artwork;
    }
    var eyebrow = owner.el("div", "fs-library-card-top", null, card);
    owner.el("span", "fs-library-source", classroom ? tr("Til klassen", "For the classroom") : canImport ? tr("Klar til import", "Ready to import") : entry.source === "example" ? tr("Kilde med licens", "Licensed source") : "IFDB", eyebrow);
    if(entry.published) owner.el("span", "fs-library-year", String(entry.published).slice(0, 4), eyebrow);
    owner.el("h3", "fs-library-title", entry.title, card);
    owner.el("p", "fs-library-author", entry.author || tr("Forfatter ikke oplyst", "Author not listed"), card);
    if(project && project.description) owner.el("p", "fs-library-description", project.description, card);
    var details = owner.el("p", "fs-library-details", null, card);
    var languageName = entry.language === "da" ? tr("Dansk", "Danish") : entry.language === "en" ? tr("Engelsk", "English") : entry.language;
    var detailParts = [classroom ? languageName : entry.system || "Twine"];
    if(entry.language && !classroom) detailParts.push(languageName);
    if(entry.minutes) detailParts.push(entry.minutes + " min");
    details.textContent = detailParts.join(" · ");
    if(typeof entry.rating === "number" && entry.ratingCount) {
      owner.el("p", "fs-library-rating", entry.rating.toFixed(1) + "/5 · " + entry.ratingCount + " " + tr("bedømmelser", "ratings"), card);
    }
    if(entry.license) {
      var license = owner.el("p", "fs-library-rights", null, card);
      var licenseLabel = inClassroom(entry.id) ? tr("MIT (ny tekst og forgreninger)", "MIT (new text and branching)") : entry.license;
      if(!link(license, licenseLabel, entry.licenseUrl)) license.textContent = licenseLabel;
    }
    if(entry.rights === "noncommercial") owner.el("p", "fs-library-adaptation", tr("Kun ikke-kommercielt. Del bearbejdelser under samme licens og kreditér ophavspersonen.", "Noncommercial use only. Credit the author and share adaptations under the same license."), card);
    if(entry.rights === "same-license") owner.el("p", "fs-library-adaptation", tr("Kreditér kilden og del bearbejdelser under samme licens.", "Credit the source and share adaptations under the same license."), card);
    if(entry.adaptation === "chapbook") owner.el("p", "fs-library-adaptation", tr("Øveeksempel tilpasset Chapbook 2.3.1.", "Practice example adapted for Chapbook 2.3.1."), card);
    if(entry.adaptation === "itch") owner.el("p", "fs-library-adaptation", tr("Twister-kopi med original afspiller. itch.io’s afspillerside følger særskilt via læselinket.", "Twister copy with the original engine. Read the itch.io edition via the original link."), card);
    if(entry.adaptation === "text" || entry.example === "couloirs") owner.el("p", "fs-library-adaptation", tr("Tekstudgave uden originalens eksterne foto.", "Text edition without the original external photograph."), card);
    var actions = owner.el("div", "fs-library-card-actions", null, card);
    var sourceActions = actions;
    if(canImport) {
      var copyButton = owner.button(actions, tr("Redigér en kopi", "Edit a copy"), function() { runExample(copyButton, entry); }, "fs-primary fs-library-import-button");
      var readButton = owner.button(actions, tr("Læs historien", "Read story"), function() { runExample(readButton, entry, "preview"); }, "fs-secondary fs-library-read-button");
      var more = owner.el("details", "fs-library-more", null, actions);
      owner.el("summary", "", tr("Flere muligheder", "More options"), more);
      sourceActions = owner.el("div", "fs-library-extra-actions", null, more);
    }
    link(sourceActions, classroom ? tr("Åbn læseren i ny fane", "Open the reader in a new tab") : entry.source === "ifdb" ? tr("Åbn på IFDB", "Open on IFDB") : tr("Læs originalen", "Read the original"), entry.url);
    link(sourceActions, tr("Se kilde", "View source"), entry.sourceUrl);
    if(entry.ifdbId) link(sourceActions, "IFDB", "https://ifdb.org/viewgame?id=" + encodeURIComponent(entry.ifdbId.slice(5)));
    if(entry.source === "example" && /^twister-[a-z0-9-]+$/.test(entry.edition || "")) {
      link(sourceActions, tr("Åbn eksempelwiki", "Open example wiki"), "https://forge.xn--mns-ula.dk/demo/?edition=" + encodeURIComponent(entry.edition) + "&lang=" + tr("da", "en"));
    }
    var saveButton = owner.button(actions, "", function() {
      try {
        if(library.isSaved(owner.wiki, entry.id)) library.removeEntry(owner.wiki, entry.id);
        else library.saveEntry(owner.wiki, entry);
        var savedNow = library.isSaved(owner.wiki, entry.id);
        announce(entry.title + (savedNow ? tr(" er gemt i dit bibliotek.", " was saved to your library.") : tr(" er fjernet fra dine bogmærker.", " was removed from your bookmarks.")));
        refreshBookmarks();
      } catch(error) { errorMessage(error); }
    }, "fs-quiet fs-library-save");
    saveButton.classList.add("fs-library-save");
    updateSaveButton(saveButton, savedIds.has(entry.id));
    cardBindings.push({id:entry.id, button:saveButton});
  }
  function updateSaveButton(button, saved) {
    button.textContent = saved ? tr("Gemt", "Saved") : tr("Gem i mit bibliotek", "Save to my library");
    button.setAttribute("aria-pressed", String(saved));
    button.title = saved ? tr("Fjern bogmærke fra mit bibliotek", "Remove bookmark from my library") : tr("Gem i mit bibliotek", "Save to my library");
  }
  function updateViews(savedCount) {
    var classroom = state.collection === CLASSROOM_COLLECTION;
    allButton.setAttribute("aria-pressed", String(!state.savedOnly && !classroom));
    classroomButton.setAttribute("aria-pressed", String(classroom));
    savedButton.setAttribute("aria-pressed", String(state.savedOnly));
    savedButton.textContent = tr("Mit bibliotek", "My library") + " (" + savedCount + ")";
    introTitle.textContent = classroom ? tr("Dilemmaer til klassen", "Classroom dilemmas") : tr("Historiebibliotek", "Story library");
    introLead.textContent = classroomOnly && !bilingual ? tr("Fjorten historier til fælles valg og samtale. Vælg Læs historien for at læse sammen, eller Redigér en kopi for at ændre tekst og valg.", "Fourteen stories in Danish for shared choices and discussion. Choose Read story to read together, or Edit a copy to change the text and choices.") : classroom ? tr("Fjorten historier på dansk og engelsk til fælles valg og samtale. Vælg Redigér en kopi på en historie for at ændre tekst og valg, eller Læs historien for at læse sammen.", "Fourteen stories in Danish and English for shared choices and discussion. Choose Edit a copy on a story to change its text and choices, or Read story to read together.") : tr("Prøv et eksempel direkte her. Vælg Redigér en kopi på et eksempel, hvis du vil skrive videre. Åbn på IFDB viser oplysninger og læselinks til andre historier.", "Try an example here. Choose Edit a copy on an example to start writing. Open on IFDB shows details and reading links for other stories.");
    exampleButton.hidden = classroom;
    collectionLink.hidden = !classroom;
  }
  function pageData() {
    var saved = library.listSaved(owner.wiki);
    var savedIds = new Set(saved.map(function(entry) { return entry.id; }));
    var entries = catalog.entries.slice();
    var knownIds = new Set(entries.map(function(entry) { return entry.id; }));
    saved.forEach(function(entry) { if(!knownIds.has(entry.id)) { entries.push(entry); knownIds.add(entry.id); } });
    if(state.collection === CLASSROOM_COLLECTION) entries = entries.filter(function(entry) { return inClassroom(entry.id); });
    if(state.source === "ready") entries = entries.filter(function(entry) { return library.canImport(owner.wiki, entry); });
    var page = library.search(entries, {
      query:state.query, source:state.source, savedOnly:state.savedOnly,
      language:state.language, format:state.format,
      sort:state.sort, page:state.page, pageSize:18
    }, savedIds);
    var key = JSON.stringify([page.total, page.page, page.pages, page.entries.map(function(entry) { return entry.id; })]);
    return {saved:saved, savedIds:savedIds, page:page, key:key};
  }
  function refreshBookmarks() {
    if(destroyed) return;
    try {
      var data = pageData();
      updateViews(data.saved.length);
      cardBindings.forEach(function(binding) { updateSaveButton(binding.button, data.savedIds.has(binding.id)); });
      if(data.key !== renderedPageKey) {
        var focused = owner.document.activeElement, hadResultFocus = focused && results.contains(focused);
        renderResults(false);
        if(hadResultFocus && !focused.isConnected) focusSummary();
      }
    } catch(error) { errorMessage(error); }
  }
  function renderResults(moveFocus) {
    if(destroyed) return;
    cardBindings = [];
    results.textContent = "";
    pager.textContent = "";
    try {
      var data = pageData(), saved = data.saved, savedIds = data.savedIds, page = data.page;
      renderedPageKey = data.key;
      state.page = page.page;
      updateViews(saved.length);
      if(liveSearch) liveSearch.href = ifdbSearchUrl();
      summary.textContent = page.total + " " + (page.total === 1 ? tr("historie", "story") : tr("historier", "stories"));
      if(page.total) {
        page.entries.forEach(function(entry) { renderCard(entry, savedIds); });
      } else {
        var empty = owner.el("div", "fs-library-empty", null, results);
        owner.el("h3", "", state.savedOnly && !saved.length ? tr("Dit bibliotek begynder her", "Your library starts here") : tr("Ingen historier fundet", "No stories found"), empty);
        owner.el("p", "", state.savedOnly && !saved.length ? tr("Gem en historie fra Udforsk. Dit bogmærke bliver i wikien, så du kan vende tilbage senere.", "Save a story from Explore. Your bookmark stays in the wiki so you can return later.") : tr("Prøv en kortere søgning, en forfatter eller en anden kilde.", "Try a shorter search, an author, or a different source."), empty);
        owner.button(empty, state.savedOnly && !saved.length ? tr("Udforsk historier", "Explore stories") : tr("Nulstil søgning", "Reset search"), function() {
          state.query = ""; state.source = "all"; state.language = ""; state.format = ""; state.page = 1;
          if(state.savedOnly && !saved.length) state.savedOnly = false;
          syncFilters();
          renderResults(false); searchInput.focus();
        }, "fs-secondary");
      }
      if(page.pages > 1) {
        var previous = owner.button(pager, tr("Forrige", "Previous"), function() { state.page--; renderResults(true); }, "fs-secondary");
        previous.disabled = page.page <= 1;
        owner.el("span", "fs-library-page-number", tr("Side ", "Page ") + page.page + tr(" af ", " of ") + page.pages, pager);
        var next = owner.button(pager, tr("Næste", "Next"), function() { state.page++; renderResults(true); }, "fs-secondary");
        next.disabled = page.page >= page.pages;
      }
      if(moveFocus) focusSummary();
    } catch(error) { errorMessage(error); }
  }
  renderResults(false);
  var cleanup = function() { destroyed = true; };
  cleanup.refresh = refreshBookmarks;
  return cleanup;
};
