import { Bar } from 'react-chartjs-2';

import { rankedBarData, rankedBarOptions, valueLabelPlugin } from './ChampGraph.jsx';

export default function FFGraph({ youFFd, enemiesFFd }) {
    return (
        <div style={{ position: 'relative', height: '72px' }}>
            <Bar
                data={rankedBarData(["Your team surrendered", "Enemies surrendered"], [youFFd, enemiesFFd])}
                options={rankedBarOptions('games')}
                plugins={[valueLabelPlugin]}
            />
        </div>
    );
}
