import { useRef, useState, useEffect, useMemo, type CSSProperties, type MouseEvent } from 'react';
import Button from '../ui/Button.tsx';
import './ChampGrid.css';
import { championId, useStatText } from '../../resources/statText.tsx';
import type { ChampionCount } from '../../types/api.ts';

const ROWS = 4;

export default function ChampGrid({
  allChampions,
  playedChampions,
  champData,
  version = '13.14.1',
}: {
  allChampions: { id: string; name: string }[];
  /** Champion IDs. */
  playedChampions: string[];
  champData: ChampionCount[];
  /** Data Dragon version for the icons. */
  version?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const t = useStatText();
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [showUnplayed, setShowUnplayed] = useState(true);

  const playedSet = useMemo(() => new Set(playedChampions), [playedChampions]);

  const champCountMap = useMemo(
    () =>
      champData.reduce<Record<string, number>>((acc, { champion, count }) => {
        acc[championId(champion)] = (acc[championId(champion)] || 0) + count;
        return acc;
      }, {}),
    [champData]
  );

  const visibleChampions = useMemo(
    () => (showUnplayed ? allChampions : allChampions.filter(c => playedSet.has(c.id))),
    [allChampions, playedSet, showUnplayed]
  );

  const updateScrollState = () => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  };

  useEffect(() => {
    // Jump back to the start whenever the filtered list changes, so toggling
    // never leaves the view scrolled past the end of a now-shorter list
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ left: 0 });
    }
    updateScrollState();
  }, [visibleChampions]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateScrollState);
    window.addEventListener('resize', updateScrollState);
    return () => {
      el.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, []);

  // Stop these clicks from bubbling up to SlideDeck, which treats a click anywhere
  // in the outer 30% of the deck as "go to next/previous slide" - without this, using
  // the arrows (which sit right in that zone) or the checkbox would also navigate away.
  const scrollByPage = (e: MouseEvent, direction: 1 | -1) => {
    e.stopPropagation();
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div className="champion-grid-wrapper">


      <div className="champion-grid-container">
        <Button
          variant="ghost"
          icon="sm"
          className="champion-grid-nav"
          onClick={(e) => scrollByPage(e, -1)}
          disabled={!canScrollLeft}
          aria-label={t.prevChamps}
        >
          ‹
        </Button>

        <div className="champion-grid-scroll" ref={scrollRef} style={{ '--rows': ROWS } as CSSProperties}>
          <div className="champion-grid">
            {visibleChampions.map(champ => {
              const played = playedSet.has(champ.id);
              const count = champCountMap[champ.id] || 0;
              const imgUrl = `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${champ.id}.png`;
              return (
                <div key={champ.id} className="champion-icon-wrapper">
                  <img
                    loading="lazy"
                    src={imgUrl}
                    alt={champ.name}
                    title={`${champ.name} - ${t.games(count)}`}
                    className={`champion-icon ${played ? '' : 'not-played'}`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <Button
          variant="ghost"
          icon="sm"
          className="champion-grid-nav"
          onClick={(e) => scrollByPage(e, 1)}
          disabled={!canScrollRight}
          aria-label={t.moreChamps}
        >
          ›
        </Button>
      </div>


      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- only stops clicks from changing slide */}
	  <label className="champion-grid-toggle" onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          checked={showUnplayed}
          onChange={(e) => setShowUnplayed(e.target.checked)}
        />
        {t.showUnplayed}
      </label>
    </div>
  );
}