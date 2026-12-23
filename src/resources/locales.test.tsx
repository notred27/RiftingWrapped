import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import { LANGS, LOCALES, TRANSLATED, alternateLinks, guessLatamRegion, langFromPath, localePath } from './locales.tsx';
import { CHROME_TEXT } from '../components/layout/chromeText.js';
import { HOME_TEXT } from '../pages/Home/homeText.js';
import { FAQ_TEXT } from '../pages/Policy/faqText.js';

describe('translated landing pages', () => {
    it('have every home page string in every language', () => {
        const keys = Object.keys(HOME_TEXT.en).sort();
        for (const lang of LANGS) expect(Object.keys(HOME_TEXT[lang]).sort(), lang).toEqual(keys);
    });

    it('have a full FAQ in every translated language', () => {
        for (const lang of TRANSLATED) {
            expect(FAQ_TEXT[lang].items, lang).toHaveLength(FAQ_TEXT.es.items.length);
            for (const k of ['title', 'description', 'heading', 'subtitle', 'back'] as const) expect(FAQ_TEXT[lang][k], `${lang} ${k}`).toBeTruthy();
        }
    });

    it('have the header and footer in every language', () => {
        const keys = Object.keys(CHROME_TEXT.en).sort();
        for (const lang of LANGS) expect(Object.keys(CHROME_TEXT[lang]).sort(), lang).toEqual(keys);
    });

    it('take the header and footer language from the path', () => {
        expect(langFromPath('/ko')).toBe('ko');
        expect(langFromPath('/es/faq')).toBe('es');
        expect(langFromPath('/')).toBe('en');
        expect(langFromPath('/faq')).toBe('en');
        expect(langFromPath('/koala')).toBe('en');
        expect(langFromPath('/player/abc')).toBe('en');
    });

    it('only cover languages whose players use queues outside Europe', () => {
        const europe = ['EUW1', 'EUN1', 'TR1', 'RU', 'ME1'];
        for (const lang of TRANSLATED) expect(europe, lang).not.toContain(LOCALES[lang].region());
    });

    it('link every language version of a page, plus x-default', () => {
        const html = renderToStaticMarkup(<>{alternateLinks('ko', '/faq')}</>);
        expect(html).toContain('rel="canonical" href="https://www.riftingwrapped.com/ko/faq"');
        expect(html).toContain('hrefLang="es-419" href="https://www.riftingwrapped.com/es/faq"');
        expect(html).toContain('hrefLang="x-default" href="https://www.riftingwrapped.com/faq"');
        expect(localePath('en')).toBe('/');
    });

    it('pick LAS for players in Argentina or Chile and LAN elsewhere', () => {
        const zone = (tz: string) => {
            const real = Intl.DateTimeFormat;
            Intl.DateTimeFormat = (() => ({ resolvedOptions: () => ({ timeZone: tz }) })) as unknown as typeof real;
            try { return guessLatamRegion(); } finally { Intl.DateTimeFormat = real; }
        };
        expect(zone('America/Argentina/Buenos_Aires')).toBe('LA2');
        expect(zone('America/Santiago')).toBe('LA2');
        expect(zone('America/Mexico_City')).toBe('LA1');
        expect(zone('America/Bogota')).toBe('LA1');
    });
});

describe('Korean pages', () => {
    // Naver Search Advisor flags titles over 40 characters and descriptions over 80.
    it('fit Naver title and description limits', () => {
        const ko = HOME_TEXT.ko, y = 2026;
        for (const title of [ko.title(y), FAQ_TEXT.ko.title]) expect([...title].length, title).toBeLessThanOrEqual(40);
        for (const desc of [ko.description(y), ko.ogDescription(y), FAQ_TEXT.ko.description]) expect([...desc].length, desc).toBeLessThanOrEqual(80);
    });
});
