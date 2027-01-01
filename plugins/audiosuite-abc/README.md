# AudioSuite ABC

`<$forge-audio-score tune="Melodi" src="./optagelse.mp3"/>` viser noder fra [ABC Musik](../abc) sammen med en optagelse. [Dansk og engelsk vejledning](src/readme.tid).

- **Tider.** Det valgte stykke ligger i notens `start-seconds` og `end-seconds`, som AudioSuites bølgeform også bruger. Takternes tider ligger i `$:/huwiki/abc/recording-sync/<note>` i samme format som ABC Musiks egne optagelser: `{time, measure, visit}`. `visit` skelner mellem første og anden gang, en takt spilles.
- **Find takterne automatisk.** `src/align.js` sammenligner nodernes tonenavne og anslag med optagelsen (chroma og dynamic time warping) og flytter derefter hver taktstreg til det nærmeste tydelige anslag. Det kører i browseren uden model, nøgle eller netværk. Passer tonearten dårligt, prøves de fire mest sandsynlige transponeringer, fx ved kapodaster.
- **Tonekurve.** `src/listen.js` måler tonehøjden inden for 1,7 halvtoner fra hver skreven node, så flere stemmer kan følges samtidig. Den gætter ikke: Er tonen ikke tydelig, er kurven tom. En helt anden tone end den skrevne vises altså ikke.
- **Målt på de syntetiske eksempler:** alle takter inden for 40 ms i de tre eksempler med anslåede toner, uden støj og med tydelig rumklang. I *Bøjede toner*, som har lange, glidende toner, lå én af otte takter 0,3 s forkert. Tonehøjden rammer inden for få cent. Kraftig støj og stærke tempoændringer giver fejl på enkelte takter. Kvaliteten på rigtige optagelser er ikke målt endnu.
- **Video.** `src` kan være en videofil eller et YouTube-link. `src/youtube.js` styrer YouTubes egen afspiller, som altid er synlig. YouTubes regler forbyder at hente videoen, at skille lyden fra og at lægge anden lyd til, så lydbølge, tonekurve og *Noder/Begge* findes ikke dér. Brugeren kan vælge sin egen fil med samme indspilning. Den bruges kun i browseren og gemmes ikke.
- **Anden rækkefølge.** Spilles en anden rækkefølge end noderne, gemmes den i `repertoire-audio-order` med `audio-order: played`.
- **Grænser.** Højst 10 minutter ad gangen. Tempoet må svinge mellem cirka det halve og det dobbelte af gennemsnittet. D.C., D.S. og coda følges ikke af sig selv, men kan trykkes ind. En forkert melodi giver en advarsel, men takterne placeres alligevel og kan fortrydes.

Kontrol: `node --test tests/audiosuite-abc.test.mjs` og `CHROME=… node scripts/audiosuite-edition-browser-smoke.mjs`.

## Tak

Bygger på [AudioSuite](https://well-noted.github.io/AudioSuite/) af Thomas E. Tuoti (well-noted), MIT-licens. [Tråden på Talk TiddlyWiki](https://talk.tiddlywiki.org/t/audiosuite-podcast-player-audiobook-mode-waveform-editor-timestamped-note-capture-for-tiddlywiki/15248).
