import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Check, Eye, KeyRound, Plus, Save, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageHeader } from '../ui';
import { CxEmpty, Notice, SettingsSection } from '../ui/SettingsSection';

/** These values resolve environment-specific references such as ${SOME_HOST} during deployment. Values stay local when configuration is synced. */
const EnvironmentVariablesPage = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const confirm = useConfirm();

  const [variableList, setVariableList] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [fresh, setFresh] = useState(null);
  const [hint, setHint] = useState(null);

  const fetchData = useCallback(async () => {
    const r = await fetch(`${getBackendUrl()}/api/environment-variables`, { headers: { ...getApiHeaders() } });
    if (r.ok) setVariableList(await r.json());
  }, [getBackendUrl, getApiHeaders]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const save = async (v, value) => {
    const r = await fetch(`${getBackendUrl()}/api/environment-variables`, {
      method: 'POST',
      headers: { ...getApiHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...v, value: value })
    });
    setHint(r.ok ? t('environmentValues.saved', { defaultValue: 'Value saved' }) : t('environmentValues.saveFailed', { defaultValue: 'Could not save' }));
    setDrafts(e => ({ ...e, [v.name]: '' }));
    setFresh(null);
    fetchData();
  };

  const remove = async v => {
    if (
      !(await confirm({
        message: t('environmentValues.deleteConfirm', {
          defaultValue: 'Delete this variable? Settings that reference it will stop resolving.'
        })
      }))
    )
      return;
    await fetch(`${getBackendUrl()}/api/environment-variables/${v.id}`, { method: 'DELETE', headers: { ...getApiHeaders() } });
    fetchData();
  };

  const open = variableList.filter(v => !v.set);

  return (
    <div className="cx-form-page">
      <PageHeader
        title={t('environmentValues.title', { defaultValue: 'Environment values' })}
        description={t('environmentValues.subtitle', {
          defaultValue:
            'Values that differ per environment - addresses, users, keys. Settings reference them as ${NAME}; the value itself stays here and never travels with a sync.'
        })}
        count={variableList.length}
        meta={
          open.length > 0 ? (
            <span className="cx-badge cx-badge--warn">{t('environmentValueStatus.missing', { defaultValue: '{{count}} missing', count: open.length })}</span>
          ) : undefined
        }
      >
        <button type="button" onClick={() => setFresh({ name: '', description: '', secret: false })} className="cx-btn cx-btn--primary">
          <Plus size={13} />
          {t('environmentValues.new', { defaultValue: 'New value' })}
        </button>
      </PageHeader>

      {hint && (
        <Notice tone="info" onClose={() => setHint(null)} closeLabel={t('common.close', { defaultValue: 'Close' })}>
          {hint}
        </Notice>
      )}

      {open.length > 0 && (
        <Notice tone="warn">
          {t('environmentValues.openCount', {
            defaultValue: '{{count}} value(s) still missing - anything referencing them cannot connect.',
            count: open.length
          })}
        </Notice>
      )}

      {fresh && (
        <SettingsSection
          title={t('environmentValues.new', { defaultValue: 'New value' })}
          body="pad"
          footer={
            <div className="cx-savebar">
              <label className="cx-savebar__note" style={{ cursor: 'pointer' }}>
                <input type="checkbox" checked={fresh.secret} onChange={e => setFresh({ ...fresh, secret: e.target.checked })} />
                {t('environmentValues.secret', { defaultValue: 'Secret - never shown again after saving' })}
              </label>
              <button type="button" onClick={() => setFresh(null)} className="cx-btn">
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button type="button" onClick={() => save(fresh, fresh.value)} className="cx-btn cx-btn--primary">
                <Save size={13} />
                {t('common.save', { defaultValue: 'Save' })}
              </button>
            </div>
          }
        >
          <div className="cx-field-grid">
            <label className="cx-field">
              <span className="cx-field__label">{t('environmentValues.name', { defaultValue: 'Name' })}</span>
              <input value={fresh.name} onChange={e => setFresh({ ...fresh, name: e.target.value })} className="cx-input cx-input--mono" />
            </label>
            <label className="cx-field">
              <span className="cx-field__label">{t('environmentValues.description', { defaultValue: 'What it is for' })}</span>
              <input value={fresh.description} onChange={e => setFresh({ ...fresh, description: e.target.value })} className="cx-input" />
            </label>
            <label className="cx-field">
              <span className="cx-field__label">{t('environmentValues.value', { defaultValue: 'Value' })}</span>
              <input
                type={fresh.secret ? 'password' : 'text'}
                value={fresh.value || ''}
                onChange={e => setFresh({ ...fresh, value: e.target.value })}
                className="cx-input"
              />
            </label>
          </div>
        </SettingsSection>
      )}

      <div className="cx-table-card">
        <div className="overflow-x-auto">
          <table className="cx-table">
            <colgroup>
              <col style={{ width: '28%' }} />
              <col />
              <col style={{ width: '34%' }} />
              <col style={{ width: '84px' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{t('environmentValues.name', { defaultValue: 'Name' })}</th>
                <th scope="col">{t('environmentValues.description', { defaultValue: 'What it is for' })}</th>
                <th scope="col">{t('environmentValues.value', { defaultValue: 'Value' })}</th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  <span className="sr-only">{t('common.actions', { defaultValue: 'Actions' })}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {variableList.map(v => (
                <tr key={v.id} className={v.set ? undefined : 'cx-row--warn'}>
                  <td>
                    <span className="flex items-center gap-2 cx-mono" style={{ color: 'var(--apb-heading)' }} title={`\${${v.name}}`}>
                      {v.secret ? (
                        <KeyRound size={12} className="cx-muted flex-shrink-0" aria-label={t('environmentValueStatus.secret', { defaultValue: 'Secret' })} />
                      ) : (
                        <Eye size={12} className="cx-muted flex-shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">
                        ${'{'}
                        {v.name}
                        {'}'}
                      </span>
                    </span>
                  </td>
                  <td className="cx-muted" title={v.description}>
                    {v.description}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <input
                        type={v.secret ? 'password' : 'text'}
                        value={drafts[v.name] ?? (v.secret ? '' : v.value || '')}
                        placeholder={
                          v.set
                            ? v.secret
                              ? t('environmentValues.stored', { defaultValue: 'stored - type to replace' })
                              : ''
                            : t('environmentValues.needed', { defaultValue: 'needs a value' })
                        }
                        onChange={e => setDrafts({ ...drafts, [v.name]: e.target.value })}
                        aria-label={`${t('environmentValues.value', { defaultValue: 'Value' })} ${v.name}`}
                        className="cx-input"
                        style={v.set ? undefined : { borderColor: 'var(--cs-warn)' }}
                      />
                      {v.set ? (
                        <Check
                          size={14}
                          className="flex-shrink-0"
                          style={{ color: 'var(--cs-ok)' }}
                          aria-label={t('environmentValueStatus.set', { defaultValue: 'Set' })}
                        />
                      ) : (
                        <AlertTriangle
                          size={14}
                          className="flex-shrink-0"
                          style={{ color: 'var(--cs-warn)' }}
                          aria-label={t('environmentValues.needed', { defaultValue: 'needs a value' })}
                        />
                      )}
                    </div>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <span className="cx-table__actions">
                      <button
                        type="button"
                        onClick={() => save(v, drafts[v.name])}
                        disabled={!drafts[v.name]}
                        className="cx-btn cx-btn--icon"
                        title={t('common.save', { defaultValue: 'Save' })}
                        aria-label={t('common.save', { defaultValue: 'Save' })}
                      >
                        <Save size={13} />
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
              {variableList.length === 0 && (
                <tr>
                  <td colSpan={4}>
                    <CxEmpty title={t('environmentValueStatus.emptyTitle', { defaultValue: 'No values yet' })}>
                      {t('environmentValues.none', {
                        defaultValue: 'No values yet. They appear here on their own as soon as a setting references one, or after a sync.'
                      })}
                    </CxEmpty>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default EnvironmentVariablesPage;
