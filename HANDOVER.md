# Handover

Bijgewerkt op 27 december 2026.

## Wat af is (versie 1)

- Stukken met titel, componist, instrument en een status voor het hele stuk.
- Per stuk meerdere moeilijke passages, met een repetitieletter (eventueel een aantal maten ervoor of erna) of met maatcijfers, en een optionele naam, huidig tempo, doeltempo (als percentage in een cirkel), status en notitie.
- Logboek per stuk. Met plus en min stel je het tempo in (ingedrukt houden gaat steeds sneller); de knop "Geoefend op 128" zet dat tempo met de datum in het logboek. Nog eens tikken haalt de regel weg. Een tempo wijzigen noteert dus niets vanzelf.
- Spotify-link die Spotify opent. YouTube-video in de app zelf, met trager afspelen, en een link naar YouTube als reserve.
- Feedbackvak per stuk.
- Klarinet en Drum staan klaar; instrumenten toevoegen, hernoemen en verwijderen kan.
- Back-up bewaren en terugzetten. De app opent ook zonder internet.

## Wat nog komt

- Nakijken op een echte iPhone: YouTube, Spotify en de back-up. In een computerbrowser werkt een echte YouTube-video met vertragen.
- Metronoom in de app.
- Ooit: dezelfde gegevens ook op de computer.

## Keuzes

- **Webapp zonder app store**, in gewone HTML, CSS en JavaScript. Er is geen bouwstap en er zijn geen pakketten.
- **Gegevens staan alleen op het toestel** (localStorage). Ze komen nooit in deze repository. Ze hangen vast aan het webadres: verandert het adres, zet dan eerst een back-up over.
- **YouTube-snelheden** komen van YouTube zelf. De app toont wat de video toelaat, tot en met 100%.
- **Statusnamen** aanpassen kan bovenaan in `docs/data.js`. Laat de `id` staan.

## Online

De app staat op https://antheamg.github.io/oefenapp/. De map `docs` op de branch `main` is de volledige website, via GitHub Pages. Elke wijziging op `main` komt vanzelf online. Deze repository is publiek: zet er nooit persoonlijke gegevens in.

## Voor wie eraan verder werkt

- Lokaal starten: `python3 -m http.server -d docs`, dan http://localhost:8000.
- Tests: `npm test` (Node 22 of nieuwer).
- `docs/app.js` tekent de schermen, `docs/data.js` beheert de gegevens, `docs/links.js` herkent links.
- Voeg je een bestand toe, zet het dan ook in de lijst in `docs/sw.js`, anders ontbreekt het zonder internet.
