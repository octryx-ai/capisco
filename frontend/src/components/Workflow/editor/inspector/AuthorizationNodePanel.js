import React from 'react';

export default function AuthorizationNodePanel({ ctx }) {
  const {
    availableRoles,
    deniedRoleDropdownOpen,
    deniedRoleSearch,
    handleNodeChange,
    roleDropdownOpen,
    roleSearch,
    selectedNode,
    setDeniedRoleDropdownOpen,
    setDeniedRoleSearch,
    setRoleDropdownOpen,
    setRoleSearch
  } = ctx;
  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Required Roles</label>
        <div className="relative role-dropdown-container">
          {/* Selected roles as tags */}
          <div className="flex flex-wrap gap-2 mb-2">
            {(selectedNode.data.configuration?.requiredRoles || []).map(role => (
              <span key={role} className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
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
            onChange={e => setRoleSearch(e.target.value)}
            onFocus={() => setRoleDropdownOpen(true)}
            className="input w-full"
          />

          {/* Dropdown with filtered roles */}
          {roleDropdownOpen && (
            <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md max-h-40 overflow-y-auto">
              {availableRoles
                .filter(
                  role =>
                    role.toLowerCase().includes((roleSearch || '').toLowerCase()) && !(selectedNode.data.configuration?.requiredRoles || []).includes(role)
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
                ))}
              {availableRoles.filter(
                role => role.toLowerCase().includes((roleSearch || '').toLowerCase()) && !(selectedNode.data.configuration?.requiredRoles || []).includes(role)
              ).length === 0 && <div className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">No matching roles</div>}
            </div>
          )}
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">Search and select roles required to proceed</div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Denied Roles</label>
        <div className="relative role-dropdown-container">
          {/* Selected denied roles as tags */}
          <div className="flex flex-wrap gap-2 mb-2">
            {(selectedNode.data.configuration?.deniedRoles || []).map(role => (
              <span key={role} className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
                {role}
                <button
                  onClick={() => {
                    const currentRoles = selectedNode.data.configuration?.deniedRoles || [];
                    const newRoles = currentRoles.filter(r => r !== role);
                    handleNodeChange(selectedNode.id, {
                      configuration: {
                        ...selectedNode.data.configuration,
                        deniedRoles: newRoles
                      }
                    });
                  }}
                  className="btn-icon-danger ml-1"
                >
                  ×
                </button>
              </span>
            ))}
          </div>

          {/* Search input for denied roles */}
          <input
            type="text"
            placeholder="Search and select denied roles..."
            value={deniedRoleSearch || ''}
            onChange={e => setDeniedRoleSearch(e.target.value)}
            onFocus={() => setDeniedRoleDropdownOpen(true)}
            className="input w-full"
          />

          {/* Dropdown with filtered denied roles */}
          {deniedRoleDropdownOpen && (
            <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md max-h-40 overflow-y-auto">
              {availableRoles
                .filter(
                  role =>
                    role.toLowerCase().includes((deniedRoleSearch || '').toLowerCase()) && !(selectedNode.data.configuration?.deniedRoles || []).includes(role)
                )
                .map(role => (
                  <button
                    key={role}
                    onClick={() => {
                      const currentRoles = selectedNode.data.configuration?.deniedRoles || [];
                      const newRoles = [...currentRoles, role];
                      handleNodeChange(selectedNode.id, {
                        configuration: {
                          ...selectedNode.data.configuration,
                          deniedRoles: newRoles
                        }
                      });
                      setDeniedRoleSearch('');
                      setDeniedRoleDropdownOpen(false);
                    }}
                    className="btn-secondary w-full text-left"
                  >
                    {role}
                  </button>
                ))}
              {availableRoles.filter(
                role =>
                  role.toLowerCase().includes((deniedRoleSearch || '').toLowerCase()) && !(selectedNode.data.configuration?.deniedRoles || []).includes(role)
              ).length === 0 && <div className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">No matching roles</div>}
            </div>
          )}
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">Roles explicitly denied access (takes precedence over required roles)</div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Check Type</label>
        <select
          value={selectedNode.data.configuration?.checkType || 'ANY'}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: {
                ...selectedNode.data.configuration,
                checkType: e.target.value
              }
            })
          }
          className="input w-full"
        >
          <option value="ANY">ANY - User needs at least one required role</option>
          <option value="ALL">ALL - User needs all required roles</option>
          <option value="NONE">NONE - User must not have any required roles</option>
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Custom Denied Message</label>
        <textarea
          value={selectedNode.data.configuration?.customResponses?.denied || ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: {
                ...selectedNode.data.configuration,
                customResponses: {
                  ...selectedNode.data.configuration?.customResponses,
                  denied: e.target.value
                }
              }
            })
          }
          rows={2}
          placeholder="Access denied. You do not have permission to perform this action."
          className="input w-full"
        />
      </div>
    </>
  );
}
