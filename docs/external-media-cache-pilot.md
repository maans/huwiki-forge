# External-media cache pilot (not deployed)

Private school-wiki copy tested locally on 18–19 Dec 2026. No school content or Drive IDs belong in this repository.

## Results
- Original HTML: 28,471,310 bytes.
- Single external PDF: 5,218,450 binary bytes; 6,957,936 Base64 characters removed from HTML.
- Pilot HTML (including a test-only widget): 21,518,808 bytes, about 24.4% smaller.
- Existing raster page images were retained. All embedded PDF tiddlers together contain 13,321,428 Base64 characters.
- WebKit headless with iPad Pro landscape profile, local HTTP (simulated external transport), final run: 4,886 ms original vs 1,631 ms pilot boot; earlier run had 2,408 vs 2,628 ms, so timings vary and are not an end-to-end TiddlyDock claim.
- First successful download 317 ms; reload from IndexedDB with PDF network route blocked 145 ms; 1 external PDF request total.
- Direct Blob persistence failed in this WebKit environment. ArrayBuffer persistence succeeded.

## Design
The new media-cache.js prototype takes an authenticated fetch function and an explicit, stable account/wiki scope. It keys by media ID, revision, MIME type and scope. No file data is embedded in the wiki by this helper. It validates type/size and basic PDF signature and distinguishes network delivery from confirmed offline persistence. Explicit preload reports per-file success or failure. No valid scope means no persistent cache.

## Next steps before deployment
1. Add authenticated on-demand PDF/audio bridge to TiddlyDock (drive.file permissions; Picker grant only when necessary). Verify actual account partition and stable origin across fresh sessions, and define cache clearing on account switch.
2. Versioned reference fields, migration upload with byte checksum, preserved original until successful readback, rollback. Do not copy users' scores to GitHub. Retain normal page images and print/export paths; ensure original PDF link and projector work. Never use public Drive sharing to solve authentication.
3. Add set prefetch, per-file status and cache purge; avoid full automatic preload on startup. Add cache eviction policy and usability tests for stale refs and denied access. Cache is not a permanent archive; browser may evict it.
4. Test cold/warm TiddlyDock runs on physical iPad, including close/reopen, network loss and account switch. Measure full open/save transport and verify all print pages. Publish only after acceptance. Existing production wiki and plugins unchanged.

The test branch is source-only; it does not yet include a generated Forge package or a live Drive-backed wiki.