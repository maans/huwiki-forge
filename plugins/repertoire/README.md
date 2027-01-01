# Repertoire

A TiddlyWiki 5 repertoire plugin. ABC Music is installed automatically as its shared notation and print engine. Scores remain in their original tiddlers.

## Cue sheets and parts / Stiknoder og stemmer

Open **Cue sheets and parts** from the Repertoire sidebar, workshop or tune book print menu. The current set list is selected automatically. Choose an excerpt, full piece or named sections; select voices, transposing instruments and chord symbols, then use **Print / PDF**. Set-list key, tempo and playing instructions are applied without changing the original score.

Åbn **Stiknoder og stemmer** fra Repertoire-fanen, værkstedet eller nodebogens udskriftsmenu. Den aktuelle sætliste følger med. Vælg udsnit, hele numre eller formdele, stemmer, instrument og becifringer, og brug **Udskriv / PDF**. Toneart, tempo og spilleaftaler følger sætlisten uden at ændre originalnoderne.

## Struktur

1. **Musikbibliotek**: Originale musik-tiddlers (ABC, billeder eller tekst). Eksisterende kilde ændres ikke ved import.
2. **Orkester** (`repertoire-kind: orchestra`): Hvert orkester har sit eget repertoire.
3. **Repertoirepost** (`orchestra-item`): Henviser til én original tiddler med felterne `orchestra-title`, `music-title`, `repertoire-key`, `repertoire-tempo` og `repertoire-form`.
4. **Sætliste** (`setlist`): Henviser til repertoireposter gennem TiddlyWikis almindelige `list`-felt. `repertoire-overrides` er JSON med sætliste-specifikke aftaler.

Én melodi kan indgå i mange orkestres repertoirer og mange sætlister. ABC, scans og PDF kildefiler bliver ikke kopieret.

## Prøv i SilbaÄtno

Åbn `SilbaÄtno Repertoire – Oversigt` i den **redigerbare** udgave på Forge. Vælg **Åbn nodebogen** direkte fra forsiden, eller åbn **Repertoireværkstedet** for at redigere orkester og sætlister.

Testdata omfatter SilbaÄtno som orkester, 17 repertoireposter og en øvesætliste i partiturernes oprindelige rækkefølge. De 17 ABC-scores ligger fortsat i `tiddlers/repertoire.json`.

I værkstedet kan du:

- oprette flere orkestre og sætlister;
- kopiere og indsætte titellister (én titel pr. linje);
- føje eksisterende ABC-numre fra biblioteket til et orkester;
- vælge musiknumre, ændre sætlisten og flytte numre med op/ned-knapper, også på iPad;
- gemme toneart, tempo og formaftaler **enten i den aktuelle sætliste eller for orkestret generelt**;
- åbne originalnoderne i TiddlyWikis almindelige ABC-visning.

## Nodebogen på iPad

- **Én eller to nodesider:** Automatisk én side i stående og to sider i liggende format (hvis der er plads); kan også vælges manuelt.
- **Nodelayout:** Øverst i nodebogen vælger du takter pr. linje, takter pr. side, sidevisning og zoom (25–200 %). Valgene huskes for hvert nummer, mens wikien er åben, og ændrer ikke noderne. / **Score layout:** bars per line, bars per page, page view and zoom (25–200 %) are at the top of the book. They are remembered per tune while the wiki is open and never change the score.
- **Bladring:** Den aktive sætliste styrer rækkefølgen. På sidste nodeside går næste-knappen videre til næste nummer. Den eksisterende ABC-sidepult står for sidenavigation, SVG og afspilning.
- **Nummerpanel:** **☷ Nummerliste** viser et kompakt søgbart sidepanel med numrene i den aktive sætliste. Det dækker noderne midlertidigt i stedet for at skubbe dem ned.
- **Øvetilstand / Music Minus One:** Vælg en **noteret stemme** under Spil selv for at aktivere øvetilstanden og dæmpe stemmen. Fluebenet kan slå øveblandingen fra og gendanne den almindelige lyd. Metronomen kan bruges, mens ABC's eksisterende note- og sidefølge fortsætter. Øveblandingen ændrer kun de aktive GainNodes og bliver ikke gemt i originalnoder eller orkestrets aftaler. De allerede eksisterende ABC-lydkontroller bruges – ingen ny lydmotor.
- **Fuldskærm:** Brug ⛶ Fuldskærm til koncentreret spil. Kun det aktuelle nummer indlæses i notationswidget'en.

