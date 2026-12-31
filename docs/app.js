import { STATUSSEN, MIN_BPM, MAX_BPM, nieuweId, bpmOfNull, aantalOfNull, normaliseer, laad, bewaar, plaats, plaatsTekst, doelProcent, vandaag, isGelogd, wisselLog, logboek } from './data.js';
import { leesSpotify, leesYouTube } from './links.js';

let data = laad();
let filter = null; // id van een instrument, of null voor alles
const app = document.getElementById('app');

// ---------- Hulpjes ----------

function h(tag, attrs = {}, ...kinderen) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kinderen.flat().filter((k) => k != null && k !== false));
  return el;
}

function icoon(naam) {
  const paden = {
    noot: '<ellipse cx="8.5" cy="18" rx="4" ry="2.9" transform="rotate(-22 8.5 18)" fill="currentColor" stroke="none"/><path d="M12.2 16.6V3"/>',
    terug: '<path d="M15 5l-7 7 7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    min: '<path d="M5 12h14"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    uit: '<path d="M8 16L18 6M10 6h8v8"/>',
    speel: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
  };
  const span = h('span', { class: 'icoon', 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 24 24">${paden[naam]}</svg>`;
  return span;
}

let meldingTimer;
function meld(tekst) {
  const el = document.getElementById('melding');
  el.textContent = tekst;
  el.classList.add('zichtbaar');
  clearTimeout(meldingTimer);
  meldingTimer = setTimeout(() => el.classList.remove('zichtbaar'), 3500);
}

function opslaan(stuk) {
  if (stuk) stuk.gewijzigd = Date.now();
  try {
    bewaar(data);
    return true;
  } catch (fout) {
    console.error(fout);
    meld('Bewaren is niet gelukt. Maak een back-up via het menu.');
    return false;
  }
}

const instrumentNaam = (id) => data.instrumenten.find((i) => i.id === id)?.naam ?? '';
const statusNaam = (id) => STATUSSEN.find((s) => s.id === id).naam;

// Cirkel die zich vult tot het doeltempo; met tekst staat het percentage erin.
function doelCirkel(p, metTekst) {
  const procent = doelProcent(p);
  const span = h('span', { class: 'cirkel', role: 'img', 'aria-label': `${procent}% van doeltempo ${p.doel}` });
  span.innerHTML = `<svg viewBox="0 0 36 36"><circle class="spoor" cx="18" cy="18" r="15"/>${procent > 0
    ? `<circle class="vulling" cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="${Math.min(procent, 100)} 100" transform="rotate(-90 18 18)"/>` : ''}</svg>`;
  if (metTekst) span.append(h('b', {}, `${procent}%`));
  return span;
}

function merk(p) {
  const { letter, tekst } = plaats(p);
  return h('span', { class: 'merk' }, p.naam && h('span', { class: 'naam' }, p.naam), tekst && h('span', {}, tekst), letter && h('b', { class: 'letter' }, letter));
}

// Eén tik is één stap. Ingedrukt houden herhaalt de stap, steeds sneller.
function herhaalKnop(attrs, inhoud, stap) {
  let timer;
  let herhaald = false;
  const stop = () => clearTimeout(timer);
  const knop = h('button', { ...attrs,
    onpointerdown: (e) => {
      if (e.button !== 0) return;
      stop();
      herhaald = false;
      let wacht = 160;
      const herhaal = () => {
        if (!knop.isConnected) return;
        herhaald = true;
        stap();
        wacht = Math.max(35, wacht * 0.9);
        timer = setTimeout(herhaal, wacht);
      };
      timer = setTimeout(herhaal, 400);
    },
    onpointerup: stop, onpointercancel: stop, onpointerleave: stop,
    oncontextmenu: (e) => e.preventDefault(),
    onclick: () => { if (!herhaald) stap(); herhaald = false; },
  }, inhoud);
  return knop;
}

function statusKeuze(huidig, label, bijKeuze) {
  return h('select', { class: 'status', 'data-status': huidig, 'aria-label': label, onchange: (e) => {
    e.target.dataset.status = e.target.value;
    bijKeuze?.(e.target.value);
  } }, STATUSSEN.map((s) => h('option', { value: s.id, selected: s.id === huidig }, s.naam)));
}

// Opent een venster met een formulier. bijBewaren geeft een foutmelding terug, of niets als het goed is.
function venster({ titel, velden, knop = 'Bewaren', gevaar, bijBewaren, verwijder }) {
  const fout = h('p', { class: 'fout', role: 'alert' });
  const dialoog = h('dialog', { 'aria-label': titel },
    h('form', { novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const bericht = bijBewaren();
      if (bericht) fout.textContent = bericht;
      else dialoog.close();
    } },
    h('h2', {}, titel), velden, fout,
    h('div', { class: 'knoppen' },
      h('button', { type: 'button', class: 'knop stil', onclick: () => dialoog.close() }, 'Annuleren'),
      h('button', { class: gevaar ? 'knop gevaar' : 'knop' }, knop)),
    verwijder && h('button', { type: 'button', class: 'verwijder', onclick: () => { dialoog.close(); verwijder.actie(); } }, verwijder.tekst)));
  dialoog.addEventListener('close', () => dialoog.remove());
  document.body.append(dialoog);
  dialoog.showModal();
}

const bevestig = (titel, uitleg, knop, actie) =>
  venster({ titel, velden: h('p', {}, uitleg), knop, gevaar: true, bijBewaren: () => { actie(); } });

function datumTekst(datum) {
  if (datum === vandaag()) return 'Vandaag';
  const [j, m, d] = datum.split('-').map(Number);
  const jaar = j === new Date().getFullYear() ? undefined : 'numeric';
  return new Date(j, m - 1, d).toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'long', year: jaar });
}

