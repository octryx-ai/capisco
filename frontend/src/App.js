import React, { Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { BASE_PATH } from './basePath';
import { AuthProvider } from './context/AuthContext';
import { ConfirmProvider } from './context/ConfirmContext';
import Layout from './components/Layout/Layout';
import AssistantPage from './assistant/AssistantPage';
const AssistantAccessSettings = React.lazy(() => import('./assistant/AssistantAccessSettings'));
import StartPage from './components/Start/StartPage';
import UserManagement from './components/system/Users/UserManagement';
const InstanceDesignSettings = React.lazy(() => import('./components/Settings/InstanceDesignSettings'));
const WorkspacesAdmin = React.lazy(() => import('./components/Workspaces/WorkspacesAdmin'));
const WorkspaceSettingsPage = React.lazy(() => import('./components/WorkspaceSettings/WorkspaceSettingsPage'));
import UserSettings from './components/Settings/UserSettings';
import ProfilePage from './components/Profile/ProfilePage';
import LoginPage from './components/Login/LoginPage';
import NotFound from './components/Layout/NotFound/NotFound';
import ForbiddenPage from './components/Layout/NotFound/ForbiddenPage';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RoleBasedRoute } from './components/RoleBasedRoute';
import { ontologyRoutes } from './routes/ontologyRoutes';

// Import i18n configuration
import './i18n';

// Help pages and banners: the reader is light; the administration (and with
// it TipTap) is only loaded by whoever opens it.
import HelpReaderPage from './help/HelpReaderPage';
import HelpShell from './help/HelpShell';
const BannersPage = React.lazy(() => import('./components/system/banners/BannersPage'));
const MessagingPage = React.lazy(() => import('./components/system/messaging/MessagingPage'));
const MessagingReturnPage = React.lazy(() => import('./components/system/messaging/MessagingReturnPage'));
const PersonalDataPage = React.lazy(() => import('./components/system/privacy/PersonalDataPage'));
const HelpPagesPage = React.lazy(() => import('./components/system/help/HelpPagesPage'));
const HelpPageEditor = React.lazy(() => import('./components/system/help/HelpPageEditor'));
import GroupManagement from './components/system/Groups/GroupManagement';
import RoleManagement from './components/system/Roles/RoleManagement';
import TenantManagement from './components/system/Tenants/TenantManagement';
import AuthConfig from './components/system/Authentication/AuthConfig';
import ACLManagement from './components/system/ACL/ACLManagement';
import OAuthCallbackHandler from './components/system/Authentication/OAuthCallbackHandler';
import ApplicationManagement from './components/system/applications/ApplicationManagement';
import AuditLogView from './components/system/AuditLog/AuditLogView';
import DataSourceManagement from './components/DataManagement/DataSource/DataSourceManagement';
import CloudAccountManagement from './components/DataManagement/CloudAccounts/CloudAccountManagement';
import DatasetManagement from './components/DataManagement/DataSet/DatasetManagement';
import SchemaModellingPage from './components/DataManagement/Modelling/SchemaModellingPage';
import Housekeeping from './components/system/Housekeeping';
import WorkbenchPage from './components/DataManagement/Workbench/WorkbenchPage';
import LanguageManagementPage from './components/system/LanguageManagement/LanguageManagementPage';
import ScriptManagement from './components/script/ScriptManagement';

import SmartCatchAll from './components/modules/SmartCatchAll';
import McpConsentPage from './components/Mcp/McpConsentPage';
import ExternalAppView from './components/modules/ExternalAppView';
import CustomWidgetsPage from './components/AppBuilder/CustomWidgetsPage';
import DialogLibraryPage from './components/AppBuilder/DialogLibraryPage';

// Import workflow components
import WorkflowManagement from './components/Workflow/WorkflowManagement';
import WorkflowMonitor from './components/Workflow/WorkflowMonitor';
import ServiceConnectionsPage from './components/system/ServiceConnectionsPage';
import QueryMonitor from './components/system/QueryMonitor';
import StagingPage from './components/system/StagingPage';
import ComponentDocsPage from './components/system/ComponentDocsPage';
import EnvironmentVariablesPage from './components/system/EnvironmentVariablesPage';
import BusinessCalendarsPage from './components/system/BusinessCalendarsPage';
import WorkflowEditor from './components/Workflow/WorkflowEditor';
import ApprovalInbox from './components/Workflow/ApprovalInbox';
import ActionButtons from './components/Workflow/ActionButtons';
import AppBuilder from './appbuilder/AppBuilder';
import AppBuilderViewer from './appbuilder/AppBuilderViewer';
import { PageWindowFrame } from './appbuilder/components/PageWindow';
import AppBuilderPages from './components/AppBuilder/AppBuilderPages';
import { ListManagement as ReferenceLists } from './appbuilder/components/ListManagement';
// Reports: own area next to the App Builder, sharing its core; loaded on first use.
import { isRenderLocation } from './reports/print/runtime';
const ReportsPage = React.lazy(() => import('./reports/list/ReportsPage'));
const ReportBuilder = React.lazy(() => import('./reports/workspace/ReportBuilder'));
const BrandProfilesPage = React.lazy(() => import('./reports/brand/BrandProfilesPage'));
const ReportPrintPage = React.lazy(() => import('./reports/print/ReportPrintPage'));
const ReportRenderApp = React.lazy(() => import('./reports/print/ReportRenderApp'));

