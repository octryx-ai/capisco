import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import { useInstanceDesign, instanceDesignStyle, useColorMode } from './instanceDesign';
import { workspacePageStyle } from './workspaceTheme';
import { AssistantProvider } from '../../assistant/AssistantProvider';
import Header from './Header';
import Footer from './Footer';
import TenantNotice from './TenantNotice';
import PiiMaskingNotice from '../../privacy/PiiMaskingNotice';
import CommandPalette from './CommandPalette';
import { HelpProvider } from '../../help/HelpProvider';
import HelpPanel from '../../help/HelpPanel';
import BannerStrip from '../../help/BannerStrip';
import { useAuth } from '../../context/AuthContext';
import { PageWindowHost } from '../../appbuilder/components/PageWindow';
import useWorkspaces from '../../hooks/useWorkspaces';
import './shell.css';

/*
 * Operational workspace shell:
 * - Full-width 44px command bar at the top (workspace switcher, brand, breadcrumbs, ⌘K search, tools)
 * - Navigation rail for the ACTIVE WORKSPACE: its start page, its applications,
 *   and the menu of the application that is open
 * - Full-bleed edge-to-edge workspace when editing in the App Builder Studio
 * - Precision 24px telemetry status bar along the bottom edge
 *
 * The workspace state lives here once (useWorkspaces) and is handed to the
 * header, the rail, the search and - via the outlet context - the start page.
 */
const RAIL_KEY = 'capisco.rail.collapsed';
const readCollapsed = () => {
  try { return localStorage.getItem(RAIL_KEY) === 'true'; } catch { return false; }
};

const Layout = () => {
  const workspace = useWorkspaces();
  const workspaceTheme = workspace.active?.theme;
  const instanceDesign = useInstanceDesign(workspaceTheme);
  const colorMode = useColorMode();
  const [sidebarOpen, setSidebarOpen] = useState(() => !readCollapsed());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [presentation, setPresentation] = useState({ preset: '', brand: '' });
  useEffect(() => {
    const update = (e) => setPresentation(e.detail || { preset: '', brand: '' });
    document.addEventListener('appbuilder-presentation', update);
    return () => document.removeEventListener('appbuilder-presentation', update);
  }, []);
  const [activeMenu, setActiveMenu] = useState('');
  const { user, logout } = useAuth();
  const location = useLocation();

  const isHome = location.pathname === '/' || location.pathname === '';
  const isStudio = /^\/appbuilder\/\d+\/edit(?:\/|$)/.test(location.pathname);
  // The Studio brings its own activity bar; a second (shell) rail beside it is noise.
  const showSidebar = !isStudio;

  // Collapse the navigation rail on narrow viewports so content stays usable.
  useEffect(() => {
    const media = window.matchMedia?.('(max-width: 640px)');
    if (!media) return;
    const collapse = () => { if (media.matches) setSidebarOpen(false); };
    collapse();
    media.addEventListener?.('change', collapse);
    return () => media.removeEventListener?.('change', collapse);
  }, [location.pathname]);

  // Give the App Builder Studio maximum canvas room when entering edit mode.
  useEffect(() => {
    if (isStudio) setSidebarOpen(false);
  }, [isStudio]);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((open) => {
      try { localStorage.setItem(RAIL_KEY, String(open)); } catch { /* private mode */ }
      return !open;
    });
  }, []);

  const studioRef = useRef(isStudio);
  studioRef.current = isStudio;
  // ⌘K / Ctrl+K opens the command palette from anywhere; "/" too when not typing.
  useEffect(() => {
    const onKey = (event) => {
      const typing = /^(input|textarea|select)$/i.test(event.target?.tagName || '') || event.target?.isContentEditable;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (event.key === '/' && !typing && !studioRef.current) {
        // In the App Builder Studio "/" belongs to its own Quick Insert; ⌘K stays global.
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { setPaletteOpen(false); }, [location.pathname, location.search]);

  useEffect(() => {
    const path = location.pathname.split('/')[1] || '';
    setActiveMenu(path);
  }, [location.pathname]);

  const outletContext = {
    setActiveMenu,
    activeMenu,
    user,
    workspace,
    openSearch: () => setPaletteOpen(true)
  };

  return (
    <AssistantProvider><HelpProvider>
      <div
        style={{ ...presentation.themeStyle, ...instanceDesignStyle(instanceDesign), ...workspacePageStyle(workspaceTheme, colorMode) }}
        className={`cs-shell ${presentation.preset === 'workbench' ? 'apb-workbench-shell' : ''}`}
        data-studio={isStudio ? 'true' : undefined}
      >
        <BannerStrip />
        <Header
          presentationPreset={presentation.preset}
          brandLabel={presentation.brand}
          user={user}
          activeMenu={activeMenu}
          logout={logout}
          showSidebar={showSidebar}
          sidebarOpen={sidebarOpen}
          toggleSidebar={toggleSidebar}
          openSearch={() => setPaletteOpen(true)}
          workspace={workspace}
        />
        <div className="cs-body">
          {showSidebar && (
            <Sidebar
              sidebarOpen={sidebarOpen}
              brandLabel={presentation.brand}
              presentationPreset={presentation.preset}
              primaryNavigation={presentation.primaryNavigation}
              toggleSidebar={toggleSidebar}
              activeMenu={activeMenu}
              setActiveMenu={setActiveMenu}
              user={user}
              workspace={workspace}
            />
          )}
          <div className="cs-main">
            <main className="cs-content" data-studio={isStudio ? 'true' : undefined} data-home={isHome ? 'true' : undefined}>
              {!isStudio && <TenantNotice />}
              <PiiMaskingNotice enabled={Boolean(user)} />
              <Outlet context={outletContext} />
            </main>
          </div>
          <HelpPanel />
        </div>
        {/* Pages a link opens as a window, over the current page. */}
        <PageWindowHost />
        <Footer user={user} />
        {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} workspace={workspace} />}
      </div>
    </HelpProvider></AssistantProvider>
  );
};

export default Layout;