const veld = (label, invoer, hulp) => h('label', { class: 'veld' }, h('span', {}, label), invoer, hulp && h('small', {}, hulp));

// ---------- Overzicht ----------

function toonOverzicht() {
  document.title = 'Muziek oefenen';
  if (filter && !data.instrumenten.some((i) => i.id === filter)) filter = null;
  const stukken = data.stukken.filter((s) => !filter || s.instrument === filter).sort((a, b) => b.gewijzigd - a.gewijzigd);
  const chip = (id, naam) => h('button', { class: 'chip', 'aria-pressed': String(filter === id), onclick: () => { filter = id; toonOverzicht(); } }, naam);

  app.replaceChildren(
    h('header', { class: 'kop' },
      h('h1', {}, 'Mijn stukken'),
      h('a', { class: 'rond', href: '#/instellingen', 'aria-label': 'Instrumenten en back-up' }, icoon('menu'))),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Kies een instrument' }, chip(null, 'Alles'), data.instrumenten.map((i) => chip(i.id, i.naam))),
    stukken.length
      ? h('ul', { class: 'stukken' }, stukken.map((s) => h('li', {}, h('a', { class: 'stuk', href: `#/stuk/${s.id}` },
          h('span', { class: 'stuktitel' }, s.titel),
          h('span', { class: 'onder' }, [s.componist, instrumentNaam(s.instrument)].filter(Boolean).join(' · ')),
          h('span', { class: 'statustekst', 'data-status': s.status }, statusNaam(s.status)),
          s.passages.length > 0 && h('span', { class: 'strook' }, s.passages.map((p) => {
            return h('span', { class: 'mini', 'data-status': p.status, 'aria-label': [plaatsTekst(p), p.bpm && `tempo ${p.bpm}`, p.doel && `${doelProcent(p)}% van doeltempo ${p.doel}`, statusNaam(p.status)].filter(Boolean).join(', '), role: 'img' },
              p.naam || plaats(p).kort, p.bpm && [icoon('noot'), String(p.bpm)], p.doel && doelCirkel(p));
          }))))))
      : h('div', { class: 'leeg' },
          h('p', {}, filter ? `Nog geen stukken voor ${instrumentNaam(filter).toLowerCase()}.` : 'Nog geen stukken.'),
          h('p', {}, 'Voeg een stuk toe en duid daarna de moeilijke passages aan.')),
    h('div', { class: 'onderbalk' }, h('button', { class: 'knop groot', onclick: () => bewerkStuk() }, icoon('plus'), 'Stuk toevoegen')));
}

