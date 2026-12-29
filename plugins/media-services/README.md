> **Moved.** TiddlyDock owns this code since 2026-12-29 (`src/media` in maans/TiddlyDock). Do not develop it here.

# Media services — staged experiment / afgrænset prototype

Source modules that TiddlyDock's test edition loads around an open wiki. Not an installed plugin, and nothing a wiki depends on: enlarging images, galleries and dragging files in are the wiki's own plugins (Lightbox, File Uploads on Forge).

## Addresses

A media tiddler is an ordinary one: `type`, empty text and `_canonical_uri`.

- File in the wiki's own folder: `./name`. A downloaded copy of the wiki shows it when the files lie beside it, without TiddlyDock and offline.
- File elsewhere on Drive, or a name already used by another file: Google's own address (`drive.google.com/thumbnail?id=…` for images, `…/file/d/…/preview` for the rest). It works for a signed-in person with access. Google does not document the thumbnail address as stable.

Three plain fields let TiddlyDock find the same file: `drive-file-id`, `drive-file-size`, `drive-file-sha256`. If somebody points the tiddler at another site, the fields are ignored. Inside TiddlyDock the page cannot read the addresses directly, so the file is fetched from Drive and checked against the size and SHA-256.

Tiddlers from the first test editions (`tiddlydock-media:` and `forge-media-ref`) are still read, and rewritten when somebody with access and edit rights opens the wiki.

## Storage place for File Uploads

With edit rights the test edition offers `window.tiddlyDockMediaUpload` (`label()`, `connect()`, `store({title,name,blob})` → `{address,fields}`). `$:/plugins/huwiki/file-uploads` uses it. The older experimental uploader module is removed.

## Tests

`node --test tests/direct-media-import.test.mjs tests/media-access.test.mjs tests/private-media-view.test.mjs tests/repertoire-private-pdf.test.mjs tests/private-pdf-provider.test.mjs`, and the Chrome checks in TiddlyDock's `experiments/`.

## History

- 2026-12-28: staged `pdf-range.js` as optional PDF.js range transport (no URL/Data fallback, no eager download, bounded requests, guarded render/error/close). Existing Repertoire PDF reader `pdf-score.js` delegates to Drive preview, configured same-origin external PDF viewer or embedded page images; deliberately unchanged. 4 new local unit tests pass (12 Forge unit/static tests total). Actual pinned PDF.js 6.4.299 from Forge InstantWiki vendor (both hashes match) ran in Node with test-only DOM/canvas and modern Map/Uint8Array compatibility shims; synthetic valid 26,215,330-byte PDF with 25 MiB unused stream, 2 pages including text extraction and second-page canvas rendering: 525,218 bytes in 2 requests. This is a local parser test with mock range reader, not a representative scan or actual browser/Drive test; Node emitted standard-font/legacy warnings, Chromium binary unavailable in sandbox. Script `scripts/check-private-pdf-range.mjs` reproduces using existing vendor pair and @napi-rs/canvas. PDF.js can retain already delivered bytes; cache reauthorization cannot revoke previously obtained data. Prototype single logical PDF.js range response cap 32 MiB (not file limit); sub-reads 1 MiB. Next: private reference routing and renderer mount around existing Repertoire pager, actual host integration and browser/device verification, especially modern PDF.js API compatibility on iPad. No production changes or package registry updates.

- 2026-12-28: staged Repertoire-compatible private PDF view and explicit provider in Forge #160 (`repertoire-private-pdf.js`, `private-pdf-provider.js`), plus host `RangeBridge.js` in TiddlyDock #27. Router recognizes only tiddlydock-media: canonical references, resolves exact validated PDF tiddlers, rejects conflicting revisions or mismatched reader identity, delegates all other source shapes unchanged. Pager supports existing `info/go/next/previous/setSpread/setFullscreen/destroy`, 1- or 2-page spreads, boundary callbacks, touch swipe, bounded canvas sizing and cancellation of obsolete render jobs. Provider composes authorized range bridge and pinned PDF.js 6.4.299 loader; it is not installed automatically. Host returns a reader only after current registration/access check and includes its immutable reference, no generic RPC or credentials. Six Forge and two TiddlyDock additional mock tests pass; 51 combined local tests pass, plus previous actual PDF.js synthetic parser/renderer smoke still passes. Existing `pdf-score.js`, book-widget, package dist and production assets deliberately unchanged: next acceptance step is to wire route(host,options,legacyMount) and explicit provider into a separate test edition/host, test actual Drev data and existing PDF modes in browser/iPad, and only then enable. No physical browser run in this environment; DOM/pager tests use fakes. Still need app-wide reader/cache budget, production pinned worker loader and live Picker/RPC wiring. No OAuth or production changes.

- 2026-12-28: staged direct large-file import in Forge (`direct-media-import.js`) and TiddlyDock (`LargeMediaBridge.js`). Large File/Blob bypasses binary tiddler/Base64 wiki serialization; chunks are hashed using an injected incremental SHA-256 factory, uploaded using retained in-memory nonce + verified resumable host, and only reference metadata is written after confirmation. No existing title can be overwritten; explicit per-MIME renderer readiness required (PDF only in roundtrip). Four new unit tests pass; 55 combined local tests pass. Cross-repository `scripts/check-private-media-roundtrip.mjs` uses actual prototype server/RPC/range/provider, mock Drive HTTP/Apps Script and Node hash.js 1.1.7 (MIT, test dependency), pinned PDF.js 6.4.299 with Node-only compatibility shims. Synthetic 26,215,330-byte PDF: 26 chunks, one upload session despite lost response, 434-byte serialized tiddler record, separate reopened wiki session, 2,098,082 read bytes in three range requests after reopen, two pages extracted and rendered. Wrong wiki and revoked access rejected. No actual Drive or TiddlyWiki HTML save tested; Node vendor warnings remain. Local direct file UI/browser hash bundle, actual Google Picker + session RPC wiring, nonce recovery on reload, autosave/native Save and live browser/iPad tests remain open. No deployment: existing release builder allowlist excludes experiment files, and existing named test target must not be assumed isolated from users. Establish isolated owner-only test target only after review; no scope/client changes without owner decision. No production changes.

## Modules

`private-media-widget.js` exports `install({tw,store,mountPdf,access,sharedFolder})` and wraps the media parsers and the image widget for tiddlers with a Drive file. `private-media-view.js` exports the player for audio and video and `createStore({bridge})`, the shared loader.

## Access for members (`media-access.js`)

`install({wiki, access, onState})` tracks which referenced files this person has not opened up yet and reports `{count, titles, busy, note}`. The host draws it. `access` comes from the host: `missing(references)` and `request(references)`. It never writes tiddlers or changes sharing.
