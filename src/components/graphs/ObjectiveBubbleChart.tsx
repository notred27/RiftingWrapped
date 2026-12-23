import { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';

import { theme } from '../../resources/theme.ts';
import { useStatText, type StatText } from '../../resources/statText.tsx';

type ObjectiveKey = keyof StatText['objNames'];

interface Bubble {
  key: ObjectiveKey;
  name: string;
  value: number;
}
type BubbleNode = d3.HierarchyCircularNode<Bubble>;

// Drawn in this order. Names come from statText (t.objNames, and t.objShort
// for bubbles too small to fit the full name, like the summary card on phones).
const OBJECTIVE_KEYS: ObjectiveKey[] = ['voidGrubs', 'dragons', 'towers', 'inhibitors', 'atakhan', 'riftHeralds', 'barons'];
// Bubbles at least this big get a name; full names from NAME_FULL_R up.
const NAME_MIN_R = 16;
const NAME_FULL_R = 24;

const WIDTH = 400;
const HEIGHT = 320;

/**
 * `fill`: grow to fill the parent's free space (the summary card's grid cell)
 * instead of holding a fixed aspect ratio, and lay the bubbles out at the
 * box's real pixel size. Scaling a fixed 400x320 layout down into a small
 * cell left it floating in empty space with ~4px labels.
 */
export default function ObjectiveBubbleChart({ objectives, fill = false }: {
  objectives: Partial<Record<ObjectiveKey, number>>;
  fill?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const t = useStatText();
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);   // fill mode: the container's size

  useEffect(() => {
    if (!fill || !containerRef.current) return;
    const el = containerRef.current;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width > 0 && height > 0) {
        setBox(prev => (prev && Math.abs(prev.w - width) < 1 && Math.abs(prev.h - height) < 1)
          ? prev
          : { w: Math.round(width), h: Math.round(height) });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [fill]);

  useEffect(() => {
    if (!containerRef.current) return;
    if (fill && !box) return;
    containerRef.current.innerHTML = '';
    const { w: width, h: height } = fill && box ? box : { w: WIDTH, h: HEIGHT };

    const entries = OBJECTIVE_KEYS
      .map((key) => ({ key, name: t.objNames[key], value: objectives[key] || 0 }))
      .filter(d => d.value > 0);

    if (entries.length === 0) return;

    // Same "highlight the top one" treatment as the bar charts.
    const topValue = d3.max(entries, d => d.value);
    const bubbleFill = (d: BubbleNode) => (d.data.value === topValue ? theme.accent : theme.surface2);
    const stroke = (d: BubbleNode) => (d.data.value === topValue ? theme.accent : 'rgba(255, 255, 255, 0.16)');

    // Only the leaves are drawn, so the root needs none of a Bubble's fields.
    const tree = { children: entries } as Bubble & { children: Bubble[] };
    const root = d3
      .pack<Bubble>()
      .size([width - 8, height - 8])
      .padding(6)(d3.hierarchy<Bubble>(tree).sum(d => d.value));

    const svg = d3
      .select(containerRef.current)
      .append('svg')
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('role', 'img')
      .attr('aria-label', t.objAria);

    // Out of flow, so the drawing can never change the box it was sized to.
    if (fill) svg.style('position', 'absolute').style('inset', 0);

    const node = svg
      .selectAll('g')
      .data(root.leaves())
      .join('g')
      .attr('transform', d => `translate(${d.x + 4},${d.y + 4})`);

    node
      .append('title') // native browser tooltip on hover
      .text(d => `${d.data.name}: ${d.data.value.toLocaleString()}`);

    node
      .append('circle')
      .attr('r', d => d.r)
      .attr('fill', bubbleFill)
      .attr('stroke', stroke)
      .attr('stroke-width', 1);

    node
      .filter(d => d.r >= NAME_MIN_R)
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '-0.3em')
      .attr('fill', d => (d.data.value === topValue ? 'rgba(255, 255, 255, 0.85)' : theme.textMuted))
      .style('font-family', theme.fontBody)
      .style('font-size', d => `${Math.max(d.r >= NAME_FULL_R ? 10 : 9, Math.min(14, d.r / 3.2))}px`)
      .style('font-weight', 500)
      .text(d => (d.r >= NAME_FULL_R ? d.data.name : t.objShort[d.data.key] || d.data.name));

    node
      .filter(d => d.r >= 9)   // too small to hold a number; the tooltip still has it
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', d => (d.r >= NAME_MIN_R ? '1em' : '0.35em'))
      .attr('fill', theme.text)
      .style('font-family', theme.fontBody)
      .style('font-size', d => `${Math.max(d.r >= NAME_FULL_R ? 10 : 9, Math.min(15, d.r / 2.8))}px`)
      .style('font-weight', 600)
      .text(d => d.data.value.toLocaleString());
  }, [objectives, fill, box, t]);

  // The SVG scales via its viewBox, so the container only needs to hold the
  // chart's aspect ratio. A fixed HEIGHT here made this 320px tall even when
  // rendered into a ~130px-wide column on the summary card, which set the row
  // height for the whole grid.
  return (
    <div
      ref={containerRef}
      style={fill
        ? { flex: '1 1 0', minHeight: 0, width: '100%', position: 'relative' }
        : {
          width: '100%',
          maxWidth: WIDTH,
          aspectRatio: `${WIDTH} / ${HEIGHT}`,
          maxHeight: HEIGHT,
          margin: '0 auto',
          position: 'relative',
        }}
    />
  );
}