import React from 'react';
import type { RunningBand, SlotName } from '../model/types';
import { blockContent, type PageValues, type RunningContext } from '../pagination/counters';
import { AssetImage } from '../brand/AssetImage';

interface Props {
  band: RunningBand;
  kind: 'header' | 'footer';
  ctx: RunningContext;
  page: PageValues;
  /** Position on the sheet, mm. */
  box: { top: number; left: number; width: number; height: number };
  editable?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  label?: string;
}

const SLOTS: SlotName[] = ['left', 'center', 'right'];

/** One running header or footer: three slots (left, center, right) of blocks, page x of y filled in. */
export const RunningBandView: React.FC<Props> = ({ band, kind, ctx, page, box, editable, selected, onSelect, label }) => {
  const select = editable && onSelect ? (event: React.SyntheticEvent) => { event.stopPropagation(); onSelect(); } : undefined;
  return (
    <div
      className={`rp-band rp-band--${kind}${selected ? ' is-selected' : ''}`}
      style={{ top: `${box.top}mm`, left: `${box.left}mm`, width: `${box.width}mm`, height: `${box.height}mm` }}
      data-band={kind}
      {...(editable ? {
        role: 'button', tabIndex: 0, 'aria-label': label, 'aria-pressed': !!selected,
        onClick: select,
        onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select?.(e); } }
      } : {})}
    >
      {SLOTS.map(slot => (
        <div key={slot} className={`rp-band__slot rp-band__slot--${slot}`}>
          {band[slot].map((block, index) => {
            const content = blockContent(block, ctx, page);
            if (content.kind === 'logo') {
              const height = Math.min(content.height, box.height);
              return (
                <AssetImage key={index} asset={content.asset} alt={content.alt} className="rp-band__logo" style={{ height: `${height}mm` }}
                  fallback={editable ? <span className="rp-band__logo-empty" style={{ height: `${height}mm` }}>LOGO</span> : null} />
              );
            }
            if (!content.text) return null;
            return <span key={index} className={`rp-band__item rp-band__item--${block.type}`}>{content.text}</span>;
          })}
        </div>
      ))}
    </div>
  );
};
