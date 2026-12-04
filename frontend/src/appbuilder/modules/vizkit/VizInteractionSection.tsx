import React from 'react';
import { useTranslation } from 'react-i18next';
import { MousePointerClick } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { SpecSection } from '../../components/props';
import type { FieldItem } from '../../components/props';
import { pageCrossFilterOn } from '../../crossfilter/state';

/**
 * The panel card every chart of this family shares: click on a mark (drill,
 * cross filter, page parameter), export menu and - where marks carry a
 * category colour - colour by value. Texts are the chart widget's, the meaning
 * is the same.
 */
export const VizInteractionSection: React.FC<{ panel: ComponentPropertiesProps; type: string; colors?: boolean; clickHint?: string }> = ({
  panel,
  type,
  colors,
  clickHint
}) => {
  const { t } = useTranslation();
  const { component, containerId, onUpdateComponent } = panel;
  const clickOptions = [
    {
      value: '',
      label: pageCrossFilterOn()
        ? t('props.chart.pointClickPageDefault', { defaultValue: 'Page default: filter the page (cross-filter)' })
        : t('props.chart.pointClickNone', { defaultValue: 'Nothing' })
    },
    { value: 'drill', label: t('props.chart.pointClickDrill', { defaultValue: 'Show the rows behind it (drill)' }) },
    { value: 'select', label: t('props.chart.pointClickSelect', { defaultValue: 'Select it for the page (cross filter)' }) },
    { value: 'param', label: t('props.chart.pointClickParam', { defaultValue: 'Write the x value into a page parameter' }) },
    { value: 'crossfilter', label: t('props.chart.pointClickCrossfilter', { defaultValue: 'Filter the page (cross-filter; Alt+click shows the rows)' }) }
  ];
  const items: FieldItem[] = [
    {
      kind: 'select',
      key: 'pointClick',
      label: t('props.chart.pointClick', { defaultValue: 'Click on a point' }),
      fallback: '',
      options: clickOptions,
      hint: clickHint
    },
    { key: 'pointParam', when: v => v.pointClick === 'param', label: t('props.chart.pointParam', { defaultValue: 'Page parameter' }), placeholder: 'day' },
    { kind: 'toggle', key: 'exportMenu', defaultOn: true, label: t('props.chart.exportMenu', { defaultValue: 'Export menu (PNG, CSV, Excel)' }) },
    ...(colors
      ? [
          {
            kind: 'select',
            key: 'colorScheme',
            label: t('props.chart.colorScheme', { defaultValue: 'Colour per series' }),
            fallback: 'stable',
            options: [
              { value: 'stable', label: t('props.chart.colorSchemeStable', { defaultValue: 'By value, the same in every chart of the page' }) },
              { value: 'position', label: t('props.chart.colorSchemePosition', { defaultValue: 'By position (series 1 = colour 1)' }) }
            ]
          } as FieldItem
        ]
      : [])
  ];
  return (
    <SpecSection
      id={`${type}.interaction`}
      icon={<MousePointerClick />}
      title={t('props.visualization.interactionSection', { defaultValue: 'Click and export' })}
      items={items}
      component={component}
      containerId={containerId}
      onUpdateComponent={onUpdateComponent}
      summary={v =>
        [
          (clickOptions.find(o => o.value === (v.pointClick || '')) || clickOptions[0]).label,
          v.exportMenu === 'false' ? '' : t('props.visualization.exportOn', { defaultValue: 'Export' })
        ]
          .filter(Boolean)
          .join(' · ')
      }
    />
  );
};
