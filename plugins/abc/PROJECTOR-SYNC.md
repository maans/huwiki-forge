# Shared ABC projector and mini mixer (2026-12-13)

The ABC Music plugin is shared by the Music and Repertoire editions. The portable
projector, song-view, lyric and transport modules were consolidated from the
current MusikWiki and Sangteam wikis. User-owned songs, recordings, PDF assets,
private wiki configuration and Sangteam-only styling were **not** imported.

The projector is available from the mini mixer. It supports manually selected
slides, song lines with optional playback follow, PDF/image sources, a separate
projector window, pause/blackout, and programme overviews when the Repertoire
plugin is installed. Music Edition works without Repertoire.

After modifying sources, rebuild with `node scripts/build-abc-ui.mjs`, verify
with `node scripts/build-abc-ui.mjs --check` and run the ABC tests. Both edition
manifests already load `plugins/abc/dist/plugin.json`.
