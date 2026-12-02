# Twister integration validation

## Complete ten-dilemma collection · 2 December 2026

Added **Under vagtens tvang / Under the Guard’s Coercion** and **Et ønske, et ansvar / A Wish, a Responsibility**, adapting source dilemmas 3 and 7. All ten source premises now have independent Danish and English adaptations, classroom library entries, teacher guides, embedded original artwork and complete editing editions. Each new language project has 29 scenes, 16 endings and 16 routes of three decisions. The README maps all ten source titles to their adaptations.

The guard story retains the prisoner/father as protagonist and the guard’s certain threat against his other son. It omits the execution mechanism, explicitly assigns responsibility for the abuse to the guard and is framed as third-person analysis rather than roleplay. Its final choices concern testimony, grief and responsibility after the coerced event. Characters, adult ages and conversations are inventions, not historical testimony; the illustration is explicitly non-archival. The guide links USHMM’s recommendations against simulations and distinguishes the thought experiment from source-based history teaching.

The assisted-dying story retains the spouse’s incurable illness, persistent pain, request and the source’s fictional illegality premise. Its branches end at conversation, ethical commitments and relational consequences, with no methods or implementation. Understanding, listening, a moral position and personal promises remain distinct. Neither professional support nor any other branch guarantees cure, full relief or a predetermined moral answer. Both sensitive guides target older students, provide an alternative to participation and avoid personal disclosures or enactments.

The focused run covered 224 tests with no skips: 222 passed initially; two library tests assumed The Basics of TBC remained on the first page. They now use the existing search, and the complete 24-test library UI recheck passes. All twenty classroom editing editions pass composition, native language and whole-wiki save/reopen checks. Every story route and bilingual graph passes. Isolated Chrome checks pass for all four new readers and editors, including Back, alternative endings, guide anchors, 390px mobile layout and preserving local draft text during native language switching. Screenshots were inspected. Physical iPad behavior was not tested.

Story Formats, catalogue snapshot, classroom publications, Story Studio, pinned imports, Forge homepage and InstantWiki rebuild checks pass. Shared runtime mechanics are unchanged; only collection membership, copy and bundled content grow.

## Doctor and judge classroom additions · 2 December 2026

Added **Den sjette patient / The Sixth Patient** and **Dommen og datteren / The Verdict and the Daughter**, adapting source dilemmas 1 and 10. Each language edition has 29 scenes, 16 independent endings and 16 three-decision routes. The eight-story collection has sixteen distinct editable language projects.

The doctor story retains the source’s distinction between withholding available life-extending treatment and having no treatment: one patient can live a few more years, or his death can save five. The consent, disclosure and collegial-review branches are original additions. The judge story retains a known innocent defendant, a kidnapped nine-year-old daughter, an unsuccessful police search and the kidnappers’ promise. Her fate remains unknown in every ending; a correct process does not guarantee rescue, and conviction does not guarantee release. Recusal and delay branches use explicitly simplified fictional procedure. Guides separate these premises from clinical or legal rules and offer an observer option without soliciting personal disclosures.

New illustrations are embedded for offline use. The normal native language selector, editor and save mechanism are unchanged. Registration includes classroom membership, native payloads, catalogue labels, edition icons, reader links and bilingual teacher guides. Three inherited Danish edition titles still contained template placeholders; manifest names and startup titles now match their stories, with assertions for every classroom edition.

The local focused suite passes all 210 tests with zero failures or skips. Parameterized tests cover every route and bilingual graph, source/import/publication equivalence, all sixteen editing editions, complete save/reopen, preservation of other drafts and the native language switch. Library tests retain the existing eighteen-card pagination as the example collection grows. Reproducibility checks cover Story Formats, catalogue snapshot, classroom outputs, Story Studio, pinned imports, Forge homepage and InstantWiki. Isolated Chrome checks exercise all four new readers and editors, including alternative endings, Back, anchored guides and 390px mobile layout; screenshots are inspected. Physical iPad behavior is not tested.

## Two classroom additions · 2 December 2026

Added **Den sidste pille / The Last Pill** and **Hvem bliver i båden? / Who Stays in the Boat?**, based on the exact source article’s Dødelig sygdom and Overfyldt redningsbåd premises. Each language edition has 29 scenes, 16 independent endings and 16 routes of three decisions. Dialogue and branching are original. Both guides distinguish fictional certainties from medicine or rescue advice and offer an observer option for sensitive classroom discussions.

