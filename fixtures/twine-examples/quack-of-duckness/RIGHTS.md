# Quack of Duckness: original source and reuse

**Author:** Leon Arnott. The original story credits its writing date as
2020-08-22 and describes itself as a parody of Roger Firth's *Cloak of Darkness*.

**Original download:** <https://twine2.neocities.org/Quack_of_Duckness.html>.
`original.html` is the unmodified download, including all eight passages, the
original Harlowe **3.2.2** runtime, and its embedded third-party notices. Its
Twine compiler metadata says **2.3.13**. The official download has no exposed
canonical Git commit, so `provenance.json` pins the exact artifact with SHA-256.

## Story rights

The author's [official manual, Example stories section](https://twine2.neocities.org/#introduction_example-stories)
explicitly places both these example stories' prose and Harlowe source code in
the public domain. The statement distinguishes the story from the engine.
The declaration is recorded in `provenance.json`, together with a
[fixed revision of a matching source-documentation mirror](https://github.com/Codaea/harlowe-branch-default-2/blob/429955c296baf321fe73d6777df605e1c6bf22c9/miscdocs/examplestories.md).
The mirror pins supporting evidence; it is not presented as the source of the
downloaded story.

## Runtime rights

Harlowe is separately licensed under **Zlib**. `Harlowe-LICENSE.txt` is the
notice supplied in the [Harlowe 3.2.2 Story Format Archive entry](https://videlais.github.io/story-formats-archive/official/twine2/harlowe/3.2.2/LICENSE).
The exact notice hash and source URL are recorded in the provenance file.
The embedded almond and es6-shim MIT notices remain in the original HTML.

Twister does not claim authorship of the story or runtime. No story text,
macros, stylesheet, or JavaScript has been adapted. The imported project keeps
the original runtime template, so publication can run the exact original
version without downloading a newer engine. Rebuilt story data is generated
from the editable tiddlers; stable Forge IDs and provenance are editor data.
The import also attaches attribution and the complete engine notice in an
inert `forge-example-notices` story-data extension, so these notices accompany
subsequent standalone HTML and Twee exports without changing the engine.

## Rebuild and verification

Install `jsdom` as a build/test dependency outside this repository, then set
`FORGE_STORY_DOM_MODULE` to its absolute `jsdom/lib/api.js` path:

```bash
node scripts/import-twine-examples.mjs quack-of-duckness
node scripts/import-twine-examples.mjs quack-of-duckness --check
node --test tests/story-quack.test.mjs
```

The generator checks the original file's hash before importing and parses
HTML inertly: it does not execute the story while importing it. Tests compare
every imported passage with the original and play the preserved runtime to
both endings in an isolated DOM. The story needs no external images, fonts,
scripts, or audio. Its optional link to Firth's original project is not
required to play.
