// node --test scripts/matchgid.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { linkFixtures, cairoDay } from './matchgid.mjs';

const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const satFor = (n) => `SAT:${n}`;
const g = (id, home, away, start) => ({
  id, competitionId: 7, startTime: start,
  homeCompetitor: { name: home }, awayCompetitor: { name: away },
});
const en = (ar) => new Map(ar.map(x => [x.id, { id: x.id, homeCompetitor: x.homeCompetitor, awayCompetitor: x.awayCompetitor }]));

test('keeps the 365 game id and the same channels as before', () => {
  const ar = [g(101, 'Fulham', 'Brighton', '2026-12-26T17:00:00+02:00')];
  const rows = [['beIN SPORTS 2', 'Fulham vs Brighton - English Premier League 2026/2027 - Week 17']];
  const { fixtures } = linkFixtures({ ar, enById: en(ar), rows, todayCairo: '2026-12-26', same, satFor });
  const f = fixtures['7|Fulham|Brighton'];
  assert.equal(f.gid, 101);
  assert.deepEqual(f.chs, [{ n: 'beIN SPORTS 2', enc: 'enc', lbl: 'مشفرة · Irdeto', sat: 'SAT:beIN SPORTS 2', unv: false }]);
  assert.equal(f.commentator, undefined, 'commentators are not touched here');
});

test('rejects a game that is not on the Cairo day being built', () => {
  const ar = [g(102, 'Fulham', 'Brighton', '2026-12-27T17:00:00+02:00')];
  const rows = [['beIN SPORTS 2', 'Fulham vs Brighton - English Premier League 2026/2027 - Week 17']];
  const { fixtures } = linkFixtures({ ar, enById: en(ar), rows, todayCairo: '2026-12-26', same, satFor });
  assert.equal(Object.keys(fixtures).length, 0);
});

test('cairoDay uses Africa/Cairo, so 23:30 UTC is already the next day', () => {
  assert.equal(cairoDay('2026-12-26T23:30:00Z'), '2026-12-27');
  assert.equal(cairoDay('2026-12-26T21:59:00Z'), '2026-12-26');
});

test('rejects reversed home/away', () => {
  const ar = [g(103, 'Brighton', 'Fulham', '2026-12-26T17:00:00+02:00')];
  const rows = [['beIN SPORTS 2', 'Fulham vs Brighton - English Premier League 2026/2027 - Week 17']];
  const { fixtures } = linkFixtures({ ar, enById: en(ar), rows, todayCairo: '2026-12-26', same, satFor });
  assert.equal(Object.keys(fixtures).length, 0);
});

test('drops an ambiguous guide row instead of guessing a game id', () => {
  const ar = [
    g(104, 'Fulham', 'Brighton', '2026-12-26T17:00:00+02:00'),
    g(105, 'Fulham', 'Brighton', '2026-12-26T19:00:00+02:00'),
  ];
  const rows = [['beIN SPORTS 2', 'Fulham vs Brighton - English Premier League 2026/2027 - Week 17']];
  const { fixtures, skipped } = linkFixtures({ ar, enById: en(ar), rows, todayCairo: '2026-12-26', same, satFor });
  assert.equal(Object.keys(fixtures).length, 0);
  assert.deepEqual(skipped, [{ key: 'Fulham|Brighton', matches: 2, reason: 'guide-row' }]);
});

test('one game matching two identical guide rows still yields a single fixture', () => {
  const ar = [g(106, 'Fulham', 'Brighton', '2026-12-26T17:00:00+02:00')];
  const rows = [
    ['beIN SPORTS 2', 'Fulham vs Brighton - English Premier League 2026/2027 - Week 17'],
    ['beIN SPORTS EN 1', 'Fulham vs Brighton - English Premier League 2026/2027 - Week 17'],
  ];
  const { fixtures } = linkFixtures({ ar, enById: en(ar), rows, todayCairo: '2026-12-26', same, satFor });
  const keys = Object.keys(fixtures);
  assert.equal(keys.length, 1);
  assert.equal(fixtures[keys[0]].gid, 106);
  assert.equal(fixtures[keys[0]].chs.length, 2);
});

