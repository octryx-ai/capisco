import React from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutDashboard } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { FieldItem, FieldMappingPanel, specSummary } from '../../components/props';

/** Treemap: one tile per row, sized by value, optionally grouped one level. */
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
      label: t('props.treemap.groupField', { defaultValue: 'Group field (optional, one hierarchy level)' }),
      placeholder: t('props.common.egCategory', { defaultValue: 'e.g. category' }),
      hint: t('props.treemap.groupFieldHint', {
        defaultValue: 'With a group: categorical colours per group (max. 8, the rest as "Other"). Without a group: one hue, sequential by value.'
      })
    }
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="treemap"
      icon={<LayoutDashboard />}
      fields={fields}
      summary={props => specSummary(fields, props, { keys: ['labelField', 'valueField', 'groupField'] })}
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
