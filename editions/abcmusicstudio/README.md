# Forge · AbcMusicStudio

An independent Forge demo, not an official AbcMusicStudio edition. It uses
TiddlyWiki 5.4.1 with the upstream French language pack and Forge's upstream
Danish pack; English is built into the core. It starts in French. Use the
built-in language button to switch.

The two original demo tunes are ordinary ABC tiddlers. The optional
score embed sends only the selected tune to the documented AbcMusicStudio beta
player when activated. The full Studio and Backing Machine remain on
AbcMusicStudio. The handoff to the Backing Machine uses explicit copy and paste.

Open from the Forge catalogue, build a local HTML copy in Forge Assembler, or
choose **Save to Drive** on the Forge homepage for your own Drive copy. Do not
store personal accounts, links to private demos, or user content in this Edition.

## Local, notation-only scores

Use `<<abc-notation "ABC tiddler title">>` for an offline score without a
player. Add `heading:"no"` to hide the ABC title in the notation only.
The optional `tune` parameter is a zero-based index into a book of tunes.
This macro is independent of the Studio player and reads the same ABC tiddler.

The sandboxed widget uses the unmodified abc2svg 1.22.1 `abc2svg-1.js` from
the npm package of the same version (SHA-256
`f2be35c13279fef44cf199fa79e16b5f3a6160a8b48b14163cb8d2af74bef5c6`).
It is base64-encoded in the plugin's replaceable `vendor/notation-data`
tiddler; the adapter is `notation.js`. The plugin includes the upstream
license notices, and the same release's corresponding source from upstream
Fossil check-in `433aa441b7` is mirrored in
`vendor/abc2svg-1.22.1-source.tar.gz`.