## Sætlister, originale tempi og sortering

Repertoireværkstedet viser en responsiv oversigt og et kompakt redigeringsområde: **rækkefølge** og **aftaler for valgt nummer** side om side på brede skærme.

- Original toneart og tempo hentes fra ABC-partiturets `K:` og `Q:` i musikbiblioteket. Eksempelvis angives `Q:1/2=70` som 70 halve noder pr. minut, ikke 70 fjerdedele.
- En ændret toneart eller et nyt tempo kan gemmes **kun i den aktuelle sætliste** eller **som orkestrets standard**. Uændrede værdier henviser fortsat til originalen, i stedet for at kopiere standarden ind i alle sætlister.
- Listen kan sorteres ved at trække i grebet på Mac, iPad og touchskærme. På tastatur markeres grebet med Tab og flyttes med pil op/ned. Udseendet følger TiddlyWikis StoryView/dragmarkering, men den eksisterende liste omarrangeres uden fuld genopbygning. Listen har sin egen rulning; når man trækker ved kanten, ruller kun nummerlisten – ikke hele wikiens vindue.
- Klik på titlen i rækkefølgelisten for at ændre sangens aftaler. Fjern-knappen (×) fjerner kun sangen fra sætlisten, ikke fra musikbiblioteket.

**Nodebog:** Tonearts- og tempoaftaler anvendes nu på en midlertidig ABC-version under visning og afspilning. Det transponerer melodistemmer og becifringer samt ændrer Q-tempo uden at skrive til de originale tiddlers. Relative dur/mol-signaturer respekteres: `K:F` og `K:Dm` deler fortegn. Ved ikke-understøttede ABC-tonearter vises en kort fejl.

## Bevidste afgrænsninger i denne version

- Nodebogen bruger sætlisteaftalen ved visning og afspilning. Åbning af originaltiddleren viser stadig dens oprindelige ABC-kode.
- Nodebogen er bygget, men finger-preview af nummer-dots, bogmærker og automatiske skift efter afspilning er endnu ikke implementeret.
- Nodebogen bruger nu PDF Publisher og SitePublisher direkte. PDF Publisher kan dele en rigtig PDF via iPad/Quines delingsmenu, uden at åbne `blob:` som en URL. C, B♭, E♭ sopranino og E♭ altsaxofon er separate notationsvalg. Form og instrumentering står på repertoireoversigten foran nodearkene.
- PDF- og SitePublisher-eksport bruger stadig de originale node-tiddlers; sætliste-transponering af eksporterede noder kommer separat. Scannede nodebilleder kan ikke transponeres automatisk.
- Rækkefølgen kan ændres med trækgreb på touch/mus eller pil op/ned fra tastatur. Nummerpanelet er fortsat søgbart.
- SilbaÄtno-demoen er en prøve på pluginet, ikke en færdig Repertoire Edition. Originale 17 konverterede partiturer skal fortsat kontrolleres mod MuseScore-kilder.

Test: `node --test tests/repertoire-edition.test.mjs`. Browser-accept: `node scripts/repertoire-browser-smoke.mjs` efter opbygning af den redigerbare wiki. Hele Forge-testpakken: `npm test`.

## Udgivelse 0.1.4-beta.3

- SitePublisher viser musiknumrenes korte titler og et klikbart repertoireindeks. Musikerne kan bruge Tilbage til repertoire, forrige/næste nummer, tastatur, iPad-swipe og den eksisterende ABC-nodepults bladvending. Aftalerne følger nummeret uden at ændre originalnoderne.
- PDF Publisher placerer aftalerne under sidste nodesystem, når der er plads. Hvis pladsen ikke rækker, får aftalerne deres egen side. Indholdsfortegnelsen bruger korte titler, og det valgte C/B♭/E♭-instrument er stadig angivet på PDF-forsiden.
- iPad/Quine anvender fortsat Del / udskriv PDF som native fildeling, aldrig navigation til `blob:`.


