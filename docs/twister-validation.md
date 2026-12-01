# Twister integration validation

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

| Checkout | Tests | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: |
| Unchanged base commit | 950 | 914 | 25 | 11 |
| Twister change | 1,002 | 966 | 25 | 11 |

The failing test names are identical in both checkouts. **All 52 added tests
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

The genuine SugarCube, Harlowe and Chapbook engines also start and follow links
in a simulated opaque-origin document. SugarCube Back is checked. Chapbook's
unchanged module script is evaluated in that document's own realm because
jsdom does not start module scripts automatically.

The Story Studio and Story Formats reproducible-build checks, the generated
Forge homepage check and `git diff --check` pass.

## Reproduce the focused checks

The regular source tests run with `npm ci --ignore-scripts` and `npm test`.
The DOM integration checks use optional, external test tooling so jsdom is not
a runtime dependency or bundled into any wiki:

```sh
npm install --prefix /tmp/twister-test-tools --ignore-scripts jsdom@26.1.0
node scripts/build-story-formats.mjs --check
node scripts/build-story-studio.mjs --check
FORGE_STORY_DOM_MODULE=/tmp/twister-test-tools/node_modules/jsdom/lib/api.js \
  node --test tests/story-interop.test.mjs tests/story-reader.test.mjs \
  tests/story-formats.test.mjs tests/story-preview.test.mjs \
  tests/story-publisher.test.mjs tests/site-publisher-api.test.mjs \
  tests/twister-edition.test.mjs
```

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

Alle 52 nye tests består. Den samlede testkørsel har de samme 25 fejl som en
separat, uændret checkout af base-committen. De eksisterende plugins er ikke
rettet for at skjule disse baseline-fejl. Browserlayout, download, gemning og
fysisk iPad-brug skal afprøves og beskrives særskilt fra Node/DOM-testene.
