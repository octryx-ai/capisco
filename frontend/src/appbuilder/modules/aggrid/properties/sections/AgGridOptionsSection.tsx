import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField, PropGroup, PropRow, SegmentedControl, ToggleField } from '../../../../components/props';
import { GRID_THEME_OPTIONS, resolveGridThemeName } from '../../shared/gridTheme';

interface AgGridOptionsSectionProps {
  component: any;
  containerId: string;
  onUpdateComponent: (id: string, containerId: string, updates: any) => void;
}

/** Feature switches stored as 'true'/'false' strings; unset counts as on. */
const FEATURES: Array<{ key: string; label: string; en: string }> = [
  { key: 'enableRowSelection', label: 'enableRowSelection', en: 'Enable row selection' },
  { key: 'enableColumnResize', label: 'enableColumnResize', en: 'Enable column resizing' },
  { key: 'enableColumnMove', label: 'enableColumnMove', en: 'Enable column moving' },
  { key: 'enableSorting', label: 'enableSorting', en: 'Enable sorting' },
  { key: 'enableFilter', label: 'enableFiltering', en: 'Enable filtering' },
  { key: 'animateRows', label: 'enableRowAnimation', en: 'Enable row animation' }
];

/** Look and behaviour of the grid itself: theme, row/header height, features, layout, selection. */
export const AgGridOptionsSection: React.FC<AgGridOptionsSectionProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const set = (key: string, value: string) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const themeLabels: Record<string, string> = {
    themeAlpineApplication: t('props.aggrid.themeAlpineApplication', { defaultValue: 'Alpine (application design)' }),
    themeAlpineDark: t('props.aggrid.themeAlpineDark', { defaultValue: 'Alpine (dark)' }),
    themeBalhamApplication: t('props.aggrid.themeBalhamApplication', { defaultValue: 'Balham (application design)' }),
    themeBalhamDark: t('props.aggrid.themeBalhamDark', { defaultValue: 'Balham (dark)' }),
    themeMaterialApplication: t('props.aggrid.themeMaterialApplication', { defaultValue: 'Material (application design)' })
  };

  return <>
    <PropField label={t('props.aggrid.gridTheme', { defaultValue: 'Grid theme' })}>
      <select value={resolveGridThemeName(props.theme)} onChange={e => set('theme', e.target.value)}>
        {GRID_THEME_OPTIONS.map(option => <option key={option.value} value={option.value}>{themeLabels[option.key] || option.en}</option>)}
      </select>
    </PropField>
    <PropRow cols={2}>
      <PropField label={t('props.aggrid.rowHeight', { defaultValue: 'Row height' })} unit="px">
        <input type="number" value={props.rowHeight || '40'} onChange={e => set('rowHeight', e.target.value)} />
      </PropField>
      <PropField label={t('props.aggrid.headerHeight', { defaultValue: 'Header height' })} unit="px">
        <input type="number" value={props.headerHeight || '40'} onChange={e => set('headerHeight', e.target.value)} />
      </PropField>
    </PropRow>
    <SegmentedControl label={t('props.aggrid.domLayoutMode', { defaultValue: 'DOM layout mode' })} value={props.domLayout || 'normal'}
      onChange={value => set('domLayout', value)}
      options={[
        { value: 'normal', label: t('props.aggrid.domNormal', { defaultValue: 'Normal' }) },
        { value: 'autoHeight', label: t('props.aggrid.domAutoHeight', { defaultValue: 'Auto height' }) },
        { value: 'print', label: t('props.aggrid.domPrint', { defaultValue: 'Print' }) }
      ]} />

    <PropGroup title={t('props.aggrid.gridFeatures', { defaultValue: 'Grid features' })}>
      {FEATURES.map(feature => (
        <ToggleField key={feature.key} label={t(`props.aggrid.${feature.label}`, { defaultValue: feature.en })} checked={props[feature.key] !== 'false'}
          onChange={checked => set(feature.key, checked ? 'true' : 'false')} />
      ))}
    </PropGroup>

    <PropGroup title={t('props.aggrid.selectionGroup', { defaultValue: 'Selection' })}>
      {props.enableRowSelection === 'false'
        ? <p className="apb-prop-note">{t('props.aggrid.selectionOff', { defaultValue: 'Row selection is switched off above.' })}</p>
        : <SegmentedControl label={t('props.aggrid.rowSelectionMode', { defaultValue: 'Row selection mode' })} value={props.rowSelectionMode || 'multiple'}
          onChange={value => set('rowSelectionMode', value)}
          options={[
            { value: 'single', label: t('props.aggrid.selectSingle', { defaultValue: 'Single select' }) },
            { value: 'multiple', label: t('props.aggrid.selectMultiple', { defaultValue: 'Multi select' }) }
          ]} />}
      {/* Selection as a page parameter: ${param.<name>} in other queries, kept in the URL */}
      <PropRow cols={2}>
        <PropField label={t('props.aggrid.selectionParam', { defaultValue: 'Selection writes page parameter' })}>
          <input type="text" value={props.selectionParam || ''} placeholder="modelResultId"
            onChange={e => set('selectionParam', e.target.value.trim())} />
        </PropField>
        <PropField label={t('props.aggrid.selectionParamField', { defaultValue: 'Column for the parameter value' })}>
          <input type="text" value={props.selectionParamField || ''}
            placeholder={t('props.aggrid.selectionParamFieldPlaceholder', { defaultValue: 'same as parameter' })}
            onChange={e => set('selectionParamField', e.target.value.trim())} />
        </PropField>
      </PropRow>
      <ToggleField label={t('props.aggrid.autoSelectSingleRow', { defaultValue: 'Select the only row by itself' })}
        checked={props.autoSelectSingleRow === 'true'} onChange={checked => set('autoSelectSingleRow', checked ? 'true' : 'false')} />
    </PropGroup>
  </>;
};
