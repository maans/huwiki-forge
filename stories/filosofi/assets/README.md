# Illustrationer til Filosofi til klassen

De fem aktive illustrationer blev genereret med OpenAI image generation den 12. december 2026 i samme mellemstil som dilemmahistorierne: enkel mørkegrøn pennestreg på lys baggrund, genkendelige personer og motiver, få ansigtstræk og et sparsomt antydet miljø. Åbne konturer og lette skraveringer, ingen farveflader eller tekst. 1200 × 800 pixels, WebP-kvalitet 94, uden beskæring. De er AI-genererede illustrationer.

| Fil | Historie og scene |
| --- | --- |
| hulen-start.webp | Platons hulelignelse: I vender tilbage |
| hulen-hesten.webp | Platons hulelignelse: Hesten vender |
| ringen.webp | Gyges’ ring: Ringen (køkkenet om natten) |
| skibet.webp | Theseus’ skib: To skibe ved kajen |
| kaploebet.webp | Achilleus og skildpadden: Ti meters forspring |

Billederne er fælles for dansk og engelsk. `node scripts/sync-philosophy-illustrations.mjs` indlejrer dem og de aktuelle læserstile i alle otte HTML-historier. `--check` kontrollerer, at filerne er ajour. Historietekst og valg bevares. Genbyg Twister-pluginet og kataloget efter en ændring.

`ringen.webp` blev ændret den 25. december 2026: Figuren med ringen er bevaret fra det oprindelige billede, og køkkenet er tegnet som SVG af Claude. Den tidligere udgave ligger i [arkivet](archive/2026-12-25-ringen-torvet/).

## Begge tidligere stilarter er bevaret

- [Malede billeder](archive/2026-12-12-painted/): fem uændrede billeder udtrukket fra de oprindelige HTML-historier.
- [Abstrakte/stiliserede billeder](archive/2026-12-12-abstract/): fem uændrede WebP-filer, bevaret før afprøvningen af mellemstilen.

For at skifte tilbage: kopiér de ønskede `.webp`-filer fra det valgte arkiv til denne mappe og kør synkroniseringsscriptet, derefter `node scripts/build-story-studio.mjs`, `node scripts/build-forge-plugin-library.mjs` og `node scripts/build-forge-home.mjs`.
