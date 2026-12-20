import { useEffect, useReducer } from 'react';
import { Link, useLocation } from 'react-router-dom';

/**
 * Translated landing pages (home and FAQ) for players outside Europe. Each
 * lives under its own path prefix (/es, /pt, /vi, /ko), is pre-rendered for
 * search engines, and names its siblings with hreflang links so Google shows
 * each country its own language. The rest of the site stays in English.
 *
 * Europe-facing languages are left out on purpose: the Europe match queue
 * is already over capacity.
 *
 * Stat pages (a player's Wrapped, weekly recap and waiting page) have one URL
 * for everyone, since they're shared between friends. They show the viewer's
 * language instead: the one they last chose on the site, else their browser's.
 */
export const SITE = 'https://www.riftingwrapped.com';

export const LOCALES = {
    en: { prefix: '', hreflang: 'en', name: 'English', region: () => 'NA1' },
    es: { prefix: '/es', hreflang: 'es-419', name: 'Español', region: guessLatamRegion },
    pt: { prefix: '/pt', hreflang: 'pt-BR', name: 'Português', region: () => 'BR1' },
    vi: { prefix: '/vi', hreflang: 'vi', name: 'Tiếng Việt', region: () => 'VN2' },
    ko: { prefix: '/ko', hreflang: 'ko', name: '한국어', region: () => 'KR' },
};

export const TRANSLATED = Object.keys(LOCALES).filter((l) => l !== 'en');

// LAS covers Argentina, Chile, Uruguay and Paraguay; LAN the rest of Latin America.
const LAS_ZONES = /^America\/(Argentina\/|Buenos_Aires|Cordoba|Santiago|Punta_Arenas|Montevideo|Asuncion)|^Pacific\/Easter/;

export function guessLatamRegion() {
    try {
        return LAS_ZONES.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? 'LA2' : 'LA1';
    } catch {
        return 'LA1';
    }
}

/** The path of `page` ('' for home, '/faq') in language `lang`. */
export function localePath(lang, page = '') {
    return (LOCALES[lang].prefix + page) || '/';
}

/** <link> tags for a translated page: its canonical URL and every language version. */
export function alternateLinks(lang, page = '') {
    return [
        <link key="canonical" rel="canonical" href={SITE + localePath(lang, page)} />,
        ...Object.keys(LOCALES).map((l) => (
            <link key={l} rel="alternate" hrefLang={LOCALES[l].hreflang} href={SITE + localePath(l, page)} />
        )),
        <link key="x-default" rel="alternate" hrefLang="x-default" href={SITE + localePath('en', page)} />,
    ];
}

/** The language of the page at `pathname`: a translated prefix (/ko, /ko/faq), else English. */
export function langFromPath(pathname) {
    const first = '/' + (pathname.split('/')[1] || '');
    return TRANSLATED.find((l) => LOCALES[l].prefix === first) || 'en';
}

const LANG_KEY = 'rw-lang';
const STAT_PAGES = /^\/(player|addPlayer|auth\/riot)(\/|$)/;

/** Does the page at `pathname` follow the viewer's language rather than its path? */
export function isStatPage(pathname) {
    return STAT_PAGES.test(pathname);
}

/** The viewer's language: the last one they chose here, else the browser's first one we have, else English. */
export function preferredLang() {
    try {
        const saved = localStorage.getItem(LANG_KEY);
        if (LOCALES[saved]) return saved;
    } catch { /* storage blocked */ }
    const langs = typeof navigator === 'undefined' ? [] : (navigator.languages?.length ? navigator.languages : [navigator.language]);
    for (const l of langs) {
        const base = String(l || '').toLowerCase().split('-')[0];
        if (LOCALES[base]) return base;
    }
    return 'en';
}

/** Remember a language choice (opening a landing page, or the footer's links on a stat page). */
export function rememberLang(lang) {
    if (!LOCALES[lang]) return;
    try {
        if (localStorage.getItem(LANG_KEY) === lang) return;
        localStorage.setItem(LANG_KEY, lang);
    } catch { /* storage blocked: this page still shows it */ }
    window.dispatchEvent(new Event(LANG_KEY));
}

/** The language of the page at `pathname`. */
export function pageLang(pathname) {
    return isStatPage(pathname) ? preferredLang() : langFromPath(pathname);
}

/** pageLang for the current page, updating when the viewer picks another language. */
export function usePageLang() {
    const { pathname } = useLocation();
    const [, refresh] = useReducer((n) => n + 1, 0);
    useEffect(() => {
        const onStorage = (e) => { if (!e.key || e.key === LANG_KEY) refresh(); };
        window.addEventListener(LANG_KEY, refresh);
        window.addEventListener('storage', onStorage);
        return () => {
            window.removeEventListener(LANG_KEY, refresh);
            window.removeEventListener('storage', onStorage);
        };
    }, []);
    return pageLang(pathname);
}

/**
 * A row of links to the same page in every language. On a stat page (`inPlace`)
 * they're buttons that switch the language without leaving the page.
 */
export function LanguageLinks({ current, page = '', label = 'Language', inPlace = false }) {
    return (
        <nav className="lang-links" aria-label={label}>
            {Object.entries(LOCALES).map(([l, { name, hreflang }]) => {
                if (l === current) return <span key={l} aria-current="page">{name}</span>;
                if (inPlace) {
                    return <button key={l} type="button" className="lang-links__pick" lang={hreflang} onClick={() => rememberLang(l)}>{name}</button>;
                }
                return <Link key={l} to={localePath(l, page)} hrefLang={hreflang} lang={hreflang}>{name}</Link>;
            })}
        </nav>
    );
}
