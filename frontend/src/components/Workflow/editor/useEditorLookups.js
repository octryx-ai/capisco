import { useEffect } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';

/** Loads the pick lists of the node dialogs and closes the role dropdowns on an outside click. */
export default function useEditorLookups(s, { getBackendUrl, getApiHeaders, translate }) {
  const {
    setCalendarList,
    setConnectionList,
    availableRoles,
    setAvailableRoles,
    roleQuery,
    setFilteredRoles,
    showRoleDropdown,
    setShowRoleDropdown,
    setRoleDropdownOpen,
    setDeniedRoleDropdownOpen,
    selectedNode,
    availableDataSources,
    setAvailableDataSources,
    loadingDataSources,
    setLoadingDataSources,
    setAvailableWorkflows
  } = s;

  // A name that has to be typed exactly right is a source of errors, so the dialogs offer lists.
  useEffect(() => {
    const load = async () => {
      try {
        const apiHeaders = { ...getApiHeaders() };
        const [k, v] = await Promise.all([
          fetch(`${getBackendUrl()}/api/business-calendars`, { headers: apiHeaders }),
          fetch(`${getBackendUrl()}/api/service-connections`, { headers: apiHeaders })
        ]);
        if (k.ok) setCalendarList(await k.json());
        if (v.ok) setConnectionList(await v.json());
      } catch (e) {
        // Without the lists the fields stay empty, which is no reason to keep the editor from opening.
      }
    };
    load();
  }, [getBackendUrl, getApiHeaders]);

  // Filters the roles of the event node by the query.
  useEffect(() => {
    if (availableRoles.length > 0) {
      const filtered = roleQuery
        ? availableRoles.filter(roleName => roleName.toLowerCase().includes(roleQuery.toLowerCase())).map(roleName => ({ name: roleName, description: null }))
        : availableRoles.map(roleName => ({ name: roleName, description: null }));
      setFilteredRoles(filtered);
    }
  }, [availableRoles, roleQuery]);

  useEffect(() => {
    const handleClickOutside = event => {
      if (showRoleDropdown && !event.target.closest('.role-dropdown-container')) {
        setShowRoleDropdown(false);
      }
    };

    if (showRoleDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showRoleDropdown]);

  useEffect(() => {
    const handleClickOutside = event => {
      if (!event.target.closest('.role-dropdown-container')) {
        setRoleDropdownOpen(false);
        setDeniedRoleDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    const fetchRoles = async () => {
      try {
        const backendUrl = getBackendUrl();
        const response = await axios.get(`${backendUrl}/api/menu/available-roles`, {
          headers: getApiHeaders()
        });

        if (response.data && Array.isArray(response.data)) {
          setAvailableRoles(response.data.map(role => role.roleName));
        } else {
          console.error('Invalid roles data format:', response.data);
          setAvailableRoles([]);
        }
      } catch (err) {
        console.warn('Roles could not be loaded, offering the built-in roles only:', err);
        // Without the API only the two built-in roles are known.
        setAvailableRoles(['ADMIN', 'USER']);
        toast.info(
          translate('componentProps.workflow.editor.info.mockRoles', 'The role list could not be loaded; only the built-in roles ADMIN and USER are offered.')
        );
      }
    };

    fetchRoles();
  }, [getApiHeaders, getBackendUrl, translate]);

  // Data sources for the DataQuery and KeyValue properties, loaded on first need.
  useEffect(() => {
    const shouldLoad =
      selectedNode &&
      (selectedNode.type === 'dataQueryNode' || selectedNode.type === 'keyValueNode') &&
      availableDataSources.length === 0 &&
      !loadingDataSources;
    if (!shouldLoad) return;
    const fetchDs = async () => {
      try {
        setLoadingDataSources(true);
        const resp = await axios.get(`${getBackendUrl()}/api/datasources`, { headers: getApiHeaders() });
        setAvailableDataSources(resp.data || []);
      } catch (e) {
        console.error('Error loading datasources', e);
      } finally {
        setLoadingDataSources(false);
      }
    };
    fetchDs();
  }, [selectedNode, availableDataSources.length, loadingDataSources, getBackendUrl, getApiHeaders]);

  // Workflows offered for subflow selection.
  useEffect(() => {
    const fetchWorkflows = async () => {
      try {
        const backendUrl = getBackendUrl();
        // Only workflows the edited workflow's workspace may run (its own and the Global ones assigned to it).
        const owner = s.workflowData?.workspaceId;
        const response = await axios.get(`${backendUrl}/api/workflows${owner ? `?workspaceId=${owner}` : ''}`, {
          headers: getApiHeaders()
        });

        if (response.data && Array.isArray(response.data)) {
          setAvailableWorkflows(response.data);
        }
      } catch (error) {
        console.error('Error fetching workflows:', error);
        setAvailableWorkflows([]);
      }
    };

    if (getBackendUrl && getApiHeaders) {
      fetchWorkflows();
    }
  }, [getBackendUrl, getApiHeaders, s.workflowData?.workspaceId]);
}
