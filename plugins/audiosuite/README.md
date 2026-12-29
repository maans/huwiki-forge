# AudioSuite · lokal prøve uden AI

[Thomas E. Tuoti (~well-noted)](https://well-noted.github.io/AudioSuite/) har skrevet AudioSuite. Originalens MIT-licens ligger i pluginets `license` og følger med i testpakken. Den uændrede kilde i `src/upstream-plugin.json` kommer fra ejerens AudioSuite-udtræk på Forge-grenen `feat/media-integration-phases` ved 70d89bb. Filen er kun en kildereference. Den har de gamle direkte udbyderkald og et tomt felt til en nøgle. **Installér kun de byggede testpakker i en ren prøvewiki.**

## Prøv det lokalt

1. Kør `node scripts/build-audiosuite.mjs` fra repositoryets rod.
2. Installér [AudioSuite](staging/plugin.json) og [Forge-tilføjelsen](../audiosuite-forge/staging/plugin.json) i en tom TiddlyWiki 5.4.1. Gem og genåbn. Undgå gamle konfigurationsfelter eller ændrede kopier af moduler, der kan overstyre en ny pakke. Bygget fjerner ingen data fra eksisterende wikier.
3. Følg [vejledningen](../audiosuite-forge/src/readme.tid). Brug en kort lokal lydfil. Bølgeformen kræver, at hele filen kan afkodes i hukommelsen.

Den lokale udgave har samme plugin-id som originalen og versionsmærket 0.0.3-forge.1. Byggescriptet verificerer originalens kontrolsum, fjerner indstillinger, begge udbyderkald, knap og genvej til transskription og retter tidsfelter, visning og optagelse af markeringer til millisekunder. Det fjerner også logning af lydadresser og hele noteobjekter. De sædvanlige funktioner til at åbne lyd fra en adresse findes stadig. Vælg kun lydkilder, du har tillid til.

[Forge-tilføjelsen](../audiosuite-forge/README.md) er valgfri. [Forsøget med tale](../forgeshare/experiments/audio/README.md) er en separat pakke. [Undersøgelsen af toner](../../research/audio/README.md) kører lokalt uden taleomformning. Ingen af pakkerne er i kataloget.

## Reproducerbare kontroller

- `node --test tests/audiosuite-local.test.mjs` kontrollerer licens, id, manglende nøglefelt og udbyderkald samt felter og tidskoder.
- `node scripts/audiosuite-browser-smoke.mjs` bruger en installeret Chrome og en lydløs MP3 fra FFmpeg. Prøvet på Mac med Node 24, playwright-core 1.66.1, Chrome 159 og TiddlyWiki 5.4.1. Angiv eventuelt stier med CHROME og FFMPEG. Et ledigt filnavn som argument skriver den danske prøvewiki uden MP3.
- Den danske og engelske prøve afspiller fra nabofilen, vælger filen til afkodning, flytter en markør, downloader med wikiens egen gemmebesked og genåbner kopien. Kontrollen afviser eksterne HTTP-kald. Den siger intet om Firefox, Safari, iPad, Drev eller kvaliteten af lyd fra mikrofoner.
