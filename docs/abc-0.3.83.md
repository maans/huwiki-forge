# ABC Musik 0.3.83

Fix final double bars and repeat bars in the shared ABCJS engraving bundle.
ABCJS 6.7.2 moved only the first child of the final bar during staff alignment.
Its single pass also left earlier staves at earlier positions. In San Francisco,
the double bar after measure 36 split apart in Tenor Saxophone 1.

The patch first finds the common rightmost bar-stroke position, then moves each
complete bar with setX. Stroke spacing, repeat dots and attached annotations
stay together. Music, durations, source ABC and audio code are unchanged.
The build applies the patch idempotently and rejects an unknown vendor version.

Validation:

- Three node tests exercise the shipped alignment code, voice order, double
  bars, thick bars, repeat dots, annotations, empty voices and patch guards.
- The actual 68-measure San Francisco source was rendered in a DOM harness:
  384 cases, 2,064 systems; concert/written mode; all parts, four sections and
  TS1; page spans of 4, 6, 8, 12, 16, 24, 32 and 68 measures; boundaries
  before A, B, C and D. All final strokes aligned and all children retained
  their offsets. This harness uses approximate font metrics.
- scripts/abc-final-bars-browser-smoke.mjs provides the real-browser regression
  for the 17-part measure-36 failure at three widths and two transpositions.
  Run with playwright-core installed and CHROME_BIN set to a Chromium binary.

The fixture is an excerpt from the user's existing reconstructed score.
