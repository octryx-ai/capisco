import { useEffect, useState } from 'react';

const useBoxWidth = () => {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [boxHeight, setBoxHeight] = useState(0);
  useEffect(() => {
    if (!node) return;
    const update = () => {
      setWidth(node.clientWidth);
      setBoxHeight(node.clientHeight);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(node);
    return () => ro.disconnect();
  }, [node]);
  return { ref: setNode, node, width, height: boxHeight };
};

export { useBoxWidth };
