/*\
title: $:/plugins/huwiki/story-studio/editor.js
type: application/javascript
module-type: widget
\*/
"use strict";

var Widget = require("$:/core/modules/widgets/widget.js").widget;
var model = require("$:/plugins/huwiki/story-studio/model.js");
var interop = require("$:/plugins/huwiki/story-studio/interop.js");
var publisher = require("$:/plugins/huwiki/story-studio/publisher.js");
var preview = require("$:/plugins/huwiki/story-studio/preview.js");
var library = require("$:/plugins/huwiki/story-studio/library.js");
var libraryUi = require("$:/plugins/huwiki/story-studio/library-ui.js");

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function uid() {
  if(typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "s-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
}
function own(object, key) { return Object.prototype.hasOwnProperty.call(object, key); }
function safeFilename(name) { return String(name || "story").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").slice(0, 100); }

function StoryStudio(parseTreeNode, options) {
  this.initialise(parseTreeNode, options);
  this.tab = "write";
  this.sceneId = "";
  this.project = null;
  this.storyTitle = "";
  this._savedSignature = "";
  this._dirty = false;
  this._error = "";
  this._notice = "";
  this._newStory = false;
  this._confirmDelete = "";
  this._externalPending = false;
  this._graph = null;
  this._graphTimer = null;
  this._libraryCleanup = null;
  this._importSerial = 0;
}
StoryStudio.prototype = new Widget();

StoryStudio.prototype.da = function() {
  return this.wiki.getTiddlerText("$:/language", "$:/languages/en-GB").indexOf("$:/languages/da") === 0;
};
StoryStudio.prototype.tr = function(da, en) { return this.da() ? da : en; };
StoryStudio.prototype.el = function(tag, cls, text, parent) {
  var node = this.document.createElement(tag);
  if(cls) node.className = cls;
  if(text !== undefined && text !== null) node.textContent = String(text);
  if(parent) parent.appendChild(node);
  return node;
};
StoryStudio.prototype.button = function(parent, label, action, cls, title) {
  var node = this.el("button", "fs-button " + (cls || ""), label, parent);
  node.type = "button";
  if(title) node.title = title;
  node.addEventListener("click", action);
  return node;
};
StoryStudio.prototype.field = function(parent, label, value, update, options) {
  options = options || {};
  var self = this;
  var wrapper = this.el("label", "fs-field " + (options.className || ""), null, parent);
  this.el("span", "fs-label", label, wrapper);
  var input = this.el(options.multiline ? "textarea" : "input", "fs-input", null, wrapper);
  if(!options.multiline) input.type = options.type || "text";
  input.value = value === undefined || value === null ? "" : String(value);
  if(options.rows) input.rows = options.rows;
  if(options.placeholder) input.placeholder = options.placeholder;
  if(options.name) input.name = options.name;
  if(options.maxLength) input.maxLength = options.maxLength;
  if(options.spellcheck !== undefined) input.spellcheck = options.spellcheck;
  input.addEventListener("input", function() {
    update(input.value, input);
    self.markDirty();
  });
  input.addEventListener("change", function() { self.commit(); });
  return input;
};
StoryStudio.prototype.select = function(parent, label, values, current, onChange, cls) {
  var wrapper = this.el("label", "fs-field " + (cls || ""), null, parent);
  if(label) this.el("span", "fs-label", label, wrapper);
  var select = this.el("select", "fs-select", null, wrapper);
  values.forEach(function(value) {
    var option = select.ownerDocument.createElement("option");
    option.value = value.value;
    option.textContent = value.label;
    if(value.disabled) option.disabled = true;
    select.appendChild(option);
  });
  select.value = current === undefined || current === null ? "" : String(current);
  select.addEventListener("change", function() { onChange(select.value); });
  return select;
};
StoryStudio.prototype.checkbox = function(parent, label, checked, onChange) {
  var wrapper = this.el("label", "fs-check", null, parent);
  var input = this.el("input", "", null, wrapper);
  input.type = "checkbox";
  input.checked = !!checked;
  this.el("span", "", label, wrapper);
  input.addEventListener("change", function() { onChange(input.checked); });
  return input;
};
StoryStudio.prototype.heading = function(parent, title, description) {
  var heading = this.el("div", "fs-section-heading", null, parent);
  this.el("h2", "", title, heading);
  if(description) this.el("p", "fs-muted", description, heading);
  return heading;
};
StoryStudio.prototype.alert = function(message) {
  this._error = String(message && message.message || message);
  this._notice = "";
  this.updateStatus();
};
StoryStudio.prototype.markDirty = function() {
  this._dirty = true;
  if(this._status) this._status.textContent = this.tr("Ændringer i gang…", "Editing…");
};
StoryStudio.prototype.updateStatus = function() {
  if(this._status) this._status.textContent = this._dirty ? this.tr("Ændringer i gang…", "Editing…") : this.tr("Ændringer gemt i wikien", "Changes saved in the wiki");
  if(this._messages) {
    this._messages.textContent = "";
    if(this._error) {
      var error = this.el("div", "fs-message fs-error", this._error, this._messages);
      error.setAttribute("role", "alert");
    }
    if(this._notice) {
      var notice = this.el("div", "fs-message fs-notice", this._notice, this._messages);
      notice.setAttribute("role", "status");
    }
    if(this._externalPending) {
      var self = this;
      var conflict = this.el("div", "fs-message fs-error", this.tr("Historien er ændret et andet sted i wikien. Hent den seneste udgave, før du fortsætter.", "The story changed elsewhere in the wiki. Load the latest version before continuing."), this._messages);
      this.button(conflict, this.tr("Hent seneste udgave", "Load latest version"), function() {
        self._dirty = false;
        self._externalPending = false;
        self.loadProject(self.storyTitle);
        self.renderUi();
      });
    }
  }
};
StoryStudio.prototype.readProject = function(title) {
  return model.fromWiki(this.wiki, title);
};
StoryStudio.prototype.loadProject = function(title) {
  try {
    var project = this.readProject(title);
    if(!project) throw new Error(this.tr("Historien kunne ikke åbnes.", "The story could not be opened."));
    this.project = clone(project);
    this.storyTitle = title;
    this._savedSignature = JSON.stringify(project);
    this._dirty = false;
    this._externalPending = false;
    if(!project.passages.some(function(p) { return p.id === this.sceneId; }, this)) this.sceneId = project.start || (project.passages[0] && project.passages[0].id) || "";
    this._confirmDelete = "";
    return true;
  } catch(error) { this.alert(error); return false; }
};
StoryStudio.prototype.commit = function() {
  if(!this.project) return true;
  if(this._externalPending) return false;
  if(!this._dirty) return true;
  try {
    // A save shortcut can arrive before TiddlyWiki delivers its queued refresh.
    // Compare the stored project now, before replacing another editor's work.
    if(this.storyTitle && JSON.stringify(this.readProject(this.storyTitle)) !== this._savedSignature) {
      this._externalPending = true;
      this.updateStatus();
      return false;
    }
    model.saveProject(this.wiki, this.project);
    var rows = model.listStories(this.wiki);
    var row = rows.find(function(item) { return item.id === this.project.id; }, this);
    if(row) this.storyTitle = row.title;
    var stored = this.storyTitle && this.readProject(this.storyTitle);
    this._savedSignature = JSON.stringify(stored || this.project);
    this._dirty = false;
    this.updateStatus();
    return true;
  } catch(error) { this.alert(error); return false; }
};
StoryStudio.prototype.commitFocusedField = function() {
  // A focused field has not necessarily emitted change (notably scene names).
  // Flush it without replacing the input while a save or import is completing.
  var focused = this.document.activeElement, saved = false;
  this._flushingSaveShortcut = true;
  try {
    if(focused && this.root.contains(focused) && /^(INPUT|TEXTAREA)$/.test(focused.tagName) && !focused.readOnly && !/^(checkbox|radio|file)$/.test(focused.type)) {
      var change = this.document.createEvent("HTMLEvents");
      change.initEvent("change", true, false);
      focused.dispatchEvent(change);
    }
    saved = this.commit();
  } finally { this._flushingSaveShortcut = false; }
  return saved;
};
StoryStudio.prototype.handleSaveKeydown = function(event) {
  var keyboard = $tw.keyboardManager;
  if(event.defaultPrevented || !keyboard || !keyboard.checkKeyDescriptors(event, keyboard.parseKeyDescriptors("((save-wiki))", {wiki:this.wiki}))) return;
  // Run only inside this workspace, before the ordinary core keyboard handler.
  var saved = this.commitFocusedField();
  if(!saved) {
    event.preventDefault();
    event.stopPropagation();
  }
};
StoryStudio.prototype.mutate = function(action, redraw) {
  if(!this.commit()) return;
  try {
    action();
    this.markDirty();
    if(!this.commit()) return;
    this._error = "";
    if(redraw !== false) this.renderUi();
  } catch(error) { this.alert(error); }
};
StoryStudio.prototype.currentScene = function() {
  return this.project && this.project.passages.find(function(p) { return p.id === this.sceneId; }, this);
};
StoryStudio.prototype.go = function(tab, sceneId) {
  if(!this.commit()) return;
  this.tab = tab;
  this._newStory = false;
  if(sceneId) this.sceneId = sceneId;
  this._confirmDelete = "";
  this._error = "";
  this.renderUi();
};

StoryStudio.prototype.render = function(parent, nextSibling) {
  this.parentDomNode = parent;
  this.computeAttributes();
  this.execute();
  var root = this.el("div", "forge-story-studio");
  parent.insertBefore(root, nextSibling);
  this.domNodes.push(root);
  this.root = root;
  if(this.getAttribute("home", "") === "yes" && !this.getAttribute("story", "")) this.tab = "home";
  if(this.getAttribute("library", "") === "yes") this.tab = "library";
  if(!$tw.browser) {
    root.textContent = "Twister";
    return;
  }
  root.addEventListener("keydown", this.handleSaveKeydown.bind(this), true);
  var rows = model.listStories(this.wiki);
  var requested = this.getAttribute("story", "");
  var row = rows.find(function(item) { return item.title === requested || item.id === requested; });
  if(!row && !this.project) {
    var language = this.da() ? "da" : "en", wiki = this.wiki;
    row = rows.find(function(item) {
      try { return model.fromWiki(wiki, item.title).language === language; }
      catch(error) { return false; }
    });
  }
  row = row || rows[0];
  if(row && !this.project) this.loadProject(row.title);
  this.renderUi();
};
StoryStudio.prototype.execute = function() {};
StoryStudio.prototype.destroyGraph = function() {
  if(this._graphTimer) { clearTimeout(this._graphTimer); this._graphTimer = null; }
  if(this._graph) { this._graph.destroy(); this._graph = null; }
};
StoryStudio.prototype.renderUi = function() {
  if(!this.root) return;
  this.closeReaderPreview();
  if(this._playFullscreenCleanup) { this._playFullscreenCleanup(); this._playFullscreenCleanup = null; }
  this.destroyGraph();
  if(this._libraryCleanup) { this._libraryCleanup(); this._libraryCleanup = null; }
  this._status = null;
  this.root.textContent = "";
  var self = this;
  var header = this.el("header", "fs-header", null, this.root);
  var brand = this.el("div", "fs-brand", null, header);
  this.el("span", "fs-eyebrow", "TIDDLYWIKI FORGE", brand);
  this.el("h1", "", "Twister", brand);
  this.el("p", "fs-lead", this.tr("Skriv historien. Lad læseren vælge vejen.", "Write the story. Let the reader choose the way."), brand);
  var tools = this.el("div", "fs-header-tools", null, header);
  this.button(tools, this.tr("Start", "Home"), function() { self._newStory = false; self.go("home"); }, "fs-quiet");
  var more = this.el("details", "fs-more-options", null, tools);
  this.el("summary", "", this.tr("Flere muligheder", "More options"), more);
  var menu = this.el("div", "fs-more-menu", null, more);
  this.button(menu, this.tr("Bibliotek", "Library"), function() { self.go("library"); }, "fs-secondary");
  this.button(menu, this.tr("Ny historie", "New story"), function() {
    if(!self.commitFocusedField()) return;
    self._newStory = true;
    self.tab = "home";
    self.renderUi();
  }, "fs-secondary");
  this.button(menu, this.tr("Importér", "Import"), function() { self.importFile.click(); }, "fs-secondary");
  if(this.project) this.button(menu, this.tr("Historieindstillinger", "Story settings"), function() { self.go("settings"); }, "fs-secondary");
  this.button(menu, this.tr("Gem wiki", "Save wiki"), function() { self.saveWiki(); }, "fs-secondary");
  this.importFile = this.el("input", "fs-file-input", null, tools);
  this.importFile.type = "file";
  this.importFile.accept = ".twee,.tw,.html,.htm,.json";
  this.importFile.setAttribute("aria-label", this.tr("Importér historie", "Import story"));
  this.importFile.addEventListener("change", function() {
    var file = self.importFile.files && self.importFile.files[0];
    if(file) self.importStory(file);
    self.importFile.value = "";
  });
  this._messages = this.el("div", "fs-messages", null, this.root);
  if(this._newStory || (!this.project && this.tab !== "library" && this.tab !== "home")) this.renderNewStory(this.root);
  if(this.tab === "home") {
    if(!this._newStory) this.renderHome(this.root);
    this.updateStatus();
    return;
  }
  if(this.tab === "library") {
    var libraryPane = this.el("main", "fs-library-pane", null, this.root);
    this._libraryCleanup = libraryUi.render(this, libraryPane);
    this.updateStatus();
    return;
  }
  if(!this.project) {
    this.el("p", "fs-empty", this.tr("Begynd med en tom historie, eller importér en historie fra Twine eller Twister.", "Start an empty story, or import a story from Twine or Twister."), this.root);
    this.updateStatus();
    return;
  }
  var writing = this.tab === "write" || this.tab === "map" || this.tab === "settings";
  var workspace = this.el("div", "fs-workspace" + (writing ? "" : " fs-workspace-wide"), null, this.root);
  if(writing) {
    var sidebar = this.el("aside", "fs-sidebar", null, workspace);
    this.renderSidebar(sidebar);
  }
  var main = this.el("main", "fs-main", null, workspace);
  var tabs = this.el("nav", "fs-tabs", null, main);
  tabs.setAttribute("aria-label", this.tr("Historiens værktøjer", "Story tools"));
  [["write","Skriv","Write"],["play","Prøv","Try"],["publish","Del","Share"]].forEach(function(tab) {
    var active = self.tab === tab[0] || tab[0] === "write" && (self.tab === "map" || self.tab === "settings");
    var b = self.button(tabs, self.tr(tab[1], tab[2]), function() { self.go(tab[0]); }, "fs-tab" + (active ? " fs-active" : ""));
    if(active) b.setAttribute("aria-current", "page");
  });
  var pane = this.el("div", "fs-pane fs-pane-" + this.tab, null, main);
  if(this.tab === "write" || this.tab === "map" || this.tab === "settings") {
    var views = this.el("nav", "fs-write-views", null, pane);
    views.setAttribute("aria-label", this.tr("Visning i skriveområdet", "Writing view"));
    this.button(views, this.tr("Scenetekst", "Scene text"), function() { self.go("write"); }, "fs-quiet").setAttribute("aria-pressed", String(this.tab === "write"));
    this.button(views, this.tr("Historiekort", "Story map"), function() { self.go("map"); }, "fs-quiet").setAttribute("aria-pressed", String(this.tab === "map"));
  }
  if(this.tab === "map") this.renderMap(pane);
  else if(this.tab === "play") this.renderPlay(pane);
  else if(this.tab === "publish") this.renderPublish(pane);
  else if(this.tab === "settings") this.renderSettings(pane);
  else this.renderScene(pane);
  var footer = this.el("footer", "fs-footer", null, this.root);
  this._status = this.el("span", "fs-save-status", "", footer);
  this.el("span", "fs-muted", this.tr("Gem dit arbejde via Flere muligheder · Gem wiki.", "Keep your work with More options · Save wiki."), footer);
  this.updateStatus();
};
StoryStudio.prototype.saveWiki = function() {
  if(!this.commitFocusedField()) return;
  this.dispatchEvent({type:"tm-save-wiki", param:"$:/core/save/all", event:undefined});
  this._notice = this.tr("Gem den hentede HTML-fil for at beholde din redigerbare wiki.", "Keep the downloaded HTML file to preserve your editable wiki.");
  this.updateStatus();
};
StoryStudio.prototype.renderHome = function(parent) {
  var self = this, home = this.el("main", "fs-home", null, parent);
  this.heading(home, this.tr("Hvad vil du lave?", "What would you like to do?"), this.tr("Skriv en historie, hvor læseren bestemmer, hvad der sker.", "Write a story where the reader decides what happens next."));
  var cards = this.el("div", "fs-home-cards", null, home);
  var write = this.el("section", "fs-home-card", null, cards);
  this.el("h3", "", this.tr("Skriv en historie", "Write a story"), write);
  this.el("p", "", this.tr("Begynd med en scene. Tilføj de valg, læseren kan tage.", "Begin with a scene. Add the choices your reader can make."), write);
  this.button(write, this.tr("Skriv en historie", "Write a story"), function() { self._newStory = true; self.renderUi(); }, "fs-primary");
  var read = this.el("section", "fs-home-card", null, cards);
  this.el("h3", "", this.tr("Prøv en historie", "Try a story"), read);
  this.el("p", "", this.tr("Læs et kort eksempel med to valg, eller find en historie i biblioteket.", "Read a short example with two choices, or find a story in the library."), read);
  this.button(read, this.tr("Prøv en historie", "Try a story"), function() { self.previewIntroStory(); }, "fs-secondary");
  this.button(read, this.tr("Find historier i biblioteket", "Find stories in the library"), function() { self.go("library"); }, "fs-text-button");
  var classroom = this.el("button", "fs-classroom-entry", null, home);
  classroom.type = "button";
  this.el("span", "fs-classroom-entry-title", this.tr("Dilemmaer til klassen", "Classroom dilemmas"), classroom);
  this.el("span", "fs-classroom-entry-description", !libraryUi.hasEnglish(this.wiki) ? this.tr("Fjorten historier. Vælg sammen, og tal om det, valgene betyder.", "Fourteen stories in Danish. Choose together and discuss what your decisions mean.") : this.tr("Fjorten historier på dansk og engelsk. Vælg sammen, og tal om det, valgene betyder.", "Fourteen stories in Danish and English. Choose together and discuss what your decisions mean."), classroom);
  this.el("span", "fs-classroom-entry-arrow", "→", classroom).setAttribute("aria-hidden", "true");
  classroom.addEventListener("click", function() {
    if(!self.commitFocusedField()) return;
    self._libraryState = libraryUi.classroomState(self.da() ? "da" : "en");
    self.go("library");
  });
  var rows = model.listStories(this.wiki);
  if(rows.length) {
    var resume = this.el("section", "fs-resume", null, home);
    this.el("h3", "", this.tr("Skriv videre", "Continue writing"), resume);
    this.select(resume, this.tr("Din historie", "Your story"), rows.map(function(row) { return {value:row.title,label:row.name}; }), this.storyTitle, function(title) {
      if(self.commitFocusedField()) self.loadProject(title);
    });
    this.button(resume, this.tr("Fortsæt historien", "Continue story"), function() { self.go("write"); }, "fs-secondary");
  }
};
StoryStudio.prototype.previewIntroStory = function() {
  var self = this, project = model.introProject(this.da() ? "da" : "en");
  this.openReaderPreview({project:project, copy:function() {
    var serial = self.beginImport();
    if(serial) self.finishImport({project:project,warnings:[]}, null, serial);
  }});
};
StoryStudio.prototype.previewLibraryExample = function(entry) {
  try {
    var self = this, result = this.readLibraryExample(entry);
    this.openReaderPreview({project:result.project, copy:function() { self.importLibraryExample(entry); }});
  } catch(error) { this.alert(error); }
};
StoryStudio.prototype.renderNewStory = function(parent) {
  var self = this;
  var panel = this.el("form", "fs-new-story", null, parent);
  this.el("h2", "", this.tr("Begynd en ny historie", "Begin a new story"), panel);
  var row = this.el("div", "fs-inline", null, panel);
  var nameLabel = this.el("label", "fs-field fs-grow", null, row);
  this.el("span", "fs-label", this.tr("Historiens titel", "Story title"), nameLabel);
  var input = this.el("input", "fs-input", null, nameLabel);
  input.type = "text";
  input.required = true;
  input.placeholder = this.tr("Fx Døren til den anden verden", "For example: The door to another world");
  input.setAttribute("aria-label", this.tr("Ny histories titel", "New story title"));
  var submit = this.el("button", "fs-button fs-primary", this.tr("Opret historie", "Create story"), row);
  submit.type = "submit";
  this.button(row, this.tr("Annullér", "Cancel"), function() { self._newStory = false; self.renderUi(); }, "fs-quiet");
  panel.addEventListener("submit", function(event) {
    event.preventDefault();
    var title = input.value.trim();
    if(!title || !self.commit()) return;
    try {
      self.project = model.newProject(title, self.da() ? "da" : "en");
      if(!self.project.passages.length) {
        var first = model.newPassage(self.tr("Begyndelsen", "The beginning"));
        self.project.passages.push(first);
        self.project.start = first.id;
      }
      self.storyTitle = "";
      self.sceneId = self.project.start || self.project.passages[0].id;
      self._newStory = false;
      self._notice = self.tr("Din nye historie er klar. Skriv den første scene herunder.", "Your new story is ready. Write its first scene below.");
      self._error = "";
      self.tab = "write";
      self.markDirty();
      if(self.commit()) self.renderUi();
    } catch(error) { self.alert(error); }
  });
};
StoryStudio.prototype.renderSidebar = function(parent) {
  var self = this;
  var rows = model.listStories(this.wiki);
  this.select(parent, this.tr("Din historie", "Your story"), rows.map(function(row) { return {value:row.title,label:row.name}; }), this.storyTitle, function(title) {
    if(!self.commit()) return;
    if(self.loadProject(title)) { self.tab = "write"; self._notice = ""; self.renderUi(); }
  }, "fs-story-select");
  var info = this.el("div", "fs-story-summary", null, parent);
  this.el("strong", "", this.project.title, info);
  this.el("span", "fs-muted", this.project.passages.length + " " + this.tr("scener", "scenes"), info);
  if(this.project.mode === "twine") this.el("span", "fs-format-badge", (this.project.format || "Twine") + (this.project.formatVersion ? " " + this.project.formatVersion : ""), info);
  var listHeading = this.el("div", "fs-list-heading", null, parent);
  this.el("h2", "", this.tr("Scener", "Scenes"), listHeading);
  var list = this.el("div", "fs-scene-list", null, parent);
  this.project.passages.forEach(function(scene, index) {
    var button = self.el("button", "fs-scene-card" + (scene.id === self.sceneId ? " fs-selected" : ""), null, list);
    button.type = "button";
    if(scene.id === self.sceneId) button.setAttribute("aria-current", "true");
    var cap = self.el("span", "fs-scene-number", String(index + 1).padStart(2, "0"), button);
    cap.setAttribute("aria-hidden", "true");
    var body = self.el("span", "fs-scene-card-body", null, button);
    self.el("strong", "", scene.name, body);
    var detail = scene.id === self.project.start ? self.tr("Startscene", "Start passage") : scene.ending ? self.tr("Slutning", "Ending") : self.project.mode === "twine" ? self.tr("Twine-scene", "Twine passage") : (scene.choices || []).length + " " + self.tr("valg", "choices");
    self.el("small", "", detail, body);
    button.addEventListener("click", function() { self.go("write", scene.id); });
  });
  this.button(parent, this.tr("Tilføj scene", "Add scene"), function() { self.addScene(); }, "fs-add-scene");
  var hint = this.el("div", "fs-sidebar-note", null, parent);
  this.el("span", "fs-small-heading", this.tr("FRA IDÉ TIL HISTORIE", "FROM IDEA TO STORY"), hint);
  this.el("p", "", this.tr("Skriv en scene, forbind den med et valg, og prøv den vej, læseren skal gå.", "Write a scene, connect it with a choice, and try the path your reader will take."), hint);
};
StoryStudio.prototype.uniqueName = function(base) {
  var names = this.project.passages.map(function(p) { return p.name; });
  var name = base, index = 2;
  while(names.indexOf(name) !== -1) name = base + " " + index++;
  return name;
};
StoryStudio.prototype.addScene = function(position) {
  var self = this;
  this.mutate(function() {
    var scene = model.newPassage(self.uniqueName(self.tr("Ny scene", "New scene")));
    var current = self.currentScene();
    scene.x = position ? position.x : (current ? (Number(current.x) || 0) + 250 : 0);
    scene.y = position ? position.y : (self.project.passages.length % 3) * 150;
    self.project.passages.push(scene);
    if(!self.project.start) self.project.start = scene.id;
    self.sceneId = scene.id;
    self.tab = "write";
  });
};
StoryStudio.prototype.renderScene = function(parent) {
  var self = this, scene = this.currentScene();
  if(!scene) {
    this.heading(parent, this.tr("Din første scene", "Your first scene"), this.tr("Tilføj en scene for at begynde fortællingen.", "Add a scene to begin the story."));
    this.button(parent, this.tr("Tilføj scene", "Add scene"), function() { self.addScene(); }, "fs-primary");
    return;
  }
  var top = this.el("div", "fs-scene-top", null, parent);
  var titleLabel = this.el("label", "fs-field fs-grow", null, top);
  this.el("span", "fs-label", this.tr("Scenens navn", "Scene name"), titleLabel);
  var name = this.el("input", "fs-input fs-scene-name", null, titleLabel);
  name.type = "text";
  name.value = scene.name;
  if(this.project.mode === "twine") {
    name.readOnly = true;
    name.title = this.tr("Det oprindelige navn bevares, fordi Twine-makroer kan henvise til det.", "The original name is preserved because Twine macros may refer to it.");
  }
  name.addEventListener("change", function() {
    var candidate = name.value.trim();
    if(!candidate || self.project.passages.some(function(other) { return other.id !== scene.id && other.name === candidate; })) {
      name.value = scene.name;
      self.alert(self.tr("Giv scenen et navn, som ingen anden scene i historien bruger.", "Give the scene a name that no other scene in this story uses."));
      return;
    }
    // Imported stories may contain dynamic links and macro references. Keep the
    // original passage name until those references can be updated explicitly.
    if(self.project.mode === "twine" && candidate !== scene.name) {
      name.value = scene.name;
      self.alert(self.tr("Scenenavnet bruges af Twine-links og makroer. Bevar navnet her, og redigér sceneteksten frit.", "Twine links and macros use this passage name. Keep the name here and freely edit the passage text."));
      return;
    }
    self.mutate(function() { scene.name = candidate; }, !self._flushingSaveShortcut);
  });
  var state = this.el("div", "fs-scene-flags", null, top);
  this.checkbox(state, this.tr("Startscene", "Start passage"), this.project.start === scene.id, function(checked) {
    self.mutate(function() { self.project.start = checked ? scene.id : ""; });
  });
  if(this.project.mode !== "twine") this.checkbox(state, this.tr("Slutning", "Ending"), scene.ending, function(checked) {
    self.mutate(function() { scene.ending = checked; });
  });
  var isTwine = this.project.mode === "twine";
  this.field(parent, isTwine ? this.tr("Scenens kildetekst", "Passage source") : this.tr("Det, læseren ser", "What the reader sees"), scene.text, function(value) { scene.text = value; }, {
    multiline:true, rows:12, className:"fs-prose-field", name:"scene-text", spellcheck:!isTwine,
    placeholder:this.tr("Det er sent, da du opdager lyset i det tomme hus…", "It is late when you notice the light in the empty house…")
  });
  this.el("p", "fs-editor-tip", isTwine ? this.tr("Historien beholder sit Twine-format. Prøv og Del bruger den tilhørende afspiller, når formatet er understøttet.", "The story keeps its Twine format. Try and Share use its matching player when the format is supported.") : this.tr("Brug tomme linjer til afsnit, **fed**, *kursiv* og # til en overskrift. Tilføj læserens valgmuligheder nedenfor.", "Use blank lines for paragraphs, **bold**, *italic*, and # for a heading. Add the reader’s choices below."), parent);
  if(isTwine) {
    this.renderTwineLinks(parent, scene);
  } else {
    this.renderMedia(parent, scene);
    this.renderChoices(parent, scene);
  }
  var actions = this.el("div", "fs-scene-actions", null, parent);
  this.button(actions, this.tr("Prøv historien", "Play story"), function() { self.go("play"); }, "fs-secondary");
  if(this._confirmDelete === scene.id) {
    var confirm = this.el("div", "fs-delete-confirm", null, parent);
    this.el("p", "", this.tr("Slet scenen “", "Delete the scene “") + scene.name + this.tr("”? Valg, der peger på den, skal forbindes på ny.", "”? Choices pointing to it will need a new destination."), confirm);
    this.button(confirm, this.tr("Slet scenen", "Delete scene"), function() {
      self.mutate(function() {
        self.project.passages = self.project.passages.filter(function(p) { return p.id !== scene.id; });
        if(self.project.start === scene.id) self.project.start = "";
        self.sceneId = self.project.passages[0] && self.project.passages[0].id || "";
        self._confirmDelete = "";
      });
    }, "fs-danger");
    this.button(confirm, this.tr("Behold scenen", "Keep scene"), function() { self._confirmDelete = ""; self.renderUi(); }, "fs-quiet");
  } else this.button(actions, this.tr("Slet scene", "Delete scene"), function() { self._confirmDelete = scene.id; self.renderUi(); }, "fs-danger-link");
};
StoryStudio.prototype.renderTwineLinks = function(parent, scene) {
  var self = this;
  var links = model.extractLinks(scene.text);
  if(!links.length) return;
  var panel = this.el("section", "fs-link-summary", null, parent);
  this.el("h3", "", this.tr("Links i scenen", "Links in this passage"), panel);
  links.forEach(function(link) {
    var target = self.project.passages.find(function(p) { return p.name === link.target; });
    if(target) self.button(panel, link.label + " → " + link.target, function() { self.go("write", target.id); }, "fs-link-chip");
    else self.el("span", "fs-missing-link", link.label + " → " + link.target, panel);
  });
};
StoryStudio.prototype.renderMedia = function(parent, scene) {
  var self = this;
  var details = this.el("details", "fs-media", null, parent);
  if(scene.image || scene.source) details.open = true;
  this.el("summary", "", this.tr("Billede og indhold fra wikien", "Image and content from the wiki"), details);
  var body = this.el("div", "fs-details-body", null, details);
  var creation = this.el("div", "fs-media-tools", null, body);
  if(this.wiki.getTiddler("$:/plugins/huwiki/slideshow") || this.wiki.getTiddler("$:/plugins/hoelzro/slideshow")) {
    this.button(creation, this.tr("Lav en præsentation", "Create a presentation"), function() {
      if(self.commit()) self.dispatchEvent({type:"tm-huwiki-slideshow-open",param:"manual"});
    }, "fs-text-button");
  }
  if(this.wiki.getTiddler("$:/plugins/huwiki/musical") && this.wiki.getTiddler("Story · Animationer")) this.button(creation, this.tr("Lav en animation", "Create an animation"), function() {
    if(self.commit()) self.dispatchEvent({type:"tm-navigate",navigateTo:"Story · Animationer",navigateFromTitle:self.getVariable("currentTiddler"),navigateFromNode:self,navigateSuppressNavigation:false});
  }, "fs-text-button");
  if(scene.image) {
    var image = this.el("img", "fs-scene-image", null, body);
    image.src = scene.image;
    image.alt = scene.name;
    this.button(body, this.tr("Fjern billedet", "Remove image"), function() { self.mutate(function() { scene.image = ""; }); }, "fs-quiet");
  }
  var imageLabel = this.el("label", "fs-field", null, body);
  this.el("span", "fs-label", this.tr("Indlejr et billede", "Embed an image"), imageLabel);
  var input = this.el("input", "fs-input", null, imageLabel);
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/webp,image/gif";
  input.addEventListener("change", function() {
    var file = input.files && input.files[0];
    if(!file) return;
    if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { self.alert(self.tr("Vælg et PNG-, JPEG-, WebP- eller GIF-billede.", "Choose a PNG, JPEG, WebP, or GIF image.")); return; }
    var reader = new FileReader();
    reader.onload = function() { self.mutate(function() { scene.image = String(reader.result); }); };
    reader.onerror = function() { self.alert(self.tr("Billedet kunne ikke læses.", "The image could not be read.")); };
    reader.readAsDataURL(file);
  });
  var urlRow = this.el("div", "fs-inline fs-image-url-row", null, body);
  var urlLabel = this.el("label", "fs-field fs-grow", null, urlRow);
  this.el("span", "fs-label", this.tr("Indsæt billedlink", "Insert image link"), urlLabel);
  var imageUrl = this.el("input", "fs-input", null, urlLabel);
  imageUrl.type = "url";
  imageUrl.placeholder = "https://...";
  imageUrl.value = model.isRemoteImageUrl(scene.image) ? scene.image : "";
  var useLink = function() {
    var url = imageUrl.value.trim();
    if(!model.isRemoteImageUrl(url)) {
      self.alert(self.tr("Indsæt et direkte HTTPS-link til et billede.", "Enter a direct HTTPS link to an image."));
      return;
    }
    self.mutate(function() { scene.image = url; });
  };
  this.button(urlRow, this.tr("Brug billedlink", "Use image link"), useLink, "fs-secondary");
  imageUrl.addEventListener("keydown", function(event) {
    if(event.key === "Enter") { event.preventDefault(); useLink(); }
  });
  this.el("p", "fs-muted", this.tr("Kopiér billedets adresse, ikke linket til siden med billedet.", "Copy the image address, not the page containing the image."), body);
  var sources = [];
  try { if(publisher.listSources) sources = publisher.listSources(this.wiki); } catch(error) { this.alert(error); }
  if(publisher.listSources || scene.source) {
    var options = [{value:"",label:this.tr("Kun scenens egen tekst og billede", "Only this scene’s text and image")}];
    sources.forEach(function(source, i) { options.push({value:String(i),label:source.label || source.title}); });
    var selected = sources.findIndex(function(source) { return scene.source && source.title === scene.source.title && source.type === scene.source.type; });
    if(scene.source && selected === -1) options.push({value:"missing",label:scene.source.title + self.tr(" (kilden mangler)", " (source missing)")});
    var sourceSelect = this.select(body, this.tr("Indhold fra wikien", "Content from the wiki"), options, scene.source ? (selected < 0 ? "missing" : String(selected)) : "", function(value) {
      if(value === "missing") return;
      self.mutate(function() {
        if(value === "") { delete scene.source; delete scene.mediaHtml; }
        else { scene.source = {type:sources[Number(value)].type,title:sources[Number(value)].title}; delete scene.mediaHtml; }
      });
    });
    // A presentation can be created in its existing modal without navigating
    // away from this scene. Refresh choices as the source selector is opened.
    sourceSelect.addEventListener("focus", function() {
      try {
        if(!publisher.listSources) return;
        sources = publisher.listSources(self.wiki);
        sourceSelect.textContent = "";
        var empty = self.el("option", "", self.tr("Kun scenens egen tekst og billede", "Only this scene’s text and image"), sourceSelect);
        empty.value = "";
        var current = "";
        sources.forEach(function(source, i) {
          var option = self.el("option", "", source.label || source.title, sourceSelect);
          option.value = String(i);
          if(scene.source && source.title === scene.source.title && source.type === scene.source.type) current = String(i);
        });
        if(scene.source && current === "") {
          var missing = self.el("option", "", scene.source.title + self.tr(" (kilden mangler)", " (source missing)"), sourceSelect);
          missing.value = "missing"; current = "missing";
        }
        sourceSelect.value = current;
      } catch(error) { self.alert(error); }
    });
    if(scene.source) {
      this.button(body, this.tr("Åbn originalen", "Open original"), function() {
        if(!self.commit()) return;
        if(scene.source.type === "slideshow") self.dispatchEvent({type:"tm-huwiki-slideshow-open",param:scene.source.title});
        else self.dispatchEvent({type:"tm-navigate",navigateTo:scene.source.title,navigateFromTitle:self.getVariable("currentTiddler"),navigateFromNode:self,navigateSuppressNavigation:false});
      }, "fs-secondary");
      this.el("p", "fs-muted", this.tr("Prøv og Del henter den aktuelle udgave af indholdet fra wikien.", "Try and Share include the current version of this content from the wiki."), body);
    }
  }
};
StoryStudio.prototype.variableValueInput = function(parent, label, value, reference, update) {
  var self = this;
  if(typeof reference === "boolean") return this.select(parent, label, [{value:"true",label:this.tr("Ja", "Yes")},{value:"false",label:this.tr("Nej", "No")}], String(value === true || value === "true"), function(v) { update(v === "true"); self.markDirty(); self.commit(); });
  return this.field(parent, label, value, function(v) { update(typeof reference === "number" ? (v === "" ? 0 : Number(v)) : v); }, {type:typeof reference === "number" ? "number" : "text"});
};
StoryStudio.prototype.renderChoices = function(parent, scene) {
  var self = this;
  var section = this.el("section", "fs-choices", null, parent);
  var title = this.el("div", "fs-choice-heading", null, section);
  this.el("h3", "", this.tr("Hvad kan læseren vælge?", "What can the reader choose?"), title);
  this.button(title, this.tr("+ Tilføj valg", "+ Add choice"), function() {
    self.mutate(function() {
      scene.choices = scene.choices || [];
      scene.choices.push({id:uid(),label:"",target:"",condition:null,effects:[]});
      scene.ending = false;
    });
  }, "fs-secondary");
  if(!(scene.choices || []).length) this.el("p", "fs-muted", scene.ending ? this.tr("Dette er en slutning. Læseren kan begynde forfra eller gå tilbage.", "This is an ending. The reader can restart or go back.") : this.tr("Hvad skal læseren kunne vælge? Tilføj et valg, skriv fx ‘Åbn døren’, og vælg eller opret den næste scene. Er historien slut her, så markér Slutning ovenfor.", "What should the reader choose? Add a choice such as ‘Open the door’, then choose or create the next scene. If the story ends here, mark Ending above."), section);
  var vars = Object.keys(this.project.variables || {});
  (scene.choices || []).forEach(function(choice, index) {
    var card = self.el("div", "fs-choice", null, section);
    var row = self.el("div", "fs-inline fs-choice-main", null, card);
    self.field(row, self.tr("Valgets tekst", "Choice text"), choice.label, function(value) { choice.label = value; }, {className:"fs-grow",placeholder:self.tr("Fx Åbn døren", "For example: Open the door")});
    var values = [{value:"",label:self.tr("Vælg næste scene…", "Choose the next scene…")}].concat(self.project.passages.map(function(p) { return {value:p.id,label:p.name}; }));
    if(choice.target && !self.project.passages.some(function(p) { return p.id === choice.target; })) values.push({value:choice.target,label:self.tr("Målscenen mangler", "Destination is missing")});
    self.select(row, self.tr("Fører til", "Leads to"), values, choice.target, function(value) { self.mutate(function() { choice.target = value; }); }, "fs-grow");
    self.button(row, "×", function() { self.mutate(function() { scene.choices.splice(index, 1); }); }, "fs-icon-button", self.tr("Fjern valg", "Remove choice")).setAttribute("aria-label", self.tr("Fjern valg", "Remove choice") + " " + (index + 1));
    var controls = self.el("div", "fs-choice-controls", null, card);
    if(choice.target) self.button(controls, self.tr("Åbn næste scene", "Open next scene"), function() { self.go("write", choice.target); }, "fs-text-button");
    self.button(controls, self.tr("Opret ny scene til valget", "Create a scene for this choice"), function() {
      self.mutate(function() {
        var next = model.newPassage(self.uniqueName(choice.label.trim() || self.tr("Ny scene", "New scene")));
        next.x = (Number(scene.x) || 0) + 250;
        next.y = (Number(scene.y) || 0) + index * 160;
        self.project.passages.push(next);
        choice.target = next.id;
        if(!choice.label.trim()) choice.label = next.name;
      });
    }, "fs-text-button");
    var advanced = self.el("details", "fs-choice-rules", null, card);
    if(choice.condition || (choice.effects || []).length) advanced.open = true;
    self.el("summary", "", self.tr("Betingelse og konsekvens", "Condition and consequence"), advanced);
    var rules = self.el("div", "fs-details-body", null, advanced);
    if(!vars.length) {
      self.el("p", "fs-muted", self.tr("Opret en værdi som “noegle” eller “point” under Historie, hvis et valg skal afhænge af tidligere handlinger.", "Create a value such as “key” or “points” under Story if a choice should depend on earlier actions."), rules);
      self.button(rules, self.tr("Opret en værdi", "Create a value"), function() { self.go("settings"); }, "fs-text-button");
      return;
    }
    var when = self.el("div", "fs-rule-row", null, rules);
    self.select(when, self.tr("Vis valget når", "Show the choice when"), [{value:"",label:self.tr("Altid", "Always")}].concat(vars.map(function(v) { return {value:v,label:v}; })), choice.condition && choice.condition.variable || "", function(variable) {
      self.mutate(function() { choice.condition = variable ? {variable:variable,operator:"eq",value:self.project.variables[variable]} : null; });
    });
    if(choice.condition) {
      var condition = choice.condition;
      var numeric = typeof self.project.variables[condition.variable] === "number";
      var operators = [{value:"eq",label:self.tr("er", "is")},{value:"neq",label:self.tr("ikke er", "is not")}];
      if(numeric) operators = operators.concat([{value:"gt",label:">"},{value:"gte",label:"≥"},{value:"lt",label:"<"},{value:"lte",label:"≤"}]);
      self.select(when, self.tr("Sammenligning", "Comparison"), operators, condition.operator, function(value) { self.mutate(function() { condition.operator = value; }); });
      self.variableValueInput(when, self.tr("Værdi", "Value"), condition.value, self.project.variables[condition.variable], function(value) { condition.value = value; });
    }
    var effectHeading = self.el("div", "fs-choice-heading", null, rules);
    self.el("h4", "", self.tr("Når læseren vælger dette", "When the reader chooses this"), effectHeading);
    // Effects are data, not executable scripts. Each change can be inspected
    // and translated to a supported publication format.
    self.button(effectHeading, self.tr("+ Konsekvens", "+ Consequence"), function() {
      self.mutate(function() { choice.effects = choice.effects || []; choice.effects.push({variable:vars[0],operator:"set",value:self.project.variables[vars[0]]}); });
    }, "fs-text-button");
    (choice.effects || []).forEach(function(effect, effectIndex) {
      var effectRow = self.el("div", "fs-rule-row", null, rules);
      self.select(effectRow, self.tr("Værdi", "Value"), vars.map(function(v) { return {value:v,label:v}; }), effect.variable, function(variable) {
        self.mutate(function() { effect.variable = variable; effect.operator = "set"; effect.value = self.project.variables[variable]; });
      });
      var ops = [{value:"set",label:self.tr("Sæt til", "Set to")}];
      if(typeof self.project.variables[effect.variable] === "number") ops.push({value:"add",label:self.tr("Læg til", "Add")});
      self.select(effectRow, self.tr("Handling", "Action"), ops, effect.operator, function(value) { self.mutate(function() { effect.operator = value; }); });
      self.variableValueInput(effectRow, self.tr("Ny værdi / ændring", "New value / change"), effect.value, self.project.variables[effect.variable], function(value) { effect.value = value; });
      self.button(effectRow, "×", function() { self.mutate(function() { choice.effects.splice(effectIndex, 1); }); }, "fs-icon-button", self.tr("Fjern konsekvens", "Remove consequence")).setAttribute("aria-label", self.tr("Fjern konsekvens", "Remove consequence") + " " + (effectIndex + 1));
    });
  });
};

StoryStudio.prototype.renderMap = function(parent) {
  var self = this;
  this.heading(parent, this.tr("Se historiens veje", "See the story’s paths"), this.tr("Klik på en scene for at skrive. Træk kortene for at ordne dem. Dobbeltklik på et tomt sted for at tilføje en scene.", "Click a scene to write. Drag the cards to arrange them. Double-click empty space to add a scene."));
  var controls = this.el("div", "fs-map-controls", null, parent);
  this.button(controls, this.tr("Vis hele historien", "Fit the whole story"), function() { if(self._graph) self._graph.fit({animation:true}); }, "fs-secondary");
  this.button(controls, this.tr("Ordne kortene", "Arrange cards"), function() {
    self.mutate(function() {
      self.project.passages.forEach(function(p, i) { p.x = (i % 3) * 270; p.y = Math.floor(i / 3) * 170; });
    });
  }, "fs-quiet");
  var canvas = this.el("div", "fs-map-canvas", null, parent);
  canvas.setAttribute("aria-label", this.tr("Historiens scener og forbindelser", "Story scenes and connections"));
  var legend = this.el("div", "fs-map-legend", null, parent);
  this.el("span", "fs-legend-start", this.tr("Start", "Start"), legend);
  this.el("span", "fs-legend-end", this.tr("Slutning", "Ending"), legend);
  this.el("span", "", this.tr("Pil = læserens valg", "Arrow = reader’s choice"), legend);
  this._graphTimer = setTimeout(function() {
    self._graphTimer = null;
    if(!canvas.isConnected) return;
    try {
      var Vis = require("$:/plugins/flibbles/vis-network/vis.js");
      var project = self.project;
      var positions = Object.create(null);
      project.passages.forEach(function(p) { var key = String(p.x) + "," + String(p.y); positions[key] = (positions[key] || 0) + 1; });
      var nodes = project.passages.map(function(p, i) {
        var start = p.id === project.start;
        var pos = String(p.x) + "," + String(p.y);
        return {id:p.id,label:(start ? "▶  " : p.ending ? "●  " : "") + p.name,x:positions[pos] > 1 ? (i % 3) * 270 : Number(p.x) || 0,y:positions[pos] > 1 ? Math.floor(i / 3) * 170 : Number(p.y) || 0,
          color:{background:start ? "#e4f1e8" : p.ending ? "#f6eadb" : "#ffffff",border:start ? "#357f57" : p.ending ? "#b67c36" : "#798995",highlight:{background:"#f2ede4",border:"#995b32"}},borderWidth:start ? 2 : 1};
      });
      var edges = [];
      project.passages.forEach(function(p) {
        if(project.mode === "twine") {
          model.extractLinks(p.text).forEach(function(link, i) {
            var target = project.passages.find(function(other) { return other.name === link.target; });
            if(target) edges.push({id:p.id+":"+i,from:p.id,to:target.id,label:link.label.length > 38 ? link.label.slice(0,35)+"…" : link.label});
          });
        } else (p.choices || []).forEach(function(choice, i) {
          if(project.passages.some(function(other) { return other.id === choice.target; })) edges.push({id:choice.id || p.id+":"+i,from:p.id,to:choice.target,label:choice.label.length > 38 ? choice.label.slice(0,35)+"…" : choice.label,dashes:!!choice.condition});
        });
      });
      self._graph = new Vis.Network(canvas,{nodes:new Vis.DataSet(nodes),edges:new Vis.DataSet(edges)},{physics:false,layout:{randomSeed:7},nodes:{shape:"box",margin:16,widthConstraint:{maximum:190},font:{face:"system-ui",size:15,color:"#243544"},shadow:{enabled:true,color:"rgba(25,41,52,.09)",size:9,x:0,y:3}},edges:{arrows:"to",color:{color:"#87999b",highlight:"#995b32"},font:{face:"system-ui",size:12,color:"#435961",strokeWidth:5,strokeColor:"#f6f7f5",align:"middle"},smooth:{enabled:true,type:"cubicBezier",roundness:.3}},interaction:{hover:true,dragNodes:true,dragView:true,zoomView:true},manipulation:false});
      self._graph.on("click", function(params) { if(params.nodes.length) self.go("write", params.nodes[0]); });
      self._graph.on("doubleClick", function(params) { if(!params.nodes.length) self.addScene(params.pointer.canvas); });
      self._graph.on("dragEnd", function(params) {
        if(!params.nodes.length || !self._graph) return;
        var moved = self._graph.getPositions(params.nodes);
        params.nodes.forEach(function(id) {
          var p = self.project.passages.find(function(passage) { return passage.id === id; });
          if(p) { p.x = Math.round(moved[id].x); p.y = Math.round(moved[id].y); }
        });
        self.markDirty(); self.commit();
      });
      self._graph.fit();
    } catch(error) {
      canvas.textContent = self.tr("Kortet kunne ikke åbnes: ", "The map could not be opened: ") + String(error.message || error);
      canvas.classList.add("fs-map-error");
    }
  }, 0);
};

StoryStudio.prototype.issueText = function(issue) {
  if(!this.da()) return issue.message;
  var detail = String(issue.message || "").split(": ").slice(1).join(": ");
  var messages = {
    title:"Giv historien en titel.", empty:"Tilføj en scene til historien.",
    "duplicate-id":"To scener har samme interne ID.", "scene-name":"Giv alle scener et navn.",
    "duplicate-name":"Flere scener har samme navn: " + detail,
    start:"Vælg en eksisterende scene som historiens begyndelse.",
    "choice-id":"Hvert valg i en scene skal have sit eget ID.",
    "choice-label":"Skriv en tekst til hvert valg.",
    target:"Et valg mangler en eksisterende målscene: " + detail,
    "condition-variable":"Betingelsen bruger en ukendt værdi: " + detail,
    "condition-type":"Betingelsens værdi har en forkert type: " + detail,
    "condition-number":"Denne sammenligning kræver et tal.",
    "effect-variable":"Konsekvensen bruger en ukendt værdi: " + detail,
    "effect-type":"Konsekvensens værdi har en forkert type: " + detail,
    "effect-number":"Brug en talværdi og et tal, når der skal lægges til.",
    "twine-link":"Et link peger på en scene, som ikke findes: " + detail,
    image:"Brug en billedfil eller et direkte HTTPS-billedlink.",
    "ending-choices":"Scenen er markeret som en slutning og har også valg.",
    unreachable:"Scenen kan ikke nås fra historiens begyndelse.",
    "no-ending":"Alle scener har valg. Overvej at tilføje en slutning."
  };
  var message = messages[issue.code] || issue.message;
  var scene = issue.passageId && this.project.passages.find(function(p) { return p.id === issue.passageId; });
  return scene ? scene.name + ": " + message : message;
};
StoryStudio.prototype.validation = function(parent) {
  var self = this, issues;
  try { issues = model.validate(this.project) || []; }
  catch(error) { issues = [{level:"error",message:String(error.message || error)}]; }
  if(!issues.length) {
    this.el("div", "fs-validation fs-validation-ok", this.tr("Historien har en startscene og gyldige forbindelser.", "The story has a starting scene and valid connections."), parent);
    return issues;
  }
  var box = this.el("div", "fs-validation", null, parent);
  this.el("h3", "", this.tr("Tjek historien", "Check the story"), box);
  var list = this.el("ul", "fs-issues", null, box);
  issues.forEach(function(issue) {
    var item = self.el("li", issue.level === "error" ? "fs-issue-error" : "fs-issue-warning", null, list);
    self.el("span", "", (issue.level === "error" ? self.tr("Ret: ", "Fix: ") : self.tr("Se efter: ", "Review: ")) + self.issueText(issue), item);
    if(issue.passageId) self.button(item, self.tr("Åbn scene", "Open scene"), function() { self.go("write", issue.passageId); }, "fs-text-button");
  });
  return issues;
};
StoryStudio.prototype.bindAnimationFullscreen = function(frame) {
  var view = this.document.defaultView;
  var expanded = false;
  function setFullscreen(active) {
    if (expanded === active) return;
    expanded = active;
    frame.classList.toggle('fs-animation-expanded', active);
    if (view.parent !== view) view.parent.postMessage({type:'forge-animus-fullscreen', active:active}, '*');
  }
  function onMessage(event) {
    if (event.source !== frame.contentWindow) return;
    var data = event.data;
    if (data && data.type === 'forge-animus-fullscreen' && typeof data.active === 'boolean') setFullscreen(data.active);
  }
  view.addEventListener('message', onMessage);
  return function() {
    view.removeEventListener('message', onMessage);
    setFullscreen(false);
  };
};
StoryStudio.prototype.renderPlay = function(parent) {
  var self = this;
  var heading = this.el("div", "fs-play-heading", null, parent);
  this.heading(heading, this.tr("Prøv som læser", "Try it as a reader"), this.tr("Afprøv læserens valg. Gå tilbage til Skriv for at ændre en scene, eller vælg Del, når du er klar.", "Try the reader’s choices. Return to Write to change a scene, or choose Share when you are ready."));
  this.button(heading, this.tr("Se læserudgaven", "View reader edition"), function() { self.openReaderPreview(); }, "fs-primary");
  this.button(heading, this.tr("Start ny prøvekørsel", "Start a new playthrough"), function() { self.renderUi(); }, "fs-secondary");
  var issues = this.validation(parent);
  if(issues.some(function(issue) { return issue.level === "error"; })) return;
  try {
    var html = publisher.publish(this.project, this.wiki, {language:this.da() ? "da" : "en"});
    var frame = this.el("iframe", "fs-player-frame", null, parent);
    frame.title = this.tr("Prøv historien", "Play story") + ": " + this.project.title;
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("allow", "autoplay; fullscreen *");
    frame.allowFullscreen = true;
    if(this.project.mode !== "twine") this._playFullscreenCleanup = this.bindAnimationFullscreen(frame);
    frame.srcdoc = preview.prepare(html);
    // Lets a guide notice which written scenes the author has tried. Temporary
    // tiddlers are never saved with the wiki.
    this.wiki.addTiddler({title:"$:/temp/huwiki/story-studio/played", text:this.project.id, list:this.project.passages.filter(function(p) { return p.text.trim(); }).map(function(p) { return p.id; })});
    this.el("p", "fs-muted", this.tr("En gemt læseposition i prøven gælder, så længe prøven er åben. Hent læserudgaven for at læse videre senere.", "A reading position saved in this preview lasts while the preview is open. Download the reader edition to resume later."), parent);
  } catch(error) { this.el("div", "fs-message fs-error", String(error.message || error), parent); }
};
StoryStudio.prototype.download = function(filename, content, mime) {
  var blob = new Blob([content], {type:mime || "text/plain;charset=utf-8"});
  var url = URL.createObjectURL(blob);
  var link = this.el("a", "fs-file-input", null, this.root);
  link.href = url;
  link.download = filename;
  link.click();
  link.remove();
  setTimeout(function() { URL.revokeObjectURL(url); }, 10000);
};
StoryStudio.prototype.exportStory = function(kind) {
  if(!this.commit()) return;
  try {
    var name = safeFilename(this.project.title), text, suffix, mime;
    if(kind === "json") {
      var portable = publisher.prepareProject ? publisher.prepareProject(this.project, this.wiki) : this.project;
      text = JSON.stringify(portable, null, 2); suffix = ".story.json"; mime = "application/json;charset=utf-8";
    }
    else if(kind === "twee") {
      var prepared = publisher.prepareProject ? publisher.prepareProject(this.project, this.wiki) : this.project;
      text = interop.exportTwee(prepared); suffix = ".twee"; mime = "text/plain;charset=utf-8";
    }
    else if(kind === "twine") { text = publisher.publishTwine(this.project, this.wiki); suffix = ".twine.html"; mime = "text/html;charset=utf-8"; }
    else { text = publisher.publish(this.project, this.wiki, {language:this.da() ? "da" : "en"}); suffix = ".html"; mime = "text/html;charset=utf-8"; }
    this.download(name + suffix, text, mime);
    this._error = "";
    this._notice = this.tr("Filen er klar: ", "The file is ready: ") + name + suffix;
    this.updateStatus();
  } catch(error) { this.alert(error); }
};
StoryStudio.prototype.renderPublish = function(parent) {
  var self = this;
  this.heading(parent, this.tr("Se og del historien", "View and share the story"), this.tr("Åbn læserudgaven direkte her i browseren. Du kan hente en fil, når du vil dele den.", "Open the reader edition right here in the browser. Download a file when you want to share it."));
  this.validation(parent);
  var previewCard = this.el("section", "fs-publish-preview", null, parent);
  this.el("h3", "", this.project.title, previewCard);
  this.el("p", "", this.tr("Spil hele historien som læser, og vælg Fuld skærm for at skjule værkstedet.", "Play the whole story as a reader, and choose Full screen to hide the editor."), previewCard);
  var actions = this.el("div", "fs-publication-actions", null, previewCard);
  this.button(actions, this.tr("Se læserudgaven", "View reader edition"), function() { self.openReaderPreview(); }, "fs-primary");
  this.button(actions, this.tr("Hent HTML-fil", "Download HTML file"), function() { self.exportStory("html"); }, "fs-secondary");
  var formats = this.el("details", "fs-publication-formats", null, parent);
  this.el("summary", "", this.tr("Flere formater", "More formats"), formats);
  var cards = this.el("div", "fs-export-grid", null, formats);
  function card(title, description, button, kind) {
    var c = self.el("section", "fs-export-card", null, cards);
    self.el("h3", "", title, c);
    self.el("p", "", description, c);
    self.button(c, button, function() { self.exportStory(kind); }, "fs-secondary");
  }
  // The export needs a player: from the optional Twine runtimes, or the one an
  // imported Twine story brings with it.
  var ownPlayer = this.project.mode === "twine" && this.project.metadata && this.project.metadata.htmlTemplate;
  if(ownPlayer || this.wiki.getTiddler("$:/plugins/huwiki/story-formats/index")) card("Twine · HTML", this.tr("En udgave med Twine-historiedata og en understøttet afspiller. Kan åbnes som historie og importeres i Twine.", "An edition with Twine story data and a supported player. It can be played as a story and imported into Twine."), this.tr("Eksportér Twine HTML", "Export Twine HTML"), "twine");
  card("Twee 3", this.tr("Redigerbar tekst med scener, forbindelser og historiemetadata til Twine og andre Twee-værktøjer.", "Editable text with passages, links, and story metadata for Twine and other Twee tools."), this.tr("Eksportér Twee", "Export Twee"), "twee");
  card(this.tr("Historieprojekt · JSON", "Story project · JSON"), this.tr("Historiedata, noter og læserklare kopier af medierne. Importér filen igen i Twister for at skrive videre. Gem wiki bevarer også de originale, redigerbare medieprojekter.", "Story data, notes, and reader-ready copies of the media. Import it into Twister to continue writing. Save wiki also preserves the original, editable media projects."), this.tr("Hent historieprojekt", "Download story project"), "json");
  var note = this.el("div", "fs-publication-note", null, parent);
  this.el("h3", "", this.tr("Vil du skrive videre senere?", "Want to keep writing later?"), note);
  this.el("p", "", this.tr("Gem hele dit værksted med alle historier og værktøjer. HTML-filen ovenfor er til dine læsere.", "Save your whole workspace with all stories and tools. The HTML file above is for your readers."), note);
  this.button(note, this.tr("Gem wiki", "Save wiki"), function() { self.saveWiki(); }, "fs-secondary");
};
StoryStudio.prototype.closeReaderPreview = function() {
  var dialog = this._readerPreview;
  if(!dialog) return;
  this._readerPreview = null;
  if(dialog._animationFullscreenCleanup) dialog._animationFullscreenCleanup();
  this.document.removeEventListener("fullscreenchange", dialog._onFullscreenChange);
  if(dialog._ownsFullscreen && this.document.fullscreenElement === this.document.documentElement && this.document.exitFullscreen) {
    try { Promise.resolve(this.document.exitFullscreen()).catch(function() {}); } catch(_) {}
  }
  if(dialog.open && typeof dialog.close === "function") dialog.close();
  dialog.remove();
};
StoryStudio.prototype.openReaderPreview = function(options) {
  options = options || {};
  if(!this.commitFocusedField()) return;
  this.closeReaderPreview();
  try {
    var project = options.project || this.project;
    var html = publisher.publish(project, this.wiki, {language:this.da() ? "da" : "en"});
    var self = this, dialog = this.el("dialog", "fs-reader-preview", null, this.root);
    this._readerPreview = dialog;
    dialog.setAttribute("aria-label", this.tr("Læserforhåndsvisning: ", "Reader preview: ") + project.title);
    var bar = this.el("header", "fs-reader-preview-bar", null, dialog);
    this.el("strong", "", this.tr("Forhåndsvisning · ", "Preview · ") + project.title, bar);
    var fullscreen = this.button(bar, this.tr("Fuld skærm", "Full screen"), function() {
      try {
        // HTML dialogs cannot themselves enter fullscreen. Expand the wiki's
        // document instead; the modal reader remains in its top layer.
        var target = self.document.documentElement;
        var leaving = self.document.fullscreenElement === target;
        var change = leaving ? self.document.exitFullscreen() : target.requestFullscreen();
        Promise.resolve(change).then(function() {
          if(!leaving && self.document.fullscreenElement === target) {
            if(self._readerPreview === dialog) dialog._ownsFullscreen = true;
            else return self.document.exitFullscreen();
          }
        }).catch(function() {
          if(self._readerPreview === dialog) status.textContent = self.tr("Browseren tillader ikke fuld skærm her. Du kan stadig afprøve historien i denne visning.", "The browser does not allow full screen here. You can still try the story in this view.");
        });
      } catch(_) {
        status.textContent = self.tr("Browseren tillader ikke fuld skærm her. Du kan stadig afprøve historien i denne visning.", "The browser does not allow full screen here. You can still try the story in this view.");
      }
    }, "fs-secondary");
    dialog._onFullscreenChange = function() {
      var active = self.document.fullscreenElement === self.document.documentElement;
      fullscreen.textContent = active ? self.tr("Forlad fuld skærm", "Exit full screen") : self.tr("Fuld skærm", "Full screen");
      if(!active) dialog._ownsFullscreen = false;
      status.textContent = "";
    };
    this.document.addEventListener("fullscreenchange", dialog._onFullscreenChange);
    if(options.copy) this.button(bar, this.tr("Redigér en kopi", "Edit a copy"), options.copy, "fs-primary");
    this.button(bar, options.project ? this.tr("Tilbage", "Back") : this.tr("Tilbage til værkstedet", "Back to the editor"), function() { self.closeReaderPreview(); }, options.copy ? "fs-secondary" : "fs-primary");
    var status = this.el("p", "fs-reader-preview-status", "", dialog);
    status.setAttribute("role", "status");
    dialog._onFullscreenChange();
    var frame = this.el("iframe", "fs-reader-preview-frame", null, dialog);
    frame.title = this.tr("Prøv historien", "Play story") + ": " + project.title;
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("allow", "autoplay; fullscreen *");
    frame.allowFullscreen = true;
    if(project.mode !== "twine") dialog._animationFullscreenCleanup = this.bindAnimationFullscreen(frame);
    frame.srcdoc = preview.prepare(html);
    dialog.addEventListener("close", function() { if(self._readerPreview === dialog) self.closeReaderPreview(); });
    if(typeof dialog.showModal === "function") dialog.showModal();
    else { dialog.setAttribute("open", ""); dialog.setAttribute("aria-modal", "true"); }
  } catch(error) { this.closeReaderPreview(); this.alert(error); }
};
StoryStudio.prototype.renderSettings = function(parent) {
  var self = this, project = this.project;
  this.heading(parent, this.tr("Historien og dens verden", "The story and its world"), this.tr("Saml idéen, dine noter og de værdier, som læserens valg kan ændre.", "Keep the idea, your notes, and the values the reader’s choices can change."));
  var metadata = this.el("div", "fs-settings-grid", null, parent);
  this.field(metadata, this.tr("Titel", "Title"), project.title, function(value) { project.title = value; });
  this.field(metadata, this.tr("Forfatter", "Author"), project.author, function(value) { project.author = value; });
  this.field(parent, this.tr("Kort beskrivelse", "Short description"), project.description, function(value) { project.description = value; }, {multiline:true,rows:3});
  this.select(parent, this.tr("Startscene", "Starting passage"), [{value:"",label:this.tr("Vælg startscene…", "Choose the starting passage…")}].concat(project.passages.map(function(p) { return {value:p.id,label:p.name}; })), project.start, function(value) { self.mutate(function() { project.start = value; }); });
  this.field(parent, this.tr("Dine arbejdsnoter · idé, personer og steder", "Your writing notes · idea, characters, and places"), project.notes, function(value) { project.notes = value; }, {multiline:true,rows:7});
  if(project.mode === "twine") {
    var format = this.el("div", "fs-format-info", null, parent);
    this.el("h3", "", this.tr("Historiens format", "Story format"), format);
    this.el("p", "", project.format + (project.formatVersion ? " " + project.formatVersion : ""), format);
    this.field(parent, "CSS", project.stylesheet, function(value) { project.stylesheet = value; }, {multiline:true,rows:5,spellcheck:false});
    this.field(parent, "JavaScript", project.script, function(value) { project.script = value; }, {multiline:true,rows:5,spellcheck:false});
    return;
  }
  var values = this.el("section", "fs-variables", null, parent);
  this.el("h3", "", this.tr("Det, historien husker", "What the story remembers"), values);
  this.el("p", "fs-muted", this.tr("Startværdierne gælder, når læseren begynder forfra. Et valg kan ændre en værdi, og senere valg kan afhænge af den.", "Initial values apply when the reader starts again. A choice can change a value, and later choices can depend on it."), values);
  var keys = Object.keys(project.variables || {});
  keys.forEach(function(key) {
    var row = self.el("div", "fs-variable-row", null, values);
    self.el("code", "fs-variable-name", key, row);
    self.el("span", "fs-type-label", typeof project.variables[key] === "boolean" ? self.tr("Ja / nej", "Yes / no") : typeof project.variables[key] === "number" ? self.tr("Tal", "Number") : self.tr("Tekst", "Text"), row);
    self.variableValueInput(row, self.tr("Startværdi", "Initial value"), project.variables[key], project.variables[key], function(value) { project.variables[key] = value; });
    self.button(row, "×", function() {
      var used = project.passages.some(function(p) { return (p.choices || []).some(function(c) { return c.condition && c.condition.variable === key || (c.effects || []).some(function(e) { return e.variable === key; }); }); });
      if(used) { self.alert(self.tr("Værdien bruges af et valg. Fjern først dens betingelser og konsekvenser.", "A choice uses this value. Remove its conditions and consequences first.")); return; }
      self.mutate(function() { delete project.variables[key]; });
    }, "fs-icon-button", self.tr("Fjern værdi", "Remove value")).setAttribute("aria-label", self.tr("Fjern værdi ", "Remove value ") + key);
  });
  var form = this.el("form", "fs-add-variable", null, values);
  var nameWrap = this.el("label", "fs-field", null, form);
  this.el("span", "fs-label", this.tr("Navn", "Name"), nameWrap);
  var name = this.el("input", "fs-input", null, nameWrap);
  name.type = "text"; name.required = true; name.placeholder = this.tr("fx noegle", "e.g. key");
  var type = this.select(form, this.tr("Type", "Type"), [{value:"boolean",label:this.tr("Ja / nej", "Yes / no")},{value:"number",label:this.tr("Tal", "Number")},{value:"string",label:this.tr("Tekst", "Text")}], "boolean", function() {});
  var add = this.el("button", "fs-button fs-secondary", this.tr("Tilføj værdi", "Add value"), form);
  add.type = "submit";
  form.addEventListener("submit", function(event) {
    event.preventDefault();
    var key = name.value.trim();
    if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || ["__proto__","prototype","constructor"].indexOf(key) !== -1 || own(project.variables, key)) {
      self.alert(self.tr("Brug et unikt navn med bogstaverne a–z, tal og understregning. Begynd med et bogstav.", "Use a unique name with letters a–z, digits, and underscores. Start with a letter."));
      return;
    }
    self.mutate(function() { project.variables[key] = type.value === "boolean" ? false : type.value === "number" ? 0 : ""; });
  });
};
StoryStudio.prototype.beginImport = function() {
  if(!this.root || !this.commit()) return 0;
  this._importSerial++;
  this._notice = this.tr("Læser historien…", "Reading the story…");
  this._error = "";
  this.updateStatus();
  return this._importSerial;
};
StoryStudio.prototype.parseImport = function(text, name) {
  var trimmed = text.replace(/^\uFEFF/, "").trim();
  if(/\.json$/i.test(name) || trimmed.charAt(0) === "{") return {project:model.normalize(JSON.parse(trimmed)),warnings:[]};
  if(/\.html?$/i.test(name) || /^<!doctype|^<html|<tw-storydata\b/i.test(trimmed)) {
    return interop.parseTwineHtml(text, this.document.defaultView.DOMParser);
  }
  return interop.parseTwee(text);
};
StoryStudio.prototype.finishImport = function(result, entry, serial, options) {
  // Reading a file or URL may take time. Save any edits made meanwhile, and
  // never install a result after the widget was closed or another import won.
  if(!this.root || serial !== this._importSerial || !this.commitFocusedField()) return false;
  var project = clone(result.project);
  options = options || {};
  if(entry) {
    entry = library.normalizeEntry(entry);
    var provenance = {id:entry.id,source:entry.source,url:entry.url,title:entry.title,author:entry.author,license:options.bundled ? entry.license || "" : "",importedAt:new Date().toISOString()};
    ["sourceUrl", "licenseUrl", "rights", "adaptation"].forEach(function(key) {
      if(entry[key] && (options.bundled || key === "sourceUrl")) provenance[key] = entry[key];
    });
    if(options.downloadUrl) provenance.downloadUrl = options.downloadUrl;
    if(options.bundled && entry.language) project.language = entry.language;
    project.metadata = project.metadata || {};
    project.metadata.library = provenance;
    project.metadata.storyData = project.metadata.storyData || {};
    project.metadata.storyData["forge-library-source"] = clone(provenance);
    if(!project.author && entry.author) project.author = entry.author;
  }
  // Imports are new projects. The original IFID/runtime/provenance remain in
  // metadata, without replacing an author's existing editable work.
  do { project.id = uid(); } while(this.wiki.getTiddler(model.storyTitle(project.id)));
  project = model.normalize(project);
  model.saveProject(this.wiki, project);
  var row = model.listStories(this.wiki).find(function(item) { return item.id === project.id; });
  if(!row) throw new Error(this.tr("Historien blev ikke gemt korrekt.", "The story was not saved correctly."));
  this.loadProject(row.title);
  this.tab = options.tab || "write";
  this._newStory = false;
  var warnings = (result.warnings || []).map(function(w) { return typeof w === "string" ? w : w.message || String(w); });
  this._notice = this.tr("Importeret som en ny historie: ", "Imported as a new story: ") + project.title + (warnings.length ? "\n" + warnings.join("\n") : "");
  this.renderUi();
  return true;
};
StoryStudio.prototype.importStory = async function(file, entry) {
  var serial = this.beginImport();
  if(!serial) return false;
  try {
    var text = await file.text();
    if(!this.root || serial !== this._importSerial) return false;
    return this.finishImport(this.parseImport(text, file.name), entry, serial);
  } catch(error) { if(this.root && serial === this._importSerial) this.alert(error); return false; }
};
StoryStudio.prototype.readLibraryExample = function(entry) {
  entry = library.normalizeEntry(entry);
  if(!entry.example) throw new Error("Missing library import source.");
  var file = this.wiki.getTiddler(library.BASE + "library/files/" + entry.example);
  var result = file ? this.parseImport(file.fields.text, file.fields.filename) :
    {project:library.exampleProject(this.wiki, entry.example),warnings:[]};
  if(entry.language) result.project.language = entry.language;
  return result;
};
StoryStudio.prototype.importLibraryExample = function(entry, tab) {
  var serial = this.beginImport();
  if(!serial) return false;
  try {
    return this.finishImport(this.readLibraryExample(entry), entry, serial, {bundled:true,tab:tab});
  } catch(error) { this.alert(error); return false; }
};
StoryStudio.prototype.importLibraryUrl = async function(value, entry) {
  var serial = this.beginImport();
  if(!serial) return false;
  var timer, controller;
  try {
    var source = library.safeUrl(value);
    if(!source) throw new Error(this.tr("Indsæt et direkte HTTP- eller HTTPS-link til historiefilen.", "Enter a direct HTTP or HTTPS link to the story file."));
    var view = this.document.defaultView;
    controller = new view.AbortController();
    timer = setTimeout(function() { controller.abort(); }, 20000);
    var response = await view.fetch(source, {mode:"cors", credentials:"omit", referrerPolicy:"no-referrer", signal:controller.signal});
    if(!response.ok) throw new Error(this.tr("Udgiveren kunne ikke levere filen.", "The publisher could not provide the file."));
    var limit = 25 * 1024 * 1024;
    var tooLarge = this.tr("Filen er over 25 MB. Hent den og vælg historiefilen.", "The file exceeds 25 MB. Download it and choose the story file.");
    if(Number(response.headers.get("Content-Length")) > limit) {
      if(response.body) await response.body.cancel();
      throw new Error(tooLarge);
    }
    var text = await response.text();
    if(text.length > limit) throw new Error(tooLarge);
    if(!this.root || this._importSerial !== serial) return false;
    var downloadUrl = library.safeUrl(response.url) || source;
    var result = /<tw-storydata\b/i.test(text) ? interop.parseTwineHtml(text, view.DOMParser) : interop.parseTwee(text);
    return this.finishImport(result, entry, serial, {downloadUrl:downloadUrl});
  } catch(error) {
    if(this.root && this._importSerial === serial) this.alert(error.name === "TypeError" || error.name === "AbortError" ?
      this.tr("Filen kunne ikke hentes direkte. Hent historiefilen hos udgiveren, og brug Vælg historiefil.", "The file could not be fetched directly. Download the story from its publisher and use Choose story file.") : error);
    return false;
  } finally { clearTimeout(timer); }
};
StoryStudio.prototype.refresh = function(changedTiddlers) {
  var attributes = this.computeAttributes();
  if(attributes.story || attributes.library || attributes.home) { this.refreshSelf(); return true; }
  if(!this.root || !$tw.browser) return false;
  if(changedTiddlers["$:/language"]) { if(this.commitFocusedField()) this.renderUi(); return true; }
  // A story package was added, tried or removed while this page is open.
  if((this.tab === "library" || this.tab === "home") && library.PACKAGE_CATALOGS.some(function(title) { return !!changedTiddlers[title]; })) {
    this._libraryState = null;
    if(this.commitFocusedField()) this.renderUi();
    return true;
  }
  if(this.tab === "library" && this._libraryCleanup && this._libraryCleanup.refresh && Object.keys(changedTiddlers).some(function(title) { return title.indexOf(library.SAVED_PREFIX) === 0; })) {
    this._libraryCleanup.refresh();
  }
  if(this.storyTitle && this.project) {
    var changed = !!changedTiddlers[this.storyTitle];
    if(!changed) {
      var owned = model.toTiddlers(this.project);
      changed = owned.some(function(t) { return !!changedTiddlers[t.title]; });
    }
    if(changed) {
      try {
        var fresh = this.readProject(this.storyTitle);
        var signature = JSON.stringify(fresh);
        if(signature !== this._savedSignature) {
          if(this._dirty) { this._externalPending = true; this.updateStatus(); return true; }
          this.loadProject(this.storyTitle);
          // A separate writer can update this project while the library is
          // open. Refresh the model without replacing its active import form.
          if(this.tab !== "library") this.renderUi();
          return true;
        }
      } catch(error) { this.alert(error); }
    }
  }
  return false;
};
StoryStudio.prototype.destroy = function(options) {
  this.closeReaderPreview();
  if(this._playFullscreenCleanup) { this._playFullscreenCleanup(); this._playFullscreenCleanup = null; }
  this.destroyGraph();
  this._importSerial++;
  if(this._importAbort) { this._importAbort.abort(); this._importAbort = null; }
  if(this._libraryCleanup) { this._libraryCleanup(); this._libraryCleanup = null; }
  // An ancestor may unmount the widget before a focused input emits change.
  // Save that draft only while its stored version is still the one we opened;
  // a pending refresh must not let us overwrite another editor's changes.
  if(this.project && this._dirty && !this._externalPending) {
    try {
      if(this.storyTitle && JSON.stringify(this.readProject(this.storyTitle)) !== this._savedSignature) this._externalPending = true;
      else this.commit();
    } catch(error) { this._externalPending = true; }
  }
  Widget.prototype.destroy.call(this, options);
  this.root = null;
  this._messages = null;
  this._status = null;
};

exports["forge-story-studio"] = StoryStudio;
