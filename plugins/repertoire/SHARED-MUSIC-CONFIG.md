# Shared music plugins: local configuration

ABC 0.3.129, Repertoire 0.3.39, Music 0.3.18 and PDF Publisher 0.2.22
consolidate local music-reader changes without requiring the same song data,
setlists, or preferences in every wiki.

| Configuration tiddler | Values | Default |
| --- | --- | --- |
| `$:/config/huwiki/abc/EndingMode` | `tonic` (resolve generated backing to tonic), `written` (follow final written harmony), `none` (no forced ending) | `none` |
| `$:/config/huwiki/abc/DrivePdfRatios` | JSON mapping of Drive file IDs to aspect ratios, local to the wiki | empty |
| `$:/config/huwiki/repertoire/CapoScope` | `song` (share capo across sets), `set` (per-entry) | `set` |
| `$:/config/huwiki/repertoire/ViewMenu` | `direct` (direct source/presentation menu) | existing selector |

Configure these in each wiki, not in the distributed plugin. Do not copy
song data, files or local Drive identifiers into this repository.
When upgrading an existing customized wiki, back up the original, reconcile
its local plugin overrides against the replacement modules, remove only the
overrides that the shared implementation incorporates, and verify all other
tiddler fields remain unchanged. Test a separate copy before updating the
original, particularly playback, projector, printing, and set navigation.

Indian accompaniment presets use the recorded tanpura loops, with automatic
key-based or manual Sa and configurable drone tuning. The tabla rhythm is
currently a percussion-kit approximation, rather than a separately pitched
recording of a tuned tabla.
