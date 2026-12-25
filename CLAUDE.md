# Working on Rifting Wrapped

React + TypeScript site (`src/`), Flask API (`backend/flask/`), Python workers (`backend/actions/`). `README.md` covers setup and layout; `backend/flask/api.md` documents every API route.

A merge or push to `master` deploys to the live site. Work on a branch and open a pull request.

## Done means

- `npm run check` passes: types, lint, unit tests, then every page opened in Chrome at phone and desktop size. While working, `npm run smoke -- week` runs only the checks named "week".
- If you touched `backend/`: `python -m pytest -q backend` passes (needs `pip install pytest` plus both requirements files).
- New logic has a unit test beside it (`Thing.test.ts`).
- You looked at any visual change at 390px and 1280px wide.

Fix what a check reports. Don't loosen a rule or delete a test to make it pass.

## Interface

- Colors, spacing, font sizes, weights and radii come from the tokens at the top of `index.html`. Charts read them through `src/resources/theme.ts`.
- Buttons are `Button` or `ButtonLink` (`src/components/ui/`), switches are `Toggle`. Wrap controls inside a slide in `TapGuard`, so tapping them doesn't change slide.
- Slides use `StatCard`; one with nothing to show uses `EmptySlide`.
- No small uppercase labels above headings on new pages.
- Pages should show useful charts or data, not long text.
- Long names must fit: Riot allows 16 characters plus a 5-character tag. In a grid or flex row, the shrinking item needs `min-width: 0`.

## Text and translations

Home, FAQ, the wrapped, the weekly recap and the waiting page exist in English, Spanish, Portuguese, Vietnamese and Korean. Their text lives in `statText.tsx`, `homeText` and `faqText`, never in the component, and a new string needs all five languages. Champions are stored by Riot ID (`MonkeyKing`); show the name with the helpers in `statText.tsx`.

## Data

- GET requests that can be cached go through `fetchCached`; signed-in requests through `authFetch`.
- `src/types/api.ts` describes the API's replies but nothing checks it against the API. Change both, and `backend/flask/api.md`, in the same pull request.
- The site and the API deploy separately, so each must work with the previous version of the other.
- The browser test never contacts the API. Add replies for new requests to `scripts/smoke-fixtures.mts`, with made-up players only.
- The live site blocks addresses that aren't in the Content-Security-Policy in `customHttp.yml`. The browser test applies it too.

## Adding a page

1. Add the route in `src/App.tsx` and a check in `scripts/smoke.mjs` (the smoke test fails without one).
2. Set its title, description and canonical link with `Helmet`; personal pages get `noindex`.
3. If search engines should find it, add it to `public/sitemap.xml`, `PAGES` in `scripts/prerender.mjs`, and `amplify-redirects.json`. That last file is only a copy: someone must also add the rule in the Amplify console.

## Comments

Short, and only for a reason the code can't show. No narration, no history of past bugs.

## Never commit

`.env` files, keys, or real players' data in tests.
