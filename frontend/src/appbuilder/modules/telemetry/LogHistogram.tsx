import React, { useRef, useState } from 'react';
import { HistogramBar, severityTone, Tone } from './logModel';

const FILL: Record<Tone, string> = {
  critical: 'var(--cs-danger, #cd4246)',
  warning: 'var(--cs-warn, #c87619)',
  info: 'var(--cs-ok, #238551)',
  muted: 'var(--apb-muted, #8f99a8)'
};

interface Props {
  bars: HistogramBar[];
  from: number;
  to: number;
  stepMs: number;
  onRange: (from: number, to: number) => void;
  label: string;
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Log volume per bucket, stacked by severity; dragging across it narrows the time range. */
export const LogHistogram: React.FC<Props> = ({ bars, from, to, stepMs, onRange, label }) => {
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ a: number; b: number } | null>(null);
  const span = Math.max(1, to - from);
  const max = Math.max(1, ...bars.map((b) => b.total));
  const width = Math.max(0.2, (stepMs / span) * 100 * 0.85);
  const at = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / Math.max(1, r.width)));
  };
  const finish = () => {
    if (drag && Math.abs(drag.b - drag.a) > 0.01) {
      const [a, b] = [Math.min(drag.a, drag.b), Math.max(drag.a, drag.b)];
      onRange(Math.round(from + a * span), Math.round(from + b * span));
    }
    setDrag(null);
  };
  return (
    <div>
      <div
        ref={box}
        className="apb-tel-hist"
        role="img"
        aria-label={label}
        onMouseDown={(e) => { const x = at(e.clientX); setDrag({ a: x, b: x }); }}
        onMouseMove={(e) => drag && setDrag({ ...drag, b: at(e.clientX) })}
        onMouseUp={finish}
        onMouseLeave={() => drag && finish()}
      >
        <svg viewBox="0 0 100 64" preserveAspectRatio="none">
          {bars.map((bar) => {
            const x = ((bar.start - from) / span) * 100;
            let y = 64;
            return (
              <g key={bar.start}>
                {bar.parts.map((p) => {
                  const h = (p.count / max) * 62;
                  y -= h;
                  return <rect key={p.severity} x={x} y={y} width={width} height={h} style={{ fill: FILL[severityTone(p.severity)] }} />;
                })}
                <title>{`${clock(bar.start)}: ${bar.total}`}</title>
              </g>
            );
          })}
          {drag && (
            <rect x={Math.min(drag.a, drag.b) * 100} y={0} width={Math.abs(drag.b - drag.a) * 100} height={64}
              style={{ fill: 'var(--cs-accent, #2d72d2)', opacity: 0.18 }} />
          )}
        </svg>
      </div>
      <div className="apb-tel-hist-axis">
        <span>{clock(from)}</span>
        <span>{clock(from + span / 2)}</span>
        <span>{clock(to)}</span>
      </div>
    </div>
  );
};
