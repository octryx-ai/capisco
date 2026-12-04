import React, { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField } from '../../../props';
import type { ContainerSectionProps } from './containerTypes';

const PRESETS: Record<string, number[]> = {
  'two-equal': [50, 50],
  'three-equal': [33, 33, 34],
  'sidebar-left': [25, 75],
  'sidebar-right': [75, 25],
  'custom-split': [20, 30, 50]
};

/** Columns and widths -> one of the named layouts (or "custom"), as the panel always mapped them. */
export function layoutForWidths(widths: number[]): string {
  if (widths.length === 1) return 'full';
  const match = Object.entries(PRESETS).find(([, preset]) => preset.length === widths.length && preset.every((w, i) => w === widths[i]));
  return match ? match[0] : 'custom';
}

/**
 * Full-width containers: number of columns and their widths in percent,
 * applied as one of the named layouts. The draft lives here until "Apply
 * layout"; it starts from the container's current layout.
 */
export const PercentColumnsEditor: React.FC<ContainerSectionProps> = ({ container, update }) => {
  const { t } = useTranslation();
  const [widths, setWidths] = useState<number[]>(PRESETS[container.layout] || [100]);
  useEffect(() => {
    setWidths(PRESETS[container.layout] || [100]);
  }, [container]);
  const sum = widths.reduce((acc, width) => acc + width, 0);
  const error = sum !== 100 ? t('editor.columnWidthsSum', { defaultValue: 'The column widths must add up to 100%. Currently: {{sum}}%', sum }) : null;

  const setCount = (requested: number) => {
    const count = Math.min(4, Math.max(1, requested));
    let next: number[];
    if (count > widths.length) {
      const equal = Math.floor(100 / count);
      next = Array(count).fill(equal);
      next[count - 1] += 100 - equal * count;
    } else if (count < widths.length) {
      next = widths.slice(0, count);
      const rest = 100 - next.reduce((acc, width) => acc + width, 0);
      if (rest > 0) next[next.length - 1] += rest;
    } else next = [...widths];
    setWidths(next);
  };

  return (
    <>
      <PropField label={t('editor.numberOfColumns', { defaultValue: 'Number of columns' })}>
        <div className="apb-prop-stepper">
          <button
            type="button"
            className="apb-props-iconbutton"
            disabled={widths.length <= 1}
            onClick={() => setCount(widths.length - 1)}
            aria-label={t('props.panel.fewerColumns', { defaultValue: 'Fewer columns' })}
          >
            <Minus size={16} />
          </button>
          <output aria-live="polite">{widths.length}</output>
          <button
            type="button"
            className="apb-props-iconbutton"
            disabled={widths.length >= 4}
            onClick={() => setCount(widths.length + 1)}
            aria-label={t('props.panel.moreColumns', { defaultValue: 'More columns' })}
          >
            <Plus size={16} />
          </button>
        </div>
      </PropField>
      <div className="apb-prop-field" data-prop-field>
        <span className="apb-prop-field__label" data-prop-label>
          {t('props.container.columnWidthsPercent', { defaultValue: 'Column widths' })}
        </span>
        {widths.map((width, index) => (
          <PropField key={index} label={t('props.panel.columnN', { defaultValue: 'Column {{n}}', n: index + 1 })} unit="%">
            <input
              type="number"
              min={1}
              max={100}
              value={width || 0}
              onChange={event => setWidths(widths.map((w, i) => (i === index ? parseInt(event.target.value, 10) || 0 : w)))}
            />
          </PropField>
        ))}
        <div className="apb-prop-percentbar" aria-hidden="true">
          {widths.map((width, index) => (
            <span key={index} style={{ width: `${width}%` }} data-even={index % 2 === 0 ? 'true' : 'false'} />
          ))}
        </div>
        {error ? (
          <p role="alert" className="apb-prop-field__error">
            {error}
          </p>
        ) : (
          <p className="apb-prop-field__hint">{t('editor.columnTotal', { defaultValue: 'Total: {{sum}}% (must add up to 100%)', sum })}</p>
        )}
        {widths.length > 1 && (
          <p className="apb-prop-field__hint">{t('properties.resizeHint', { defaultValue: '💡 Drag the handles between columns to resize in edit mode' })}</p>
        )}
      </div>
      <button type="button" className="apb-prop-button apb-prop-button--primary" disabled={!!error} onClick={() => update({ layout: layoutForWidths(widths) })}>
        {t('editor.applyLayout', { defaultValue: 'Apply layout' })}
      </button>
    </>
  );
};
