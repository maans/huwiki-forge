# Story Studio for Forge

**Twister** is the working name of the writing workspace. Story Studio is its TiddlyWiki plugin: write branching stories, arrange scenes on a map, play the result and publish a reader file. Twine is optional for import and export.

**English** · [Dansk](#dansk)

[Edition guide](../../editions/twister/README.md) · [Story library](../../docs/twister-library.md) · [Source](src/) · [Bundled story formats](../story-formats/README.md) · [Reuse audit, Danish](../../docs/twister-reuse-audit.md)

## Use the workspace

Open **Twister · Historieværksted**, or place this widget in a tiddler:

```html
<$forge-story-studio home="yes"/>
```

The start page offers **Write a story** and **Try a story**. Writing follows three steps: **Write**, **Try** and **Share**. **Story map** is a view within **Write**. **More options** contains import, story settings and saving the wiki. **Add scene** and **Create a scene for this choice** add scenes. Changes are stored in the open wiki; **More options → Save wiki** preserves the editable file with TiddlyWiki's normal saver.

**Try a story** opens a short example with two choices directly in the reader. **Make your own copy** creates an editable project while keeping your existing stories. Under **Share**, **View reader edition** opens the whole story without a download, with **Full screen** and a return button. **Download HTML file** is separate; exchange formats are under **More formats**.

## Discover stories

Choose **Library** to search the included IFDB catalogue and save bookmarks.
Five reviewed examples import directly, including offline. The general
**Import** button accepts local story files. Bookmarks and imported stories
travel with **Save wiki**.
The [library guide](../../docs/twister-library.md) documents sources, rights,
the dated catalogue and the direct library entrance. To start a widget there,
use `<$forge-story-studio library="yes"/>`.

## Two authoring modes

| Mode | Editing and publication |
| --- | --- |
| **Native Forge story** | New stories use plain prose with paragraphs, headings, bold and emphasis. Forms define choice labels, destinations, one optional condition and consequences. Values are booleans, numbers or text; consequences can assign a value or add to a number. Choose a starting scene and mark endings. The native reader handles choices and history; Back restores the preceding variable values. |
| **Advanced imported Twine source** | Import Twee or Twine 2 HTML to retain the original passage source, macros, format and version. Edit passage text, story CSS and JavaScript. Passage names remain fixed in this editor because macros may refer to them. The map extracts ordinary static links; dynamic destinations require the original runtime. Structured native choice and media forms are not offered in this mode. |

Native text does not execute WikiText, raw HTML or Twine macros. Add reader choices with the choice forms. Imported source is kept in its original language; changing story formats is not an automatic macro conversion.

The separate Story Formats plugin bundles these exact runtimes:

| Format | Version |
| --- | --- |
| Harlowe | **3.3.9** |
| SugarCube | **2.37.3** |
| Chapbook | **2.3.1** |

Native stories export to Twine/Twee using **SugarCube 2.37.3**. A Twee import with a specified version needs that matching runtime. If no version is specified, the publisher can use the single installed version of the named format. Imported Twine HTML retains its original runtime template, whose assets and services remain its own requirements. When a matching runtime is unavailable, the source remains editable and exportable; Play and reader publication report the missing format. Installing a runtime does not translate macros. See [runtime provenance and licenses](../story-formats/README.md).

## Import, export and backups

**Import** accepts `.twee`, `.tw`, Twine 2 HTML, a published native Twister HTML and project JSON. Each import creates a new project. Import warnings remain visible in the workspace.

| Action | What it preserves |
| --- | --- |
| **Save wiki** | The editable TiddlyWiki, its stories, tools and original media-project tiddlers. External files referenced by the wiki still need their own copy or embedding. |
| **Story project · JSON** | Story data, writing notes, initial values and reader-ready media snapshots. It does not package the original editable Slideshow, PasteUp or AniMus projects. |
| **Download HTML file** | The selected story and its reader. Native publication omits author notes and source-editor links. |
| **Twine · HTML / Twee 3** | Passages, story metadata and the format-specific source needed for exchange. Native exports include a snapshot allowing unchanged source to return to native mode; externally changed source imports in advanced mode. These exports do not include native author notes. |

Play and publication use the same publisher. Missing destinations and invalid conditions must be resolved before publication. Incomplete drafts can still be saved in the wiki or project JSON.

## Images and existing wiki content

The native scene image picker embeds PNG, JPEG, GIF or WebP images. Alternatively, **Insert image link** accepts a direct HTTPS image URL; the link is preserved in editable projects and reader exports. Not every website permits direct embedding, so use the address of the image file rather than the page containing it. **Content from the wiki** can select a supported tiddler, a Slideshow presentation or an AniMus production. Open the original to edit it in its existing tool. Play and export regenerate a reader snapshot from an available source; an imported snapshot can remain usable when the original source is absent.

Slideshow and SitePublisher collect the selected content and supported dependencies. A whole presentation is embedded within one story scene. Embedded presentations and animations do not automatically change story variables or branch when they finish. Graph widgets are not supported as reader scenes. Other arbitrary widgets need a suitable publishing adapter. Private/draft content and sources marked `publish: no` are excluded; unsupported or external media references can prevent export.

Text, native choices and embedded images need no hosted story service. **Music needs a separate check:** AniMus can use external soundfonts, and its published animation may continue without music if audio initialization fails. Embedded recordings can travel with the story. Verify the exported reader with the intended audio setup before depending on offline sound.

## Data and development

The stable plugin ID is `$:/plugins/huwiki/story-studio`; the project schema is `forge-story-1`. The model stores a story header at `Story/<id>` and scene tiddlers below `Story/<id>/Scene/<scene-id>`. Scene prose is the tiddler's ordinary `text`, with structured scene data in fields. See [model](src/model.js), [interop](src/interop.js), [editor](src/editor.js), [publisher](src/publisher.js) and [reader](src/reader.js).

The editor uses the installed Vis-Network library. SitePublisher supplies supported wiki-media export; Slideshow/PasteUp and CutOut/AniMus/ABC are required for their corresponding content. Story Formats is needed to publish supported Twee sources and native Twine HTML. The [Twister manifest](../../editions/twister/manifest.json) provides the assembled selection.

**Existing plugins remain unchanged.** New integrations belong to the Story Studio namespace. The build generates `$:/plugins/huwiki/story-studio/site-adapter.js` from the hash-pinned, unchanged original publisher source and [Twister's own API](src/site-adapter-api.js). This adapter supplies the callable export entry point without replacing the original plugin's tiddlers or registering its startup handlers. The original Slideshow and AniMus tools keep their own editors and data.

TiddlyWiki's official architecture references are [PluginMechanism](https://tiddlywiki.com/static/PluginMechanism.html), [WidgetModules](https://tiddlywiki.com/dev/static/WidgetModules.html) and [HookMechanism](https://tiddlywiki.com/dev/static/HookMechanism.html). Story Studio uses its own widget and plugin namespace. Its destruction handler disposes the graph and pending initialization timer when the widget is unmounted.

From the repository root:

```sh
node scripts/build-story-formats.mjs
node scripts/build-story-studio.mjs
```

Use `node scripts/build-story-studio.mjs --html` to also assemble Danish and English wiki files under `previews/twister/`. Package metadata and tiddler registration are defined in the [build script](../../scripts/build-story-studio.mjs). Generated packages are written to `dist/plugin.json`. The original Story Studio code uses the [MIT license](LICENSE); the derived SitePublisher adapter and bundled engines retain their respective source terms and authorship.

## Dansk

**Twister** er skriveværkstedets arbejdsnavn. Story Studio er det tilhørende TiddlyWiki-plugin: skriv forgrenede historier, flyt scener på et kort, prøv forløbet og udgiv en læserfil. Twine er en valgfri mulighed for import og eksport.

[Edition-vejledning](../../editions/twister/README.md#dansk) · [Kildekode](src/) · [Medfølgende historieformater](../story-formats/README.md) · [Genbrugsgennemgang](../../docs/twister-reuse-audit.md)

### Brug værkstedet

Åbn **Twister · Historieværksted**, eller indsæt `<$forge-story-studio home="yes"/>` i en tiddler. Startsiden har **Skriv en historie** og **Prøv en historie**. Arbejdet følger tre trin: **Skriv**, **Prøv** og **Del**. **Historiekort** er en visning under **Skriv**. Import, historieindstillinger og **Gem wiki** findes under **Flere muligheder**. **Tilføj scene** og **Opret ny scene til valget** opretter scener. Ændringer gemmes i den åbne wiki; **Flere muligheder → Gem wiki** bevarer den redigerbare fil.

**Prøv en historie** åbner det korte eksempel **Døren i træet** direkte i læseren. **Lav din egen kopi** opretter et redigerbart projekt og bevarer dine andre historier. Under **Del** åbner **Se læserudgaven** hele historien uden download, med **Fuld skærm** og en tilbageknap. **Hent HTML-fil** er en separat handling; udvekslingsformater findes under **Flere formater**.

### Find historier

Vælg **Bibliotek** for at søge i det medfølgende IFDB-katalog og gemme
bogmærker. Fem gennemgåede eksempler kan importeres direkte, også offline.
Brug **Importér** til lokale historiefiler. Bogmærker og importerede historier
følger med **Gem wiki**. Se [biblioteksvejledningen](../../docs/twister-library.md).

### To måder at skrive på

**Native Forge-historier** oprettes med almindelig tekst, afsnit, overskrifter, fed og kursiv. Formularerne angiver valgets tekst, målscene, én valgfri betingelse og konsekvenser. Værdier er ja/nej, tal eller tekst. Et valg kan sætte en værdi eller lægge til et tal. Vælg startscene og markér slutninger. Læserens Tilbage gendanner også de tidligere værdier. Native tekst udfører ikke WikiText, HTML eller Twine-makroer; brug formularen til historiens valg.

**Avanceret importeret Twine-kilde** bevarer scenetekst, makroer, format og version fra Twee eller Twine 2 HTML. Redigér scenetekst, CSS og JavaScript. Scenenavne bevares, fordi makroer kan henvise til dem. Kortet finder almindelige statiske links; dynamiske mål hører til historiens afspiller. Denne tilstand har ikke de native formularer til valg og mediekilder. Makroer omskrives ikke automatisk til et andet format.

Story Formats medleverer **Harlowe 3.3.9**, **SugarCube 2.37.3** og **Chapbook 2.3.1**. Native historier eksporteres som Twine/Twee med **SugarCube 2.37.3**. En angivet Twee-formatversion kræver den tilsvarende afspiller; uden versionsangivelse kan den ene installerede version af formatet bruges. Importeret Twine HTML bevarer sin originale afspillerskabelon og dens eventuelle behov for aktiver og tjenester. En manglende afspiller giver en fejl ved Prøv og læserudgivelse, mens kilden stadig kan redigeres og eksporteres. [Oprindelse og licenser](../story-formats/README.md) følger med formaterne.

### Udveksling og gemning

**Importér** læser `.twee`, `.tw`, Twine 2 HTML, udgivet native Twister HTML og projekt-JSON. Hver import bliver en ny historie; importadvarsler vises i værkstedet.

- **Gem wiki** bevarer den redigerbare wiki med historier, værktøjer og originale medieprojekter. Eksterne filer skal stadig kopieres eller indlejres.
- **Historieprojekt · JSON** indeholder historiedata, arbejdsnoter, startværdier og læserklare mediekopier. De originale redigerbare Slideshow-, PasteUp- og AniMus-projekter pakkes ikke med.
- **Hent HTML-fil** indeholder den valgte historie og afspilleren. Native udgivelse udelader arbejdsnoter og links til kildernes editorer.
- **Twine · HTML / Twee 3** udveksler scener, metadata og formatspecifik kilde. Uændrede native eksporter kan vende tilbage til native tilstand via et medfølgende snapshot. Eksternt ændret kilde importeres i avanceret tilstand. Native arbejdsnoter følger ikke med.

Prøv og Udgiv bruger samme publisher. Manglende målscener og ugyldige betingelser skal rettes før udgivelse. Ufærdige kladder kan fortsat gemmes i wikien og som projekt-JSON.

### Medier og begrænsninger

Den native sceneeditors billedvælger indlejrer PNG-, JPEG-, GIF- eller WebP-billeder. Alternativt kan **Indsæt billedlink** bruges til et direkte HTTPS-link til et billede. Linket bevares både i projektet og i læserudgaven. Ikke alle websteder tillader direkte indlejring; brug derfor billedets adresse, ikke sidens. Under **Indhold fra wikien** kan du vælge en understøttet tiddler, Slideshow-præsentation eller AniMus-produktion og åbne originalen i dens eget værktøj. Prøv og eksport opdaterer mediekopien fra en tilgængelig kilde. Et importeret snapshot kan fortsat bruges, hvis originalen mangler.

Slideshow og SitePublisher pakker valgt indhold og understøttede afhængigheder. En hel præsentation indgår i én historiescene. Klik og afslutning inde i præsentationer og animationer ændrer ikke automatisk historiens variable eller forløb. Grafwidgets er ikke læserscener; andre widgets kræver en egnet eksportforbindelse. Privat indhold, kladder og `publish: no`-kilder udelukkes. Eksterne eller ikke-understøttede medier kan blokere eksport.

Tekst, native valg og indlejrede billeder kræver ingen historietjeneste. **Lyd skal vurderes særskilt:** AniMus kan bruge eksterne soundfonts, og en udgivet animation kan fortsætte uden musik, hvis lydmotoren fejler. Indlejrede optagelser kan følge med. Kontrollér den udgivne læser med det valgte lydsetup, før du regner med lyd uden netværk.

### Data og udvikling

Plugin-id er `$:/plugins/huwiki/story-studio`, og projektschema er `forge-story-1`. Historieheader og scenetiddlers ligger under `Story/<id>`; sceneteksten er almindelig tiddlertekst, mens valgene ligger i felter. Se [model](src/model.js), [udveksling](src/interop.js) og [udgivelse](src/publisher.js).

Editoren bruger Vis-Network. SitePublisher, Slideshow/PasteUp og CutOut/AniMus/ABC leverer eksport og deres respektive medieværksteder. Story Formats leverer afspillerne til understøttede Twee-kilder og native Twine HTML. [Editionens manifest](../../editions/twister/manifest.json) samler værktøjerne.

**Eksisterende plugins forbliver uændrede.** Nye forbindelser hører til Story Studios eget navnerum. Bygningen genererer `$:/plugins/huwiki/story-studio/site-adapter.js` fra originalens uændrede, hashfastlåste publisher-kilde og [Twisters egen API](src/site-adapter-api.js). Adapteren giver en kaldbar eksportindgang uden at erstatte originalens tiddlers eller registrere dens opstartshåndtering. Slideshow og AniMus beholder deres egne editorer og data.

TiddlyWikis officielle arkitekturgrundlag er [PluginMechanism](https://tiddlywiki.com/static/PluginMechanism.html), [WidgetModules](https://tiddlywiki.com/dev/static/WidgetModules.html) og [HookMechanism](https://tiddlywiki.com/dev/static/HookMechanism.html). Story Studio har egen widget og eget plugin-navnerum. Ved afmontering rydder widgetten grafen og en eventuel ventende initialiseringstimer op.

Kør `node scripts/build-story-formats.mjs` og `node scripts/build-story-studio.mjs` fra repository-roden. Tilføj `--html` til den sidste kommando for også at bygge danske og engelske wikifiler i `previews/twister/`. [Byggescriptet](../../scripts/build-story-studio.mjs) registrerer metadata og tiddlers og skriver pluginpakken til `dist/plugin.json`. Den nye Story Studio-kode bruger [MIT-licensen](LICENSE); den afledte SitePublisher-adapter og afspillerne beholder deres respektive kildevilkår og ophav.
