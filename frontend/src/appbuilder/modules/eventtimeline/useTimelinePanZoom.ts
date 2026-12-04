import { useEffect, useRef } from 'react';
import type React from 'react';
import { zoomDomain } from './timeScale';

interface PanZoomInput {
  domainRef: React.MutableRefObject<[number, number]>;
  timeAt: (x: number) => number;
  zoomable: boolean;
  plotW: number;
  boxNode: HTMLElement | null;
  inset: { l: number; r: number };
  setUserDomain: (domain: [number, number] | null) => void;
  setHover: (hover: null) => void;
  setSelected: (id: string | null) => void;
}

/** Pan and zoom of the time axis: drag or two-finger pinch on the plot, Ctrl/Cmd + wheel to zoom, horizontal wheel to pan. */
export function useTimelinePanZoom({ domainRef, timeAt, zoomable, plotW, boxNode, inset, setUserDomain, setHover, setSelected }: PanZoomInput) {
  const pointers = useRef(new Map<number, number>());
  const gesture = useRef<{ lo: number; hi: number; x0: number; dist0: number; at: number } | null>(null);
  const press = useRef<{ x: number; y: number } | null>(null);

  const startGesture = () => {
    const xs = [...pointers.current.values()];
    const [dLo, dHi] = domainRef.current;
    gesture.current = { lo: dLo, hi: dHi, x0: xs[0], dist0: xs.length > 1 ? Math.abs(xs[1] - xs[0]) : 0, at: xs.length > 1 ? timeAt((xs[0] + xs[1]) / 2) : 0 };
  };
  const onPointerDown = (event: React.PointerEvent) => {
    if ((event.target as Element).closest?.('[data-pin],[data-no-pan]')) return;
    press.current = { x: event.clientX, y: event.clientY };
    if (!zoomable) return;
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, event.clientX);
    startGesture();
  };
  const onPointerMove = (event: React.PointerEvent) => {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, event.clientX);
    const g = gesture.current;
    const xs = [...pointers.current.values()];
    if (xs.length > 1 && g.dist0 > 0) {
      const dist = Math.max(4, Math.abs(xs[1] - xs[0]));
      setUserDomain(zoomDomain(g.lo, g.hi, g.dist0 / dist, g.at));
    } else {
      const shift = -((xs[0] - g.x0) / (plotW || 1)) * (g.hi - g.lo);
      setUserDomain([g.lo + shift, g.hi + shift]);
    }
    setHover(null);
  };
  const onPointerEnd = (event: React.PointerEvent) => {
    // A click (no drag) on the empty plot ends the focus on the selected event
    if (press.current && Math.abs(event.clientX - press.current.x) < 4 && Math.abs(event.clientY - press.current.y) < 4) setSelected(null);
    press.current = null;
    pointers.current.delete(event.pointerId);
    if (pointers.current.size) startGesture();
    else gesture.current = null;
  };

  // Wheel: Ctrl/Cmd + wheel (and trackpad pinch, which arrives as ctrl+wheel) zooms; horizontal wheel pans.
  useEffect(() => {
    const el = boxNode;
    if (!el || !zoomable) return;
    const onWheel = (event: WheelEvent) => {
      const [dLo, dHi] = domainRef.current;
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const rect = el.getBoundingClientRect();
        const at = dLo + ((event.clientX - rect.left - inset.l) / Math.max(1, rect.width - inset.l - inset.r)) * (dHi - dLo);
        setUserDomain(zoomDomain(dLo, dHi, Math.exp(Math.max(-1, Math.min(1, event.deltaY * 0.01))), at));
      } else if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        event.preventDefault();
        const shift = (event.deltaX / Math.max(1, el.clientWidth)) * (dHi - dLo);
        setUserDomain([dLo + shift, dHi + shift]);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [boxNode, zoomable, inset.l, inset.r]);

  return { onPointerDown, onPointerMove, onPointerEnd, dragging: gesture.current !== null };
}