The six-story collection and twelve independently editable language editions include embedded original illustrations, unique IDs/IFIDs, aligned bilingual graphs, library membership, catalogue labels and Forge icons. Native TiddlyWiki language and save mechanics remain unchanged.

The focused run covered 196 tests without skips. All story, bilingual graph, composition, editor, save/reopen and reader checks passed. Three library tests assumed external examples were on the first page; the expanded catalogue now requires the existing source filter. These test assumptions were corrected and checked separately. No production pagination change was needed.

Isolated Chrome checks passed for all four new readers and editing editions: collection links, three decisions, distinct endings, Back, guide anchors, 390px mobile layout, native UI language and preserving a focused local edit. Desktop/mobile screenshots were inspected. Story Formats, catalogue snapshot, classroom outputs, Story Studio, pinned imports and Forge homepage pass reproducibility checks. Physical iPad behavior was not tested.

## Robin Hood classroom addition · 2 December 2026

The fourth dilemma is **Robin Hood – pengenes pris / Robin Hood – The Price of a Gift**:
29 scenes, 16 independent endings and 16 routes of exactly three decisions per
language. The collection now contains 102 scenes, 47 endings and 93 routes per
language. The exact Kristeligt Dagblad source premise is retained: all robbery
proceeds go to a children’s home and reporting risks the children’s support.
Characters, amount, dialogue, later decisions and consequences are original;
the guides explicitly distinguish the fictional case assumptions from legal guidance.

Both editions use the existing classroom reader, native language selection,
copy/import and complete wiki save flow. Each has a separate ID and IFID;
the English source retains the same branch graph and a translationOf reference.
The shared illustration is embedded for offline reading. The prior three stories,
IFDB snapshot and reader/editor mechanics are unchanged. Only the classroom
membership and the displayed story count change in the shared interface.

The focused suite covered 170 tests with no skipped checks. After correcting
the legacy count assertion, the affected 32-test recheck passed with zero
failures; all remaining tests had passed in the full run.

The expanded tests traverse every branch, compare bilingual mechanics, verify
source/build/import equivalence, retain existing drafts while switching language,
and edit/save/reopen all eight classroom editions with artwork and other stories
intact. A legacy direct-library assertion was updated to derive the importable
example count from the curated examples instead of hardcoding the old count.

An isolated Chrome check exercised the Danish and English collection, three
reader decisions, Back, a different ending, anchored guide and 390px mobile
layout. Desktop and mobile screenshots were visually inspected. The build
checks cover Story Formats, the offline catalogue, both classroom collections,
Story Studio and pinned Twine imports. No new runtime or external asset
requests are introduced by this story.

Earlier release records follow.

## English classroom stories and live demo language · Story Studio 0.5.0

All three classroom stories and teacher guides now have complete English
editions: 73 scenes, 31 endings and the same 77 playable routes as the Danish
originals. The translations have separate project IDs and IFIDs, preserve the
original choices and consequences, and retain the Danish setting and source
credits. The public collection, teacher guide, reader controls and editing
destinations are available in both languages.

The wiki's native language control determines which public collection, teacher
guide and editor links Twister opens. The standalone classroom pages use that
language without adding a separate language menu.

The classroom library opens the three editions matching the wiki's UI
language. Its language filter can show either language or both. Switching UI
language updates the collection, language labels, licence wording and public
links while preserving existing projects and focused edits. Choosing an
English library copy adds an independent English project to the same wiki.

The demo banner observes the normal `$:/language` wiki change event. It updates
status, explanatory text, edition name, customization link and the address's
`lang` parameter without navigating, rebuilding the iframe or rewriting story
content. Tests exercise actual wiki events, da → en → da, focused scene text
and names, iframe replacement and browser page-cache lifecycle.

The focused release suite passes **163 tests, 0 failures, 0 skipped** with
jsdom 26.1.0; the three Forge homepage checks also pass (**166 total**).
The release gate includes the demo regression tests. The English route tests
traverse every branch with the real session engine and check backward
navigation. All six full classroom editions pass edit/save/reopen checks with
their bundled editor. Generated Story Studio, readers, collections, guides,
Forge homepage and InstantWiki match their sources. The IFDB snapshot is
unchanged.

## Direct classroom editing · Story Studio 0.4.1

Each classroom story now has a complete Twister edition that opens its own
start scene under Write. The teacher guide and public readers link to those
editions through **Redigér historien i Twister**. Project JSON remains an
internal exchange artifact. In an existing wiki, the library's explicit copy
action continues to create the editable project alongside existing stories.

