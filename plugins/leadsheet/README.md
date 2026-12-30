# Lead Sheet

Melody, bass line and chord symbols from a recording, in the browser and without AI services. AudioSuite ABC shows the choice *Write* in its workshop when this plugin is installed.

- `src/hear.js`: Spotify's Basic Pitch (ICASSP 2022 model) rewritten in plain JavaScript with a small WebAssembly SIMD loop. It gives the same numbers as the original model within 0.00004.
- `src/basic-pitch-weights.txt`: the model's 35,697 trained numbers from `basic_pitch/saved_models/icassp_2022/nmp.onnx` at commit `fa5997af0a8210982619003269994a1be25eddf3`, unchanged, as little-endian float32 in base64.
- `src/lead.js`: notes, the melody and bass lines, bars, key, chords and ABC. No learned model.
- `src/ear.js`: what the workshop calls.

Build with `node scripts/build-leadsheet.mjs`.

Basic Pitch is Copyright 2022 Spotify AB, Apache License 2.0. See `LICENSE-basic-pitch.txt`. The code was rewritten for this plugin; the weights were not changed.

Measured on 54 small tunes played with recorded piano, guitar, accordion and strings: the bars were right in 49, the key in 54. In those 49, 96 % of the melody notes and 82 % of the bass notes were found, and 97 % of the chords had the right root and major or minor. The tunes are synthetic arrangements, some of them were used for tuning, and all begin on the first beat, so real recordings will do worse.

A real recording: a solo guitar blues in E with walking bass, three choruses and a held tempo in the second. With *Twelve-bar blues* all three choruses came out at 48 beats. The notes themselves have not been checked against a score.

Limits: church organ, dense sound, drums, whole bands and triplets. At most two chords in a bar.
