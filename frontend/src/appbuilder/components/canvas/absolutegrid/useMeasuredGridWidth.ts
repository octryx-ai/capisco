import { useCallback, useEffect, useState } from 'react';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../../../store';
import { WIDTH_EPSILON } from './gridUnitMath';

/** Tracks the container's content width (and reports width and height to the store). */
export const useMeasuredGridWidth = (containerId: string, editMode: boolean) => {
  // A callback ref: when React swaps the DOM element (editor/preview, stacked/grid), the observer must move to the new one.
  const [observedNode, setObservedNode] = useState<HTMLDivElement | null>(null);
  const attachContainerRef = useCallback((node: HTMLDivElement | null) => {
    setObservedNode(node);
  }, []);
  const [containerWidth, setContainerWidth] = useState<number | null>(null);
  const {
    subContainerWidths,
    setSubContainerWidth,
    setSubContainerHeight,
  } = useAppBuilderStore(
    (state) => ({
      subContainerWidths: state.subContainerWidths,
      setSubContainerWidth: state.setSubContainerWidth,
      setSubContainerHeight: state.setSubContainerHeight,
    }),
    shallow
  );

  const storedWidth = subContainerWidths[containerId] ?? subContainerWidths.canvas ?? null;

  useEffect(() => {
    const element = observedNode;
    if (!element) {
      return;
    }

    const updateMetrics = () => {
      // Layout size without padding: getBoundingClientRect() would include the editor zoom scale.
      // Padding is excluded so full-width tiles do not stick out to the right.
      const cs = window.getComputedStyle(element);
      const inset = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const width = element.clientWidth - inset;
      const height = element.clientHeight;

      if (Number.isFinite(width) && width > 0) {
        setContainerWidth((prev) => {
          if (prev === null || Math.abs(prev - width) > WIDTH_EPSILON) {
            return width;
          }
          return prev;
        });
        setSubContainerWidth(containerId, width);
      }

      if (Number.isFinite(height) && height >= 0) {
        setSubContainerHeight(containerId, height);
      }
    };

    // Measure immediately, also on the editor/preview switch (editMode is a dep): padding and width change there.
    updateMetrics();

    // Window resize as well as the ResizeObserver: measuring twice is harmless, a missed observation is not.
    window.addEventListener('resize', updateMetrics);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateMetrics);
      observer.observe(element);
    }
    return () => {
      window.removeEventListener('resize', updateMetrics);
      observer?.disconnect();
    };
  }, [observedNode, editMode, containerId, setSubContainerHeight, setSubContainerWidth]);

  useEffect(() => {
    if (storedWidth == null) {
      return;
    }

    setContainerWidth((prev) => {
      if (prev === null || Math.abs(prev - storedWidth) > WIDTH_EPSILON) {
        return storedWidth;
      }
      return prev;
    });
  }, [storedWidth]);

  return { attachContainerRef, containerWidth, storedWidth };
};
