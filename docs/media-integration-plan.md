# Forge media integration — phased plan / faseplan

Owner: Måns Mårtensson · 2026-12-28 · development branch `feat/media-integration-phases`.

## Non-negotiable boundaries

- TiddlyDock uses the existing `drive.file` authorization and Picker; no new OAuth scopes, OAuth client, or broadened Drive grants. Folder access is user-selected and actual permissions are checked. Do not disturb school HUWiki Apps Script's current AV capture/storage flow.
- Native TiddlyWiki Save remains a local HTML download; TiddlyDock autosave is separate. No silent public sharing, no credentials in tiddlers, HTML, Git, logs, or adapter payloads. Keep provider keys exclusively in ForgeShare Vault for the new integration. External media remains private and may require the authorized host; offline export must explain missing assets.
- Keep upstream plugin IDs, authors and licenses. No upstream demo recordings; only licensed plugin code/assets. Add optional integrations, not wholesale rewrites. A phase is not released before regression, device and security tests; never deploy TiddlyDock/ForgeShare without review and actual acceptance.

## Phases and checks

| Phase | Deliverable | Gate | Status |
| --- | --- | --- | --- |
| 0 | Source inventory, licenses, boundaries, test branch | Review repository requirements; record provider and media contracts | Done: initial inventory |
| 1 | Import AudioSuite, Saq File Uploads, Lightbox and Photo Gallery, Eric Shulman capture tools; compare QuickImages, SoundCite, MediaPlayer, Image Preview, TwTube and Macy | Verify source and license for each; preserve original IDs; no demo audio or key; install/uninstall and offline tests TW 5.4.1; no production package index until release-ready | Started: AudioSuite 0.0.3 baseline extracted, 3 static package tests pass |
| 2 | Shared media reference/resolver and File Uploads adapter for TiddlyDock | Stable ref with storage kind, file ID, media MIME, size, revision/hash; private access, no newly requested scopes; selected folder, upload confirmation, retries, unchanged native Save and autosave; images/audio first, large/resumable video later | Design |
| 3 | AudioSuite Forge Bridge and ForgeShare audio services for speech | Reuse current approved Vault session; typed transcription requests, selected audio clip only, separate grants, bounded size/time/cost, no keys in wiki; no direct browser provider fallback in Forge mode; raw + optional edited transcript retained; timestamps | Design |
| 4 | Music analysis and ABC transcription workbench | Start with supplied solo voice/instrument recordings; local note detector (evaluate Basic Pitch), raw note events then deterministic ABC conversion, meter/tempo/swing, validate bar lengths; editable drafts, confidence, range timing and ABC/AudioSuite sync; polyphonic guitar/bass and TAB as follow-up, no fabricated notes outside source | Design |
| 5 | Cross-plugin integrations and catalog | Repertoire/ABC, HUPin, Slideshow, AniMus, Twister; DA/EN UI, opt-in packages and Media/Multimedia grouping; native plugin registry regenerated from actual dist packages, all tests and docs | Planned |
| 6 | Device and deployment acceptance | Mac, Windows, iPad Safari/Chrome and school account constraints; private and read-only access, revoked grants, offline behavior, interrupted upload recovery, no OAuth diff; test deployments separately, then release after acceptance | Planned |

## Initial source inventory and decisions

- AudioSuite: https://well-noted.github.io/AudioSuite/ — supplied `AudioSuite.html`, TW 5.4.0, history 0.0.3, MIT Thomas E. Tuoti. Source preserved in `plugins/audiosuite/src/upstream-plugin.json`. The packaging script adds missing library-display metadata from upstream history/license. `staging/plugin.json` is intentionally not an installable Forge library registry entry. Never put this upstream baseline on production main as a recommended safe AI tool before Vault integration. Actual playback/browser tests outstanding.
- File Uploads: https://github.com/saqimtiaz/tw5-file-uploads — plugin 0.1.8, `$:/plugins/commons/file-uploads`, package.json BSD-3-Clause. Verify per-package license and pin revision before import. Uploader contract `module-type: uploader`, `initialize`, `uploadFile`, `deinitialize` with Blob and canonical reference/extra fields; current automatic filter selects binary tiddlers, so uploads must be opt-in and limited to selected media. Guard against duplicate and unconfirmed uploads. The plugin recommends disabling autosave; instead coordinate staging with TiddlyDock's existing independent save controller. Do not expose private Drive resources through public canonical URLs.
- Lightbox + Photo Gallery: https://saqimtiaz.github.io/sq-tw/temp/lightbox.html — check upstream source/license and IDs before committing. Also QuickImages and Macy; alternatives remain optional.
- TiddlyTools capture: https://talk.tiddlywiki.org/t/announcing-tiddlytools-action-camera-widget/8796 — use the owner's existing HUWiki Enterprise AV adaptation as migration reference rather than rebuilding from upstream. Confirmed the embedded base package `$:/plugins/huwiki/av` 0.1.6 (Eric L. Shulman; Danish adaptation: HUWiki) and AV Workshop overlay that upgrades to 0.2.8. The base metadata declares CC-BY-NC-SA-4.0, with additional provenance notices: audit per-component attribution, noncommercial/share-alike and redistribution compatibility before public export. Extract only authorized, generic capture code; never copy school files, example media, IDs, secrets, or school-specific infrastructure from the private baseline. Separate capture UI/device APIs from storage adapters; school Apps Script remains unchanged.

## Technical first steps

AudioSuite currently duplicates transcription logic in `transcription-service.js` and `waveform-editor-widget.js`; patch/route both through a provider interface, not just endpoint values. Keep `api-key` empty in Forge mode; do not use old direct fetch or editor fetch on Vault failure. Waveform persistence rounds to seconds; preserve fractional timing for music. Speech WAV downsampling is not the music-analysis default. Preserve timecoded notes and upstream playback behavior.

ForgeShare 0.1.19 currently has approved chat/vision/local image operations, not a validated audio service. Add audio request authorization and tests on ForgeShare host first, then use an optional bridge from AudioSuite/ABC. Set upload constraints, allowed provider endpoints, separate editing requests and consent; no raw credential injection. Support local speech and instrument analysis only after compatibility and accuracy testing.

TiddlyDock current `migration/appsscript.json` already uses drive.file, drive.install, script.external_request, userinfo.email; keep byte-identical. Existing media bridge handles PDF/audio with size/hash checks; expand only after signed session, permissions, destination and upload verification checks. Existing 20 MB read cap and 40 MB wiki cap are not video streaming support. Stage pending binary media separately and commit references only after confirmed upload. Preserve original bytes on cancellation/failure; retries must be idempotent. Verify private playback without public sharing.

## Progress log

- 2026-12-28: inspect upstream AudioSuite source and File Uploads uploader interface; create dedicated Forge branch; package upstream AudioSuite without demo music/recordings, 3 static baseline tests passing (license/payload, no credentials/demo media, syntax of 17 modules). No public library change, no live deployment; browser/host and full repo regression tests remain pending.

- 2026-12-28: owner clarified the already-modified Enterprise capture plugins are the preferred source. Located the embedded AV 0.1.6 package and workshop upgrade to 0.2.8; capture uses the school bridge. License/provenance audit and extraction of generic capture functions are the next tasks; no private school package has been copied into Forge.
