import { useRef, useState } from 'react';
import type { ResizeOption } from './layoutEditing';
import { useCanvasScale } from './canvasScale';

export interface FlowSizeChange {
  height?: number;
  width?: number;
}
export interface FlowWidthSizing {
  value: number;
  options: () => ResizeOption[];
}
interface Props {
  label: string;
  height: number;
  measureHeight: () => number;
  bounds: { min: number; max: number };
  width?: FlowWidthSizing;
  onCommit: (change: FlowSizeChange) => void;
  onPreview: (height: number | null) => void;
}

/** One corner, one gesture, one history entry. Horizontal-only edits keep natural height. */
export function CornerResizeHandle({ label, height, measureHeight, bounds, width, onCommit, onPreview }: Props) {
  const [preview, setPreview] = useState<FlowSizeChange | null>(null);
  // Pointer deltas are in screen pixels; the editor canvas may be drawn scaled.
  const scale = useCanvasScale();
  const session = useRef<{
    id: number;
    x: number;
    y: number;
    height: number;
    width?: number;
    pixel: number;
    options: ResizeOption[];
    next: FlowSizeChange;
  } | null>(null);
  const constrain = (value: number) => Math.round(Math.max(bounds.min, Math.min(bounds.max, value)));
  const finish = (commit: boolean) => {
    const active = session.current;
    session.current = null;
    setPreview(null);
    onPreview(null);
    if (commit && active && Object.keys(active.next).length) onCommit(active.next);
  };
  return (
    <button
      type="button"
      role="slider"
      aria-label={label}
      title={`${label} · ← ↑ ↓ →`}
      aria-orientation="vertical"
      aria-valuenow={preview?.height ?? height}
      aria-valuemin={bounds.min}
      aria-valuemax={bounds.max}
      aria-valuetext={width ? `${preview?.height ?? height}px / ${preview?.width ?? width.value}` : undefined}
      data-resize-corner="bottom-right"
      data-resize-width={preview?.width ?? width?.value}
      style={{
        position: 'absolute',
        right: 0,
        bottom: 0,
        width: 24,
        height: 24,
        zIndex: 25,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0,
        border: 0,
        borderRadius: 'var(--apb-radius-sm)',
        background: 'var(--apb-surface)',
        color: 'var(--apb-primary)',
        touchAction: 'none',
        cursor: width ? 'nwse-resize' : 'ns-resize'
      }}
      onClick={event => event.stopPropagation()}
      onPointerDown={event => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.focus();
        const options = width?.options() ?? [];
        const initial = measureHeight();
        session.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          height: initial,
          width: width?.value,
          pixel: options.find(option => option.value === width?.value)?.pixel ?? 0,
          options,
          next: {}
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={event => {
        const active = session.current;
        if (!active || active.id !== event.pointerId) return;
        const next: FlowSizeChange = {};
        const nextHeight = constrain(active.height + (event.clientY - active.y) / scale);
        if (nextHeight !== active.height && event.clientY !== active.y) next.height = nextHeight;
        if (active.options.length) {
          const pixel = active.pixel + (event.clientX - active.x) / scale;
          const nextWidth = active.options.reduce((best, option) => (Math.abs(option.pixel - pixel) < Math.abs(best.pixel - pixel) ? option : best)).value;
          if (nextWidth !== active.width) next.width = nextWidth;
        }
        active.next = next;
        setPreview(next);
        onPreview(next.height ?? null);
      }}
      onPointerUp={event => {
        if (session.current?.id === event.pointerId) finish(true);
      }}
      onPointerCancel={() => finish(false)}
      onLostPointerCapture={() => finish(false)}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          finish(false);
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
        if (!horizontal && !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        finish(false);
        if (horizontal) {
          const options = width?.options() ?? [];
          if (!width || !options.length) return;
          const index = options.findIndex(option => option.value === width.value);
          if (index < 0) return;
          const next = options[Math.max(0, Math.min(options.length - 1, index + (event.key === 'ArrowLeft' ? -1 : 1)))].value;
          if (next !== width.value) onCommit({ width: next });
        } else {
          const initial = measureHeight();
          const next = constrain(
            event.key === 'Home' ? bounds.min : event.key === 'End' ? bounds.max : initial + (event.key === 'ArrowUp' ? -1 : 1) * (event.shiftKey ? 10 : 1)
          );
          if (next !== initial) onCommit({ height: next });
        }
      }}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path d="M3 11L11 3M7 11L11 7M11 11H11.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      {preview?.height !== undefined && (
        <span
          style={{
            position: 'absolute',
            right: 0,
            bottom: '100%',
            padding: '2px 5px',
            background: 'var(--apb-surface)',
            color: 'var(--apb-text)',
            border: '1px solid var(--apb-border)',
            fontSize: 11,
            whiteSpace: 'nowrap'
          }}
        >
          {preview.height}px
        </span>
      )}
    </button>
  );
}
