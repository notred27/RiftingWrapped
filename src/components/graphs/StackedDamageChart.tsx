import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  BarElement,
  Tooltip,
  CategoryScale,
  LinearScale,
  type ChartData,
  type ChartOptions,
} from 'chart.js';

import { theme } from './chartTheme.ts';
import { useStatText } from '../../resources/statText.tsx';

ChartJS.register(BarElement, Tooltip, CategoryScale, LinearScale);

const abbreviate = (value: number) => {
  if (value >= 1000000) return `${Math.round(value / 100000) / 10}M`;
  if (value >= 1000) return `${Math.round(value / 1000)}K`;
  return value;
};

type ByType = [physical: number, trueDamage: number, magic: number];

function StackedDamageChart({ damageDealt, damageTaken }: { damageDealt: ByType; damageTaken: ByType }) {
  const t = useStatText();
  // One colour per damage type, used everywhere physical/true/magic appears.
  const series = [
    { label: t.physical, color: theme.physical, values: [damageDealt[0], damageTaken[0]] },
    { label: t.trueDamage, color: theme.trueDmg, values: [damageDealt[1], damageTaken[1]] },
    { label: t.magic, color: theme.magic, values: [damageDealt[2], damageTaken[2]] },
  ];

  const data: ChartData<'bar'> = {
    labels: [t.dealt, t.taken],
    datasets: series.map((s) => ({
      label: s.label,
      data: s.values,
      backgroundColor: s.color,
      // 2px surface-coloured gap between stacked segments
      borderColor: theme.bg,
      borderWidth: { right: 2 },
      borderSkipped: false,
      borderRadius: 4,
      stack: 'damage',
      barThickness: 28,
    })),
  };

  const options: ChartOptions<'bar'> = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => t.damageTooltip(context.dataset.label ?? '', (context.parsed.x || 0).toLocaleString()),
        },
      },
    },
    scales: {
      x: {
        stacked: true,
        ticks: { callback: (value) => abbreviate(Number(value)), maxTicksLimit: 6 },
        border: { display: false },
      },
      y: {
        stacked: true,
        ticks: { color: theme.text, font: { size: 13, weight: 600 } },
        grid: { display: false },
        border: { display: false },
      },
    },
  };

  return (
    <div>
      <div style={{ position: 'relative', height: '150px' }}>
        <Bar data={data} options={options} />
      </div>
      <ul className="chart-legend" aria-label={t.damageTypes}>
        {series.map((s) => (
          <li key={s.label}><span className="chart-legend__swatch" style={{ background: s.color }} />{s.label}</li>
        ))}
      </ul>
    </div>
  );
}

export default StackedDamageChart;
