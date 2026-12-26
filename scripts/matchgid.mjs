// Link beIN guide rows to 365 games and keep the 365 game id on each fixture.
// Rules (parent, 26 Dec): the game must fall on the Cairo day we are building,
// both teams must match in order (home -> home, away -> away), and a guide row
// that matches more than one game is ambiguous and is dropped instead of guessed.
// Channels and commentators are built exactly as before; this only adds `gid`.

export function cairoDay(iso) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(iso));
}

export function groupGuideRows(rows) {
  const byMatch = new Map();
  for (const [ch, title] of rows) {
    const m = String(title).split(' - ')[0].split(' vs ');
    if (m.length !== 2) continue;
    const k = m[0].trim() + '|' + m[1].trim();
    if (!byMatch.has(k)) byMatch.set(k, { home: m[0].trim(), away: m[1].trim(), chans: new Set() });
    byMatch.get(k).chans.add(ch);
  }
  return byMatch;
}

export function linkFixtures({ ar, enById, rows, todayCairo, same, satFor }) {
  const byMatch = groupGuideRows(rows);
  const games = ar.filter(g => cairoDay(g.startTime) === todayCairo && enById.has(g.id));

  // Which guide rows match which game, in both directions.
  const rowsToGames = new Map(); // row key -> Set(game id)
  const gameToRows = new Map();  // game id  -> Set(row key)
  for (const [k, v] of byMatch) {
    for (const g of games) {
      const e = enById.get(g.id);
      if (same(e.homeCompetitor.name, v.home) && same(e.awayCompetitor.name, v.away)) {
        if (!rowsToGames.has(k)) rowsToGames.set(k, new Set());
        rowsToGames.get(k).add(g.id);
        if (!gameToRows.has(g.id)) gameToRows.set(g.id, new Set());
        gameToRows.get(g.id).add(k);
      }
    }
  }

  // A guide row that could be more than one game is ambiguous: it contributes no
  // game id and no channels, and it is reported instead of guessed.
  const ambiguous = [...rowsToGames].filter(([, ids]) => ids.size > 1)
    .map(([key, ids]) => ({ key, matches: ids.size, reason: 'guide-row' }));
  const ambiguousKeys = new Set(ambiguous.map(a => a.key));

  const byId = new Map(games.map(g => [g.id, g]));
  // Build every candidate fixture first, then emit only the keys that resolve to one game.
  const byKey = new Map(); // output key -> [{ gid, chs }]
  for (const [gid, rowKeys] of gameToRows) {
    const usable = [...rowKeys].filter(k => !ambiguousKeys.has(k));
    if (!usable.length) continue; // every row that matched this game was ambiguous
    const g = byId.get(gid);
    const chans = new Set(); // rows with different spellings of the same fixture merge
    for (const k of usable) for (const c of byMatch.get(k).chans) chans.add(c);
    const chs = [...chans].map(n => ({
      n, enc: 'enc', lbl: 'مشفرة · Irdeto', sat: satFor(n),
      // 27 Dec (parent): a channel that comes from beIN's official guide is confirmed for the
      // match, whatever the channel number - what can be uncertain is the tuning data, not the channel.
      unv: false,
    }));
    const key = `${g.competitionId}|${g.homeCompetitor.name}|${g.awayCompetitor.name}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push({ gid, chs });
  }

  const fixtures = {};
  for (const [key, list] of byKey) {
    if (list.length !== 1) {
      // Two 365 records land on the same card: never let the last one overwrite the first.
      ambiguous.push({ key, matches: list.length, reason: 'output-key' });
      continue;
    }
    const { gid, chs } = list[0];
    fixtures[key] = { src: 'official', from: 'جدول beIN الرسمي', chs, gid };
  }
  return { fixtures, skipped: ambiguous, guideRows: byMatch.size };
}
