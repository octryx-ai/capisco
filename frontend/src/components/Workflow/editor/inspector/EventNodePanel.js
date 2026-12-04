import React from 'react';

/** Inspector fields of the event node. */
export default function EventNodePanel({ ctx }) {
  const {
    filteredRoles, handleNodeChange, loadingRoles, roleQuery, selectedNode, setRoleQuery,
    setShowRoleDropdown, showRoleDropdown
  } = ctx;
  return (
    <>
      {selectedNode.type === 'eventNode' && (
        <>
          {/* Event Title */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Event Title *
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
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                        (selectedNode.data.configuration?.title || '').trim()
                          ? 'border-gray-300'
                          : 'border-red-400'
                      }`}
            />
            {(selectedNode.data.configuration?.title || '').trim() ? (
              <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Title shown in notifications
              </div>
            ) : (
              <div className="text-xs text-red-600 dark:text-red-400 mt-1">
                Required. The run fails without it - there is deliberately no
                fallback title, because one arriving four times a day is how a
                notification feature dies.
              </div>
            )}
          </div>

          {/* Message Template */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Message Template *
            </label>
            <textarea
              value={selectedNode.data.configuration?.message || ''}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  message: e.target.value
                }
              })}
              rows={4}
              placeholder="Order #${orderNumber} has been received from ${customer.name}. Total amount: $${order.total}"
              className="input w-full"
            />
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Use variables: {'${variable.field}, ${context.value}'}
            </div>
          </div>

          {/* Event Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Event Type
            </label>
            <select
              value={selectedNode.data.configuration?.eventType || 'IN_APP'}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  eventType: e.target.value
                }
              })}
              className="input w-full"
            >
              <option value="IN_APP">In-App Notification</option>
              <option value="EMAIL">Email</option>
              <option value="SLACK">Slack Message</option>
              <option value="WEBHOOK">Webhook Call</option>
              <option value="SMS">SMS</option>
            </select>
          </div>

          {/* Link, required for in-app: a notification you cannot act on is only a log line.
              The server checks the same rule, since an absolute URL here would be a phishing link from a trusted bell. */}
          {(selectedNode.data.configuration?.eventType || 'IN_APP') === 'IN_APP' && (() => {
            const link = (selectedNode.data.configuration?.link || '').trim();
            const linkError = !link
              ? 'Required. Where does this notification take the reader?'
              : !/^\/(?!\/)/.test(link)
                ? 'Has to be a path inside the application: one leading slash, no scheme, no "//".'
                : null;
            return (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Link *
                </label>
                <input
                  type="text"
                  value={selectedNode.data.configuration?.link || ''}
                  onChange={(e) => handleNodeChange(selectedNode.id, {
                    configuration: {
                      ...selectedNode.data.configuration,
                      link: e.target.value
                    }
                  })}
                  placeholder="/workflows/approvals"
                  className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                            linkError ? 'border-red-400' : 'border-gray-300'
                          }`}
                />
                {linkError ? (
                  <div className="text-xs text-red-600 dark:text-red-400 mt-1">
                    {linkError}
                  </div>
                ) : (
                  <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Relative path inside the application. Variables allowed:
                    {' '}{'${variable.field}'}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Event Scope */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Event Scope
            </label>
            <div className="space-y-2">
              <label className="flex items-center">
                <input
                  type="radio"
                  name="eventScope"
                  value="USER"
                  checked={selectedNode.data.configuration?.scope === 'USER' || !selectedNode.data.configuration?.scope}
                  onChange={(e) => handleNodeChange(selectedNode.id, {
                    configuration: {
                      ...selectedNode.data.configuration,
                      scope: e.target.value
                    }
                  })}
                  className="mr-2"
                />
                <span>Specific Users</span>
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  name="eventScope"
                  value="ROLE"
                  checked={selectedNode.data.configuration?.scope === 'ROLE'}
                  onChange={(e) => handleNodeChange(selectedNode.id, {
                    configuration: {
                      ...selectedNode.data.configuration,
                      scope: e.target.value
                    }
                  })}
                  className="mr-2"
                />
                <span>Role-based</span>
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  name="eventScope"
                  value="TENANT"
                  checked={selectedNode.data.configuration?.scope === 'TENANT'}
                  onChange={(e) => handleNodeChange(selectedNode.id, {
                    configuration: {
                      ...selectedNode.data.configuration,
                      scope: e.target.value
                    }
                  })}
                  className="mr-2"
                />
                <span>All Tenant Users</span>
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  name="eventScope"
                  value="CUSTOM"
                  checked={selectedNode.data.configuration?.scope === 'CUSTOM'}
                  onChange={(e) => handleNodeChange(selectedNode.id, {
                    configuration: {
                      ...selectedNode.data.configuration,
                      scope: e.target.value
                    }
                  })}
                  className="mr-2"
                />
                <span>Custom Targets</span>
              </label>
            </div>
          </div>

          {/* Target Users - show when scope is USER */}
          {selectedNode.data.configuration?.scope === 'USER' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Target Users
              </label>
              <div className="relative">
                {/* Selected users as tags */}
                <div className="flex flex-wrap gap-2 mb-2">
                  {(selectedNode.data.configuration?.targetUsers || []).map(user => (
                    <span key={user} className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                      {user}
                      <button
                        onClick={() => {
                          const currentUsers = selectedNode.data.configuration?.targetUsers || [];
                          const newUsers = currentUsers.filter(u => u !== user);
                          handleNodeChange(selectedNode.id, {
                            configuration: {
                              ...selectedNode.data.configuration,
                              targetUsers: newUsers
                            }
                          });
                        }}
                        className="ml-1 text-gray-500 hover:text-red-700"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Enter username and press Enter"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.target.value.trim()) {
                      const currentUsers = selectedNode.data.configuration?.targetUsers || [];
                      if (!currentUsers.includes(e.target.value.trim())) {
                        handleNodeChange(selectedNode.id, {
                          configuration: {
                            ...selectedNode.data.configuration,
                            targetUsers: [...currentUsers, e.target.value.trim()]
                          }
                        });
                      }
                      e.target.value = '';
                      e.preventDefault();
                    }
                  }}
                  className="input w-full"
                />
                <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Enter usernames or use variables like {'${triggeredBy}'} or {'${input.username}'}
                </div>
              </div>
            </div>
          )}

          {/* Target Roles - show when scope is ROLE */}
          {selectedNode.data.configuration?.scope === 'ROLE' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Target Roles
              </label>
              <div className="relative role-dropdown-container">
                {/* Selected roles as tags */}
                <div className="flex flex-wrap gap-2 mb-2">
                  {(selectedNode.data.configuration?.targetRoles || []).map(role => (
                    <span key={role} className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                      {role}
                      <button
                        onClick={() => {
                          const currentRoles = selectedNode.data.configuration?.targetRoles || [];
                          const newRoles = currentRoles.filter(r => r !== role);
                          handleNodeChange(selectedNode.id, {
                            configuration: {
                              ...selectedNode.data.configuration,
                              targetRoles: newRoles
                            }
                          });
                        }}
                        className="ml-1 text-gray-500 hover:text-red-700"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                
                {/* Role input with dropdown */}
                <input
                  type="text"
                  value={roleQuery}
                  onChange={(e) => setRoleQuery(e.target.value)}
                  onFocus={() => setShowRoleDropdown(true)}
                  placeholder="Search and select roles..."
                  className="input w-full"
                />
                
                {/* Role dropdown */}
                {showRoleDropdown && (
                  <div className="absolute z-10 w-full bg-white border border-gray-300 rounded-md max-h-40 overflow-y-auto">
                    {filteredRoles.length === 0 ? (
                      <div className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">
                        {loadingRoles ? 'Loading roles...' : 'No roles found'}
                      </div>
                    ) : (
                      filteredRoles.map((role) => (
                        <div
                          key={role.name}
                          onClick={() => {
                            const currentRoles = selectedNode.data.configuration?.targetRoles || [];
                            if (!currentRoles.includes(role.name)) {
                              handleNodeChange(selectedNode.id, {
                                configuration: {
                                  ...selectedNode.data.configuration,
                                  targetRoles: [...currentRoles, role.name]
                                }
                              });
                            }
                            setRoleQuery('');
                            setShowRoleDropdown(false);
                          }}
                          className="px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
                        >
                          <div className="font-medium">{role.name}</div>
                          {role.description && (
                            <div className="text-xs text-gray-500 dark:text-gray-400">{role.description}</div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Priority */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Priority
            </label>
            <select
              value={selectedNode.data.configuration?.priority || 'NORMAL'}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  priority: e.target.value
                }
              })}
              className="input w-full"
            >
              <option value="LOW">Low</option>
              <option value="NORMAL">Normal</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              High and Urgent priorities are processed immediately
            </div>
          </div>

          {/* Variables Information Panel */}
          <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-md">
            <h4 className="text-sm font-medium text-blue-800 dark:text-blue-200 mb-2">
              Output Variables
            </h4>
            <div className="text-xs text-blue-800 dark:text-blue-200 font-mono space-y-1">
              <div><span className="font-semibold">eventTriggered:</span> true/false</div>
              <div><span className="font-semibold">lastEventId:</span> "uuid"</div>
              <div><span className="font-semibold">eventType:</span> "{selectedNode.data.configuration?.eventType || 'IN_APP'}"</div>
              <div><span className="font-semibold">eventScope:</span> "{selectedNode.data.configuration?.scope || 'USER'}"</div>
              <div><span className="font-semibold">eventPriority:</span> "{selectedNode.data.configuration?.priority || 'NORMAL'}"</div>
            </div>
            <div className="text-xs text-blue-800 dark:text-blue-200 mt-2">
              These variables can be used in subsequent condition nodes
            </div>
          </div>
        </>
      )}
    </>
  );
}
