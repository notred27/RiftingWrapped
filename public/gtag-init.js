window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}

// Consent Mode v2. These must run before any config. We show no ads, so ad
// storage stays denied everywhere. Analytics cookies are off by default in the
// EEA, UK and Switzerland until the visitor accepts in the consent banner
// (src/components/common/ConsentBanner.jsx), and on by default elsewhere.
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

gtag('js', new Date());
// Page views are sent by usePageTracking (with player IDs stripped), so turn
// off the automatic one here to avoid double counting.
gtag('config', 'G-3KJTMB7K3W', { send_page_view: false });
