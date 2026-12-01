# Twister story library

The library is part of **Story Studio 0.2.0**, in Twister's own namespace. Open
**Library / Bibliotek** in the writing studio, or use the direct entrance:

https://forge.xn--mns-ula.dk/demo/?edition=twister-library&lang=da

The direct entrance uses the same writing, map, reader, import and publication
tools. It starts without an editable story; importing an example or creating a
story opens the normal writer. No existing Forge plugin is modified.

## Find, read, save, import

- Search titles, authors and formats in the included catalogue. It contains
  **3,440 IFDB entries** captured on **2026-12-01**, plus two import examples.
  Search, sorting, bookmarks and the two example imports work offline.
- **Open on IFDB / Åbn på IFDB** opens the current listing, where the original
  author supplies play/download links. The listing is not the story file.
- **Save to my library / Gem i mit bibliotek** keeps a bookmark in this wiki.
  Save the wiki with the ordinary TiddlyWiki saver to keep it on your device.
- **Import a copy / Importér en kopi** opens a file/URL choice. A direct HTML
  or Twee URL can be imported if its host permits cross-origin downloads.
  Otherwise download the story from its author and choose the local file.
- The two included examples import directly: **Quack of Duckness** and
  **Histoire de couloirs**. Couloirs is explicitly labelled as the text
  adaptation without one external photograph. Their separate example wikis
  are still available. See [the full example provenance](twister-examples.md).

Online links also lead to current IFDB search, itch.io's Twine directory, and
IF Archive's Twine sources. The local catalogue does not claim to include every
Twine story or the entire itch.io catalogue. Its date is visible in the UI.

## Data sources and rights

[IFDB's search API](https://ifdb.org/api/search) supplies bibliographic data.
The query is `system:Twine`. On 2026-12-01 its JSON responses did not send an
`Access-Control-Allow-Origin` header for the Forge origin. The library therefore
uses a bundled snapshot and does not depend on a proxy, API key, account or
server at runtime. Original websites still require a network connection.

The snapshot contains title, author, system, publication date, IFDB link and
available rating fields. It omits descriptions, reviews, cover art and story
files. Data is attributed to **IFDB contributors**, with the original listing
links and [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/).
[IFDB's copyright notice](https://ifdb.org/copyright) explicitly distinguishes
catalogue metadata from the independently licensed stories it describes.
Catalogue presence does not grant permission to republish a story.

The optional direct URL importer sends no credentials, parses text inertly,
and only accepts HTTP/HTTPS file addresses. It has a 20-second timeout and a
25-MB limit; larger stories can use file import. It does not unwrap ZIP files,
bypass access controls, or scrape a hosting site's download interface.
Unsupported or blocked downloads produce a file-import alternative. An
imported story's script runs only in the existing sandboxed preview or its
separately published reader, not during catalogue browsing or import.

## Isolation, persistence and provenance

All new modules, data and styles belong to
`$:/plugins/huwiki/story-studio/`. Library CSS is scoped beneath
`.forge-story-studio .fs-library`. The original Forge plugins remain unchanged.

Bookmarks use `$:/data/huwiki/story-studio/library/` with an ownership marker.
They survive a native `save/all` round trip. Bookmark operations reject an
unrelated or damaged tiddler at the intended path instead of overwriting it.
Saved entries remain available if a later catalogue no longer lists them.

Every imported copy receives a fresh project ID. The original runtime, IFID,
CSS, scripts and existing source notices are retained by the existing import
pipeline. The selected catalogue's source, title, author, declared rights and
import date are stored as `metadata.library`; URL imports also retain the final
download address. The same record is carried in the `forge-library-source`
StoryData extension for Twine/Twee exchange. An author already present in the
story file takes precedence over the catalogue's author. The selected listing
is provenance provided by the user, not proof that an arbitrary chosen file
matches that listing.

Pending imports cannot write after the widget is closed or a newer import
supersedes them. A second draft/conflict check before installation preserves
edits made while a file was loading.

## Updating the catalogue

The refresh is explicit and runs at build time:

```sh
node scripts/update-story-library.mjs --fetch
node scripts/build-story-studio.mjs
node scripts/build-forge-plugin-library.mjs
node scripts/build-forge-home.mjs
```

The updater retrieves title-sorted JSON pages sequentially, with a one-second
delay. IFDB's `pg=all` stops at 500 entries, so the updater uses `pg=1`, `pg=2`,
etc. A short page does not end the scan: flagged records are removed after
pagination. It stops at an empty page, deduplicates IDs and rejects repeated
pages, malformed replies, excessive page counts and unexpected shrinkage.
Only a completely successful result atomically replaces the previous snapshot.
IFDB pagination was inspected at source revision
[`273a4d9`](https://github.com/iftechfoundation/ifdb/blob/273a4d9cbba30aba5e388bb5af61cd1a9e89aae6/www/search).

No periodic crawler is installed. IFDB requests
[low-volume, throttled API use](https://ifdb.org/api/); for large repeated bulk
analysis, its database exports are the appropriate source.

Normal builds and CI do not contact IFDB:

```sh
node scripts/update-story-library.mjs --check
node scripts/build-story-studio.mjs --check
FORGE_STORY_DOM_MODULE=/path/to/jsdom/lib/api.js \
  node --test tests/story-*.test.mjs tests/twister-*.test.mjs \
  tests/site-publisher-api.test.mjs
```

Data and UI checks exercise actual TiddlyWiki storage/serialization, both real
example projects, focus preservation, escaped external labels, delayed-import
draft/conflict protection, credential-free URL fetching and cancellation.

## Dansk

Biblioteket søger i et medfølgende IFDB-katalog og gemmer dine bogmærker i
wikien. De to eksempelhistorier kan importeres uden netforbindelse. Andre
historier importeres fra en fil eller et direkte downloadlink, når udgiveren
tillader det. Hver import bliver en separat historie med bevaret kilde og
forfatter. Brug **Gem wiki** for at beholde dit bibliotek og dit skrivearbejde.
