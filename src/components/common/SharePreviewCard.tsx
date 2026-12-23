import type { CSSProperties } from 'react';

import './SharePreviewCard.css';
import { WRAP_YEAR } from '../../resources/wrapYear.ts';
import { useStatText } from '../../resources/statText.tsx';
import type { CardPreview } from '../../types/api.ts';

const SharePreviewCard = ({ username, hoursPlayed, champName, shareUrl, matchCap, year = WRAP_YEAR, style }: CardPreview & {
  shareUrl: string;
  year?: number | string;
  style?: CSSProperties;
}) => {
  const t = useStatText();
  return (
    <div className="share-preview" style={style} aria-label={t.previewTitle(username, year)} aria-hidden="false" >
      <a className="share-preview__link" href={shareUrl}>
        {champName && (
          <img
            className="share-preview__image"
            loading='lazy'
            src={`https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${champName}_0.jpg`}
            alt={t.splashAlt(t.champ(champName))}
          />
        )}
        <div className="share-preview__content">
          <h2 className="share-preview__title">{t.previewTitle(username, year)}</h2>
          <p className="share-preview__description">
            {t.previewText(username, hoursPlayed, Boolean(matchCap))}
          </p>
        </div>
      </a>
    </div>
  );
};


export default SharePreviewCard;
