<div align="center">

<h1><img src="public/favicon-32x32.png" /> Rifting Wrapped</h1>

**Your League of Legends year in review: top champions, best and worst games, and how many hours you really spent on the Rift. Riot-approved, with 36k+ players.**

<img src="https://img.shields.io/badge/React-blue?style=for-the-badge"/>
<img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge"/>
<img src="https://img.shields.io/badge/Flask-ffff00?style=for-the-badge"/>
<img src="https://img.shields.io/badge/MongoDB-4ea94b?style=for-the-badge"/>
<img src="https://img.shields.io/badge/GitHub%20Actions-2088FF?style=for-the-badge"/>
<img src="https://img.shields.io/badge/AWS%20Amplify-FF2088?style=for-the-badge"/>
<img src="https://img.shields.io/badge/Render-000000?style=for-the-badge"/>
<img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge"/>

<img src="README/landing.gif" />

**[riftingwrapped.com](https://www.riftingwrapped.com/)**

</div>

## What it does

Enter a Riot ID and Rifting Wrapped pulls that account's public match history for the year, then turns it into a swipeable recap. No login is needed. It works in all 15 League regions, and the home and FAQ pages are also in Spanish, Portuguese, Vietnamese and Korean.

<div align="center">
<img src="README/demo.gif" />
</div>

- **Yearly Wrapped.** 16 slides covering games and hours played, champion and role breakdowns, best and worst games, combat totals, objectives, pings, and a heatmap of where you kill and die on Summoner's Rift.
- **Weekly recap.** The same idea for a single week, with awards for the week's standout games. You can step back through earlier weeks and share a week with its own preview image.
- **Leaderboards.** Top 10 players this week and this year by games, hours, kills, win rate and KDA. Win rate and KDA need a minimum number of games.
- **Friends boards.** Make a private board, share its invite link, and rank your group by the same stats.
- **Share cards.** Every Wrapped has a share link with its own preview image for Discord, X and other sites, and the card can be saved as an image.
- **Ready email.** Big accounts take a while to load the first time. Players can leave an email address and get one message when their Wrapped is ready.

Stats update hourly, so recaps stay current through the year.

<div align="center">
<img src="README/weekly.png" width="49%" alt="A weekly recap: games, win rate, hours, KDA, champion of the week and awards" />
<img src="README/leaderboards.png" width="49%" alt="The public leaderboards, with names blurred" />
</div>

## How it works

```mermaid
flowchart LR
    U[Browser] -->|search a Riot ID| API[Flask API<br/>Render]
    API -->|register player| DB[(MongoDB Atlas)]
    API -->|dispatch| P[Producer<br/>GitHub Actions]
    P -->|queue the year's match IDs| DB
    C[Consumer<br/>one thread per Riot region] -->|claim queued matches| DB
    C -->|match + timeline| RIOT[Riot API]
    S[Hourly scraper] -->|new matches for every player| RIOT
    S --> DB
    J[Hourly precompute] -->|leaderboards, spotlight| DB
    FE[React app<br/>AWS Amplify] -->|stats endpoints| API
    U --> FE
```

1. **Sign-up.** Searching a new Riot ID calls `POST /users`. The API checks the account with Riot, saves the player as waiting, and starts the producer run for the player's Riot routing group.
2. **Producer** (`player_init.yaml`). One run at a time per Riot routing group (Americas, Europe, Asia) works through every sign-up waiting in that group, oldest first. For each player it lists the match IDs they played this year and queues each one in MongoDB. While sign-ups outrun the Riot key, a first-time player gets only their newest 50 games (the `MATCH_CAP` repository variable; 0 queues the whole year). Only the newest 20 games are marked to get a timeline. Timelines are a second Riot call per game and only feed the kill/death map.
3. **Consumer** (`match_consumer.yaml`). Runs one worker thread per Riot routing region (Americas, Europe, Asia, SEA), since Riot's rate limits apply per region. Each worker works through its region's queue, stores the stats, and marks the player done when their queue is empty. Riot sometimes returns a match with no data; those are skipped. While the queue is backed up, `SKIP_TIMELINES` leaves timelines out and marks those matches `timelineSkipped` so they can be fetched later. The consumer takes 80% of the Riot key's rate limit, the producer 10%, and the sign-up API the rest.
4. **Waiting page.** While the queue drains, the site shows the player's place in line and an estimated time, based on recent throughput.
5. **Staying current.** An hourly scraper adds new games for every tracked player. An hourly precompute job rebuilds the public leaderboards and the home page's player spotlight, so requests don't scan the match collection.
6. **Frontend.** The React app reads everything from the Flask API. Public pages (home, leaderboards, FAQ and the policy pages) are pre-rendered at build time for search engines and link previews.

The full API reference is in [`backend/flask/api.md`](backend/flask/api.md).

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 18, React Router 7, Vite, Chart.js, D3, heatmap.js, react-helmet-async |
| API | Flask, gunicorn, Flask-Limiter, Pillow (share images) |
| Data | MongoDB Atlas |
| Workers | Python scripts on GitHub Actions (producer, consumer, scraper, precompute) |
| Hosting | AWS Amplify (frontend), Render (API) |
| Email | Resend |
| Tests | Vitest + Testing Library and a Puppeteer smoke test (frontend), plain-assert test files (backend), run in CI on every PR |

## Running it locally

You need Node 24, Python 3.12, a MongoDB database and a [Riot API key](https://developer.riotgames.com/).

**Frontend**

```bash
npm install
npm start          # Vite dev server on http://localhost:3000
npm test           # Vitest
npm run typecheck  # TypeScript
npm run lint       # Oxlint (code) and Stylelint (CSS must use the tokens in index.html)
npm run smoke      # opens every page in Chrome with made-up API replies
npm run check      # all four checks above, as GitHub runs them
npm run build      # bakes in the player count, builds to build/, then pre-renders the public pages
```

Create a `.env` in the repo root that points the app at an API:

```
REACT_APP_API_ENDPOINT=http://localhost:5000
```

**API**

```bash
cd backend/flask
pip install -r api-requirements.txt
flask --app app run            # http://localhost:5000
```

It reads `MONGO_URI` and `RIOT_API_KEY` from the environment. Sign-ups also need `GITHUB_TOKEN` to start the workflows.

**Workers**

```bash
cd backend/actions
pip install -r requirements.txt
python user_producer.py "Faker" "KR1" KR      # queue one player's matches
python user_producer.py --drain asia          # queue every waiting sign-up in a routing group
python match_consumer.py                      # process the queue
```

Put `MONGO_URI` and `RIOT_API_KEY` in `backend/actions/.env`.

**Tests**

```bash
npm run check
python backend/actions/test_consumer.py      # each backend test file runs on its own, or use pytest
python backend/flask/test_leaderboards.py
```

## Repository layout

```
src/                 React app (pages, slides, charts, shared resources)
public/              static assets, robots.txt, OG images
scripts/             build steps: player-count bake-in, pre-rendering, OG image generator
backend/flask/       the API (app.py), leaderboards, share images, API reference
backend/actions/     workers: producer, consumer, hourly scraper, precompute jobs, Riot client
.github/workflows/   CI plus the scheduled and on-demand worker jobs
amplify-redirects.json  Amplify rewrite rules (pre-rendered pages, share and invite proxies)
```

## License

The code is released under the [MIT License](LICENSE). Champion art and other League of Legends assets belong to Riot Games and are not covered by it.

## Disclaimer

Rifting Wrapped uses only publicly available match data.

Rifting Wrapped isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
