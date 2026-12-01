/*\
title: $:/plugins/huwiki/story-studio/library-ui.js
type: application/javascript
module-type: library
\*/
"use strict";

var library = require("$:/plugins/huwiki/story-studio/library.js");

// This pane belongs to the Story Studio widget. It keeps searches in memory;
// only an explicit bookmark action writes a persistent tiddler.
exports.render = function(owner, parent) {
  var state = owner._libraryState || {query:"", source:"all", language:"", format:"", savedOnly:false, sort:"title", page:1};
  owner._libraryState = state;
  var destroyed = false;
  var cardBindings = [], renderedPageKey = "";
  var root = owner.el("section", "fs-library", null, parent);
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
  function runExample(button, entry, tab) {
    button.disabled = true;
    Promise.resolve().then(function() {
      if(!destroyed) return owner.importLibraryExample(entry, tab);
    }).catch(function(error) {
      if(!destroyed) errorMessage(error);
    }).finally(function() {
      if(!destroyed && button.isConnected) button.disabled = false;
    });
  }
  function fileImport(actions, entry) {
    var button = owner.button(actions, tr("Importér fra fil eller link", "Import from file or link"), function() {
      panel.hidden = !panel.hidden;
      button.setAttribute("aria-expanded", String(!panel.hidden));
      if(!panel.hidden) local.focus();
    }, "fs-secondary fs-library-import-file");
    button.setAttribute("aria-expanded", "false");
    var panel = owner.el("div", "fs-library-import-panel", null, actions);
    panel.hidden = true;
    owner.el("p", "", tr("Hent historiens Twine-HTML eller Twee-kilde hos udgiveren. Kontrollér licensen før genudgivelse.", "Get the story’s Twine HTML or Twee source from the publisher. Check its license before republishing."), panel);
    var file = owner.el("input", "fs-file-input", null, panel);
    file.type = "file";
    file.accept = ".html,.htm,.twee,.tw";
    var local = owner.button(panel, tr("Vælg historiefil", "Choose story file"), function() {
      file.click();
    }, "fs-secondary");
    var feedback = owner.el("p", "fs-library-import-feedback", "", panel);
    feedback.setAttribute("role", "status");
    file.addEventListener("change", async function() {
      var chosen = file.files && file.files[0];
      if(!chosen || destroyed) return;
      local.disabled = true;
      feedback.textContent = tr("Læser historien…", "Reading the story…");
      var imported = await owner.importStory(chosen, entry);
      file.value = "";
      local.disabled = false;
      if(!imported && !destroyed) feedback.textContent = owner._error || "";
    });
    var form = owner.el("form", "fs-library-import-url", null, panel);
    var label = owner.el("label", "fs-field", null, form);
    owner.el("span", "fs-label", tr("Direkte link til historiefilen", "Direct story-file URL"), label);
    var url = owner.el("input", "fs-input", null, label);
    url.type = "url";
    url.required = true;
    url.placeholder = "https://…";
    var submit = owner.el("button", "fs-button fs-secondary", tr("Hent og importér", "Fetch and import"), form);
    submit.type = "submit";
    form.addEventListener("submit", async function(event) {
      event.preventDefault();
      if(destroyed || submit.disabled) return;
      submit.disabled = true;
      feedback.textContent = tr("Henter historien…", "Fetching the story…");
      var imported = await owner.importLibraryUrl(url.value.trim(), entry);
      submit.disabled = false;
      if(!imported && !destroyed) feedback.textContent = owner._error || "";
    });
  }
  var intro = owner.el("div", "fs-library-intro", null, root);
  var introCopy = owner.el("div", "fs-library-intro-copy", null, intro);
  owner.el("h2", "", tr("Historiebibliotek", "Story library"), introCopy);
  owner.el("p", "fs-library-lead", tr("Find en historie, læs originalen, og gem den til senere. Importér et gennemgået eksempel direkte, eller brug en historiefil fra udgiveren.", "Find a story, read the original, and save it for later. Import a reviewed example directly or use a story file from its publisher."), introCopy);
  var demo = catalog.entries.find(function(entry) { return entry.id === "example:quack"; });
  if(demo) {
    var exampleButton = owner.button(intro, tr("Prøv et eksempel", "Try an example"), function() {
      runExample(exampleButton, demo, "play");
    }, "fs-secondary fs-library-example-button");
  }

  var views = owner.el("nav", "fs-library-views", null, root);
  views.setAttribute("aria-label", tr("Bibliotekets visninger", "Library views"));
  var allButton = owner.button(views, tr("Udforsk", "Explore"), function() {
    state.savedOnly = false;
    state.page = 1;
    renderResults(false);
  }, "fs-library-view");
  var savedButton = owner.button(views, "", function() {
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
    {value:"en", label:tr("Engelsk", "English")},
    {value:"fr", label:tr("Fransk", "French")}
  ], state.language, function(value) { state.language = value; state.page = 1; renderResults(false); });
  var formatSelect = owner.select(form, tr("Format", "Format"), [
    {value:"", label:tr("Alle formater", "All formats")},
    {value:"chapbook", label:"Chapbook"},
    {value:"harlowe", label:"Harlowe"},
    {value:"sugarcube", label:"SugarCube"}
  ], state.format, function(value) { state.format = value; state.page = 1; renderResults(false); });
  owner.select(form, tr("Sortering", "Sort"), [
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
    var card = owner.el("article", "fs-library-card" + (entry.source === "example" ? " fs-library-example" : ""), null, results);
    var eyebrow = owner.el("div", "fs-library-card-top", null, card);
    owner.el("span", "fs-library-source", entry.example ? tr("Klar til import", "Ready to import") : entry.source === "example" ? tr("Kilde med licens", "Licensed source") : "IFDB", eyebrow);
    if(entry.published) owner.el("span", "fs-library-year", String(entry.published).slice(0, 4), eyebrow);
    owner.el("h3", "fs-library-title", entry.title, card);
    owner.el("p", "fs-library-author", entry.author || tr("Forfatter ikke oplyst", "Author not listed"), card);
    var details = owner.el("p", "fs-library-details", null, card);
    var detailParts = [entry.system || "Twine"];
    if(entry.language) detailParts.push(entry.language);
    if(entry.minutes) detailParts.push(entry.minutes + " min");
    details.textContent = detailParts.join(" · ");
    if(typeof entry.rating === "number" && entry.ratingCount) {
      owner.el("p", "fs-library-rating", entry.rating.toFixed(1) + "/5 · " + entry.ratingCount + " " + tr("bedømmelser", "ratings"), card);
    }
    if(entry.license) {
      var license = owner.el("p", "fs-library-rights", null, card);
      if(!link(license, entry.license, entry.licenseUrl)) license.textContent = entry.license;
    }
    if(entry.rights === "noncommercial") owner.el("p", "fs-library-adaptation", tr("Kun ikke-kommercielt. Del bearbejdelser under samme licens og kreditér ophavspersonen.", "Noncommercial use only. Credit the author and share adaptations under the same license."), card);
    if(entry.rights === "same-license") owner.el("p", "fs-library-adaptation", tr("Kreditér kilden og del bearbejdelser under samme licens.", "Credit the source and share adaptations under the same license."), card);
    if(entry.adaptation === "chapbook") owner.el("p", "fs-library-adaptation", tr("Øveeksempel tilpasset Chapbook 2.3.1.", "Practice example adapted for Chapbook 2.3.1."), card);
    if(entry.adaptation === "itch") owner.el("p", "fs-library-adaptation", tr("Twister-kopi med original afspiller. itch.io’s afspillerside følger særskilt via læselinket.", "Twister copy with the original engine. Read the itch.io edition via the original link."), card);
    if(entry.adaptation === "text" || entry.example === "couloirs") owner.el("p", "fs-library-adaptation", tr("Tekstudgave uden originalens eksterne foto.", "Text edition without the original external photograph."), card);
    var actions = owner.el("div", "fs-library-card-actions", null, card);
    link(actions, entry.source === "ifdb" ? tr("Åbn på IFDB", "Open on IFDB") : tr("Læs originalen", "Read the original"), entry.url);
    link(actions, tr("Se kilde", "View source"), entry.sourceUrl);
    if(entry.ifdbId) link(actions, "IFDB", "https://ifdb.org/viewgame?id=" + encodeURIComponent(entry.ifdbId.slice(5)));
    if(entry.source === "example" && /^twister-[a-z0-9-]+$/.test(entry.edition || "")) {
      link(actions, tr("Åbn eksempelwiki", "Open example wiki"), "https://forge.xn--mns-ula.dk/demo/?edition=" + encodeURIComponent(entry.edition) + "&lang=" + tr("da", "en"));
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
    updateSaveButton(saveButton, savedIds.has(entry.id));
    cardBindings.push({id:entry.id, button:saveButton});
    if(entry.example && (owner.wiki.getTiddler(library.BASE + "library/files/" + entry.example) ||
        owner.wiki.getTiddler(library.BASE + "library/examples/" + entry.example))) {
      var copyButton = owner.button(actions, tr("Importér en kopi", "Import a copy"), function() {
        runExample(copyButton, entry);
      }, "fs-secondary fs-library-import-button");
    } else {
      fileImport(actions, entry);
    }
  }
  function updateSaveButton(button, saved) {
    button.textContent = saved ? tr("Gemt", "Saved") : tr("Gem i mit bibliotek", "Save to my library");
    button.setAttribute("aria-pressed", String(saved));
    button.title = saved ? tr("Fjern bogmærke fra mit bibliotek", "Remove bookmark from my library") : tr("Gem i mit bibliotek", "Save to my library");
  }
  function updateViews(savedCount) {
    allButton.setAttribute("aria-pressed", String(!state.savedOnly));
    savedButton.setAttribute("aria-pressed", String(state.savedOnly));
    savedButton.textContent = tr("Mit bibliotek", "My library") + " (" + savedCount + ")";
  }
  function pageData() {
    var saved = library.listSaved(owner.wiki);
    var savedIds = new Set(saved.map(function(entry) { return entry.id; }));
    var entries = catalog.entries.slice();
    var knownIds = new Set(entries.map(function(entry) { return entry.id; }));
    saved.forEach(function(entry) { if(!knownIds.has(entry.id)) { entries.push(entry); knownIds.add(entry.id); } });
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
          searchInput.value = ""; sourceSelect.value = "all"; languageSelect.value = ""; formatSelect.value = "";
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
