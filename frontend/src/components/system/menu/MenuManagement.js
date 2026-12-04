import useMenuManagement from './useMenuManagement';
import MenuManagementTree from './MenuManagementTree';
import MenuEntryForm from './MenuEntryForm';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, AlertCircle } from 'lucide-react';
// Import all available Lucide icons
import { useOutletContext } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { useConfirm } from '../../../context/ConfirmContext';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Loading, PageHeader } from '../../ui';

const MenuManagement = ({ embedded = false }) => {
  const { t } = useTranslation();
  const confirm = useConfirm();
  // Safely destructure with default empty object to avoid errors
  const context = useOutletContext() || {};
  const { setActiveMenu } = context;
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();

  // Set the active menu item if the function exists
  useEffect(() => {
    if (setActiveMenu) {
      setActiveMenu('menu-management');
    }
  }, [setActiveMenu]);

  const {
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
    addRoleToForm,
  } = useMenuManagement({ t, getBackendUrl, getApiHeaders, confirm, translate });

  return (
    <div className="space-y-4">
      {embedded ? (
        <div className="flex justify-end items-center gap-2">
          <button
            onClick={() => handleAddNew('section')}
            className="btn-secondary btn-sm inline-flex items-center gap-1"
          >
            <Plus size={14} />
            {translate('componentMenu.addSection', 'New Section')}
          </button>
          <button
            onClick={() => handleAddNew('item')}
            className="btn-primary btn-sm inline-flex items-center gap-1"
          >
            <Plus size={14} />
            {translate('componentMenu.addItem', 'New Menu Item')}
          </button>
        </div>
      ) : (
        <PageHeader
          eyebrow="System"
          title={translate('componentMenu.title', 'Menu Management')}
          description="Manage sidebar sections, menu links, ordering, and role visibility."
        >
          <button
            onClick={() => handleAddNew('section')}
            className="btn-secondary btn-sm inline-flex items-center gap-1"
          >
            <Plus size={14} />
            {translate('componentMenu.addSection', 'New Section')}
          </button>
          <button
            onClick={() => handleAddNew('item')}
            className="btn-primary btn-sm inline-flex items-center gap-1"
          >
            <Plus size={14} />
            {translate('componentMenu.addItem', 'New Menu Item')}
          </button>
        </PageHeader>
      )}

      {loadError && (
        <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-200 rounded-md flex items-start">
          <AlertCircle className="text-red-600 mr-3 mt-1" size={18} />
          <p className="text-red-700">
            {t('componentMenu.loadFailed', { defaultValue: 'The menu could not be loaded: {{detail}}', detail: loadError })}
          </p>
        </div>
      )}

      {showForm && (
        <MenuEntryForm
          editingItem={editingItem}
          formData={formData}
          t={t}
          handleSubmit={handleSubmit}
          setFormData={setFormData}
          getAvailableParents={getAvailableParents}
          parentRoles={parentRoles}
          availableEntrypoints={availableEntrypoints}
          iconSearchTerm={iconSearchTerm}
          setIconSearchTerm={setIconSearchTerm}
          availableRoles={availableRoles}
          addRoleToForm={addRoleToForm}
          resetForm={resetForm}
        />
      )}

      {loading ? (
        <Loading label={t('app.menu.loading', { defaultValue: 'Loading the menu items...' })} />
      ) : (
        <div className="bg-white rounded">
          <div className="min-h-[200px]">
            {menuItems.length > 0 ? (
              <MenuManagementTree
                menuItems={menuItems}
                toggleExpand={toggleExpand}
                expandedItems={expandedItems}
                handleMoveItem={handleMoveItem}
                handleEdit={handleEdit}
                handleDelete={handleDelete}
              />
            ) : (
              <div className="p-4 text-center text-gray-500 dark:text-gray-400">
                {t('app.menu.empty', { defaultValue: "No menu items found. Create a new menu item." })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default MenuManagement;
