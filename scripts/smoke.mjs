// Opens every page of a production build in Chrome, at phone and desktop size, with the
// made-up API replies in smoke-fixtures.mts. Fails on script errors, requests nobody expected,
// blocked content, missing content, broken slides and content wider than the screen.
//
// npm run smoke            build, then test everything
// npm run smoke -- week    only the checks whose name contains "week"
import { createServer } from 'node:http';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { build } from 'vite';
import { apiReply, ready, waiting } from './smoke-fixtures.mts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUT = join(ROOT, 'node_modules/.smoke');
const SHOTS = join(ROOT, 'node_modules/.smoke-failures');
const API = 'https://riftingwrapped.onrender.com';   // the address the Content-Security-Policy allows; never contacted
const YEAR = '2026';
const SIZES = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844, isMobile: true, hasTouch: true } };
const AT_ONCE = 4;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain' };
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const GOOGLE = /(^|\.)(googletagmanager|google-analytics|googlesyndication|doubleclick|google)\.(com|net)$/;

const player = `/player/${ready.puuid}`;
const session = { token: 'demo', puuid: ready.puuid, displayName: ready.displayName, tag: ready.tag, icon: ready.icon };

// `route` is the path in src/App.tsx, `text` must show up on the page, `missing` allows 404s.
const CHECKS = [
    { name: 'home', route: '/', url: '/', text: 'Demo Player 1' },
    ...['es', 'pt', 'vi', 'ko'].flatMap((lang) => [
        { name: `home ${lang}`, url: `/${lang}`, text: 'Demo Player 1' },
        { name: `faq ${lang}`, url: `/${lang}/faq`, text: 'Rifting Wrapped' },
    ]),
    { name: 'cookie banner', url: '/', timezone: 'Europe/Paris', text: 'Google Analytics cookies' },
    { name: 'leaderboards', route: '/leaderboards', url: '/leaderboards', text: 'WWWWWWWWWWWWWWWW' },
    { name: 'leaderboards signed in', url: '/leaderboards', session, text: 'Demo board' },
    { name: 'friends board', route: '/leaderboards/:boardId', url: '/leaderboards/demo-board', text: '4 of 20 players' },
    { name: 'friends board signed in', url: '/leaderboards/demo-board', session, text: "You're on this board" },
    { name: 'missing friends board', url: '/leaderboards/demo-missing', text: "This board doesn't exist", missing: true },
    { name: 'invite link', route: '/b/:boardId', url: '/b/demo-board', text: '4 of 20 players' },
    { name: 'stats', route: '/stats', url: '/stats', text: 'League in 2026' },
    { name: 'champions', route: '/champions', url: '/champions', text: 'Champion stats 2026' },
    { name: 'faq', route: '/faq', url: '/faq', text: 'Rifting Wrapped' },
    { name: 'how it works', route: '/how-it-works', url: '/how-it-works', text: 'Rifting Wrapped' },
    { name: 'about', route: '/about', url: '/about', text: 'Rifting Wrapped' },
    { name: 'terms', route: '/terms', url: '/terms', text: 'Rifting Wrapped' },
    { name: 'privacy', route: '/privacy', url: '/privacy', text: 'Rifting Wrapped' },
    { name: 'not found', route: '*', url: '/no-such-page', text: 'Page not found' },
    { name: 'riot sign-in refused', route: '/auth/riot/callback', url: '/auth/riot/callback?error=access_denied', selector: '[role=alert]' },
    { name: 'waiting page', route: '/addPlayer/:puuid', url: `/addPlayer/${waiting.puuid}`, text: '#3', missing: true },
    { name: 'week', route: '/player/:puuid/week', url: `${player}/week`, text: 'Demo Player' },
    { name: 'week share link', route: '/s/week/:puuid/:start', url: `/s/week/${ready.puuid}/2026-12-21`, text: 'Demo Player' },
    { name: 'wrapped', route: '/player/:puuid', url: `${player}?year=${YEAR}`, text: 'Demo Player#TEST', steps: everySlide },
    { name: 'wrapped share link', route: '/s/:year/:puuid', url: `/s/${YEAR}/${ready.puuid}`, text: 'Demo Player#TEST' },
    { name: 'missing player', url: '/player/demo-missing', selector: 'main h1', missing: true },
    { name: 'search known player', url: '/', text: 'Demo Player 1', steps: (page) => search(page, 'Demo Player#TEST', player) },
    { name: 'search new player', url: '/', text: 'Demo Player 1', missing: true, steps: (page) => search(page, 'New Player#TEST', `/addPlayer/${waiting.puuid}`) },
];