function bewerkStuk(stuk) {
  const titel = h('input', { value: stuk?.titel ?? '', autocomplete: 'off', enterkeyhint: 'done' });
  const componist = h('input', { value: stuk?.componist ?? '', autocomplete: 'off' });
  const NIEUW = '+nieuw';
  const gekozen = stuk?.instrument ?? filter ?? data.instrumenten[0].id;
  const nieuwNaam = h('input', { autocomplete: 'off' });
  const nieuwVeld = veld('Naam van het nieuwe instrument', nieuwNaam);
  nieuwVeld.hidden = true;
  const instrument = h('select', { onchange: () => { nieuwVeld.hidden = instrument.value !== NIEUW; if (!nieuwVeld.hidden) nieuwNaam.focus(); } },
    data.instrumenten.map((i) => h('option', { value: i.id, selected: i.id === gekozen }, i.naam)),
    h('option', { value: NIEUW }, 'Ander instrument toevoegen…'));
  const spotify = h('input', { value: stuk?.spotify ?? '', inputmode: 'url', autocapitalize: 'off', autocomplete: 'off' });
  const youtube = h('input', { value: stuk?.youtube ?? '', inputmode: 'url', autocapitalize: 'off', autocomplete: 'off' });

  venster({
    titel: stuk ? 'Stuk aanpassen' : 'Nieuw stuk',
    velden: [
      veld('Titel', titel), veld('Componist (mag leeg blijven)', componist), veld('Instrument', instrument), nieuwVeld,
      veld('Spotify-link', spotify, 'In Spotify: Delen, dan Link kopiëren.'),
      veld('YouTube-link', youtube, 'In YouTube: Delen, dan Link kopiëren.'),
    ],
    bijBewaren: () => {
      if (!titel.value.trim()) return 'Vul een titel in.';
      const sp = spotify.value.trim() ? leesSpotify(spotify.value) : '';
      if (sp === null) return 'Deze Spotify-link wordt niet herkend. Kopieer hem via Delen in Spotify.';
      const yt = youtube.value.trim() ? leesYouTube(youtube.value) : { url: '' };
      if (yt === null) return 'Deze YouTube-link wordt niet herkend. Kopieer de link van één video.';
      let instrumentId = instrument.value;
      if (instrumentId === NIEUW) {
        const resultaat = voegInstrumentToe(nieuwNaam.value);
        if (resultaat.fout) return resultaat.fout;
        instrumentId = resultaat.id;
      }
      const isNieuw = !stuk;
      if (isNieuw) {
        stuk = { id: nieuweId(), status: STATUSSEN[0].id, feedback: '', passages: [] };
        data.stukken.push(stuk);
      }
      Object.assign(stuk, { titel: titel.value.trim(), componist: componist.value.trim(), instrument: instrumentId, spotify: sp, youtube: yt.url });
      opslaan(stuk);
      if (isNieuw) location.hash = `#/stuk/${stuk.id}`;
      else toonStuk(stuk);
    },
    verwijder: stuk && { tekst: 'Stuk verwijderen', actie: () =>
      bevestig('Stuk verwijderen?', `“${stuk.titel}” en alle passages ervan verdwijnen. Dit kan je niet ongedaan maken.`, 'Verwijderen', () => {
        data.stukken = data.stukken.filter((s) => s !== stuk);
        opslaan();
        location.hash = '#/';
      }) },
  });
}

// ---------- Eén stuk ----------

