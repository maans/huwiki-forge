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
  var state = owner._libraryState || {query:"", source:"all", savedOnly:false, sort:"title", page:1};
  owner._libraryState = state;
  var destroyed = false, importPanel = null, importTrigger = null;
  var cardBindings = [], renderedPageKey = "", pendingSavedRefresh = false;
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
  function closeImport(restoreFocus) {
    var trigger = importTrigger;
    if(importPanel && importPanel.parentNode) importPanel.parentNode.removeChild(importPanel);
    if(trigger) trigger.setAttribute("aria-expanded", "false");
    importPanel = null;
    importTrigger = null;
    if(restoreFocus && pendingSavedRefresh && !destroyed) refreshBookmarks();
    if(restoreFocus && !destroyed) {
      if(trigger && trigger.isConnected) trigger.focus();
      else focusSummary();
    }
  }
  function openImport(entry, card, trigger) {
    if(importTrigger === trigger) { closeImport(true); return; }
    closeImport(false);
    importTrigger = trigger;
    trigger.setAttribute("aria-expanded", "true");
    var panel = owner.el("div", "fs-library-import", null, card);
    importPanel = panel;
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", tr("Import af ", "Import ") + entry.title);
    var heading = owner.el("h4", "", tr("Importér din kopi", "Import your copy"), panel);
    heading.tabIndex = -1;
    owner.el("p", "", tr("Hent en HTML- eller Twee-fil fra udgiveren, og vælg den her. Kilde og forfatter gemmes sammen med kopien.", "Download an HTML or Twee file from the author, then select it here. The source and author are saved with your copy."), panel);
    var fileLabel = owner.el("label", "fs-field", null, panel);
    owner.el("span", "fs-label", tr("Vælg den hentede fil", "Select the downloaded file"), fileLabel);
    var fileInput = owner.el("input", "fs-input fs-library-file", null, fileLabel);
    fileInput.type = "file";
    fileInput.accept = ".html,.htm,.twee,.tw,.json";
    fileInput.addEventListener("change", async function() {
      var file = fileInput.files && fileInput.files[0];
      if(!file || destroyed) return;
      fileInput.disabled = true;
      try { await owner.importStory(file, entry); }
      catch(error) { if(!destroyed) errorMessage(error); }
      finally {
        if(!destroyed && fileInput.isConnected) { fileInput.disabled = false; fileInput.value = ""; }
      }
    });
    var urlForm = owner.el("form", "fs-library-url-form", null, panel);
    var urlLabel = owner.el("label", "fs-field", null, urlForm);
    owner.el("span", "fs-label", tr("Direkte link til HTML- eller Twee-fil", "Direct link to an HTML or Twee file"), urlLabel);
    var urlInput = owner.el("input", "fs-input", null, urlLabel);
    urlInput.type = "url";
    urlInput.required = true;
    urlInput.placeholder = "https://…";
    urlInput.autocomplete = "url";
    urlInput.spellcheck = false;
    var fetchButton = owner.el("button", "fs-button fs-secondary", tr("Hent og importér", "Fetch and import"), urlForm);
    fetchButton.type = "submit";
    urlForm.addEventListener("submit", async function(event) {
      event.preventDefault();
      if(destroyed || fetchButton.disabled) return;
      fetchButton.disabled = true;
      fetchButton.textContent = tr("Henter…", "Fetching…");
      try { await owner.importStoryUrl(urlInput.value.trim(), entry); }
      catch(error) { if(!destroyed) errorMessage(error); }
      finally {
        if(!destroyed && fetchButton.isConnected) {
          fetchButton.disabled = false;
          fetchButton.textContent = tr("Hent og importér", "Fetch and import");
        }
      }
    });
    owner.el("p", "fs-library-fine", tr("Nogle udgivere kræver, at du henter filen selv. Katalogposten giver ikke i sig selv tilladelse til videreudgivelse.", "Some publishers require you to download the file yourself. A catalog listing does not itself grant permission to republish."), panel);
    owner.button(panel, tr("Luk import", "Close import"), function() { closeImport(true); }, "fs-quiet");
    heading.focus();
  }

  var intro = owner.el("div", "fs-library-intro", null, root);
  var introCopy = owner.el("div", "fs-library-intro-copy", null, intro);
  owner.el("h2", "", tr("Historiebibliotek", "Story library"), introCopy);
  owner.el("p", "fs-library-lead", tr("Find en historie, læs originalen, og gem den til senere. Importér en kopi, når du vil arbejde videre med den.", "Find a story, read the original, and save it for later. Import a copy when you want to work with it."), introCopy);
  var exampleButton = owner.button(intro, tr("Prøv et eksempel", "Try an example"), function() {
    state.source = "example";
    state.savedOnly = false;
    state.query = "";
    state.page = 1;
    searchInput.value = "";
    sourceSelect.value = "example";
    renderResults(true);
  }, "fs-secondary fs-library-example-button");
  exampleButton.setAttribute("aria-label", tr("Vis eksempler, der kan importeres direkte", "Show examples ready for direct import"));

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
    {value:"ifdb", label:"IFDB"},
    {value:"example", label:tr("Eksempler til import", "Import examples")}
  ], state.source, function(value) { state.source = value; state.page = 1; renderResults(false); });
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
    owner.el("span", "fs-library-source", entry.source === "example" ? tr("KLAR TIL IMPORT", "READY TO IMPORT") : "IFDB", eyebrow);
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
    if(entry.license) owner.el("p", "fs-library-rights", entry.license, card);
    if(entry.adaptation === "text" || entry.example === "couloirs") owner.el("p", "fs-library-adaptation", tr("Tekstudgave uden originalens eksterne foto.", "Text edition without the original external photograph."), card);
    var actions = owner.el("div", "fs-library-card-actions", null, card);
    link(actions, entry.source === "ifdb" ? tr("Åbn på IFDB", "Open on IFDB") : tr("Læs originalen", "Read the original"), entry.url);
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
    var copyButton = owner.button(actions, tr("Importér en kopi", "Import a copy"), function() {
      if(entry.example) {
        copyButton.disabled = true;
        Promise.resolve().then(function() { if(!destroyed) return owner.importLibraryExample(entry); }).catch(function(error) {
          if(!destroyed) errorMessage(error);
        }).finally(function() { if(!destroyed && copyButton.isConnected) copyButton.disabled = false; });
      } else openImport(entry, card, copyButton);
    }, "fs-secondary fs-library-import-button");
    if(!entry.example) copyButton.setAttribute("aria-expanded", "false");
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
        // A bookmark changed in another open widget. Keep an active file/URL
        // form intact; reconcile the list when its import panel is closed.
        if(importPanel && importPanel.isConnected) pendingSavedRefresh = true;
        else {
          var focused = owner.document.activeElement, hadResultFocus = focused && results.contains(focused);
          renderResults(false);
          if(hadResultFocus && !focused.isConnected) focusSummary();
        }
      } else pendingSavedRefresh = false;
    } catch(error) { errorMessage(error); }
  }
  function renderResults(moveFocus) {
    if(destroyed) return;
    closeImport(false);
    pendingSavedRefresh = false;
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
          state.query = ""; state.source = "all"; state.page = 1;
          if(state.savedOnly && !saved.length) state.savedOnly = false;
          searchInput.value = ""; sourceSelect.value = "all";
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
  var cleanup = function() {
    destroyed = true;
    closeImport(false);
  };
  cleanup.refresh = refreshBookmarks;
  return cleanup;
};
