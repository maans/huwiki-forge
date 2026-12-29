# Fra en enkelt testtone til et ABC-udkast

Kør `node research/audio/probe.mjs` i et udviklingsmiljø med [@spotify/basic-pitch 1.0.1](https://github.com/spotify/basic-pitch-ts) og TensorFlow.js 3.21.0. Modellen læses fra den lokale npm-pakke. Ingen modeller er med i Forge. Der bruges hverken en lydtjeneste eller en optagelse. Testen laver en 440 Hz tone fra 0,500 til 1,500 sekunder i et to sekunders signal ved 22.050 Hz.

På Mac fandt modellen én hændelse med MIDI-tonenummer 69 fra 0,488 til 1,509 sekunder. Først udskrives de rå hændelser. Derefter laver draft.mjs et redigerbart ABC-udkast. Ved 120 fjerdedele i minuttet og 4/4 svarer tonen til to slag. Den oprindelige tid følger med separat. Det er en teknisk prøve og giver intet mål for nøjagtigheden på sang eller instrumenter.

- Vælg 2/4, 3/4 eller 4/4, tempo og placering af den anden ottendedel. 0,5 giver lige ottendedele og 2/3 giver et eksempel på swing. Udsnittet skal bestå af hele takter.
- Svage hændelser, tidsafvigelser og overlap giver bemærkninger. En pause kan derfor markere et hul, som skal efterses. Amplituden er ikke en sandsynlighed. Læs altid bemærkningerne sammen med noderne.
- Ingen gæt på akkorder, flere stemmer, toneart eller TAB. Ingen kobling til ABC-afspilleren endnu. En virkelig prøve kræver en optagelse, Måns har givet til formålet.

`node --test tests/audio-draft.test.mjs` tester fortolkningen uden at kræve modellen.