function toonStuk(stuk) {
  document.title = stuk.titel;
  const lijst = h('div');
  const log = h('div');
  let alleDagen = false;
  const tekenLog = () => {
    const dagen = logboek(stuk);
    const getoond = alleDagen ? dagen : dagen.slice(0, 7);
    log.replaceChildren(
      dagen.length
        ? h('ul', { class: 'log' }, getoond.map(({ datum, regels }) => h('li', {}, h('h3', {}, datumTekst(datum)),
            regels.map(({ passage, bpm }) => h('p', {}, merk(passage), h('span', { class: 'logtempo' }, bpm ? [icoon('noot'), `= ${bpm}`] : 'geoefend'))))))
        : h('p', { class: 'leeg klein' }, 'Tik bij een passage op “Geoefend”, dan komt ze hier met de datum en het tempo te staan.'),
      ...(getoond.length < dagen.length ? [h('button', { class: 'tekstknop', onclick: () => { alleDagen = true; tekenLog(); } }, `Alle ${dagen.length} dagen tonen`)] : []));
  };
  const tekenPassages = () => {
    lijst.replaceChildren(
      stuk.passages.length
        ? h('ul', { class: 'passages' }, stuk.passages.map((p) => passageKaart(stuk, p, tekenPassages, tekenLog)))
        : h('p', { class: 'leeg klein' }, 'Nog geen passages. Voeg er een toe met een naam, een letter of maatcijfers uit je partituur.'));
    tekenLog();
  };
  tekenPassages();

  const feedback = h('textarea', { rows: 4, value: stuk.feedback, 'aria-label': 'Feedback', placeholder: 'Bijvoorbeeld opmerkingen uit de les', oninput: () => { stuk.feedback = feedback.value; opslaan(stuk); } });

  app.replaceChildren(
    h('header', { class: 'kop' },
      h('a', { class: 'rond', href: '#/', 'aria-label': 'Terug naar mijn stukken' }, icoon('terug')),
      h('button', { class: 'tekstknop', onclick: () => bewerkStuk(stuk) }, 'Aanpassen')),
    h('h1', { class: 'titel' }, stuk.titel),
    h('p', { class: 'onder' }, [stuk.componist, instrumentNaam(stuk.instrument)].filter(Boolean).join(' · ')),
    h('div', { class: 'heelstuk' }, h('span', {}, 'Hele stuk'), statusKeuze(stuk.status, 'Status van het hele stuk', (v) => { stuk.status = v; opslaan(stuk); })),
    h('section', {},
      h('div', { class: 'sectiekop' }, h('h2', {}, 'Moeilijke passages'),
        h('button', { class: 'tekstknop', onclick: () => bewerkPassage(stuk, null, tekenPassages) }, icoon('plus'), 'Passage')),
      lijst),
    h('section', {}, h('h2', {}, 'Luisteren'), luisteren(stuk)),
    h('section', {}, h('h2', {}, 'Logboek'), log),
    h('section', {}, h('h2', {}, 'Feedback'), feedback));
}

function passageKaart(stuk, p, herteken, tekenLog) {
  const naam = plaatsTekst(p);
  const zet = (n) => {
    const nieuw = bpmOfNull(n);
    invoer.value = nieuw ?? '';
    if (nieuw === p.bpm) return;
    p.bpm = nieuw;
    opslaan(stuk);
    tekenGeoefend();
    tekenDoel();
  };
  const doel = h('div', { class: 'doel' });
  const tekenDoel = () => doel.replaceChildren(...(p.doel ? [doelCirkel(p, true), h('span', {}, `van doeltempo ${p.doel}`)] : []));
  tekenDoel();
  const geoefend = h('button', { class: 'geoefend', onclick: () => {
    wisselLog(p);
    opslaan(stuk);
    tekenGeoefend();
    tekenLog();
  } });
  const tekenGeoefend = () => {
    const gelogd = isGelogd(p);
    geoefend.setAttribute('aria-pressed', String(gelogd));
    if (gelogd) geoefend.textContent = p.bpm ? `In je logboek op ${p.bpm}` : 'In je logboek';
    else geoefend.textContent = p.bpm ? `Geoefend op ${p.bpm}` : 'Vandaag geoefend';
  };
  tekenGeoefend();
  const invoer = h('input', { type: 'number', inputmode: 'numeric', min: MIN_BPM, max: MAX_BPM, value: p.bpm ?? '', placeholder: '–', 'aria-label': `Metronoomcijfer ${naam}`,
    onfocus: (e) => e.target.select(), onchange: (e) => zet(e.target.value) });
  const stap = (d) => zet(p.bpm == null ? 60 : Math.max(MIN_BPM, p.bpm + d));
  return h('li', { class: 'passage' },
    h('button', { class: 'plaats', 'aria-label': `${naam} aanpassen`, onclick: () => bewerkPassage(stuk, p, herteken) }, merk(p), h('span', { class: 'pas' }, 'Aanpassen')),
    p.notitie && h('p', { class: 'notitie' }, p.notitie),
    h('div', { class: 'tempo' },
      icoon('noot'), h('span', { 'aria-hidden': 'true' }, '='), invoer,
      herhaalKnop({ class: 'rond', 'aria-label': `Trager, ${naam}` }, icoon('min'), () => stap(-1)),
      herhaalKnop({ class: 'rond', 'aria-label': `Sneller, ${naam}` }, icoon('plus'), () => stap(1))),
    doel,
    statusKeuze(p.status, `Status ${naam}`, (v) => { p.status = v; opslaan(stuk); }),
    geoefend);
}

