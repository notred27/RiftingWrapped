/** Tell the API that someone opened a player's page from their "ready" email, for the live ops count. */
export function recordEmailReturn(pathname: string, search: string) {
	const puuid = pathname.match(/^\/player\/([^/]+)/)?.[1];
	if (!puuid || new URLSearchParams(search).get('utm_source') !== 'ready_email') return;
	fetch(`${import.meta.env.REACT_APP_API_ENDPOINT}/users/${puuid}/email-return`, { method: 'POST', keepalive: true })
		.catch(() => { /* only a count */ });
}
