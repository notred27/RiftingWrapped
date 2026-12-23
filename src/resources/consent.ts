// Analytics consent. The stored choice is also read by public/gtag-init.js on
// load, so keep the key in sync with it.
const KEY = 'rw-consent';
const OPEN_EVENT = 'rw-open-consent';

export type Consent = 'granted' | 'denied';

/** 'granted', 'denied', or null when this browser hasn't chosen yet. */
export function storedConsent(): Consent | null {
	try {
		const value = localStorage.getItem(KEY);
		return value === 'granted' || value === 'denied' ? value : null;
	} catch {
		return null;
	}
}

// shortcut: guesses the region from the browser's time zone. Google applies the
// real EEA/UK/CH default by IP (gtag-init.js), so a miss here only means an EU
// visitor isn't asked and analytics stays off for them. Use a geo header from
// the host if the banner needs to reach every EU visitor.
const EU_ATLANTIC = ['Atlantic/Reykjavik', 'Atlantic/Canary', 'Atlantic/Madeira', 'Atlantic/Azores', 'Atlantic/Faroe'];
export function likelyEU(timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '') {
	return timeZone.startsWith('Europe/') || EU_ATLANTIC.includes(timeZone);
}

/** Whether analytics may run now: an explicit yes, or no choice yet outside the EU. */
export function analyticsAllowed() {
	const choice = storedConsent();
	return choice ? choice === 'granted' : !likelyEU();
}

export function setConsent(choice: Consent) {
	try {
		localStorage.setItem(KEY, choice);
	} catch { /* storage blocked: the choice lasts for this page only */ }
	if (typeof window.gtag === 'function') window.gtag('consent', 'update', { analytics_storage: choice });
	if (choice === 'denied') clearAnalyticsCookies();
}

// Google Analytics' cookies (_ga, _ga_<id>) sit on the site's top domain, so
// expire them on the host and on each parent domain.
function clearAnalyticsCookies() {
	const names = document.cookie.split(';').map((c) => (c.split('=')[0] ?? '').trim()).filter((n) => n.startsWith('_ga'));
	const parts = location.hostname.split('.');
	for (const name of names) {
		document.cookie = `${name}=; Max-Age=0; path=/`;
		for (let i = 0; i < parts.length - 1; i++) {
			document.cookie = `${name}=; Max-Age=0; path=/; domain=.${parts.slice(i).join('.')}`;
		}
	}
	try { localStorage.removeItem('rw-last-seen'); } catch { /* nothing to clear */ }
}

/** Reopens the consent banner, e.g. from the footer's "Cookie settings". */
export function openConsentSettings() {
	window.dispatchEvent(new Event(OPEN_EVENT));
}

export function onOpenConsentSettings(handler: () => void) {
	window.addEventListener(OPEN_EVENT, handler);
	return () => window.removeEventListener(OPEN_EVENT, handler);
}
