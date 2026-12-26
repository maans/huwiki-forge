/*\
title: $:/plugins/huwiki/packages/packages.js
type: application/javascript
module-type: startup

Try, install and remove packages from the public Forge library.

A tried package lives under $:/temp/, which TiddlyWiki never saves. Installing
stores the package, and any packages it needs, as ordinary plugin tiddlers.
\*/
"use strict";

exports.name = "forge-packages";
exports.platforms = ["browser"];
exports.after = ["startup"];
exports.synchronous = true;

var REGISTRY = "https://forge.xn--mns-ula.dk/library/plugins/registry.json";
var TRIAL = "$:/temp/forge/packages/trial/";
var STATUS = "$:/temp/forge/packages/status/";

exports.REGISTRY = REGISTRY;

function list(value) { return $tw.utils.parseStringArray(value || "") || []; }

// Packages come only from the plugins folder of the library's own site.
function packageUrl(path) {
	var url = new URL(path, REGISTRY);
	if(url.origin !== new URL(REGISTRY).origin || !/^\/plugins\/[a-z0-9-]+\/dist\/plugin\.json$/.test(url.pathname)) throw new Error("Unexpected package address: " + path);
	return url.href;
}
async function getJson(url) {
	var response = await fetch(url, {cache:"no-cache", credentials:"omit"});
	if(!response.ok) throw new Error("HTTP " + response.status);
	return response.json();
}
async function download(wiki, title) {
	var registry = await getJson(REGISTRY), rows = Object.create(null), wanted = [], seen = Object.create(null);
	registry.items.forEach(function(item) { rows[item.fields.title] = item; });
	(function visit(name) {
		if(seen[name]) return;
		seen[name] = true;
		if(name !== title && wiki.getTiddler(name)) return;
		if(!rows[name]) throw new Error("Not in the library: " + name);
		list(rows[name].fields.dependents).forEach(visit);
		wanted.push(rows[name]);
	})(title);
	return Promise.all(wanted.map(async function(row) {
		var fields = await getJson(packageUrl(row.path));
		if(Array.isArray(fields)) fields = fields[0];
		if(fields.title !== row.fields.title || fields.version !== row.fields.version || fields["plugin-type"] !== "plugin" || typeof fields.text !== "string") throw new Error("Unexpected package: " + row.fields.title);
		return fields;
	}));
}
function hasModules(fields) {
	var tiddlers = JSON.parse(fields.text).tiddlers;
	return Object.keys(tiddlers).some(function(title) { return tiddlers[title].type === "application/javascript" && tiddlers[title]["module-type"]; });
}
// TiddlyWiki keeps showing the contents of a deleted plugin until a restart.
// Take a content package out at once; programs still need the restart.
function unload(wiki, title) {
	var info = wiki.getPluginInfo(title), program = wiki.doesPluginRequireReload(title);
	wiki.deleteTiddler(title);
	if(!info || program) return;
	var removed = wiki.readPluginInfo([title]).deletedPlugins;
	wiki.unregisterPluginTiddlers(null, removed);
	wiki.unpackPluginTiddlers();
	Object.keys(info.tiddlers || {}).forEach(function(name) { wiki.enqueueTiddlerEvent(name, !wiki.isShadowTiddler(name) && !wiki.tiddlerExists(name), true); });
}
function setStatus(wiki, title, state, detail) {
	if(state) wiki.addTiddler({title:STATUS + title, text:state, detail:detail || ""});
	else wiki.deleteTiddler(STATUS + title);
}
function run(action) {
	return function(event) {
		var wiki = $tw.wiki, title = event.param;
		if(!title || wiki.getTiddlerText(STATUS + title) === "working") return false;
		setStatus(wiki, title, "working");
		// Handlers return the promise so tests can wait for the finished change.
		return Promise.resolve().then(function() { return action(wiki, title); })
			.then(function() { setStatus(wiki, title); }, function(error) { setStatus(wiki, title, "error", String(error && error.message || error)); });
	};
}
exports.tryPackage = run(async function(wiki, title) {
	if(wiki.getTiddler(title)) return;
	var packages = await download(wiki, title);
	// TiddlyWiki runs new program modules only after a restart, and a trial is
	// not saved. Program packages are tried in a demo instead.
	if(packages.some(hasModules)) throw new Error("This package contains programs and can only be installed.");
	packages.forEach(function(fields) { wiki.addTiddler(Object.assign({}, fields, {title:TRIAL + fields.title})); });
});
exports.installPackage = run(async function(wiki, title) {
	var packages = await download(wiki, title);
	packages.forEach(function(fields) {
		unload(wiki, TRIAL + fields.title);
		wiki.addTiddler(new $tw.Tiddler(fields));
	});
});
exports.stopTrial = run(function(wiki, title) { unload(wiki, TRIAL + title); });
exports.removePackage = run(function(wiki, title) {
	var users = wiki.filterTiddlers("[plugin-type[plugin]]").filter(function(other) {
		return other !== title && list(wiki.getTiddler(other).fields.dependents).indexOf(title) !== -1;
	});
	if(users.length) throw new Error("Used by " + users.join(", "));
	unload(wiki, title);
});
exports.startup = function() {
	$tw.rootWidget.addEventListener("tm-forge-package-try", exports.tryPackage);
	$tw.rootWidget.addEventListener("tm-forge-package-install", exports.installPackage);
	$tw.rootWidget.addEventListener("tm-forge-package-stop", exports.stopTrial);
	$tw.rootWidget.addEventListener("tm-forge-package-remove", exports.removePackage);
};
