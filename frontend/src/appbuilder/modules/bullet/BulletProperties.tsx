import React from 'react';
import { useTranslation } from 'react-i18next';
import { Target, SlidersHorizontal } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { FieldMappingPanel, SpecSection } from '../../components/props';
import type { FieldItem } from '../../components/props';
import { VizInteractionSection } from '../vizkit';
import { chartQueryNote, formatField } from '../vizkit/fields';

/** Bullet: label, actual, target and the qualitative ranges. */
export const BulletProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { t } = useTranslation();
  const { component, containerId, onUpdateComponent } = panel;
  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        { key: 'labelField', label: t('props.bullet.labelField', { defaultValue: 'Row label column' }), placeholder: 'tenant' },
        { key: 'valueField', label: t('props.bullet.valueField', { defaultValue: 'Actual value column' }), placeholder: 'catch_rate' }
      ]
    },
    {
      kind: 'row',
      items: [{ key: 'targetField', label: t('props.bullet.targetField', { defaultValue: 'Target column' }), placeholder: 'target' }, formatField(t)]
    },
    {
      key: 'rangeFields',
      label: t('props.bullet.rangeFields', { defaultValue: 'Range columns (upper bounds, comma list)' }),
      placeholder: 'poor,fair,good',
      hint: t('props.bullet.rangeFieldsHint', {
        defaultValue: 'Each column is the upper end of one qualitative range of the row, e.g. poor up to 0.5, fair up to 0.7, good up to 1.'
      })
    },
    { key: 'ranges', label: t('props.bullet.ranges', { defaultValue: 'Fixed ranges (when there are no range columns)' }), placeholder: '0.5, 0.7, 1' },
    { key: 'maxField', label: t('props.bullet.maxField', { defaultValue: 'Scale end column (optional)' }), placeholder: 'max' },
    chartQueryNote(t)
  ];
  const display: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'direction',
          label: t('props.bullet.direction', { defaultValue: 'Better is' }),
          fallback: 'higherIsBetter',
          options: [
            { value: 'higherIsBetter', label: t('props.bullet.higher', { defaultValue: 'Higher (lowest range is poor)' }) },
            { value: 'lowerIsBetter', label: t('props.bullet.lower', { defaultValue: 'Lower (highest range is poor)' }) }
          ]
        },
        { key: 'maxRows', label: t('props.timeSeriesTable.maxRows', { defaultValue: 'Rows shown' }), placeholder: '20' }
      ]
    },
    {
      kind: 'toggle',
      key: 'sharedScale',
      label: t('props.bullet.sharedScale', { defaultValue: 'One scale for all rows (with axis)' }),
      hint: t('props.bullet.sharedScaleHint', { defaultValue: 'Off: every row has its own scale up to its largest range - right for rows of different size.' })
    }
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="bullet"
      icon={<Target />}
      fields={fields}
      summary={v => [v.labelField, v.valueField, v.targetField ? `→ ${v.targetField}` : ''].filter(Boolean).join(' · ')}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          rowLimitHint: t('props.bullet.rowLimitHint', { defaultValue: 'One row per bullet.' })
        }
      }}
    >
      <SpecSection
        id="bullet.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        summary={v =>
          v.direction === 'lowerIsBetter'
            ? t('props.bullet.lower', { defaultValue: 'Lower (highest range is poor)' })
            : t('props.bullet.higher', { defaultValue: 'Higher (lowest range is poor)' })
        }
      />
      <VizInteractionSection panel={panel} type="bullet" clickHint={t('props.bullet.clickHint', { defaultValue: 'A row click sends its label as x.' })} />
    </FieldMappingPanel>
  );
};

export default BulletProperties;
