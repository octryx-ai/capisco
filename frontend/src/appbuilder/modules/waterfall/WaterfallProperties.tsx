import React from 'react';
import { useTranslation } from 'react-i18next';
import { BarChart3 } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { FieldItem, FieldMappingPanel, specSummary } from '../../components/props';

/** Waterfall: one bar per step (+/-), optional total rows. */
export const WaterfallProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { t } = useTranslation();
  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'labelField',
          label: t('props.treemap.labelField', { defaultValue: 'Caption field' }),
          placeholder: t('props.waterfall.labelPlaceholder', { defaultValue: 'e.g. step' })
        },
        {
          key: 'valueField',
          label: t('props.waterfall.valueField', { defaultValue: 'Value field (+/-)' }),
          placeholder: t('props.common.egValue', { defaultValue: 'e.g. value' })
        }
      ]
    },
    {
      key: 'isTotalField',
      label: t('props.waterfall.totalField', { defaultValue: 'Total field (optional)' }),
      placeholder: t('props.waterfall.totalFieldPlaceholder', { defaultValue: 'e.g. isTotal' }),
      hint: t('props.waterfall.totalFieldHint', {
        defaultValue: 'A truthy value means a total bar from zero (coloured neutrally); without a row value the running total applies.'
      })
    }
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="waterfall"
      icon={<BarChart3 />}
      fields={fields}
      summary={props => specSummary(fields, props, { keys: ['labelField', 'valueField', 'isTotalField'] })}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          sqlHint: t('props.waterfall.queryHint', { defaultValue: 'One row per step in the wanted order (do not forget ORDER BY).' }),
          rowLimitHint: t('props.waterfall.rowLimitHint', { defaultValue: 'Above the limit only the first rows are drawn and this is pointed out.' })
        }
      }}
    />
  );
};

export default WaterfallProperties;
