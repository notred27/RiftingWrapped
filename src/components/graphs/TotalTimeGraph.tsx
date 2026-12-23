import { Bar } from 'react-chartjs-2';

import { rankedBarData, rankedBarOptions, valueLabelPlugin } from './ChampGraph.tsx';
import { useStatText } from '../../resources/statText.tsx';

/** Where some of the player's hours went, largest first. */
function TotalTimeGraph({ times, labels }: { times: number[]; labels: string[] }) {
  const t = useStatText();
  const sorted = labels
    .map((label, i) => ({ label, value: times[i] || 0 }))
    .filter(d => d.value > 0)
    .sort((a, b) => b.value - a.value);

  return (
    <div style={{ position: 'relative', height: `${sorted.length * 28 + 8}px` }}>
      <Bar
        data={rankedBarData(sorted.map(d => d.label), sorted.map(d => d.value))}
        options={rankedBarOptions(t.hrs)}
        plugins={[valueLabelPlugin]}
      />
    </div>
  );
}

export default TotalTimeGraph;
