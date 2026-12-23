import { Helmet } from 'react-helmet-async';

import { KOFI_URL } from '../../resources/kofi.ts';

/**
 * Structured data for search engines, rendered into <head>. It is a data
 * block, not executable script, so the site's script-src CSP doesn't apply.
 * "<" is escaped so no string in the data can close the tag early.
 */
export default function JsonLd({ data }: { data: object }) {
    return (
        <Helmet defer={false}>
            <script type="application/ld+json">
                {JSON.stringify(data).replace(/</g, '\\u003c')}
            </script>
        </Helmet>
    );
}

const SITE = 'https://www.riftingwrapped.com';

/**
 * Who runs the site, for Google's logo and name in results. Its @id lets other
 * pages' markup point at it. The logo must be at least 112px square and crawlable.
 */
export const ORGANIZATION = {
    '@type': 'Organization',
    '@id': `${SITE}/#organization`,
    name: 'Rifting Wrapped',
    url: `${SITE}/`,
    logo: {
        '@type': 'ImageObject',
        url: `${SITE}/android-chrome-512x512.png`,
        width: 512,
        height: 512,
    },
    sameAs: [KOFI_URL, 'https://github.com/notred27/RiftingWrapped'],
};

type Crumb = [name: string, path: string];

/**
 * A BreadcrumbList from the home page down to this one, e.g.
 * breadcrumbs([['FAQ', '/faq']]) for "Rifting Wrapped > FAQ". `home` is the
 * landing page to start from (/es for Spanish pages).
 */
export function breadcrumbs(trail: Crumb[], home = '/') {
    const crumbs: Crumb[] = [['Rifting Wrapped', home], ...trail];
    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map(([name, path], i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name,
            item: SITE + path,
        })),
    };
}

/** Breadcrumb markup for a page one level below the home page. */
export function Breadcrumbs({ name, path, home }: { name: string; path: string; home?: string }) {
    return <JsonLd data={breadcrumbs([[name, path]], home)} />;
}
