import { Helmet } from 'react-helmet-async';

/**
 * Structured data for search engines, rendered into <head>. It is a data
 * block, not executable script, so the site's script-src CSP doesn't apply.
 * "<" is escaped so no string in the data can close the tag early.
 */
export default function JsonLd({ data }) {
    return (
        <Helmet defer={false}>
            <script type="application/ld+json">
                {JSON.stringify(data).replace(/</g, '\\u003c')}
            </script>
        </Helmet>
    );
}
