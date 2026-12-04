import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField, PropGroup, PropRow, ToggleField } from '../../../../components/props';
import { JsonListEditor } from '../../../../components/props/list/JsonListEditor';

interface ActionColumnsSectionProps {
  component: any;
  containerId: string;
  onUpdateComponent: (id: string, containerId: string, updates: any) => void;
}

/**
 * The table's action columns: the row selector (single selection feeding detail tiles and "Single" actions) and the
 * checkbox (multiple selection for "Multi" bulk actions).
 */
export const ActionColumnsSection: React.FC<ActionColumnsSectionProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const setProp = (key: string, value: string) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });

  const actionColumn = (opts: { title: string; help: string; showKey: string; stickyKey: string; widthKey: string; width: number }) => (
    <PropGroup title={opts.title}>
      <ToggleField
        label={t('editor.enable', { defaultValue: 'Enable' })}
        hint={opts.help}
        checked={props[opts.showKey] === 'true'}
        onChange={checked => setProp(opts.showKey, checked ? 'true' : 'false')}
      />
      {props[opts.showKey] === 'true' && (
        <PropRow cols={2}>
          <PropField label={t('props.aggrid.columnWidth', { defaultValue: 'Column width' })} unit="px">
            <input type="number" min={32} max={96} value={props[opts.widthKey] || opts.width} onChange={e => setProp(opts.widthKey, e.target.value)} />
          </PropField>
          <ToggleField
            label={t('editor.stickyLeft', { defaultValue: 'Sticky (pin to the left edge)' })}
            checked={props[opts.stickyKey] === 'true'}
            onChange={checked => setProp(opts.stickyKey, checked ? 'true' : 'false')}
          />
        </PropRow>
      )}
    </PropGroup>
  );

  return (
    <>
      {actionColumn({
        title: t('editor.rowSelectorColumn', { defaultValue: 'Row selector column' }),
        help: t('editor.rowSelectorHelp', {
          defaultValue: 'Select rows for actions and detail tiles: the selected row feeds detail views and action buttons.'
        }),
        showKey: 'showRowSelector',
        stickyKey: 'stickyRowSelector',
        widthKey: 'rowSelectorWidth',
        width: 50
      })}
      {actionColumn({
        title: t('editor.checkboxColumn', { defaultValue: 'Checkbox column' }),
        help: t('editor.checkboxColumnHelp', { defaultValue: 'Adds a separate checkbox per row, e.g. for marking rows independent of the selection.' }),
        showKey: 'showCheckbox',
        stickyKey: 'stickyCheckbox',
        widthKey: 'checkboxWidth',
        width: 60
      })}

      {/* Row action buttons (rowActions): one small button set per row, pinned right. */}
      <PropGroup title={t('props.aggrid.rowActionsList', { defaultValue: 'Row action buttons' })}>
        <JsonListEditor
          label={t('props.aggrid.rowActionsList', { defaultValue: 'Row action buttons' })}
          value={props.rowActions || ''}
          onChange={json => setProp('rowActions', json)}
          newRow={() => ({ id: '', label: '' })}
          rowsOpen={false}
          rowTitle={row => String(row.label || row.id || '')}
          hint={t('editor.rowActionsHelp', {
            defaultValue:
              'Buttons in a column pinned to the right. A click selects that row like a row click and, with drawerId, opens that drawer container with the row as data. Keys: id, label, icon, tone (primary, neutral, danger), drawerId, visibleWhen.'
          })}
          columns={[
            { key: 'id', label: t('props.aggrid.colActionId', { defaultValue: 'Action id' }), placeholder: 'link' },
            { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }), placeholder: 't:orders.details' },
            { key: 'icon', label: t('props.badge.colIcon', { defaultValue: 'Icon' }), placeholder: 'Link', omitEmpty: true },
            {
              key: 'tone',
              label: t('props.aggrid.colTone', { defaultValue: 'Tone' }),
              type: 'select',
              omitEmpty: true,
              options: [{ value: '', label: t('props.aggrid.toneDefault', { defaultValue: 'default' }) }, 'primary', 'neutral', 'danger']
            },
            { key: 'drawerId', label: t('props.aggrid.colDrawerId', { defaultValue: 'Opens side panel (container id)' }), wide: true, omitEmpty: true },
            {
              key: 'visibleWhen',
              label: t('props.aggrid.colVisibleWhen', { defaultValue: 'Visible when (binding per row, e.g. row.status)' }),
              wide: true,
              omitEmpty: true
            }
          ]}
        />
      </PropGroup>

      <PropGroup title={t('editor.csvExportSettings', { defaultValue: 'CSV export settings' })}>
        <PropRow cols={2}>
          <PropField label={t('editor.csvSeparator', { defaultValue: 'Separator' })}>
            <select value={props.csvSeparator || ';'} onChange={e => setProp('csvSeparator', e.target.value)}>
              <option value=";">{t('editor.csvSemicolon', { defaultValue: 'Semicolon (;)' })}</option>
              <option value=",">{t('editor.csvComma', { defaultValue: 'Comma (,)' })}</option>
              <option value="\t">{t('editor.csvTab', { defaultValue: 'Tab' })}</option>
              <option value="|">{t('editor.csvPipe', { defaultValue: 'Pipe (|)' })}</option>
            </select>
          </PropField>
          <PropField label={t('editor.csvCharset', { defaultValue: 'Character set' })}>
            <select value={props.csvCharset || 'UTF-8'} onChange={e => setProp('csvCharset', e.target.value)}>
              <option value="UTF-8">UTF-8</option>
              <option value="UTF-8-BOM">{t('editor.csvUtf8Bom', { defaultValue: 'UTF-8 with BOM (for Excel)' })}</option>
              <option value="ISO-8859-1">ISO-8859-1</option>
              <option value="windows-1252">windows-1252</option>
            </select>
          </PropField>
        </PropRow>
        <PropField
          label={t('editor.csvExportColumns', { defaultValue: 'Columns to export' })}
          hint={t('editor.csvExportableHint', { defaultValue: 'Columns marked as not exportable stay out in both cases.' })}
        >
          <select value={props.csvExportColumns || 'visible'} onChange={e => setProp('csvExportColumns', e.target.value)}>
            <option value="visible">{t('editor.csvColumnsVisible', { defaultValue: 'Visible columns only' })}</option>
            <option value="all">{t('editor.csvColumnsAll', { defaultValue: 'All columns' })}</option>
          </select>
        </PropField>
        <PropField label={t('editor.csvColumnHeader', { defaultValue: 'Header row shows' })}>
          <select value={props.csvColumnHeader || 'label'} onChange={e => setProp('csvColumnHeader', e.target.value)}>
            <option value="label">{t('editor.csvHeaderLabel', { defaultValue: 'Column label' })}</option>
            <option value="field">{t('editor.csvHeaderField', { defaultValue: 'Technical field name' })}</option>
          </select>
        </PropField>
        <ToggleField
          label={t('editor.csvListMapped', { defaultValue: 'Export translated values (uncheck for raw values)' })}
          checked={props.csvListMapped !== 'false'}
          onChange={checked => setProp('csvListMapped', checked ? 'true' : 'false')}
        />
        <ToggleField
          label={t('editor.csvIncludeHeaders', { defaultValue: 'Export column headers' })}
          checked={props.csvIncludeHeaders === 'true' || props.csvIncludeHeaders === undefined}
          onChange={checked => setProp('csvIncludeHeaders', checked ? 'true' : 'false')}
        />
      </PropGroup>
    </>
  );
};
