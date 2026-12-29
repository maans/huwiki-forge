# Photo Gallery by Saq Imtiaz

See `plugins/lightbox/README.md` for source, commits and licence. `src/upstream-plugin.json` is the plugin exactly as published in https://saqimtiaz.github.io/sq-tw/temp/lightbox.html, fetched 2026-12-29 (`saqimtiaz/sq-tw` commit `9302889190ee7e5ffe6a091f666f295b26a8fecd`). The source is the branch `lightbox` of https://github.com/saqimtiaz/TiddlyWiki5, commit `261af1aca024f31fd61a9047969ae08e858ef791`, a fork of TiddlyWiki under the BSD 3-Clause licence in `LICENSE`. Announcement: https://talk.tiddlywiki.org/t/photo-lightbox-in-wikitext/16091. The author calls it little tested; it is not part of an official TiddlyWiki release.

`node scripts/build-lightbox.mjs` writes `dist/`. It keeps every upstream tiddler unchanged and adds only package metadata (author, licence, source, a unique version) and the licence text. The IDs are kept, so an official version can replace this one later.

Our own improvements are a separate plugin: `plugins/lightbox-forge`.
