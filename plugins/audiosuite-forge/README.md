# AudioSuite Forge

Den valgfrie widget `<$forge-audio src="./fil.mp3"/>` bruger [AudioSuite](../audiosuite/README.md) til at markere en passage i en gemt note. `src` kan også være titlen på en medietiddler med en relativ adresse, eller på en lydtiddler, der ligger i wikien. Med `note="Min note"` gemmes tiderne i den angivne eksisterende note. Behold en note pr. optagelse og udsnit. [Dansk og engelsk vejledning](src/readme.tid).

En lokal HTML-fil kan afspille nabofilen direkte. For at få adgang til lyddata til bølgeformen skal brugeren selv vælge samme fil i browserens vindue. Filnavnet kontrolleres. To filer med samme navn kan stadig have forskelligt indhold. Tidsfelter gemmes i wikien. Den midlertidige adresse bliver i browseren. Den nye betjening og editorens vigtigste knapper er oversat. De øvrige originale AudioSuite-visninger og originalens håndbog er fortsat på engelsk.

## Lydfiler fra Drev i TiddlyDock

En relativ adresse i en app åbnet fra Drev peger ikke på wikiens mappe i Drev. Derfor stopper Forge-widgetten her med en forklaring, når den møder TiddlyDock.

Forslaget er en valgfri funktion i TiddlyDock, der på brugerens anmodning leverer lyd til editoren for én allerede valgt medietiddler. Genbrug de eksisterende kontroller af bruger, wiki, filversion og læseret. Afvis en anden fil, for stor afkodning eller manglende adgang. Værten styrer levetiden for lyddata og frigiver dem, når editoren lukkes. Udlever ingen Google-loginoplysninger eller generel filadgang. Afprøv først med to konti og en tilbagekaldt deling. Der er ikke ændret noget i TiddlyDock. Lyd, der ligger inde i wikien, virker også der.

## Tak

Bygger på [AudioSuite](https://well-noted.github.io/AudioSuite/) af Thomas E. Tuoti (well-noted), MIT-licens. [Tråden på Talk TiddlyWiki](https://talk.tiddlywiki.org/t/audiosuite-podcast-player-audiobook-mode-waveform-editor-timestamped-note-capture-for-tiddlywiki/15248).
