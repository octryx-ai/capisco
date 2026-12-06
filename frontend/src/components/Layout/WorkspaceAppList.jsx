import React from 'react';
import { Link } from 'react-router-dom';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import { applicationName } from '../../utils/applicationText';

/** The applications of the active workspace; the open one unfolds its own navigation under its entry. */
const WorkspaceAppList = ({ apps, openAppId, activePath, sidebarOpen, translate, onOpen, appNavigation }) => (
  <div className="cs-nav-group">
    <div className="cs-section" role="heading" aria-level={2}>
      <span>{translate('shell.inThisWorkspace', 'In this workspace')}</span>
    </div>
    <ul>
      {apps.map((app) => {
        const open = openAppId !== null && String(openAppId) === String(app.id);
        return (
          <li key={app.id} className={open ? 'cs-ws-app is-open' : 'cs-ws-app'}>
            <Link
              to={app.type === 'EXTERNAL' ? `/external-app/${app.id}` : (app.startPath || '/')}
              onClick={() => onOpen(app)}
              className="cs-item"
              aria-current={open && activePath === app.startPath ? 'page' : undefined}
              data-open={open || undefined}
              title={!sidebarOpen ? applicationName(translate, app) : undefined}
            >
              <AppIcon icon={app.icon} fallback="LayoutDashboard" size={15} />
              {sidebarOpen && <span>{applicationName(translate, app)}</span>}
            </Link>
            {open && sidebarOpen && <div className="cs-ws-appnav">{appNavigation}</div>}
          </li>
        );
      })}
    </ul>
  </div>
);

export default WorkspaceAppList;
