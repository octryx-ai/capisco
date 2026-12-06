import React from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutDashboard } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { FieldItem, FieldMappingPanel, specSummary } from '../../components/props';
import { chartHeightField } from '../vizkit/fields';
import { paletteField } from '../vizkit/paletteField';
import { colorMapField } from '../vizkit/colorMapField';

/** Treemap: one tile per row, sized by value, optionally grouped up to three levels and coloured by a value. */
export const TreemapProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { t } = useTranslation();
  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'labelField',
          label: t('props.treemap.labelField', { defaultValue: 'Caption field' }),
          placeholder: t('props.common.egName', { defaultValue: 'e.g. name' })
        },
        {
          key: 'valueField',
          label: t('props.treemap.valueField', { defaultValue: 'Value field (numeric, > 0)' }),
          placeholder: t('props.common.egValue', { defaultValue: 'e.g. value' })
        }
      ]
    },
    {
      key: 'groupField',
      label: t('props.treemap.groupField', { defaultValue: 'Group fields (optional, up to three levels)' }),
      placeholder: t('props.treemap.groupFieldPlaceholder', { defaultValue: 'e.g. region,category' }),
      hint: t('props.treemap.groupFieldHint', {
        defaultValue:
          'Comma list, outermost first. The top level gets categorical colours (max. 8, the rest as "Other"). Without a group: one hue, sequential by value.'
      })
    },
    {
      key: 'colorField',
      label: t('props.treemap.colorField', { defaultValue: 'Colour by value (numeric field, optional)' }),
      placeholder: t('props.treemap.colorFieldPlaceholder', { defaultValue: 'e.g. margin' }),
      hint: t('props.treemap.colorFieldHint', {
        defaultValue: 'Colours the tiles on a sequential scale from the smallest to the largest value instead of by group; the area stays the value field.'
      })
    },
    chartHeightField(t),
    paletteField(t),
    colorMapField(t, 'groupField')
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="treemap"
      icon={<LayoutDashboard />}
      fields={fields}
      summary={props => specSummary(fields, props, { keys: ['labelField', 'valueField', 'groupField', 'colorField'] })}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          rowLimit: t('props.treemap.tileLimit', { defaultValue: 'Tile limit' }),
          rowLimitHint: t('props.treemap.tileLimitHint', {
            defaultValue: 'Above the limit the highest-value tiles are kept; this is pointed out in the widget.'
          })
        }
      }}
    />
  );
};

export default TreemapProperties;
