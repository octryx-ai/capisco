import React from 'react';
import { useTranslation } from 'react-i18next';
import { Canvas, CodePanel } from '../components';
import { SPLIT_MAX, SPLIT_MIN } from './useSplitDivider';

/** Split mode: the canvas and the live layout code side by side with a draggable divider. */
export const SplitStage: React.FC<{
  canvasKey: string;
  focusEntityId: string | null;
  splitRatio: number;
  setSplitRatio: React.Dispatch<React.SetStateAction<number>>;
  splitResizing: boolean;
  setSplitResizing: (resizing: boolean) => void;
}> = ({ canvasKey, focusEntityId, splitRatio, setSplitRatio, splitResizing, setSplitResizing }) => {
  const { t } = useTranslation();
  return (
    <div
      className="ab-split-stage"
      style={{
        gridTemplateColumns: `minmax(320px, ${splitRatio}%) 5px minmax(320px, 1fr)`,
        cursor: splitResizing ? 'col-resize' : undefined
      }}
    >
      <div className="ab-split-pane">
        <Canvas key={canvasKey} />
      </div>
      <div
        className="ab-focus-splitter"
        data-active={splitResizing || undefined}
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-valuenow={splitRatio}
        aria-valuemin={SPLIT_MIN}
        aria-valuemax={SPLIT_MAX}
        aria-label={t('studio.split.resize', { defaultValue: 'Resize canvas and code split' })}
        onMouseDown={(e) => {
          e.preventDefault();
          setSplitResizing(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            setSplitRatio((r) => Math.max(SPLIT_MIN, r - 4));
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            setSplitRatio((r) => Math.min(SPLIT_MAX, r + 4));
          }
        }}
      />
      <div className="ab-split-pane ab-split-code-pane">
        <CodePanel focusEntityId={focusEntityId} compact />
      </div>
    </div>
  );
};
