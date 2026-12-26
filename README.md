# CourtLine PRO

NBA and NFL player props with real lines, real results, and a source for every number.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.13 or newer.

```bash
npm install
npm run build
npm start
```

On a Mac you can double-click `Start CourtLine.command` instead. It does the same and opens the page. If port 3000 is taken it uses 3100, 3200 or 3300.

**To update**, download the new version, open it anywhere, and double-click its `Start CourtLine.command`. It closes the older copy if one is running, copies your saved history over, and opens on the same address. The old folder is left as it was.

Open http://localhost:3000. The first start downloads three seasons of games. A setup screen shows the progress and opens the site once this season and today's props are in. Older seasons keep downloading while you use it. After that it starts in seconds and keeps itself up to date. No API keys are needed.

## Accounts

Visitors can look at the homepage, the schedule, injuries, the first three props, and up to three players, three teams and three games a day. Opening more shows a sign-up popup. An account is free and unlocks everything.

- Accounts, tracked bets, pinned players and saved views live in this site's own database. Passwords are stored as salted hashes, never as text.
- There is no email service, so addresses are not verified and there are no reset emails. If someone forgets their password, an admin can reset it, or run `npm run password -- their@email.com` in this folder. It prints a new one.
- Visitors get 3 free views of each kind a day, starting again at midnight where the server runs. An admin can change the number. A visitor who clears their cookies starts again, as on any site without a login.

## Admin

Sign up on the site, then run `npm run admin -- your@email.com` in this folder. Log in and open **Admin** (or `/admin`). It shows who is on the site, requests and page views, and the help inbox. It can suspend, log out, reset, promote or delete accounts, change the free limit, close sign-ups, post a message to everyone and start a data refresh. Changes are kept in an activity log. `npm run admin` lists the admins, and `--remove` after an email takes the role away.

Only totals are counted, not which person opened which page. Passwords are never visible.

## Google, Apple and Discord

Each button shows on the log in form once an admin has saved that company's keys under Admin, Google and Apple. The page there lists the steps and the return address to register. Google and Discord work on localhost. Apple needs a paid developer account and an https address. The keys are stored in this site's database, so keep the `data` folder private.

If someone's Google email already has an account here, they log in with that account's password once, and the two are joined after that. This is because addresses are not verified at sign-up.

## Put it online

Use any host that runs a Docker container with a **persistent disk**, such as Render, Railway or Fly.io. Mount the disk at `/data`. Give it 1 GB of memory. On a host without a disk (plain Cloud Run, for example) it still works, but it downloads everything again after each restart.

On a plain Ubuntu server, such as Oracle Cloud's free one, copy this folder there and run `sudo SITE=name.duckdns.org DUCK_TOKEN=your-token bash deploy/install.sh`. It sets up Node, https, automatic restarts and a daily backup on the same disk. Run it again from a newer copy to update. Leave out `DUCK_TOKEN` if the address is not from DuckDNS. Ports 80 and 443 must be open in the host's own firewall page too.

