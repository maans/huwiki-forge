# Genbrug fra Forge til Twister Edition

Twister er arbejdsnavnet for et selvstændigt skriveværksted til interaktive historier: skriv scener, forbind dem, afprøv læserens valg og udgiv historien fra samme TiddlyWiki. Twine er en import- og eksportmulighed. Det daglige arbejde kræver ikke Twine.

Denne gennemgang dækker **alle 20 editions, der fandtes i kataloget før Twister**, også de fem skjulte eksempelproduktioner, samt relevante plugins uden egen edition. Grundlaget er [kataloget](../catalog/editions.json), hver editions manifest, [pluginregistret](../library/plugins/registry.json) og den konkrete kode, der er angivet nedenfor. »Genbrug nu« beskriver implementeringen i denne ændring; »kræver forbindelse« og »muligt senere« beskriver arbejde, som ikke allerede følger af at installere et plugin.

**Alle eksisterende plugins skal forblive uændrede.** Tilpasninger og nye forbindelser ligger i Twisters egne plugins og navnerum. Genbrug betyder her at anvende originalernes funktioner, data og værksteder uden at omskrive dem eller overtage deres tiddlernavne. Denne regel gælder også de foreslåede senere forbindelser.

## Hvad Twister samler nu

Den nye del er **historiens model og arbejdsgang**: stabile scene-id'er, valg, betingelser, variable, konsekvenser, startscene, slutninger og udgivelse. Den ligger i [Story Studio](../plugins/story-studio/src/model.js), [editoren](../plugins/story-studio/src/editor.js), [læseren](../plugins/story-studio/src/reader.js) og [Twine/Twee-forbindelsen](../plugins/story-studio/src/interop.js).

De eksisterende værktøjer bruges til deres etablerede opgaver:

- **Graph/Vis-Network** tegner historiekortet. Twisters egne valg bestemmer forbindelserne; træk i kortet gemmer scenens placering.
- **Slideshow og PasteUp** laver præsentationer og billedopslag. En eksisterende præsentation kan indgå som indhold i en historiescene.
- **CutOut, AniMus og ABC** skaber dukker, bevægelse, replikker og musik. En AniMus-produktion kan vælges som indhold i en historiescene.
- **SitePublisher** leverer den eksisterende eksportlogik til understøttet wikiindhold, animationer, tegninger og indlejrede medier. Twister får sin egen adapter og kaldbare indgang; originalpluginet ændres ikke.
- **TiddlyWikis normale gemmefunktion, Forge Assembler og Plugin Library** bevarer den redigerbare wiki og lader forfatteren tilpasse værktøjskassen.

Det konkrete standardudvalg står i [Twisters manifest](../editions/twister/manifest.json). At værktøjerne følger med, betyder ikke, at deres komplette brugerflader skal ind i sceneeditoren: forfatteren vælger indholdet og åbner originalens eget værksted, når det skal ændres. Den tekniske forbindelse findes i [Story Studios publisher](../plugins/story-studio/src/publisher.js).

## 1. De ni kreative editions

