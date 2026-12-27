// Alle gegevens staan op het toestel zelf, onder één sleutel in localStorage.
import { leesSpotify, leesYouTube } from './links.js';

const SLEUTEL = 'muziek-oefenen';
export const MIN_BPM = 20;
export const MAX_BPM = 400;

// De naam mag je vrij aanpassen; laat de id staan, want die zit in de bewaarde gegevens.
export const STATUSSEN = [
  { id: 'veel', naam: 'Nog veel oefenen' },
  { id: 'dagelijks', naam: 'Dagelijkse herhaling' },
  { id: 'herhalen', naam: 'Gekend, herhaling nodig' },
  { id: 'gekend', naam: 'Gekend' },
];

export const nieuweId = () => crypto.randomUUID();

function beginData() {
  return {
    versie: 1,
    instrumenten: [{ id: 'klarinet', naam: 'Klarinet' }, { id: 'drum', naam: 'Drum' }],
    stukken: [],
  };
}

export function bpmOfNull(waarde) {
  const n = Math.round(Number(waarde));
  if (waarde === '' || waarde == null || !Number.isFinite(n) || n <= 0) return null;
  return Math.min(MAX_BPM, Math.max(MIN_BPM, n));
}

// Datum van vandaag op dit toestel, als JJJJ-MM-DD.
export function vandaag(d = new Date()) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

// Is deze passage op die dag al genoteerd op het tempo dat nu ingesteld staat?
export const isGelogd = (p, datum = vandaag()) => p.log.some((r) => r.datum === datum && r.bpm === p.bpm);

// Noteert de passage op het ingestelde tempo, of haalt die regel weer weg. Per dag kunnen er meerdere tempo's staan.
export function wisselLog(p, datum = vandaag()) {
  if (isGelogd(p, datum)) p.log = p.log.filter((r) => r.datum !== datum || r.bpm !== p.bpm);
  else p.log.push({ datum, bpm: p.bpm });
}

// Het logboek van een stuk: [{ datum, regels: [{ passage, bpm }] }], nieuwste dag eerst.
export function logboek(stuk) {
  const dagen = new Map();
  for (const passage of stuk.passages) {
    for (const { datum, bpm } of passage.log) {
      if (!dagen.has(datum)) dagen.set(datum, []);
      dagen.get(datum).push({ passage, bpm });
    }
  }
  return [...dagen].map(([datum, regels]) => ({ datum, regels })).sort((a, b) => b.datum.localeCompare(a.datum));
}

const tekst = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
const status = (v) => (STATUSSEN.some((s) => s.id === v) ? v : STATUSSEN[0].id);

export function aantalOfNull(waarde) {
  const n = Number(waarde);
  return Number.isInteger(n) && n > 0 && n < 1000 ? n : null;
}

function leesPlaats(p) {
  const letter = tekst(p.letter);
  const van = tekst(p.van);
  const tot = tekst(p.tot);
  const notitie = tekst(p.notitie);
  if (!letter) return { letter, kant: '', aantal: null, van, tot, notitie };
  const kant = ['voor', 'na'].includes(p.kant) && aantalOfNull(p.aantal) ? p.kant : '';
  // Vroeger kon een passage een letter én maatcijfers hebben. De maatcijfers verhuizen dan naar de notitie.
  const maten = van || tot ? plaats({ van, tot }).tekst : '';
  return { letter, kant, aantal: kant ? aantalOfNull(p.aantal) : null, van: '', tot: '', notitie: [maten, notitie].filter(Boolean).join(', ') };
}

// Maakt ingelezen gegevens volledig en veilig. Geeft een fout als het geen back-up van deze app is.
export function normaliseer(ruw) {
  if (!ruw || typeof ruw !== 'object' || !Array.isArray(ruw.stukken) || !Array.isArray(ruw.instrumenten)) {
    throw new Error('Dit is geen back-up van deze app.');
  }
  if (ruw.versie > 1) throw new Error('Deze back-up komt uit een nieuwere versie van de app.');
  const instrumenten = ruw.instrumenten
    .filter((i) => i && tekst(i.id) && tekst(i.naam))
    .map((i) => ({ id: tekst(i.id), naam: tekst(i.naam) }));
  if (!instrumenten.length) instrumenten.push(...beginData().instrumenten);
  const stukken = ruw.stukken.filter((s) => s && tekst(s.titel)).map((s) => ({
    id: tekst(s.id) || nieuweId(),
    titel: tekst(s.titel),
    componist: tekst(s.componist),
    instrument: instrumenten.some((i) => i.id === s.instrument) ? s.instrument : instrumenten[0].id,
    status: status(s.status),
    spotify: leesSpotify(s.spotify) || '',
    youtube: leesYouTube(s.youtube)?.url || '',
    feedback: typeof s.feedback === 'string' ? s.feedback : '',
    gewijzigd: Number(s.gewijzigd) || 0,
    passages: (Array.isArray(s.passages) ? s.passages : []).filter(Boolean).map((p) => ({
      id: tekst(p.id) || nieuweId(),
      naam: tekst(p.naam),
      ...leesPlaats(p),
      bpm: bpmOfNull(p.bpm),
      doel: bpmOfNull(p.doel),
      status: status(p.status),
      log: (Array.isArray(p.log) ? p.log : [])
        .filter((r) => r && /^\d{4}-\d{2}-\d{2}$/.test(r.datum))
        .map((r) => ({ datum: r.datum, bpm: bpmOfNull(r.bpm) })),
    })),
  }));
  return { versie: 1, instrumenten, stukken };
}

export function laad() {
  const bewaard = localStorage.getItem(SLEUTEL);
  if (!bewaard) return beginData();
  try {
    return normaliseer(JSON.parse(bewaard));
  } catch (fout) {
    // Nooit stilletjes overschrijven: zet de onleesbare gegevens opzij.
    localStorage.setItem(`${SLEUTEL}-onleesbaar-${Date.now()}`, bewaard);
    console.error(fout);
    return beginData();
  }
}

export function bewaar(data) {
  localStorage.setItem(SLEUTEL, JSON.stringify(data));
}

// Hoeveel procent van het doeltempo je haalt, of null zonder doel. Naar beneden afgerond: 100 is echt gehaald.
export function doelProcent(p) {
  return p.doel ? Math.floor(((p.bpm ?? 0) / p.doel) * 100) : null;
}

// Een passage staat bij een repetitieletter (eventueel een aantal maten ervoor of erna) of bij maatcijfers.
// Met een naam mag de plaats leeg zijn.
export function plaats(p) {
  if (p.letter) {
    const afstand = p.aantal && p.kant ? `${p.aantal} ${p.aantal === 1 ? 'maat' : 'maten'} ${p.kant}` : '';
    return { letter: p.letter, tekst: afstand, kort: afstand ? `${p.aantal} ${p.kant} ${p.letter}` : p.letter };
  }
  const maten = p.van && p.tot && p.van !== p.tot ? `${p.van}–${p.tot}` : p.van || p.tot;
  return { letter: '', tekst: maten ? `maat ${maten}` : '', kort: maten || '' };
}

export function plaatsTekst(p) {
  const { letter, tekst } = plaats(p);
  const waar = [tekst, letter && `letter ${letter}`].filter(Boolean).join(' ');
  return [p.naam, waar].filter(Boolean).join(', ');
}
