import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Puzzle, AlertCircle } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import '../../ui/capisco-data.css';

/**
 * Binds a module's declared data source need (a stable key) to one of the registered data sources, because a data
 * source name is an environment value modules must not carry. It lives under data sources because choosing what a
 * module reads is an administration decision.
 */
const ModuleDataSourceBindings = ({ dataSources }) => {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation('componentDatasource');
  const [needs, setNeeds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await axios.get(`${getBackendUrl()}/api/module-datasources`, { headers: getApiHeaders() });
      setNeeds(response.data || []);
    } catch (err) {
      setError(translate('moduleDataSourceBindings.error.loading', 'Failed to load the module data source needs.'));
    } finally {
      setLoading(false);
    }
  }, [getBackendUrl, getApiHeaders, translate]);

  useEffect(() => {
    load();
  }, [load]);

  const bind = async (need, value) => {
    setSaving(need.key);
    try {
      if (!value) {
        await axios.delete(`${getBackendUrl()}/api/module-datasources/${encodeURIComponent(need.key)}`, { headers: getApiHeaders() });
        toast.success(translate('moduleDataSourceBindings.unbound', 'Binding removed.'));
      } else {
        await axios.put(
          `${getBackendUrl()}/api/module-datasources/${encodeURIComponent(need.key)}`,
          { dataSourceId: Number(value) },
          { headers: getApiHeaders() }
        );
        toast.success(translate('moduleDataSourceBindings.bound', 'Binding saved.'));
      }
      await load();
    } catch (err) {
      const message = err?.response?.data?.message || err.message;
      toast.error(translate('moduleDataSourceBindings.error.saving', 'Could not save the binding: {message}').replace('{message}', message));
    } finally {
      setSaving(null);
    }
  };

  // Nothing to show when no installed module asks for a data source - an empty
  // table would only raise a question that has no answer here.
  if (!loading && !error && needs.length === 0) {
    return null;
  }

  return (
    <div className="cx-table-card">
      <div className="data-management-sectionbar">
        <h2 className="data-management-sectionbar__title">
          <Puzzle size={14} aria-hidden="true" />
          {translate('moduleDataSourceBindings.title', 'Module data sources')}
          {!loading && <span className="cx-badge cx-badge--sm">{needs.length}</span>}
        </h2>
      </div>
      <p className="data-management-sectionbar__help">
        {translate(
          'moduleDataSourceBindings.explain',
          'A module says which data it needs, not which data source holds it. Bind each need to one of the data sources above; until then the module reports that it is not configured.'
        )}
      </p>

      {error && (
        <div className="data-management-notice data-management-notice--error" role="alert" style={{ margin: '8px 12px 0' }}>
          <AlertCircle size={14} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-x-auto" style={{ marginTop: '8px', borderTop: '1px solid var(--apb-border)' }}>
        <table className="cx-table">
          <colgroup>
            <col style={{ width: '22%' }} />
            <col />
            <col style={{ width: '30%' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{translate('moduleDataSourceBindings.table.module', 'Module')}</th>
              <th scope="col">{translate('moduleDataSourceBindings.table.need', 'Needs')}</th>
              <th scope="col">{translate('moduleDataSourceBindings.table.binding', 'Reads from')}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr className="data-management-empty-row">
                <td colSpan="3" className="data-management-empty">
                  <div className="data-management-empty__text">{translate('moduleDataSourceBindings.loading', 'Loading module data source needs...')}</div>
                </td>
              </tr>
            ) : (
              needs.map(need => (
                <tr key={need.key}>
                  <td>
                    <span className="cx-table__name">{need.moduleName || need.moduleId}</span>
                  </td>
                  <td>
                    <div className="data-management-mono" style={{ color: 'var(--apb-heading)' }}>
                      {need.key}
                    </div>
                    {need.description && (
                      <div className="cx-table__desc" title={need.description}>
                        {need.description}
                      </div>
                    )}
                  </td>
                  <td>
                    <select
                      className="data-management-select"
                      value={need.dataSourceId || ''}
                      disabled={saving === need.key}
                      onChange={e => bind(need, e.target.value)}
                      aria-label={translate('moduleDataSourceBindings.table.binding', 'Reads from')}
                    >
                      <option value="">{translate('moduleDataSourceBindings.unassigned', '— not bound —')}</option>
                      {(dataSources || []).map(ds => (
                        <option key={ds.id} value={ds.id}>
                          {ds.name}
                          {ds.schema ? ` (${ds.schema})` : ''}
                        </option>
                      ))}
                    </select>
                    {need.dataSourceMissing && (
                      <div className="cx-table__desc" style={{ color: 'var(--cs-danger-ink, #c23030)' }}>
                        {translate('moduleDataSourceBindings.missing', 'The bound data source no longer exists. Pick another one.')}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ModuleDataSourceBindings;
