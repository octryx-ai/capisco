import React from 'react';
import { useTranslation } from 'react-i18next';
import { BoxSelect } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { FieldItem, FieldMappingPanel, specSummary } from '../../components/props';

/** Box plot: raw values, optionally per group - quartiles are computed in the widget. */
export const BoxplotProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { t } = useTranslation();
  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'valueField',
          label: t('props.common.valueFieldNumeric', { defaultValue: 'Value field (numeric)' }),
          placeholder: t('props.boxplot.valuePlaceholder', { defaultValue: 'e.g. duration' })
        },
        {
          key: 'groupField',
          label: t('props.common.groupFieldOptional', { defaultValue: 'Group field (optional)' }),
          placeholder: t('props.common.egChannel', { defaultValue: 'e.g. channel' })
        }
      ]
    }
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="boxplot"
      icon={<BoxSelect />}
      fields={fields}
      summary={props => specSummary(fields, props, { keys: ['valueField', 'groupField'] })}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          sqlHint: t('props.boxplot.queryHint', { defaultValue: 'Raw data, no pre-aggregated measures - the widget computes the quartiles itself.' }),
          rowLimit: t('props.common.rowLimitQuery', { defaultValue: 'Row limit of the query' })
        }
      }}
    />
  );
};

export default BoxplotProperties;
