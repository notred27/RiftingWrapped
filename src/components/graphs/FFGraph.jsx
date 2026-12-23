import { Bar } from 'react-chartjs-2';

import { rankedBarData, rankedBarOptions, valueLabelPlugin } from './ChampGraph.jsx';
import { useStatText } from '../../resources/statText.tsx';

export default function FFGraph({ youFFd, enemiesFFd }) {
    const t = useStatText();
    return (
        <div style={{ position: 'relative', height: '72px' }}>
            <Bar
                data={rankedBarData([t.ffChartTeam, t.ffChartEnemies], [youFFd, enemiesFFd])}
                options={rankedBarOptions(t.games)}
                plugins={[valueLabelPlugin]}
            />
        </div>
    );
}
