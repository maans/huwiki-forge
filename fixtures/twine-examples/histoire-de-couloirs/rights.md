# Histoire de couloirs — imported text adaptation

This is a small, complete French story by the GitHub author **lightlogic**.
It has four passages: `Start`, `gauche`, `droite`, and `piece2`. Both choices
lead to the author's ending. It was authored for **SugarCube 2.37.3** and
published with Tweego; it is not a new Forge story or a conversion to Forge's
native passage language.

## Original and source revision

- Published story: <https://lightlogic.github.io/twine-stories/HistoiresCouloirs/>
- Author's source: <https://github.com/lightlogic/twine-stories>
- Pinned commit: `9a1820c1030a322924d144225b48ba9969d307c2`.
- Original IFID, retained as the example's project ID:
  `91E5935C-6CD5-4D34-9E54-293F5412C6BC`.

`original.html` is the author's published HTML, saved without modification.
The original narrative, source metadata, stylesheet, script, README and
license are also saved without modification in `upstream/`, from the pinned
commit. `provenance.json` records every source URL and SHA-256 digest.

The four passage bodies, user stylesheet and user script in `original.html`
match those pinned sources after Tweego's removal of trailing newlines. The
published HTML is independently pinned by its own hash; the source commit
does not purport to be a Git commit of that generated HTML file.

## Story rights

The author's README explicitly dedicates the repository's **story texts,
Twee source, CSS, JavaScript and build scripts** to **CC0 1.0 Universal**.
See the unmodified `upstream/README.md` and complete `upstream/LICENSE`.

This permission covers the story material, independently of the runtime's
license. We retain the author's alias and source even though CC0 does not
require attribution. No unverified personal name is inferred from that alias.

## Exact text adaptation

The original README's image-credit table contains placeholder author and
source fields. This example therefore omits the image rather than asserting
that the repository's story-text license establishes the photograph's origin.
The photograph is not downloaded or redistributed.

In passage `droite`, exactly this image element is removed:

```html
<img src="./include/door_input_house_entrance.jpg" alt="A photo of a hallway and two doors" />
```

`prepared.html` is obtained by deleting the **single HTML-escaped occurrence**
of that element from `original.html`. Everything else remains byte-for-byte
unchanged, including the surrounding whitespace, the author's French spelling,
passage names, links, passage positions, CSS, JavaScript, IFID and runtime.
The stylesheet's original `.shazam:hover` effect still applies to its text.

The gallery and example start page call this a **text adaptation**. Selecting
Danish or English for the authoring interface does not translate the story.

## Runtime rights and import

The embedded **SugarCube 2.37.3** runtime is by Thomas Michael Edwards and is
licensed separately under **BSD-2-Clause**. The full runtime license is
retained in `LICENSE.runtime-BSD-2-Clause.txt`. The original HTML's runtime
and embedded third-party notices are preserved without reserialization.
Importing the story does not execute its scripts in the authoring wiki.

The original story JavaScript is `UIBar.destroy();`. It intentionally removes
SugarCube's standard sidebar, including its visible history controls; the
engine still maintains history. This behavior belongs to the source example.

Regenerate or verify the actual imported story tiddlers with:

```sh
node scripts/import-twine-examples.mjs histoire-de-couloirs
node scripts/import-twine-examples.mjs histoire-de-couloirs --check
```

The importer needs the development-only `jsdom` dependency. If it is installed
outside the repository, set `FORGE_STORY_DOM_MODULE` to its absolute
`jsdom/lib/api.js` path. It reads `prepared.html` with an inert parser and uses
the same Story Studio import functions as the editor. Its output belongs only
to the new `twister-couloirs` edition.
