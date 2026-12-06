import React from 'react';
import { useTranslation } from 'react-i18next';
import { GanttChart } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { FieldMappingPanel } from '../../components/props';
import type { FieldItem } from '../../components/props';
import { VizInteractionSection } from '../vizkit';
import { chartQueryNote } from '../vizkit/fields';
import { paletteField } from '../vizkit/paletteField';
import { colorMapField } from '../vizkit/colorMapField';

/** Gantt: row label, start and end, lane and colour columns. */
export const GanttProperties: React.FC<ComponentPropertiesProps> = (panel) => {
  const { t } = useTranslation();
  const fields: FieldItem[] = [
    { kind: 'row', items: [
      { key: 'labelField', label: t('props.gantt.labelField', { defaultValue: 'Row label column' }), placeholder: 'ticket_id' },
      { key: 'laneField', label: t('props.gantt.laneField', { defaultValue: 'Lane column (groups)' }), placeholder: 'team' }
    ] },
    { kind: 'row', items: [
      { key: 'startField', label: t('props.gantt.startField', { defaultValue: 'Start column' }), placeholder: 'opened_at' },
      { key: 'endField', label: t('props.gantt.endField', { defaultValue: 'End column' }), placeholder: 'deadline',
        hint: t('props.gantt.endFieldHint', { defaultValue: 'Empty end = open bar up to now.' }) }
    ] },
    { kind: 'row', items: [
      { key: 'colorField', label: t('props.gantt.colorField', { defaultValue: 'Colour column (optional)' }), placeholder: 'status',
        hint: t('props.gantt.colorFieldHint', { defaultValue: 'Empty: colour by lane.' }) },
      { key: 'maxRows', label: t('props.timeSeriesTable.maxRows', { defaultValue: 'Rows shown' }), placeholder: '200' }
    ] },
    { kind: 'toggle', key: 'showToday', defaultOn: true, label: t('props.gantt.showToday', { defaultValue: 'Line for now' }) },
    chartQueryNote(t),
    paletteField(t),
    colorMapField(t)
  ];
  return (
    <FieldMappingPanel panel={panel} type="gantt" icon={<GanttChart />} fields={fields}
      summary={v => [v.labelField, [v.startField, v.endField].filter(Boolean).join(' → '), v.laneField].filter(Boolean).join(' · ')}
      data={{ rowLimit: true, selectionSource: true, labels: {
        sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
        rowLimitHint: t('props.gantt.rowLimitHint', { defaultValue: 'One row per bar.' })
      } }}>
      <VizInteractionSection panel={panel} type="gantt" colors
        clickHint={t('props.gantt.clickHint', { defaultValue: 'A bar click sends the row label as x and the lane as group.' })} />
    </FieldMappingPanel>
  );
};

export default GanttProperties;