async function search(page, riotId, lands) {
    await page.type('#nameInput', riotId);
    await page.waitForFunction(() => document.querySelector('[role=listbox]')?.textContent.includes('Demo Player'));
    await page.keyboard.press('Escape');
    await page.click('#submitBtn');
    await page.waitForFunction((path) => location.pathname === path, {}, lands);
    await page.waitForSelector('.intro-name');
}

async function everySlide(page) {
    const total = await page.$$eval('.slide', (slides) => slides.length);
    for (let n = 1; n <= total; n++) {
        await page.waitForFunction((i) => {
            const slide = document.querySelectorAll('.slide')[i];
            return slide.ariaHidden === 'false' && slide.innerText.trim() && !slide.querySelector('.intro-fallback');
        }, {}, n - 1).catch(() => { throw new Error(`slide ${n} of ${total} never loaded`); });
        const broken = await page.$eval('.slide[aria-hidden=false]', (s) => s.querySelector('.slide-card--empty, .generic-error')?.textContent);
        if (broken) throw new Error(`slide ${n} of ${total} is broken: ${broken}`);
        await sideways(page, `slide ${n}: `);
        await page.keyboard.press('ArrowRight');
    }
}

/** The body hides sideways overflow, so anything too wide is cut off instead of scrolling. */
async function sideways(page, where = '') {
    const problem = await page.evaluate(() => {
        const content = document.documentElement.scrollWidth;
        if (content <= screenWidth()) return null;
        const widest = [...document.querySelectorAll('#root *')].filter((el) => el.getBoundingClientRect().right >= content - 1).at(-1);
        return `content is ${content}px wide on a ${screenWidth()}px screen${widest ? `, at <${widest.localName} class="${widest.className}">` : ''}`;
    });
    if (problem) throw new Error(where + problem);
}

async function run(browser, origin, check, size) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const problems = [];
    try {
        await page.setViewport(SIZES[size]);
        await page.emulateTimezone(check.timezone ?? 'America/New_York');   // the cookie banner goes by time zone
        await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
        await page.evaluateOnNewDocument((width, signedIn) => {
            window.screenWidth = () => width;
            if (signedIn) localStorage.setItem('rw-session', JSON.stringify(signedIn));
        }, SIZES[size].width, check.session);

        page.on('pageerror', (err) => problems.push(`script error: ${err.message}`));
        page.on('console', (msg) => {
            if (msg.type() !== 'error') return;
            if (check.missing && /\b404\b/.test(msg.text())) return;
            problems.push(`console: ${msg.text()}`);
        });
        await page.setRequestInterception(true);
        page.on('request', (req) => {
            const url = new URL(req.url());
            if (url.origin === origin || url.protocol === 'data:' || url.protocol === 'blob:') return req.continue();
            if (GOOGLE.test(url.hostname)) return req.respond({ status: 200, contentType: 'text/javascript', body: '' });
            const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
            if (url.origin === API) {
                if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers });
                const reply = apiReply(req.method(), url);
                if (reply) return req.respond({ status: reply.status, headers, contentType: 'application/json', body: JSON.stringify(reply.body) });
            } else if (url.pathname === '/api/versions.json') {
                return req.respond({ status: 200, headers, contentType: 'application/json', body: '["16.24.1"]' });
            } else if (req.resourceType() === 'image') {
                return req.respond({ status: 200, headers, contentType: 'image/png', body: PIXEL });
            }
            problems.push(`unexpected request: ${req.method()} ${req.url()} (add it to smoke-fixtures.mts?)`);
            return req.abort();
        });

        await page.goto(origin + check.url, { waitUntil: 'load' });
        if (check.text) {
            await page.waitForFunction((text) => document.querySelector('#root').innerText.includes(text), {}, check.text)
                .catch(() => { throw new Error(`"${check.text}" never appeared`); });
        }
        if (check.selector) await page.waitForSelector(check.selector);
        await page.waitForNetworkIdle({ idleTime: 300 });
        const failed = await page.$$eval('.generic-error', (els) => els.map((el) => el.textContent));
        if (failed.length) problems.push(`part of the page failed: ${failed.join(', ')}`);
        await sideways(page);
        await check.steps?.(page);
    } catch (err) {
        problems.push(err.message);
    }
    if (problems.length) {
        await mkdir(SHOTS, { recursive: true });
        await page.screenshot({ path: join(SHOTS, `${check.name} ${size}.png`.replaceAll(' ', '-')) }).catch(() => {});
    }
    await context.close();
    return [...new Set(problems)];
}