function bewerkPassage(stuk, p, herteken) {
  const naam = h('input', { value: p?.naam ?? '', autocomplete: 'off' });
  const soort = h('select', { onchange: () => toonVelden() },
    h('option', { value: 'letter', selected: !p || !(p.van || p.tot) }, 'Repetitieletter'),
    h('option', { value: 'maat', selected: !!p && !!(p.van || p.tot) }, 'Maatcijfers'));
  const kant = h('select', { onchange: () => { toonVelden(); if (kant.value) aantal.focus(); } },
    [['', 'Vanaf de letter zelf'], ['voor', 'Aantal maten voor de letter'], ['na', 'Aantal maten na de letter']]
      .map(([waarde, naam]) => h('option', { value: waarde, selected: waarde === (p?.kant ?? '') }, naam)));
  const aantal = h('input', { type: 'number', inputmode: 'numeric', min: 1, value: p?.aantal ?? '' });
  const letter = h('input', { value: p?.letter ?? '', autocapitalize: 'characters', autocomplete: 'off', maxlength: 12 });
  const maat = (v) => h('input', { value: v ?? '', inputmode: 'numeric', autocomplete: 'off', maxlength: 6 });
  const van = maat(p?.van);
  const tot = maat(p?.tot);
  const bpm = h('input', { type: 'number', inputmode: 'numeric', min: MIN_BPM, max: MAX_BPM, value: p?.bpm ?? '' });
  const doel = h('input', { type: 'number', inputmode: 'numeric', min: MIN_BPM, max: MAX_BPM, value: p?.doel ?? '' });
  const keuze = statusKeuze(p?.status ?? STATUSSEN[0].id, 'Status');
  const notitie = h('input', { value: p?.notitie ?? '', autocomplete: 'off' });
  const aantalVeld = veld('Hoeveel maten?', aantal);
  const letterVelden = h('div', { class: 'groep' }, veld('Letter op de partituur', letter), veld('Waar begint de passage?', kant), aantalVeld);
  const maatVelden = h('div', { class: 'naast' }, veld('Van maat', van), veld('Tot maat', tot));
  const toonVelden = () => {
    letterVelden.hidden = soort.value !== 'letter';
    maatVelden.hidden = soort.value !== 'maat';
    aantalVeld.hidden = !kant.value;
  };
  toonVelden();
  venster({
    titel: p ? 'Passage aanpassen' : 'Nieuwe passage',
    velden: [
      veld('Naam (mag leeg blijven)', naam, 'Bijvoorbeeld: eerste groove'),
      veld('Aanduiden met', soort), letterVelden, maatVelden,
      h('div', { class: 'naast' }, veld('Tempo nu', bpm), veld('Doeltempo', doel)),
      veld('Status', keuze), veld('Notitie (mag leeg blijven)', notitie),
    ],
    bijBewaren: () => {
      const metLetter = soort.value === 'letter';
      const nieuw = {
        naam: naam.value.trim(),
        letter: metLetter ? letter.value.trim() : '',
        kant: metLetter ? kant.value : '',
        aantal: metLetter && kant.value ? aantalOfNull(aantal.value) : null,
        van: metLetter ? '' : van.value.trim(),
        tot: metLetter ? '' : tot.value.trim(),
        bpm: bpmOfNull(bpm.value), doel: bpmOfNull(doel.value), status: keuze.value, notitie: notitie.value.trim(),
      };
      if (metLetter && !nieuw.letter && (kant.value || !nieuw.naam)) return kant.value ? 'Vul de repetitieletter in.' : 'Vul een repetitieletter of een naam in.';
      if (metLetter && kant.value && !nieuw.aantal) return 'Vul in hoeveel maten.';
      if (!metLetter && !nieuw.van && !nieuw.tot && !nieuw.naam) return 'Vul een maatcijfer of een naam in.';
      if (nieuw.van && nieuw.tot && Number(nieuw.tot) < Number(nieuw.van)) return 'De laatste maat komt voor de eerste.';
      if (p) Object.assign(p, nieuw);
      else stuk.passages.push({ id: nieuweId(), log: [], ...nieuw });
      opslaan(stuk);
      herteken();
    },
    verwijder: p && { tekst: 'Passage verwijderen', actie: () =>
      bevestig('Passage verwijderen?', `De passage “${plaatsTekst(p)}” verdwijnt, ook uit het logboek. Dit kan je niet ongedaan maken.`, 'Verwijderen', () => {
        stuk.passages = stuk.passages.filter((x) => x !== p);
        opslaan(stuk);
        herteken();
      }) },
  });
}

