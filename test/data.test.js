import test from 'node:test';
import assert from 'node:assert/strict';
import { leesSpotify, leesYouTube } from '../docs/links.js';
import { normaliseer, bpmOfNull, plaatsTekst, doelProcent, wisselLog, logboek } from '../docs/data.js';

const ID = 'dQw4w9WgXcQ';

test('YouTube-links worden herkend', () => {
  for (const link of [
    `https://www.youtube.com/watch?v=${ID}&list=abc`, `https://youtu.be/${ID}?si=xyz`, `m.youtube.com/watch?v=${ID}`,
    `https://youtube.com/shorts/${ID}`, `https://music.youtube.com/watch?v=${ID}`, `Kijk eens: https://youtu.be/${ID}`,
  ]) assert.equal(leesYouTube(link)?.id, ID, link);
  assert.equal(leesYouTube(`https://youtu.be/${ID}?t=1m30s`).start, 90);
  for (const fout of ['', 'klarinet', 'https://youtube.com/@kanaal', `https://voorbeeld.be/watch?v=${ID}`]) assert.equal(leesYouTube(fout), null, fout);
});

test('Spotify-links worden herkend', () => {
  assert.equal(leesSpotify('spotify:track:abc123'), 'https://open.spotify.com/track/abc123');
  assert.equal(leesSpotify('Luister https://open.spotify.com/track/abc?si=1'), 'https://open.spotify.com/track/abc?si=1');
  assert.equal(leesSpotify('javascript:alert(1)//open.spotify.com/'), null);
  assert.equal(leesSpotify('https://open.spotify.com.kwaad.be/track/1'), null);
});

test('metronoomcijfer blijft binnen de grenzen', () => {
  assert.deepEqual(['', null, 'x', 0, '72', 5, 999].map(bpmOfNull), [null, null, null, null, 72, 20, 400]);
});

test('een back-up wordt veilig ingelezen', () => {
  assert.throws(() => normaliseer({ iets: 1 }));
  assert.throws(() => normaliseer({ versie: 2, stukken: [], instrumenten: [] }));
  const d = normaliseer({ instrumenten: [{ id: 'k', naam: 'Klarinet' }], stukken: [{ titel: 'X', instrument: 'weg', spotify: 'javascript:1', status: '?', passages: [{ letter: 'B', van: 4, tot: 8, bpm: 60, notitie: 'zacht' }] }] });
  assert.equal(d.stukken[0].instrument, 'k');
  assert.equal(d.stukken[0].spotify, '');
  assert.equal(d.stukken[0].status, 'veel');
  assert.equal(plaatsTekst(d.stukken[0].passages[0]), 'letter B');
  assert.equal(d.stukken[0].passages[0].notitie, 'maat 4–8, zacht');
  assert.deepEqual(normaliseer(JSON.parse(JSON.stringify(d))), d);
});

test('het logboek noteert elk geoefend tempo met de datum', () => {
  const p = { bpm: 60, log: [] };
  wisselLog(p, '2026-12-26');
  wisselLog(p, '2026-12-27');
  p.bpm = 70; wisselLog(p, '2026-12-27');
  const kort = () => logboek({ passages: [p] }).map((d) => [d.datum, ...d.regels.map((r) => r.bpm)]);
  assert.deepEqual(kort(), [['2026-12-27', 60, 70], ['2026-12-26', 60]]);
  wisselLog(p, '2026-12-27');
  assert.deepEqual(kort(), [['2026-12-27', 60], ['2026-12-26', 60]]);
});

test('het doeltempo wordt een percentage', () => {
  assert.deepEqual([[74, 92], [91.9, 92], [92, 92], [100, 80], [null, 92], [74, null]].map(([bpm, doel]) => doelProcent({ bpm, doel })), [80, 99, 100, 125, 0, null]);
});

test('een passage staat bij een letter of bij maatcijfers', () => {
  assert.equal(plaatsTekst({ letter: 'B', kant: 'voor', aantal: 4 }), '4 maten voor letter B');
  assert.equal(plaatsTekst({ letter: 'B', kant: 'na', aantal: 1 }), '1 maat na letter B');
  assert.equal(plaatsTekst({ letter: '', van: '24', tot: '32' }), 'maat 24–32');
});

test('een passage mag enkel een naam hebben', () => {
  assert.equal(plaatsTekst({ naam: 'eerste groove', letter: '', van: '', tot: '' }), 'eerste groove');
  assert.equal(plaatsTekst({ naam: 'eerste groove', letter: '', van: '1', tot: '8' }), 'eerste groove, maat 1–8');
});
