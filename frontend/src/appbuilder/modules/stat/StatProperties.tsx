import React from 'react';
import { Database, MousePointerClick, Palette, TrendingUp, Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { usePageQueryNames } from '../../hooks/usePageData';
import { BindingInput } from '../../components/common/BindingInput';
import { WidgetEditorButton } from '../../components/widgeteditor/WidgetEditorButton';
import { NumberFormatField } from '../../components/widgeteditor/display/NumberFormatField';
import { choiceOf, formatTextOf } from '../../viz/numberChoice';
import {
  ColorField,
  displayText,
  translationHint,
  IconField,
  PropField,
  PropRow,
  PropSection,
  PropTitleSlot,
  SegmentedControl,
  ToggleField
} from '../../components/props';

type Align = 'left' | 'center' | 'right';
const AGGREGATES = ['first', 'sum', 'avg', 'count', 'countTrue', 'countFalse', 'min', 'max'] as const;

/** KPI tile: label and value, where the value comes from, trend, look, click. */
export const StatProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const queryNames = usePageQueryNames();
  const props = component.properties || {};
  const updateProperty = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const text = (key: string, fallback = '') => String(props[key] ?? fallback);
  const aggregateLabel: Record<(typeof AGGREGATES)[number], string> = {
    first: t('props.common.aggFirstRow', { defaultValue: 'First row' }),
    sum: t('props.common.aggSum', { defaultValue: 'Sum' }),
    avg: t('props.common.aggAvg', { defaultValue: 'Mean' }),
    count: t('props.common.aggCount', { defaultValue: 'Count' }),
    countTrue: t('props.common.aggCountTrue', { defaultValue: 'Count yes' }),
    countFalse: t('props.common.aggCountFalse', { defaultValue: 'Count no' }),
    min: t('props.common.aggMin', { defaultValue: 'Minimum' }),
    max: t('props.common.aggMax', { defaultValue: 'Maximum' })
  };
  const alignLabel: Record<Align, string> = {
    left: t('props.common.alignLeft', { defaultValue: 'Left' }),
    center: t('props.common.alignCenter', { defaultValue: 'Centre' }),
    right: t('props.common.alignRight', { defaultValue: 'Right' })
  };
  const align: Align = props.align === 'center' || props.align === 'right' ? props.align : 'left';
  const agg = (props.agg || 'first') as (typeof AGGREGATES)[number];
  const density = props.density === 'compact' ? 'compact' : 'standard';
  const valueSize = props.valueSize === 'sm' || props.valueSize === 'md' || props.valueSize === 'lg' || props.valueSize === 'custom' ? props.valueSize : '';
  const sizeLabel: Record<string, string> = {
    sm: t('props.common.optSmall', { defaultValue: 'Small' }),
    md: t('props.common.optMedium', { defaultValue: 'Medium' }),
    lg: t('props.common.optLarge', { defaultValue: 'Large' }),
    custom: t('props.contentViewTable.custom', { defaultValue: 'Custom' })
  };
  const sizeSummary = valueSize === 'custom' && Number(props.fontSizePx) > 0 ? `${props.fontSizePx} px` : valueSize ? sizeLabel[valueSize] : '';

  const dataSummary = props.queryName
    ? [props.queryName, props.valueField, aggregateLabel[agg] || agg].filter(Boolean).join(' · ')
    : t('props.stat.summaryStatic', { defaultValue: 'Fixed value' });
  const trendSummary = props.trendField
    ? t('props.stat.summaryTrendField', { defaultValue: 'From field {{field}}', field: props.trendField })
    : props.trend
      ? `${props.trend}${text('trendSuffix', '%')}`
      : t('props.panel.none', { defaultValue: 'None' });
  const clickSummary = props.clickEvent
    ? [props.clickEvent, props.clickAction].filter(Boolean).join(' · ')
    : t('props.stat.summaryNotClickable', { defaultValue: 'Not clickable' });

  return (
    <>
      <PropSection
        id="stat.content"
        defaultOpen
        icon={<Type />}
        title={t('props.panel.content', { defaultValue: 'Content' })}
        summary={[displayText(props.label, t), props.value, props.unit].filter(Boolean).join(' · ')}
      >
        <PropField
          label={t('props.common.labelWithTKey', { defaultValue: 'Label ("t:key" for i18n)' })}
          hint={translationHint(props.label, t) || undefined}
        >
          <BindingInput value={text('label')} onChange={next => updateProperty('label', next)} />
        </PropField>
        <ToggleField
          label={t('props.stat.uppercaseLabel', { defaultValue: 'Label in capitals' })}
          checked={String(props.uppercaseLabel ?? 'true') !== 'false'}
          onChange={checked => updateProperty('uppercaseLabel', checked ? 'true' : 'false')}
        />
        <PropField label={t('props.common.subtitleOptional', { defaultValue: 'Subtitle (optional)' })}>
          <input
            type="text"
            value={text('description')}
            placeholder={t('props.bignumber.subtitlePlaceholder', { defaultValue: 'e.g. current month' })}
            onChange={event => updateProperty('description', event.target.value)}
          />
        </PropField>
        <PropField
          label={t('props.stat.valueLabel', { defaultValue: 'Value' })}
          hint={t('props.stat.valueHint', {
            defaultValue: 'Placeholders allowed: {{field}}, {{param}}, {{binding}}',
            field: '${field}',
            param: '${param.x}',
            binding: '{{queries.x.data}}',
            interpolation: { escapeValue: false }
          })}
        >
          <BindingInput value={text('value')} onChange={next => updateProperty('value', next)} />
        </PropField>
        <PropRow cols={2}>
          <PropField label={t('props.common.unit', { defaultValue: 'Unit' })}>
            <input
              type="text"
              value={text('unit')}
              placeholder={t('props.stat.unitPlaceholder', { defaultValue: 'EUR, %, ms' })}
              onChange={event => updateProperty('unit', event.target.value)}
            />
          </PropField>
          <PropField label={t('props.stat.decimals', { defaultValue: 'Decimals' })}>
            <input
              type="number"
              value={props.decimals ?? ''}
              placeholder={t('props.stat.emptyPlaceholder', { defaultValue: 'empty' })}
              onChange={event => updateProperty('decimals', event.target.value)}
            />
          </PropField>
        </PropRow>
        <NumberFormatField idPrefix={`stat-${component.id}-num`} value={choiceOf(props.format)} onChange={c => updateProperty('format', formatTextOf(c))} />
        <PropTitleSlot />
      </PropSection>

      <PropSection id="stat.data" icon={<Database />} title={t('props.panel.data', { defaultValue: 'Data' })} summary={dataSummary}>
        <WidgetEditorButton component={component} containerId={containerId} onUpdateComponent={onUpdateComponent} />
        <PropField
          label={t('props.common.pageQueryOptional', { defaultValue: 'Page query (optional)' })}
          hint={t('props.common.pageQueryHint', { defaultValue: 'Queries are maintained in the page settings.' })}
        >
          <select value={text('queryName')} onChange={event => updateProperty('queryName', event.target.value)}>
            <option value="">{t('props.common.optionNone', { defaultValue: '-- none --' })}</option>
            {queryNames.map(name => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </PropField>
        <PropRow cols={2}>
          <PropField label={t('props.common.valueFieldOfQuery', { defaultValue: 'Value field of the query' })}>
            <input type="text" value={text('valueField')} onChange={event => updateProperty('valueField', event.target.value)} />
          </PropField>
          <PropField label={t('props.common.aggregate', { defaultValue: 'Aggregate' })}>
            <select value={agg} onChange={event => updateProperty('agg', event.target.value)}>
              {AGGREGATES.map(value => (
                <option key={value} value={value}>
                  {aggregateLabel[value]}
                </option>
              ))}
            </select>
          </PropField>
        </PropRow>
      </PropSection>

      <PropSection id="stat.trend" icon={<TrendingUp />} title={t('props.stat.sectionTrend', { defaultValue: 'Trend' })} summary={trendSummary}>
        <PropRow cols={3}>
          <PropField label={t('props.stat.trend', { defaultValue: 'Trend (number, +/-)' })}>
            <input type="text" value={text('trend')} placeholder="-4.2" onChange={event => updateProperty('trend', event.target.value)} />
          </PropField>
          <PropField label={t('props.stat.trendField', { defaultValue: 'Trend field of the query' })}>
            <input type="text" value={text('trendField')} onChange={event => updateProperty('trendField', event.target.value)} />
          </PropField>
          <PropField label={t('props.common.suffix', { defaultValue: 'Suffix' })}>
            <input type="text" value={props.trendSuffix ?? ''} placeholder="%" onChange={event => updateProperty('trendSuffix', event.target.value)} />
          </PropField>
        </PropRow>
        <ToggleField
          label={t('props.stat.invertTrendColor', { defaultValue: 'Invert trend colour (rising = red)' })}
          checked={String(props.invertTrendColor ?? 'false') === 'true'}
          onChange={checked => updateProperty('invertTrendColor', checked ? 'true' : 'false')}
        />
        <PropRow cols={2}>
          <PropField label={t('props.bignumber.historyField', { defaultValue: 'History field (sparkline)' })}>
            <input
              type="text"
              value={text('historyField')}
              placeholder={t('props.common.egTotal', { defaultValue: 'e.g. total' })}
              onChange={event => updateProperty('historyField', event.target.value)}
            />
          </PropField>
          <PropField label={t('props.common.timeField', { defaultValue: 'Time field' })}>
            <input
              type="text"
              value={text('timeField')}
              placeholder={t('props.common.egDay', { defaultValue: 'e.g. day' })}
              onChange={event => updateProperty('timeField', event.target.value)}
            />
          </PropField>
        </PropRow>
        <ToggleField
          label={t('props.bignumber.showHistory', { defaultValue: 'Show history' })}
          checked={String(props.showSparkline ?? 'true') !== 'false'}
          onChange={checked => updateProperty('showSparkline', checked ? 'true' : 'false')}
        />
      </PropSection>

      <PropSection
        id="stat.appearance"
        icon={<Palette />}
        title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
        summary={[alignLabel[align], density === 'compact' ? t('props.record.densityCompact', { defaultValue: 'Compact' }) : '', sizeSummary, props.icon]
          .filter(Boolean)
          .join(' · ')}
      >
        <IconField
          label={t('props.common.iconLucideOrFa', { defaultValue: 'Icon (Lucide or FontAwesome)' })}
          value={text('icon')}
          onChange={icon => updateProperty('icon', icon)}
        />
        <PropRow cols={2}>
          <ColorField
            label={t('props.common.iconColor', { defaultValue: 'Icon colour' })}
            value={text('iconColor')}
            fallback="#2f5ba8"
            onChange={colour => updateProperty('iconColor', colour)}
          />
          <ColorField
            label={t('props.stat.valueColor', { defaultValue: 'Value colour' })}
            value={text('valueColor')}
            fallback="#16181d"
            onChange={colour => updateProperty('valueColor', colour)}
          />
        </PropRow>
        <SegmentedControl
          label={t('props.common.alignment', { defaultValue: 'Alignment' })}
          value={align}
          onChange={next => updateProperty('align', next)}
          options={(['left', 'center', 'right'] as const).map(value => ({ value, label: alignLabel[value] }))}
        />
        <SegmentedControl
          label={t('workbench.density', { defaultValue: 'Density' })}
          value={density}
          onChange={next => updateProperty('density', next)}
          options={[
            { value: 'standard', label: t('props.record.densityStandard', { defaultValue: 'Standard' }) },
            { value: 'compact', label: t('props.record.densityCompact', { defaultValue: 'Compact' }) }
          ]}
        />
        <SegmentedControl
          label={t('props.common.fontSize', { defaultValue: 'Font size' })}
          value={valueSize}
          onChange={next => updateProperty('valueSize', next)}
          options={[
            { value: '', label: t('props.common.auto', { defaultValue: 'Auto' }) },
            { value: 'sm', label: sizeLabel.sm },
            { value: 'md', label: sizeLabel.md },
            { value: 'lg', label: sizeLabel.lg },
            { value: 'custom', label: sizeLabel.custom }
          ]}
        />
        {valueSize === 'custom' && (
          <PropField label={t('profiles.detail.fontSize', { defaultValue: 'Font size (px)' })} unit="px">
            <input
              type="number"
              min={10}
              max={72}
              placeholder="24"
              value={props.fontSizePx ?? ''}
              onChange={event => updateProperty('fontSizePx', event.target.value)}
            />
          </PropField>
        )}
      </PropSection>

      <PropSection id="stat.click" icon={<MousePointerClick />} title={t('props.stat.sectionClick', { defaultValue: 'Click' })} summary={clickSummary}>
        <PropField label={t('props.stat.clickEvent', { defaultValue: 'Click event (empty = not clickable)' })}>
          <input
            type="text"
            value={props.clickEvent ?? ''}
            placeholder="appbuilder-stat-click"
            onChange={event => updateProperty('clickEvent', event.target.value)}
          />
        </PropField>
        <PropField label={t('props.stat.clickAction', { defaultValue: 'Action in the event detail' })}>
          <input type="text" value={text('clickAction')} onChange={event => updateProperty('clickAction', event.target.value)} />
        </PropField>
      </PropSection>
    </>
  );
};