The focused Twister suite passes **144 tests, 0 failures, 0 skipped** with
jsdom 26.1.0; the three Forge homepage checks also pass (**147 total**).
The new edition checks cover all three stories in both UI languages, the
complete Twister plugin set, and the guide/reader destinations. For each story,
the actual bundled widget edits a focused scene field, invokes normal
`tm-save-wiki` / `$:/core/save/all`, reopens the resulting HTML and edits/saves
again. Story branches, artwork, themes, every plugin, an additional story and
teacher notes survive both saves. These are DOM and native serialization
checks; browser download behavior is checked separately.

The redundant motion button and its manual state have been removed from the
shared reader. The published CSS respects `prefers-reduced-motion` directly.
Classroom tests verify that the control stays absent through choices, Back and
Restart. Generated plugins, classroom pages, Forge homepage, InstantWiki,
original Twine examples and the library snapshot pass their build checks.

## Classroom dilemmas · Story Studio 0.4.0

The three Danish classroom stories add 73 scenes, 31 distinct endings and 77
complete routes. Every route has three or four substantive decisions. The
first scene offers four alternatives; later scenes offer two or three.

The focused Twister suite passes **139 tests, 0 failures, 0 skipped** with
jsdom 26.1.0. It traverses every story route with the real session engine,
checks backward navigation and alternative futures, validates generated
project/Tiddler/native HTML round trips, and tests the classroom controls,
reduced motion, native fullscreen calls and iframe behavior. A permanent
library DOM test exercises Home → Classroom dilemmas → read → explicit copy,
preserves the original draft and leaves the collection filter correctly.

Story Studio, Story Formats, the classroom collection and the original Twine
example builds pass their reproducibility checks. The IFDB snapshot is
unchanged; its example section adds the three native stories. All imagery is
embedded in readers and library payloads, with provenance in
`stories/dilemmas/assets/README.md`. See the [collection documentation](../stories/dilemmas/README.md).

## Story library release · 0.2.0 · 2026-12-01

The [story library](twister-library.md) adds a dated offline catalogue of
3,440 IFDB entries, persistent bookmarks and five reviewed direct imports.
The focused suite exercises real TiddlyWiki serialization, both Twister entry
points, local search and filters, bookmark persistence, original engine
templates, source metadata, license notices and import conflict handling.
The curated imports open as separate projects using the existing Twine HTML
and Twee parsers.

A Chromium run imported, played and exported The Basics of TBC, Setting and
Showing Variables in Chapbook, and Keep of the Mad Wizard using the library.
It also opened and exported an imported copy of the Spring Thing HTML of
One King to Loot them All. The Spectrap's original Twine HTML imported as
editable source, but its Harlowe 1.2.2 reader did not render in the sandboxed
preview. Its catalogue card links to the original and the source.

## Original editions and plugins

All 45 plugin and theme packages in the base registry remain byte-for-byte
unchanged. There are no changes to existing plugin source files, themes,
languages, the core, the assembler or the demo loader. The existing publisher
tests are unchanged. Catalog and homepage changes add Twister; the plugin
registry adds the two new packages.

Story Studio's shadow titles were compared with every package in the original
registry: no collisions were found. Its CSS is scoped to its own workspace.
Its publication adapter has its own module title, registers no original startup
handlers and does not replace the live `$tw.wiki`. The installed SitePublisher
version is checked only when Twister invokes that adapter. Building the adapter
also verifies the original source checksum.

## Automated results

The source suite uses the same file selection as the repository's feature-PR
workflow, excluding only `tests/forgeshare.test.mjs`. Optional existing browser
tests remain disabled. Twister's DOM checks were enabled with **jsdom 26.1.0**.
The full-suite snapshot below precedes the keyboard-save follow-up described
below.

| Checkout | Tests | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: |
| Unchanged base commit | 950 | 914 | 25 | 11 |
| Twister change, including imported examples | 1,013 | 977 | 25 | 11 |

The failing test names are identical in both checkouts. **All 63 added tests
pass; no additional failure is introduced.** Existing failures concern ABC
source/distribution expectations, missing Repertoire catalogue presentation,
ForgeShare server checks in this environment, and PDF Publisher metadata and
output expectations. They have not been fixed by changing the original
plugins as part of Twister.

