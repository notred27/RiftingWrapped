// Writes src/resources/championNames.json (and the same file in backend/flask,
// for share previews): every champion's display name in
// each site language, keyed by Riot's champion ID ("MonkeyKing" -> "Wukong",
// "오공"). Match data and image URLs use the ID; people should see the name.
//
// Runs as part of `prebuild` so new champions show up after the next deploy.
// The names come from Data Dragon, Riot's static CDN (no API key, no rate
// limit). Never fails the build: on any error the committed file is kept, and
// a champion missing from it just shows its ID.
//
// Run by hand: node scripts/champion-names.mjs
import { readFile, writeFile } from 'node:fs/promises';

const OUT = new URL('../src/resources/championNames.json', import.meta.url);
// The API deploys separately and doesn't run this: commit this copy when it changes.
const BACKEND_OUT = new URL('../backend/flask/championNames.json', import.meta.url);
// Site language -> Data Dragon locale (resources/locales.jsx has the site languages).
const LOCALES = { en: 'en_US', es: 'es_MX', pt: 'pt_BR', vi: 'vi_VN', ko: 'ko_KR' };
const DDRAGON = 'https://ddragon.leagueoflegends.com';

async function getJson(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`${res.status} for ${url}`);
    return res.json();
}

async function main() {
    const [version] = await getJson(`${DDRAGON}/api/versions.json`);
    const old = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{}'));
    if (old.version === version) {
        await writeFile(BACKEND_OUT, await readFile(OUT, 'utf8'));
        console.log(`champion-names: already at ${version}`);
        return;
    }

    const names = {};
    for (const [lang, locale] of Object.entries(LOCALES)) {
        const { data } = await getJson(`${DDRAGON}/cdn/${version}/data/${locale}/champion.json`);
        names[lang] = Object.fromEntries(
            Object.values(data).map((c) => [c.id, c.name]).sort(([a], [b]) => a.localeCompare(b)),
        );
        if (Object.keys(names[lang]).length < 150) throw new Error(`only ${Object.keys(names[lang]).length} champions in ${locale}`);
    }

    const json = JSON.stringify({ version, ...names }, null, 1) + '\n';
    await writeFile(OUT, json);
    await writeFile(BACKEND_OUT, json);
    console.log(`champion-names: wrote ${Object.keys(names.en).length} champions for ${version}`);
}

main().catch((err) => console.warn('champion-names: skipped,', err.message));
