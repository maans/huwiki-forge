# Forge · AbcMusicStudio

An independent Forge demo, not an official AbcMusicStudio edition. It uses
TiddlyWiki 5.4.1 with the upstream French language pack and Forge's upstream
Danish pack; English is built into the core. Startup follows the Forge language (Danish or English). Add `&lang=fr` to
the demo link for French, or switch using TiddlyWiki's language button.

The two original demo tunes are ordinary ABC tiddlers. The optional
score embed sends only the selected tune to the documented AbcMusicStudio beta
player when activated. The full Studio and Backing Machine remain on
AbcMusicStudio. The beta player's **Play with the Backing Machine** button
opens the displayed tune in a new tab without copying and pasting. **Copy ABC**
remains available separately.

Open from the Forge catalogue, build a local HTML copy in Forge Assembler, or
choose **Create on Drive** on the Forge homepage for your own Drive copy.
This uses the TiddlyDock web app with Google sign-in and the appropriate Drive
permissions, without requiring a Marketplace install. Use its **Open** document
to reopen the same file. Marketplace installation adds **Open with → TiddlyDock**
in Drive. Do not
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
