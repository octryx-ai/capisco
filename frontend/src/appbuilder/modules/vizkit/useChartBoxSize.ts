import { useEffect, useState } from 'react';

/**
 * Observe the container size (the height includes the axis labels).
 * A callback ref is used because ChartFrame renders the container only after the empty/error states, so a useRef would stay null.
 */
export const useChartBoxSize = () => {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!node) return;
    const update = () => setSize({ w: node.clientWidth, h: node.clientHeight });
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(node);
    return () => ro.disconnect();
  }, [node]);
  return { ref: setNode, size };
};
