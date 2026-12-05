import React from 'react';
import { useTranslation } from 'react-i18next';
import { Hash, SlidersHorizontal, TrendingUp } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { FormatProfilePicker } from '../../components/common/FormatProfilePicker';
import { inheritFormat } from '../../utils/formatProfiles';
import { usePagePresentation } from '../../utils/usePagePresentation';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { aggregationOptions, bindingItem, numberFormatOptions } from '../../components/props/fields/specs/analyticsA';
import { uiLocale } from '../../../utils/intlLocale';

const FORMAT_KEYS = ['format', 'decimals', 'numberLocale'];

/** Big number: the value (field, aggregate or fixed), how it is formatted, and its comparison and history. */
export const BigNumberProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const resolved = inheritFormat(props, usePagePresentation().formatProfiles || {});
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const card = { component, containerId, onUpdateComponent };
  const aggs = aggregationOptions(t, ['first', 'sum', 'avg', 'count', 'countTrue', 'countFalse', 'min', 'max']);
  const formats = numberFormatOptions(t, ['number', 'compact', 'integer', 'decimal', 'percent']);

  const value: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'valueField',
          label: t('props.common.valueField', { defaultValue: 'Value field' }),
          placeholder: t('props.common.egTotal', { defaultValue: 'e.g. total' })
        },
        { kind: 'select', key: 'agg', label: t('props.common.aggregate', { defaultValue: 'Aggregate' }), options: aggs, fallback: 'first' }
      ]
    },
    bindingItem(
      {
        key: 'value',
        label: t('props.bignumber.fixedValue', { defaultValue: 'Fixed value (when no field is set)' }),
        placeholder: t('props.bignumber.fixedValuePlaceholder', { defaultValue: 'e.g. 1284' })
      },
      set
    )
  ];
  const sizes = [
    { value: 'sm', label: t('props.common.optSmall', { defaultValue: 'Small' }) },
    { value: 'md', label: t('props.common.optMedium', { defaultValue: 'Medium' }) },
    { value: 'lg', label: t('props.common.optLarge', { defaultValue: 'Large' }) },
    { value: 'custom', label: t('props.contentViewTable.custom', { defaultValue: 'Custom' }) }
  ];
  const display: FieldItem[] = [
    bindingItem(
      {
        key: 'label',
        label: t('props.common.caption', { defaultValue: 'Caption' }),
        placeholder: t('props.bignumber.captionPlaceholder', { defaultValue: 'e.g. orders' })
      },
      set
    ),
    bindingItem(
      {
        key: 'description',
        label: t('props.common.subtitleOptional', { defaultValue: 'Subtitle (optional)' }),
        placeholder: t('props.bignumber.subtitlePlaceholder', { defaultValue: 'e.g. current month' })
      },
      set
    ),
    { kind: 'segmented', key: 'valueSize', label: t('props.common.fontSize', { defaultValue: 'Font size' }), options: sizes, fallback: 'md' },
    { key: 'fontSizePx', when: v => v.valueSize === 'custom', label: t('profiles.detail.fontSize', { defaultValue: 'Font size (px)' }), placeholder: '32' },
    {
      kind: 'custom',
      render: v => (
        <FormatProfilePicker
          value={v.formatProfileId || ''}
          onChange={id => set('formatProfileId', id)}
          overrides={FORMAT_KEYS.filter(key => Object.prototype.hasOwnProperty.call(v, key))}
          onReset={() => {
            const next = { ...v };
            FORMAT_KEYS.forEach(key => delete next[key]);
            onUpdateComponent(component.id, containerId, { properties: next });
          }}
        />
      )
    },
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'format',
          label: t('props.common.format', { defaultValue: 'Format' }),
          options: formats,
          fallback: resolved.format || 'compact'
        },
        { key: 'decimals', label: t('props.common.decimals', { defaultValue: 'Decimal places' }), placeholder: '1' }
      ]
    },
    {
      kind: 'row',
      items: [
        { key: 'numberLocale', label: t('profiles.numberLocale', { defaultValue: 'Number locale' }), placeholder: resolved.numberLocale || uiLocale() },
        { key: 'unit', label: t('props.common.unit', { defaultValue: 'Unit' }), placeholder: t('props.common.unitPlaceholder', { defaultValue: 'e.g. EUR' }) }
      ]
    }
  ];
  const trend: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'compareField',
          label: t('props.bignumber.compareField', { defaultValue: 'Comparison field (optional)' }),
          placeholder: t('props.bignumber.compareFieldPlaceholder', { defaultValue: 'e.g. total_prev' })
        },
        bindingItem(
          {
            key: 'compareLabel',
            label: t('props.bignumber.deltaText', { defaultValue: 'Text beside the delta' }),
            placeholder: t('props.bignumber.deltaTextPlaceholder', { defaultValue: 'vs. previous period' })
          },
          set
        )
      ]
    },
    {
      kind: 'note',
      text: t('props.bignumber.deltaHint', { defaultValue: 'Without a comparison field the second-to-last history point serves as the previous period.' })
    },
    {
      kind: 'row',
      items: [
        {
          key: 'trendField',
          label: t('props.bignumber.historyField', { defaultValue: 'History field (sparkline)' }),
          placeholder: t('props.common.egTotal', { defaultValue: 'e.g. total' })
        },
        {
          key: 'timeField',
          label: t('props.common.timeField', { defaultValue: 'Time field' }),
          placeholder: t('props.common.egDay', { defaultValue: 'e.g. day' })
        }
      ]
    },
    { kind: 'toggle', key: 'showSparkline', defaultOn: true, label: t('props.bignumber.showHistory', { defaultValue: 'Show history' }) },
    { kind: 'toggle', key: 'invertDelta', label: t('props.bignumber.riseIsBad', { defaultValue: 'A rise is bad' }) },
    {
      kind: 'toggle',
      key: 'showAbsoluteDelta',
      defaultOn: true,
      label: t('props.bignumber.showAbsoluteDelta', { defaultValue: 'Show the absolute change next to the %' })
    }
  ];

  const aggLabel = aggs.find(a => a.value === (props.agg || 'first'))?.label;
  const formatLabel = formats.find(f => f.value === (props.format || resolved.format || 'compact'))?.label;
  const sizeLabel =
    props.valueSize === 'custom' && Number(props.fontSizePx) > 0 ? `${props.fontSizePx} px` : sizes.find(s => s.value === props.valueSize)?.label;
  return (
    <>
      <DataSourceSection
        id="bignumber.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          rowLimit: t('props.common.limit', { defaultValue: 'Limit' }),
          selectionSource: t('props.common.selectionFromWindow', { defaultValue: 'Selection from (window variable)' }),
          sql: t('props.common.sqlQueryParams', { defaultValue: 'SQL query (with ${param.x}/${field} placeholders)' })
        }}
      />
      <SpecSection
        {...card}
        id="bignumber.fields"
        defaultOpen
        titleSlot
        icon={<Hash />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={value}
        summary={v => (v.valueField ? `${aggLabel} · ${v.valueField}` : v.value ? String(v.value) : '')}
      />
      <SpecSection
        {...card}
        id="bignumber.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        summary={v => [v.label, formatLabel, sizeLabel, v.unit].filter(Boolean).join(' · ')}
      />
      <SpecSection
        {...card}
        id="bignumber.trend"
        icon={<TrendingUp />}
        title={t('props.bignumber.sectionTrend', { defaultValue: 'Comparison & history' })}
        items={trend}
        summary={v =>
          [v.compareField, v.trendField, v.showSparkline !== 'false' ? t('props.bignumber.showHistory', { defaultValue: 'Show history' }) : '']
            .filter(Boolean)
            .join(' · ') || t('props.panel.none', { defaultValue: 'None' })
        }
      />
    </>
  );
};

export default BigNumberProperties;
