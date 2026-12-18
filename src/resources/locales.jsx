import { Link } from 'react-router-dom';

/**
 * Translated landing pages (home and FAQ) for players outside Europe. Each
 * lives under its own path prefix (/es, /pt, /vi, /ko), is pre-rendered for
 * search engines, and names its siblings with hreflang links so Google shows
 * each country its own language. The rest of the site stays in English.
 *
 * Europe-facing languages are left out on purpose: the Europe match queue
 * is already over capacity.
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

/** A row of links to the same page in every language. */
export function LanguageLinks({ current, page = '', label = 'Language' }) {
    return (
        <nav className="lang-links" aria-label={label}>
            {Object.entries(LOCALES).map(([l, { name, hreflang }]) => (
                l === current
                    ? <span key={l} aria-current="page">{name}</span>
                    : <Link key={l} to={localePath(l, page)} hrefLang={hreflang} lang={hreflang}>{name}</Link>
            ))}
        </nav>
    );
}
