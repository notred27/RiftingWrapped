window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}

// Consent Mode v2. These must run before any config. Analytics never needs the
// advertising signals, so they stay denied everywhere; the AdSense ads on the
// home and waiting pages get their consent from Google's own message, not from here. Analytics cookies are off by default in the
// EEA, UK and Switzerland until the visitor accepts in the consent banner
// (src/components/common/ConsentBanner.tsx), and on by default elsewhere.
var NO_ADS = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
gtag('consent', 'default', Object.assign({ analytics_storage: 'denied', region: [
    'AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU',
    'MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH'
] }, NO_ADS));
gtag('consent', 'default', Object.assign({ analytics_storage: 'granted' }, NO_ADS));

// A choice made earlier in this browser wins over the regional default.
try {
    var choice = localStorage.getItem('rw-consent');
    if (choice === 'granted' || choice === 'denied') gtag('consent', 'update', { analytics_storage: choice });
} catch (e) { /* storage blocked: keep the regional default */ }

// Player IDs and friends-board codes never go to Analytics. Left alone, gtag
// reads the address, tab title (which names the player) and referrer for every
// event, so all three are set by hand: here before it loads, then by
// usePageTracking on each page.
function rwSafeUrl(url) {
    return url
        .replace(/\/(addPlayer|player)\/[^/?#]+/i, '/$1/:puuid')
        .replace(/\/(leaderboards|b)\/[^/?#]+/i, '/$1/:boardId')
        .replace(/\/s\/([^/?#]+)\/[^/?#]+/i, '/s/$1/:puuid');
}
(function () {
    var page = { page_location: rwSafeUrl(window.location.href), page_title: 'Rifting Wrapped' };
    // Only our own addresses need it; other sites' referrers are left as they are.
    var from = document.referrer;
    if (from.indexOf(window.location.origin + '/') === 0) page.page_referrer = rwSafeUrl(from);
    gtag('set', page);
})();

gtag('js', new Date());
// Page views are sent by usePageTracking (with player IDs stripped), so turn
// off the automatic one here to avoid double counting.
gtag('config', 'G-3KJTMB7K3W', { send_page_view: false });
