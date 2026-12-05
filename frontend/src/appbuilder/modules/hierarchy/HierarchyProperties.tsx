import React from 'react';
import { useTranslation } from 'react-i18next';
import { Network } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { FieldMappingPanel } from '../../components/props';
import type { FieldItem } from '../../components/props';
import { VizInteractionSection } from '../vizkit';
import { chartQueryNote, formatField } from '../vizkit/fields';

/** Sunburst and partition: the level columns (outermost first) and the value. */
export const HierarchyProperties: React.FC<ComponentPropertiesProps & { type: 'sunburst' | 'partition' }> = ({ type, ...panel }) => {
  const { t } = useTranslation();
  const fields: FieldItem[] = [
    {
      key: 'levelFields',
      label: t('props.hierarchy.levelFields', { defaultValue: 'Level columns (comma list, 2–4)' }),
      placeholder: 'country,category,product',
      hint: t('props.hierarchy.levelFieldsHint', {
        defaultValue:
          'From the top level down, e.g. country, store, product. Each value of a level becomes one segment; at most 24 per branch, the rest is "Other".'
      })
    },
    {
      kind: 'row',
      items: [
        {
          key: 'valueField',
          label: t('props.common.valueField', { defaultValue: 'Value field' }),
          placeholder: 'revenue',
          hint: t('props.hierarchy.valueFieldHint', { defaultValue: 'Summed per path; empty = count of rows.' })
        },
        formatField(t)
      ]
    },
    {
      key: 'chartHeight',
      kind: 'number',
      label: t('props.hierarchy.chartHeight', { defaultValue: 'Drawing height' }),
      unit: 'px',
      min: 80,
      placeholder: '280',
      hint: t('props.hierarchy.chartHeightHint', {
        defaultValue: 'Used when the tile has no fixed height; a tile with a fixed height is filled.'
      })
    },
    chartQueryNote(t)
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type={type}
      icon={<Network />}
      fields={fields}
      summary={v =>
        [
          String(v.levelFields || '')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean)
            .join(' › '),
          v.valueField
        ]
          .filter(Boolean)
          .join(' · ')
      }
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          rowLimitHint: t('props.hierarchy.rowLimitHint', { defaultValue: 'One row per path is enough (GROUP BY the level columns).' })
        }
      }}
    >
      <VizInteractionSection
        panel={panel}
        type={type}
        colors
        clickHint={t('props.hierarchy.clickHint', {
          defaultValue:
            'A branch click opens the branch; a leaf click (or the button next to the path) sends the point: x = first level, groups = the deeper levels.'
        })}
      />
    </FieldMappingPanel>
  );
};
