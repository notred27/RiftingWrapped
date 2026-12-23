import { Bar } from 'react-chartjs-2';

import { rankedBarData, rankedBarOptions, valueLabelPlugin } from './ChampGraph.tsx';
import { useStatText } from '../../resources/statText.tsx';

function PingGraph({ pings, labels }: { pings: number[]; labels: string[] }) {
  const t = useStatText();
  // Sorted descending so the most-used ping sits on top in the accent colour.
  const sorted = labels
    .map((label, i) => ({ label, value: pings[i] || 0 }))
    .sort((a, b) => b.value - a.value);

  return (
    <div style={{ position: 'relative', height: `${sorted.length * 28 + 8}px` }}>
      <Bar
        data={rankedBarData(sorted.map(d => d.label), sorted.map(d => d.value))}
        options={rankedBarOptions(t.pings)}
        plugins={[valueLabelPlugin]}
      />
    </div>
  );
}

export default PingGraph;
