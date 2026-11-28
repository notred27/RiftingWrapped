import { formatHours, formatOne } from './format.js';

test('hours round to whole numbers from 10 up and keep one decimal below', () => {
	expect(formatHours(87.4)).toBe('87 hrs');
	expect(formatHours(14.5)).toBe('15 hrs');
	expect(formatHours(6.02)).toBe('6 hrs');
	expect(formatHours(2.46)).toBe('2.5 hrs');
	expect(formatHours(1)).toBe('1 hr');
});

test('per-game figures always show one decimal', () => {
	expect(formatOne(4)).toBe('4.0');
	expect(formatOne(2.07)).toBe('2.1');
	expect(formatOne('7.5')).toBe('7.5');
	expect(formatOne('Perfect')).toBe('Perfect');
});
