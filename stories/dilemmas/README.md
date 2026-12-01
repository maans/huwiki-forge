# Dilemmaer til klassen · Twister

[Åbn samlingen](https://forge.xn--mns-ula.dk/stories/dilemmas/) · [Lærervejledning](https://forge.xn--mns-ula.dk/stories/dilemmas/vejledning.html)

Tre danske, illustrerede historier til en fælles tavle eller mindre grupper. Eleverne læser, drøfter og vælger sammen. Hvert forløb indeholder tre eller fire beslutninger. Afspillerens **Tilbage** og **Prøv et andet valg** genåbner faktiske tidligere valg; en alternativ vej erstatter den tidligere fremtid.

| Historie | Scener | Afslutninger | Mulige forløb |
| --- | ---: | ---: | ---: |
| De ekstra 5.000 kroner | 27 | 11 | 45 |
| Min ven søger jobbet | 25 | 12 | 16 |
| På vej til ulykken | 21 | 8 | 16 |

Alle første scener har fire muligheder. Senere valg har to eller tre. Ingen point, tidsfrister eller automatisk videregang. Browserens indstilling for reduceret bevægelse respekteres automatisk. Tekst og valgkort bevæger sig ikke.

## Brug og redigering

Læs direkte fra samlingen. **Redigér historien i Twister** i læseren eller lærervejledningen åbner en komplet Twister-wiki med den valgte historie klar under **Skriv**. Vælg **Flere muligheder → Gem wiki** for at gemme hele den redigerbare HTML-wiki med ændringerne.

I en allerede åben Twister-wiki findes historierne under **Dilemmaer til klassen** på startsiden eller i biblioteket. **Læs historien** åbner den uden at oprette et projekt. **Lav din egen kopi** tilføjer et selvstændigt redigerbart projekt uden at erstatte eksisterende historier.

De interne udvekslingsfiler er fortsat til rådighed for værktøjer; redigeringslinkene åbner en wiki. Hver histories `project.json` er et native `forge-story-1`-projekt. `story.json` er den samme fortælling som TiddlyWiki-tiddlers. `index.html` er en selvstændig læser med indlejret billede, CSS, historie og afspiller. Historien kan derfor læses uden netværk, når HTML-filen er hentet; navigationslinks til samlingen og lærervejledningen peger på hjemmesiden.

De rene, redigerbare fortællingskilder ligger i `source/`; byggescriptet tilføjer illustration og farvetema. Lærervejledninger ligger i `guides/`. Kildeangivelser og rettigheder findes i vejledningen og `LICENSE.txt`. Billedprompter og fremstillingsoplysninger ligger i `assets/README.md`.

## Byg og kontroller

Kør fra repository-roden:

```sh
node scripts/build-story-dilemmas.mjs
node scripts/build-story-studio.mjs
node scripts/build-forge-plugin-library.mjs
```

`build-story-dilemmas.mjs --check` kontrollerer de genererede projektfiler, tiddlers, læsere, forsiden og lærervejledningen mod de indtjekkede kilder. Det deler model, publiceringskode og læser med Twisters forhåndsvisning og HTML-eksport. Det henter ingen eksterne ressourcer.

De fokuserede tests `story-dilemmas.test.mjs` gennemspiller samtlige ruter med den faktiske sessionmotor, kontrollerer tilbagegang, forskellig konsekvenstekst, import og de genererede HTML-filer. `story-classroom-reader.test.mjs` kontrollerer klassevisning, reduceret bevægelse, fuldskærms-API, tilstandsgenoprettelse og adskillelse fra almindelige native historier. DOM-tests kræver jsdom 26.1.0 via `FORGE_STORY_DOM_MODULE`; det er et testværktøj og følger ikke med udgivelsen.
