import React from 'react';
import type { TemplateDef } from './registry';

/** A small drawing of what a template adds - plain shapes in the page's colours, so it reads in light and dark. */
export const TemplateSketch: React.FC<{ sketch: TemplateDef['sketch'] }> = ({ sketch }) => {
  const box = { width: 64, height: 40, viewBox: '0 0 64 40', 'aria-hidden': true, className: 'apb-start-sketch' } as const;
  switch (sketch) {
    case 'kpi':
      return (
        <svg {...box}>
          {[2, 23, 44].map(x => (
            <g key={x}>
              <rect x={x} y={8} width={18} height={24} rx={3} className="apb-start-sketch__frame" />
              <rect x={x + 3} y={13} width={9} height={5} rx={1} className="apb-start-sketch__ink" />
              <rect x={x + 3} y={22} width={12} height={3} rx={1} className="apb-start-sketch__soft" />
            </g>
          ))}
        </svg>
      );
    case 'trend':
      return (
        <svg {...box}>
          <path d="M2 30 C12 22 18 26 26 18 S44 10 62 12 L62 22 C46 20 36 26 26 28 S10 34 2 36 Z" className="apb-start-sketch__band" />
          <path d="M2 31 C12 27 18 30 26 24 S44 18 62 18" className="apb-start-sketch__dash" fill="none" />
          <path d="M2 28 C12 20 18 24 26 16 S44 8 62 10" className="apb-start-sketch__line" fill="none" />
        </svg>
      );
    case 'top':
      return (
        <svg {...box}>
          {[0, 1, 2, 3, 4].map(i => (
            <g key={i}>
              <rect x={2} y={4 + i * 7} width={14} height={4} rx={1} className="apb-start-sketch__soft" />
              <rect x={20} y={4 + i * 7} width={42 - i * 7} height={4} rx={1} className="apb-start-sketch__ink" />
            </g>
          ))}
        </svg>
      );
    case 'share':
      return (
        <svg {...box}>
          <circle cx={32} cy={20} r={14} className="apb-start-sketch__ring" fill="none" strokeWidth={8} />
          <path d="M32 6 A14 14 0 0 1 45.3 24.3" className="apb-start-sketch__arc" fill="none" strokeWidth={8} />
        </svg>
      );
    case 'stack':
      return (
        <svg {...box}>
          {[0, 1, 2, 3, 4, 5, 6].map(i => {
            const h1 = [10, 12, 9, 14, 11, 13, 12][i];
            const h2 = [6, 8, 7, 9, 6, 10, 8][i];
            const x = 3 + i * 8.6;
            return (
              <g key={i}>
                <rect x={x} y={38 - h1} width={6} height={h1} className="apb-start-sketch__ink" />
                <rect x={x} y={38 - h1 - h2} width={6} height={h2} className="apb-start-sketch__soft" />
              </g>
            );
          })}
        </svg>
      );
  }
  return null;
};
