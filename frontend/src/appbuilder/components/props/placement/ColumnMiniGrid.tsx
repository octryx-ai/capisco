import React from 'react';

/**
 * The parent's columns as a row of cells, the widget's span filled in.
 * A picture of the four numbers below it; a click on a cell moves the start
 * column there (the selects stay the keyboard and screen-reader way to do it).
 */
export const ColumnMiniGrid: React.FC<{
  count: number; start: number; span: number; split?: number; onPick?: (column: number) => void;
}> = ({ count, start, span, split, onPick }) => (
  <div className="apb-prop-minigrid" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }} aria-hidden="true">
    {Array.from({ length: count }, (_, column) => (
      <span key={column}
        className={['apb-prop-minigrid__cell',
          column >= start && column < start + span ? 'is-on' : '',
          split !== undefined && column === split ? 'is-split' : ''].filter(Boolean).join(' ')}
        onClick={onPick ? () => onPick(column) : undefined} />
    ))}
  </div>
);
