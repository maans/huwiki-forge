# Imported Twine examples in Twister

Twister includes a small **Twine examples** gallery. Each example opens its own
editable wiki, containing one imported story. The main Twister edition keeps
its two native lighthouse stories as the starting material.

| Example | Author | Story language | Original format | Edition |
| --- | --- | --- | --- | --- |
| [Quack of Duckness](https://twine2.neocities.org/Quack_of_Duckness.html) | Leon Arnott | English | Harlowe 3.2.2 | `twister-quack` |
| [Histoire de couloirs](https://lightlogic.github.io/twine-stories/HistoiresCouloirs/) | lightlogic | French | SugarCube 2.37.3 | `twister-couloirs` |

Choose **Play** to read an example, **Write** to inspect or edit its original
passage source, **Publish** to export it, and **Save wiki** to keep an editable
copy. Changing the wiki's Danish/English interface does not translate or relabel
the story itself. Imported Harlowe and SugarCube macros remain in their original
languages; native Twister's choice forms are a separate authoring mode.

The examples are hidden from the main Forge homepage and linked through the
gallery. They still use the existing edition assembler and demo loader.

## Source and reuse rights

### Quack of Duckness

The official [Harlowe manual, “Example stories”](https://twine2.neocities.org/#introduction_example-stories)
identifies Leon as the examples' author and expressly places their prose and
Harlowe code in the public domain. The Harlowe engine and its bundled libraries
have separate licenses. Existing embedded notices remain in the original HTML;
the complete Harlowe 3.2.2 notice is also included with the imported project and
its exported story data, because the published original omitted that full notice.

The eight passages include the story, supporting passages and a character
creation example. Both story endings are exercised with the genuine Harlowe
3.2.2 engine. Twister preserves that engine instead of substituting its separately
bundled Harlowe 3.3.9 format.

The published original is pinned by SHA-256. Its source URL, author, IFID,
license evidence and complete original HTML are in
[the Quack fixture](../fixtures/twine-examples/quack-of-duckness/).

### Histoire de couloirs

The author's [pinned repository](https://github.com/lightlogic/twine-stories/tree/9a1820c1030a322924d144225b48ba9969d307c2)
expressly dedicates the story text, Twee, CSS, JavaScript and build scripts under
[CC0 1.0](https://github.com/lightlogic/twine-stories/blob/9a1820c1030a322924d144225b48ba9969d307c2/LICENSE).
SugarCube retains its separate BSD 2-Clause license.

This example is labelled a **text adaptation**: one photo element has been
removed from the right-hand corridor. The upstream photo credit was incomplete,
so the image has not been downloaded or bundled. The exact single replacement
is recorded in [the provenance file](../fixtures/twine-examples/histoire-de-couloirs/provenance.json).
The four original passages, French wording, names, positions, stylesheet,
JavaScript and IFID otherwise remain intact. Both routes reach the original
ending, `FIN.`, in the genuine SugarCube engine.

The fixture retains the unchanged original HTML, the prepared input, the pinned
Twee/CSS/JavaScript sources, the author's license and the engine's license.
Published story data was checked against that exact source revision.

## Actual import and repeatable builds

[The importer script](../scripts/import-twine-examples.mjs) uses Story Studio's
real `parseTwineHtml` and `model.toTiddlers` functions. It verifies source hashes
and parses HTML inertly: importing an example does not run its scripts or fetch
its resources. The generated `story.json` files contain ordinary editable story
and passage tiddlers.

The original IFID is preserved. The build assigns deterministic internal passage
IDs so rebuilding a pinned example does not rename its storage tiddlers. The
original HTML outside `tw-storydata` is retained as the runtime template. Publishing
replaces the story data while keeping that outer template unchanged. The temporary
in-memory storage shim used by sandboxed previews is not part of the published
reader.

To rebuild or verify the examples, install the build-only DOM tooling outside the
repository:

```sh
npm install --prefix /tmp/twister-test-tools --ignore-scripts jsdom@26.1.0
export FORGE_STORY_DOM_MODULE=/tmp/twister-test-tools/node_modules/jsdom/lib/api.js
node scripts/import-twine-examples.mjs
node scripts/import-twine-examples.mjs --check
node --test tests/story-quack.test.mjs tests/story-couloirs.test.mjs \
  tests/twister-examples.test.mjs
```

The dedicated [Twister workflow](../.github/workflows/twister.yml) runs these checks
with the native writing, media adapter and runtime integration tests.

## Several stories in one wiki

Separate example wikis keep the initial workspace small. They are an editorial
choice, not a storage restriction: a wiki may contain several projects. Story
and passage tiddler titles include the owning project's ID. Saving one project
only updates its own tiddlers.

The integration checks also place both imported examples alongside the two
native stories in one real TiddlyWiki store and verify that editing one leaves
the other three unchanged. The optional `forge-language` StoryData extension
preserves each story's language through Twister's HTML/Twee round trips; other
Twine editors may ignore this extension.

## Dansk

**Twine-eksempler** åbner to selvstændige, redigerbare wikis. Quack of Duckness er
på engelsk; Histoire de couloirs er på fransk og tydeligt mærket som tekstudgave
uden originalens ene foto. Forfatter, kilde og licens fremgår i hver wiki.

Begge er faktisk importerede Twine-historier med deres oprindelige afspillere.
De kan redigeres, afprøves, gemmes som wiki og udgives igen fra Twister. Værkstedets
danske/engelske brugerflade ændrer ikke fortællingernes sprog.

Flere historier kan stadig bo i samme wiki. De særskilte eksempelwikis holder
startfladen overskuelig; deres projekt- og scene-id'er holder indholdet adskilt.
