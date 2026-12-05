import React from 'react';
import { useTranslation } from 'react-i18next';
import { Orbit } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { FieldItem, FieldMappingPanel, flowSummary } from '../../components/props';
import { chartHeightField } from '../vizkit/fields';

/** Chord diagram: one edge per row (source, target, value). */
export const ChordProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { t } = useTranslation();
  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'sourceField',
          label: t('props.common.sourceField', { defaultValue: 'Source field' }),
          placeholder: t('props.chord.sourcePlaceholder', { defaultValue: 'e.g. from' })
        },
        {
          key: 'targetField',
          label: t('props.common.targetField', { defaultValue: 'Target field' }),
          placeholder: t('props.chord.targetPlaceholder', { defaultValue: 'e.g. to' })
        }
      ]
    },
    {
      key: 'valueField',
      label: t('props.common.valueField', { defaultValue: 'Value field' }),
      placeholder: t('props.common.egAmount', { defaultValue: 'e.g. amount' }),
      hint: t('props.chord.valueFieldHint', { defaultValue: 'Numeric edge value; it carries the width of the ribbons and the arc length of the segments.' })
    },
    chartHeightField(t)
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="chord"
      icon={<Orbit />}
      fields={fields}
      summary={flowSummary}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          sqlHint: t('props.chord.queryHint', { defaultValue: 'One edge per row: source, target and value. Edges between the same nodes are aggregated.' }),
          rowLimit: t('props.common.rowLimitQuery', { defaultValue: 'Row limit of the query' }),
          rowLimitHint: t('props.chord.rowLimitHint', { defaultValue: 'Above the limit only the first rows are evaluated; the notice names the capping.' })
        }
      }}
    />
  );
};

export default ChordProperties;
