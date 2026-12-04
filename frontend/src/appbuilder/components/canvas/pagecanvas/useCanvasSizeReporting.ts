import React, { useEffect } from 'react';
import { useAppBuilderStore } from '../../../store';

/** Reports the inner canvas size (with its max width applied) to the store as the 'canvas' container size. */
export const useCanvasSizeReporting = (canvasInnerRef: React.RefObject<HTMLDivElement>) => {
  const setSubContainerWidth = useAppBuilderStore((state) => state.setSubContainerWidth);
  const setSubContainerHeight = useAppBuilderStore((state) => state.setSubContainerHeight);

  useEffect(() => {
    const element = canvasInnerRef.current;
    if (!element) {
      return;
    }

    const updateCanvasMetrics = () => {
      const rect = element.getBoundingClientRect();
      if (Number.isFinite(rect.width) && rect.width > 0) {
        setSubContainerWidth('canvas', rect.width);
      }
      if (Number.isFinite(rect.height) && rect.height > 0) {
        setSubContainerHeight('canvas', rect.height);
      }
    };

    updateCanvasMetrics();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateCanvasMetrics);
      return () => window.removeEventListener('resize', updateCanvasMetrics);
    }

    const observer = new ResizeObserver(updateCanvasMetrics);
    observer.observe(element);
    return () => observer.disconnect();
  }, [setSubContainerHeight, setSubContainerWidth]);
};
