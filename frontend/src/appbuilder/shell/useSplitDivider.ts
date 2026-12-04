import { useEffect, useState } from 'react';

export const SPLIT_MIN = 32;
export const SPLIT_MAX = 72;

/** Canvas/code split ratio in percent, changed by dragging the divider over the `.ab-split-stage` element. */
export const useSplitDivider = () => {
  const [splitRatio, setSplitRatio] = useState<number>(54);
  const [splitResizing, setSplitResizing] = useState<boolean>(false);

  useEffect(() => {
    if (!splitResizing) return undefined;
    const onMove = (e: MouseEvent) => {
      const stage = document.querySelector('.ab-split-stage');
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const pct = Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100);
      setSplitRatio(Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, pct)));
    };
    const onUp = () => setSplitResizing(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [splitResizing]);

  return { splitRatio, setSplitRatio, splitResizing, setSplitResizing };
};
