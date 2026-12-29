# File Uploads: Forge

Works on top of the unchanged `$:/plugins/commons/file-uploads`:

- **No silent data loss.** Upstream's `dummy` uploader is for testing: it uploads nothing, but the binary content is still replaced by an invented address. It is refused here, and so is a result without a usable address.
- **Quiet without a storage place.** Upstream shows an alert at every change when no uploader is chosen. Here the file simply stays in the wiki. If exactly one real uploader exists and none is chosen, it is used.
- **File names.** Upstream uses the tiddler title as the file name. Here characters that file systems refuse are replaced, a missing extension is added, and two files in one round do not get the same name.
- **Failures** say that the file is still in the wiki.
- Danish and English settings, guide, button and notices, by overriding the upstream tiddlers.

An uploader is a module of `module-type: uploader` following Saq's contract (`name`, `create`, `initialize`, `uploadFile`, `deinitialize`). `exports.caption` is an optional readable name for the settings. A host such as TiddlyDock may define one at runtime; nothing of it is stored in the wiki.

Build: `node scripts/build-file-uploads.mjs`. Tests: `tests/file-uploads.test.mjs`, `scripts/file-uploads-browser-smoke.mjs`.
