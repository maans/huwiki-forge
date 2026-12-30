# AudioSuite

[Thomas E. Tuoti (~well-noted)](https://well-noted.github.io/AudioSuite/) har skrevet AudioSuite. Originalens MIT-licens ligger i pluginets `license`. Den uændrede kilde ligger i `src/upstream-plugin.json` og er kun en reference. Den har de gamle direkte kald til en AI-udbyder og et tomt felt til en nøgle. **Installér kun den byggede pakke i `dist`.**

`node scripts/build-audiosuite.mjs` kontrollerer kildens kontrolsum, fjerner begge udbyderkald og nøglefeltet, og gemmer tider med millisekunder. Pluginets id er det samme som originalens. Versionen er mærket `0.0.3-forge.2`. Med `--check` kontrolleres, at pakkerne passer til kilderne.

De øvrige dele kan vælges til:

- [AudioSuite Forge](../audiosuite-forge/README.md): markér et udsnit af en lydfil i en note.
- [AudioSuite ABC](../audiosuite-abc/README.md): følg noderne i en optagelse.
- [Eksempler](../audiosuite-examples/README.md): tre syntetiske øveoptagelser med noder.

Prøv dem samlet i [demoen](https://forge.måns.dk/demo/?edition=audiosuite&lang=da).
