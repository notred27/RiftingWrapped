import { describe, expect, it } from 'vitest';

import { LOCALES, isStatPage, pageLang, preferredLang } from './locales.jsx';
import { STAT_TEXT, monthNames, weekdayNames } from './statText.jsx';

/** Every key, nested ones too ("awards.kills", "roles.Top"). */
function keys(obj, prefix = '') {
    return Object.entries(obj).flatMap(([k, v]) => (
        v && typeof v === 'object' && !Array.isArray(v) && !v.$$typeof ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]
    )).sort();
}

describe('stat page text', () => {
    it('has every string in every language', () => {
        const en = keys(STAT_TEXT.en);
        for (const lang of Object.keys(LOCALES)) expect(keys(STAT_TEXT[lang]), lang).toEqual(en);
    });

    it('has six time labels and every award in each language', () => {
        for (const lang of Object.keys(LOCALES)) {
            expect(STAT_TEXT[lang].timeLabels, lang).toHaveLength(6);
            for (const [title, detail] of Object.values(STAT_TEXT[lang].awards)) {
                expect(typeof title).toBe('string');
                expect(typeof detail(3, 5, 'Ahri')).toBe('string');
            }
        }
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
        delete navigator.languages;
        if (original) Object.defineProperty(Navigator.prototype, 'languages', original);
    });
});
