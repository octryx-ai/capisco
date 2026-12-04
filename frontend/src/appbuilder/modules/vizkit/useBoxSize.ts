import { useEffect, useState } from 'react';

/**
 * Size of the drawing area. A callback ref (not useRef): in the empty and
 * error states ChartFrame renders no children, so the measured node appears
 * later - a useRef would stay null on the single effect run.
 */
export const useBoxSize = () => {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!node) return;
    const update = () => setSize(prev => (prev.w === node.clientWidth && prev.h === node.clientHeight ? prev : { w: node.clientWidth, h: node.clientHeight }));
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(node);
    return () => ro.disconnect();
  }, [node]);
  return { ref: setNode, node, size };
};
