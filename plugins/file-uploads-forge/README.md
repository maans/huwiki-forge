# File Uploads: Forge

Works on top of the unchanged `$:/plugins/commons/file-uploads`:

- **Places of its own, without TiddlyDock.** *The wiki's folder on this computer* (`wiki-folder.js`, File System Access API, Chrome and Edge): stored next to the wiki with a `./name` address, never over another file. The chosen folder must contain the wiki itself; it is remembered in the browser (IndexedDB), not in the wiki. *Google Drive* (`google-drive.js`): sign-in from the wiki with Google Identity Services and `drive.file` only. It needs an https page and an OAuth client ID for that address, set in `$:/config/huwiki/file-uploads/google-client-id`. The access key stays in a closure. Size and SHA-256 are confirmed before the wiki's copy is removed. Nothing is shared.
- **GitHub** (`github.js`): the wiki's own folder in the repository, with the settings (`$:/GitHub/*`) and the access key (this browser's `getPassword("github")`) of TiddlyWiki's own GitHub saver. The key is only used as the saver uses it. Never over another file; the Git checksum in GitHub's reply is compared with the file; a simultaneous save (409) is tried again. The file is shown again when GitHub Pages has it.
- **Inside TiddlyDock** its own storage is used automatically (`window.tiddlyDockMediaUpload`: `store({title,name,blob})` → `{address,fields}`, optional `state()`, `connect()`, `label()`; announce with the window event `tiddlydock-media`).
- **For other plugins** (`safe.js`): `places()` lists where a recording can go, `send(place,file,{title,progress})` sends a file without taking it through the wiki, `held(address)` gives this browser's own copy of sound and film while the wiki is open, and `fetcher(tiddler)` fetches a Drive file through TiddlyDock (`tiddlyDockMediaUpload.load(fields)`, or `tiddlyDockMedia.read` for sound up to 20 MB). AudioSuite uses all four.
- **Only new files move by themselves.** Files that were in the wiki already move only on request.
- **No silent data loss.** Upstream's `dummy` uploader is for testing: it uploads nothing, but the binary content is still replaced by an invented address. It is refused here, and so is a result without a usable address.
- **Quiet without a storage place.** Upstream shows an alert at every change when no uploader is chosen. Here the file simply stays in the wiki. If exactly one uploader from another plugin exists and none is chosen, it is used.
- **File names.** Upstream uses the tiddler title as the file name. Here characters that file systems refuse are replaced, a missing extension is added, and two files in one round do not get the same name.
- **Failures** say that the file is still in the wiki, and are not repeated at every change.
- Danish and English settings, guide, button and notices, by overriding the upstream tiddlers.

An uploader is a module of `module-type: uploader` following Saq's contract (`name`, `create`, `initialize`, `uploadFile`, `deinitialize`). `exports.caption` is an optional readable name for the settings. A host such as TiddlyDock may define one at runtime; nothing of it is stored in the wiki.

Build: `node scripts/build-file-uploads.mjs`. Tests: `tests/file-uploads.test.mjs`, `scripts/file-uploads-browser-smoke.mjs`.
