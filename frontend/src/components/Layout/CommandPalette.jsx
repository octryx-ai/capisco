import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Search, CornerDownLeft, History, LayoutGrid, FileText, Wrench } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { cachedGet } from '../../utils/apiCache';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { applicationName } from '../../utils/applicationText';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import { readRecent, relativeTime } from './recent';
import { WorkspaceTile } from './WorkspaceSwitcher';
import { menuLabel } from './menuText';
import { workspaceStartPath, workspaceText } from '../../hooks/useWorkspaces';

/* Search opens applications and pages in the active workspace, using the server's role-filtered menu. Workspace matches switch context. */
const flatten = (nodes, out = []) => {
  (nodes || []).forEach(node => {
    if (!node || node.visible === false) return;
    if (node.path && node.path !== '/' && !node.external) out.push(node);
    flatten(node.children, out);
  });
  return out;
};

const matches = (haystack, query) => {
  const text = haystack.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every(token => text.includes(token));
};

const CommandPalette = ({ onClose, workspace }) => {
  const navigate = useNavigate();
  const { user, getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const [sources, setSources] = useState({ applications: [], menu: [] });
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useEffect(() => {
    let active = true;
    const backendUrl = getBackendUrl();
    Promise.allSettled([cachedGet(`${backendUrl}/api/applications/mine`, getApiHeaders()), cachedGet(`${backendUrl}/api/menu`, getApiHeaders())]).then(
      ([apps, menu]) => {
        if (!active) return;
        setSources({
          applications: apps.status === 'fulfilled' && Array.isArray(apps.value) ? apps.value : [],
          menu: menu.status === 'fulfilled' && Array.isArray(menu.value) ? menu.value : []
        });
      }
    );
    return () => {
      active = false;
    };
  }, [getBackendUrl, getApiHeaders]);

  const activeWorkspace = workspace?.active || null;
  const entries = useMemo(() => {
    const label = node => menuLabel(translate, node) || node.path;
    const inWorkspace = activeWorkspace ? new Set(activeWorkspace.applications.map(app => String(app.id))) : null;
    const scoped = inWorkspace ? sources.applications.filter(app => inWorkspace.has(String(app.id))) : sources.applications;
    const apps = scoped.map(app => ({
      kind: 'app',
      id: `app-${app.id}`,
      title: applicationName(translate, app),
      hint: translate('shell.application', 'Application'),
      path: app.type === 'EXTERNAL' ? `/external-app/${app.id}` : app.startPath || '/',
      app
    }));
    const seen = new Set();
    const pages = scoped
      .flatMap(app =>
        flatten(app.menu).map(node => ({
          kind: 'page',
          id: `page-${app.id}-${node.id ?? node.path}`,
          title: label(node),
          hint: applicationName(translate, app),
          path: node.path,
          app
        }))
      )
      .filter(e => (seen.has(e.path) ? false : seen.add(e.path)));
    const showAdmin = !activeWorkspace || activeWorkspace.builtIn;
    const admin = showAdmin
      ? flatten(sources.menu)
          .filter(node => !seen.has(node.path))
          .map(node => ({
            kind: 'admin',
            id: `admin-${node.id ?? node.path}`,
            title: label(node),
            hint: translate('shell.administration', 'Administration'),
            path: node.path
          }))
      : [];
    const workspaces = (workspace?.workspaces || [])
      .filter(ws => !activeWorkspace || ws.key !== activeWorkspace.key)
      .map(ws => ({
        kind: 'workspace',
        id: `ws-${ws.key}`,
        title: workspaceText(translate, ws, 'name'),
        path: '/',
        workspace: ws,
        hint: translate('shell.switchToWorkspace', 'Switch workspace')
      }));
    return { apps, pages, admin, workspaces };
  }, [sources, translate, activeWorkspace, workspace?.workspaces]);

  const groups = useMemo(() => {
    const q = query.trim();
    if (!q) {
      const inWorkspace = activeWorkspace ? new Set(activeWorkspace.applications.map(app => String(app.id))) : null;
      const recent = readRecent(user?.username)
        .filter(e => !inWorkspace || e.appId == null || inWorkspace.has(String(e.appId)))
        .map(e => ({
          kind: 'recent',
          id: `recent-${e.path}`,
          title: e.title,
          hint: e.app ? `${e.app} · ${relativeTime(e.at)}` : relativeTime(e.at),
          path: e.path,
          appId: e.appId
        }));
      return [
        { id: 'recent', label: translate('shell.recent', 'Recently opened'), items: recent.slice(0, 5) },
        { id: 'apps', label: translate('shell.applications', 'Applications'), items: entries.apps },
        // Switching workspace by keyboard happens here (the switcher has no shortcut of its own).
        { id: 'workspaces', label: translate('shell.otherWorkspaces', 'Other workspaces'), items: entries.workspaces }
      ].filter(g => g.items.length);
    }
    const hit = e => matches(`${e.title} ${e.hint}`, q);
    return [
      { id: 'apps', label: translate('shell.applications', 'Applications'), items: entries.apps.filter(hit) },
      { id: 'pages', label: translate('shell.pages', 'Pages'), items: entries.pages.filter(hit).slice(0, 30) },
      { id: 'admin', label: translate('shell.administration', 'Administration'), items: entries.admin.filter(hit).slice(0, 15) },
      { id: 'workspaces', label: translate('shell.otherWorkspaces', 'Other workspaces'), items: entries.workspaces.filter(hit) }
    ].filter(g => g.items.length);
  }, [query, entries, translate, user, activeWorkspace]);

  const flat = groups.flatMap(g => g.items);
  useEffect(() => {
    setSelected(0);
  }, [query]);
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const open = entry => {
    if (!entry) return;
    if (entry.kind === 'workspace') {
      sessionStorage.removeItem('currentAppId');
      workspace?.setActive(entry.workspace.key);
      onClose();
      navigate(workspaceStartPath(entry.workspace));
      return;
    }
    const appId = entry.app?.id ?? entry.appId;
    if (appId != null) sessionStorage.setItem('currentAppId', String(appId));
    onClose();
    navigate(entry.path);
  };

  const onKeyDown = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelected(i => Math.min(i + 1, flat.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected(i => Math.max(i - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      open(flat[selected]);
    }
  };

  const icon = entry => {
    if (entry.kind === 'app') return <AppIcon icon={entry.app.icon} fallback="LayoutGrid" size={16} color={entry.app.color || '#2f5ba8'} />;
    if (entry.kind === 'recent') return <History size={16} />;
    if (entry.kind === 'workspace') return <WorkspaceTile workspace={entry.workspace} />;
    if (entry.kind === 'admin') return <Wrench size={16} />;
    return entry.app ? <FileText size={16} /> : <LayoutGrid size={16} />;
  };

  let index = -1;
  return createPortal(
    <div
      className="cs-palette-backdrop"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cs-palette" role="dialog" aria-modal="true" aria-label={translate('shell.search', 'Search applications and pages')}>
        <div className="cs-palette-input">
          <Search size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={
              activeWorkspace
                ? translate('shell.searchInWorkspace', 'Search in {workspace}…', { workspace: workspaceText(translate, activeWorkspace, 'name') })
                : translate('shell.searchPlaceholder', 'Search applications and pages…')
            }
            role="combobox"
            aria-expanded="true"
            aria-controls="cs-palette-list"
            aria-activedescendant={flat[selected] ? `cs-opt-${flat[selected].id}` : undefined}
          />
          <kbd className="cs-kbd">Esc</kbd>
        </div>
        <ul className="cs-palette-list" id="cs-palette-list" role="listbox" ref={listRef}>
          {groups.map(group => (
            <li key={group.id} role="presentation">
              <div className="cs-palette-group">{group.label}</div>
              <ul role="group" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {group.items.map(entry => {
                  index += 1;
                  const mine = index;
                  return (
                    <li
                      key={entry.id}
                      id={`cs-opt-${entry.id}`}
                      role="option"
                      aria-selected={mine === selected}
                      className="cs-palette-item"
                      onMouseMove={() => setSelected(mine)}
                      onClick={() => open(entry)}
                    >
                      {icon(entry)}
                      <span>{entry.title}</span>
                      <small>{entry.hint}</small>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
          {flat.length === 0 && (
            <li className="cs-palette-empty" role="presentation">
              {query ? translate('shell.noResults', 'Nothing found for “{query}”', { query }) : translate('common.loading', 'Loading…')}
            </li>
          )}
        </ul>
        <div className="cs-palette-foot">
          <span>
            <kbd className="cs-kbd">↑</kbd> <kbd className="cs-kbd">↓</kbd> {translate('shell.navigate', 'navigate')}
          </span>
          <span>
            <kbd className="cs-kbd">
              <CornerDownLeft size={10} style={{ display: 'inline' }} />
            </kbd>{' '}
            {translate('shell.open', 'open')}
          </span>
          <span>
            <kbd className="cs-kbd">Esc</kbd> {translate('common.close', 'close')}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default CommandPalette;