| Edition og grundlag | Eksisterende funktion | Beslutning for Twister |
| --- | --- | --- |
| **Graph** — [manifest](../editions/graph/manifest.json), [Graph Studio](../plugins/graph-studio/dist/plugin.json), [Vis-Network](../plugins/flibbles-vis-network/dist/plugin.json) | Graf over tiddlers, forbindelser, placeringer og kontekstafhængig redigering. | **Genbrug nu:** samme Vis-Network-bibliotek til historiekortet. Twister ejer scenedata og valg; de generelle Graph-knapper er ikke automatisk en historieeditor. Den almindelige Graph-editor kan fortsat bruges til research og idekort. |
| **Slideshow** — [manifest](../editions/slideshow/manifest.json), [pakning](../plugins/slideshow/src/package.js), [læserudgivelse](../plugins/slideshow/src/site.js) | Præsentationer bygget af tiddlers, med layouts, PasteUp og medieafhængigheder. Har egen redigering og selvstændig læserudgave. | **Genbrug nu:** vælg en præsentation som sceneindhold, eller opret og redigér den i det eksisterende værksted. Hele præsentationen indlejres i én historiescene. **Kræver ny forbindelse:** at gøre hvert dias til en gren eller lade et klik inde i præsentationen ændre historiens variable. |
| **CutOut** — [manifest](../editions/cutout/manifest.json), [motor](../plugins/cutout/src/engine.js) | Dukker af dele, scener og animation; editionen samler også PasteUp, Slideshow, Theatre og tegnebro. | **Genbrug nu:** den eksisterende scenemotor under AniMus og understøttet publicering via SitePublisher. **Valgfrit:** CutOut–Excalidraw og eksempelpakker. Der er ikke behov for at bygge endnu en dukkeeditor i Twister. |
| **AniMus** — [manifest](../editions/animus/manifest.json), [projekter](../plugins/musical/src/projects.js), [replikker og optagelser](../plugins/musical/src/narration.js) | Et projekt forbinder scenedata, musik og filmforløb. Eksisterende værksted håndterer bevægelse, tidslinje, replikker og lyd. | **Genbrug nu:** opret animation i originalværkstedet, vælg projektet i en historiescene, udgiv gennem SitePublisher. **Kræver ny forbindelse:** valg på bestemte tidspunkter, automatisk næste historiescene ved filmens slutning og overførsel af historievariable til animationen. Indlejring alene giver ikke disse funktioner. |
| **Tegne** — [manifest](../editions/tegne/manifest.json), [tegneprojekter](../plugins/tegne/src/startup.js), [SVG-eksport](../plugins/site-publisher/src/drawing-export.js) | Excalidraw-tegninger som redigerbare tiddlers samt publicering af tegningen. | **Valgfrit:** kort, figurer, storyboard og rekvisitter. Bevar tegneoriginalen i wikien og brug et publicerbart billede/SVG i historien. React og Excalidraw skal kun følge med, når tegneværkstedet er ønsket. |
| **HUPin** — [manifest](../editions/hupin/manifest.json), [implementering](../plugins/hupin/dist/plugin.json) | Nåle og klikområder på billeder/SVG, bl.a. rektangler, ellipser og polygoner. Den eksisterende navigation sender `tm-navigate` til en tiddler. | **Oplagt næste udvidelse, men kræver forbindelse:** oversæt et billedområdes mål til en stabil historiescene, og lad valget gå gennem samme betingelser og konsekvenser som tekstvalg. Det er ikke tilstrækkeligt blot at vise HUPin-widgetten i læseren. Billedkort kan være lokale; geografiske onlinekort har særskilte netafhængigheder. |
| **HUPedia** — [manifest](../editions/hupedia/manifest.json), [skabeloner og visning](../plugins/hupedia/dist/plugin.json) | WikiText-artikler, faktabokse og felter til personer, steder, begivenheder, organisationer og begreber, med dansk/engelsk indhold. Specialformularer er knyttet til HUPedia-temaet. | **Valgfrit:** personkartotek, steder, tidslinje og verdensbeskrivelse. Genbrug felter og skabelonidéer i en passende Twister-visning frem for automatisk at skifte hele temaet. Fiktive personfelter bør tilpasses. Research kommer kun med i læserudgaven ved et udtrykkeligt indholdsvalg. |
| **AI** — [manifest](../editions/ai/manifest.json), [forbindelser](../plugins/ai/README.md), [opgavebibliotek](../plugins/ai/src/) | Eksisterende opgaver omfatter »CutOut – storyboard«, »Slideshow ud fra tiddlere« og »Importer en ChatGPT-fortælling«. Den sidste er en prompt om allerede importerede samtaletiddlers; den er ikke en automatisk historieimportør. | **Valgfrit:** idéarbejde, dialogudkast, alternative forløb og konsistenshjælp. **Kræver ny forbindelse:** en opgave, der kender Twisters schema, samt en gennemgåelig import af scener og valg. Lokal model er en mulighed, men kræver en separat kørende modeltjeneste. Kernefunktionerne skal være fuldt anvendelige uden AI. |
| **Musik** — [manifest](../editions/music/manifest.json), [ABC-lydvalg](../plugins/abc/src/sound-help.js) | ABC-noder, afspilning, mixer, MuseScore-import, undervisningssamlinger og publicering. | **Genbrug nu:** ABC som musikgrundlag for AniMus. **Valgfrit:** det fulde musikværksted og import af egne partiturer. Undervisningspakker og nodebanker er ikke nødvendige for at skrive en historie. Offline musik kræver den konkrete lydvurdering nedenfor. |

