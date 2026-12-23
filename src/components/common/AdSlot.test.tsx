import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';

import AdSlot, { ADSENSE_CLIENT } from './AdSlot.tsx';

const adScripts = () => [...document.head.querySelectorAll('script')].filter((s) => s.src.includes('adsbygoogle.js'));

// jsdom never fetches scripts, so each test decides how the load ends.
function settleScript(event: string) {
	const script = adScripts().at(-1);
	script?.dispatchEvent(new Event(event));
}

beforeEach(() => {
	document.head.innerHTML = '';
	window.adsbygoogle = [];
	vi.resetModules();
});

test('renders nothing and loads nothing until a slot id is set', () => {
	const { container } = render(<AdSlot slot="" />);
	expect(container).toBeEmptyDOMElement();
	expect(adScripts()).toHaveLength(0);
});

test('renders a labelled ad unit and asks Google to fill it once the script loads', async () => {
	const { container } = render(<AdSlot slot="1234567890" />);
	expect(screen.getByLabelText('Advertisement')).toBeInTheDocument();
	const ins = container.querySelector('ins.adsbygoogle');
	expect(ins).toHaveAttribute('data-ad-client', ADSENSE_CLIENT);
	expect(ins).toHaveAttribute('data-ad-slot', '1234567890');

	expect(adScripts()).toHaveLength(1);
	expect(adScripts()[0]?.src).toContain(`client=${ADSENSE_CLIENT}`);
	expect(window.adsbygoogle).toHaveLength(0);       // not before the script is ready
	settleScript('load');
	await waitFor(() => expect(window.adsbygoogle).toHaveLength(1));
});

test('tells Google the generic page address, never a player ID', () => {
	window.history.pushState({}, '', '/addPlayer/abc123secretpuuid');
	const { container } = render(<AdSlot slot="1234567890" />);
	const url = container.querySelector('ins')?.getAttribute('data-page-url');
	expect(url).toBe(`${window.location.origin}/addPlayer/:puuid`);
	expect(url).not.toContain('abc123secretpuuid');
	window.history.pushState({}, '', '/');
});

test('removes the slot when the ad script is blocked', async () => {
	vi.resetModules();
	const { default: FreshAdSlot } = await import('./AdSlot.tsx');
	render(<FreshAdSlot slot="1234567890" />);
	settleScript('error');
	await waitFor(() => expect(screen.queryByLabelText('Advertisement')).not.toBeInTheDocument());
	expect(window.adsbygoogle).toHaveLength(0);
});

test('stays empty in the pre-render browser', () => {
	Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });
	try {
		const { container } = render(<AdSlot slot="1234567890" />);
		expect(container).toBeEmptyDOMElement();
		expect(adScripts()).toHaveLength(0);
	} finally {
		Object.defineProperty(navigator, 'webdriver', { value: false, configurable: true });
	}
});
