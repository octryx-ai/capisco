import React from 'react';
import { User, Edit, Trash2, UserCheck, UserX, Key, CheckCircle, XCircle } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import '../../ui/capisco-tables.css';

/**
 * The user list in the Capisco table card: one row per account, roles and
 * groups as small square badges, the state as a badge, the actions as icon
 * buttons at the end of the row.
 *
 * <p>The badge tones live in capisco.css, so every admin table says "active"
 * the same way.
 */
const UserTable = ({ users, isLoading, currentUserFromAuth, onEdit, onDelete, onResetPassword, onToggleStatus, formatDate }) => {
  const { translate } = useDynamicTranslation();

  const emptyRow = content => (
    <tr className="admin-directory-empty-row">
      <td colSpan={7}>
        <div className="admin-directory-empty">{content}</div>
      </td>
    </tr>
  );

  return (
    <div className="cx-table-card">
      <div className="overflow-x-auto">
        <table className="cx-table admin-directory-table">
          <colgroup>
            <col />
            <col style={{ width: '14%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '96px' }} />
            <col style={{ width: '156px' }} />
            <col style={{ width: '156px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{translate('componentProps.user.table.user', 'User')}</th>
              <th scope="col">{translate('componentProps.user.table.role', 'Role')}</th>
              <th scope="col">{translate('componentProps.user.table.groups', 'Groups')}</th>
              <th scope="col">{translate('componentProps.user.table.tenant', 'Tenant')}</th>
              <th scope="col">{translate('componentProps.user.table.state', 'Status')}</th>
              <th scope="col">{translate('componentProps.user.table.lastlogin', 'Last login')}</th>
              <th scope="col" style={{ textAlign: 'right' }}>
                <span className="sr-only">{translate('componentProps.user.table.action', 'Actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? emptyRow(<p className="admin-directory-empty__text">{translate('adminShell.loading', 'Loading...')}</p>)
              : users.length === 0
                ? emptyRow(<p className="admin-directory-empty__title">{translate('componentProps.user.nousers', 'No users found')}</p>)
                : users.map(user => {
                    const isCurrentUser = currentUserFromAuth && user.id === currentUserFromAuth.id;
                    const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
                    const roles = Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : ['USER'];
                    return (
                      <tr key={user.id}>
                        <td>
                          <div className="admin-directory-namecell">
                            <span className="admin-directory-icon-tile" aria-hidden="true">
                              <User size={13} />
                            </span>
                            <div>
                              <button
                                type="button"
                                onClick={() => onEdit(user)}
                                className="cx-table__name text-left max-w-full"
                                style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer' }}
                                title={user.username}
                              >
                                {user.username}
                              </button>
                              <div className="cx-table__desc" title={`${user.email || ''}${fullName ? ` · ${fullName}` : ''}`}>
                                {user.email}
                                {fullName ? ` · ${fullName}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="admin-directory-badges">
                            {roles.map(role => (
                              <span
                                key={role}
                                className={`cx-badge cx-badge--sm
                                  admin-directory-badge--mono${String(role).toUpperCase() === 'ADMIN' ? ' admin-directory-badge--info' : ''}`}
                              >
                                {role}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>
                          {Array.isArray(user.groups) && user.groups.length > 0 ? (
                            <div className="admin-directory-badges">
                              {user.groups.map(group => (
                                <span key={group.id} className="cx-badge cx-badge--sm cx-badge--fit" title={group.description || group.name}>
                                  <span className="cx-badge__text">{group.name}</span>
                                  {group.rowLevelSecurity && <span style={{ color: 'var(--cs-warn-ink, #8a4f0c)' }}>RLS</span>}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="admin-directory-muted">{translate('componentProps.user.table.no_groups', 'No groups')}</span>
                          )}
                        </td>
                        {/* Tenant Cell - the ASSIGNMENT, and below it the marker.
                      Two lines keep the marker from reading as the assignment. */}
                        <td>
                          {user.assignedTenantName ? (
                            <span className="admin-directory-truncate" title={user.assignedTenantName}>
                              {user.assignedTenantName}
                            </span>
                          ) : (
                            <span className="admin-directory-muted">{translate('componentProps.user.table.no_tenant', 'Not assigned')}</span>
                          )}
                          {user.tenantMarker && (
                            <div
                              className="cx-table__desc"
                              title={translate(
                                'componentProps.user.form.tenant_marker_hint',
                                'A label only: it travels in the token and names the tenant in audit entries, ' +
                                  'approvals and events. It grants no access to any data.'
                              )}
                            >
                              {translate('componentProps.user.table.tenant_marker', 'Marker: {{marker}}', { marker: user.tenantMarker })}
                            </div>
                          )}
                        </td>
                        <td>
                          {user.isActive ? (
                            <span className="cx-badge cx-badge--ok">
                              <CheckCircle size={10} aria-hidden="true" />
                              {translate('componentProps.user.status.active', 'Active')}
                            </span>
                          ) : (
                            <span className="cx-badge">
                              <XCircle size={10} aria-hidden="true" />
                              {translate('componentProps.user.status.inactive', 'Inactive')}
                            </span>
                          )}
                        </td>
                        <td className="admin-directory-num admin-directory-muted" style={{ fontSize: 12 }}>
                          {formatDate(user.lastLogin)}
                        </td>
                        <td className="admin-directory-actions-cell">
                          <div className="cx-table__actions">
                            <button
                              type="button"
                              onClick={() => onToggleStatus(user.id, user.isActive)}
                              className="cx-btn cx-btn--icon"
                              title={
                                isCurrentUser
                                  ? translate('componentProps.user.actions.cannotdeactivate', "Can't deactivate your own account")
                                  : user.isActive
                                    ? translate('componentProps.user.actions.deactivate', 'Deactivate')
                                    : translate('componentProps.user.actions.activate', 'Activate')
                              }
                              disabled={isCurrentUser}
                            >
                              {user.isActive ? <UserX size={13} /> : <UserCheck size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => onResetPassword(user)}
                              className="cx-btn cx-btn--icon"
                              title={translate('componentProps.user.form.resettpw', 'Reset Password')}
                            >
                              <Key size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEdit(user)}
                              className="cx-btn cx-btn--icon"
                              title={translate('componentProps.user.actions.edit', 'Edit')}
                            >
                              <Edit size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(user)}
                              className="cx-btn cx-btn--icon cx-btn--danger"
                              title={
                                isCurrentUser
                                  ? translate('componentProps.user.actions.cannotdelete', "Can't delete your own account")
                                  : translate('deletebutton', 'Delete')
                              }
                              disabled={isCurrentUser}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default UserTable;