## 2. De to grundwikis

| Edition | Genbrug og afgrænsning |
| --- | --- |
| **Forge, landingswiki** — [manifest](../editions/forge/manifest.json), [forsidebygning](../scripts/build-forge-home.mjs) | Katalog, editionskort og download er den eksisterende distributionsvej. Twister tilføjes her som en almindelig edition. [Assembler](../assembler/assemble.mjs) og [komposition](../assembler/compose.mjs) samler kerne, plugins og indhold; [biblioteksbygningen](../scripts/build-forge-plugin-library.mjs) gør ekstra værktøjer installerbare. Dette kræver ikke en særskilt Twister-konto eller server. |
| **Grundwiki / TiddlyWiki + Forge Plugin Library** — [manifest](../editions/demo/manifest.json), [fælles biblioteker](../editions/shared/libraries.json) | Den almindelige TiddlyWiki er selve forfatterarkivet. **Genbrug nu:** tiddlers, native gemning og installation af valgte plugins. Twisters »Gem wiki« bruger den normale gemmehændelse; historier gemmes som tiddlers frem for i et parallelt privat browserlager. |

## 3. Fire specialiserede editions

| Edition | Relevant erfaring | Beslutning |
| --- | --- | --- |
| **Repertoire** — [manifest](../editions/repertoire/manifest.json), [værksted](../plugins/repertoire/README.md) | Startguide, personligt forsidevalg, ordnede sætlister og afvikling af en samling. | Gode mønstre for at starte et projekt og ordne indhold. Repertoiremodellen og nodevisningen er ikke historiens model og skal ikke være en standardafhængighed. |
| **Silba Ätno Repertoire** — [manifest](../editions/silba-atno-repertoire/manifest.json) | En konkret nodebog og samling oven på musik- og repertoireværktøjerne. | Relevans som eksempel på en færdig publikation. Nodebank og orkesterindhold skal ikke kopieres ind i Twister. |
| **Akustisk-Elektrisk Repertoire** — [manifest](../editions/akustisk-elektrisk-repertoire/manifest.json) | En anden konkret nodebog, med særlige stemmer og duoarbejdsgange. | Samme vurdering: genbrug fælles musik- og udgivelsesværktøjer ved behov, ikke hele produktionen. |
| **Shop** — [manifest](../editions/shop/manifest.json), [plugin](../plugins/shop/dist/plugin.json) | Skabeloner, kundeside og bestillingsopsætning. | Visuel præsentation kan inspirere en bogforside, men produkt- og ordrelogik hjælper ikke historiens valg. Ingen begrundelse for en standardafhængighed. Publicering sker gennem de relevante fælles eksportfunktioner. |

## 4. Fem skjulte eksempelproduktioner

Disse poster er markeret skjulte på Forge-forsiden. De er nyttige som særskilte eksempler og materialepakker, ikke som fem yderligere historiemotorer.

| Katalogpost | Hvad der kan genbruges | Placering i Twister |
| --- | --- | --- |
| **Turn Around — Beyond the Cave** — [manifest](../editions/turn-around/manifest.json) | Samspil mellem animation, replikker, musik, kamera og scener i en fuld produktion. | Åbn særskilt som inspiration; medtag ikke hele forestillingens lyd- og mediepakke i standardwikien. |
| **The Ship of Theseus** — [manifest](../editions/theseus-ship/manifest.json) | En fortælling i 14 scener, dansk/engelsk og rigt medieindhold. | Reference for sceneopdeling og flersproget produktion. Historieforgrening skal stadig modelleres særskilt. |
| **The Stick Orchestra** — [manifest](../editions/animus-orchestra/manifest.json) | Synkronisering af figurer og musik i AniMus. | Valgfrit eksempel til at lære animationsværkstedet. |
| **The Tinderbox / Fyrtøjet** — [manifest](../editions/animus-tinderbox/manifest.json) | Eventyr iscenesat som flere animationsscener. | Godt udgangspunkt for en valgfri øvelse: hvor kan læseren træffe et valg? Den eksisterende forestilling bliver ikke automatisk forgrenet. |
| **Greek harbour starter** — [manifest](../editions/animus-harbour/manifest.json) | Kulisse og begyndelsesscene, som forfatteren kan arbejde videre med. | Valgfri materialepakke. Har en mere direkte funktion som startmateriale end en komplet musical, men behøver stadig ikke ligge i alle historier. |

