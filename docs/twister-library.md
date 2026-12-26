# Twister story library

Open **Bibliotek / Library** in Twister's Story Studio, or start at the
[standalone library entrance](https://forge.xn--mns-ula.dk/demo/?edition=twister-library&lang=da).
Both use the same editor, preview and publication tools.

## Search and import

The library includes 3,440 IFDB entries from 1 December 2026. Search title,
author or format. Filter by source, language and story format. An IFDB entry
with an unspecified format or language remains discoverable under **All**.
**Try an example** opens the short introductory story *The door in the tree*
directly in the reader without adding a project. **Make your own copy** creates
an editable story. Reviewed library examples also offer **Read story**, followed
by the same explicit copy action.
Bookmarks are stored in the current wiki and travel with **Save wiki**.

**Open on IFDB** links to the catalogue entry, where the reader can find links
to the publisher and downloads. Cards only offer **Import a copy** when the
reviewed story file is included and the button can import that exact story
directly. External listings keep their reading/source links and bookmarks;
they do not offer a generic file picker as if it imported the listed story.
**Sources with a license** shows entries with
reviewed reuse terms. **Ready for direct import** shows copies included with
the plugin. The **More options → Import** button accepts a local Twine HTML
or Twee file. Check the author's reuse terms before sharing a copy.

| Direct import | Source and terms |
| --- | --- |
| Quack of Duckness | Leon Arnott; public domain story, Harlowe 3.2.2 under Zlib. |
| Histoire de couloirs | lightlogic; CC0 story, SugarCube 2.37.3 under BSD-2-Clause. The Forge text adaptation omits one photograph. |
| The Basics of TBC | Leon Arnott; public domain story, original Harlowe 3.2.2 under Zlib. |
| Setting and Showing Variables in Chapbook | Twine Cookbook contributors; CC BY-SA 4.0, Chapbook 2.3.1 under MIT. This exercise adds Twee metadata to the original passage source for the bundled engine. |
| Keep of the Mad Wizard | Felix Pleșoianu; Artistic License 2.0, SugarCube 2.24.0 under BSD-2-Clause, NovaCut under SIL OFL 1.1. |

[One King to Loot them All](https://ifarchive.org/indexes/if-archive/games/source/twine/#one-king-twine.zip)
and [The Spectrap](https://github.com/alex-ball/if-twee) have external source
links and CC BY-NC-SA 4.0 terms on their cards. Their story files stay with their
publishers.

Import creates a separate project. The parser retains editable passages, macros,
CSS, JavaScript and the original HTML runtime when present. Source and license
links are stored in project metadata and in the `forge-library-source` extension
used by Twine HTML and Twee exports. Existing example wikis remain available.
See [example provenance](twister-examples.md) and
[additional library sources](../fixtures/twine-library/README.md).

## Classroom artwork

The 28 classroom entries link to the pictures published in
`stories/dilemmas/assets/` and `stories/filosofi/assets/`. The plugin does not
contain the image files, so library covers and copied stories need a network
connection to show them. The standalone classroom readers and their
`story.json` files keep embedded pictures and work offline.

## IFDB data and refresh

The library uses a bundled snapshot from the
[IFDB search API](https://ifdb.org/api/search). The query is `system:Twine`.
Snapshot fields include title, author, system, publication date, IFDB link
and available rating fields. They exclude descriptions, reviews, cover art,
and story files. IFDB contributors supply the data under
[CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/).
[IFDB's copyright notice](https://ifdb.org/copyright) explains the separate
licensing of the stories. External sources include live IFDB search, itch.io's
Twine directory and IF Archive's Twine sources.

To refresh the snapshot and rebuild the plugin and Forge indexes:

```sh
node scripts/update-story-library.mjs --fetch
node scripts/build-story-studio.mjs
node scripts/build-forge-plugin-library.mjs
node scripts/build-forge-home.mjs
```

The updater requests title-sorted JSON pages in sequence with a one-second
delay, deduplicates titles by IFDB ID and validates the complete result before
replacing the snapshot. Normal builds use the local snapshot. IFDB asks for
[low-volume API usage](https://ifdb.org/api/).
