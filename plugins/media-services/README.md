# Media services — staged experiment / afgrænset prototype

This is a non-distributable source prototype, not an installed plugin or a live Drive integration. No registry or deployment changes. The `uploader` module follows Saq Imtiaz's File Uploads 0.1.8 callback contract (upstream commit `0490adb59b22ca2256c7f833837ebbfe687db1b4`). It fails closed unless an authenticated TiddlyDock bridge reports an explicit destination, edit grant and private resolver.

## Reference v1

Store only `{version:1, storage:"tiddlydock", id, mime, size, revision}` in `forge-media-ref`, plus legacy `av-file-id` / `av-mime` for compatible resolver migration. Revision is SHA-256 of exact bytes. `tiddlydock-media:<id>` is a proposed logical canonical URI, not a public URL and not a browser-fetchable URL. A private resolver must be implemented in the host and supported by widgets before enabling uploads. The adapter refuses completion when the bridge does not attest readable verified media. Do not put an OAuth token, bearer upload URL, session token, user identity or provider key into any field.

The prototype considers only explicitly selected `forge-media-pending: yes` tiddlers. Configure File Uploads opt-in and narrow its filter to pending items before use. Default automatic uploads and the prototype are incompatible; do not activate them for existing wikis. Supported safe raster image, audio, video and PDF MIME types are allowlisted; SVG and HTML intentionally excluded. First prototype limit 4 MiB; large/resumable video is a separate task.

`window.tiddlyDockMediaUpload` is a proposed injected, ephemeral host capability, not a stable existing API. It must provide `getStatus()` (canUpload, destinationSelected, privateResolverReady), `uploadConfirmed({title,name,mime,size,revision,blob})` (verified reference with confirmed and readable flags), and `resolve(reference)`. The real host must enforce a signed wiki session, edit checks, user-selected destination, idempotency, exact size/hash/mime, private read access and cancellation/failure behavior. No public links, scope expansion, or fallback to uncontrolled URLs. The same bytes must remain in the original tiddler until upstream verifies unchanged change count and confirmation. A changed tiddler can leave an orphaned uploaded file; report it and never delete unrelated media automatically.

## Tests

`node --test tests/media-services.test.mjs tests/audiosuite-baseline.test.mjs`

Optional integration with actual upstream handler (local source, no external requests):

`node scripts/check-media-uploader-upstream.cjs /path/to/plugins/file-uploads/upload-handler.js`

Tests simulate authenticated host success, errors, and a tiddler changed during upload; the pinned upstream handler is verified by Git blob SHA before execution. They do not prove Google upload, camera permissions, browser rendering, or private Drive resolver support.

- 2026-12-28: staged `pdf-range.js` as optional PDF.js range transport (no URL/Data fallback, no eager download, bounded requests, guarded render/error/close). Existing Repertoire PDF reader `pdf-score.js` delegates to Drive preview, configured same-origin external PDF viewer or embedded page images; deliberately unchanged. 4 new local unit tests pass (12 Forge unit/static tests total). Actual pinned PDF.js 6.4.299 from Forge InstantWiki vendor (both hashes match) ran in Node with test-only DOM/canvas and modern Map/Uint8Array compatibility shims; synthetic valid 26,215,330-byte PDF with 25 MiB unused stream, 2 pages including text extraction and second-page canvas rendering: 525,218 bytes in 2 requests. This is a local parser test with mock range reader, not a representative scan or actual browser/Drive test; Node emitted standard-font/legacy warnings, Chromium binary unavailable in sandbox. Script `scripts/check-private-pdf-range.mjs` reproduces using existing vendor pair and @napi-rs/canvas. PDF.js can retain already delivered bytes; cache reauthorization cannot revoke previously obtained data. Prototype single logical PDF.js range response cap 32 MiB (not file limit); sub-reads 1 MiB. Next: private reference routing and renderer mount around existing Repertoire pager, actual host integration and browser/device verification, especially modern PDF.js API compatibility on iPad. No production changes or package registry updates.