// ---------- Spotify en YouTube ----------

function luisteren(stuk) {
  if (!stuk.spotify && !stuk.youtube) {
    return h('button', { class: 'knop stil', onclick: () => bewerkStuk(stuk) }, 'Spotify- of YouTube-link toevoegen');
  }
  return h('div', { class: 'luisteren' },
    stuk.youtube && youtubeSpeler(leesYouTube(stuk.youtube)),
    stuk.spotify && h('a', { class: 'knop stil', href: stuk.spotify, target: '_blank', rel: 'noopener' }, 'Open in Spotify', icoon('uit')));
}

let youtubeApi;
function laadYouTube() {
  youtubeApi ??= new Promise((klaar, mislukt) => {
    window.onYouTubeIframeAPIReady = () => klaar(window.YT);
    const script = h('script', { src: 'https://www.youtube.com/iframe_api' });
    script.onerror = () => { youtubeApi = undefined; script.remove(); mislukt(new Error('YouTube niet bereikbaar')); };
    document.head.append(script);
  });
  return youtubeApi;
}

function youtubeSpeler(video) {
  const beeld = h('div', { class: 'video' });
  const snelheden = h('div', { class: 'snelheden', role: 'group', 'aria-label': 'Snelheid van de video' });
  const uitleg = h('p', { class: 'uitleg', role: 'status' });
  const start = h('button', { class: 'knop', onclick: async () => {
    start.disabled = true;
    uitleg.textContent = 'Video laden…';
    try {
      const YT = await laadYouTube();
      if (!beeld.isConnected) return;
      const plek = h('div');
      beeld.replaceChildren(plek);
      new YT.Player(plek, {
        videoId: video.id,
        width: '100%',
        height: '100%',
        playerVars: { playsinline: 1, rel: 0, start: video.start, origin: location.origin },
        events: {
          onReady: ({ target }) => { uitleg.textContent = ''; toonSnelheden(target); },
          onPlaybackRateChange: ({ data: snelheid }) => markeer(snelheid),
          onError: ({ data: code }) => {
            uitleg.textContent = code === 101 || code === 150
              ? 'De maker laat deze video niet toe in andere apps. Open hem in YouTube.'
              : 'Deze video speelt hier niet af. Open hem in YouTube.';
          },
        },
      });
    } catch {
      start.disabled = false;
      uitleg.textContent = 'YouTube is niet bereikbaar. Controleer je internet en probeer opnieuw.';
    }
  } }, icoon('speel'), 'Video hier openen');
  beeld.append(start);

  const markeer = (snelheid) => {
    for (const knop of snelheden.children) knop.setAttribute('aria-pressed', String(Number(knop.dataset.snelheid) === snelheid));
  };
  const toonSnelheden = (speler) => {
    const mogelijk = speler.getAvailablePlaybackRates().filter((s) => s <= 1);
    snelheden.replaceChildren(...mogelijk.map((s) => h('button', { class: 'chip', 'data-snelheid': s, onclick: () => speler.setPlaybackRate(s) }, `${Math.round(s * 100)}%`)));
    markeer(speler.getPlaybackRate());
  };

  return h('div', { class: 'youtube' }, beeld, snelheden, uitleg,
    h('a', { class: 'knop stil', href: video.url, target: '_blank', rel: 'noopener' }, 'Open in YouTube', icoon('uit')));
}

// ---------- Instrumenten en back-up ----------

function naamFout(naam, behalve) {
  if (!naam) return 'Vul een naam in.';
  if (data.instrumenten.some((i) => i !== behalve && i.naam.toLowerCase() === naam.toLowerCase())) return `${naam} staat al in de lijst.`;
}

function voegInstrumentToe(ruweNaam) {
  const naam = ruweNaam.trim();
  const fout = naamFout(naam);
  if (fout) return { fout };
  const instrument = { id: nieuweId(), naam };
  data.instrumenten.push(instrument);
  return { id: instrument.id };
}

