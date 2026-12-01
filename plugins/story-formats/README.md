# Story Formats for Forge

This independent TiddlyWiki plugin bundles the genuine **Harlowe 3.3.9**,
**SugarCube 2.37.3** and **Chapbook 2.3.1** HTML player templates. A story editor
can publish an existing format's language without depending on the Twine editor
or making a network request for a runtime.

## Runtime contract

Each runtime is an inert `application/json` tiddler:

```text
$:/plugins/huwiki/story-formats/Harlowe/3.3.9
$:/plugins/huwiki/story-formats/SugarCube/2.37.3
$:/plugins/huwiki/story-formats/Chapbook/2.3.1
```

Parse its text with `JSON.parse`. The object includes `name`, `version`, `source`,
`author`, `description`, `license`, `licenseText` and `provenance`. `source` is the
upstream player template, unchanged. It contains the standard `{{STORY_NAME}}`
and `{{STORY_DATA}}` publication placeholders. The index is the JSON tiddler
`$:/plugins/huwiki/story-formats/index`.

Consumers must use an exact named version unless they explicitly implement and
report a compatibility policy. Bundling a runtime does not translate macros
between formats or make a native Forge story compatible with another language.

**Include `licenseText` in published output**, in addition to preserving all
notices already present in `source`. It is also available in the separate
`$:/plugins/huwiki/story-formats/licenses/<Name>/<version>` tiddler. Harlowe uses
the Zlib license, SugarCube uses BSD-2-Clause, and Chapbook uses MIT. Forge's
packaging code uses MIT. The engines' compiled sources retain their original
third-party notices.

Twine-specific editor hooks (`setup` and `hydrate`) and relative editor icon
paths are intentionally omitted from the JSON runtime records. Their complete
original distribution files are preserved under `vendor/`. Installing this
plugin executes no format code: it contains no JavaScript modules or startup
hooks. User-imported `format.js` files must never be evaluated using this build
tool or in the story editor.

## Provenance and reproducible builds

`sources.json` pins every downloaded file by SHA-256. The original `format.js`
files come from Twine's official repository, commit
`2c3b80144ba6f1fe9d8a4e5e11a2349ba55fc310`, rather than the Twine editor's
GPL-licensed application code. The separately licensed format metadata and
upstream license files establish the licenses used here.

Chapbook's license is pinned to its upstream 2.3.1 commit. SugarCube's license is
from the same pinned Twine distribution. Harlowe's own format metadata declares
`Zlib`; its full notice is vendored from the official Harlowe repository and
hash-pinned because that repository's published license URL names its default
branch. A changed upstream file is rejected by the build's checksum gate.

Build entirely from the checked-in source files:

```sh
node scripts/build-story-formats.mjs
node scripts/build-story-formats.mjs --check
```

To retrieve the same pinned bytes again, explicitly run:

```sh
node scripts/build-story-formats.mjs --fetch
```

The build checks every original file's digest **before** reading a trusted
`window.storyFormat(...)` wrapper in an isolated Node VM. The VM has no network,
filesystem, timers or Node globals, disables dynamic code generation and has a
short execution timeout. It only captures the format registration; it does not
run the HTML player, editor hooks or story data. The build is deterministic and
does not inject timestamps. Updating a runtime requires deliberately updating its
version, URLs, digests and license provenance.

Primary sources:

- Twine distribution: <https://github.com/klembot/twinejs/tree/2c3b80144ba6f1fe9d8a4e5e11a2349ba55fc310/public/story-formats>
- Harlowe: <https://foss.heptapod.net/games/harlowe/>
- SugarCube: <https://github.com/tmedwards/sugarcube-2>
- Chapbook: <https://github.com/klembot/chapbook/tree/6192d1ce1b2304de6f3fde590fa400c0664b5ea0>
- Twine format specification: <https://github.com/iftechfoundation/twine-specs/blob/master/twine-2-storyformats-spec.md>