/** Serves the build like Amplify does: unknown paths get the app, with the live security policy. */
async function serve() {
    const headersFile = await readFile(join(ROOT, 'customHttp.yml'), 'utf8');
    const policy = headersFile.match(/Content-Security-Policy'\s+value: >-\s+([\s\S]+)$/)?.[1].replace(/\s+/g, ' ').trim();
    if (!policy) throw new Error('no Content-Security-Policy in customHttp.yml');
    const shell = await readFile(join(OUT, 'index.html'));
    const server = createServer(async (req, res) => {
        const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
        const body = await readFile(join(OUT, path)).catch(() => null);
        if (!body && extname(path)) return res.writeHead(404).end();
        res.writeHead(200, { 'Content-Type': body ? TYPES[extname(path)] ?? 'application/octet-stream' : 'text/html', 'Content-Security-Policy': policy });
        res.end(body ?? shell);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    return server;
}

/** Every route in App.tsx needs a check, so a new page can't ship untested. */
async function missingRoutes() {
    const app = await readFile(join(ROOT, 'src/App.tsx'), 'utf8');
    const routes = [...app.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]);
    if (!routes.length) throw new Error('no routes found in src/App.tsx');
    return routes.filter((route) => !CHECKS.some((c) => c.route === route));
}

const untested = await missingRoutes();
if (untested.length) {
    console.error(`No smoke check for: ${untested.join(', ')}. Add one to CHECKS in scripts/smoke.mjs.`);
    process.exit(1);
}

Object.assign(process.env, { REACT_APP_API_ENDPOINT: API, REACT_APP_WRAP_YEAR: YEAR, REACT_APP_RSO_CLIENT_ID: 'demo' });
await build({ root: ROOT, logLevel: 'warn', build: { outDir: OUT, emptyOutDir: true } });

await rm(SHOTS, { recursive: true, force: true });

const only = process.argv[2] ?? '';
const jobs = CHECKS.filter((c) => c.name.includes(only)).flatMap((c) => Object.keys(SIZES).map((size) => [c, size]));
if (!jobs.length) {
    console.error(`No check is named "${only}".`);
    process.exit(1);
}
const total = jobs.length;
const server = await serve();
const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
let failures = 0;
try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
        for (let job; (job = jobs.shift());) {
            const [check, size] = job;
            const problems = await run(browser, origin, check, size);
            if (!problems.length) continue;
            failures++;
            console.error(`FAIL ${check.name} (${size})\n${problems.map((p) => `  ${p}`).join('\n')}`);
        }
    }));
} finally {
    await browser.close();
    server.close();
}
console.log(`smoke: ${total - failures} of ${total} passed`);
if (failures) {
    console.error(`Screenshots: ${SHOTS}`);
    process.exitCode = 1;
}