## PDF, ABC og Leadsheets i samme repertoire

Et nummer beholder sin oprindelige titel og kan have både `abc-source` og
`repertoire-pdf`. PDF-feltet er en adresse eller en PDF-tiddler med
`_canonical_uri`. Et valgt nummer står kun én gang i sætlisten, også når begge
nodeformater findes. `repertoire-sheet-format: pdf` vælger original-PDF som
første visning; ellers vælges ABC, når det findes. `repertoire-abc-label` kan
navngive varianten, fx “Leadsheet · anden udgave”. Formatvalget i nodebogen
ændrer kun den aktuelle visning.

`repertoire-category: leadsheet` eller `repertoire-has-leadsheet: yes` gør
nummeret synligt i kategorien Leadsheets. Det bliver også i hele repertoiret.
Værkstedets filtre kan vise PDF, ABC og Leadsheets; “Nodekilder og kategori”
redigerer disse oplysninger uden at ændre ABC-koden. Et særskilt overblik kan
bruge `<$huwiki-repertoire category="leadsheet"/>`.

Nodebogen starter med to sider (et gemt valg respekteres). PDF viser 1+2,
derefter 3+4, og fortsætter til næste nummer ved sidste opslag. Forrige opslag
fra side 1 går til det foregående nummers sidste opslag. Sideknapper og
PageUp/PageDown bruger samme navigation. ABC beholder sine lyd-, øve- og
transponeringsfunktioner; de scannede PDF-sider ændres ikke.

PDF-viseren konfigureres i `$:/config/maans/repertoire/pdf-viewer` med en URL
på samme websted som wikien. PDF-adresser opløses i forhold til wikien, så
fx `pdf/four-brothers.pdf` virker, selv om viseren ligger i en anden mappe.
Viseren udveksler `birdland-pdf:ready`, `birdland-pdf:state` og kommandoer via
`postMessage`; både afsenderens origin og den konkrete iframe kontrolleres.
Uden en konfigureret viser findes stadig et direkte PDF-link.

## Én nodemappe med flere kildevisninger

En dato eller koncert behøver kun én sætliste med én rækkefølge. **Visning**
vælger mappens standard: Leadsheet (ABC), guitar-PDF, guitarens chord stabs
(ABC) eller partitur-PDF. Nummerets eget valg kan følge mappen eller gemmes
som en undtagelse. Mappens senere standardvalg bevarer særskilte numre;
“følg mappen” fjerner undtagelsen. Mangler en kilde, vises det udtrykkeligt;
en guitarstemme erstattes ikke automatisk med et partitur eller omvendt.

Mappens felter er `repertoire-source-role` og `repertoire-sheet-format`.
En undtagelse gemmes under nummerets id i `repertoire-overrides` som
`sourceRole` og `sheetFormat`; toneart, tempo og aftaler bevares. Prioriteten
er nummerets undtagelse, mappens standard, orkesterpostens standard og
værkets standard. `$:/config/maans/repertoire/default-source-role` kan sætte
wikiens sidste standard til fx `guitar` eller `score`.

Værket beholder sin neutrale titel og guitarens eksisterende `abc-source`.
Alternative ABC-kilder henvises med `repertoire-leadsheet-source` og eventuelt
`repertoire-chord-stabs-source`. En kildetiddler kan ligge under `$:/` og have
`repertoire-work-title` samt `caption` sat til værkets titel; den bliver ikke
et ekstra kort i musikbiblioteket. `repertoire-guitar-pdf` og
`repertoire-score-pdf` angiver de særskilte PDF-kilder. Det tidligere
`repertoire-pdf` følger wikiens standardrolle; uden en rolle bliver det ved
med at være et generisk PDF-valg. En manglende specifik kilde gættes ikke.

Gennemsete Birdland-referencer i værkets `repertoire-key` og
`repertoire-tempo` vinder over en alternativ kildes toneart og tempo.
Nodebogen bruger fortsat det eksisterende midlertidige ABC-lag til at vise
og spille de aftalte værdier uden at ændre originalerne. PDF/SitePublisher
bruger fortsat de kanoniske tiddlers; eksport af den valgte kildevariant er
ikke indført med denne visningsændring.

