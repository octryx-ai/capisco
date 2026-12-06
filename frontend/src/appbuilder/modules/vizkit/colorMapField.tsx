import React from 'react';
import { KeyValueEditor } from '../../components/props';
import type { FieldItem } from '../../components/props';
import type { TFunc } from '../../../utils/translateFunction';


/** Panel editor of colorMap (series value -> colour), shown once the widget has a group column (always without one). */
export const colorMapField = (t: TFunc, groupKey?: string): FieldItem => ({
  kind: 'custom',
  when: props => !groupKey || !!props[groupKey],
  render: (props, set) => (
    <KeyValueEditor
      label={t('props.visualization.colorMap', { defaultValue: 'Fixed colours per value' })}
      hint={t('props.visualization.colorMapHint', {
        defaultValue: 'Group value -> good, warning, serious, critical or a CSS colour. Other values keep the palette.'
      })}
      value={props.colorMap || ''}
      onChange={json => set('colorMap', json)}
      keyLabel={t('props.visualization.colorMapValue', { defaultValue: 'Value' })}
      valueLabel={t('props.panel.colColour', { defaultValue: 'Colour' })}
      valuePlaceholder="good"
      valueSuggestions={['good', 'warning', 'serious', 'critical']}
    />
  )
});
