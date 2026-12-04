import React from 'react';
import { Link } from 'react-router-dom';
import { History } from 'lucide-react';
import { relativeTime } from '../Layout/recent';

export default function WorkspaceRecentPages({ translate, workspaceRecent }) {
  return (
    <div className="cs-panel">
      <h2>
        <span className="cs-panel-title">
          <History size={13} />
          {translate('shell.recent', 'Recently opened')}
        </span>
      </h2>
      {workspaceRecent.length > 0 ? (
        <ul>
          {workspaceRecent.slice(0, 6).map((entry) => (
            <li key={entry.path}>
              <Link
                to={entry.path}
                className="cs-row"
                title={entry.app ? `${entry.app} › ${entry.title}` : entry.title}
                onClick={() => { if (entry.appId != null) sessionStorage.setItem('currentAppId', String(entry.appId)); }}
              >
                <span className="cs-row-main">
                  <strong>{entry.title}</strong>
                  {entry.app && <em>{entry.app}</em>}
                </span>
                <small>{relativeTime(entry.at)}</small>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cs-empty">{translate('start.noRecentWorkspace', 'Pages you open in this workspace appear here.')}</p>
      )}
    </div>
  );
}
