import React from 'react';
import { useTranslation } from 'react-i18next';
import { Spline } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { FieldItem, FieldMappingPanel, specSummary } from '../../components/props';
import { paletteField } from '../vizkit/paletteField';
import { colorMapField } from '../vizkit/colorMapField';

/** Parallel coordinates: one polyline per row across the value-field axes. */
export const ParcoordsProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { t } = useTranslation();
  const fields: FieldItem[] = [
    {
      key: 'valueFields',
      label: t('props.parcoords.valueFields', { defaultValue: 'Value fields (comma list, order = axes)' }),
      placeholder: t('props.parcoords.valueFieldsPlaceholder', { defaultValue: 'e.g. value,amount,age_days,count' }),
      hint: t('props.parcoords.valueFieldsHint', { defaultValue: 'Numeric columns as vertical axes; every axis normalises on its own min/max bounds.' })
    },
    {
      key: 'colorField',
      label: t('props.parcoords.colorField', { defaultValue: 'Colour field (optional)' }),
      placeholder: t('props.common.egGroup', { defaultValue: 'e.g. group' }),
      hint: t('props.parcoords.colorFieldHint', {
        defaultValue: 'Categorical colour slots (max. 8, the rest "Other"). Leave empty for a single hue at low opacity.'
      })
    },
    paletteField(t),
    colorMapField(t, 'colorField')
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="parcoords"
      icon={<Spline />}
      fields={fields}
      summary={props => specSummary(fields, props, { keys: ['valueFields', 'colorField'] })}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          sqlHint: t('props.parcoords.queryHint', { defaultValue: 'One polyline per row across all axes.' }),
          rowLimit: t('props.parcoords.lineLimit', { defaultValue: 'Line limit' }),
          rowLimitHint: t('props.parcoords.lineLimitHint', {
            defaultValue: 'Above the limit the first rows in data order are kept; the notice names the capping.'
          })
        }
      }}
    />
  );
};

export default ParcoordsProperties;
