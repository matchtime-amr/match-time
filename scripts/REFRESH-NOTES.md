# Match Time refresh — run book (rebuilt 16 Dec 2026 after a workspace reset)

Everything a cycle needs lives in this repo (`scripts/`) plus the published JSON at the repo root.
If the workspace is wiped again: re-download the five JSONs from https://matchtime-amr.github.io/match-time/,
re-download these scripts, and carry on. Nothing else is required.

## Files
- Repo root: `fixtures.json`, `events.json`, `players.json`, `teams.json`, `highlights.json`, `channels.json` (published, app reads them).
- `scripts/refresh.mjs` — beIN rows + 365 → `public/fixtures.json` (beIN-sourced fixtures only).
- `scripts/kooora_add2.py` — adds today's matches from the Kooora daily article (channel + commentator), never invents.
- `scripts/commentators.py` — fills commentators on existing fixtures from the same article.
- `scripts/flt2.py` — keeps only beIN grid rows whose slot starts 60 min before to 5 min after a 365 kickoff.
- `scripts/events.py` — 365 live data → `fixtures.json` `live` blocks + `events.json` snapshot.
- `scripts/teams.py` — league tables, form, h2h → `teams.json`.
- `scripts/players.mjs` — ages/national teams for lineups → `players.json`.
- `scripts/highlights.mjs` → `/tmp/hl-feed.json`; `scripts/merge.mjs` merges feed into `highlights.json`;
  `scripts/feedfilter.py` keeps only real match-highlight items; `scripts/plan.mjs` + `scripts/mkjs.mjs` build `search.js`;
  `scripts/pick.mjs` matches search results to finished matches (score, order, official channel, duration, date).
- `scripts/strip.json` — permanent blocked video ids. Add every geo-blocked/dead id here (commit it).
- `scripts/grab-all.js` — browser script that scrapes the beIN tv-guide grid.

## Cycle order
1. beIN guide on a **dedicated config-h lease** (never the GitHub lease): `grab-all.js` via execute-js → `{n, rows:[[ch,title,"HH:MM-HH:MM"]]}`.
   140-180 rows = healthy; ~8 rows with null channels = the widget never rendered. 0 beIN matches is normal on
   days when every fixture is on a non-beIN channel (Saudi on ثمانية, Egyptian on ON Sport/Max, Serie A on stc tv).
2. Save rows to `/tmp/rows_all.txt` (`ch | title | time`), fetch 365 for today into `/tmp/g.json`, run `flt2.py`,
   then `node scripts/refresh.mjs /tmp/rows5b.json` (run from the PWA folder, writes `public/fixtures.json`).
3. Kooora article for today (web_search "جدول مباريات اليوم <weekday> <day> <month> <year> القنوات الناقلة والمعلقين site:kooora.com"),
   then `kooora_add2.py <url>` and `commentators.py <url>`.
4. `events.py`, `teams.py`, `players.mjs --limit 500 --seconds 75` (repeat until remaining=0).
5. Highlights, **every cycle, never skipped** (24 Dec 2026): `highlights.mjs /tmp/hl-feed.json` → `merge.mjs /tmp/hl-feed.json` → `feedfilter.py highlights.json` →
   `plan.mjs` → `mkjs.mjs` → YouTube search on a youtube.com tab → `results.json` → `pick.mjs results.json highlights.json`.
   The old shortcut “skip the YouTube pass when nothing has finished” is gone: it is exactly what left two evening
   cycles with a fresh `fixtures.json` and a day-old `highlights.json`. Finished match → search it, verify it, link it.
   `highlights.mjs` now also reads **Sports United** (المتحدة للرياضة, Egyptian league rights holder) and **ON Sport**,
   so Egyptian summaries reach the feed without a search pass.
6. Stamp `generated` on every file whose content changed, in the same commit. Upload only changed files.
7. Guard before the commit: `node scripts/hlcheck.mjs` must print OK. It fails when `highlights.json` is older
   than `fixtures.json`, and it lists today's finished matches that still have no link — fix that before uploading.

## Rules that keep biting
- **Compact JSON**: any file over ~250k chars must be dumped with `separators=(',',':')` or the commit silently fails.
  Keep `players.json` and `teams.json` compact on disk so blob comparison stays exact.
- **Upload**: `https://github.com/matchtime-amr/match-time/upload/main`, push text into `window.__c` in ~42k-char chunks
  (`window.__c=[...];` then `window.__c.push(...);` — a chunk without its closing bracket is a SyntaxError),
  attach with `File` + `DataTransfer` on `input[type=file]`, wait until the file rows appear, set the commit message
  input, click the real "Commit changes" button. Path-prefixed file names (`scripts/events.py`) work.
  Several files can go in one commit; wait for "Uploading N of N" to finish before clicking Commit.
- **Verify**: blob sha from the git trees API must equal `git hash-object <local>`; then the deployment for that commit
  must reach `success`; then the published `https://matchtime-amr.github.io/match-time/<file>` must parse equal to local.
- **Never link a video before the parent's checker approves it.** Unverified picks are reverted; the ids go to the parent.
- **Fixtures and highlights ship together.** Run `node scripts/hlcheck.mjs` before every commit. A fresh `fixtures.json`
  committed next to an older `highlights.json` is the defect that keeps coming back (twice in one evening, 24 Dec 2026).
- **Time-box the hunt for a summary.** One search pass per finished match. If no summary is verified playable from Egypt
  in that pass, publish the match with no link and move on — one more cycle at most, then `rejected.json`. Never hold
  a cycle open hunting for a clip that does not exist.
- **ON Sport / ON TV / ORA** lay the score bar RTL, so swapped digits on their graphics are not reversed.
- **beIN**: TV channels are allowed and required on UCL cards; beIN's YouTube videos stay blocked.
- Commentators only from the Kooora article, never typed. Unknown field → `null`, never a guess.

## Rejections (parent, 17 Dec 2026)
- `scripts/strip.json` = ids that must never appear again (geo-blocked, or replaced on the parent's decision).
  `scripts/rejected.json` = candidates that never got a real playback verdict, with match, channel, why and date.
  `pick.mjs` (v8) reads both and never proposes a listed id again; `merge.mjs` drops listed ids from items and clears them from match links.
- Rule: a candidate that is not confirmed by real playback from Egypt within two cycles is rejected permanently and goes on the list.
- Never run `pick.mjs` just to test it: it writes `highlights.json`. Copy the file aside first, or point it at a scratch copy.

## When Kooora's own article is late (17 Dec 2026 midnight)
- At 00:05 Kooora's article for the new day may not exist yet. Mirrors republish the whole table verbatim
  (they state the original is Kooora) — e.g. nabdn.com / sa24.co. `scripts/kooora_mirror.py <url>` parses that
  plain-text table ("match / time / channel / commentator") and adds today's 365 fixtures that are missing.
- If a match's channel still cannot be confirmed, publish the fixture with a chs entry `{n:"لسه مش متأكدة", unv:true}`:
  app.js keeps the "القنوات الناقلة" button (an empty chs hides it) and lists the row under "قنوات ناقلة غير مؤكدة".
  Never leave a match out of the day and never invent a channel name.
- refresh.mjs does not write `gid`; set it from 365 before running events.py or that fixture gets no live block.