## 5. Relevante plugins uden egen selvstændig edition

| Plugin eller funktion | Eksisterende funktion og konkret brug |
| --- | --- |
| **SitePublisher** — [oprindelig publisher](../plugins/site-publisher/src/publisher.js), [medier](../plugins/site-publisher/src/media-export.js), [AniMus-eksport](../plugins/site-publisher/src/animus-export.js), [Twisters adapter-API](../plugins/story-studio/src/site-adapter-api.js) | **Genbrug nu:** eksportlogikken til understøttede artikler, tegninger, CutOut, AniMus og indlejrede medier. **Ny forbindelse i Twisters eget plugin:** en separat adapter genereres fra den uændrede publisher-kilde og egen `buildSite(entries, opts)`-API. Adapteren registrerer ikke originalens opstartshåndtering og erstatter ingen af dens tiddlers. Story Studio samler resultatet som `mediaHtml`. Originale SitePublisher-filer og pluginpakke forbliver uændrede. |
| **PasteUp** — [plugin](../plugins/pasteup/dist/plugin.json) | **Genbrug nu via Slideshow:** billed- og tekstkompositioner. En plakat kan være sceneindhold. Klik inde i pladen er ikke i sig selv et historievalg; samme adapterbehov som HUPin gælder, hvis klik skal ændre Twisters forløb. |
| **Theatre** — [plugin](../plugins/theatre/dist/plugin.json) | Ordnet afspilning af PasteUp-scener med varighed og bevægelse. Kan tilvælges til lineære indslag; Twisters standardpakke bruger den aktuelle AniMus-motor. Kobling mellem afspilningshændelser og historiegrene er særskilt arbejde. |
| **PDF Publisher** — [start og valg](../plugins/print-article/src/startup.js), [PDF-grundlag](../plugins/print-article/src/pdf-source.js), [output](../plugins/print-article/src/output-actions.js) | **Valgfrit:** trykt manuskript, storyboard eller en gennemspillet rute. Eksisterende udvælgelse af tiddlers og rækkefølge kan genbruges. En adapter skal vælge en bestemt historiepassagefølge eller nummerere grene og henvisninger; en statisk PDF udfører ikke historiens variable og betingelser. |
| **InstantWiki** — [dokumentlæsere](../plugins/instantwiki/src/readers.js), [importmodel](../plugins/instantwiki/src/model.js), [værksted](../plugins/instantwiki/src/widget.js) | **Valgfrit:** indlæs manuskripter og research fra bl.a. DOCX, ODT, HTML og tekstbaseret PDF. Import i den aktuelle wiki er lokal; oprettelse ud fra en ny edition kræver download. PDF-læsning er ikke OCR. Dokumentimport skaber indhold, ikke færdige grene og valg. |
| **ForgeShare** — [README](../plugins/forgeshare/README.md), [arbejdsgang](../downloads/forgeshare/HOWTO.md) | **Valgfrit samarbejde:** del samme wiki via en hjælper/server. Det er ikke automatisk sammenfletning af uafhængigt redigerede HTML-kopier. Medier i hjælperens filmappe bliver ikke automatisk en del af en gemt HTML-fil. Derfor ingen serverafhængighed i Twisters grundforløb. |
| **AniMus Video Export** — [MP4](../plugins/animus-video-export/src/mp4.js), [lyd](../plugins/animus-video-export/src/audio.js) | **Valgfrit:** trailer, animationssekvens eller lineær gennemspilning. En video er et muligt sceneaktiv eller markedsføringsmateriale; den bevarer ikke en histories valgmuligheder. |
| **Tegnebro, startmaterialer og musiktilvalg** — [CutOut–Excalidraw](../plugins/cutout-excalidraw/dist/plugin.json), [pluginregister](../library/plugins/registry.json) | Tegnebro, Kenney-materialer, havnekulisse, AniMus-oversættelser, MuseScore-import og musikundervisning installeres efter projektets behov. De komplette eksempelproduktioner og orkestrenes nodebanker bør fortsat være særskilte valg. |
| **Trim og temaer** — [Trim](../plugins/trim/dist/plugin.json), [Modern](../themes/modern/dist/theme.json) | Valgfri visuel tilpasning. Twisters editor bruger TiddlyWikis palette og sprog, så en ekstra designmotor ikke er nødvendig for det almindelige skriveforløb. |