function bewerkInstrument(instrument) {
  const naam = h('input', { value: instrument?.naam ?? '', autocomplete: 'off' });
  venster({
    titel: instrument ? 'Instrument aanpassen' : 'Nieuw instrument',
    velden: veld('Naam', naam),
    bijBewaren: () => {
      if (instrument) {
        const fout = naamFout(naam.value.trim(), instrument);
        if (fout) return fout;
        instrument.naam = naam.value.trim();
      } else {
        const { fout } = voegInstrumentToe(naam.value);
        if (fout) return fout;
      }
      opslaan();
      toonInstellingen();
    },
    verwijder: instrument && { tekst: 'Instrument verwijderen', actie: () => {
      const aantal = data.stukken.filter((s) => s.instrument === instrument.id).length;
      if (aantal) return meld(`Er ${aantal === 1 ? 'staat nog 1 stuk' : `staan nog ${aantal} stukken`} bij ${instrument.naam}. Geef die eerst een ander instrument.`);
      if (data.instrumenten.length === 1) return meld('Je hebt minstens één instrument nodig.');
      data.instrumenten = data.instrumenten.filter((i) => i !== instrument);
      opslaan();
      toonInstellingen();
    } },
  });
}

async function maakBackup() {
  const bestand = new File([JSON.stringify(data, null, 2)], `muziek-oefenen-${vandaag()}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [bestand] })) {
    try {
      await navigator.share({ files: [bestand] });
      return;
    } catch (fout) {
      if (fout.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(bestand);
  h('a', { href: url, download: bestand.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function zetBackupTerug(bestand) {
  let nieuw;
  try {
    nieuw = normaliseer(JSON.parse(await bestand.text()));
  } catch (fout) {
    return meld(fout instanceof SyntaxError ? 'Dit bestand is geen back-up van deze app.' : fout.message);
  }
  bevestig('Back-up terugzetten?', `De back-up bevat ${nieuw.stukken.length} stuk(ken). Ze vervangen de ${data.stukken.length} stuk(ken) die nu in de app staan.`, 'Terugzetten', () => {
    data = nieuw;
    if (opslaan()) meld('De back-up is teruggezet.');
    toonInstellingen();
  });
}

function toonInstellingen() {
  document.title = 'Instrumenten en back-up';
  const bestand = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { if (bestand.files[0]) zetBackupTerug(bestand.files[0]); bestand.value = ''; } });
  app.replaceChildren(
    h('header', { class: 'kop' }, h('a', { class: 'rond', href: '#/', 'aria-label': 'Terug naar mijn stukken' }, icoon('terug'))),
    h('section', {},
      h('div', { class: 'sectiekop' }, h('h2', {}, 'Instrumenten'), h('button', { class: 'tekstknop', onclick: () => bewerkInstrument() }, icoon('plus'), 'Instrument')),
      h('ul', { class: 'rijen' }, data.instrumenten.map((i) => h('li', {}, h('button', { onclick: () => bewerkInstrument(i) }, i.naam, h('span', { class: 'pas' }, 'Aanpassen')))))),
    h('section', {}, h('h2', {}, 'Back-up'),
      h('p', { class: 'uitleg' }, 'Je gegevens staan alleen op dit toestel. Bewaar af en toe een back-up, bijvoorbeeld in Bestanden, zodat je niets kwijtraakt. Met een back-up zet je alles ook over naar een ander toestel.'),
      h('div', { class: 'luisteren' },
        h('button', { class: 'knop', onclick: maakBackup }, 'Back-up bewaren'),
        h('button', { class: 'knop stil', onclick: () => bestand.click() }, 'Back-up terugzetten'), bestand)));
}

// ---------- Start ----------

function toon() {
  document.querySelectorAll('dialog').forEach((d) => d.close());
  const stukId = location.hash.match(/^#\/stuk\/(.+)$/)?.[1];
  const stuk = data.stukken.find((s) => s.id === stukId);
  if (stuk) toonStuk(stuk);
  else if (location.hash === '#/instellingen') toonInstellingen();
  else toonOverzicht();
  scrollTo(0, 0);
}

addEventListener('hashchange', toon);
// Een tweede open venster van de app mag de nieuwste gegevens niet overschrijven.
addEventListener('storage', () => { data = laad(); toon(); });
toon();
navigator.storage?.persist?.().catch(() => {});
navigator.serviceWorker?.register('sw.js').catch((fout) => console.error(fout));
