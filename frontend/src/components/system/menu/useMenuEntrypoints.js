import { useState, useEffect } from 'react';
import axios from 'axios';

export default function useMenuEntrypoints({ t, getBackendUrl, getApiHeaders }) {
  // Known entry points for the path picker: system routes + AppBuilder pages
  const STATIC_ENTRYPOINTS = [
    { group: 'System', label: 'Dashboard', path: '/dashboard' },
    { group: 'System', label: t('navigation.users', { defaultValue: 'Users' }), path: '/users' },
    { group: 'System', label: t('navigation.groups', { defaultValue: 'Groups' }), path: '/groups' },
    { group: 'System', label: t('navigation.roles', { defaultValue: 'Roles' }), path: '/roles' },
    { group: 'System', label: t('navigation.tenants', { defaultValue: 'Tenants' }), path: '/tenants' },
    { group: 'System', label: t('navigation.menuManagement', { defaultValue: 'Menu management' }), path: '/menu-management' },
    { group: 'System', label: t('navigation.auditLog', { defaultValue: 'Audit log' }), path: '/audit-log' },
    { group: 'System', label: t('navigation.aclManagement', { defaultValue: 'ACL management' }), path: '/acl-management' },
    { group: 'System', label: t('navigation.authSettings', { defaultValue: 'Authentication settings' }), path: '/auth-settings' },
    { group: 'System', label: t('navigation.languages', { defaultValue: 'Languages' }), path: '/language-management' },
    { group: 'System', label: t('navigation.messaging', { defaultValue: 'Messaging' }), path: '/system/messaging' },
    { group: 'System', label: t('navigation.settings', { defaultValue: 'Settings' }), path: '/settings' },
    { group: 'System', label: t('navigation.help', { defaultValue: 'Help' }), path: '/help' },
    {
      group: t('navigation.data', { defaultValue: 'Data' }),
      label: t('navigation.dataSources', { defaultValue: 'Data sources' }),
      path: '/data-management/datasources'
    },
    { group: t('navigation.data', { defaultValue: 'Data' }), label: 'Datasets', path: '/data-management/datasets' },
    { group: t('navigation.data', { defaultValue: 'Data' }), label: 'List Manager', path: '/list-manager' },
    { group: t('ontology.title', { defaultValue: 'Ontology' }), label: t('objects.searchTitle', { defaultValue: 'Objects' }), path: '/objects' },
    { group: t('ontology.title', { defaultValue: 'Ontology' }), label: t('objects.taxonomyBrowser', { defaultValue: 'Taxonomies' }), path: '/taxonomies' },
    { group: 'Workflows', label: 'Workflows', path: '/workflows' },
    { group: 'Workflows', label: 'Action-Buttons', path: '/workflows/actions' },
    { group: 'Workflows', label: t('navigation.approvals', { defaultValue: 'Approvals' }), path: '/workflows/approvals' },
    { group: 'Workflows', label: 'Scripts', path: '/scripts' },
    {
      group: t('navigation.modules', { defaultValue: 'Modules' }),
      label: t('navigation.appBuilderPages', { defaultValue: 'AppBuilder pages' }),
      path: '/appbuilder'
    },
    { group: t('navigation.modules', { defaultValue: 'Modules' }), label: t('reports.list.title', { defaultValue: 'Reports' }), path: '/reports' },
    {
      group: t('navigation.modules', { defaultValue: 'Modules' }),
      label: t('reports.brand.title', { defaultValue: 'Report designs' }),
      path: '/reports/brands'
    },
    { group: t('navigation.modules', { defaultValue: 'Modules' }), label: 'AI provider', path: '/ai-providers' }
  ];
  const [availableEntrypoints, setAvailableEntrypoints] = useState(STATIC_ENTRYPOINTS);

  useEffect(() => {
    // Load the AppBuilder pages too, so they can be picked as a menu target
    const loadPages = async () => {
      try {
        const resp = await axios.get(`${getBackendUrl()}/api/appbuilder/v2/design/default/pages`, { headers: getApiHeaders() });
        const pages = Array.isArray(resp.data) ? resp.data : [];
        setAvailableEntrypoints([
          ...STATIC_ENTRYPOINTS,
          ...pages.map(page => ({
            group: t('navigation.appBuilderPages', { defaultValue: 'AppBuilder pages' }),
            label: page.name || t('app.menu.pageN', { defaultValue: 'Page {{n}}', n: page.id }),
            path: `/appbuilder/${page.id}/view`
          }))
        ]);
      } catch (error) {
        // A static list is enough as a fallback
      }
    };
    loadPages();
  }, []);

  return availableEntrypoints;
}
