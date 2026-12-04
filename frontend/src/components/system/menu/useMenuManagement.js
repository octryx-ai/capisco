import useMenuEntrypoints from './useMenuEntrypoints';
import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';

export default function useMenuManagement({ t, getBackendUrl, getApiHeaders, confirm, translate }) {
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingItem, setEditingItem] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [expandedItems, setExpandedItems] = useState({});
  const [loadError, setLoadError] = useState(null);
  const [iconSearchTerm, setIconSearchTerm] = useState('');
  const [availableRoles, setAvailableRoles] = useState([]);
  const [parentRoles, setParentRoles] = useState([]);

  const availableEntrypoints = useMenuEntrypoints({ t, getBackendUrl, getApiHeaders });

  const [formData, setFormData] = useState({
    title: '',
    path: '',
    url: '',
    icon: '',
    parentId: null,
    roles: [],
    visible: true,
    external: false,
    type: 'item',
    component: ''
  });

  useEffect(() => {
    fetchMenuItems();
    fetchRoles();
  }, []);

  // Effect to update parent roles when parent changes
  useEffect(() => {
    if (formData.parentId && menuItems.length > 0) {
      // Find parent item's roles
      const findParentRoles = (items, parentId) => {
        for (const item of items) {
          if (item.id === parentId) {
            return item.roles || [];
          }
          if (item.children) {
            const found = findParentRoles(item.children, parentId);
            if (found.length) return found;
          }
        }
        return [];
      };

      const roles = findParentRoles(menuItems, formData.parentId);
      setParentRoles(roles);
    } else {
      setParentRoles([]);
    }
  }, [formData.parentId, menuItems]);

  // Helper function to recursively clean section icons
  const cleanSectionIcons = items => {
    return items.map(item => {
      const newItem = { ...item };

      // Remove icon from sections
      if (newItem.type === 'section') {
        newItem.icon = '';
      }

      // Process children recursively
      if (newItem.children && newItem.children.length > 0) {
        newItem.children = cleanSectionIcons(newItem.children);
      }

      return newItem;
    });
  };

  const fetchMenuItems = useCallback(async () => {
    try {
      setLoading(true);
      const backendUrl = getBackendUrl(); // Get the configured backend URL
      const response = await axios.get(`${backendUrl}/api/menu/admin/structure`, { headers: getApiHeaders() });

      // Clean the received data to ensure sections don't have icons
      const cleanData = cleanSectionIcons(response.data);
      setMenuItems(cleanData);

      setLoadError(null);
      setLoading(false);
    } catch (error) {
      setMenuItems([]);
      setLoadError(error.response?.data?.message || error.message);
      setLoading(false);
    }
  }, [getBackendUrl, getApiHeaders]);

  const fetchRoles = async () => {
    try {
      const backendUrl = getBackendUrl();
      const response = await axios.get(`${backendUrl}/api/menu/available-roles`, { headers: getApiHeaders() });
      setAvailableRoles(response.data);
    } catch (error) {
      setAvailableRoles([]);
      toast.error(
        t('app.menu.rolesLoadFailed', { defaultValue: 'The roles could not be loaded: {{detail}}', detail: error.response?.data?.message || error.message })
      );
    }
  };

  const handleMoveItem = async (itemId, direction) => {
    try {
      // Find the item and its siblings
      let parentId = null;
      let targetItem = null;
      let items = menuItems;

      // Recursive function to find the item and its parent's children
      const findItem = (list, id, parent = null) => {
        for (let i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            parentId = parent;
            targetItem = list[i];
            return list;
          }
          if (list[i].children && list[i].children.length > 0) {
            const result = findItem(list[i].children, id, list[i].id);
            if (targetItem) return result;
          }
        }
        return null;
      };

      // Find the item's container array
      const container = findItem(items, itemId);

      if (!container || !targetItem) {
        toast.error(t('app.menu.itemNotFound', { defaultValue: 'The item could not be found.' }));
        return;
      }

      // Find current index and calculate target index
      const currentIndex = container.findIndex(item => item.id === itemId);

      // Determine the target index based on direction
      let targetIndex;
      if (direction === 'up' && currentIndex > 0) {
        targetIndex = currentIndex - 1;
      } else if (direction === 'down' && currentIndex < container.length - 1) {
        targetIndex = currentIndex + 1;
      } else {
        // Can't move further in this direction
        return;
      }

      // Get the ID of the target item (what we're swapping positions with)
      const targetItemId = container[targetIndex].id;

      console.log(`Moving item ${itemId} ${direction} (swapping with ${targetItemId})`);

      const backendUrl = getBackendUrl();
      await axios.post(
        `${backendUrl}/api/menu/admin/${itemId}/reorder`,
        {
          direction: direction,
          targetItemId: targetItemId
        },
        { headers: getApiHeaders() }
      );

      // Refetch to show updated order
      await fetchMenuItems();
      toast.success(t('app.menu.positionUpdated', { defaultValue: 'Menu position updated' }));
    } catch (error) {
      console.error('Error moving menu item:', error);
      toast.error(
        t('app.menu.moveFailed', { defaultValue: 'The menu item could not be moved: {{detail}}', detail: error.response?.data?.message || error.message })
      );
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();

    // Validate form based on type and external link
    if (formData.type === 'item') {
      if (formData.external && (!formData.url || formData.url.trim() === '')) {
        toast.error('Please enter a URL for the external link.');
        return;
      }
      if (!formData.external && (!formData.path || formData.path.trim() === '')) {
        toast.error('Please enter a path for the menu item.');
        return;
      }
    }

    // Prepare data to submit, handling external links
    const dataToSubmit = {
      ...formData,
      path: formData.external ? formData.url : formData.path,
      // Ensure translationKey is included in the data sent to the backend
      translationKey: formData.translationKey ? formData.translationKey.trim() : null,
      // sent always: "" clears the marker on the server
      stages: formData.stages ? formData.stages.trim() : ''
    };

    // If url is not needed in the data model, remove it
    delete dataToSubmit.url;

    const backendUrl = getBackendUrl(); // Get the configured backend URL
    const url = `${backendUrl}/api/menu/admin${editingItem ? `/${editingItem}` : ''}`;
    const method = editingItem ? 'put' : 'post';
    try {
      // Save the menu item (including the translationKey field which will go to menu_items table)
      const response = await axios[method](url, dataToSubmit, { headers: getApiHeaders() });

      toast.success(editingItem ? 'Menu item was updated.' : 'Menu item was created.');
      // Reset form and refresh data
      resetForm();
      fetchMenuItems();
    } catch (error) {
      console.error('Error saving menu item:', error);
      toast.error('Error saving menu item.');
    }
  };

  const resetForm = () => {
    setFormData({
      title: '',
      path: '',
      url: '',
      icon: '',
      parentId: null,
      roles: [],
      visible: true,
      external: false,
      type: 'item',
      component: ''
    });
    setEditingItem(null);
    setShowForm(false);
    setIconSearchTerm('');
    setParentRoles([]);
  };

  const handleEdit = item => {
    const formDataValues = {
      title: item.title,
      path: item.external ? '' : item.path || '',
      url: item.external ? item.path || '' : '',
      // Only keep icon if it's not a section
      icon: item.type === 'section' ? '' : item.icon || '',
      parentId: item.parentId || null,
      roles: item.roles || [],
      visible: item.visible !== false,
      external: item.external || false,
      type: item.type || 'item',
      component: item.component || '',
      // Set translationKey for editing
      translationKey: item.translationKey || '',
      // Stages the entry exists on (APP_STAGE), e.g. "non-prod"; empty = everywhere
      stages: item.stages || ''
    };
    setFormData(formDataValues);
    setEditingItem(item.id);
    setShowForm(true);
  };

  const handleDelete = async id => {
    if (await confirm({ message: translate('componentMenu.deleteConfirm', 'Are you sure you want to delete this menu item?') })) {
      const backendUrl = getBackendUrl(); // Get the configured backend URL
      try {
        await axios.delete(`${backendUrl}/api/menu/admin/${id}`, { headers: getApiHeaders() });
        toast.success(t('app.menu.deleted', { defaultValue: 'The menu item was deleted.' }));
        fetchMenuItems();
      } catch (error) {
        console.error('Error deleting menu item:', error);
        toast.error(t('app.menu.deleteFailed', { defaultValue: 'The menu item could not be deleted.' }));
      }
    }
  };

  const toggleExpand = id => {
    setExpandedItems(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const handleAddNew = (type = 'item') => {
    setEditingItem(null);
    setFormData({
      title: '',
      path: '',
      url: '',
      icon: '',
      parentId: null,
      roles: [],
      visible: true,
      external: false,
      type: type,
      component: ''
    });
    setShowForm(true);
  };

  // Get available sections for parent selection
  const getAvailableSections = () => {
    const sections = [];

    const extractSections = (items, depth = 0, path = []) => {
      items.forEach(item => {
        if (item.type === 'section') {
          // Skip current section if we're editing (to prevent circular references)
          if (editingItem !== item.id) {
            sections.push({
              id: item.id,
              title: path.length > 0 ? `${path.join(' > ')} > ${item.title}` : item.title,
              depth
            });
          }

          // Extract child sections recursively
          if (item.children && item.children.length > 0) {
            extractSections(item.children, depth + 1, [...path, item.title]);
          }
        }
      });
    };

    extractSections(menuItems);
    return sections;
  };

  // Find available parent items based on type
  const getAvailableParents = () => {
    if (formData.type === 'section') {
      // Sections can have other sections as parents
      return getAvailableSections();
    } else if (formData.type === 'item') {
      // Menu items can only have sections as parents
      return getAvailableSections();
    }
    return [];
  };

  const addRoleToForm = roleName => {
    // Check if the role is available in the system
    const isValidRole = availableRoles.some(role => role.roleName === roleName);
    if (!isValidRole) {
      toast.error(t('app.menu.invalidRole', { defaultValue: '"{{role}}" is not a valid role in this system.', role: roleName }));
      return;
    }

    setFormData({
      ...formData,
      roles: [...formData.roles, roleName]
    });
  };

  return {
    menuItems,
    loading,
    editingItem,
    showForm,
    expandedItems,
    loadError,
    iconSearchTerm,
    setIconSearchTerm,
    availableRoles,
    parentRoles,
    availableEntrypoints,
    formData,
    setFormData,
    handleMoveItem,
    handleSubmit,
    resetForm,
    handleEdit,
    handleDelete,
    toggleExpand,
    handleAddNew,
    getAvailableParents,
    addRoleToForm
  };
}
