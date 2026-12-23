import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, test } from 'vitest';

import { LANGS, isStatPage, pageLang, preferredLang } from './locales.tsx';
import { CHAMPION_IDS, STAT_TEXT, championId, monthNames, weekdayNames } from './statText.tsx';

/** Every key, nested ones too ("awards.kills", "roles.Top"). */
function keys(obj: object, prefix = ''): string[] {
    return Object.entries(obj).flatMap(([k, v]) => (
        v && typeof v === 'object' && !Array.isArray(v) && !v.$$typeof ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]
    )).sort();
}

describe('stat page text', () => {
    it('has every string in every language', () => {
        const en = keys(STAT_TEXT.en);
        for (const lang of LANGS) expect(keys(STAT_TEXT[lang]), lang).toEqual(en);
    });

    it('has six time labels and every award in each language', () => {
        for (const lang of LANGS) {
            expect(STAT_TEXT[lang].timeLabels, lang).toHaveLength(6);
            for (const [title, detail] of Object.values(STAT_TEXT[lang].awards)) {
                expect(typeof title).toBe('string');
                expect(typeof (detail as (...args: unknown[]) => unknown)(3, 5, 'Ahri')).toBe('string');
            }
        }
    });

    it('uses the singular at 1', () => {
        const { en, es, pt } = STAT_TEXT;
        expect([en, es, pt].map((t) => t.gamesLower(1))).toEqual(['game', 'partida', 'partida']);
        expect([en, es, pt].map((t) => t.activeWeeks(1))).toEqual(['active week', 'semana activa', 'semana ativa']);
        expect(en.activeWeeks(2)).toBe('active weeks');
        expect(renderToStaticMarkup(en.objSubtitle(en.objectives('3'), 1))).toContain('across 1 Summoner&#x27;s Rift game');
        expect(renderToStaticMarkup(en.objSubtitle(en.objectives('3'), 1))).not.toContain('games');
    });

    it('names months and weekdays in the language', () => {
        expect(monthNames(STAT_TEXT.en)[0]).toBe('Jan');
        expect(monthNames(STAT_TEXT.ko)[0]).toBe('1월');
        expect(weekdayNames(STAT_TEXT.en)[0]).toBe('Mon');
        expect(weekdayNames(STAT_TEXT.en)).toHaveLength(7);
    });
});

describe('stat page language', () => {
    it('follows the viewer on stat pages and the path elsewhere', () => {
        expect(isStatPage('/player/abc')).toBe(true);
        expect(isStatPage('/player/abc/week')).toBe(true);
        expect(isStatPage('/addPlayer/abc')).toBe(true);
        expect(isStatPage('/playerish')).toBe(false);
        expect(isStatPage('/ko')).toBe(false);
        expect(pageLang('/ko/faq')).toBe('ko');
        expect(pageLang('/privacy')).toBe('en');
    });

    it('prefers a saved choice, then the browser language', () => {
        localStorage.removeItem('rw-lang');
        const original = Object.getOwnPropertyDescriptor(Navigator.prototype, 'languages');
        Object.defineProperty(navigator, 'languages', { value: ['fr-FR', 'pt-PT', 'en'], configurable: true });
        expect(preferredLang()).toBe('pt');
        localStorage.setItem('rw-lang', 'ko');
        expect(preferredLang()).toBe('ko');
        expect(pageLang('/player/abc')).toBe('ko');
        localStorage.removeItem('rw-lang');
        Reflect.deleteProperty(navigator, 'languages');
        if (original) Object.defineProperty(Navigator.prototype, 'languages', original);
    });
});

describe('champion names', () => {
    it('names champions in each language, falling back to the ID', () => {
        expect(STAT_TEXT.en.champ('MonkeyKing')).toBe('Wukong');
        expect(STAT_TEXT.ko.champ('MonkeyKing')).toBe('오공');
        expect(STAT_TEXT.es.champ('Nunu')).toBe('Nunu y Willump');
        expect(STAT_TEXT.en.champ('SomeFutureChamp')).toBe('SomeFutureChamp');
        expect(CHAMPION_IDS.length).toBeGreaterThan(150);
    });
});

test('match data champion IDs map to Data Dragon IDs', () => {
    expect(championId('FiddleSticks')).toBe('Fiddlesticks');
    expect(STAT_TEXT.ko.champ('FiddleSticks')).toBe('피들스틱');
    expect(championId('SomeFutureChamp')).toBe('SomeFutureChamp');
});
