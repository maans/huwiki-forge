# Illustrationer til Filosofi til klassen

De fem aktive illustrationer blev genereret med OpenAI image generation den 12. december 2026 i samme godkendte stil som dilemmahistorierne: få, åbne mørkegrønne konturer på lys baggrund, uden ansigtstræk, skyggeeffekter eller tekst. 1200 × 800 pixels, WebP-kvalitet 94, uden beskæring. De er AI-genererede illustrationer.

| Fil | Historie og scene |
| --- | --- |
| hulen-start.webp | Platons hulelignelse: I vender tilbage |
| hulen-hesten.webp | Platons hulelignelse: Hesten vender |
| ringen.webp | Gyges’ ring: En plads ved bordet |
| skibet.webp | Theseus’ skib: To skibe ved kajen |
| kaploebet.webp | Achilleus og skildpadden: Ti meters forspring |

Billederne er fælles for dansk og engelsk. `node scripts/sync-philosophy-illustrations.mjs` indlejrer dem og de aktuelle læserstile i alle otte HTML-historier. `--check` kontrollerer, at filerne er ajour. Historietekst og valg bevares. Genbyg Twister-pluginet og kataloget efter en ændring.

## Tidligere udgaver

De fem tidligere billeder ligger uændret i [archive/2026-12-12-painted/](archive/2026-12-12-painted/). De blev udtrukket direkte fra de tidligere HTML-historier. For at skifte tilbage: kopiér de ønskede `.webp`-filer fra arkivet til denne mappe og kør synkroniseringsscriptet, derefter `node scripts/build-story-studio.mjs`, `node scripts/build-forge-plugin-library.mjs` og `node scripts/build-forge-home.mjs`.
