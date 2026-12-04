import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { useAuth } from '../../../context/AuthContext';
import { Notice } from '../../ui/SettingsSection';
import { propertyOptions, useTenantKeyProperties } from '../../system/Tenants/tenantKeyProperties';

/** Set how each table participates in tenant filtering when it lacks the source's tenant column. The table and column fields use the source catalogue. */
const EMPTY = {
  tableName: '',
  bindingKind: 'PARENT_ROW',
  localColumn: '',
  parentTable: '',
  parentKeyColumn: '',
  parentTenantColumn: '',
  parentKeyKind: '',
  parentKeyProperty: '',
  parentFilterColumn: '',
  parentFilterValue: '',
  globalRows: false,
  note: ''
};

function TenantTableRules({ dataSourceId, tenantColumn }) {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [rules, setRules] = useState([]);
  const [open, setOpen] = useState({});
  const [tables, setTables] = useState([]);
  const [ownColumns, setOwnColumns] = useState([]);
  const [parentColumns, setParentColumns] = useState([]);
  const [draftText, setDraftText] = useState(EMPTY);
  const [loading, setLoadingState] = useState(false);
  // The tables with empty tenant rows. `null` means "not asked yet" and is
  // NOT the same as an empty list - hence no [] as the initial value.
  const [globalRules, setGlobalRules] = useState(null);
  const [searching, setSearching] = useState(false);
  const tenantKeyProperties = useTenantKeyProperties(Boolean(dataSourceId));

  const load = useCallback(() => {
    if (!dataSourceId) return;
    const requestOptions = { headers: getApiHeaders() };
    axios.get(`${getBackendUrl()}/api/datasources/${dataSourceId}/tenant-table-rules`, requestOptions)
      .then(res => setRules(Array.isArray(res.data) ? res.data : []))
      .catch(() => setRules([]));
    axios.get(`${getBackendUrl()}/api/datasources/${dataSourceId}/tenant-table-rules/open`, requestOptions)
      .then(res => setOpen(res.data || {}))
      .catch(() => setOpen({}));
     
  }, [dataSourceId, getBackendUrl, getApiHeaders]);

  useEffect(() => { load(); }, [load]);

  // The source's table list - the basis of every selection.
  useEffect(() => {
    if (!dataSourceId) return;
    axios.post(`${getBackendUrl()}/api/database-metadata/datasources/${dataSourceId}/tables`, {},
      { headers: getApiHeaders() })
      .then(res => setTables(Array.isArray(res.data)
        ? [...new Set(res.data.map(x => x.name).filter(Boolean))].sort() : []))
      .catch(() => setTables([]));
     
  }, [dataSourceId, getBackendUrl, getApiHeaders]);

  const loadColumns = (table, applyRule) => {
    if (!table) { applyRule([]); return; }
    axios.post(
      `${getBackendUrl()}/api/database-metadata/datasources/${dataSourceId}/tables/${table}/columns`,
      {}, { headers: getApiHeaders() })
      .then(res => applyRule(Array.isArray(res.data) ? res.data.map(c => c.name) : []))
      .catch(() => applyRule([]));
  };

  const change = (field, value) => {
    setDraftText(tilesAbove => ({ ...tilesAbove, [field]: value }));
    if (field === 'tableName') loadColumns(value, setOwnColumns);
    if (field === 'parentTable') loadColumns(value, setParentColumns);
  };

  const edit = (rule) => {
    setDraftText({ ...EMPTY, ...rule });
    loadColumns(rule.tableName, setOwnColumns);
    if (rule.parentTable) loadColumns(rule.parentTable, setParentColumns);
  };

  /** Count rows with an empty tenant on demand for the tables read with filtering since startup. */
  const globalSearches = () => {
    setSearching(true);
    axios.get(`${getBackendUrl()}/api/datasources/${dataSourceId}/tenant-table-rules/global-row-candidates`,
      { headers: getApiHeaders() })
      .then(res => setGlobalRules(Array.isArray(res.data) ? res.data : []))
      .catch(() => {
        setGlobalRules([]);
        toast.error(t('datasource.tenantGlobalScanError',
          { defaultValue: 'The tables could not be checked.' }));
      })
      .finally(() => setSearching(false));
  };

  /** Take a found table into the draft, with the rule already set. */
  const apply = (finding) => {
    setDraftText({
      ...EMPTY,
      tableName: finding.ruleTable,
      bindingKind: 'OWN_COLUMN',
      // Only record the column when it differs from the data source's
      // column. Otherwise an override would arise that overrides nothing - and
      // that would remain later, when somebody changes the column above.
      localColumn: finding.column === tenantColumn ? '' : finding.column,
      globalRows: true
    });
    loadColumns(finding.ruleTable, setOwnColumns);
  };

  const save = () => {
    if (!draftText.tableName) return;
    setLoadingState(true);
    axios.post(`${getBackendUrl()}/api/datasources/${dataSourceId}/tenant-table-rules`, draftText,
      { headers: getApiHeaders() })
      .then(() => {
        toast.success(t('datasource.tenantRuleSaved', { defaultValue: 'Rule saved.' }));
        setDraftText(EMPTY);
        load();
      })
      // The server's message names the column that does not exist - which is
      // exactly what the administrator needs, not "save failed".
      .catch(err => toast.error(err?.response?.data?.message
        || t('datasource.tenantRuleSaveError', { defaultValue: 'The rule could not be saved.' })))
      .finally(() => setLoadingState(false));
  };

  const remove = (id) => {
    axios.delete(`${getBackendUrl()}/api/datasources/${dataSourceId}/tenant-table-rules/${id}`,
      { headers: getApiHeaders() })
      .then(load)
      .catch(() => toast.error(t('datasource.tenantRuleDeleteError',
        { defaultValue: 'The rule could not be deleted.' })));
  };

  if (!dataSourceId) {
    return (
      <p className="cx-dlg-field__help">
        {t('datasource.tenantRulesAfterSave', {
          defaultValue: 'Save the connection first — then the tables of this source can be assessed here.'
        })}
      </p>
    );
  }

  const openNames = Object.keys(open).filter(
    name => !rules.some(r => r.tableName?.toLowerCase() === name.toLowerCase()));
  const isParent = draftText.bindingKind === 'PARENT_ROW';

  return (
    <div className="cx-dlg-section">
      <p className="cx-dlg-field__help">
        {t('datasource.tenantRulesIntro', {
          defaultValue: 'The tenant column above applies to tables that carry it themselves. '
            + 'Here you record what applies to the others: whether they have no tenant at all, '
            + 'or reach one through a parent record.'
        })}
      </p>

      {openNames.length > 0 && (
        <Notice tone="warn"
          title={t('datasource.tenantRulesOpen', { defaultValue: 'Not yet assessed — these ran unfiltered:' })}>
          <div className="cx-dlg-actions" style={{ marginTop: 6 }}>
            {openNames.map(name => (
              <button key={name} type="button"
                className="cx-btn"
                onClick={() => change('tableName', name)}>
                {name}
              </button>
            ))}
          </div>
        </Notice>
      )}

      {/* Count only recently queried tables so administrators can find empty tenant values without scanning the entire source. */}
      <div className="cx-dlg-box cx-dlg-box--sunken cx-dlg-box--pad">
        <div className="cx-dlg-section__head" style={{ alignItems: 'flex-start' }}>
          <div className="cx-dlg-section__titles">
            <span className="cx-dlg-strong">
              {t('datasource.tenantGlobalScanTitle', { defaultValue: 'Rows without a tenant' })}
            </span>
            <p className="cx-dlg-section__help">
              {t('datasource.tenantGlobalScanIntro', {
                defaultValue: 'A row that leaves the tenant empty drops out of the filter without a '
                  + 'trace. This checks the tables that have actually been read since startup — not '
                  + 'the whole catalogue.'
              })}
            </p>
          </div>
          <button type="button" disabled={searching}
            className="cx-btn"
            onClick={globalSearches}>
            {searching
              ? t('common.loading', { defaultValue: 'Loading…' })
              : t('datasource.tenantGlobalScanRun', { defaultValue: 'Check now' })}
          </button>
        </div>

        {globalRules !== null && globalRules.length === 0 && (
          <p className="cx-dlg-field__help" style={{ marginTop: 8 }}>
            {t('datasource.tenantGlobalScanNone', {
              defaultValue: 'No rows without a tenant in the tables read so far.'
            })}
          </p>
        )}

        {globalRules !== null && globalRules.length > 0 && (
          <div className="cx-dlg-actions" style={{ marginTop: 8 }}>
            {globalRules.map(finding => (
              <button key={`${finding.ruleTable}.${finding.column}`} type="button"
                className="cx-btn"
                onClick={() => apply(finding)}>
                {finding.ruleTable}
                <span className="cx-dlg-muted">
                  {finding.column} · {finding.rows}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {rules.length > 0 && (
        <div className="cx-dlg-box" style={{ overflow: 'hidden' }}>
          <table className="cx-dlg-table">
            <thead>
              <tr>
                <th>{t('datasource.tenantRuleTable', { defaultValue: 'Table' })}</th>
                <th>{t('datasource.tenantRuleKind', { defaultValue: 'Relation' })}</th>
                <th>{t('datasource.tenantRuleVia', { defaultValue: 'Via' })}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rules.map(r => (
                <tr key={r.id}>
                  <td className="cx-dlg-strong">{r.tableName}</td>
                  <td><span className="cx-chip">{r.bindingKind}</span></td>
                  {/* With no-tenant NO column may stand here: the row is
                      saying precisely that there is none - the name of the
                      source's column would make it look filtered. */}
                  <td className="cx-dlg-muted">
                    {r.bindingKind === 'PARENT_ROW'
                      && `${r.localColumn} → ${r.parentTable}.${r.parentKeyColumn}`}
                    {r.bindingKind === 'OWN_COLUMN' && (r.localColumn || tenantColumn || '')}
                    {r.bindingKind === 'NO_TENANT' && '—'}
                    {/* The setting changes WHO sees the rows - so it belongs in
                        the list and not only in the edit field. */}
                    {r.globalRows && (
                      <span className="cx-badge cx-badge--info cx-badge--sm" style={{ marginLeft: 8 }}>
                        {t('datasource.tenantRuleGlobalRowsBadge', { defaultValue: '+ global rows' })}
                      </span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <span className="cx-table__actions">
                      <button type="button" className="cx-btn"
                        onClick={() => edit(r)}>
                        {t('common.edit', { defaultValue: 'Edit' })}
                      </button>
                      <button type="button" className="cx-btn cx-btn--danger" onClick={() => remove(r.id)}>
                        {t('common.delete', { defaultValue: 'Delete' })}
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="cx-dlg-box cx-dlg-box--pad">
        <div className="cx-dlg-grid">
          <label className="cx-dlg-field">
            <span className="cx-dlg-field__label">{t('datasource.tenantRuleTable', { defaultValue: 'Table' })}</span>
            <input list="ttr-tables" className="cx-dlg-input"
              value={draftText.tableName} onChange={e => change('tableName', e.target.value)} />
            <datalist id="ttr-tables">
              {tables.map(n => <option key={n} value={n} />)}
            </datalist>
          </label>

          <label className="cx-dlg-field">
            <span className="cx-dlg-field__label">{t('datasource.tenantRuleKind', { defaultValue: 'Relation' })}</span>
            <select className="cx-dlg-input"
              value={draftText.bindingKind} onChange={e => change('bindingKind', e.target.value)}>
              <option value="OWN_COLUMN">
                {t('datasource.tenantRuleOwnColumn', { defaultValue: 'Carries the tenant itself' })}
              </option>
              <option value="PARENT_ROW">
                {t('datasource.tenantRuleParent', { defaultValue: 'Through a parent record' })}
              </option>
              <option value="NO_TENANT">
                {t('datasource.tenantRuleNone', { defaultValue: 'No tenant at all' })}
              </option>
            </select>
          </label>

          {draftText.bindingKind === 'OWN_COLUMN' && (
            <label className="cx-dlg-field">
              <span className="cx-dlg-field__label">{t('datasource.tenantRuleOwnColumnName', { defaultValue: 'Tenant column (empty = as above)' })}</span>
              <input list="ttr-own" className="cx-dlg-input"
                value={draftText.localColumn} onChange={e => change('localColumn', e.target.value)} />
              <datalist id="ttr-own">{ownColumns.map(n => <option key={n} value={n} />)}</datalist>
            </label>
          )}

          {isParent && (
            <>
              <label className="cx-dlg-field">
                <span className="cx-dlg-field__label">{t('datasource.tenantRuleLocalColumn', { defaultValue: 'Column of this table' })}</span>
                <input list="ttr-own" className="cx-dlg-input"
                  value={draftText.localColumn} onChange={e => change('localColumn', e.target.value)} />
                <datalist id="ttr-own">{ownColumns.map(n => <option key={n} value={n} />)}</datalist>
              </label>
              <label className="cx-dlg-field">
                <span className="cx-dlg-field__label">{t('datasource.tenantRuleParentTable', { defaultValue: 'Parent table' })}</span>
                <input list="ttr-tables" className="cx-dlg-input"
                  value={draftText.parentTable} onChange={e => change('parentTable', e.target.value)} />
              </label>
              <label className="cx-dlg-field">
                <span className="cx-dlg-field__label">{t('datasource.tenantRuleParentKey', { defaultValue: 'Key column of the parent' })}</span>
                <input list="ttr-parent" className="cx-dlg-input"
                  value={draftText.parentKeyColumn}
                  onChange={e => change('parentKeyColumn', e.target.value)} />
                <datalist id="ttr-parent">{parentColumns.map(n => <option key={n} value={n} />)}</datalist>
              </label>
              <label className="cx-dlg-field">
                <span className="cx-dlg-field__label">{t('datasource.tenantRuleParentTenant', {
                  defaultValue: 'Tenant column of the parent (empty = as above)'
                })}</span>
                <input list="ttr-parent" className="cx-dlg-input"
                  value={draftText.parentTenantColumn}
                  onChange={e => change('parentTenantColumn', e.target.value)} />
              </label>
              <label className="cx-dlg-field">
                <span className="cx-dlg-field__label">{t('datasource.tenantRuleParentKind', { defaultValue: 'Identifier used by the parent' })}</span>
                <select className="cx-dlg-input"
                  value={draftText.parentKeyKind}
                  onChange={e => change('parentKeyKind', e.target.value)}>
                  <option value="">{t('datasource.tenantRuleKindAsSource',
                    { defaultValue: 'As the data source' })}</option>
                  <option value="DATA_ID">{t('datasource.tenantRuleKindData',
                    { defaultValue: 'Data id' })}</option>
                  <option value="PROPERTY">{t('datasource.tenantRuleKindProperty',
                    { defaultValue: 'Tenant property…' })}</option>
                </select>
              </label>
              {draftText.parentKeyKind === 'PROPERTY' && (
                <label className="cx-dlg-field">
                  <span className="cx-dlg-field__label">{t('datasource.tenantKeyProperty', { defaultValue: 'Tenant property' })}</span>
                  <select className="cx-dlg-input"
                    value={draftText.parentKeyProperty || ''}
                    onChange={e => change('parentKeyProperty', e.target.value)}>
                    <option value="">{t('datasource.tenantKeyPropertyChoose', { defaultValue: 'Choose a tenant property' })}</option>
                    {propertyOptions(tenantKeyProperties, draftText.parentKeyProperty,
                      t('datasource.tenantKeyPropertyUnknown', { defaultValue: 'not defined' }))
                      .map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
              )}
              <label className="cx-dlg-field">
                <span className="cx-dlg-field__label">{t('datasource.tenantRuleFilterColumn', {
                  defaultValue: 'Extra condition on the parent — column (optional)'
                })}</span>
                <input list="ttr-parent" className="cx-dlg-input"
                  value={draftText.parentFilterColumn}
                  onChange={e => change('parentFilterColumn', e.target.value)} />
              </label>
              <label className="cx-dlg-field">
                <span className="cx-dlg-field__label">{t('datasource.tenantRuleFilterValue', { defaultValue: '… equals value' })}</span>
                <input className="cx-dlg-input"
                  value={draftText.parentFilterValue}
                  onChange={e => change('parentFilterValue', e.target.value)} />
              </label>
            </>
          )}

          {/* Only where filtering happens at all: with "no tenant" there is no
              condition into which global rows could be admitted. */}
          {draftText.bindingKind !== 'NO_TENANT' && (
            <label className="cx-dlg-check cx-dlg-check--top cx-dlg-field--full">
              <input type="checkbox"
                checked={!!draftText.globalRows}
                onChange={e => change('globalRows', e.target.checked)} />
              <span>
                {t('datasource.tenantRuleGlobalRows', {
                  defaultValue: 'An empty tenant column means "applies to every tenant"'
                })}
                <span className="cx-dlg-check__help">
                  {t('datasource.tenantRuleGlobalRowsHint', {
                    defaultValue: 'Off by default. Rows with an empty tenant column are dropped by '
                      + 'the filter — which is right when the empty value is a data error, and wrong '
                      + 'when the table keeps cross-tenant defaults that a tenant may override. '
                      + 'Turn this on only for tables of the second kind. Reading only: such rows can '
                      + 'never be written or deleted by a user bound to a tenant.'
                  })}
                </span>
              </span>
            </label>
          )}

          <label className="cx-dlg-field cx-dlg-field--full">
            <span className="cx-dlg-field__label">{t('datasource.tenantRuleNote', { defaultValue: 'Why (for the next administrator)' })}</span>
            <input className="cx-dlg-input"
              value={draftText.note} onChange={e => change('note', e.target.value)} />
          </label>

          <div className="cx-dlg-actions cx-dlg-field--full" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="cx-btn"
              onClick={() => setDraftText(EMPTY)}>
              {t('common.cancel', { defaultValue: 'Cancel' })}
            </button>
            <button type="button" disabled={loading || !draftText.tableName}
              className="cx-btn"
              onClick={save}>
              {t('common.save', { defaultValue: 'Save' })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default TenantTableRules;