The added tests cover native storage as separate tiddlers, scene ownership,
conditions and effects, Back/restart/checkpoints, Twee and HTML round trips,
preservation of imported runtimes, exact bundled runtimes and license notices,
inert import, literal text/title handling, opaque-origin previews, publication
data boundaries, and source/adapter isolation. Integration tests use the real
TiddlyWiki 5.4.1 core and actual Slideshow and AniMus packages. They verify a
Slideshow publication without presenter notes and an AniMus production with
its child scene and embedded recording.

Assembler tests build the real edition, check dependency closure and shadow
conflicts, remove all example tiddlers, and verify that native writing and
publication remain available after removing media tools and Twine runtimes.

Two actual imported stories have separate editable example editions:
**Quack of Duckness** (Leon Arnott, Harlowe 3.2.2) and **Histoire de couloirs**
(lightlogic, SugarCube 2.37.3, labelled text adaptation without one photograph).
Their checks verify pinned originals, rights evidence, reproducible inert import,
passage/CSS/JavaScript preservation, original runtime bytes outside story data,
HTML/Twee round trips, and both routes to each story's endings. Both examples
also assemble in Danish and English UI modes while preserving their own story
language. A combined-wiki check stores both alongside the two native stories
and verifies that editing one leaves the other three unchanged.
See [source and reproduction details](twister-examples.md).

The genuine SugarCube, Harlowe and Chapbook engines also start and follow links
in a simulated opaque-origin document. SugarCube Back is checked. Chapbook's
unchanged module script is evaluated in that document's own realm because
jsdom does not start module scripts automatically.

The Story Studio and Story Formats reproducible-build checks, the generated
Forge homepage check and `git diff --check` pass.

### Keyboard-save follow-up before publication

The editor now flushes focused text and scene-name fields before the configured
Ctrl/Cmd+S shortcut reaches TiddlyWiki's ordinary saver. The handler belongs to
the Twister widget; it does not replace the core shortcut or any existing plugin.
A stored-project comparison also prevents a save from overwriting another
editor's changes before the queued refresh is processed.

Seven additional behavioral checks use the real core keyboard actions and
`save/all` HTML serialization. They cover text and scene names under both
Ctrl+S and Cmd+S, retained focus and caret, unrelated typing, a competing edit,
and the initial save of a new project. The final focused run is **70 passed,
0 failed, 0 skipped**. This is DOM and serialization evidence; physical browser
downloads and iPad behavior remain separate checks.

Imported fixtures preserve their pinned upstream bytes, including whitespace.
Whitespace checks for authored changes exclude `fixtures/twine-examples`.

## Reproduce the focused checks

The regular source tests run with `npm ci --ignore-scripts` and `npm test`.
The DOM integration checks use optional, external test tooling so jsdom is not
a runtime dependency or bundled into any wiki:

```sh
npm install --prefix /tmp/twister-test-tools --ignore-scripts jsdom@26.1.0
node scripts/build-story-formats.mjs --check
node scripts/build-story-studio.mjs --check
FORGE_STORY_DOM_MODULE=/tmp/twister-test-tools/node_modules/jsdom/lib/api.js \
  node scripts/import-twine-examples.mjs --check
FORGE_STORY_DOM_MODULE=/tmp/twister-test-tools/node_modules/jsdom/lib/api.js \
  node --test tests/story-*.test.mjs tests/twister-*.test.mjs \
  tests/site-publisher-api.test.mjs
```

The dedicated `Verify Twister stories and imports` workflow runs these DOM checks
with the pinned build-only tooling; they are not silently skipped in that job.

## Browser and device acceptance

Node/DOM checks do not establish browser layout, download/save behavior or
physical iPad operation. Those checks must be reported separately. Music in an
AniMus publication may require an external soundfont; embedded recordings and
the silent example animation have a different dependency profile.

## Dansk

De 45 oprindelige plugin- og temapakker er uændrede byte for byte. Twister har
eget navnerum og en egen udgivelsesadapter. Der er ikke fundet titelkollisioner
med de oprindelige pakker, og adapteren ændrer ikke den levende wikis globale
objekt.

Den oprindelige kørsel med 63 nye tests består. Efter rettelsen af tastaturgemning
består alle 70 fokuserede tests uden fejl eller oversprungne tests.
Den samlede testkørsel ovenfor har de samme 25 fejl som en
separat, uændret checkout af base-committen. De eksisterende plugins er ikke
rettet for at skjule disse baseline-fejl. Browserlayout, download, gemning og
fysisk iPad-brug skal afprøves og beskrives særskilt fra Node/DOM-testene.