**On Google AI Studio** the disk is wiped at every restart, so accounts and bets need an online database. Make a free one at [turso.tech](https://turso.tech), then add its address and token as the secrets `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. Every change to an account, bet, help message or setting is copied there and loaded back at each start. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` too, because there is no command line on the published site. Only the published site uses the database. The preview keeps its own throwaway accounts.

Run one copy only. The data lives in one SQLite file, and one process keeps it fresh.

## The one rule

A missing number shows as a dash. Nothing is estimated to fill a gap, and projections are always labelled.

| Data | Source | Refreshed |
| --- | --- | --- |
| Schedules, live scores, NBA box scores and play-by-play | ESPN | 45 seconds during games, 5 minutes otherwise |
| Injuries | ESPN | 10 minutes |
| Player prop lines: DraftKings opening, current and closing | ESPN odds feed | 8 minutes |
| Player prop lines with alternates | Unibet (Kambi), Bovada | 8 minutes |
| NFL weekly stats, play-by-play, snap counts, tracking stats | nflverse (official data) | 4 hours |
| Weather at the stadium now | Airport reports from the US Aviation Weather Center, then the National Weather Service | 6 minutes while a page is open |
| Weather at finished NFL games | Official schedule (nflverse), then archived airport reports from Iowa State University, also for rain and snow | 3 hours |
| NFL game forecast, hour by hour | US National Weather Service, with Open-Meteo beside it and for games abroad | 30 minutes |
| Stadium opening dates, seats, location, altitude | Wikipedia (seats as given by NBA.com), US Geological Survey, Open-Meteo for altitude abroad | Written into `shared/arenas.ts` |
| Stadium photos | Wikimedia Commons, credited on each photo, kept in `data/cache` | Once |

These are public feeds without a contract. If one changes or blocks requests, that part goes blank and `/status` says so.

## What is in it

- **How to use** (`/guide`): a searchable picture guide to the whole site, with seven short videos and numbered pictures. The words are in `src/guidetext.ts`, the pictures and videos in `public/tour`. The page still works if a picture is missing.
- **Props**: every prop as a heat table with hit rates, matchup grade, streak, projection, defense and pace ranks, shot spots and value. 98 NBA and 74 NFL filters in one row of menus: hit rates over seven windows, price, averages, role, matchup, the opponent's rank in every defensive stat, shot zone and shot type (season or recent games), shot profile, game and injuries. They live in the address bar and can be saved.
- **Player research**: chart against the real closing lines, a filter panel (suggested, opponent ranks, splits, stats) with search, sliders and any number of games, up to 14 teammates in or out, the full roster of either team down the left side, an injury report for both teams with dates and details, real prices from every book at whatever line you pick (with a clearly marked fair-odds estimate where no book prices it), matchup radar, shot zones, splits, similar players and roles. Use the left and right arrow keys to change player, Shift with up and down to change stat.
- **NFL weather**: every game page shows the stadium now, the four hours from kickoff, the roof, and what wind and cold have gone with before. `/nfl/weather` has the whole week. Every NFL player has a Weather tab with their record by wind, temperature, rain and roof.
- **NBA stadiums**: every NBA game has a Stadium tab with the building's photo and facts, nine numbers ranked against the 30 homes, how visitors shoot there, the last 24 totals against the closing line, each team's trip, and how tonight's players have done on that floor. `/nba/stadiums` compares all 30.
- **NFL field maps**: tap a zone or a gap to see what the player does there, what the next defense allows there with its rank, game by game, its worst days and who else gets the ball there.
- **Christmas touch**: lights, a hat on the logo and light snow from 1 December to 6 January. Turn it off in Settings.
- **Key defense**: what the next opponent allows on the chosen prop, overall and to each position, with average, league average and rank for the season, the last few games or at that venue. Includes what drives the stat, quarters and halves, how overs landed against them, and who faced them lately.
- **Player profile**: percentiles against regulars at the same position, scoring make-up, shooting zones (the player, the opponent's defense, or both together), assist zones (where the player's assists turn into baskets, who scores them, and how many the opponent allows from each spot) or NFL field maps, minutes and score with the player on the floor, first baskets.
- **Cheat sheet**: every team coming up with expected points, rest and the defense they face, plus soft and tough spots by position.
- **Combos**: how often two teammates' props landed in the same game. The slip shows the same history for everything on it.
- **First to score**: who scores first, tips, and first touchdowns.
- **Compare and Explorer**: up to three players side by side, and any two stats plotted for every player or team.
- **Power ratings and Officials**: schedule-adjusted ratings, quarter scoring, and scoring and fouls by referee.
- **Game pages**: score flow, win chance, rotations, box score, what decided it and how props landed.
- **Team pages**: best lineups, scoring with each player on and off, rating over time.
- **Trends**: the strongest streaks that fit tonight's situation, next to what the price needs.
- **Odds**: every book side by side, middles, arbitrage and game lines.
- **Strategy tester**: set your own rules and see how they would have done at closing prices this season, using only what was known before each game.
- **Alternate lines, Role changes, Injury boost**: every alternate line next to how often it was cleared, players whose minutes or usage moved, and what teammates did when a regular was out.
- **Calculators**: odds converter, fair odds, expected value, parlay, hedge, arbitrage and a luck check.
- **Slip and bets**: wagers in rupees, another currency or units, graded from box scores.
- **What works**: the popular betting angles tested at closing prices. None of the simple ones made money this season.

The matchup grade describes the opponent: what they allow the position, their team defense, pace, and where the player gets the ball. It ignores the price and is not a prediction.

## How it is laid out

- `shared/` market definitions, odds maths and bet grading, used by server and browser
- `server/` collection (`nba`, `nfl`, `props`, `ingest`, `live`), storage (`db`, `store`), numbers (`analytics`, `deep`, `flow`, `model`, `ratings`), accounts (`auth`), tools (`tools`), schedule (`jobs`) and API (`api`)
- `src/` the site
- `test/` run with `npm test`

`npm run dev` starts it with live reload. `npm run check` checks types.

## Known limits

- NFL props from DraftKings come without prices in this feed, so past NFL bets show win rates and no returns.
- DraftKings closing lines go back to the start of the 2026-27 season, plus 103 NBA games from 2025-26.
- NBA play types (isolation, pick and roll) need NBA.com data, which blocks cloud servers. Shot types from play-by-play are used in their place.
- Lineup numbers use only games whose rebuilt shifts match the official minutes and plus-minus. Each team page says how many that is.
- Tracked bets are saved to the account. Back up and Restore on My bets moves them between sites.
