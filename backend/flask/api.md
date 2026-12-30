# Rifting Wrapped API

The Flask app in [`app.py`](app.py), served by gunicorn on Render.

- **Base URL:** `https://riftingwrapped.onrender.com`
- **Format:** JSON unless noted. Errors are `{"error": "...", "message": "..."}` with the matching status code.
- **Players** are identified by Riot `puuid`. Look one up by Riot ID with `/users/by-riot-id`.
- **`year`:** routes marked **Y** below need `?year=2026`. A missing or non-numeric year is a `400`. Each wrap year's matches live in their own collection (`matches-26`).
- **Rate limits** are per IP (Flask-Limiter). A `429` means slow down; the limits are listed with each route that has one.
- **Caching:** stat responses are cached in memory for a few minutes. Leaderboards come from a copy the hourly job precomputes.

## Players

| Method | Route | Y | What it returns |
|---|---|---|---|
| `GET` | `/health` | | `{"status": "ok"}` |
| `GET` | `/users/count` | | `{"count": n}`, the number of tracked players |
| `GET` | `/users/search?q=fak&limit=5` | | Search box autocomplete: up to `limit` (max 10) players whose name starts with `q`, case-insensitive. `Name#Ta` matches the exact name and tags starting `Ta`. Limit 120/minute |
| `GET` | `/users/spotlight?count=8` | Y | Cards for the home page carousel, from the precomputed pool |
| `GET` | `/users/{puuid}` | | The player record: name, tag, region, level, icon, `status`, progress counts |
| `GET` | `/users/by-riot-id/{displayName}/{tag}/{region}` | | The same record, found by Riot ID (case-insensitive) |
| `GET` | `/users/{puuid}/queue` | Y | Place in the processing queue and an estimated wait, for the waiting page |
| `POST` | `/users` | | Register a player. See below |
| `POST` | `/users/{puuid}/notify` | | Email me when this Wrapped is ready. Body `{"email"}`; `year` defaults to the current wrap year. Limit 5/hour, 20/day |
| `POST` | `/users/{puuid}/email-return` | | The page was opened from the ready email. Keeps the player's first such visit for 30 days, for the live ops count. `204`, or `404` for an unknown player. Limit 60/hour |
| `DELETE` | `/users/{puuid}?scope=year\|all` | Y | Admin only. See below |

**`POST /users`** takes a form body with `displayName`, `tag` and `region` (a platform code such as `NA1`, `EUW1` or `KR`).
- **New player:** returns `201`. The API checks the Riot ID with Riot, saves the player as `starting`, and dispatches the `player_init` run for the player's routing group and the `match_consumer` workflow, each at most once every 15 seconds. If GitHub refuses a dispatch, the player stays `starting`: the next run for that group, or the workflow's schedule, picks them up.
- **Wrong region:** if the Riot ID exists but has no League account on `region`, the API tries the other servers on the same Riot routing (for example LA1 → NA1, LA2, BR1, OC1), one attempt each, within 10 seconds. If the account is found, the player is registered there. The response's `region` is that server and `corrected_from` is the server that was picked; `corrected_from` is `null` when no correction was needed. If no nearby server has the account, the response is `404`.
- **Already tracked:** returns `409` with the existing record. If Riot reports a new name for the same account, the stored name is updated.
- **Previously failed:** registers again and returns `200`.
- **Errors:** `404` if Riot doesn't know the Riot ID, `503` if Riot keeps rate-limiting, and `502` if Riot can't be reached.
- **Limit:** `SIGNUP_RATE_LIMIT`, by default 5 a minute, 20 an hour and 50 a day.

**`DELETE /users/{puuid}`** needs the admin key in an `X-API-Key` header and is limited to 20 an hour. Add `confirm=true` to actually delete; without it the response only reports what would be removed.
- `scope=year` removes only that year's matches and map grid.
- `scope=all` removes every year's data and the player record.

**Player `status`** values:

