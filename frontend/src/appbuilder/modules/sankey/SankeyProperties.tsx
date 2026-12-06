import React from 'react';
import { useTranslation } from 'react-i18next';
import { GitFork } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { FieldItem, FieldMappingPanel, flowSummary } from '../../components/props';
import { chartHeightField } from '../vizkit/fields';
import { paletteField } from '../vizkit/paletteField';
import { colorMapField } from '../vizkit/colorMapField';

/** Sankey: an edge list (source, target, value) - nodes arise implicitly. */
export const SankeyProperties: React.FC<ComponentPropertiesProps> = panel => {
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
      label: t('props.sankey.valueField', { defaultValue: 'Value field (numeric, positive)' }),
      placeholder: t('props.common.egAmount', { defaultValue: 'e.g. amount' }),
      hint: t('props.sankey.valueFieldHint', { defaultValue: 'Identical edges are summed; rows without a positive value are skipped.' })
    },
    chartHeightField(t),
    paletteField(t),
    colorMapField(t)
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="sankey"
      icon={<GitFork />}
      fields={fields}
      summary={flowSummary}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          sqlHint: t('props.sankey.queryHint', { defaultValue: 'Edge list: one row per flow (source, target, value); nodes arise implicitly.' }),
          rowLimitHint: t('props.sankey.rowLimitHint', { defaultValue: 'Above the limit only the first rows are evaluated and this is pointed out.' })
        }
      }}
    />
  );
};

export default SankeyProperties;
