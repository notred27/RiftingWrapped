import Marquee from 'react-fast-marquee';

import { createSpotlightResource } from '../../resources/SpotlightResource.ts';
import PillPreviewCard from './PillPreviewCard';

export default function SpotlightMarqueeContent() {
    const players = createSpotlightResource().read();

    return (
        <Marquee speed={30} gradient={false} pauseOnHover={true} autoFill={true}>
            {players.map(card => (
                <PillPreviewCard key={card.username} {...card} />
            ))}
        </Marquee>
    );
}
