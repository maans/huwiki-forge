# Music/Repertoire parity: shared code, private content stays on Drive

The two working Drive copies contain an older embedded ABC package plus local
module overrides. Importing either entire package would undo newer Forge work,
notably projected score following and score/reader improvements. The playlist
is therefore migrated into the shared Repertoire package, with only the required
inline mixer and in-place reorder hooks in the shared ABC package.

- General playlist selector, foldable rows, shared styling, keyboard and drag
  handles. A reorder keeps the active DOM row and mixer attached. The playlist
  sends a selection to the existing music book rather than starting a second
  player. No rehearsal playlist titles, folder identifiers, private media or
  attachments were copied. Starter editions are still clean; public example
  editions use their existing demonstration material.
- Authored, source-matched lyric anchors can now be reused by the projector's
  chord-sheet text view, including different performed visits to a repeated
  bar. Unverified or stale anchors fall back to the existing lyric source.
  This is not a port of the whole Drev projector or its YouTube driver.
- The Drive recording provider and shared YouTube transport are distinct
  follow-ups. The browser test for the playlist does not validate sound through
  the Drive Picker or a physical iPad.
