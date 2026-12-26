# Twister Edition

**Twister** is a working name for a Forge edition that takes an interactive story from writing to publication inside TiddlyWiki. Write prose, connect scenes with choices, try the routes and download a reader edition. Twine is available for exchanging stories.

**English** · [Dansk](#dansk)

[Manifest](manifest.json) · [Story Studio details](../../plugins/story-studio/README.md) · [Forge Assembler](../../assembler/README.md) · [Reuse audit, Danish](../../docs/twister-reuse-audit.md)

The start page offers **Write a story** and **Try a story**. The short example opens in the reader with two choices; **Make your own copy** creates an editable project. Writing follows **Write → Try → Share**. Import and settings are under **More options**.

## From first scene to reader

1. Open **Twister · Historieværksted**. Choose **Write a story**, enter a title and write the opening scene. The supplied Danish and English lighthouse stories demonstrate choices, a value that remembers a key, a presentation and an animation.
2. In **Write**, use ordinary paragraphs, `**bold**`, `*emphasis*` and `#` headings. Choose **Add scene**. Use **Add choice** to enter a label and destination; **Create a scene for this choice** makes the destination for you. Mark the opening as **Start passage** and completed branches as **Ending**.
3. Under **More options → Story settings**, add a title, author, description and writing notes. Create a boolean, number or text value if a later choice should depend on an earlier action. A choice's **Condition and consequence** can check one value and assign values or add to numbers.
4. Open **Write → Story map** to inspect the branches. Drag scenes to arrange them; click a scene to edit it. Use **Try** to follow the choices. In the native reader, **Back** also restores the preceding values, and **Restart** returns to the beginning.
5. In **Share**, resolve any errors and choose **View reader edition** to read directly in the browser, including **Full screen**. **Download HTML file** separately saves a reader copy. Share that file or host it as a static page. Use **Save wiki** to keep your editable writing workspace.

The UI, workspace page headings and navigation follow TiddlyWiki's language. Initial story selection prefers a story matching that language; a story you select yourself stays selected. Changes in the workspace are recorded in the open wiki. They are not an automatic online backup.

## Existing Twine stories to explore

Open **Twine examples** from the workspace or sidebar. Each card opens a separate editable wiki; the main edition keeps its native lighthouse stories. Story text remains in its original language.

| Example | What is included |
| --- | --- |
| [Quack of Duckness](https://forge.xn--mns-ula.dk/demo/?edition=twister-quack&lang=en), by Leon Arnott | A complete short English story, with eight passages and two endings. The imported HTML preserves its original Harlowe 3.2.2 runtime. Story text and macros are public domain under the statement in the author's [Example stories section](https://twine2.neocities.org/#introduction_example-stories). Engine notices are retained separately. |
| [Histoire de couloirs · text adaptation](https://forge.xn--mns-ula.dk/demo/?edition=twister-couloirs&lang=en), by lightlogic | Four short French passages using SugarCube 2.37.3. One external photograph is omitted; original story text and choices are retained. The author's [CC0 statement](https://github.com/lightlogic/twine-stories/blob/9a1820c1030a322924d144225b48ba9969d307c2/LICENSE) covers story text and code; SugarCube retains its own license. |

Each example links to its original source and a source/license page. Choose **Try** to read it, **Write** to inspect the imported source, and **Save wiki** to keep an editable copy. The two example editions share Twister's tools and gallery without including the main edition's seed stories.

## Pictures, presentations and animation

Add an image in a native scene, or select **Content from the wiki**. **Create a presentation** opens Slideshow. AniMus is optional: add it from the plugin library to get **Create an animation**. Choose a saved source and **Open original** when you want to edit it. The edition bundles Graph/Vis-Network, Slideshow/PasteUp, CutOut, SitePublisher, Story Studio and Story Formats, together with the theme and Danish localization listed in the [manifest](manifest.json).

Existing plugins retain their original code and data formats. Twister's integrations live in its own Story Studio namespace, including the separate adapter that calls the existing publishing logic. The original creative tools remain available for editing their source projects.

Publishing collects supported source content into reader snapshots. A slideshow remains a presentation inside one story scene. Its internal clicks and an animation's timeline do not automatically become story choices. Graph widgets cannot be embedded as reader scenes, and arbitrary third-party widgets need a publishing adapter. Missing sources without a saved snapshot, excluded private/draft content, or unsupported external media can prevent publication.

Text, native choices and embedded pictures work without a hosted story service. AniMus music may still depend on external soundfonts or other audio resources. Embedded recordings can travel with the story; check the exported reader with your intended sound setup before relying on offline audio.

## Keep the right copy

| File or action | Use it for |
| --- | --- |
| **Save wiki** | Continue working with the complete editable wiki, tools, stories and original Slideshow/PasteUp/AniMus projects. Referenced external files need their own copy or embedding. |
| **Story project · JSON** | Move story data, notes and reader-ready media snapshots to another Twister wiki. Original editable media projects are not included. |
| **Download HTML file** | Give readers the published story. Native author notes and editor source links are omitted. |
| **Twine · HTML / Twee 3** | Exchange the story with Twine and compatible source tools. Native exports use SugarCube 2.37.3 and omit author notes. |

## Importing Twine stories

**Import** accepts Twee, Twine 2 HTML, a published native Twister story and project JSON. Each import creates a new project. Imported Twine source stays in its original format: passage text, macros, CSS and JavaScript remain editable. Passage names are retained; the map can show static links but cannot infer all computed routes. This advanced source mode uses the original story language rather than the native choice forms.

The bundled runtime versions are **Harlowe 3.3.9**, **SugarCube 2.37.3** and **Chapbook 2.3.1**. An explicitly versioned Twee story needs the matching runtime. Imported Twine HTML retains its original runtime template and any requirements of that runtime. An unavailable format prevents preview and reader publication while leaving source editing and export available. Native exports can return to native mode when their source is unchanged; changed external source imports in advanced mode. See [Story Studio](../../plugins/story-studio/README.md) and [Story Formats](../../plugins/story-formats/README.md) for the exact exchange contract.

## Dansk

**Twister** er arbejdsnavnet for en Forge-edition, hvor en interaktiv historie kan skrives og udgives i TiddlyWiki. Skriv tekst, forbind scener med valg, prøv forløbene, og hent en læserudgave. Twine er en mulighed for at udveksle historier.

[Manifest](manifest.json) · [Story Studio](../../plugins/story-studio/README.md#dansk) · [Forge Assembler](../../assembler/README.md) · [Genbrugsgennemgang](../../docs/twister-reuse-audit.md)

Startsiden har **Skriv en historie** og **Prøv en historie**. Det korte eksempel **Døren i træet** åbner direkte i læseren med to valg; **Lav din egen kopi** opretter et redigerbart projekt. Arbejdet følger **Skriv → Prøv → Del**. Import og indstillinger findes under **Flere muligheder**.

### Fra første scene til læser

1. Åbn **Twister · Historieværksted**. Vælg **Skriv en historie**, skriv en titel, og begynd den første scene. De medfølgende danske og engelske fyrtårnshistorier viser valg, en værdi, som husker en nøgle, en præsentation og en animation.
2. Under **Skriv** bruges almindelige afsnit, `**fed**`, `*kursiv*` og `#` til overskrifter. Vælg **Tilføj scene**. Brug **Tilføj valg**, skriv valgets tekst, og vælg målscene. **Opret ny scene til valget** opretter målet. Markér begyndelsen som **Startscene** og færdige grene som **Slutning**.
3. Under **Flere muligheder → Historieindstillinger** angives titel, forfatter, beskrivelse og arbejdsnoter. Opret en ja/nej-, tal- eller tekstværdi, hvis et senere valg skal afhænge af en tidligere handling. Valgets **Betingelse og konsekvens** kan kontrollere én værdi og ændre værdier eller lægge til tal.
4. Brug **Skriv → Historiekort** til at se forløbet. Træk scenerne på plads, og klik for at redigere. Vælg **Prøv**, og følg valgene. I den native læser gendanner **Tilbage** også de tidligere værdier; **Start forfra** vender tilbage til begyndelsen.
5. Under **Del** rettes eventuelle fejl. **Se læserudgaven** åbner historien direkte i browseren med mulighed for **Fuld skærm**. **Hent HTML-fil** gemmer en separat læserkopi. Del filen, eller læg den på en hjemmeside. Brug **Gem wiki** til at beholde dit redigerbare værksted.

Brugerfladen, værkstedssidernes overskrifter og navigation følger TiddlyWikis sprog. Første historie vælges om muligt på samme sprog; en historie, du selv har valgt, forbliver valgt. Ændringer bliver gemt i den åbne wiki. Det er ikke en automatisk sikkerhedskopi på nettet.

### Eksisterende Twine-historier at gå på opdagelse i

Åbn **Twine-eksempler** fra værkstedet eller sidepanelet. Hvert kort åbner sin egen redigerbare wiki; hovededitionen beholder de native fyrtårnshistorier. Historieteksten bevarer sit oprindelige sprog.

| Eksempel | Indhold |
| --- | --- |
| [Quack of Duckness](https://forge.xn--mns-ula.dk/demo/?edition=twister-quack&lang=da), af Leon Arnott | En komplet kort historie på engelsk med otte passager og to slutninger. Importeret HTML bevarer den originale Harlowe 3.2.2-afspiller. Historietekst og makroer er public domain ifølge forfatterens [Example stories-afsnit](https://twine2.neocities.org/#introduction_example-stories). Motorens egne licensmeddelelser bevares. |
| [Histoire de couloirs · teksttilpasning](https://forge.xn--mns-ula.dk/demo/?edition=twister-couloirs&lang=da), af lightlogic | Fire korte franske passager med SugarCube 2.37.3. Ét eksternt foto er udeladt; original historietekst og valg bevares. Forfatterens [CC0-erklæring](https://github.com/lightlogic/twine-stories/blob/9a1820c1030a322924d144225b48ba9969d307c2/LICENSE) omfatter historietekst og kode; SugarCube beholder sin egen licens. |

Eksemplerne linker til originalkilden og en side med kilde- og licensoplysninger. Vælg **Prøv** for at læse, **Skriv** for at undersøge den importerede kilde og **Gem wiki** for at beholde en redigerbar kopi. De to eksempel-editions deler Twisters værktøjer og galleri uden at indlæse hovededitionens starthistorier.

### Dilemmaer til klassen

[Åbn samlingen](https://forge.xn--mns-ula.dk/stories/dilemmas/) med **De ekstra 5.000 kroner**, **Min ven søger jobbet**, **På vej til ulykken**, **Robin Hood – pengenes pris**, **Den sidste pille**, **Hvem bliver i båden?**, **Den sjette patient**, **Dommen og datteren**, **Under vagtens tvang** og **Et ønske, et ansvar**. Historierne er skrevet til fælles beslutninger på tavlen eller i grupper, med illustrationer, diskussionsspørgsmål, tre–fire valg pr. forløb og forskellige afslutninger. Brug **Tilbage** til at afprøve en anden vej.

Den samme samling findes på startside og i bibliotek under **Dilemmaer til klassen**. Læs først, og vælg derefter **Lav din egen kopi**, hvis I vil redigere historien. [Lærervejledningen](https://forge.xn--mns-ula.dk/stories/dilemmas/vejledning.html) har forslag til samtaler, forløb og sammenligninger.

Alle ti historier og lærervejledninger findes også på engelsk. Ved engelsk brugerflade åbner **Classroom dilemmas** de engelske udgaver; sprogfilteret giver adgang til begge sprog. Egne historier og rettelser skifter ikke sprog automatisk. Demobanneret følger wikien, når sproget ændres i kontrolpanelet.

[Open the English collection](https://forge.xn--mns-ula.dk/stories/dilemmas/en/) with **The Extra 5,000 Kroner**, **My Friend Wants the Job** and **On the Way to the Accident**. Read together, discuss each choice, then use **Back** to explore a different outcome. The [teacher guide](https://forge.xn--mns-ula.dk/stories/dilemmas/en/guide.html) includes discussion prompts and routes. **Edit this story in Twister** opens a complete writing wiki; **More options → Save wiki** saves the whole editable workspace.

### Billeder, præsentationer og animation

Tilføj et billede i en native scene, eller vælg **Indhold fra wikien**. **Lav en præsentation** åbner Slideshow. AniMus er et tilvalg: Tilføj det fra pluginbiblioteket for at få **Lav en animation**. Vælg en gemt kilde, og brug **Åbn originalen** til at redigere. Editionen samler Graph/Vis-Network, Slideshow/PasteUp, CutOut, SitePublisher, Story Studio og Story Formats samt tema og dansk oversættelse; det præcise udvalg står i [manifestet](manifest.json).

Eksisterende plugins beholder deres oprindelige kode og dataformater. Twisters forbindelser ligger i Story Studios eget navnerum, inklusive den særskilte adapter, som bruger den eksisterende udgivelseslogik. Originalværktøjerne bruges fortsat til at redigere deres kildeprojekter.

Udgivelse samler understøttet kildeindhold i læserklare kopier. En præsentation ligger som en hel præsentation i én historiescene. Dens interne klik og animationens tidslinje bliver ikke automatisk historievalg. Grafwidgets kan ikke indlejres som læserscener, og andre widgets kræver en egnet eksportforbindelse. Manglende kilder uden snapshot, privat indhold, kladder og ikke-understøttede eksterne medier kan blokere udgivelse.

Tekst, native valg og indlejrede billeder kræver ingen historietjeneste. AniMus-musik kan stadig kræve eksterne soundfonts eller andre lydressourcer. Indlejrede optagelser kan følge med; kontrollér den udgivne læser med dit valgte lydsetup, før du regner med lyd uden netværk.

### Behold den rigtige kopi

| Fil eller handling | Formål |
| --- | --- |
| **Gem wiki** | Arbejd videre med hele den redigerbare wiki, værktøjer, historier og originale Slideshow/PasteUp/AniMus-projekter. Eksterne filer skal kopieres eller indlejres særskilt. |
| **Historieprojekt · JSON** | Flyt historiedata, noter og læserklare mediekopier til en anden Twister-wiki. Originale redigerbare medieprojekter følger ikke med. |
| **Hent HTML-fil** | Giv læseren den udgivne historie. Native arbejdsnoter og links til kildernes editorer udelades. |
| **Twine · HTML / Twee 3** | Udveksl historien med Twine og tilsvarende kildeværktøjer. Native eksporter bruger SugarCube 2.37.3 og udelader arbejdsnoter. |

### Import af Twine-historier

**Importér** læser Twee, Twine 2 HTML, udgivet native Twister HTML og projekt-JSON. Hver import bliver et nyt projekt. Importeret Twine-kilde beholder sit format: scenetekst, makroer, CSS og JavaScript kan redigeres. Scenenavne bevares. Kortet kan vise statiske links, men kan ikke udlede alle beregnede forløb. Denne avancerede kildetilstand bruger historiens oprindelige sprog frem for formularerne til native valg.

De medfølgende afspillere er **Harlowe 3.3.9**, **SugarCube 2.37.3** og **Chapbook 2.3.1**. En angivet Twee-formatversion kræver den tilsvarende afspiller. Importeret Twine HTML bevarer den originale afspillerskabelon og dens eventuelle afhængigheder. En manglende afspiller blokerer Prøv og læserudgivelse, mens kilden stadig kan redigeres og eksporteres. Uændrede native eksporter kan komme tilbage i native tilstand; eksternt ændret kilde importeres i avanceret tilstand. Se [Story Studio](../../plugins/story-studio/README.md#dansk) og [Story Formats](../../plugins/story-formats/README.md) for de præcise udvekslingsregler.
