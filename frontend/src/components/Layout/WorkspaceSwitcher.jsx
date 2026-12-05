import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, Search, Check } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import { workspaceIconColor, workspaceStartPath, workspaceText } from '../../hooks/useWorkspaces';

/*
 * Top-bar workspace switcher: names the active workspace and lists the others, Administration grouped apart.
 * No own shortcut (Ctrl+Shift+W closes the window); keyboard users switch through Cmd+K.
 */
export const WorkspaceTile = ({ workspace, size = 20 }) => (
  <span
    className="cs-ws-tile"
    data-size={size > 24 ? 'lg' : undefined}
    aria-hidden="true"
    style={{ backgroundColor: workspace.color, color: workspaceIconColor(workspace.color) }}
  >
    <AppIcon icon={workspace.icon} fallback="LayoutGrid" size={size > 24 ? 20 : 12} color="currentColor" />
  </span>
);

const WorkspaceSwitcher = ({ workspaces, active, onSelect }) => {
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const isAdmin = Boolean(hasRole?.('ADMIN'));
  const { translate } = useDynamicTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState({ top: 48, left: 8 });
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const inputRef = useRef(null);

  const canSwitch = workspaces.length > 1 || isAdmin;

  useEffect(() => {
    if (!open) {
      setQuery('');
      return undefined;
    }
    const box = triggerRef.current?.getBoundingClientRect();
    if (box) setPosition({ top: box.bottom + 6, left: Math.max(8, box.left) });
    requestAnimationFrame(() => inputRef.current?.focus());
    const onKey = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointer = event => {
      if (popoverRef.current?.contains(event.target) || triggerRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [open]);

  const q = query.trim().toLowerCase();
  const matching = useMemo(
    () =>
      q
        ? workspaces.filter(ws => `${workspaceText(translate, ws, 'name')} ${workspaceText(translate, ws, 'description')} ${ws.name}`.toLowerCase().includes(q))
        : workspaces,
    [workspaces, q]
  );
  const work = matching.filter(ws => !ws.builtIn);
  const admin = matching.filter(ws => ws.builtIn);

  if (!active) return null;

  const choose = ws => {
    setOpen(false);
    sessionStorage.removeItem('currentAppId');
    onSelect(ws.key);
    navigate(workspaceStartPath(ws));
  };

  const summary = ws => {
    const count = translate('shell.workspaceAppCount', '{count} applications', { count: ws.applications.length });
    const description = workspaceText(translate, ws, 'description');
    return description ? `${description} · ${count}` : count;
  };

  const row = ws => {
    const current = ws.key === active.key;
    return (
      <li key={ws.key}>
        <button type="button" className="cs-ws-row" data-active={current || undefined} aria-current={current ? 'true' : undefined} onClick={() => choose(ws)}>
          <WorkspaceTile workspace={ws} size={36} />
          <span className="cs-ws-row-text">
            <strong>{workspaceText(translate, ws, 'name')}</strong>
            <small>{summary(ws)}</small>
          </span>
          {current ? (
            <span className="cs-ws-row-trail">
              <Check size={14} />
              {translate('shell.current', 'current')}
            </span>
          ) : ws.builtIn ? (
            <span className="cs-ws-row-trail">ADMIN</span>
          ) : null}
        </button>
      </li>
    );
  };

  const label = translate('shell.switchWorkspace', 'Switch workspace');

  if (!canSwitch) {
    return (
      <span className="cs-ws-trigger is-static" title={workspaceText(translate, active, 'description') || workspaceText(translate, active, 'name')}>
        <WorkspaceTile workspace={active} />
        <span className="cs-ws-name">{workspaceText(translate, active, 'name')}</span>
      </span>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="cs-ws-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        title={label}
        onClick={() => setOpen(value => !value)}
      >
        <WorkspaceTile workspace={active} />
        <span className="cs-ws-name">{workspaceText(translate, active, 'name')}</span>
        <ChevronDown size={14} className="cs-ws-chev" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            className="cs-switcher-popover cs-ws-popover"
            role="dialog"
            aria-label={label}
            style={{ top: position.top, left: position.left }}
          >
            <label className="cs-switcher-search">
              <Search size={14} aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder={translate('shell.searchWorkspace', 'Search workspaces…')}
                aria-label={translate('shell.searchWorkspace', 'Search workspaces…')}
              />
              <kbd className="cs-kbd">Esc</kbd>
            </label>

            <div className="cs-switcher-body">
              {work.length > 0 && (
                <>
                  <div className="cs-switcher-group-label">{translate('shell.myWorkspaces', 'My workspaces')}</div>
                  <ul className="cs-switcher-list">{work.map(row)}</ul>
                </>
              )}
              {admin.length > 0 && (
                <>
                  <div className="cs-switcher-group-label cs-ws-divided">{translate('shell.administration', 'Administration')}</div>
                  <ul className="cs-switcher-list">{admin.map(row)}</ul>
                </>
              )}
              {matching.length === 0 && <div className="cs-switcher-empty">{translate('shell.noWorkspace', 'No workspace matches “{query}”.', { query })}</div>}
            </div>

            <div className="cs-ws-foot">
              <span>{translate('shell.workspaceVisibility', 'You only see workspaces with at least one application you may open.')}</span>
              {isAdmin && (
                <Link to="/workspaces" onClick={() => setOpen(false)}>
                  {translate('shell.manageWorkspaces', 'Manage workspaces')}
                </Link>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default WorkspaceSwitcher;
