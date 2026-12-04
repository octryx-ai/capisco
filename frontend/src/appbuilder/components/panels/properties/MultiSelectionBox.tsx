import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type AlignmentMode = 'left' | 'right' | 'top' | 'bottom' | 'horizontal-distribute' | 'vertical-distribute';

export interface BatchResizeProps {
  layoutType?: string;
  columnCount?: number;
  currentHeight?: number | '';
  currentSpan?: number | '';
  onApplyHeight: (height: number | undefined) => void;
  onApplySpan?: (span: number) => void;
  onDistributeColumns?: () => void;
}

/** Batch sizing + align / distribute for two or more selected components. */
export const MultiSelectionBox: React.FC<{
  count: number;
  canAlign: boolean;
  disabledReason?: string | null;
  onAlign?: (mode: AlignmentMode) => void;
  batchResize?: BatchResizeProps | null;
}> = ({ count, canAlign, disabledReason, onAlign, batchResize }) => {
  const { t } = useTranslation();
  const [heightDraft, setHeightDraft] = useState<string>(batchResize?.currentHeight ? String(batchResize.currentHeight) : '');
  useEffect(() => {
    setHeightDraft(batchResize?.currentHeight ? String(batchResize.currentHeight) : '');
  }, [batchResize?.currentHeight, count]);

  if (count < 2) return null;
  const actions: Array<[AlignmentMode, string]> = [
    ['left', t('properties.alignLeft', { defaultValue: 'Align left' })],
    ['right', t('properties.alignRight', { defaultValue: 'Align right' })],
    ['top', t('properties.alignTop', { defaultValue: 'Align top' })],
    ['bottom', t('properties.alignBottom', { defaultValue: 'Align bottom' })],
    ['horizontal-distribute', t('properties.distributeHorizontally', { defaultValue: 'Distribute horizontally' })],
    ['vertical-distribute', t('properties.distributeVertically', { defaultValue: 'Distribute vertically' })]
  ];
  const isFlowLayout = batchResize?.layoutType === 'columns' || batchResize?.layoutType === 'full-width';
  const colMax = Math.max(1, Math.min(12, batchResize?.columnCount ?? 12));
  const applyHeight = () => {
    if (!batchResize) return;
    const parsed = Number(heightDraft);
    if (Number.isFinite(parsed) && parsed > 0) {
      batchResize.onApplyHeight(Math.max(48, Math.min(1200, Math.round(parsed))));
    }
  };
  return (
    <div className="apb-prop-section apb-prop-section--card apb-props-multi">
      <div className="apb-prop-section__body">
        <div className="apb-prop-field__label">{t('properties.multiSelection', { defaultValue: 'Multiple selection ({{count}})', count })}</div>
        {canAlign && batchResize && (
          <div className="apb-prop-group">
            <div className="apb-prop-field">
              <label className="apb-prop-field__label" htmlFor="apb-batch-height">
                {t('editor.heightPx', { defaultValue: 'Height (px)' })}
              </label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  id="apb-batch-height"
                  type="number"
                  min={48}
                  max={1200}
                  placeholder={t('props.common.auto', { defaultValue: 'Auto' })}
                  value={heightDraft}
                  onChange={e => setHeightDraft(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') applyHeight();
                  }}
                  style={{ flex: 1, minWidth: 0 }}
                />
                <button type="button" className="apb-prop-button" onClick={applyHeight} disabled={!heightDraft.trim() || !(Number(heightDraft) > 0)}>
                  {t('filter.workspace.apply', { defaultValue: 'Apply' })}
                </button>
                <button
                  type="button"
                  className="apb-prop-button"
                  onClick={() => {
                    setHeightDraft('');
                    batchResize.onApplyHeight(undefined);
                  }}
                >
                  {t('props.common.auto', { defaultValue: 'Auto' })}
                </button>
              </div>
            </div>
            {batchResize.layoutType === 'columns' && batchResize.onApplySpan && (
              <div className="apb-prop-field">
                <label className="apb-prop-field__label" htmlFor="apb-batch-span">
                  {t('workbench.columnSpan', { defaultValue: 'Column span' })}
                </label>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <select
                    id="apb-batch-span"
                    style={{ flex: 1, minWidth: 0 }}
                    value={batchResize.currentSpan ? String(batchResize.currentSpan) : ''}
                    onChange={e => {
                      const next = Number(e.target.value);
                      if (Number.isFinite(next) && next >= 1) batchResize.onApplySpan?.(next);
                    }}
                  >
                    <option value="">—</option>
                    {Array.from({ length: colMax }, (_, i) => i + 1).map(n => (
                      <option key={n} value={String(n)}>
                        {n} / {colMax}
                      </option>
                    ))}
                  </select>
                  {batchResize.onDistributeColumns && (
                    <button type="button" className="apb-prop-button" onClick={batchResize.onDistributeColumns}>
                      {t('properties.distributeHorizontally', { defaultValue: 'Distribute horizontally' })}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
        {canAlign && onAlign && !isFlowLayout ? (
          <>
            <p className="apb-prop-field__hint">
              {t('properties.alignHint', { defaultValue: 'Align the selected components to each other or distribute them evenly.' })}
            </p>
            <div className="apb-prop-row" data-cols={2}>
              {actions.map(([mode, label]) => (
                <button key={mode} type="button" className="apb-prop-button" onClick={() => onAlign(mode)}>
                  {label}
                </button>
              ))}
            </div>
          </>
        ) : !canAlign ? (
          <p className="apb-prop-field__hint">
            {disabledReason || t('properties.alignDisabled', { defaultValue: 'Please select several components within the same container.' })}
          </p>
        ) : null}
      </div>
    </div>
  );
};
