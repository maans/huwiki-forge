# Twister integration validation

## Story library release · 0.2.0 · 2026-12-01

The [story library](twister-library.md) adds a dated offline catalogue of 3,440
IFDB entries, two direct import examples, persistent bookmarks and deliberate
file/URL import. All added code remains inside Story Studio. A comparison with
published commit `39e0d747bb130fc4d0e1044137c4a4cbb757387f` finds no changes to any
other plugin, theme, language, core, assembler or demo-loader file.

The final focused run is **103 passed, 0 failed, 0 skipped**, including the
original 70 checks and 33 library checks. It exercises real TiddlyWiki
serialization, both actual example runtimes, the direct library edition,
catalogue refresh failures, bookmark ownership, keyboard focus, literal
untrusted labels, preserved provenance, fresh import IDs, edits made while an
import is loading, conflicts, cancelled downloads and two concurrently open
editor/library widgets. The final regression specifically keeps an active
library import panel intact when another widget changes the current story.

The full source comparison immediately before that final one-test follow-up
used the same file selection and jsdom tooling in a clean baseline worktree:

| Checkout | Tests | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: |
| Published baseline `39e0d747` | 1,020 | 984 | 25 | 11 |
| Library implementation, before final one-test follow-up | 1,052 | 1,016 | 25 | 11 |

The failed-test name multisets are exactly identical. No existing plugin was
changed to hide those failures. Reproducible Story Studio/Story Formats builds,
example import checks, catalogue checksum validation, the Forge homepage check
and authored whitespace checks pass. Browser interaction and physical iPad
behavior are separate from this Node/DOM evidence.

---

**2026-12-01 · base commit `f6c2a11fdb3f0f39e4a40e90df4369d8e2642601`**

This records automated integration evidence for the first Twister Edition. The
[reuse audit](twister-reuse-audit.md) explains the component choices and their
boundaries; [Story Studio](../plugins/story-studio/README.md) describes the user
workflow.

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