| Status | Meaning |
|---|---|
| `starting` | Registered; the producer hasn't queued their matches yet |
| `pending` | Matches are queued or being processed |
| `done` | Wrapped is ready |
| `done_with_errors` | Ready, but some matches failed to load |
| `failed` | Registration or queuing failed. Searching again retries |

The frontend treats `done` and `done_with_errors` as ready.

## Wrapped stats

All of these take `/{puuid}?year=` (**Y**) and count only matches that have stored stats, so queued or failed matches never skew the numbers.

| Route | What it returns |
|---|---|
| `/summary/{puuid}` | Everything the first slides need in one call |
| `/champs/{puuid}` | Games per champion |
| `/matchesByDate/{puuid}` | Games per day, for the calendar heatmap |
| `/matchTotals/{puuid}` | Totals and averages: games, hours, kills, deaths and more |
| `/totalStats/{puuid}` | Year totals and the most-played champion |
| `/role/{puuid}` | Games per position |
| `/damage/{puuid}` | Damage dealt and taken, by type |
| `/objectives/{puuid}` | Dragons, barons, heralds, grubs, towers and inhibitors |
| `/forfeit/{puuid}` | Surrender and early-surrender counts |
| `/highestStatGames/{puuid}?stat=kills&limit=5` | The best games for one stat. A `stat` that isn't allowed is a `400` |
| `/kda/{puuid}` | Best and worst KDA games |
| `/cs/{puuid}` | Best and worst CS games, plus CS averages |
| `/killFrequency/{puuid}` | How many games had each kill count |
| `/deathFrequency/{puuid}` | How many games had each death count |
| `/pings/{puuid}` | Ping totals by type |
| `/mapEvents/{puuid}` | Kill and death positions on Summoner's Rift, as a grid. Only games with a stored timeline count, which for new players means their newest 20 |

## Weekly recap

| Method | Route | What it returns |
|---|---|---|
| `GET` | `/weekly/{puuid}?week=0&tz=0` | One week of a player's games, with totals and awards. `week` is weeks back from this week (0 to 60). `tz` is the visitor's UTC offset in minutes, as JavaScript's `getTimezoneOffset()` returns it (positive west of UTC, -840 to 840), so weeks run Monday to Sunday in their own time. Out of range is a `400` |

The weekly leaderboard below uses UTC weeks instead, since it ranks everyone together. A late-Sunday game can count in different weeks on the two pages.

## Leaderboards and friends boards

| Method | Route | What it returns |
|---|---|---|
| `GET` | `/leaderboards?period=week\|year&year=` | Top 10 by games, hours, kills, win rate and KDA. Win rate and KDA need 10 games a week or 100 a year |
| `POST` | `/boards` | Create a board. An optional body `{"puuid"}` adds that tracked player as the first member. Returns its `id`. Limit 10/hour, 30/day |
| `GET` | `/boards/{id}?period=week\|year&year=` | The board's members, each ranked on every stat. Rates need 3 games a week or 20 a year |
| `POST` | `/boards/{id}/join` | Add the tracked player in the body `{"puuid"}`. Joining twice changes nothing. Limit 20/hour |

## Sharing and SEO

These return HTML or images, not JSON. Amplify proxies the site's own short links to them (see `amplify-redirects.json`).

| Route | Site link | What it serves |
|---|---|---|
| `/share/{year}/{puuid}` (also `/share/{puuid}?year=`) | `/s/{year}/{puuid}` | A page with link-preview tags that sends visitors on to the Wrapped |
| `/share/{puuid}/image.jpg?year=` | | The preview image. Limit 60/minute |
| `/share/week/{puuid}/{monday}` | `/s/week/{puuid}/{monday}` | The same for one week's recap (`monday` is `YYYY-MM-DD`, a Monday no later than this week and at most 60 weeks back); sends visitors on to that week |
| `/share/week/{puuid}/{monday}/image.jpg` | | That week's preview image (UTC week). Limit 60/minute |
| `/get_card_preview/{puuid}?year=` | | `{"champName", "username", "hoursPlayed"}` for the in-app share card |
| `/board-invite/{id}` | `/b/{id}` | An invite page with "Join X's board" preview tags that sends visitors to the board |
