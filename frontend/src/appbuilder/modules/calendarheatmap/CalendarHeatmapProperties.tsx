import React from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { FieldMappingPanel } from '../../components/props';
import type { FieldItem } from '../../components/props';
import { VizInteractionSection } from '../vizkit';
import { aggField, chartQueryNote, formatField } from '../vizkit/fields';
import { paletteField } from '../vizkit/paletteField';

/** Calendar heatmap: the day column, the value and how several rows of a day fold. */
export const CalendarHeatmapProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { t } = useTranslation();
  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        { key: 'dateField', label: t('props.calendar.dateField', { defaultValue: 'Date column' }), placeholder: 'day' },
        { key: 'valueField', label: t('props.common.valueField', { defaultValue: 'Value field' }), placeholder: 'orders' }
      ]
    },
    { kind: 'row', items: [aggField(t), formatField(t)] },
    {
      key: 'colorSteps',
      label: t('props.calendar.colorSteps', { defaultValue: 'Colour classes' }),
      placeholder: '5',
      hint: t('props.calendar.colorStepsHint', {
        defaultValue: '3 to 9 classes of equal width from 0 (or the smallest negative value) to the largest value; the legend names them.'
      })
    },
    chartQueryNote(t),
    paletteField(t)
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="calendarheatmap"
      icon={<CalendarDays />}
      fields={fields}
      summary={v => [v.dateField, v.valueField].filter(Boolean).join(' · ')}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          rowLimitHint: t('props.calendar.rowLimitHint', { defaultValue: 'One row per day is enough; a year is 366 rows.' })
        }
      }}
    >
      <VizInteractionSection
        panel={panel}
        type="calendarheatmap"
        clickHint={t('props.calendar.clickHint', { defaultValue: 'A click on a day sends that day as x (the drill shows the rows of the day).' })}
      />
    </FieldMappingPanel>
  );
};

export default CalendarHeatmapProperties;
