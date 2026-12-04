import React from 'react';
import { useTranslation } from 'react-i18next';
import { CaseSensitive } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { FieldItem, FieldMappingPanel, specSummary } from '../../components/props';

/** Word cloud: terms from a text field, weighted by sum or frequency. */
export const WordcloudProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { t } = useTranslation();
  const fields: FieldItem[] = [
    {
      key: 'textField',
      label: t('props.wordcloud.textField', { defaultValue: 'Text field' }),
      placeholder: t('props.wordcloud.textFieldPlaceholder', { defaultValue: 'e.g. term' }),
      hint: t('props.wordcloud.textFieldHint', { defaultValue: 'Identical texts are folded together; empty texts are skipped.' })
    },
    {
      key: 'weightField',
      label: t('props.wordcloud.weightField', { defaultValue: 'Weight field (optional)' }),
      placeholder: t('props.wordcloud.weightFieldPlaceholder', { defaultValue: 'e.g. weight' }),
      hint: t('props.wordcloud.weightFieldHint', {
        defaultValue: 'With a weight field the sum per term counts, without it the frequency. Font size follows the square root of the weight.'
      })
    },
    { key: 'maxWords', label: t('props.wordcloud.maxWords', { defaultValue: 'Max. terms' }), placeholder: '60' }
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="wordcloud"
      icon={<CaseSensitive />}
      fields={fields}
      summary={props => specSummary(fields, props, { keys: ['textField', 'weightField'] })}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          rowLimit: t('props.common.rowLimitQuery', { defaultValue: 'Row limit of the query' }),
          rowLimitPlaceholder: '20000',
          rowLimitHint: t('props.wordcloud.rowLimitHint', {
            defaultValue: 'Above the limit the heaviest terms are kept; the notice names the capping, the table shows all of them.'
          })
        }
      }}
    />
  );
};

export default WordcloudProperties;
