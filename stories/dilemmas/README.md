# Dilemmaer til klassen · Twister

[Dansk samling](https://forge.xn--mns-ula.dk/stories/dilemmas/) · [Dansk lærervejledning](https://forge.xn--mns-ula.dk/stories/dilemmas/vejledning.html) · [English collection](https://forge.xn--mns-ula.dk/stories/dilemmas/en/) · [English teacher guide](https://forge.xn--mns-ula.dk/stories/dilemmas/en/guide.html)

Ti illustrerede historier på dansk og engelsk til en fælles tavle eller mindre grupper. Eleverne læser, drøfter og vælger sammen. Hvert forløb indeholder tre eller fire beslutninger. Afspillerens **Tilbage** og **Prøv et andet valg** genåbner faktiske tidligere valg; en alternativ vej erstatter den tidligere fremtid.

| Historie | Scener | Afslutninger | Mulige forløb |
| --- | ---: | ---: | ---: |
| De ekstra 5.000 kroner | 29 | 12 | 44 |
| Min ven søger jobbet | 25 | 12 | 16 |
| På vej til ulykken | 23 | 10 | 16 |
| Robin Hood – pengenes pris | 29 | 16 | 16 |
| Den sidste pille | 29 | 16 | 16 |
| Hvem bliver i båden? | 29 | 16 | 16 |
| Den sjette patient | 29 | 16 | 16 |
| Dommen og datteren | 29 | 16 | 16 |
| Under vagtens tvang | 29 | 16 | 16 |
| Et ønske, et ansvar | 29 | 16 | 16 |

De engelske udgaver hedder **The Extra 5,000 Kroner**, **My Friend Wants the Job**, **On the Way to the Accident**, **Robin Hood – The Price of a Gift**, **The Last Pill**, **Who Stays in the Boat?**, **The Sixth Patient**, **The Verdict and the Daughter**, **Under the Guard’s Coercion** og **A Wish, a Responsibility**. Hver oversættelse bevarer originalens scene- og valgstruktur, udfald, danske ramme og beløb. Den har sit eget projekt-ID og IFID samt `metadata.translationOf`, så begge sprog kan redigeres og gemmes side om side. Antallene i tabellen gælder for hver sprogudgave.

Alle første scener har fire muligheder. Senere valg har to eller tre. Ingen point, tidsfrister eller automatisk videregang. Browserens indstilling for reduceret bevægelse respekteres automatisk. Tekst og valgkort bevæger sig ikke.

## Brug og redigering

Læs direkte fra samlingen. **Redigér historien i Twister** i læseren eller lærervejledningen åbner en komplet Twister-wiki med den valgte historie klar under **Skriv**. Vælg **Flere muligheder → Gem wiki** for at gemme hele den redigerbare HTML-wiki med ændringerne.

I en allerede åben Twister-wiki findes historierne under **Dilemmaer til klassen** på startsiden eller i biblioteket. **Læs historien** åbner den uden at oprette et projekt. **Lav din egen kopi** tilføjer et selvstændigt redigerbart projekt uden at erstatte eksisterende historier.

Sproget vælges i TiddlyWikis værktøjslinje. Twisters brugerflade, demobanner og bibliotek følger wikiens sprogvalg, og bibliotekets links åbner den tilsvarende offentlige samling og lærervejledning. De engelske sider ligger under `en/`; deres **Edit this story in Twister** åbner den engelske historie i en komplet wiki under **Write**, og **More options → Save wiki** gemmer hele wikien.

De interne udvekslingsfiler er fortsat til rådighed for værktøjer; redigeringslinkene åbner en wiki. Hver histories `project.json` er et native `forge-story-1`-projekt. `story.json` er den samme fortælling som TiddlyWiki-tiddlers. `index.html` er en selvstændig læser med indlejret billede, CSS, historie og afspiller. Historien kan derfor læses uden netværk, når HTML-filen er hentet; navigationslinks til samlingen og lærervejledningen peger på hjemmesiden.

De rene, redigerbare fortællingskilder ligger i `source/` og `source/en/`; byggescriptet tilføjer illustration og farvetema. Lærervejledninger ligger i `guides/` og `guides/en/`. De to udgaver deler illustrationer. Kildeangivelser og rettigheder findes i vejledningerne og `LICENSE.txt`. Originalartiklen er ikke oversat eller genudgivet; oversættelserne omfatter de nye Twister-fortællinger og deres vejledninger. Billedprompter og fremstillingsoplysninger ligger i `assets/README.md`.

## Billedudgaver

Den aktuelle mellemstil bruger mørkegrøn pennestreg på lys baggrund, genkendelige personer, få ansigtstræk og et sparsomt antydet miljø. Alle 15 illustrationer i dilemma- og filosofihistorierne deler stilen. Billederne vises helt i det todelte layout på tablet, og dansk og engelsk bruger samme motiver.

| Udgave | Dilemmaer | Filosofi |
| --- | --- | --- |
| Aktuel mellemstil | [Billeder og dokumentation](assets/) | [Billeder og dokumentation](../filosofi/assets/) |
| Abstrakt/stiliseret | [10 bevarede billeder](assets/archive/2026-12-12-abstract/) | [5 bevarede billeder](../filosofi/assets/archive/2026-12-12-abstract/) |
| Malet | [10 bevarede billeder](assets/archive/2026-12-12-painted/) | [5 bevarede billeder](../filosofi/assets/archive/2026-12-12-painted/) |

Begge tidligere billedsæt er bevaret uændret med hver sin arkivmappe. Se billeddokumentationen for at skifte tilbage til en tidligere stil. Illustrationerne er AI-genererede; fortællingernes tekst, valg og udfald er bevaret gennem stilskiftene.

## Byg og kontroller

Kør fra repository-roden:

```sh
node scripts/build-story-dilemmas.mjs
node scripts/sync-philosophy-illustrations.mjs
node scripts/build-story-studio.mjs
node scripts/build-forge-plugin-library.mjs
node scripts/build-forge-home.mjs
```

`build-story-dilemmas.mjs --check` kontrollerer de genererede projektfiler, tiddlers, læsere, forsider og lærervejledninger på begge sprog mod de indtjekkede kilder. Det deler model, publiceringskode og læser med Twisters forhåndsvisning og HTML-eksport. Det henter ingen eksterne ressourcer.

De fokuserede tests `story-dilemmas.test.mjs` gennemspiller samtlige ruter med den faktiske sessionmotor, kontrollerer tilbagegang, forskellig konsekvenstekst, import og de genererede HTML-filer. `story-classroom-reader.test.mjs` kontrollerer klassevisning, reduceret bevægelse, fuldskærms-API, tilstandsgenoprettelse og adskillelse fra almindelige native historier. DOM-tests kræver jsdom 26.1.0 via `FORGE_STORY_DOM_MODULE`; det er et testværktøj og følger ikke med udgivelsen.

## Alle ti dilemmaer fra kilden

| Nr. i kilden | Kildens titel | Dansk bearbejdning | English adaptation |
|---|---|---|---|
| 1 | Lægens dilemma | Den sjette patient | The Sixth Patient |
| 2 | Returneringen | De ekstra 5.000 kroner | The Extra 5,000 Kroner |
| 3 | Vagten i koncentrationslejren | Under vagtens tvang | Under the Guard’s Coercion |
| 4 | Venskaber og forpligtelser | Min ven søger jobbet | My Friend Wants the Job |
| 5 | Dødelig sygdom | Den sidste pille | The Last Pill |
| 6 | Robin Hood | Robin Hood – pengenes pris | Robin Hood – The Price of a Gift |
| 7 | Aktiv dødshjælp | Et ønske, et ansvar | A Wish, a Responsibility |
| 8 | Overfyldt redningsbåd | Hvem bliver i båden? | Who Stays in the Boat? |
| 9 | Redderens onkel | På vej til ulykken | On the Way to the Accident |
| 10 | Dommerens kidnappede datter | Dommen og datteren | The Verdict and the Daughter |

Lejr- og dødshjælpsfortællingerne er til ældre elever og kræver lærerens vurdering af gruppen. Lejrfortællingen læses som tredjepersonsanalyse, aldrig som simulation. Dødshjælpsfortællingen handler om samtale og etiske forpligtelser, uden metoder eller udførelse. De særskilte vejledninger beskriver præcis, hvad der kommer fra kilden, og hvad der er tilføjet.
