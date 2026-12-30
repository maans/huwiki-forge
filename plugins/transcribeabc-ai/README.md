# TranscribeABC AI

A proof of concept that joins TranscribeABC and AI Forge: several voices from one recording.

`src/voices.js` measures which notes sound in every part of a bar (non-negative factorisation with fixed overtone patterns), in the browser. The list of notes is sent to the connection chosen in AI Forge, through ForgeShare's vault or with a session key. The model sorts the notes into voices and answers in JSON. Bar lengths are checked, wrong bars are sent back once, and the score is compared with the sound again. The recording itself is never sent, so models without hearing can be used too.

Build with `node scripts/build-transcribeabc-ai.mjs`. The recording *Two Lamps* is made by `node scripts/make-audiosuite-examples.mjs transcribeabc-ai`. The piece is written for Forge and played by a program.

Limits: no triplets, one key and at most 5 minutes. ForgeShare 0.1.19 gives an answer at most 2048 tokens, which a model with long reasoning may use up.
