# Tale via ForgeShare Vault · forsøg

Forsøget bruger den eksisterende ForgeShare-forbindelse og kræver en ekstra godkendelse i værtsprogrammet for hvert kald. Den almindelige ForgeShare-udgave indlæser ikke dette forsøg.

## Opdeling

- [AudioVault.mjs](AudioVault.mjs) udvider Vault. En udviklingsvært kan give en instans som `bridge.vault` til `startWiki` med samme root, lock og library som den almindelige Vault. Standardgodkendelsen bruger ForgeShares eget dialogvindue med afvisning først. En test kan indsætte en efterligning. Hver afsendelse kræver en gyldig wiki-session, en godkendt OpenAI-forbindelse, samtykke i wikien og et selvstændigt ja i værten. Forbindelsen kontrolleres igen efter dialogen.
- [speech.js](speech.js) skal installeres særskilt. Byg med `node scripts/build-audiosuite.mjs --speech-trial`. I en lokal serverwiki på loopback kræver det også `<$forge-audio src="./clip.wav" speech="yes"/>`. Lydfilen skal kunne læses fra samme lokale webserver. Brug kun en betroet prøvewiki. Der er ingen automatisk sammenkobling med Drev.
- Brugeren vælger en forbindelse, et udsnit og derefter afsendelse. Kun markeringen kopieres fra den afkodede lyd, før tale omformes til mono, 16 kHz, 16 bit. Browseren kan sende højst 10 sekunder pr. kald. Værten kontrollerer præcis længde, bygger selv WAV og tillader højst tre forsøg pr. minut pr. værtsinstans, inklusive rettelser. Dette begrænser forbruget uden at fastlægge en beløbsgrænse.
- Det eneste lydmål er [OpenAI Audio Transcriptions](https://developers.openai.com/api/docs/guides/speech-to-text/) med gpt-transcribe. Nøglen anvendes kun i værten. Fejl afslutter forsøget. Ingen alternativ udbyder eller automatisk genafsendelse.
- En rå tekst gemmes i en ny note af typen text/plain med start, slut og henvisning til kilden. Teksten kan redigeres i wikien. Valgfri tegnsætning kræver en ny bekræftelse i begge ender og bruger Vault-forbindelsens tekstmodel. Svaret får sin egen note med henvisning til originalen. Tiderne gælder hele udsnittet. Der er ingen ordtider. Deler man wikien, deles noterne også.

## Afprøvning

`node --test tests/forgeshare-audio.test.mjs tests/forgeshare-vault.test.mjs` tester blandt andet afslag, tilbagekaldelse under godkendelse, forkerte længder, anden wiki, afvisning af selvvalgt adresse og fejl uden indhold fra udbyderen.

`node scripts/audiosuite-speech-smoke.mjs` bruger installeret Chrome, TiddlyWiki, en lokal webserver, den eksisterende ForgeShare-bro, dens sessionscookie og AudioVault. Et stille sekund mellem to grupper af testimpulser sendes til en efterligning. Kontrollen finder præcis 32.000 nulbytes efter WAV-headeren. Den kontrollerer også afslag og to separate tekstnoter. Værtens dialog, hemmelige lager og udbyderen er simuleret. Ingen nøgle, optagelse, ekstern afsendelse eller betaling er brugt. Den normale ForgeShare-app og dens installationspakker er uændrede.

Inden egentlig brug mangler prøver med den installerede hjælper, native godkendelse, en optagelse stillet til rådighed af Måns, en særskilt beslutning om betalt afprøvning samt kontrol af pris, modeladgang, sproglig kvalitet og behandling af afbrudte kald. En godkendt forbindelse kan ikke i sig selv bevise, at en ændret wiki har sendt den viste markering. Overvej derfor aflytning i værten før accept.

## Lokal talegenkendelse

[whisper.cpp](https://github.com/ggml-org/whisper.cpp) er en kandidat på Mac. Programmet understøtter Apple Silicon, og 16-bit WAV passer til forsøgets taleformat. Et fremtidigt lokalt valg kan genbruge beskæringen og vise, hvilken model der bruges. Hold motoren lokalt i hjælperen og undgå automatisk skift til en betalt tjeneste. Der er ikke installeret en talemodel eller målt dansk ordgenkendelse.
