import React from 'react';
import { ExternalLink } from 'lucide-react';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import { applicationName, applicationDescription } from '../../utils/applicationText';
import { applicationAreas, VISIBLE_AREAS } from './applicationAreas';
import { relativeTime } from '../Layout/recent';
import { menuLabel } from '../Layout/menuText';

export default function WorkspaceApplications({
  translate,
  filter,
  visible,
  applications,
  loadingWorkspace,
  lastOpened,
  openApplication,
  openArea,
  platformSections
}) {
  return (
    <section aria-labelledby="cs-apps-label">
      <h2 className="cs-label" id="cs-apps-label">
        {translate('start.applicationsInWorkspace', 'Applications in this workspace')}
        <span>{filter ? `${visible.length} / ${applications.length}` : applications.length || ''}</span>
      </h2>

      {loadingWorkspace && (
        <div className="cs-panel" aria-busy="true" aria-label={translate('common.loading', 'Loading…')}>
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="cs-skeleton cs-ws-skeleton-row" />
          ))}
        </div>
      )}

      {!loadingWorkspace && visible.length > 0 && (
        <div className="cs-ws-table-wrap">
          <table className="cs-ws-table">
            <thead>
              <tr>
                <th scope="col">{translate('start.colApplication', 'Application')}</th>
                <th scope="col">{translate('start.colAreas', 'Areas')}</th>
                <th scope="col" className="is-right">
                  {translate('start.colLastOpened', 'Last opened')}
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map(app => {
                const name = applicationName(translate, app);
                const areas = app.type === 'EXTERNAL' ? [] : applicationAreas(app.menu);
                const shown = areas.slice(0, VISIBLE_AREAS);
                const more = areas.length - shown.length;
                const last = lastOpened.get(String(app.id));
                return (
                  <tr key={app.id}>
                    <td>
                      <button type="button" className="cs-ws-app-cell" onClick={() => openApplication(app)}>
                        <span className="cs-ws-app-icon">
                          <AppIcon icon={app.icon} fallback="LayoutGrid" size={16} color="currentColor" />
                        </span>
                        <span className="cs-row-main">
                          <strong>
                            {name}
                            {app.type === 'EXTERNAL' && <ExternalLink size={12} aria-label={translate('start.external', 'opens externally')} />}
                          </strong>
                          {app.description && <em>{applicationDescription(translate, app)}</em>}
                        </span>
                      </button>
                    </td>
                    <td>
                      {shown.length > 0 ? (
                        <nav className="cs-tile-areas" aria-label={translate('start.areasOf', 'Areas of {name}', { name })}>
                          {shown.map(area => {
                            const label = menuLabel(translate, area);
                            return (
                              <button key={area.id} type="button" className="cs-tag" onClick={() => openArea(app, area)} title={label}>
                                {label}
                              </button>
                            );
                          })}
                          {more > 0 && (
                            <button type="button" className="cs-tag is-more" onClick={() => openApplication(app)}>
                              {translate('start.moreAreas', '+{count} more', { count: more })}
                            </button>
                          )}
                        </nav>
                      ) : (
                        <span className="cs-ws-dash">–</span>
                      )}
                    </td>
                    <td className="is-right cs-ws-mono">{last ? relativeTime(last) : '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!loadingWorkspace && applications.length === 0 && (
        <div className="cs-panel">
          <p className="cs-empty">{translate('start.noApplications', 'No applications available for your roles.')}</p>
        </div>
      )}
      {!loadingWorkspace && applications.length > 0 && visible.length === 0 && platformSections.length === 0 && (
        <div className="cs-panel">
          <p className="cs-empty">{translate('start.noMatch', 'No application matches “{query}”.', { query: filter })}</p>
        </div>
      )}
    </section>
  );
}
