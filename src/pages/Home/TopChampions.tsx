import Bars from '../../components/graphs/Bars.tsx';
import { ButtonLink } from '../../components/ui/Button.tsx';
import { trackEvent } from '../../resources/analytics.ts';
import { LOCALES, type Lang } from '../../resources/locales.tsx';
import stats from '../Stats/leagueStats.json';
import { HOME_TEXT, champName } from './homeText.ts';

export const SHOWN = 5;

/** The year's most played champions, from the League in 2026 page's data. */
export default function TopChampions({ lang }: { lang: Lang }) {
    const t = HOME_TEXT[lang];
    const locale = LOCALES[lang].hreflang;
    const games = (Math.floor(stats.matches / 1000) * 1000).toLocaleString(locale);

    return (
        <section className="hero-lb" aria-labelledby="top-champs-title">
            <div className="hero-lb__head">
                <h2 id="top-champs-title">{t.champsTitle}</h2>
                <p className="hero-lb__desc">{t.champsDesc(games)}</p>
            </div>

            <div className="hero-lb__board">
                <Bars
                    caption={t.champsCaption}
                    head={[t.champsHead, t.champsShare]}
                    rows={stats.champions.All.slice(0, SHOWN).map((c) => ({
                        label: champName(lang, c),
                        value: c.share,
                        text: (c.share / 100).toLocaleString(locale, { style: 'percent', minimumFractionDigits: 1 }),
                        icon: c.id,
                    }))}
                />
            </div>

            <div className="hero-lb__foot">
                <ButtonLink variant="secondary" className="hero-lb__all" to="/stats" onClick={() => trackEvent('home_stats_click')}>
                    {t.champsAll}
                </ButtonLink>
            </div>
        </section>
    );
}