## 6. Hvad »selvstændig« og »offline« betyder i praksis

**Historien kan skrives og udgives uden Twine.** Den native model, sceneeditor og læser håndterer tekst, indlejrede billeder, valg, betingelser og konsekvenser. Twine/Twee er udvekslingsformater. Importeret makrokode bevares som kilde og afvikles med et passende historieformat; den omfortolkes ikke stiltiende til native valg. Se [interop](../plugins/story-studio/src/interop.js) og [udgivelse](../plugins/story-studio/src/publisher.js).

**Medieeksport skal pakke faktiske aktiver.** Et link til en fil på en redigeringsmaskine eller en hjælper er ikke det samme som at have filen med. [Slideshow-eksporten](../plugins/slideshow/src/site.js) afviser bl.a. eksterne medie- og baggrundshenvisninger, som ikke er indlejret, og fjerner diasnoter. [SitePublishers medieeksport](../plugins/site-publisher/src/media-export.js) indlejrer understøttede medier og kontrollerer uegnede henvisninger. En understøttet, eksplicit indholdskilde er derfor en mere præcis kontrakt end »alle widgets fra hele wikien virker i læseren«.

**Musik er det væsentlige offline-forbehold.** Indlejrede replikoptagelser kan kopieres med animationen. ABC-musik kan derimod benytte en ekstern soundfont; SitePublishers [AniMus-eksport](../plugins/site-publisher/src/animus-export.js) har fortsat en ekstern standardadresse. [AniMus-læseren](../plugins/site-publisher/src/animus-viewer.js) kan fortsætte forestillingen uden musik, hvis lydmotoren fejler. ABC har også [alternative lydmotorer og lokale lydressourcer](../plugins/abc/src/sound-help.js), men det beviser ikke, at enhver eksporteret AniMus-scene har alt med. Kontrollér den faktisk udgivne læser uden netværk, med det valgte lydsetup; lov ikke generelt, at al AniMus-musik er offline, alene fordi HTML-filen er selvstændig.

**De tre gemmeformer har forskellige formål.** Læser-HTML indeholder den valgte histories publicerede indhold, ikke forfatterens projektnoter. Projekt-JSON bevarer historiedata, noter og læserklare `mediaHtml`-kopier; det pakker ikke automatisk de originale, redigerbare Slideshow-, PasteUp- og AniMus-projekter. »Gem wiki« bevarer hele værkstedet med historier, kildetiddlers og installerede værktøjer. [Forberedelsen af projekter](../plugins/story-studio/src/publisher.js) viser denne forskel direkte.

## 7. Tidme og TiddlyWikis officielle udvidelsesmodel