// Import List Manager components
import ListManagement from './components/listmanager/ListManagement';

// Four-eyes approval queue
import ApprovalQueue from './components/approvals/ApprovalQueue';

import { ToastContainer } from 'react-toastify';
import { Loading } from './components/ui';
import { translate } from './appbuilder/utils/translate';
import { useTranslation } from 'react-i18next';
import 'react-toastify/dist/ReactToastify.css';

// Import route permission data (based on menu configuration)
// Removed unused imports for route permission extraction; using explicit mapping below

// Extract route permissions from the menu configuration
const routePermissions = {
  // Common routes - no special permissions
  '/profile': [],
  '/settings': [],
  '/help': [],
  // Everyone reads help; only an administrator writes it or puts a banner up.
  '/system/banners': ['ADMIN'],
  '/system/personal-data': ['ADMIN'],
  '/system/help': ['ADMIN'],

  // Admin routes
  '/users': ['ADMIN'],
  '/groups': ['ADMIN'],
  '/roles': ['ADMIN'],
  '/tenants': ['ADMIN'],
  '/auth-settings': ['ADMIN'],
  '/acl-management': ['ADMIN'],
  // Every setting on this page decides what stops existing, and one of them
  // decides how far back anybody can still look. Not a preference.
  '/housekeeping': ['ADMIN'],
  '/menu-management': ['ADMIN'],
  '/applications-management': ['ADMIN'],
  '/audit-log': ['ADMIN'],
  '/data-management/datasources': ['ADMIN'],
  '/data-management/datasets': ['ADMIN', 'USER'],
  // Reading a schema exposes function bodies, which routinely hold the business
  // logic somebody would most like to read - so this sits with the data source
  // administration it reads through, not with the datasets.
  '/data-management/modelling': ['ADMIN'],
  // A console over arbitrary SQL cannot carry a tenant condition honestly - the
  // statement is written by the person running it. So it is limited to the
  // people who reach the database directly anyway, rather than pretending.
  '/data-management/workbench': ['ADMIN'],
  '/language-management': ['ADMIN'],
  '/scripts': ['ADMIN', 'USER'],
  '/list-manager': ['ADMIN', 'USER'],
  // Reports like the App Builder: creating is ADMIN (server-side), editing follows the page's EDIT right.
  '/reports': ['ADMIN', 'USER'],
  // Report designs (logos, colours, fonts) are maintained by administrators only.
  '/reports/brands': ['ADMIN'],
  '/approvals': [] // four-eyes approvals: any logged-in user (filtered server-side)
};

/**
 * The toast area's own translated label (react-toastify's default "Notifications Alt+T" is English). It is a component
 * so the hook re-renders it on a language change, which App itself does not.
 */
function ToastRegion() {
  const { t } = useTranslation();
  return (
    <ToastContainer
      position="top-right"
      autoClose={3000}
      hideProgressBar={false}
      newestOnTop={false}
      closeOnClick
      rtl={false}
      pauseOnFocusLoss
      draggable
      pauseOnHover
      theme="light"
      aria-label={t('app.notificationRegion', { defaultValue: 'Notifications' })}
    />
  );
}

/**
 * The report print route opened by the PDF renderer with a one-time ticket (?rt=): no sign-in shell at all - the
 * page authenticates with the render session only. Decided once, at load.
 */
const RENDER_MODE = typeof window !== 'undefined' && isRenderLocation(window.location);

