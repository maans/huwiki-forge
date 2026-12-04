# ABC Musik 0.3.82

This release adds the shared ensemble reader used by the reconstructed San Francisco arrangement. Ordinary ABC scores continue to use their existing reader and editing tools. No original plugin module has been removed.

The ensemble model is attached explicitly through `abc-ensemble-data`; the supported profile is `san-francisco-68-v1`. It provides part/group selection, written/concert notation, separate practice listening, range/section playback, ensemble repetitions, dynamics, a continuous playback cursor and the existing minimixer. Wide screens default to two pages; a horizontal continuous line is optional. The same reader expands into the music stand. Chord navigation seeks notation and sound together. Multiple systems on one page follow vertically; single-system pages retain the chosen vertical position.

The shared minimixer retains its voices, accompaniment, chords, YouTube, solo/mute, reverb, metronome and drone controls. Shift+Space targets the mixer’s score even in the sidebar, without moving focus or changing a slider. Ordinary Space and text entry keep their normal behavior. YouTube runs independently of score paging; cross-origin iframe keyboard events are not intercepted.

## Validation

Nine existing musician/Forge wikis booted with 0.3.82. Actual WebAudio playback and keyboard pause were checked in San Francisco in Bjarke, Birdland and Birdland Guitar. Source edits, mixture defaults, dynamics, page/line counts, two-page cursor ownership, chord seeking, horizontal motion, multiple-system following, MIDI and print handoff were checked during integration. The full Forge suite reports 1,055 passing tests, 22 existing failures and 120 skips; all 22 failures also occur in the unmodified baseline. The two added mixer ownership tests pass. Generated ABC source/package equality and the plugin registry/home build are checked separately.

This is not a new independent musical proofreading. Fifteen ambiguous slur endpoints remain unresolved. Ensemble MIDI exports the base 68-bar form, without extra C passes. Browser automation is not physical iPad or musician listening acceptance.

Repertoire 0.3.19 keeps the existing per-number source selector. Attached ensemble ABC appears as “Partitur (ABC)” alongside the existing score PDF, guitar PDF and guitar ABC. Its player owns one transport and mixer; adding a video reference updates the choices without restarting playback. Bjarke's guide uses two notation macros, and the original score PDF uses the existing PDF reader.

The follow-up validation passed all nine wiki browser checks with actual playback in Bjarke, Birdland and Guitar. The source-role regression test preserves the existing PDF/guitar choices; the guide check renders both examples and switches ABC → PDF → ABC without duplicate readers. The Forge homepage build now normalizes the vendored HTML's single CRLF line so the generated page and whitespace checks agree.
