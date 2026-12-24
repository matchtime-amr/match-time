# Match Time (ماتش تايم) - PWA source and daily refresh

Live: https://matchtime-amr.github.io/match-time/
Repo (built files only): https://github.com/matchtime-amr/match-time (branch main, root, GitHub Pages)

## Layout
- src/ (App.tsx, data.ts, style.css, main.tsx, files-shim.tsx), public/ (index.html, manifest, sw.js, icons)
- build.mjs: esbuild, output in dist/. Flat deploy files = index.html, app.js, app.css, sw.js, manifest.webmanifest, fixtures.json, icons.
- scripts/bein-extract.js: JS to run with cloud_browser execute-js on the beIN guide page. Returns LIVE rows as [[channel,"Home vs Away - ..."],...].
- scripts/refresh.mjs: matches rows to 365Scores (today only) and writes public/fixtures.json.

## Daily data refresh (no rebuild needed)
The app fetches fixtures.json from its own origin at runtime and merges it over the bundled data.
1. Cloud browser (beinsports.com blocks non-cloud IPs, 403): open https://www.beinsports.com/en-mena/tv-guide, wait for the guide to render, run scripts/bein-extract.js, save the result as rows.json.
2. node scripts/refresh.mjs rows.json  -> public/fixtures.json
3. Upload that file to the repo root through GitHub web UI (below). Pages redeploys in about 30-60 s.
4. Verify: fetch https://matchtime-amr.github.io/match-time/fixtures.json, size must be > 0 and match the local file.

## Upload via GitHub web UI
Signed-in cloud browser profile config-c, vault login "GitHub - Match Time (adam.amr1620202@gmail.com)" (account matchtime-amr). Never print or paste the password.
1. Navigate to https://github.com/matchtime-amr/match-time/upload/main
2. Quirk: the browser upload tool prefixes names with a counter (e.g. 13-app.js). Before uploading, run once via execute-js on that page:
   window.__fx=false;document.addEventListener("change",e=>{const i=e.target;if(i.type!=="file"||window.__fx)return;const fs=[...i.files];if(!fs.some(f=>/^\d+-/.test(f.name)))return;e.stopImmediatePropagation();const dt=new DataTransfer();fs.forEach(f=>dt.items.add(new File([f],f.name.replace(/^\d+-/,""),{type:f.type})));i.files=dt.files;window.__fx=true;i.dispatchEvent(new Event("change",{bubbles:true}));window.__fx=false;},true);
3. find "Choose your files" input, upload-file fixtures.json (one file per call, wait ~4 s).
4. Confirm the staged name is plain fixtures.json (it may be listed twice; that is fine), click "Commit changes" (commit directly to main).
5. Check the live file size is not 0. On my first commit two files landed as 0 bytes; recommitting fixed it.
Reload the upload page before each new batch (the listener is lost on navigation).

## Code changes
Edit src/, run node build.mjs, copy dist outputs into the flat file set, bump `V` in sw.js (cache name) so clients refresh, upload changed files the same way.

## Highlights (الملخص) refresh, every refresh
Run this in the same cycle and the same commit as `fixtures.json`. Before committing, `node scripts/hlcheck.mjs`
must print OK: it fails when `highlights.json` is older than `fixtures.json`, the exact defect that left finished
Egyptian-league matches without a «شوف الملخص» button twice on 24 Dec 2026.
The app reads highlights.json from its own origin (list of recent official-channel YouTube videos: id, title, publish time). Without refreshes clips go stale (the app only uses a clip published within 4 days after kickoff).
1. Run in the workspace (Node 18+, no packages, no login, about 15 s): node highlights.mjs highlights.json   (the script is scripts/highlights.mjs in this repo; it reads the official YouTube RSS feeds of Premier League, LaLiga, Serie A, Bundesliga, UEFA, the Saudi league, the Süper Lig, the Egyptian league, **Sports United** (المتحدة للرياضة, the Egyptian rights holder that publishes the «ملخص مباراة» videos) and **ON Sport** (goals clips), and keeps only videos that pass the oembed check).
2. Upload highlights.json to the repo root exactly like fixtures.json (same upload page, rename listener, each file twice).
3. Verify: the live file https://matchtime-amr.github.io/match-time/highlights.json must be larger than 0 bytes and identical to the local one. Known quirk: a commit can land a file as 0 bytes. Recommit if so. Do this check for every file in the batch.
4. If a channel prints FAIL, report it. If the script fails entirely, leave the old file (clips just disappear after 4 days).
5. Run several times a day (clips appear hours after the final whistle).
