import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { permittedNavigationPaths } from '../../utils/primaryNavigation';
import { resolveIcon } from '../../utils/AppIcon';
import { IconField, JsonListEditor, PropField } from '../props';
import { resolveI18n } from '../../utils/textResolve';

export const PrimaryNavigationEditor: React.FC<{ value: string; onChange: (value: string) => void }> = ({ value, onChange }) => {
  const { t } = useTranslation();
  const { pageId } = useParams<{ pageId: string }>();
  const { getBackendUrl, getApiHeaders, user } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [catalogue, setCatalogue] = useState<{ pageId?: string; user?: unknown; status: 'loading' | 'ready' | 'failed' | 'unassigned'; paths: any[] }>({
    status: 'loading',
    paths: []
  });
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setCatalogue({ pageId, user, status: 'loading', paths: [] });
    if (!pageId || !/^\d+$/.test(pageId)) {
      setCatalogue({ pageId, user, status: 'unassigned', paths: [] });
      return () => {
        active = false;
        controller.abort();
      };
    }
    const config = { headers: getApiHeaders(), withCredentials: true, signal: controller.signal };
    Promise.all([
      axios.get(`${getBackendUrl()}/api/applications/mine`, config),
      axios.get(`${getBackendUrl()}/api/appbuilder/v2/pages/${encodeURIComponent(pageId)}/layout`, config)
    ])
      .then(([applications, page]) => {
        if (!active) return;
        if (!Array.isArray(applications.data) || !page.data || typeof page.data !== 'object') throw new Error('Invalid navigation catalogue');
        const applicationId = page.data.applicationId;
        const app = applicationId == null ? undefined : applications.data.find(item => item && String(item.id) === String(applicationId));
        setCatalogue({ pageId, user, status: app ? 'ready' : 'unassigned', paths: permittedNavigationPaths(app?.menu) });
      })
      .catch(() => {
        if (active) setCatalogue({ pageId, user, status: 'failed', paths: [] });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [pageId, attempt, getBackendUrl, getApiHeaders, user]);
  const current = catalogue.pageId === pageId && catalogue.user === user ? catalogue : { status: 'loading', paths: [] };
  const paths = current.paths;
  return (
    <div className="apb-primary-navigation" data-prop-field>
      {current.status === 'loading' && (
        <p role="status" className="apb-prop-field__hint">
          {t('workbench.navigationLoading', { defaultValue: 'Loading menu paths…' })}
        </p>
      )}
      {current.status === 'failed' && (
        <div role="alert" className="apb-prop-field__error">
          <p>{t('workbench.navigationLoadFailed', { defaultValue: 'Menu paths could not be loaded.' })}</p>
          <button type="button" className="apb-prop-link" onClick={() => setAttempt(previous => previous + 1)}>
            {t('assistant.retry')}
          </button>
        </div>
      )}
      {current.status === 'unassigned' && (
        <p role="status" className="apb-prop-field__hint">
          {t('workbench.navigationNoApplication', { defaultValue: 'This page is not assigned to an available application.' })}
        </p>
      )}
      <JsonListEditor
        label={t('workbench.navigationTitle')}
        hint={t('workbench.navigationScope')}
        value={value}
        onChange={onChange}
        datalistId="primary-navigation-paths"
        fieldOptions={paths.map(item => item.path)}
        rowsOpen={false}
        newRow={() => ({ path: '', label: '', icon: 'Folder' })}
        rowTitle={(row, index) => resolveI18n(String(row.label || ''), t) || String(row.path || '') || t('workbench.navigationItem', { n: index + 1 })}
        columns={[
          { key: 'path', label: t('workbench.navigationPath'), type: 'field', wide: true },
          { key: 'label', label: t('workbench.editor.label'), wide: true }
        ]}
        renderRowExtras={(row, _index, update) => (
          <>
            <IconField label={t('workbench.editor.icon')} value={String(row.icon || '')} onChange={icon => update({ ...row, icon })} />
            {row.icon && !resolveIcon(row.icon).Component && (
              <p role="alert" className="apb-prop-field__error">
                {t('workbench.invalidIcon')}
              </p>
            )}
            <PropField label={t('workbench.navigationFilters', { defaultValue: 'Carry filters (comma separated)' })}>
              <input
                type="text"
                value={Array.isArray(row.filterParams) ? row.filterParams.join(', ') : ''}
                placeholder="tenant, date_from, date_to"
                onChange={event =>
                  update({
                    ...row,
                    filterParams: event.target.value
                      .split(',')
                      .map(part => part.trim())
                      .filter(Boolean)
                  })
                }
              />
            </PropField>
          </>
        )}
      />
    </div>
  );
};
