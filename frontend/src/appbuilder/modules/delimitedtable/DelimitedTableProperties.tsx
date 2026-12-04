import React, { useState } from 'react';
import { Columns, Database, Rows } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { readColumns, ValueColumn } from './presentation';
import { usePageQuery } from '../../hooks/usePageData';
import { parseCsv } from '../../utils/csv';
import { substituteVars } from '../../utils/textResolve';
import { usePagePresentation } from '../../utils/usePagePresentation';
import { PropField } from '../../components/props/PropField';
import { PropRow } from '../../components/props/PropRow';
import { PropSection } from '../../components/props/PropSection';
import { ToggleField } from '../../components/props/ToggleField';
import { PropTitleSlot } from '../../components/props/frameContext';
import { ColumnRuleRow } from './properties/ColumnRuleRow';

/** Properties of the value table: source, format and separators, column presentation rules. */
export const DelimitedTableProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const presentation = usePagePresentation();
  const p = component.properties || {};
  const source = usePageQuery(p.queryName);
  const columns = readColumns(p.columns);
  const [rawOpen, setRawOpen] = useState(false);
  const set = (key: string, value: unknown) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const updateColumn = (index: number, patch: Partial<ValueColumn>) =>
    set('columns', JSON.stringify(columns.map((c, i) => (i === index ? { ...c, ...patch } : c))));
  const csv = p.format === 'csv';
  const headers = csv && !source.loading && !source.error ? parseCsv(substituteVars(p.value || '', source.row))[0] || [] : [];
  const field = (label: string, key: string, placeholder: string, hint?: string) => (
    <PropField label={label} hint={hint}>
      <input type="text" value={p[key] || ''} placeholder={placeholder} onChange={e => set(key, e.target.value)} />
    </PropField>
  );
  const formatLabel = csv
    ? t('delimitedtable.props.formatCsv', { defaultValue: 'CSV with header line' })
    : t('delimitedtable.props.formatSeparated', { defaultValue: 'Separators and column list' });

  return (
    <>
      <PropSection
        id="delimitedtable.source"
        defaultOpen={!p.value}
        icon={<Database />}
        title={t('props.panel.dataSection', { defaultValue: 'Data source' })}
        summary={[p.value, p.queryName].filter(Boolean).join(' · ') || t('props.panel.summaryNotConfigured', { defaultValue: 'Not configured' })}
      >
        {field(
          t('delimitedtable.props.value', { defaultValue: 'Value' }),
          'value',
          '${tags}',
          t('delimitedtable.props.valueHint', { defaultValue: 'Field of the selected row that gets split' })
        )}
        {field(t('delimitedtable.props.queryName', { defaultValue: 'Page query as source (optional)' }), 'queryName', 'artifact')}
        {field(
          t('delimitedtable.props.listenTo', { defaultValue: 'Listens to' }),
          'listenTo',
          'capiscoSelectedRow',
          t('delimitedtable.props.listenToHint', { defaultValue: 'Global variable holding the selected row' })
        )}
      </PropSection>
      <PropSection
        id="delimitedtable.format"
        defaultOpen
        icon={<Rows />}
        title={t('delimitedtable.props.format', { defaultValue: 'Format' })}
        summary={formatLabel}
      >
        <PropTitleSlot />
        <PropField label={t('delimitedtable.props.format', { defaultValue: 'Format' })}>
          <select value={p.format || ''} onChange={e => set('format', e.target.value)}>
            <option value="">{t('delimitedtable.props.formatSeparated', { defaultValue: 'Separators and column list' })}</option>
            <option value="csv">{t('delimitedtable.props.formatCsv', { defaultValue: 'CSV with header line' })}</option>
          </select>
        </PropField>
        {csv ? (
          <PropRow>
            <PropField label={t('delimitedtable.columnNavigation', { defaultValue: 'Column navigation' })}>
              <select value={p.columnNavigation || 'pages'} onChange={e => set('columnNavigation', e.target.value)}>
                <option value="pages">{t('delimitedtable.columnPages', { defaultValue: 'Column groups' })}</option>
                <option value="scroll">{t('delimitedtable.columnScroll', { defaultValue: 'Horizontal scrolling' })}</option>
              </select>
            </PropField>
            {p.columnNavigation !== 'scroll' && field(t('delimitedtable.props.columnPageSize', { defaultValue: 'Columns per page' }), 'columnPageSize', '30')}
          </PropRow>
        ) : (
          <PropRow>
            {field(t('delimitedtable.props.lineSeparator', { defaultValue: 'Line separator' }), 'lineSeparator', '|')}
            {field(t('delimitedtable.props.fieldSeparator', { defaultValue: 'Field separator' }), 'fieldSeparator', ';')}
          </PropRow>
        )}
        {field(t('workbench.timeZone', { defaultValue: 'Display time zone' }), 'timeZone', 'Europe/Paris')}
        <ToggleField
          label={t('props.text.hideWhenEmpty', { defaultValue: 'Hide when empty' })}
          checked={p.hideWhenEmpty === true || p.hideWhenEmpty === 'true'}
          onChange={checked => set('hideWhenEmpty', checked)}
        />
      </PropSection>
      <PropSection
        id="delimitedtable.columns"
        defaultOpen={columns.length > 0}
        icon={<Columns />}
        title={t('delimitedtable.columnPresentation', { defaultValue: 'Column presentation' })}
        summary={t('props.panel.listCount', { defaultValue: '{{count}} entries', count: columns.length })}
      >
        <p className="apb-prop-note">
          {t('delimitedtable.columnBindingHint', {
            defaultValue: 'CSV: bind the exact source header or c0, c1, … . Unconfigured columns keep their original values.'
          })}
        </p>
        {headers.length > 0 && (
          <button
            type="button"
            className="apb-prop-button"
            onClick={() => {
              const names = new Set(columns.map(c => c.name));
              const additions = headers
                .slice(0, 500)
                .flatMap((name, i) =>
                  names.has(name) || names.has(`c${i}`) ? [] : [{ name: headers.filter(h => h === name).length > 1 || !name ? `c${i}` : name }]
                );
              set('columns', JSON.stringify([...columns, ...additions].slice(0, 500)));
            }}
          >
            {t('delimitedtable.importColumns', { defaultValue: 'Read columns from source' })}
          </button>
        )}
        {columns.map((column, index) => (
          <ColumnRuleRow
            key={index}
            column={column}
            index={index}
            headers={headers}
            profiles={presentation.formatProfiles || {}}
            open={columns.length <= 8}
            onChange={patch => updateColumn(index, patch)}
            onRemove={() => set('columns', JSON.stringify(columns.filter((_, i) => i !== index)))}
          />
        ))}
        <div className="apb-list-editor__actions">
          <button
            type="button"
            className="apb-prop-button"
            disabled={columns.length >= 500}
            onClick={() => set('columns', JSON.stringify([...columns, { name: '', label: '' }]))}
          >
            {t('delimitedtable.addColumnRule', { defaultValue: 'Add column rule' })}
          </button>
          <button type="button" className="apb-prop-link" aria-expanded={rawOpen} onClick={() => setRawOpen(!rawOpen)}>
            {t('delimitedtable.advancedColumns', { defaultValue: 'Advanced column configuration' })}
          </button>
        </div>
        {rawOpen && (
          <PropField
            label={t('delimitedtable.props.columns', { defaultValue: 'Columns (JSON)' })}
            hint={t('delimitedtable.props.columnsHint', { defaultValue: 'Order = order of the fields per line' })}
          >
            <textarea
              className="apb-prop-code"
              rows={5}
              placeholder='[{"name":"ShopName","label":"Shop"}]'
              value={typeof p.columns === 'string' ? p.columns : JSON.stringify(p.columns || [])}
              onChange={e => set('columns', e.target.value)}
            />
          </PropField>
        )}
      </PropSection>
    </>
  );
};
