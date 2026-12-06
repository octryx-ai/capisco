import React from 'react';
import { useTranslation } from 'react-i18next';
import { Globe2 } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { FieldMappingPanel } from '../../components/props';
import type { FieldItem } from '../../components/props';
import { VizInteractionSection } from '../vizkit';
import { aggField, chartQueryNote, formatField } from '../vizkit/fields';
import { regionCountries } from './regions';
import { paletteField } from '../vizkit/paletteField';

const countryOptions = (lang: string) => {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([lang || 'en'], { type: 'region' });
  } catch {
    names = null;
  }
  return regionCountries()
    .map(code => ({ value: code, label: `${names?.of(code) || code} (${code})` }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
};

/** Choropleth: the country code column, the value and the map section. */
export const ChoroplethProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { t, i18n } = useTranslation();
  const regions = (v: Record<string, any>) => v.mapLevel === 'regions';
  const fields: FieldItem[] = [
    {
      kind: 'segmented',
      key: 'mapLevel',
      label: t('props.choropleth.mapLevel', { defaultValue: 'Areas' }),
      fallback: 'countries',
      options: [
        { value: 'countries', label: t('props.choropleth.levelCountries', { defaultValue: 'Countries' }) },
        { value: 'regions', label: t('props.choropleth.levelRegions', { defaultValue: 'Regions of a country' }) }
      ]
    },
    {
      kind: 'row',
      when: regions,
      items: [
        {
          key: 'regionField',
          label: t('props.choropleth.regionField', { defaultValue: 'Region column' }),
          placeholder: 'region',
          hint: t('props.choropleth.regionFieldHint', { defaultValue: 'ISO 3166-2 code (US-CA), its short form (CA) or the region name.' })
        },
        { key: 'valueField', label: t('props.common.valueField', { defaultValue: 'Value field' }), placeholder: 'orders' }
      ]
    },
    {
      kind: 'select',
      key: 'regionCountry',
      when: regions,
      label: t('props.choropleth.regionCountry', { defaultValue: 'Country' }),
      fallback: '',
      options: [
        { value: '', label: t('props.choropleth.regionCountryAuto', { defaultValue: 'From the codes (US-CA -> United States)' }) },
        ...countryOptions(i18n?.language || 'en')
      ],
      hint: t('props.choropleth.regionCountryHint', { defaultValue: 'Outlines: Natural Earth admin-1 (public domain), loaded only for this country.' })
    },
    {
      kind: 'row',
      when: v => !regions(v),
      items: [
        {
          key: 'countryField',
          label: t('props.choropleth.countryField', { defaultValue: 'Country column' }),
          placeholder: 'country',
          hint: t('props.choropleth.countryFieldHint', { defaultValue: 'ISO 3166 code: two letters (DE), three letters (DEU) or the number (276).' })
        },
        { key: 'valueField', label: t('props.common.valueField', { defaultValue: 'Value field' }), placeholder: 'orders' }
      ]
    },
    { kind: 'row', items: [aggField(t), formatField(t)] },
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'region',
          when: v => !regions(v),
          label: t('props.choropleth.region', { defaultValue: 'Map section' }),
          fallback: 'world',
          options: [
            { value: 'world', label: t('props.choropleth.regionWorld', { defaultValue: 'World' }) },
            { value: 'europe', label: t('props.choropleth.regionEurope', { defaultValue: 'Europe' }) },
            { value: 'data', label: t('props.choropleth.regionData', { defaultValue: 'Countries with values' }) }
          ]
        },
        { key: 'colorSteps', label: t('props.calendar.colorSteps', { defaultValue: 'Colour classes' }), placeholder: '5' }
      ]
    },
    chartQueryNote(t),
    paletteField(t)
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="choropleth"
      icon={<Globe2 />}
      fields={fields}
      summary={v => [regions(v) ? [v.regionField, v.regionCountry].filter(Boolean).join(' @ ') : v.countryField, v.valueField].filter(Boolean).join(' · ')}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          rowLimitHint: t('props.choropleth.rowLimitHint', { defaultValue: 'One row per country is enough (GROUP BY the country).' })
        }
      }}
    >
      <VizInteractionSection
        panel={panel}
        type="choropleth"
        clickHint={t('props.choropleth.clickHint', { defaultValue: 'A click on a country with a value sends its code as x.' })}
      />
    </FieldMappingPanel>
  );
};

export default ChoroplethProperties;