test('two guide rows spelling the same fixture differently keep both channels and the game id', () => {
  const ar = [g(107, 'Fulham', 'Brighton & Hove Albion', '2026-12-26T17:00:00+02:00')];
  const rows = [
    ['beIN SPORTS 2', 'Fulham vs Brighton & Hove Albion - English Premier League 2026/2027 - Week 17'],
    ['beIN SPORTS EN 1', 'Fulham vs Brighton - English Premier League 2026/2027 - Week 17'],
  ];
  const { fixtures, skipped } = linkFixtures({ ar, enById: en(ar), rows, todayCairo: '2026-12-26', same: (a, b) => String(a).toLowerCase().startsWith(String(b).toLowerCase()) || String(b).toLowerCase().startsWith(String(a).toLowerCase()), satFor });
  const keys = Object.keys(fixtures);
  assert.equal(keys.length, 1, 'one fixture, not two');
  assert.equal(fixtures[keys[0]].gid, 107);
  assert.deepEqual(fixtures[keys[0]].chs.map(c => c.n).sort(), ['beIN SPORTS 2', 'beIN SPORTS EN 1']);
  assert.deepEqual(skipped, []);
});

test('an ambiguous row writes no game id and contributes no channels', () => {
  const ar = [
    g(108, 'Fulham', 'Brighton', '2026-12-26T17:00:00+02:00'),
    g(109, 'Fulham', 'Brighton', '2026-12-26T19:00:00+02:00'),
  ];
  const rows = [['beIN SPORTS 2', 'Fulham vs Brighton - English Premier League 2026/2027 - Week 17']];
  const { fixtures, skipped } = linkFixtures({ ar, enById: en(ar), rows, todayCairo: '2026-12-26', same, satFor });
  assert.equal(Object.keys(fixtures).length, 0, 'no fixture is emitted from an ambiguous row');
  assert.deepEqual(skipped, [{ key: 'Fulham|Brighton', matches: 2, reason: 'guide-row' }]);
});

test('a clean row still links its game while a sibling ambiguous row is dropped', () => {
  const ar = [
    g(110, 'Fulham', 'Brighton', '2026-12-26T17:00:00+02:00'),
    g(111, 'Fulham', 'Brighton', '2026-12-26T19:00:00+02:00'),
    g(112, 'Everton', 'Sunderland', '2026-12-26T17:00:00+02:00'),
  ];
  const rows = [
    ['beIN SPORTS 2', 'Fulham vs Brighton - English Premier League 2026/2027 - Week 17'],
    ['beIN SPORTS 3', 'Everton vs Sunderland - English Premier League 2026/2027 - Week 17'],
  ];
  const { fixtures, skipped } = linkFixtures({ ar, enById: en(ar), rows, todayCairo: '2026-12-26', same, satFor });
  const keys = Object.keys(fixtures);
  assert.equal(keys.length, 1);
  assert.equal(keys[0], '7|Everton|Sunderland');
  assert.equal(fixtures[keys[0]].gid, 112);
  assert.deepEqual(skipped, [{ key: 'Fulham|Brighton', matches: 2, reason: 'guide-row' }]);
});

test('two 365 records on the same card are reported, never overwritten silently', () => {
  // Same Arabic names (same output key), different English spellings, different games.
  const ar = [
    g(113, 'فولهام', 'برايتون', '2026-12-26T15:00:00+02:00'),
    g(114, 'فولهام', 'برايتون', '2026-12-26T19:00:00+02:00'),
  ];
  const enById = new Map([
    [113, { id: 113, homeCompetitor: { name: 'Fulham' }, awayCompetitor: { name: 'Brighton' } }],
    [114, { id: 114, homeCompetitor: { name: 'Fulham' }, awayCompetitor: { name: 'Brighton and Hove Albion' } }],
  ]);
  const rows = [
    ['beIN SPORTS 2', 'Fulham vs Brighton - English Premier League 2026/2027 - Week 17'],
    ['beIN SPORTS EN 1', 'Fulham vs Brighton and Hove Albion - English Premier League 2026/2027 - Week 17'],
  ];
  const { fixtures, skipped } = linkFixtures({ ar, enById, rows, todayCairo: '2026-12-26', same, satFor });
  assert.deepEqual(fixtures, {}, 'no card is emitted when two records collide');
  assert.deepEqual(skipped, [{ key: '7|فولهام|برايتون', matches: 2, reason: 'output-key' }]);
});
