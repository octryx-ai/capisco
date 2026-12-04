import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil, Trash2, Save, X, Check } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DialogShell, PageHeader } from '../ui';
import { CxEmpty, CxTabs, Notice, SettingsSection } from '../ui/SettingsSection';
import { IntegrationConnectors } from './IntegrationConnectors';

/** Workflows reference service connections so credentials stay out of versioned workflow definitions. The API indicates whether encrypted credentials exist. */
const EMPTY = {
  name: '',
  description: '',
  baseUrl: '',
  authMode: 'NONE',
  headerName: '',
  username: '',
  secret: '',
  timeoutMs: 30000,
  active: true
};

const LegacyServiceConnectionsPage = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [connectionList, setConnectionList] = useState([]);
  const [edited, setEdited] = useState(null);
  const [hint, setHint] = useState(null);

  const load = useCallback(async () => {
    const r = await fetch(`${getBackendUrl()}/api/service-connections`, { headers: { ...getApiHeaders() } });
    if (r.ok) setConnectionList(await r.json());
  }, [getBackendUrl, getApiHeaders]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    const fresh = !edited.id;
    const r = await fetch(`${getBackendUrl()}/api/service-connections${fresh ? '' : `/${edited.id}`}`, {
      method: fresh ? 'POST' : 'PUT',
      headers: { ...getApiHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(edited)
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok) {
      setEdited(null);
      setHint(t('serviceConnections.saved', { defaultValue: 'Connection saved' }));
      load();
    } else {
      setHint(d.error || t('serviceConnections.saveFailed', { defaultValue: 'Could not save' }));
    }
  };

  const remove = async v => {
    const r = await fetch(`${getBackendUrl()}/api/service-connections/${v.id}`, { method: 'DELETE', headers: { ...getApiHeaders() } });
    if (r.ok) {
      setHint(t('serviceConnections.deleted', { defaultValue: 'Connection deleted' }));
      load();
    }
  };

  const field = (entryKey, label, hintText, kindName = 'text') => (
    <label className="cx-field">
      <span className="cx-field__label">{label}</span>
      <input type={kindName} value={edited[entryKey] ?? ''} onChange={e => setEdited({ ...edited, [entryKey]: e.target.value })} className="cx-input w-full" />
      {hintText && <span className="cx-field__help">{hintText}</span>}
    </label>
  );

  return (
    <div className="space-y-3">
      {hint && (
        <Notice tone="info" onClose={() => setHint(null)} closeLabel={t('common.close', { defaultValue: 'Close' })}>
          {hint}
        </Notice>
      )}

      <SettingsSection
        title={t('serviceConnections.services.http', { defaultValue: 'HTTP connections' })}
        help={t('serviceConnections.subtitle', {
          defaultValue: 'Address and credentials of other servers that workflows call. ' + 'The secret is stored encrypted and never returned.'
        })}
        body="flush"
        actions={
          <button type="button" onClick={() => setEdited({ ...EMPTY })} className="cx-btn cx-btn--primary">
            <Plus size={13} />
            {t('serviceConnections.new', { defaultValue: 'New connection' })}
          </button>
        }
      >
        <div className="overflow-x-auto">
          <table className="cx-table">
            <colgroup>
              <col style={{ width: '24%' }} />
              <col />
              <col style={{ width: '170px' }} />
              <col style={{ width: '110px' }} />
              <col style={{ width: '96px' }} />
              <col style={{ width: '84px' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{t('serviceConnections.name', { defaultValue: 'Name' })}</th>
                <th scope="col">{t('serviceConnections.baseUrl', { defaultValue: 'Address' })}</th>
                <th scope="col">{t('serviceConnections.auth', { defaultValue: 'Authentication' })}</th>
                <th scope="col">{t('serviceConnections.secret', { defaultValue: 'Secret' })}</th>
                <th scope="col">{t('serviceConnections.active', { defaultValue: 'Active' })}</th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  <span className="sr-only">{t('common.actions', { defaultValue: 'Actions' })}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {connectionList.map(v => (
                <tr key={v.id}>
                  <td>
                    <span className="cx-table__name cx-mono" title={v.name}>
                      {v.name}
                    </span>
                    {v.description && (
                      <div className="cx-table__desc" title={v.description}>
                        {v.description}
                      </div>
                    )}
                  </td>
                  <td>
                    {v.baseUrl ? (
                      <span className="cx-mono block truncate" style={{ fontSize: '11px', color: 'var(--apb-text)' }} title={v.baseUrl}>
                        {v.baseUrl}
                      </span>
                    ) : (
                      <span className="cx-badge cx-badge--warn cx-badge--sm">{t('serviceConnections.noAddress', { defaultValue: 'no address' })}</span>
                    )}
                  </td>
                  <td>
                    <span className="cx-badge cx-badge--sm">{v.authMode}</span>
                    {v.headerName && (
                      <span className="cx-mono cx-muted" style={{ marginLeft: '6px', fontSize: '11px' }}>
                        {v.headerName}
                      </span>
                    )}
                  </td>
                  <td>
                    {v.secretSet ? (
                      <span className="cx-badge cx-badge--ok cx-badge--sm">
                        <Check size={10} aria-hidden="true" />
                        {t('serviceConnections.stored', { defaultValue: 'stored' })}
                      </span>
                    ) : (
                      <span className="cx-muted">—</span>
                    )}
                  </td>
                  <td>
                    <span className={v.active ? 'cx-badge cx-badge--ok' : 'cx-badge'}>
                      {v.active ? t('adminSettings.state.active', { defaultValue: 'Active' }) : t('adminSettings.state.inactive', { defaultValue: 'Inactive' })}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <span className="cx-table__actions">
                      <button
                        type="button"
                        onClick={() => setEdited({ ...v, secret: '' })}
                        className="cx-btn cx-btn--icon"
                        title={t('common.edit', { defaultValue: 'Edit' })}
                        aria-label={t('common.edit', { defaultValue: 'Edit' })}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(v)}
                        className="cx-btn cx-btn--icon cx-btn--danger"
                        title={t('common.delete', { defaultValue: 'Delete' })}
                        aria-label={t('common.delete', { defaultValue: 'Delete' })}
                      >
                        <Trash2 size={13} />
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
              {connectionList.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <CxEmpty title={t('serviceConnections.none', { defaultValue: 'No connections configured yet' })}>
                      {t('serviceConnections.emptyHint', {
                        defaultValue: 'A connection holds the address and login of a server; workflows and connectors refer to it by name.'
                      })}
                    </CxEmpty>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </SettingsSection>

      {edited && (
        <DialogShell onClose={() => setEdited(null)} width="32rem" labelledBy="serviceconnectionspage-dialog-title">
          <div style={{ padding: '16px 20px' }}>
            <div className="flex justify-between items-center" style={{ marginBottom: '12px' }}>
              <h2 id="serviceconnectionspage-dialog-title" className="cx-section__title">
                {edited.id
                  ? t('serviceConnections.edit', { defaultValue: 'Edit connection' })
                  : t('serviceConnections.new', { defaultValue: 'New connection' })}
              </h2>
              <button type="button" className="cx-btn cx-btn--icon" onClick={() => setEdited(null)} aria-label={t('common.close', { defaultValue: 'Close' })}>
                <X size={14} />
              </button>
            </div>

            <div className="space-y-3">
              {field(
                'name',
                t('serviceConnections.name', { defaultValue: 'Name' }),
                t('serviceConnections.nameHint', { defaultValue: 'Workflows refer to this name, not to the address.' })
              )}
              {field('description', t('common.description', { defaultValue: 'Description' }))}
              {field(
                'baseUrl',
                t('serviceConnections.baseUrl', { defaultValue: 'Address' }),
                t('serviceConnections.baseUrlHint', { defaultValue: 'Up to the host, optionally with a fixed path prefix.' })
              )}

              <label className="cx-field">
                <span className="cx-field__label">{t('serviceConnections.auth', { defaultValue: 'Authentication' })}</span>
                <select value={edited.authMode} onChange={e => setEdited({ ...edited, authMode: e.target.value })} className="cx-select w-full">
                  <option value="NONE">{t('serviceConnections.authNone', { defaultValue: 'None (open service)' })}</option>
                  <option value="HEADER">{t('serviceConnections.authHeader', { defaultValue: 'Key in a header' })}</option>
                  <option value="BEARER">Bearer</option>
                  <option value="BASIC">Basic (user + password)</option>
                </select>
              </label>

              {edited.authMode === 'HEADER' &&
                field(
                  'headerName',
                  t('serviceConnections.headerName', { defaultValue: 'Header name' }),
                  t('serviceConnections.headerHint', { defaultValue: 'The service prescribes it, often X-API-Key.' })
                )}
              {edited.authMode === 'BASIC' && field('username', t('serviceConnections.username', { defaultValue: 'User name' }))}

              {edited.authMode !== 'NONE' &&
                field(
                  'secret',
                  t('serviceConnections.secretField', { defaultValue: 'Secret' }),
                  t('serviceConnections.secretHint', {
                    defaultValue: 'Leave empty to keep the stored one. It is never shown again.'
                  }),
                  'password'
                )}

              {field('timeoutMs', t('serviceConnections.timeout', { defaultValue: 'Timeout (ms)' }), null, 'number')}

              <label className="flex items-center gap-2 cx-switch-label">
                <input type="checkbox" checked={!!edited.active} onChange={e => setEdited({ ...edited, active: e.target.checked })} />
                {t('serviceConnections.activeHint', { defaultValue: 'Active - workflows may use this connection' })}
              </label>
            </div>

            <div className="flex justify-end gap-2" style={{ marginTop: '16px' }}>
              <button type="button" onClick={() => setEdited(null)} className="cx-btn">
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button type="button" onClick={save} className="cx-btn cx-btn--primary">
                <Save size={13} />
                {t('common.save', { defaultValue: 'Save' })}
              </button>
            </div>
          </div>
        </DialogShell>
      )}
    </div>
  );
};

const ServiceConnectionsPage = () => {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const [section, setSection] = useState('integrations');
  if (!auth?.hasRole?.('ADMIN'))
    return (
      <div className="p-6" role="alert">
        {t('serviceConnections.services.noAccess', { defaultValue: 'You cannot access this administration.' })}
      </div>
    );
  const tabs = [
    { id: 'legacy', label: t('serviceConnections.services.http', { defaultValue: 'HTTP connections' }) },
    { id: 'integrations', label: t('serviceIntegrations.title', { defaultValue: 'Integrations' }) }
  ];
  return (
    <div className="cx-form-page" style={{ gap: 0 }}>
      <PageHeader
        title={t('serviceConnections.title', { defaultValue: 'Service connections' })}
        description={t('serviceConnections.description', {
          defaultValue: 'HTTP connections with address and credentials, and the integrations built on them.'
        })}
      />
      <CxTabs
        idBase="service-connections"
        label={t('serviceConnections.services.navigation', { defaultValue: 'Connection administration' })}
        tabs={tabs}
        active={section}
        onChange={setSection}
      />
      <div
        id="service-connections-panel"
        role="tabpanel"
        aria-labelledby={`service-connections-tab-${section}`}
        className="cx-connectors"
        style={{ paddingTop: '12px' }}
      >
        {section === 'integrations' ? <IntegrationConnectors language={i18n.language || 'en'} /> : <LegacyServiceConnectionsPage />}
      </div>
    </div>
  );
};

export default ServiceConnectionsPage;