function App() {
  if (RENDER_MODE) {
    return (
      <Suspense fallback={null}>
        <ReportRenderApp />
      </Suspense>
    );
  }
  return (
    <AuthProvider>
      <ConfirmProvider>
        <Suspense
          fallback={
            <div className="flex items-center justify-center h-screen">
              <Loading label={translate('app.loading', 'Loading...')} />
            </div>
          }
        >
          <Router basename={BASE_PATH || undefined}>
            <ToastRegion />
            <Routes>
              {/* Public login route */}
              <Route path="/login" element={<LoginPage />} />
              {/* OAuth return path: the provider redirect URI the backend sends ({baseUrl}/login/oauth2/code/<id>).
                Relative to the router basename, so a redirect URI that names the base path lands here too. */}
              <Route path="/login/oauth2/code/:providerId" element={<OAuthCallbackHandler />} />
              <Route path="/oauth2/authorize" element={<OAuthCallbackHandler />} />

              {/* Add Forbidden Page */}
              <Route path="/forbidden" element={<ForbiddenPage />} />

              {/* Protected routes */}
              <Route element={<ProtectedRoute />}>
                {/* MCP sign-in consent (OAuth authorization endpoint): signed in, full screen, no navigation */}
                <Route path="/mcp/authorize" element={<McpConsentPage />} />
                {/* A page shown in a page window: without sidebar and header (utils/pageWindow). */}
                <Route path="/appbuilder/:pageId/window" element={<PageWindowFrame />} />
                {/* A published report as print pages in the reader's own session (?p.<name>=...): no menu, no header. */}
                <Route
                  path="/reports/:pageId/print"
                  element={
                    <React.Suspense fallback={null}>
                      <ReportPrintPage />
                    </React.Suspense>
                  }
                />
                {/*
                 * Full-page help: readers in a frame of its own, an administrator
                 * inside the platform (with "Edit") - see HelpShell.
                 */}
                <Route path="/help" element={<HelpShell />}>
                  <Route index element={<HelpReaderPage />} />
                  <Route path=":slug" element={<HelpReaderPage />} />
                </Route>
                <Route path="/" element={<Layout />}>
                  <Route index element={<StartPage />} />

                  {/* Common routes - no special permissions */}
                  <Route path="assistant" element={<AssistantPage />} />
                  <Route element={<RoleBasedRoute requiredRoles={['ADMIN']} />}>
                    <Route
                      path="assistant-settings"
                      element={
                        <React.Suspense fallback={null}>
                          <AssistantAccessSettings />
                        </React.Suspense>
                      }
                    />
                  </Route>
                  <Route path="profile" element={<ProfilePage />} />
                  {/* A workspace's own settings: members and administrators; the server checks every request. */}
                  <Route
                    path="workspaces/:key/settings"
                    element={
                      <React.Suspense fallback={null}>
                        <WorkspaceSettingsPage />
                      </React.Suspense>
                    }
                  />
                  <Route path="settings" element={<UserSettings />} />
                  <Route element={<RoleBasedRoute requiredRoles={['ADMIN']} />}>
                    <Route
                      path="instance-design"
                      element={
                        <React.Suspense fallback={null}>
                          <InstanceDesignSettings />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="workspaces"
                      element={
                        <React.Suspense fallback={null}>
                          <WorkspacesAdmin />
                        </React.Suspense>
                      }
                    />
                    <Route path="system/messaging" element={<React.Suspense fallback={null}><MessagingPage /></React.Suspense>} />
                    <Route path="system/messaging/return/:section" element={<React.Suspense fallback={null}><MessagingReturnPage /></React.Suspense>} />
                  </Route>
                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/system/banners']} />}>
                    <Route
                      path="system/banners"
                      element={
                        <React.Suspense fallback={null}>
                          <BannersPage />
                        </React.Suspense>
                      }
                    />
                  </Route>
                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/system/personal-data']} />}>
                    <Route
                      path="system/personal-data"
                      element={
                        <React.Suspense fallback={null}>
                          <PersonalDataPage />
                        </React.Suspense>
                      }
                    />
                  </Route>
                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/system/help']} />}>
                    <Route
                      path="system/help"
                      element={
                        <React.Suspense fallback={null}>
                          <HelpPagesPage />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="system/help/:uuid"
                      element={
                        <React.Suspense fallback={null}>
                          <HelpPageEditor />
                        </React.Suspense>
                      }
                    />
                  </Route>
                  <Route path="approvals" element={<ApprovalQueue />} />

                  {/* Admin routes */}
                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/users']} />}>
                    <Route path="users" element={<UserManagement />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/groups']} />}>
                    <Route path="groups" element={<GroupManagement />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/acl-management']} />}>
                    <Route path="acl-management" element={<ACLManagement />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/roles']} />}>
                    <Route path="roles" element={<RoleManagement />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/tenants']} />}>
                    <Route path="tenants" element={<TenantManagement />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/auth-settings']} />}>
                    <Route path="auth-settings" element={<AuthConfig />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/menu-management']} />}>
                    <Route path="menu-management" element={<Navigate to="/applications-management?tab=menus" replace />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/applications-management']} />}>
                    <Route path="applications-management" element={<ApplicationManagement />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/audit-log']} />}>
                    <Route path="audit-log" element={<AuditLogView />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/data-management/datasources']} />}>
                    <Route path="data-management/datasources" element={<DataSourceManagement />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/data-management/datasources']} />}>
                    <Route path="data-management/cloud-accounts" element={<CloudAccountManagement />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/data-management/datasets']} />}>
                    <Route path="data-management/datasets" element={<DatasetManagement />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/data-management/modelling']} />}>
                    <Route path="data-management/modelling" element={<SchemaModellingPage />} />
                  </Route>

                  {ontologyRoutes()}

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/data-management/workbench']} />}>
                    <Route path="data-management/workbench" element={<WorkbenchPage />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/housekeeping']} />}>
                    <Route path="housekeeping" element={<Housekeeping />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/language-management']} />}>
                    <Route path="language-management" element={<LanguageManagementPage />} />
                  </Route>

                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/scripts']} />}>
                    <Route path="scripts" element={<ScriptManagement />} />
                  </Route>

                  {/* List Manager routes */}
                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/list-manager']} />}>
                    <Route path="list-manager" element={<ListManagement />} />
                  </Route>

                  {/* Workflow routes */}
                  <Route path="workflows" element={<WorkflowManagement />} />
                  <Route path="workflows/monitor" element={<WorkflowMonitor />} />
                  <Route path="service-connections" element={<ServiceConnectionsPage />} />
                  <Route path="business-calendars" element={<BusinessCalendarsPage />} />
                  <Route path="query-monitor" element={<QueryMonitor />} />
                  <Route path="staging" element={<StagingPage />} />
                  <Route path="component-docs" element={<ComponentDocsPage />} />
                  <Route path="environment-values" element={<EnvironmentVariablesPage />} />
                  <Route path="workflows/approvals" element={<ApprovalInbox />} />
                  <Route path="workflows/actions" element={<ActionButtons />} />
                  <Route path="workflows/create" element={<WorkflowEditor />} />
                  <Route path="workflows/:workflowId/edit" element={<WorkflowEditor />} />
                  <Route path="appbuilder" element={<AppBuilderPages />} />
                  {/*
                   * The reference lists - the vocabularies the whole installation
                   * shares. Their own entry under Development rather than a corner
                   * of the App Builder, because workflows and the list
                   * manager both draw from them.
                   */}
                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/reports']} />}>
                    <Route
                      path="reports"
                      element={
                        <React.Suspense fallback={null}>
                          <ReportsPage />
                        </React.Suspense>
                      }
                    />
                    <Route
                      path="reports/:pageId/edit"
                      element={
                        <React.Suspense fallback={null}>
                          <ReportBuilder />
                        </React.Suspense>
                      }
                    />
                  </Route>
                  <Route element={<RoleBasedRoute requiredRoles={routePermissions['/reports/brands']} />}>
                    <Route
                      path="reports/brands"
                      element={
                        <React.Suspense fallback={null}>
                          <BrandProfilesPage />
                        </React.Suspense>
                      }
                    />
                  </Route>
                  <Route path="reference-lists" element={<ReferenceLists />} />
                  {/* Alias path under the App Builder for the reference lists. */}
                  <Route path="appbuilder/list-management" element={<ReferenceLists />} />
                  <Route path="appbuilder/custom-widgets" element={<CustomWidgetsPage />} />
                  {/* The query library lives in the Studio (page queries: "From library" / "Save to library"); this path opens the App Builder. */}
                  <Route path="appbuilder/query-library" element={<Navigate to="/appbuilder" replace />} />
                  <Route path="appbuilder/forms" element={<DialogLibraryPage />} />
                  {/* Alias path for the forms library. */}
                  <Route path="appbuilder/dialogs" element={<Navigate to="/appbuilder/forms" replace />} />
                  <Route path="appbuilder/:pageId/edit" element={<AppBuilder />} />
                  <Route path="appbuilder/:pageId/view" element={<AppBuilderViewer />} />
                  <Route path="workflows/:workflowId/versions" element={<WorkflowManagement />} />
                  {/* EXTERNAL apps: the target URL embedded in the layout instead of window.open */}
                  <Route path="external-app/:appId" element={<ExternalAppView />} />
                  {/* Mount module JARs OR resolve a friendly page URL /app-name/page-name, otherwise 404 */}
                  <Route path="*" element={<SmartCatchAll />} />
                </Route>
              </Route>

              {/* Catch-all 404 */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Router>
        </Suspense>
      </ConfirmProvider>
    </AuthProvider>
  );
}

export default App;
