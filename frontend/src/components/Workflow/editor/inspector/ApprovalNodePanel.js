import React from 'react';

export default function ApprovalNodePanel({ ctx }) {
  const { availableRoles, handleNodeChange, roleDropdownOpen, roleSearch, selectedNode, setRoleDropdownOpen, setRoleSearch } = ctx;
  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Approval Title *
        </label>
        <input
          type="text"
          value={selectedNode.data.configuration?.title || ''}
          onChange={(e) => handleNodeChange(selectedNode.id, {
            configuration: {
              ...selectedNode.data.configuration,
              title: e.target.value
            }
          })}
          placeholder=""
          className="input w-full"
        />
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          Title shown to approvers; {'${path}'} placeholders (e.g. {'${order.id}'}, a list position as {'${load_order.data.0.id}'})
          are filled from the run as plain text; {'${path|-}'} shows the text after | when the value is missing or empty
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Description
        </label>
        <textarea
          value={selectedNode.data.configuration?.description || ''}
          onChange={(e) => handleNodeChange(selectedNode.id, {
            configuration: {
              ...selectedNode.data.configuration,
              description: e.target.value
            }
          })}
          rows={3}
          placeholder="Provide context for the approval request..."
          className="input w-full"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Summary fields
        </label>
        <input
          type="text"
          value={(selectedNode.data.configuration?.summaryFields || []).map(field => (typeof field === 'string' ? field : field?.path || '')).join(', ')}
          onChange={(e) => handleNodeChange(selectedNode.id, {
            configuration: {
              ...selectedNode.data.configuration,
              summaryFields: e.target.value.split(',').map(field => field.trim()).filter(Boolean)
            }
          })}
          placeholder="order.id, order.site"
          className="input w-full"
        />
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          Variable paths shown with each request so approvers can tell them apart (at most 5, list positions as .0.); empty
          shows the first inputs
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Approval Type
        </label>
        <select
          value={selectedNode.data.configuration?.approvalType || 'REVIEW'}
          onChange={(e) => handleNodeChange(selectedNode.id, {
            configuration: {
              ...selectedNode.data.configuration,
              approvalType: e.target.value
            }
          })}
          className="input w-full"
        >
          <option value="REVIEW">Review - Another user must review and approve</option>
          <option value="MANUAL_CONFIRMATION">Manual Confirmation - User must manually confirm</option>
          <option value="EXTERNAL">External - Integration with external system</option>
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Required Roles
        </label>
        <div className="relative role-dropdown-container">
          {/* Selected roles as tags */}
          <div className="flex flex-wrap gap-2 mb-2">
            {(selectedNode.data.configuration?.requiredRoles || []).map(role => (
              <span key={role} className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                {role}
                <button
                  onClick={() => {
                    const currentRoles = selectedNode.data.configuration?.requiredRoles || [];
                    const newRoles = currentRoles.filter(r => r !== role);
                    handleNodeChange(selectedNode.id, {
                      configuration: {
                        ...selectedNode.data.configuration,
                        requiredRoles: newRoles
                      }
                    });
                  }}
                  className="btn-icon ml-1"
                >
                  ×
                </button>
              </span>
            ))}
          </div>

          {/* Search input */}
          <input
            type="text"
            placeholder="Search and select roles..."
            value={roleSearch || ''}
            onChange={(e) => setRoleSearch(e.target.value)}
            onFocus={() => setRoleDropdownOpen(true)}
            className="input w-full"
          />

          {/* Dropdown with filtered roles */}
          {roleDropdownOpen && (
            <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md max-h-40 overflow-y-auto">
              {availableRoles
                .filter(role =>
                  role.toLowerCase().includes((roleSearch || '').toLowerCase()) &&
                  !(selectedNode.data.configuration?.requiredRoles || []).includes(role)
                )
                .map(role => (
                  <button
                    key={role}
                    onClick={() => {
                      const currentRoles = selectedNode.data.configuration?.requiredRoles || [];
                      const newRoles = [...currentRoles, role];
                      handleNodeChange(selectedNode.id, {
                        configuration: {
                          ...selectedNode.data.configuration,
                          requiredRoles: newRoles
                        }
                      });
                      setRoleSearch('');
                      setRoleDropdownOpen(false);
                    }}
                    className="btn-secondary w-full text-left"
                  >
                    {role}
                  </button>
                ))
              }
              {availableRoles.filter(role =>
                role.toLowerCase().includes((roleSearch || '').toLowerCase()) &&
                !(selectedNode.data.configuration?.requiredRoles || []).includes(role)
              ).length === 0 && (
                <div className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">No matching roles</div>
              )}
            </div>
          )}
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          Only users with these roles can approve (leave empty for any user)
        </div>
      </div>

      <div className="flex items-center">
        <input
          type="checkbox"
          id="allowSelfApproval"
          checked={selectedNode.data.configuration?.allowSelfApproval || false}
          onChange={(e) => handleNodeChange(selectedNode.id, {
            configuration: {
              ...selectedNode.data.configuration,
              allowSelfApproval: e.target.checked
            }
          })}
          className="mr-3 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
        />
        <label htmlFor="allowSelfApproval" className="text-sm font-medium text-gray-700">
          Allow Self-Approval
        </label>
      </div>
      <div className="text-xs text-gray-500 dark:text-gray-400 ml-7 -mt-1">
        Allow the user who triggered the workflow to approve their own request
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Expiration (Hours)
        </label>
        <input
          type="number"
          min="1"
          max="168"
          value={selectedNode.data.configuration?.expirationHours || ''}
          onChange={(e) => handleNodeChange(selectedNode.id, {
            configuration: {
              ...selectedNode.data.configuration,
              expirationHours: e.target.value ? parseInt(e.target.value) : null
            }
          })}
          placeholder="24"
          className="input w-full"
        />
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          Hours after which the approval request expires (leave empty for no expiration)
        </div>
      </div>
    </>
  );
}
