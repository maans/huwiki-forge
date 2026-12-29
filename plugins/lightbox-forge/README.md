# Lightbox: Forge additions (`$:/plugins/huwiki/lightbox`)

A separate plugin on top of Saq Imtiaz's Lightbox and Photo Gallery. Works in any TiddlyWiki, also offline and without TiddlyDock.

- Click an image in a tiddler to open all images in that tiddler. `no-lightbox` as a class, links, buttons and the editor are left alone. Switch: `$:/config/huwiki/lightbox/click`.
- Optional toolbar button that opens the images of a tiddler, for keyboard use.
- Danish texts for both upstream plugins and this one.
- `compat.js`: TiddlyWiki 5.4 sets the two scroll axes one after the other, which cancels smooth scrolling, so "next image" did nothing. Corrected for the lightbox only; does nothing in 5.5 (upstream PR #10196).
- `media.js`: plays WAV, WebM, AAC and FLAC tiddlers, which TiddlyWiki has no player for. Audio and video tiddlers whose `_canonical_uri` is Google Drive's own preview page are shown in a frame. TiddlyWiki's own player cannot play such an address.