Senere kan de samme mapper udvides med valg af sax-, trompet-, basun- og
rytmegruppe samt C/B♭/E♭-notation. Stemmevalg skal være en separat indstilling
fra kildevalget, så klingende lyd kan bevares. Dette er en planlagt mulighed;
gruppeselectoren er ikke implementeret her.


## Senere: sektioner og instrumentvisninger

Samme daterede nodemappe skal kunne udvides med valg af saxofoner, trompeter, basuner og rytmegruppe. Den enkelte stemmes C-, B♭- eller E♭-visning og nøgle skal vælges uden at ændre den klingende toneart. Dette er planlagt; det nuværende valg af nodekilde er adskilt fra et senere valg af stemme eller sektion.


## Videoer på Google Drev

I nummerets visningsindstillinger kan man tilføje flere videooptagelser via
**Videoer på Google Drev**. Indsæt ét Drev-fillink pr. linje, evt. med et
visningsnavn før `|`. Fjern en linje for at fjerne visningen. Videoerne
vises under nummerets **Visning** i StoryView og nodebogen; de erstatter
ikke YouTube, lydoptagelser eller ABC-noder. De kan afspilles direkte i
TiddlyDock eller via Drevets videoplayer som fallback. Drevets delingsregler
gælder fortsat; private videofiler indlejres ikke i wikien.

Datafeltet `repertoire-rehearsal-videos` er en JSON-liste med objekter
`{id, label, resourceKey?}` og valgfrie metadata `date` og `location`.
Visnings-id'et er stabilt og knyttet til fil-id'et.

## Media galleries: Jukebox and video televisions (0.3.46)

The Repertoire start page and sidebar include **Jukebox** and **Videos**.
The jukebox finds existing recordings and alternate versions from the repertoire;
the video gallery finds rehearsal videos. Both share the ABC playback coordinator,
so starting a new recording stops the previous one. Optional synthesized click
sounds default to off; animations respect reduced-motion preferences.

The existing per-song video editor accepts
`label | original Drive link | optimized MP4 link | aspect ratio | duration seconds`.
The last three columns are optional; previous one- and two-column entries still
work. With no optimized link, the original is used directly only if it is MP4
and at most 64 MiB. The original remains linked as a fallback. For phone
recordings use `9/16`, and for landscape `16/9`.
The JSON field `repertoire-rehearsal-videos` accepts
`mp4Id`, `mp4ResourceKey`, `aspect`, `durationSeconds`, and an optional JPEG
`posterTiddler` in addition to the existing original file metadata.
No score or recording is copied into the plugin and no conversion is automatic.

Within TiddlyDock the video gallery checks file size/type, prepares videos in
two background workers, reuses a session-only 128 MiB bounded LRU cache with
a 64 MiB per-file limit, and offers only missing file IDs in Google Picker.
The single-song video view uses the same cache. Private video bytes and tokens
are not stored in persistent browser storage. The existing `drive.file` Picker
configuration is reused with no additional OAuth scopes. Native playback starts
on the user's click; a silent media primer helps when a fetch is still pending.
Browser autoplay policies can still require the native play button. Without
TiddlyDock, or for oversized/non-MP4 files, the existing Drive preview remains
available. The jukebox uses TiddlyDock's existing audio prefetch/cache API with
its existing audio size limit and Drive fallback; it offers only missing audio
files. Neither gallery downloads recordings on wiki startup.

## Files on Google Drive, without embedding them

The mini mixer, the jukebox and the video page play ordinary file tiddlers with `_canonical_uri`. When the wiki is open in TiddlyDock and the file has the field `drive-file-id` (as TiddlyDock and File Uploads write it), the players get the file itself, so they can follow and steer it. Files up to 12 MB are fetched beforehand; larger ones when somebody presses play. Everybody needs access to the files on Drive, and selects them once in Google's window through TiddlyDock's button.

- The recording of a tune: put the title of the file tiddler in `repertoire-audio`. A video works too, and is then also on the video page.
- More recordings and videos: tag the file tiddler with the title of the tune. `caption` is the name shown, and the tune's `list` field decides the order.

Outside TiddlyDock the address is used as it is, so a file beside the wiki, for example on GitHub, plays there as well.