Brugerens Tidme-reference er undersøgt via den [officielle Tidme-side](https://oflg.github.io/Tidme/), [projektets GitHub-repository](https://github.com/oflg/Tidme) og dets [separate moduler](https://github.com/oflg/Tidme/blob/master/.gitmodules). Tidme er et projekt om inkrementel læring; `read`, `stats` og `fsrs4tw` er adskilte dele. Det er en ekstern reference og indgår ikke blandt de 20 Forge-editions.

Det mest relevante for Twister er **læsefladen og forbindelsen mellem originaltekst og uddrag**. [Tidme-read-visningen](https://github.com/oflg/Tidme-read/blob/ddba8aba93e50a0dd97c62f124342e449fc9a62e/ui/viewtemplate/body.tid) holder originaltekst og et lokalt kontekstpanel sammen. [Uddragshandlingen](https://github.com/oflg/Tidme-read/blob/ddba8aba93e50a0dd97c62f124342e449fc9a62e/buttons/annotation/sentence.tid) gemmer markeret tekst som en almindelig tiddler med kildeforbindelse og tekst omkring markeringen. [Valghandlingen](https://github.com/oflg/Tidme-read/blob/ddba8aba93e50a0dd97c62f124342e449fc9a62e/actions/selection.tid) holder den aktuelle markering i midlertidig UI-tilstand. [Kapitelvisningen](https://github.com/oflg/Tidme-read/blob/ddba8aba93e50a0dd97c62f124342e449fc9a62e/ui/viewtemplate/twpub/chaptertext.tid) samler ordnede tekstdele med indholdsfortegnelse og ankre. Der er ikke dokumenteret en historieredigeringsgraf i disse moduler.

**Muligt senere:** markér et forskningsuddrag og opret et sceneforslag med bevaret kilde-ID; vis original og udkast sammen. Forbindelsen skal ligge i Twisters eget navnerum, og forfatteren skal vælge, hvad der bliver offentlig scenetekst. **Intet fra Tidme kopieres eller installeres i denne ændring.** [Tidme-reads afhængigheder](https://github.com/oflg/Tidme-read/blob/ddba8aba93e50a0dd97c62f124342e449fc9a62e/plugin.info) omfatter læse-/læringskomponenter, og [opstarten](https://github.com/oflg/Tidme-read/blob/ddba8aba93e50a0dd97c62f124342e449fc9a62e/actions/startup.tid) ændrer global Dynannotate-konfiguration. Det er derfor ikke et neutralt standardtilvalg til et historieværksted.

TiddlyWikis egen dokumentation giver tre relevante arkitekturregler:

- [PluginMechanism](https://tiddlywiki.com/static/PluginMechanism.html) beskriver plugins som tiddlerpakker med egne navne og afhængigheder. Twister bruger eget navnerum og undgår at erstatte originalernes shadow-tiddlers.
- [WidgetModules](https://tiddlywiki.com/dev/static/WidgetModules.html) beskriver widgetters rendering, refresh og destruktion. Story Studios egen widget følger denne livscyklus og rydder graf og timer op ved afmontering.
- [HookMechanism](https://tiddlywiki.com/dev/static/HookMechanism.html) beskriver registrering og oprydning af hooks. En eventuel senere hook-baseret integration skal bruge disse udvidelsespunkter uden gentagen registrering ved hver rendering; det er ikke en begrundelse for at omskrive de eksisterende plugins.

## 8. Anbefalet rækkefølge

1. **Færdiggør det samlede skriveforløb:** native historier, kort, læser, Twine/Twee-udveksling og originalernes medieværksteder. Det er den konkrete Twister-ændring.
2. **Tilføj billedvalg med HUPin:** høj fortællingsværdi, men kræver en tydelig kobling til scenemål, betingelser og konsekvenser samt udgivelse af denne kobling.
3. **Tilføj et valgfrit verdensarkiv:** tilpassede HUPedia-skabeloner til personer, steder og begivenheder; behold et klart valg af, hvad læseren skal se.
4. **Tilføj dokument- og AI-hjælp som gennemgåelige forslag:** InstantWiki til eksisterende tekst og AI-opgaver, der kan foreslå scener og valg i det faktiske historieformat.
5. **Tilføj ruteudgivelser og samarbejde efter behov:** PDF/video af en valgt rute og ForgeShare til fælles redigering. Ingen af delene skal være nødvendigt for at skrive, gemme eller udgive sin første historie.

Twister bør eje historiens sammenhæng og valg og lade Forge-værktøjerne beholde deres specialiserede redigering. Det giver plads til både en lille teksthistorie og et større værk med billeder, præsentationer og animation uden at kræve, at forfatteren lærer alle editions først.
