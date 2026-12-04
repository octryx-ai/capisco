import React from 'react';
import { Globe, Lock, Shield, X, ChevronDown, Check } from 'lucide-react';

export default function StartNodePanel({ ctx }) {
  const {
    availableRoles,
    clearAllRoles,
    handleNodeChange,
    handleWorkflowDataChange,
    roleDropdownOpen,
    selectedNode,
    setRoleDropdownOpen,
    toggleRole,
    translate,
    workflowData
  } = ctx;
  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{translate('componentProps.workflow.editor.entryPoint', 'Entry Point')}</label>
        <input
          type="text"
          value={selectedNode.data.entryPoint || workflowData.entryPoint || ''}
          onChange={e => {
            handleNodeChange(selectedNode.id, { entryPoint: e.target.value });
            handleWorkflowDataChange('entryPoint', e.target.value);
          }}
          className="input w-full"
        />
      </div>

      {/* Access Type */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">{translate('componentProps.workflow.editor.accessType', 'Access Type')}</label>
        <div className="flex border border-gray-300 rounded-md overflow-hidden">
          <button
            type="button"
            onClick={() => handleNodeChange(selectedNode.id, { isPublic: true })}
            className={`flex-1 py-2 px-3 flex justify-center items-center text-sm font-medium
                      ${
                        selectedNode.data.isPublic === undefined || selectedNode.data.isPublic === true
                          ? 'bg-blue-100 text-blue-800 border-b-2 border-blue-600'
                          : 'bg-white text-gray-700 hover:bg-gray-50'
                      }`}
          >
            <Globe size={16} className="mr-2" />
            {translate('componentProps.workflow.node.start.accessType.public', 'Public')}
          </button>
          <button
            type="button"
            onClick={() => handleNodeChange(selectedNode.id, { isPublic: false })}
            className={`flex-1 py-2 px-3 flex justify-center items-center text-sm font-medium
                      ${
                        selectedNode.data.isPublic === false
                          ? 'bg-blue-100 text-blue-800 border-b-2 border-blue-600'
                          : 'bg-white text-gray-700 hover:bg-gray-50'
                      }`}
          >
            <Lock size={16} className="mr-2" />
            {translate('componentProps.workflow.node.start.accessType.internal', 'Internal')}
          </button>
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 px-1">
          {selectedNode.data.isPublic === false
            ? translate('componentProps.workflow.editor.accessType.internalDesc', 'Only accessible within the system')
            : translate('componentProps.workflow.editor.accessType.publicDesc', 'Accessible from external systems')}
        </div>
      </div>

      {/* Role Permissions - Tag-style dropdown */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          {translate('componentProps.workflow.editor.rolePermissions', 'Role Permissions')}
        </label>

        <div className="mt-1 relative">
          {/* Dropdown Trigger */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => setRoleDropdownOpen(!roleDropdownOpen)}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setRoleDropdownOpen(!roleDropdownOpen);
              }
            }}
            className="btn-secondary relative w-full pl-3 pr-10 text-left cursor-pointer focus:border-blue-500 sm:text-sm"
          >
            <div className="flex flex-wrap gap-1 items-center min-h-[24px]">
              {!selectedNode.data.allowedRoles || selectedNode.data.allowedRoles.length === 0 ? (
                <span className="text-gray-500 dark:text-gray-400 flex items-center">
                  <Shield size={14} className="mr-1" />
                  {translate('componentProps.workflow.editor.allowAllRoles', 'All roles allowed')}
                </span>
              ) : (
                <>
                  {selectedNode.data.allowedRoles.map(role => (
                    <span key={role} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                      {role}
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          toggleRole(role);
                        }}
                        className="btn-icon ml-1"
                      >
                        <X size={14} />
                      </button>
                    </span>
                  ))}
                </>
              )}
            </div>
            <span className="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
              <ChevronDown className="h-4 w-4 text-gray-400" aria-hidden="true" />
            </span>
          </div>

          {/* Dropdown Menu */}
          {roleDropdownOpen && (
            <div
              className="absolute z-10 mt-1 w-full bg-white max-h-60 rounded-md py-1 text-base ring-1 ring-black ring-opacity-5 overflow-auto focus:outline-none
              sm:text-sm"
            >
              <div className="sticky top-0 bg-white z-10 border-b border-gray-200">
                <button type="button" onClick={clearAllRoles} className="btn-secondary w-full text-left">
                  <Shield size={14} className="mr-2 text-gray-600" />
                  <span className="font-medium">{translate('componentProps.workflow.editor.allowAllRoles', 'Allow all roles')}</span>
                </button>
              </div>

              {availableRoles.map(role => {
                const isSelected = selectedNode.data.allowedRoles && selectedNode.data.allowedRoles.includes(role);

                return (
                  <button
                    key={role}
                    onClick={() => toggleRole(role)}
                    className={`w-full px-4 py-2 text-left text-sm flex items-center justify-between ${
                      isSelected ? 'bg-blue-50 text-blue-900' : 'hover:bg-gray-100'
                    }`}
                  >
                    <span>{role}</span>
                    {isSelected && <Check size={14} className="text-blue-600" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 px-1">
          {!selectedNode.data.allowedRoles || selectedNode.data.allowedRoles.length === 0
            ? translate('componentProps.workflow.editor.rolePermissions.allRolesDesc', 'All users can execute this workflow')
            : translate('componentProps.workflow.editor.rolePermissions.selectedRolesDesc', 'Only selected roles can execute this workflow')}
        </div>
      </div>

      {/* Click away listener for dropdown */}
      {roleDropdownOpen && (
        <div
          // Not a dialog: an invisible layer that catches the click beside the
          // open dropdown. It stays a plain div - DialogShell would trap focus
          // and dim the page for what is a list of options.
          className="fixed inset-0 z-0"
          onClick={() => setRoleDropdownOpen(false)}
        ></div>
      )}
    </>
  );
}
