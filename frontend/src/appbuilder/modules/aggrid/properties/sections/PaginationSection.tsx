import React from 'react';
import { useTranslation } from 'react-i18next';
import { ServerMode, readServerMode, CountMode, readCountMode } from '../../utils/serverMode';
import { PropField, PropGroup, PropRow, SegmentedControl, ToggleField } from '../../../../components/props';

interface PaginationSectionProps {
  component: any;
  containerId: string;
  onUpdateComponent: (id: string, containerId: string, updates: any) => void;
}

export const PaginationSection: React.FC<PaginationSectionProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  /*
   * Not a checkbox any more, and not because three states look tidier. A checkbox says "off unless someone
   * knows to tick it" - and whoever does not know is left with a tile that filters over its loaded rows and
   * shows the outcome as the result.
   */
  const mode = readServerMode(component.properties?.serverPagination);
  const modes: Array<{ value: ServerMode; label: string; hint: string }> = [
    {
      value: ServerMode.AUTO,
      label: t('props.pagination.serverModeAuto', { defaultValue: 'Automatic (recommended)' }),
      hint: t('props.pagination.serverModeAutoHint', {
        defaultValue:
          'Filters, sorting and paging move to the server as soon as the result is larger than the load limit — that is where filtering the loaded rows would otherwise show a fraction as the whole. Below the limit nothing changes and no second query runs.'
      })
    },
    {
      value: ServerMode.ALWAYS,
      label: t('props.pagination.serverModeAlways', { defaultValue: 'Always on the server' }),
      hint: t('props.pagination.serverModeAlwaysHint', {
        defaultValue:
          'Every load fetches one page and, where it is affordable, the exact total. Choose this when the total is to be shown from the first row onwards.'
      })
    },
    {
      value: ServerMode.NEVER,
      label: t('props.pagination.serverModeNever', { defaultValue: 'Never — filter in the browser' }),
      hint: t('props.pagination.serverModeNeverHint', {
        defaultValue:
          'The tile keeps filtering and sorting the loaded rows. Above the load limit that is a subset, and the tile says so — but it stays a subset.'
      })
    }
  ];
  const countMode = readCountMode(component.properties?.countMode);
  const countModes: Array<{ value: CountMode; label: string; hint: string }> = [
    {
      value: CountMode.CAPPED,
      label: t('props.pagination.countCapped', { defaultValue: 'Count up to a limit (recommended)' }),
      hint: t('props.pagination.countCappedHint', {
        defaultValue: 'Counts at most up to the limit, then the pager says "more than". Cheap even on very large tables.'
      })
    },
    {
      value: CountMode.EXACT,
      label: t('props.pagination.countExact', { defaultValue: 'Exact total' }),
      hint: t('props.pagination.countExactHint', {
        defaultValue:
          'Counts the whole set. On large tables this can take seconds - the page is shown first either way, and the count is cancelled after the time budget.'
      })
    },
    {
      value: CountMode.OFF,
      label: t('props.pagination.countOff', { defaultValue: 'No total' }),
      hint: t('props.pagination.countOffHint', {
        defaultValue: 'No count query at all; the pager only knows whether a next page exists.'
      })
    }
  ];
  const props = component.properties || {};
  const update = (changes: Record<string, any>) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, ...changes } });
  return (
    <>
      <PropGroup title={t('props.aggrid.whereFiltered', { defaultValue: 'Where filtering and paging happen' })}>
        <PropField
          label={t('props.pagination.serverSide', { defaultValue: 'Filter, sort and page on the server' })}
          hint={
            <>
              {modes.find(m => m.value === mode)?.hint}{' '}
              {t('props.pagination.serverSideHint', {
                defaultValue:
                  'Server-side needs a direct dataset query — named page queries and records spanning several data sources keep filtering in the browser and say so.'
              })}
            </>
          }
        >
          <select value={mode} onChange={e => update({ serverPagination: e.target.value })}>
            {modes.map(m => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </PropField>

        {mode !== ServerMode.NEVER && (
          <>
            <PropField
              label={t('props.pagination.countMode', { defaultValue: 'Total count on the server' })}
              hint={countModes.find(m => m.value === countMode)?.hint}
            >
              <select value={countMode} onChange={e => update({ countMode: e.target.value })}>
                {countModes.map(m => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </PropField>
            {countMode !== CountMode.OFF && (
              <PropRow cols={2}>
                {countMode === CountMode.CAPPED && (
                  <PropField label={t('props.aggrid.countCap', { defaultValue: 'Count up to' })} unit={t('props.aggrid.unitRows', { defaultValue: 'rows' })}>
                    <input type="number" min={1} value={props.countCap ?? ''} placeholder="10000" onChange={e => update({ countCap: e.target.value })} />
                  </PropField>
                )}
                <PropField
                  label={t('props.aggrid.countBudget', { defaultValue: 'Time budget' })}
                  unit="ms"
                  hint={t('props.pagination.countBudgetHint', {
                    defaultValue:
                      "After this the database cancels the count and the pager shows no total. Empty: the installation's default (APP_TABLE_COUNT_BUDGET_MS, otherwise 1000)."
                  })}
                >
                  <input
                    type="number"
                    min={1}
                    value={props.countBudgetMs ?? ''}
                    placeholder={t('props.pagination.countBudgetDefault', { defaultValue: 'Server default' })}
                    onChange={e => update({ countBudgetMs: e.target.value })}
                  />
                </PropField>
              </PropRow>
            )}
          </>
        )}
      </PropGroup>

      <PropGroup title={t('props.aggrid.pagerGroup', { defaultValue: 'Pager' })}>
        <ToggleField
          label={t('props.table.showPagination', { defaultValue: 'Show pagination' })}
          checked={props.pagination === 'true' || props.pagination === undefined}
          onChange={checked => update({ pagination: checked ? 'true' : 'false' })}
        />
        <PropField label={t('props.table.defaultPageSize', { defaultValue: 'Default page size' })}>
          <select value={props.pageSize || '10'} onChange={e => update({ pageSize: e.target.value })}>
            <option value="10">{t('props.table.rowsPerPage10', { defaultValue: '10 rows per page' })}</option>
            <option value="20">{t('props.table.rowsPerPage20', { defaultValue: '20 rows per page' })}</option>
            <option value="50">{t('props.table.rowsPerPage50', { defaultValue: '50 rows per page' })}</option>
            <option value="100">{t('props.table.rowsPerPage100', { defaultValue: '100 rows per page' })}</option>
          </select>
        </PropField>
        <PropField
          label={t('workbench.tablePageSizes', { defaultValue: 'Page size options (JSON)' })}
          hint={t('props.aggrid.pageSizesHint', { defaultValue: 'A JSON list, e.g. [10, 25, 50]. Empty = the grid default.' })}
        >
          <input
            className="apb-prop-mono"
            value={props.paginationPageSizes || ''}
            placeholder="[10, 25, 50]"
            onChange={e => update({ paginationPageSizes: e.target.value })}
          />
        </PropField>
        <ToggleField
          label={t('props.pagination.autoPageSize', { defaultValue: 'Enable automatic page size (based on the height)' })}
          checked={props.paginationAutoPageSize === 'true'}
          onChange={checked => update({ paginationAutoPageSize: checked ? 'true' : 'false' })}
        />
      </PropGroup>

      <PropGroup title={t('props.aggrid.sizeGroup', { defaultValue: 'Height and look' })}>
        <PropField label={t('props.pagination.heightMode', { defaultValue: 'Table height' })}>
          <select value={props.heightMode || 'fixed'} onChange={e => update({ heightMode: e.target.value })}>
            <option value="fixed">{t('props.pagination.heightFixed', { defaultValue: 'Fixed maximum height' })}</option>
            <option value="adaptive">{t('workbench.tableAdaptive', { defaultValue: 'Adaptive including footer' })}</option>
            <option value="content">{t('props.pagination.heightContent', { defaultValue: 'Fit rows up to maximum' })}</option>
            <option value="viewport">{t('props.pagination.heightViewport', { defaultValue: 'Fit remaining work area' })}</option>
          </select>
        </PropField>
        <PropField label={t('props.aggrid.maxHeight', { defaultValue: 'Maximum height' })} unit="px">
          <input
            type="number"
            value={props.maxHeight || '500'}
            placeholder={t('props.common.auto', { defaultValue: 'Auto' })}
            onChange={e => update({ maxHeight: e.target.value })}
          />
        </PropField>
        <SegmentedControl
          label={t('workbench.tableSelectionTone', { defaultValue: 'Selection tone' })}
          value={props.selectionTone || ''}
          onChange={value => update({ selectionTone: value })}
          options={[
            { value: '', label: t('props.aggrid.toneExisting', { defaultValue: 'Standard' }) },
            { value: 'quiet', label: t('props.aggrid.toneQuiet', { defaultValue: 'Quiet' }) }
          ]}
        />
      </PropGroup>
    </>
  );
};
